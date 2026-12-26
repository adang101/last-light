/**
 * The hex sheet's content (pure): what the player reads and can do on a tapped hex of the war table. Actions
 * are offered when the hex could ever take them and enabled only when the shared rules would accept them now
 * (`canPerform`); a disabled one carries the rule's own error as its reason.
 */
import { colonyKeys } from '../colony/art';
import { getArchetype } from '../../data/calls';
import { IMPROVEMENT_IDS, getImprovementDef } from '../../data/eden/improvements';
import { getTerrainDef } from '../../data/eden/terrain';
import { t } from '../../i18n';
import { sheetRows } from '../story/pages';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyState,
  EdenHex,
  Settlement,
} from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import {
  crewOf,
  edenIndex,
  hexYield,
  improveTerms,
  isCentre,
  isEdgeOf,
  ownerOf,
  foundCost,
  settlementCap,
} from '../../shared/eden/rules';
import type { Row } from '../colony/colonyText';
import { resourceName } from '../colony/colonyText';
import { settlementName } from '../colony/reportText';
import { ASSAULT_FEATURES, CAPTURE_FEATURES, SABOTAGE_FEATURES } from '../../data/missions/balance';
import { dropGate, hexLaunchGate } from '../squads/briefingModel';
import { groundWarOn } from '../../shared/ground/effects';
import { MISSION_KINDS, openSiteAt, podsAt, recoveryTarget } from '../../shared/colony';
import type { MissionKind } from '../../shared/colony';
import { heldKeys } from '../../shared/eden/rules';
import { contestedRows, garrisonRows, strikeRows } from '../aegis/garrisonText';
import {
  actTwoOn,
  foundingRows,
  restoreAction,
  restoreRows,
  roadAction,
  siteRows,
} from './actTwoSheet';
import { aegisZone } from './mapPlan';
import { garrisonAction, settlementPanelModel } from './settlementPanel';
import { availability } from './sheetModel';
import type { SheetAction, SheetModel } from './sheetModel';
import { kindName } from '../squads/squadText';

const YIELD_RESOURCES = ['rations', 'alloys', 'data'] as const;

/** The hex at a key, or undefined. */
export const hexOfKey = (state: ColonyState, key: string): EdenHex | undefined =>
  state.eden.hexes.find((h) => hexKey(h.q, h.r) === key);

/** The settlement that is building on a hex, if any. */
export function jobAt(state: ColonyState, key: string) {
  for (const s of state.eden.settlements)
    if (s.job?.hex === key) return { settlement: s, job: s.job };
  return null;
}

/** One entry of the Build improvement picker. */
export interface BuildOption {
  id: ReturnType<typeof getImprovementDef>['id'];
  nameKey: string;
  descKey: string;
  cost: number;
  minutes: number;
  enabled: boolean;
  reasonKey?: ColonyErrorKey;
  action: ColonyAction;
}

/** Reasons that explain the most when nothing can be built, best first. */
const REASON_PRIORITY: readonly ColonyErrorKey[] = [
  'colony.error.eden_job_busy',
  'colony.error.eden_no_pop',
  'colony.error.cannot_afford',
  'colony.error.eden_improved',
  'colony.error.eden_aegis_zone',
  'colony.error.eden_hex_blocked',
  'colony.error.eden_outside_border',
  'colony.error.eden_not_revealed',
];

/**
 * The settlement that would build on a hex: the one that holds it, or else (building on the edge) the first
 * settlement, in founding order, whose land it touches and that can start at least one improvement there now,
 * falling back to the first edge settlement. Undefined when no settlement can reach it.
 */
export function builderOf(
  state: ColonyState,
  h: EdenHex,
  minute: number = state.minute,
): Settlement | undefined {
  const eden = state.eden;
  const owner = ownerOf(eden, h.q, h.r);
  if (owner) return owner;
  const edge = eden.settlements.filter((x) => isEdgeOf(eden, x, h.q, h.r));
  const key = hexKey(h.q, h.r);
  return (
    edge.find((x) =>
      IMPROVEMENT_IDS.some(
        (improvement) =>
          availability(
            state,
            { type: 'improve', settlementId: x.id, hex: key, improvement },
            minute,
          ).enabled,
      ),
    ) ?? edge[0]
  );
}

/** Every improvement against a hex: valid ones first (catalog order), invalid ones with the rule's reason. */
export function buildOptions(state: ColonyState, key: string, minute: number): BuildOption[] {
  const h = hexOfKey(state, key);
  const owner = h ? builderOf(state, h, minute) : undefined;
  if (!h || !owner) return [];
  // An improvement of a later act (the Dampener Pylon's) is not on the list until the act comes (M4d).
  const act = state.aegis.act ?? 1;
  const options = IMPROVEMENT_IDS.filter((id) => (getImprovementDef(id).fromAct ?? 1) <= act).map(
    (id): BuildOption => {
      const def = getImprovementDef(id);
      const action: ColonyAction = {
        type: 'improve',
        settlementId: owner.id,
        hex: key,
        improvement: id,
      };
      const terms = improveTerms(state, key, def);
      return {
        id,
        nameKey: def.nameKey,
        descKey: def.descKey,
        cost: terms.cost,
        minutes: terms.minutes,
        action,
        ...availability(state, action, minute),
      };
    },
  );
  return [...options.filter((o) => o.enabled), ...options.filter((o) => !o.enabled)];
}

/** Why nothing can be built here, as one reason (the most telling one the options give). */
export function buildBlockedReason(options: readonly BuildOption[]): ColonyErrorKey | undefined {
  const reasons = options.map((o) => o.reasonKey).filter((r): r is ColonyErrorKey => !!r);
  for (const r of REASON_PRIORITY) if (reasons.includes(r)) return r;
  return reasons[0];
}

function hexRows(
  state: ColonyState,
  h: EdenHex,
  key: string,
  minute: number,
  nowMs: number,
): Row[] {
  const eden = state.eden;
  const rows: Row[] = [];
  if (!h.revealed) {
    return [
      { kind: 'title', text: t('ui.eden.hex.fog_title') },
      { kind: 'dim', text: t('ui.eden.hex.fog_text') },
    ];
  }
  rows.push({ kind: 'title', text: t(getTerrainDef(h.terrain).nameKey) });
  if (key === eden.landing) rows.push({ kind: 'dim', text: t('ui.eden.hex.landing') });
  if (h.river)
    rows.push({ kind: 'kv', text: t('ui.eden.hex.river'), value: t('ui.eden.hex.river_yes') });
  if (h.feature) {
    rows.push({ kind: 'kv', text: t('ui.eden.hex.site'), value: t(`eden.feature.${h.feature}`) });
  }
  const story = openSiteAt(state, key);
  if (story) {
    rows.push({ kind: 'head', text: t(story.nameKey) });
    rows.push(...sheetRows(t(story.briefKey)));
  }
  if (aegisZone(eden.hexes).has(key)) rows.push({ kind: 'warn', text: t('ui.eden.hex.aegis') });
  rows.push(...siteRows(state, h, key), ...restoreRows(state, h, key));
  // the Aegis's own business here comes first: a strike inbound or landed, a countdown to hold the hex
  rows.push(...strikeRows(state, key, nowMs), ...contestedRows(state, key, minute));

  // yield per hour: only a crewed improvement makes anything (the settlement's centre is on its own panel)
  const owner = ownerOf(eden, h.q, h.r);
  const def = h.improvement ? getImprovementDef(h.improvement) : undefined;
  const crewed = owner ? crewOf(state, owner).has(key) : false;
  rows.push({ kind: 'head', text: t('ui.eden.hex.yields') });
  const y = hexYield(h);
  const lines = def?.crew ? YIELD_RESOURCES.filter((id) => y[id] > 0) : [];
  if (lines.length === 0) rows.push({ kind: 'dim', text: t('ui.eden.hex.yield_none') });
  for (const id of lines) {
    rows.push({
      kind: 'kv',
      text: resourceName(id),
      value: t('ui.eden.hex.rate', { amount: y[id] }),
    });
  }
  if (lines.length > 0 && !crewed) rows.push({ kind: 'dim', text: t('ui.eden.hex.yield_idle') });

  // improvement or job
  const job = jobAt(state, key);
  if (job) {
    const def = getImprovementDef(job.job.improvement);
    rows.push({ kind: 'head', text: t('ui.eden.hex.building', { improvement: t(def.nameKey) }) });
    const total = improveTerms(state, key, def).minutes;
    const done = Math.min(1, Math.max(0, 1 - job.job.remaining / total));
    rows.push({ kind: 'bar', text: '', frac: done });
    rows.push({
      kind: 'text',
      text: t('ui.eden.hex.building_left', {
        percent: Math.floor(done * 100),
        minutes: Math.ceil(job.job.remaining),
      }),
    });
  } else {
    rows.push({
      kind: 'kv',
      text: t('ui.eden.hex.improvement'),
      value: h.improvement
        ? t(getImprovementDef(h.improvement).nameKey)
        : t('ui.eden.hex.improvement_none'),
    });
  }

  // its crew (improvements that need one) and who holds the land
  if (def?.crew) {
    rows.push({
      kind: 'kv',
      text: t('ui.eden.hex.crew'),
      value: crewed
        ? t('ui.eden.hex.crew_full', { need: def.crew })
        : t('ui.eden.hex.crew_idle', { need: def.crew }),
    });
  } else if (def) {
    rows.push({ kind: 'kv', text: t('ui.eden.hex.crew'), value: t('ui.eden.hex.crew_none') });
  }
  rows.push({
    kind: 'kv',
    text: t('ui.eden.hex.owner'),
    value: owner ? settlementName(owner.id, eden.settlements) : t('ui.eden.hex.owner_none'),
  });
  if (!owner) {
    const edge = builderOf(state, h, minute);
    if (edge) {
      rows.push({
        kind: 'dim',
        text: t('ui.eden.hex.edge', { settlement: settlementName(edge.id, eden.settlements) }),
      });
    }
  }
  rows.push(...garrisonRows(state, key, minute));
  // founding's cap and price, on a hex that could take a settlement (Act II)
  if (actTwoOn(state) && !isCentre(eden, key) && !h.feature && h.terrain !== 'ash') {
    rows.push(...foundingRows(state));
  }
  return rows;
}

/** The mission kinds a hex could ever take (the rules' target tests), whatever the roster can do now. */
export function missionKindsFor(state: ColonyState, h: EdenHex, key: string): MissionKind[] {
  const eden = state.eden;
  const held = heldKeys(eden).has(key);
  const centre = isCentre(eden, key);
  const story = openSiteAt(state, key);
  return MISSION_KINDS.filter((kind) => {
    // a Located Kindling wreck is recovered, a found cluster of pods picked up (M4j): whatever else the hex holds
    if (kind === 'recovery') return recoveryTarget(state, key) !== undefined;
    if (kind === 'pickup') return podsAt(state, key).length > 0;
    // a story site is fought as its own kind, whatever the hex holds
    if (story && kind === story.kind) return h.revealed || kind === 'scout';
    if (kind === 'scout') return !held && !centre;
    if (!h.revealed) return false;
    if (kind === 'gather') {
      return !held && !centre && h.feature === undefined && h.terrain !== 'ash';
    }
    if (h.feature === undefined) return false;
    if (kind === 'capture') return !held && CAPTURE_FEATURES.includes(h.feature);
    if (kind === 'sabotage') return SABOTAGE_FEATURES.includes(h.feature);
    return ASSAULT_FEATURES.includes(h.feature);
  });
}

/**
 * Mission actions of a hex (M3c): Open mission when a squad is on it, else one action per kind the hex could take,
 * each judged by the rules for the target, the hex and the squad limit only (who goes is the briefing's business, so
 * a wounded soldier or two does not close the action). A refusal says why. They are offered before any settlement
 * stands: the shuttle drops a squad on the hex.
 */
function missionActions(
  state: ColonyState,
  h: EdenHex,
  key: string,
  minute: number,
): SheetAction[] {
  const here = state.missions.find((m) => m.hex === key);
  if (here) {
    return [
      {
        id: 'open_mission',
        labelKey: 'ui.squads.action.open_mission',
        vars: { kind: kindName(here) },
        enabled: true,
        primary: true,
        command: { kind: 'mission', missionId: here.id },
      },
    ];
  }
  const kinds = missionKindsFor(state, h, key);
  const actions = kinds.map((kind): SheetAction => ({
    id: `mission_${kind}`,
    labelKey: `ui.squads.action.send_${kind}`,
    ...hexLaunchGate(state, kind, key, minute),
    command: { kind: 'brief', hex: key, missionKind: kind },
  }));
  // The ground war (Act II): with a Drop Bay aboard, Cinders can go down into any hex a mission could take
  const first = kinds[0];
  if (first && groundWarOn(state) && state.rooms.some((r) => r.type === 'drop_bay')) {
    actions.push({
      id: 'drop_here',
      labelKey: 'ui.ground.action.drop_here',
      ...dropGate(state, first, key, minute),
      command: { kind: 'brief', hex: key, missionKind: first, drop: true },
    });
  }
  return actions;
}

function hexActions(state: ColonyState, h: EdenHex, key: string, minute: number): SheetAction[] {
  const eden = state.eden;
  const actions: SheetAction[] = [];
  if (!h.revealed) return missionActions(state, h, key, minute);
  const first = eden.settlements.length === 0;
  const centre = isCentre(eden, key);

  const foundAction: ColonyAction = { type: 'found', q: h.q, r: h.r };
  if (first) {
    // The Landfall Base: free, on the landing hex; the obvious first move.
    if (key === eden.landing) {
      actions.push({
        id: 'found',
        labelKey: 'ui.eden.action.found_first',
        ...availability(state, foundAction, minute),
        primary: true,
        command: { kind: 'dispatch', action: foundAction },
      });
    } else {
      actions.push({
        id: 'found',
        labelKey: 'ui.eden.action.found',
        vars: { cost: foundCost(state) },
        ...availability(state, foundAction, minute),
        command: { kind: 'dispatch', action: foundAction },
      });
    }
    return [...actions, ...missionActions(state, h, key, minute)];
  }

  const restore = restoreAction(state, h, key);
  if (restore) actions.push(restore);
  const owner = builderOf(state, h, minute);
  if (owner && !centre) {
    const road = roadAction(state, h, key, owner, minute);
    if (road) actions.push(road);
    if (!h.improvement && !jobAt(state, key)) {
      const options = buildOptions(state, key, minute);
      const open = options.some((o) => o.enabled);
      actions.push({
        id: 'build',
        labelKey: ownerOf(eden, h.q, h.r) ? 'ui.eden.action.build' : 'ui.eden.action.build_edge',
        enabled: open,
        primary: open,
        ...(open ? {} : { reasonKey: buildBlockedReason(options) ?? 'ui.eden.reason.no_options' }),
        command: { kind: 'build', hex: key },
      });
    }
    const ownerKey = hexKey(owner.q, owner.r);
    const holder = ownerOf(eden, h.q, h.r);
    if (holder) actions.push(garrisonAction(state, holder));
    actions.push({
      id: 'open_settlement',
      labelKey: 'ui.eden.action.open_settlement',
      vars: { settlement: settlementName(owner.id, eden.settlements) },
      enabled: true,
      command: { kind: 'select', hex: ownerKey },
    });
  }
  if (!centre && eden.settlements.length < settlementCap(state)) {
    actions.push({
      id: 'found',
      labelKey: 'ui.eden.action.found',
      vars: { cost: foundCost(state) },
      ...availability(state, foundAction, minute),
      command: { kind: 'dispatch', action: foundAction },
    });
  }
  const missions = missionActions(state, h, key, minute);
  // a squad on this hex comes first: it is what the player came to open
  return missions[0]?.id === 'open_mission' ? [...missions, ...actions] : [...actions, ...missions];
}

/** The sheet for a hex: a settlement's panel when one stands there, else the hex's own. Null for an unknown key. */
export function hexSheetModel(
  state: ColonyState,
  key: string,
  minute: number,
  nowMs: number = minute * 60_000,
): SheetModel | null {
  const h = edenIndex(state.eden).get(key);
  if (!h) return null;
  const home = state.eden.settlements.find((s) => hexKey(s.q, s.r) === key);
  if (home) return settlementPanelModel(state, home.id, minute, nowMs);
  const rows = hexRows(state, h, key, minute, nowMs);
  const actions = hexActions(state, h, key, minute);
  if (state.eden.settlements.length === 0 && h.revealed) {
    const at = key === state.eden.landing;
    rows.push({
      kind: at ? 'dim' : 'warn',
      text: t(at ? 'ui.eden.action.found_first_free' : 'ui.eden.hex.first'),
    });
  }
  // M4k: a call standing on this hex is opened from here too (the other way is a tap on its marker).
  const call = state.calls?.open.find((c) => c.hex === key && c.closesAt > minute);
  if (call) {
    const name = t(getArchetype(call.archetype).nameKey);
    rows.splice(headerEnd(rows), 0, {
      kind: 'warn',
      text: t('ui.calls.hex_row', { call: name }),
      art: { key: colonyKeys.regionIcon('calls') },
      top: true,
    });
    actions.unshift({
      id: 'open_call',
      labelKey: 'ui.calls.action.open',
      enabled: true,
      primary: true,
      command: { kind: 'ui', id: 'open_call', arg: call.id },
    });
  }
  // A founding says what the new settlement will not have.
  if (actions.some((a) => a.id === 'found')) {
    rows.splice(headerEnd(rows), 0, { kind: 'dim', text: t('ui.eden.hex.no_food'), top: true });
  }
  return { rows, actions };
}

/** Where the title and the rows that stand with it end. */
function headerEnd(rows: readonly Row[]): number {
  let i = 0;
  while (i < rows.length && (['title', 'sub'].includes(rows[i]!.kind) || rows[i]!.top)) i++;
  return i;
}
