/**
 * The settlement panel's content (pure): population and housing, stockpile, yields, job, border growth and the
 * shuttle manifest, plus the colonist lists the Send down and Recall pickers show.
 */
import {
  EDEN_RATIONS_PER_COLONIST_HOUR,
  SHUTTLE_RESERVE_HOURS,
  STOCKPILE_CAP,
  HOUSING_MAX,
} from '../../data/eden/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { getTerrainDef } from '../../data/eden/terrain';
import { t } from '../../i18n';
import { SKILL_IDS, isCrew } from '../../shared/colony';
import type { Colonist, ColonyState, Settlement, SkillId } from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import {
  crewOf,
  crewSummary,
  edenIndex,
  emberRationsShort,
  housingOf,
  settlementPops,
  settlementYield,
  improveTerms,
  crewedHexes,
} from '../../shared/eden/rules';
import { fullName, resourceName } from '../colony/colonyText';
import type { Row } from '../colony/colonyText';
import { formatDuration, settlementName } from '../colony/reportText';
import { contestedRows, garrisonRows, stationedRows, strikeRows } from '../aegis/garrisonText';
import { foundingRows, linkSection } from './actTwoSheet';
import { availability } from './sheetModel';
import type { SheetAction, SheetModel } from './sheetModel';

const TOP_SKILLS = 3;
const RESOURCES = ['rations', 'alloys', 'data'] as const;

/** A colonist in a picker: who, what they are good at, and how they feel. */
export interface PickerEntry {
  id: string;
  name: string;
  /** Their best skills, highest first: "Engineering 8 · Command 6 · Agriculture 4". */
  skills: string;
  morale: number;
}

/** A colonist's best skills as text, highest first (ties keep the catalog order). */
export function skillLine(c: Pick<Colonist, 'skills'>): string {
  const ranked: SkillId[] = [...SKILL_IDS].sort((a, b) => c.skills[b] - c.skills[a]);
  return ranked
    .slice(0, TOP_SKILLS)
    .map((id) => t('ui.eden.skill', { skill: t(`skill.${id}.name`), level: c.skills[id] }))
    .join(' · ');
}

const entry = (c: Colonist): PickerEntry => ({
  id: c.id,
  name: fullName(c),
  skills: skillLine(c),
  morale: Math.round(c.morale),
});

const byName = (a: PickerEntry, b: PickerEntry): number => a.name.localeCompare(b.name);

/** Colonists who can go down now: aboard the Ember, not building, not already queued. */
export function sendCandidates(state: ColonyState): PickerEntry[] {
  return state.colonists
    .filter((c) => isCrew(state, c) && !c.building)
    .map(entry)
    .sort(byName);
}

/**
 * What the send-down sheet warns of before people ride down: a settlement whose centre is Contested, or one with no
 * Rations in store that would make none with them there. Null when they would be fed.
 */
export function sendWarning(state: ColonyState, settlementId: string): string | null {
  const s = state.eden.settlements.find((x) => x.id === settlementId);
  if (!s) return null;
  const index = edenIndex(state.eden);
  if (index.get(hexKey(s.q, s.r))?.contested !== undefined) return t('ui.eden.send.contested');
  if (s.stockpile.rations >= 1) return null;
  // with everybody aboard down there, so an empty settlement's farms count
  const pop = Math.max(1, state.colonists.length);
  const made = settlementYield(index, s, pop, crewedHexes(index, s, pop, true)).rations;
  return made > 0 ? null : t('ui.eden.send.no_rations');
}

/** Colonists of a settlement who can be recalled: not already queued to come up. */
export function recallCandidates(state: ColonyState, settlementId: string): PickerEntry[] {
  const up = new Set(state.eden.shuttle.up);
  return state.colonists
    .filter((c) => c.settlementId === settlementId && !up.has(c.id))
    .map(entry)
    .sort(byName);
}

/** Who is on the manifest for a settlement: queued to go down to it, or living in it and queued to come up. */
export function manifestFor(
  state: ColonyState,
  settlementId: string,
): { colonist: Colonist; dir: 'down' | 'up' }[] {
  const shuttle = state.eden.shuttle;
  const out: { colonist: Colonist; dir: 'down' | 'up' }[] = [];
  for (const id of shuttle.down) {
    const c = state.colonists.find((x) => x.id === id);
    if (c && shuttle.bound[id] === settlementId) out.push({ colonist: c, dir: 'down' });
  }
  for (const id of shuttle.up) {
    const c = state.colonists.find((x) => x.id === id);
    if (c && c.settlementId === settlementId) out.push({ colonist: c, dir: 'up' });
  }
  return out;
}

function rows(state: ColonyState, s: Settlement, minute: number, nowMs: number): Row[] {
  const eden = state.eden;
  const index = edenIndex(eden);
  const pop = settlementPops(state.colonists).get(s.id) ?? 0;
  const out: Row[] = [
    { kind: 'title', text: settlementName(s.id, eden.settlements) },
    {
      kind: 'sub',
      text: t('ui.eden.settlement.sub', {
        q: s.q,
        r: s.r,
        age: formatDuration(Math.max(0, minute - s.foundedAt)),
      }),
    },
  ];
  const centre = hexKey(s.q, s.r);
  out.push(...strikeRows(state, centre, nowMs), ...contestedRows(state, centre, minute));
  if (pop === 0) out.push({ kind: 'warn', text: t('ui.eden.settlement.empty') });
  const housing = housingOf(state, s);
  out.push({
    kind: 'kv',
    text: t('ui.eden.settlement.pop'),
    value: t('ui.eden.settlement.pop_value', { pop, housing }),
  });
  if (pop > housing) {
    const key = housing < HOUSING_MAX ? 'no_beds' : 'no_beds_full';
    out.push({ kind: 'warn', text: t(`ui.eden.settlement.${key}`, { n: pop - housing }) });
  }
  if (s.hungry) out.push({ kind: 'warn', text: t('ui.eden.settlement.hungry') });

  // Act II (M4f): the road link, and the stockpile it shares
  const link = linkSection(state, s);
  out.push(...link.rows, ...foundingRows(state));
  if (link.stockpile) out.push(...link.stockpile);
  else {
    out.push({ kind: 'head', text: t('ui.eden.settlement.stock') });
    for (const id of RESOURCES) {
      out.push({
        kind: 'kv',
        text: resourceName(id),
        value: t('ui.eden.settlement.stock_value', {
          amount: Math.floor(s.stockpile[id] + 1e-9),
          cap: STOCKPILE_CAP,
        }),
      });
    }
  }
  out.push({
    kind: 'dim',
    text: t('ui.eden.settlement.stock_note', { hours: SHUTTLE_RESERVE_HOURS }),
  });

  out.push({ kind: 'head', text: t('ui.eden.settlement.yield') });
  const crewed = crewOf(state, s);
  const y = settlementYield(index, s, pop, crewed);
  for (const id of RESOURCES) {
    out.push({
      kind: 'kv',
      text: resourceName(id),
      value: t('ui.eden.hex.rate', { amount: y[id] }),
    });
  }
  if (pop > 0) {
    out.push({
      kind: 'kv',
      text: t('ui.eden.settlement.eaten'),
      value: t('ui.eden.settlement.eaten_value', {
        amount: pop * EDEN_RATIONS_PER_COLONIST_HOUR,
      }),
    });
  }

  out.push({ kind: 'head', text: t('ui.eden.settlement.job') });
  if (s.job) {
    const def = getImprovementDef(s.job.improvement);
    const at = index.get(s.job.hex);
    out.push({
      kind: 'kv',
      text: t(def.nameKey),
      value: at ? t(getTerrainDef(at.terrain).nameKey) : '',
    });
    const total = improveTerms(state, s.job.hex, def).minutes;
    const done = Math.min(1, Math.max(0, 1 - s.job.remaining / total));
    out.push({ kind: 'bar', text: '', frac: done });
    out.push({
      kind: 'text',
      text: t('ui.eden.hex.building_left', {
        percent: Math.floor(done * 100),
        minutes: Math.ceil(s.job.remaining),
      }),
    });
  } else {
    out.push({ kind: 'dim', text: t('ui.eden.settlement.job_idle') });
  }

  // Land and crews: what the settlement holds, and who works what, in priority order.
  out.push({ kind: 'head', text: t('ui.eden.settlement.land') });
  out.push({
    kind: 'kv',
    text: t('ui.eden.settlement.held'),
    value: t('ui.eden.settlement.held_value', { count: s.held.length }),
  });
  out.push({ kind: 'dim', text: t('ui.eden.settlement.land_note') });
  out.push({ kind: 'head', text: t('ui.eden.settlement.crews') });
  const summary = crewSummary(index, s, crewed);
  summary.forEach((c, i) => {
    out.push({
      kind: 'kv',
      text: t('ui.eden.settlement.crew_line', {
        rank: i + 1,
        improvement: t(getImprovementDef(c.kind).nameKey),
      }),
      value:
        c.built === 0
          ? t('ui.eden.settlement.crew_none_built')
          : t('ui.eden.settlement.crew_value', { crewed: c.crewed, built: c.built }),
    });
  });
  const used = [...crewed].reduce((n, key) => {
    const imp = index.get(key)?.improvement;
    return n + (imp ? (getImprovementDef(imp).crew ?? 0) : 0);
  }, 0);
  out.push({
    kind: 'kv',
    text: t('ui.eden.settlement.free_hands'),
    value: t('ui.eden.settlement.free_hands_value', { free: Math.max(0, pop - used), pop }),
  });
  if (s.hungry || emberRationsShort(state)) {
    out.push({ kind: 'warn', text: t('ui.eden.settlement.farms_first') });
  }

  out.push(...garrisonRows(state, centre, minute));
  out.push({ kind: 'head', text: t('ui.aegis.garrison.stationed') });
  out.push(...stationedRows(state, s, minute));

  const queued = manifestFor(state, s.id);
  if (queued.length > 0) {
    out.push({
      kind: 'text',
      text: t('ui.eden.settlement.manifest', {
        down: queued.filter((q) => q.dir === 'down').length,
        up: queued.filter((q) => q.dir === 'up').length,
      }),
    });
  }
  return out;
}

/** The panel for a settlement, or null when there is none with this id. */
export function settlementPanelModel(
  state: ColonyState,
  settlementId: string,
  minute: number,
  nowMs: number = minute * 60_000,
): SheetModel | null {
  const s = state.eden.settlements.find((x) => x.id === settlementId);
  if (!s) return null;
  const pop = settlementPops(state.colonists).get(s.id) ?? 0;
  const aboard = sendCandidates(state).length;
  const here = recallCandidates(state, s.id).length;
  const queued = manifestFor(state, s.id);
  const actions: SheetAction[] = [
    {
      id: 'send',
      labelKey: 'ui.eden.action.send',
      enabled: aboard > 0,
      ...(aboard > 0 ? {} : { reasonKey: 'ui.eden.reason.none_aboard' }),
      primary: pop === 0 && aboard > 0,
      command: { kind: 'send', settlementId: s.id },
    },
    {
      id: 'recall',
      labelKey: 'ui.eden.action.recall',
      enabled: here > 0,
      ...(here > 0 ? {} : { reasonKey: 'ui.eden.reason.none_here' }),
      command: { kind: 'recall', settlementId: s.id },
    },
  ];
  actions.push(garrisonAction(state, s));
  // Crew priority: lift a kind one place up the order (nobody is placed on a tile by hand).
  s.crewOrder.forEach((kind, i) => {
    if (i === 0) return;
    const order = [...s.crewOrder];
    [order[i - 1], order[i]] = [order[i] as typeof kind, order[i - 1] as typeof kind];
    const action = { type: 'crewOrder' as const, settlementId: s.id, order };
    actions.push({
      id: `crew_up_${kind}`,
      labelKey: 'ui.eden.action.crew_up',
      vars: { improvement: t(getImprovementDef(kind).nameKey) },
      ...availability(state, action, minute),
      command: { kind: 'dispatch', action },
    });
  });
  for (const q of queued) {
    const action = { type: 'cancelShuttle' as const, colonistId: q.colonist.id };
    actions.push({
      id: `cancel_${q.colonist.id}`,
      labelKey: q.dir === 'down' ? 'ui.eden.action.cancel_down' : 'ui.eden.action.cancel_up',
      vars: { name: fullName(q.colonist) },
      ...availability(state, action, minute),
      command: { kind: 'dispatch', action },
    });
  }
  return { rows: rows(state, s, minute, nowMs), actions };
}

/** The Garrison button: opens the picker that stations and relieves soldiers at a settlement. */
export function garrisonAction(state: ColonyState, s: Pick<Settlement, 'id'>): SheetAction {
  const soldiers = state.colonists.some((c) => c.soldier?.active);
  return {
    id: 'garrison',
    labelKey: 'ui.aegis.action.garrison',
    vars: { settlement: settlementName(s.id, state.eden.settlements) },
    enabled: soldiers,
    ...(soldiers ? {} : { reasonKey: 'ui.aegis.reason.no_soldiers' }),
    command: { kind: 'garrison', settlementId: s.id },
  };
}

/** Key of the hex a settlement stands on. */
export const settlementHexKey = (s: Pick<Settlement, 'q' | 'r'>): string => hexKey(s.q, s.r);
