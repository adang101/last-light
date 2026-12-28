/**
 * The ground war's screen models (M4e, pure): what the briefing, the mission sheet, the rooms, the drop sheet and the
 * soldier sheet say about modifiers, support, the Cinders and the Hangar. Everything here is Act II's: in Act I each
 * function returns nothing (`groundWarOn`). The rules are `src/shared/ground`; this only words and gates them.
 */
import { craftRows } from '../colony/hangarSheet';
import { berthsUsed } from '../../shared/hangar/rules';
import { getMidEvent } from '../../data/missions/events';
import type { EventChoice } from '../../data/missions/events';
import { getModifier } from '../../data/missions/modifiers';
import type { ModifierId } from '../../data/missions/modifiers';
import {
  CHARGE_REFILL_MINUTES,
  ORBITAL_CHANCE,
  REINFORCE_CHANCE,
  SUPPORT_GEAR,
  SUPPORT_REPAIR_MINUTES,
} from '../../data/ground/balance';
import { SPIKES } from '../../data/signal/balance';
import { gearKey } from '../../data/gear/items';
import { t } from '../../i18n';
import type {
  ColonyAction,
  Colonist,
  ColonyState,
  Mission,
  MissionKind,
  Room,
} from '../../shared/colony';
import { canPerform, isAboard } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import { factorsOf, groundWarOn, rollKey, rollModifiers } from '../../shared/ground/effects';
import {
  DAY_MINUTES,
  chargeCap,
  dropsAllowed,
  dropsInDay,
  builtChargeCap,
  hangarCapacity,
  hangarTier,
  isCinder,
  vigilOverHex,
  weaponsDeckStaffed,
  weaponsDeckTier,
} from '../../shared/ground/rules';
import { hasKey } from '../../i18n';
import { DROP_AMMO_PENALTY, DROP_LANDING_AP, MEDEVAC_ALLOYS } from '../../data/ground/balance';
import { dropRefusal } from '../../shared/ground/rules';
import { teamStrength } from '../../shared/ground/cinders';
import { DEFENSE_DROP_MAX } from '../../data/ground/balance';
import type { Attack } from '../../shared/colony';
import type { SheetModel } from '../eden/sheetModel';
import { eventOpen, eventWindow, safeChoice } from '../../shared/ground/midMission';
import { MAX_REINFORCE } from '../../shared/ground/support';
import { supportUnitError } from '../../shared/ground/units';
import { notReady } from '../../shared/soldiers/readiness';
import { openSiteAt } from '../../shared/colony';
import { colonyKeys } from '../colony/art';
import type { GroundIcon } from '../colony/art';
import type { Row } from '../colony/colonyText';
import type { PanelAction } from '../colony/interaction';
import type { SheetAction } from '../eden/sheetModel';
import { placeLabel, spanText, kindName } from '../squads/squadText';

/** The icon key of a ground war icon. */
export const groundIconKey = (id: GroundIcon): string => colonyKeys.groundIcon(id);

/** The modifiers a launch against this hex rolls now: the same key the launch uses. */
export function previewModifiers(state: ColonyState, kind: MissionKind, hex: string): ModifierId[] {
  if (!groundWarOn(state) || openSiteAt(state, hex)) return [];
  return rollModifiers(state.seed, rollKey(state, kind, hex), kind);
}

/** The ids of the support units the Hangar can send now (a Hangar stands and the armory holds one). */
export function availableUnits(state: ColonyState): string[] {
  if (!groundWarOn(state) || hangarTier(state) === 0) return [];
  return Object.keys(SUPPORT_GEAR).filter((id) => supportUnitError(state, id) === null);
}

/** How many of a support unit the armory holds. */
export const unitCount = (state: ColonyState, id: string): number =>
  state.military.armory[gearKey(SUPPORT_GEAR[id] as string, 1)] ?? 0;

/** The unit's name (`support.unit.<gear>`). */
export const unitName = (id: string): string => t(`support.unit.${SUPPORT_GEAR[id] ?? id}`);

/** The next support unit in the cycle none, then each the Hangar can send. */
export function nextUnit(state: ColonyState, current: string | null | undefined): string | null {
  const ids = availableUnits(state);
  if (ids.length === 0) return null;
  const at = current ? ids.indexOf(current) : -1;
  if (current && at < 0) return null;
  return at + 1 < ids.length ? (ids[at + 1] as string) : null;
}

/** Cinders who could drop now: enlisted, aboard, finished the course and fit. Strongest first is the caller's business. */
export function readyCinders(state: ColonyState, minute: number): Colonist[] {
  if (!groundWarOn(state)) return [];
  return state.colonists.filter(
    (c) =>
      c.soldier?.active === true &&
      isCinder(c) &&
      isAboard(state, c) &&
      notReady(c.soldier, minute) === null,
  );
}

/** Drops the Drop Bay has left in the rolling day. */
export const dropsLeft = (state: ColonyState, minute: number): number =>
  Math.max(0, dropsAllowed(state) - dropsInDay(state, minute));

/** Rows for one modifier: its icon and name, then its effect. */
export function modifierRows(ids: readonly ModifierId[]): Row[] {
  const out: Row[] = [];
  for (const id of ids) {
    const def = getModifier(id);
    if (!def) continue;
    out.push({
      kind: 'text',
      text: t(def.nameKey),
      art: { key: groundIconKey(`mod.${id}`) },
    });
    out.push({ kind: 'dim', text: t(def.descKey) });
  }
  return out;
}

/** The kind of a taken Kindling crew held at this hex (a won Sabotage or Assault frees it), or null. */
export function takenCrewAt(state: ColonyState, hex: string): boolean {
  return state.kindlings.wing.some((k) => k.status === 'taken' && k.site === hex);
}

/**
 * The ground war's part of a briefing: the modifiers the launch rolls (with their effects), a taken crew held at the
 * site, the support unit chosen and the support options with their costs. Empty in Act I.
 */
export function briefingGroundRows(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  mods: readonly ModifierId[],
  supportId: string | null | undefined,
  auto: boolean,
  minute: number,
): Row[] {
  if (!groundWarOn(state)) return [];
  const rows: Row[] = [];
  if (mods.length > 0) {
    rows.push({ kind: 'head', text: t('ui.ground.brief.mods') });
    rows.push(...modifierRows(mods));
  }
  if ((kind === 'sabotage' || kind === 'assault') && takenCrewAt(state, hex)) {
    rows.push({ kind: 'warn', text: t('ui.ground.brief.taken') });
  }
  rows.push({ kind: 'head', text: t('ui.ground.brief.support') });
  const units = availableUnits(state);
  if (units.length > 0 || supportId) {
    rows.push({
      kind: 'kv',
      text: t('ui.ground.brief.unit'),
      value: supportId ? unitName(supportId) : t('ui.ground.brief.unit_none'),
      ...(supportId ? { art: { key: groundIconKey(`unit.${supportId}` as GroundIcon) } } : {}),
    });
    rows.push({ kind: 'dim', text: t('ui.ground.brief.unit_hint') });
  } else if (hangarTier(state) > 0) {
    rows.push({ kind: 'dim', text: t('ui.ground.brief.unit_empty') });
  }
  if (!auto) {
    rows.push({ kind: 'dim', text: t('ui.ground.brief.manual_note') });
    rows.push(extractionRow());
    rows.push({ kind: 'dim', text: t('ui.ground.brief.extraction_effect') });
    return rows;
  }
  rows.push({ kind: 'dim', text: t('ui.ground.brief.support_note') });
  // an orbital strike: Charge from the Weapons Deck, grounded by a Storm
  const storm = factorsOf({ modifiers: [...mods] }).noOrbital;
  rows.push({
    kind: 'kv',
    text: t('ui.ground.brief.orbital'),
    value: t('ui.ground.brief.orbital_cost', {
      held: state.ground.charge,
      cap: chargeCap(state),
    }),
    art: { key: groundIconKey('support.orbital_strike') },
  });
  rows.push(
    vigilOverHex(state, hex)
      ? { kind: 'warn', text: t('colony.error.support_vigil') }
      : storm
        ? { kind: 'warn', text: t('ui.ground.brief.orbital_storm') }
        : weaponsDeckTier(state) === 0 || state.ground.charge < 1
          ? { kind: 'dim', text: t('ui.ground.brief.orbital_none') }
          : {
              kind: 'dim',
              text: t('ui.ground.brief.orbital_effect', {
                chance: ORBITAL_CHANCE,
                spike: SPIKES.orbital_strike,
              }),
            },
  );
  // Cinder reinforcements: a drop, one of the Drop Bay's day
  const cinders = readyCinders(state, minute).length;
  const left = dropsLeft(state, minute);
  rows.push({
    kind: 'kv',
    text: t('ui.ground.brief.cinders'),
    value: t('ui.ground.brief.cinders_cost', { count: cinders, left }),
    art: { key: groundIconKey('support.cinders') },
  });
  rows.push(
    cinders > 0 && left > 0
      ? {
          kind: 'dim',
          text: t('ui.ground.brief.cinders_effect', {
            chance: REINFORCE_CHANCE,
            spike: SPIKES.cinder_drop,
            max: MAX_REINFORCE,
          }),
        }
      : { kind: 'dim', text: t('ui.ground.brief.cinders_none') },
  );
  rows.push({
    kind: 'text',
    text: t('ui.ground.brief.medevac'),
    art: { key: groundIconKey('support.medevac') },
  });
  rows.push({ kind: 'dim', text: t('ui.ground.brief.medevac_effect') });
  rows.push(extractionRow());
  rows.push({ kind: 'dim', text: t('ui.ground.brief.extraction_effect') });
  return rows;
}

/** What the briefing has ticked: support called the moment the squad is sent (Auto only). */
export interface SupportPlan {
  orbital?: boolean;
  medevac?: boolean;
  reinforce?: boolean;
}

export interface SupportChoice {
  /** Ticked, and the rules would take it. */
  on: boolean;
  /** Why it cannot be ticked now, or null. */
  reasonKey: string | null;
}

export interface SupportChoices {
  orbital: SupportChoice;
  reinforce: SupportChoice & { crew: string[] };
  medevac: SupportChoice;
}

/**
 * The support a briefing can plan, each judged as `callSupport` will judge it after the launch: a strike needs Charge and
 * no Storm; reinforcements need ready Cinders who are not in the squad, a drop left (a second one on a drop mission) and
 * no Vigil over the region.
 */
export function supportChoices(
  state: ColonyState,
  plan: SupportPlan & { soldierIds: readonly string[]; drop?: boolean },
  hex: string,
  mods: readonly ModifierId[],
  minute: number,
): SupportChoices {
  const orbitalWhy = factorsOf({ modifiers: [...mods] }).noOrbital
    ? 'colony.error.support_storm'
    : vigilOverHex(state, hex)
      ? 'colony.error.support_vigil'
      : weaponsDeckTier(state) === 0 || state.ground.charge < 1
        ? 'colony.error.support_no_charge'
        : null;
  const crew = reinforcementCrew(state, minute, plan.soldierIds);
  const reinforceWhy =
    crew.length === 0
      ? 'colony.error.support_no_cinders'
      : (dropRefusal(state, hex, minute) ??
        (plan.drop && dropsLeft(state, minute) < 2 ? 'colony.error.cinder_no_drops' : null));
  return {
    orbital: { on: plan.orbital === true && orbitalWhy === null, reasonKey: orbitalWhy },
    reinforce: {
      on: plan.reinforce === true && reinforceWhy === null,
      reasonKey: reinforceWhy,
      crew,
    },
    medevac: {
      on: plan.medevac === true && state.resources.alloys >= MEDEVAC_ALLOYS,
      reasonKey: state.resources.alloys >= MEDEVAC_ALLOYS ? null : 'colony.error.cannot_afford',
    },
  };
}

/** The `callSupport` actions that carry out a briefing's plan on the mission just launched. */
export function supportCalls(choices: SupportChoices, missionId: string): ColonyAction[] {
  const out: ColonyAction[] = [];
  const call = { type: 'callSupport' as const, missionId };
  if (choices.orbital.on) out.push({ ...call, option: 'orbital' });
  if (choices.reinforce.on) {
    out.push({ ...call, option: 'reinforce', soldierIds: choices.reinforce.crew });
  }
  if (choices.medevac.on) out.push({ ...call, option: 'medevac' });
  return out;
}

function extractionRow(): Row {
  return {
    kind: 'text',
    text: t('ui.ground.brief.extraction'),
    art: { key: groundIconKey('support.extraction') },
  };
}

/** A Cinder's name for lists. */
export const cinderName = (c: Colonist): string => colonistName(c, t);

// --- a mission in the field -----------------------------------------------------------------------------------------
/** The support a mission has called, as words. */
function calledText(m: Mission): string {
  const c = m.support;
  if (!c) return '';
  const out: string[] = [];
  if (c.orbital) out.push(t('support.option.orbital'));
  if (c.reinforce && c.reinforce.length > 0) out.push(t('support.option.reinforce'));
  if (c.medevac) out.push(t('support.option.medevac'));
  if (c.extracted) out.push(t('support.option.extraction'));
  return out.join(', ');
}

/** What a mission sheet adds in the ground war: modifiers, the support unit, support called, an open decision. */
export function missionGroundRows(state: ColonyState, m: Mission): Row[] {
  if (!groundWarOn(state)) return [];
  const rows: Row[] = [];
  if (m.modifiers && m.modifiers.length > 0) {
    rows.push({ kind: 'head', text: t('ui.ground.brief.mods') });
    rows.push(...modifierRows(m.modifiers));
  }
  if (m.drop) rows.push({ kind: 'dim', text: t('ui.ground.mission.drop') });
  if (m.supportId) {
    rows.push({
      kind: 'kv',
      text: t('ui.ground.brief.unit'),
      value: unitName(m.supportId),
      art: { key: groundIconKey(`unit.${m.supportId}` as GroundIcon) },
    });
  }
  const called = calledText(m);
  if (called) rows.push({ kind: 'kv', text: t('ui.ground.mission.called'), value: called });
  if (eventOpen(m) && m.event) {
    rows.push({
      kind: 'warn',
      text: t('ui.ground.mission.event_open', { event: t(`event.${m.event.kind}.name`) }),
      art: { key: groundIconKey(`event.${m.event.kind}` as GroundIcon) },
    });
  }
  return rows;
}

/** The Cinders a reinforcement would drop: the strongest ready ones, at most three. */
export function reinforcementCrew(
  state: ColonyState,
  minute: number,
  without: readonly string[] = [],
): string[] {
  return readyCinders(state, minute)
    .filter((c) => !without.includes(c.id))
    .sort((a, b) => (b.soldier?.xp ?? 0) - (a.soldier?.xp ?? 0) || a.id.localeCompare(b.id))
    .slice(0, MAX_REINFORCE)
    .map((c) => c.id);
}

/**
 * The buttons a mission in the field offers in the ground war: answer an open decision, call an orbital strike,
 * reinforce with Cinders, a Medevac, and Extraction (two taps: it gives the loot up). Each is judged by the rules.
 */
export function missionGroundActions(
  state: ColonyState,
  m: Mission,
  minute: number,
  extractArmed: boolean,
): SheetAction[] {
  if (!groundWarOn(state) || m.result) return [];
  const out: SheetAction[] = [];
  const check = (a: Parameters<typeof canPerform>[1]) => {
    const r = canPerform(state, a, minute);
    return r.ok ? { enabled: true } : { enabled: false, reasonKey: r.error as string };
  };
  if (eventOpen(m)) {
    out.push({
      id: 'answer_event',
      labelKey: 'ui.ground.action.answer_event',
      enabled: true,
      primary: true,
      command: { kind: 'ui', id: 'mission_event', arg: m.id },
    });
  }
  const called = m.support ?? {};
  const callable = (m.status === 'outbound' || m.status === 'working') && m.mode === 'auto';
  if (callable && !called.orbital) {
    out.push({
      id: 'call_orbital',
      labelKey: 'ui.ground.action.call_orbital',
      vars: { held: state.ground.charge },
      ...check({ type: 'callSupport', missionId: m.id, option: 'orbital' }),
      command: {
        kind: 'dispatch',
        action: { type: 'callSupport', missionId: m.id, option: 'orbital' },
      },
    });
  }
  if (callable && !(called.reinforce && called.reinforce.length > 0)) {
    const crew = reinforcementCrew(state, minute);
    const action = {
      type: 'callSupport' as const,
      missionId: m.id,
      option: 'reinforce' as const,
      soldierIds: crew,
    };
    out.push({
      id: 'call_cinders',
      labelKey: 'ui.ground.action.call_cinders',
      vars: { count: crew.length },
      ...(crew.length === 0
        ? { enabled: false, reasonKey: 'colony.error.support_no_cinders' }
        : check(action)),
      command: { kind: 'dispatch', action },
    });
  }
  if (callable && !called.medevac) {
    out.push({
      id: 'call_medevac',
      labelKey: 'ui.ground.action.call_medevac',
      ...check({ type: 'callSupport', missionId: m.id, option: 'medevac' }),
      command: {
        kind: 'dispatch',
        action: { type: 'callSupport', missionId: m.id, option: 'medevac' },
      },
    });
  }
  const live = ['outbound', 'working', 'awaiting_battle'].includes(m.status) && !m.pendingResult;
  if (live && !called.extracted) {
    out.push(
      extractArmed
        ? {
            id: 'extract_confirm',
            labelKey: 'ui.ground.action.extract_confirm',
            danger: true,
            ...check({ type: 'extractSquad', missionId: m.id }),
            command: { kind: 'dispatch', action: { type: 'extractSquad', missionId: m.id } },
          }
        : {
            id: 'extract',
            labelKey: 'ui.ground.action.extract',
            ...check({ type: 'extractSquad', missionId: m.id }),
            command: { kind: 'ui', id: 'extract_arm', arg: m.id },
          },
    );
  }
  return out;
}

// --- the mid-mission event --------------------------------------------------------------------------------------------
/** The minute the open card closes by itself, or null with timers off (the squad waits). */
export function eventClosesAt(state: ColonyState, m: Mission): number | null {
  const shown = m.event?.shownAt;
  if (shown === undefined || state.ground.relaxed === 'off') return null;
  return shown + eventWindow(state);
}

const signedN = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** One choice's effects as a line: points, loot, time, Cryo-stock, salvage. */
export function choiceEffects(c: EventChoice): string {
  const parts: string[] = [];
  if (c.chance !== 0) parts.push(t('ui.ground.event.fx_chance', { n: signedN(c.chance) }));
  if (c.loot !== 0)
    parts.push(t('ui.ground.event.fx_loot', { n: signedN(Math.round(c.loot * 100)) }));
  if (c.minutes !== 0) parts.push(t('ui.ground.event.fx_minutes', { n: c.minutes }));
  if (c.cryo !== 0) parts.push(t('ui.ground.event.fx_cryo', { n: signedN(c.cryo) }));
  if (c.salvage !== 0) parts.push(t('ui.ground.event.fx_salvage', { n: signedN(c.salvage) }));
  return parts.length > 0 ? parts.join(', ') : t('ui.ground.event.fx_none');
}

/** The seconds the card has left (null with timers off). */
export function eventSecondsLeft(state: ColonyState, m: Mission, nowMs: number): number | null {
  const at = eventClosesAt(state, m);
  return at === null ? null : Math.max(0, Math.ceil((at * 60_000 - nowMs) / 1000));
}

/** "4:12" for whole seconds. */
export function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const sec = String(seconds % 60).padStart(2, '0');
  return `${m}:${sec}`;
}

/** The event card's rows: what the squad met, the countdown, and each choice with what it does. Empty once settled. */
export function eventCardRows(state: ColonyState, m: Mission, nowMs: number): Row[] {
  if (!groundWarOn(state) || !m.event || !eventOpen(m)) return [];
  const def = getMidEvent(m.event.kind);
  if (!def) return [];
  const rows: Row[] = [
    {
      kind: 'title',
      text: t(def.nameKey),
      art: { key: groundIconKey(`event.${m.event.kind}` as GroundIcon) },
    },
    {
      kind: 'sub',
      text: t('ui.ground.event.where', {
        kind: kindName(m),
        place: placeLabel(state, m.hex),
      }),
    },
    { kind: 'text', text: t(def.descKey) },
  ];
  const left = eventSecondsLeft(state, m, nowMs);
  rows.push(
    left === null
      ? { kind: 'dim', text: t('ui.ground.event.waits') }
      : {
          kind: left <= 60 ? 'warn' : 'kv',
          text: t('ui.ground.event.countdown'),
          ...(left <= 60 ? {} : { value: clockText(left) }),
          ...(left <= 60 ? { value: clockText(left) } : {}),
        },
  );
  rows.push({
    kind: 'dim',
    text: t('ui.ground.event.default', {
      choice: t(`event.${def.id}.do${safeChoice(m.event)}`),
    }),
  });
  def.choices.forEach((c, i) => {
    rows.push({
      kind: 'kv',
      text: t(`event.${def.id}.do${i}`),
      value: choiceEffects(c),
    });
  });
  rows.push({
    kind: 'kv',
    text: t('event.command'),
    value: t('ui.ground.event.command_fx'),
    art: { key: groundIconKey('take_command') },
  });
  if (m.support?.orbital) rows.push({ kind: 'dim', text: t('ui.ground.event.command_strike') });
  const drafted = m.support?.reinforce?.length ?? 0;
  if (drafted > 0) {
    rows.push({ kind: 'dim', text: t('ui.ground.event.command_cinders', { count: drafted }) });
  }
  return rows;
}

/** The event card's buttons: one a choice and Take Command; each runs `answerMissionEvent` through `answer`. */
export function eventCardActions(
  state: ColonyState,
  m: Mission,
  minute: number,
  answer: (choice: number | 'command') => void,
  cycleTimers: () => void,
): PanelAction[] {
  if (!m.event || !eventOpen(m)) return [];
  const def = getMidEvent(m.event.kind);
  if (!def) return [];
  const out: PanelAction[] = def.choices.map((_, i) => {
    const r = canPerform(state, { type: 'answerMissionEvent', missionId: m.id, choice: i }, minute);
    return {
      id: `choice_${i}`,
      labelKey: `event.${def.id}.do${i}`,
      enabled: r.ok,
      ...(r.ok ? {} : { reasonKey: r.error as string }),
      primary: i === safeChoice(m.event as NonNullable<Mission['event']>),
      onClick: () => answer(i),
    };
  });
  const r = canPerform(
    state,
    { type: 'answerMissionEvent', missionId: m.id, choice: 'command' },
    minute,
  );
  out.push({
    id: 'command',
    labelKey: 'event.command',
    enabled: r.ok,
    ...(r.ok ? {} : { reasonKey: r.error as string }),
    onClick: () => answer('command'),
  });
  out.push(timersAction(state, cycleTimers));
  return out;
}

export type TimersMode = 'standard' | 'doubled' | 'off';
/** The relaxed-timers setting now. */
export const timersMode = (state: Pick<ColonyState, 'ground'>): TimersMode =>
  state.ground.relaxed ?? 'standard';
/** The next setting in the cycle: standard, doubled windows, off. */
export const nextTimersMode = (m: TimersMode): TimersMode =>
  m === 'standard' ? 'doubled' : m === 'doubled' ? 'off' : 'standard';

/** The button that cycles the relaxed-timers setting (accessibility: windows doubled, or switched off). */
export function timersAction(state: ColonyState, cycle: () => void): PanelAction {
  return {
    id: 'timers',
    labelKey: 'ui.ground.action.timers',
    vars: { mode: t(`ui.ground.timers.${timersMode(state)}`) },
    enabled: true,
    onClick: cycle,
  };
}

/** The banner's line for an open event (the squad waits on a word), and whether it counts down. */
export function eventStripText(state: ColonyState, m: Mission, nowMs: number): string | null {
  if (!groundWarOn(state) || !m.event || !eventOpen(m)) return null;
  const left = eventSecondsLeft(state, m, nowMs);
  const event = t(`event.${m.event.kind}.name`);
  const place = placeLabel(state, m.hex);
  return left === null
    ? t('ui.ground.strip.event_waits', { event, place })
    : t('ui.ground.strip.event', { event, place, time: clockText(left) });
}

// --- the rooms --------------------------------------------------------------------------------------------------------
/** When the Drop Bay's next drop frees up (the oldest of today's drops leaves the rolling day), or null with one free. */
function nextDropIn(state: ColonyState, now: number): number | null {
  if (dropsLeft(state, now) > 0) return null;
  const today = state.ground.drops.filter((d) => d > now - DAY_MINUTES);
  const oldest = Math.min(...today);
  return Number.isFinite(oldest) ? oldest + DAY_MINUTES - now : null;
}

/** The Drop Bay's section: drops today, Cinders ready, the course, and a Vigil that closes a region to drops. */
function dropBayRows(state: ColonyState, minute: number): Row[] {
  const rows: Row[] = [{ kind: 'head', text: t('ui.ground.room.drops') }];
  const allowed = dropsAllowed(state);
  const used = Math.min(dropsInDay(state, minute), allowed);
  rows.push({
    kind: 'kv',
    text: t('ui.ground.room.drops_today'),
    value: t('ui.ground.room.of', { n: used, max: allowed }),
    art: { key: groundIconKey('cinder') },
  });
  const wait = nextDropIn(state, minute);
  if (wait !== null) {
    rows.push({ kind: 'dim', text: t('ui.ground.room.next_drop', { time: spanText(wait) }) });
  }
  const all = state.colonists.filter((c) => c.soldier?.active && isCinder(c));
  const ready = readyCinders(state, minute);
  rows.push({
    kind: 'kv',
    text: t('ui.ground.room.cinders_ready'),
    value: t('ui.ground.room.of', { n: ready.length, max: all.length }),
  });
  for (const c of all) {
    const ok = ready.includes(c);
    rows.push({
      kind: ok ? 'text' : 'dim',
      text: cinderName(c),
      art: { key: groundIconKey('cinder'), dim: !ok },
    });
  }
  const course = state.colonists.filter(
    (c) => c.soldier?.active && (c.soldier.cinderUntil ?? 0) > minute,
  );
  if (course.length > 0) {
    rows.push({ kind: 'head', text: t('ui.ground.room.course') });
    for (const c of course) {
      rows.push({
        kind: 'kv',
        text: cinderName(c),
        value: spanText((c.soldier?.cinderUntil ?? minute) - minute),
      });
    }
  }
  rows.push({ kind: 'dim', text: t('ui.ground.room.drops_note') });
  for (const v of state.vault.vigils) {
    if (!v.active) continue;
    const key = `eden.region.${v.region}`;
    rows.push({
      kind: 'warn',
      text: t('ui.ground.room.vigil', { region: hasKey(key) ? t(key) : v.region }),
    });
  }
  return rows;
}

/** The Weapons Deck's section: Charge held, when the next one is made, and whether the Deck is staffed. */
function weaponsRows(state: ColonyState, minute: number): Row[] {
  // What the Deck keeps does not drop with its power.
  const cap = builtChargeCap(state);
  const held = Math.min(state.ground.charge, cap);
  const rows: Row[] = [
    { kind: 'head', text: t('ui.ground.room.charge') },
    {
      kind: 'kv',
      text: t('ui.ground.room.charge_held'),
      value: t('ui.ground.room.of', { n: held, max: cap }),
      art: { key: groundIconKey(held > 0 ? 'charge' : 'charge_empty') },
    },
  ];
  if (cap > 0)
    rows.push({ kind: 'bar', text: '', frac: held / cap, tone: held > 0 ? 'good' : 'bad' });
  if (cap > 0 && held >= cap) {
    rows.push({ kind: 'dim', text: t('ui.ground.room.charge_full') });
  } else if (cap > 0 && !weaponsDeckStaffed(state, minute)) {
    rows.push({ kind: 'warn', text: t('ui.ground.room.charge_unstaffed') });
  } else if (cap > 0) {
    rows.push({
      kind: 'kv',
      text: t('ui.ground.room.charge_next'),
      value: spanText(Math.max(0, CHARGE_REFILL_MINUTES - state.ground.chargeProgress)),
    });
  }
  rows.push({ kind: 'dim', text: t('ui.ground.room.charge_note') });
  return rows;
}

/** The Hangar's section: the units it holds, what is out on a sortie or in repair, and its room. */
function hangarRows(state: ColonyState, minute: number): Row[] {
  const cap = hangarCapacity(state);
  const rows: Row[] = [
    { kind: 'head', text: t('ui.ground.room.hangar') },
    {
      kind: 'kv',
      text: t('ui.ground.room.hangar_held'),
      value: t('ui.ground.room.of', { n: berthsUsed(state), max: cap }),
    },
  ];
  const parked = new Map<string, number>();
  for (const id of Object.keys(SUPPORT_GEAR)) {
    const n = unitCount(state, id);
    if (n > 0) parked.set(id, n);
  }
  for (const [id, n] of parked) {
    rows.push({
      kind: 'kv',
      text: unitName(id),
      value: t('ui.ground.room.parked', { n }),
      art: { key: groundIconKey(`unit.${id}` as GroundIcon) },
    });
  }
  if (parked.size === 0) rows.push({ kind: 'dim', text: t('ui.ground.room.hangar_empty') });
  for (const m of state.missions) {
    if (!m.supportId) continue;
    rows.push({
      kind: 'kv',
      text: unitName(m.supportId),
      value: t('ui.ground.room.out', { place: placeLabel(state, m.hex) }),
      art: { key: groundIconKey(`unit.${m.supportId}` as GroundIcon) },
    });
  }
  for (const r of state.ground.repair) {
    const id = Object.keys(SUPPORT_GEAR).find((k) => SUPPORT_GEAR[k] === r.item);
    rows.push({
      kind: 'warn',
      text: t('ui.ground.room.repair', {
        unit: id ? unitName(id) : r.item,
        time: spanText(Math.min(SUPPORT_REPAIR_MINUTES, Math.max(0, r.readyAt - minute))),
      }),
    });
  }
  rows.push({ kind: 'dim', text: t('ui.ground.room.hangar_note') });
  return [...rows, ...craftRows(state)];
}

/** What the ground war's rooms add to their sheet (the Drop Bay, the Weapons Deck, the Hangar); nothing for others or in Act I. */
export function groundRoomRows(state: ColonyState, room: Room, minute: number): Row[] {
  if (!groundWarOn(state) || room.construction) return [];
  switch (room.type) {
    case 'drop_bay':
      return dropBayRows(state, minute);
    case 'weapons_deck':
      return weaponsRows(state, minute);
    case 'hangar':
      return hangarRows(state, minute);
    default:
      return [];
  }
}

// --- the drop sheet ---------------------------------------------------------------------------------------------------
/** Why a drop into this hex cannot go now, in words (a Vigil's watch, no drops left, no Bay), or null. */
export function dropRefusalText(state: ColonyState, hex: string, minute: number): string | null {
  const why = dropRefusal(state, hex, minute);
  return why ? t(why) : null;
}

/** The drop's rows on a briefing: today's drops, what the landing is like, and a Vigil's refusal in plain words. */
export function dropRows(state: ColonyState, hex: string, minute: number): Row[] {
  if (!groundWarOn(state)) return [];
  const allowed = dropsAllowed(state);
  const rows: Row[] = [
    { kind: 'head', text: t('ui.ground.drop.head') },
    {
      kind: 'kv',
      text: t('ui.ground.room.drops_today'),
      value: t('ui.ground.room.of', {
        n: Math.min(dropsInDay(state, minute), allowed),
        max: allowed,
      }),
      art: { key: groundIconKey('cinder') },
    },
    {
      kind: 'dim',
      text: t('ui.ground.drop.landing', { ap: DROP_LANDING_AP, ammo: DROP_AMMO_PENALTY }),
    },
  ];
  const why = dropRefusalText(state, hex, minute);
  if (why) rows.push({ kind: 'warn', text: why });
  return rows;
}

/** A drop to answer a counterattack's warning: who goes. */
export interface DropDefense {
  attackId: string;
  soldierIds: string[];
}

/** The strongest ready Cinders for a defense drop (at most five). */
export function defenseCrew(state: ColonyState, minute: number): string[] {
  return readyCinders(state, minute)
    .sort((a, b) => (b.soldier?.xp ?? 0) - (a.soldier?.xp ?? 0) || a.id.localeCompare(b.id))
    .slice(0, DEFENSE_DROP_MAX)
    .map((c) => c.id);
}

/**
 * The drop sheet for a counterattack's warning: the team's strength is added to the hex's garrison in full for that
 * strike; the Drop Bay's day and a Vigil's watch refuse it with their reason. Null when the warning is gone.
 */
export function dropDefenseSheet(
  state: ColonyState,
  dd: DropDefense,
  minute: number,
): SheetModel | null {
  const atk: Attack | undefined = state.aegis.attacks.find((a) => a.id === dd.attackId);
  if (!atk || atk.status !== 'warning' || atk.hex === null || !groundWarOn(state)) return null;
  const place = placeLabel(state, atk.hex);
  const rows: Row[] = [
    {
      kind: 'title',
      text: t('ui.ground.drop.defend_title', { place }),
      art: { key: groundIconKey('cinder') },
    },
    {
      kind: 'sub',
      text: t('ui.ground.drop.defend_sub', { time: spanText(Math.max(0, atk.landAt - minute)) }),
    },
    { kind: 'text', text: t('ui.ground.drop.defend_note') },
    ...dropRows(state, atk.hex, minute).slice(1),
  ];
  rows.push({
    kind: 'head',
    text: t('ui.ground.drop.team', { count: dd.soldierIds.length, max: DEFENSE_DROP_MAX }),
  });
  for (const id of dd.soldierIds) {
    const c = state.colonists.find((x) => x.id === id);
    if (c) rows.push({ kind: 'text', text: cinderName(c), art: { key: groundIconKey('cinder') } });
  }
  if (dd.soldierIds.length === 0) rows.push({ kind: 'dim', text: t('ui.ground.drop.no_team') });
  else {
    rows.push({
      kind: 'kv',
      text: t('ui.ground.drop.adds'),
      value: String(Math.round(teamStrength(state, dd.soldierIds, minute))),
    });
  }
  const action = { type: 'dropToDefend' as const, attackId: atk.id, soldierIds: dd.soldierIds };
  const r = dd.soldierIds.length === 0 ? null : canPerform(state, action, minute);
  const actions: SheetAction[] = [
    {
      id: 'drop',
      labelKey: 'ui.ground.action.drop',
      enabled: r?.ok === true,
      ...(r && !r.ok
        ? { reasonKey: r.error as string }
        : r === null
          ? { reasonKey: 'ui.ground.reason.no_team' }
          : {}),
      primary: true,
      command: { kind: 'dispatch', action },
    },
    {
      id: 'team',
      labelKey: 'ui.ground.action.team',
      vars: { count: dd.soldierIds.length },
      enabled: true,
      command: { kind: 'ui', id: 'dd_pick' },
    },
    {
      id: 'back',
      labelKey: 'ui.squads.action.back',
      enabled: true,
      command: { kind: 'ui', id: 'dd_back' },
    },
  ];
  return { rows, actions };
}

// --- the war table ----------------------------------------------------------------------------------------------------
/** Did this resolution destroy a Foundry: a Sabotage of a hex that held one before and holds none now? */
export function razedFoundry(
  before: ColonyState,
  after: ColonyState,
  e: { kind: MissionKind; hex: string },
): boolean {
  const feature = (s: ColonyState) => s.eden.hexes.find((h) => `${h.q},${h.r}` === e.hex)?.feature;
  return e.kind === 'sabotage' && feature(before) === 'foundry' && feature(after) !== 'foundry';
}

// --- the soldier sheet -------------------------------------------------------------------------------------------------
/** The Cinder section of a soldier's sheet: the badge, the course and its time, or the offer to train (Act II). */
export function cinderRows(state: ColonyState, c: Colonist, minute: number): Row[] {
  if (!groundWarOn(state) || !c.soldier) return [];
  const rows: Row[] = [{ kind: 'head', text: t('ui.ground.cinder.head') }];
  if (isCinder(c)) {
    rows.push({
      kind: 'text',
      text: t('ui.ground.cinder.is'),
      art: { key: groundIconKey('cinder') },
    });
    rows.push({ kind: 'dim', text: t('ui.ground.cinder.is_note') });
    return rows;
  }
  const left = (c.soldier.cinderUntil ?? 0) - minute;
  if (left > 0) {
    rows.push({
      kind: 'kv',
      text: t('ui.ground.cinder.course'),
      value: spanText(left),
      art: { key: groundIconKey('cinder'), dim: true },
    });
    return rows;
  }
  rows.push({ kind: 'dim', text: t('ui.ground.cinder.train_note') });
  if (!state.rooms.some((r) => r.type === 'drop_bay')) {
    rows.push({ kind: 'dim', text: t('ui.ground.cinder.no_bay') });
  }
  return rows;
}

/** The sheet's Train as a Cinder button: judged by the rules (a working Drop Bay, aboard, not already one). */
export function cinderActions(state: ColonyState, c: Colonist, minute: number): SheetAction[] {
  if (!groundWarOn(state) || !c.soldier || isCinder(c)) return [];
  if ((c.soldier.cinderUntil ?? 0) > minute) return [];
  if (!state.rooms.some((r) => r.type === 'drop_bay')) return [];
  const action = { type: 'trainCinder' as const, colonistId: c.id };
  const r = canPerform(state, action, minute);
  return [
    {
      id: 'train_cinder',
      labelKey: 'ui.ground.action.train_cinder',
      enabled: r.ok,
      ...(r.ok ? {} : { reasonKey: r.error as string }),
      command: { kind: 'dispatch', action },
    },
  ];
}
