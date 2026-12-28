/**
 * The mission briefing (pure): the sheet the player reads before sending a squad. It lists the squad, the doctrine
 * and the mode, the odds with every modifier (`briefingOdds`), the intel and a nudge to scout, the time out, on target
 * and back, the loot to expect and the garrison as the intel gives it. The Launch action is judged by the colony
 * rules (`canPerform`); a refusal shows the rule's reason.
 */
import {
  CHANCE_MAX,
  CHANCE_MIN,
  DOCTRINES,
  SIGNAL_DOCTRINES,
  INTEL_BONUS,
  INTEL_FULL_MINUTES,
  MANUAL_WAIT_MINUTES,
  MAX_SQUAD,
  MIN_SQUAD,
  MISSION_MINUTES,
  MISSION_XP,
  STORY_BOSS_CHANCE_MAX,
  HAND_FIELD,
} from '../../data/missions/balance';
import { MISSION_SPIKE, OVERWHELMING_FACTOR } from '../../data/signal/balance';
import { t } from '../../i18n';
import { sheetRows } from '../story/pages';
import {
  signalDoctrineFits,
  silentNoticeChance,
  suppressorCarriers,
} from '../../shared/signal/spikes';
import { signalOn } from '../../shared/signal/state';
import { sweeping } from '../../shared/signal/sweeps';
import { colonyKeys } from '../colony/art';
import {
  alertTier,
  autoXp,
  briefingOdds,
  canPerform,
  departureFor,
  garrisonOf,
  intelOf,
  isWounded,
  fighting,
  lootFor,
  soldierStrength,
  timeoutResolveAt,
} from '../../shared/colony';
import type {
  ColonyAction,
  ColonyState,
  Doctrine,
  IntelLevel,
  MissionKind,
  MissionMode,
  MissionOdds,
  StockId,
} from '../../shared/colony';
import { openSiteAt } from '../../shared/colony';
import { getArchetype } from '../../data/calls';
import { callBriefing, callById, callCard } from '../../shared/calls';
import type { CallCard } from '../../shared/calls';
import { callLoot, walkHomeMinutes } from '../../shared/calls/mission';
import { garrisonLine, payLine, soldiersOutRows, twistLine } from '../calls/model';
import { resourceName } from '../colony/colonyText';
import { factorsOf } from '../../shared/ground/effects';
import { dropReturnAt } from '../../shared/missions/travel';
import { notReady } from '../../shared/soldiers/readiness';
import { isCinder } from '../../shared/ground/rules';
import { DROP_MINUTES } from '../../data/ground/balance';
import { supportTravelFactor } from '../../shared/ground/units';
import {
  availableUnits,
  briefingGroundRows,
  dropRows,
  previewModifiers,
  supportChoices,
  unitName,
} from '../ground/groundModel';
import type { SupportChoices } from '../ground/groundModel';
import { groundWarOn } from '../../shared/ground/effects';
import { colonistName, isAboard } from '../../shared/colony/colonists';
import { parseHexKey } from '../../shared/eden/hex';
import { edenIndex, hexAt } from '../../shared/eden/rules';
import { getTerrainDef } from '../../data/eden/terrain';
import type { ClassId, RankId } from '../../shared/types';
import type { Row } from '../colony/colonyText';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { chanceBand, chanceText, lootText, placeLabel, spanText } from './squadText';

export const DOCTRINE_ORDER: readonly Doctrine[] = ['cautious', 'standard', 'aggressive'];
/** Act II's two doctrines (M4d), after the three: the Signal makes them worth choosing. */
export const SIGNAL_DOCTRINE_ORDER: readonly Doctrine[] = [
  ...DOCTRINE_ORDER,
  'silent',
  'overwhelming',
];

/**
 * The doctrines the briefing offers: the three of Act I, and from Act II Silent and Overwhelming force, for a mission that
 * makes noise (a Scout, a Kindling recovery or a pickup does not) and that the squad resolves itself (not a battle fought by
 * hand). With no `kind` the full Act II list is returned.
 */
export const doctrinesFor = (
  state: Pick<ColonyState, 'aegis'>,
  kind?: MissionKind,
  mode: MissionMode = 'auto',
): readonly Doctrine[] =>
  signalOn(state) && (kind === undefined || signalDoctrineFits(kind, mode))
    ? SIGNAL_DOCTRINE_ORDER
    : DOCTRINE_ORDER;
export const MODES: readonly MissionMode[] = ['auto', 'manual'];

/** What the player has chosen so far in a briefing. */
export interface Draft {
  soldierIds: string[];
  doctrine: Doctrine;
  mode: MissionMode;
  /** The Hangar's support unit that goes with the squad (M4e): a drone, a turret kit, a Mule or a Bulldog. */
  supportId?: string | null;
  /** A Cinder drop (M4e): the squad is Cinders only and goes down in pods, 15 minutes, with no evac zone. */
  drop?: boolean;
  /** Support planned with the launch (M4e, Auto only). */
  orbital?: boolean;
  medevac?: boolean;
  reinforce?: boolean;
  /** The call from Eden this squad answers (M4k): its garrison, terms, twist and clock are the call's. */
  callId?: string;
}

export interface SquadCandidate {
  id: string;
  name: string;
  classId: ClassId;
  rank: RankId;
  wounded: boolean;
  /** Minutes of wound left (0 when fit). */
  woundMinutes: number;
  strength: number;
}

/** Soldiers who could go: on the roster, aboard and not out on a mission. Ready first (strongest first), then wounded. */
export function squadCandidates(
  state: ColonyState,
  minute: number,
  cindersOnly = false,
): SquadCandidate[] {
  const out: SquadCandidate[] = [];
  for (const c of state.colonists) {
    if (!c.soldier?.active || !isAboard(state, c)) continue;
    const r = fighting(c);
    if (cindersOnly && !isCinder(c)) continue;
    out.push({
      id: c.id,
      name: colonistName(c, t),
      classId: r.classId,
      rank: r.rank,
      wounded: isWounded(r, minute),
      woundMinutes: isWounded(r, minute) ? Math.max(0, r.woundedUntil - minute) : 0,
      strength: soldierStrength(r, minute),
    });
  }
  return out.sort(
    (a, b) =>
      Number(a.wounded) - Number(b.wounded) ||
      b.strength - a.strength ||
      a.name.localeCompare(b.name),
  );
}

/** Why this candidate cannot be sent now (tired, resting, on the Cinder course), or null. */
const holdUp = (state: ColonyState, id: string, minute: number) => {
  const r = state.colonists.find((c) => c.id === id)?.soldier;
  return r ? notReady(r, minute) : null;
};

/** A boss briefing's share of a phone's screen. */
const BOSS_SHEET_FRAC = 0.8;

/** The candidates who can be sent now. */
const sendable = (state: ColonyState, list: SquadCandidate[], minute: number): SquadCandidate[] =>
  list.filter((c) => holdUp(state, c.id, minute) === null);

/** When the roster could field a squad but not enough are ready: why the first of them is held up, or null. */
function notEnoughReady(state: ColonyState, minute: number, cindersOnly = false): string | null {
  const all = squadCandidates(state, minute, cindersOnly);
  if (all.length < MIN_SQUAD || sendable(state, all, minute).length >= MIN_SQUAD) return null;
  return all.map((c) => holdUp(state, c.id, minute)).find((why) => why !== null) ?? null;
}

/**
 * The soldiers the briefing offers by default: the strongest `MAX_SQUAD` ready ones (an Engineer in for a Capture).
 * With fewer than `MIN_SQUAD` ready, the wounded who heal soonest fill the squad to four (they count half; the
 * briefing says when they will be fit).
 */
export function defaultDraft(state: ColonyState, kind: MissionKind, minute: number): Draft {
  const all = sendable(state, squadCandidates(state, minute), minute);
  const ready = all.filter((c) => !c.wounded);
  let pick = ready.slice(0, MAX_SQUAD);
  if (kind === 'capture' && !pick.some((c) => c.classId === 'engineer')) {
    const engineer = ready.find((c) => c.classId === 'engineer');
    if (engineer && pick.length > 0) pick = [...pick.slice(0, MAX_SQUAD - 1), engineer];
  }
  if (pick.length < MIN_SQUAD) {
    const hurt = all
      .filter((c) => c.wounded)
      .sort((a, b) => a.woundMinutes - b.woundMinutes || b.strength - a.strength);
    pick = [...pick, ...hurt.slice(0, MIN_SQUAD - pick.length)];
  }
  return { soldierIds: pick.map((c) => c.id), doctrine: 'standard', mode: 'auto' };
}

/** The draft of a Cinder drop: the strongest ready Cinders (up to five), Auto, Standard. */
export function dropDraft(state: ColonyState, minute: number): Draft {
  const ready = sendable(state, squadCandidates(state, minute, true), minute).filter(
    (c) => !c.wounded,
  );
  return {
    soldierIds: ready.slice(0, MAX_SQUAD).map((c) => c.id),
    doctrine: 'standard',
    mode: 'auto',
    drop: true,
  };
}

/** Those who may answer this call: a soldier who went on the other call of a pair cannot. */
export function callCandidates(
  state: ColonyState,
  minute: number,
  callId: string,
): SquadCandidate[] {
  const spent = callById(state, callId)?.spent ?? [];
  return squadCandidates(state, minute).filter((c) => !spent.includes(c.id));
}

/**
 * The draft a call's briefing opens with: the strongest ready soldiers who may go (a Capture's Engineer and Act II's
 * leader in), Auto, Standard, or Silent where the call asks for nothing else. Null when the call has gone.
 */
export function openingCallDraft(state: ColonyState, callId: string, minute: number): Draft | null {
  const c = callById(state, callId);
  if (!c) return null;
  const def = getArchetype(c.archetype);
  const spent = c.spent ?? [];
  const draft = defaultDraft(
    spent.length > 0
      ? { ...state, colonists: state.colonists.filter((x) => !spent.includes(x.id)) }
      : state,
    def.kind,
    minute,
  );
  return { ...draft, callId, ...(def.silent ? { doctrine: 'silent' as const } : {}) };
}

/** A boss is waiting on this hex and this mission is the one against it. */
const bossSite = (state: ColonyState, kind: MissionKind, hex: string): boolean => {
  const site = openSiteAt(state, hex);
  return site?.boss === true && site.kind === kind;
};

/**
 * The draft a briefing opens with. Against a boss it is fought by hand unless the player says otherwise: Auto is
 * capped there, and should be a choice.
 */
export function openingDraft(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  minute: number,
  drop = false,
): Draft {
  const draft = drop ? dropDraft(state, minute) : defaultDraft(state, kind, minute);
  return bossSite(state, kind, hex) ? { ...draft, mode: 'manual' } : draft;
}

/**
 * Whether a Cinder drop into this hex is on offer: the Drop Bay's drops and a Vigil's watch refuse it with the rule's
 * reason, and fewer than four ready Cinders say so.
 */
export function dropGate(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  minute: number,
): { enabled: boolean; reasonKey?: string } {
  const draft = dropDraft(state, minute);
  const check = canPerform(state, launchAction(kind, hex, draft), minute);
  if (check.ok) return { enabled: true };
  if (draft.soldierIds.length < MIN_SQUAD && check.error === 'colony.error.mission_bad_squad') {
    return {
      enabled: false,
      reasonKey: notEnoughReady(state, minute, true) ?? 'ui.ground.reason.few_cinders',
    };
  }
  if (SQUAD_ERRORS.includes(check.error as string)) return { enabled: true };
  return { enabled: false, reasonKey: check.error };
}

/** What a draft's wounded say: how many are ready and hurt, and when enough are fit to make a squad of four. */
export function draftShortfall(
  state: ColonyState,
  d: Draft,
  minute: number,
): { ready: number; wounded: number; fitIn: number } | null {
  const mine = squadCandidates(state, minute).filter((c) => d.soldierIds.includes(c.id));
  const hurt = mine.filter((c) => c.wounded);
  if (hurt.length === 0) return null;
  const ready = mine.length - hurt.length;
  const need = Math.max(1, MIN_SQUAD - ready);
  const times = hurt.map((c) => c.woundMinutes).sort((a, b) => a - b);
  return { ready, wounded: hurt.length, fitIn: times[Math.min(need, times.length) - 1]! };
}

/** Errors that are about who is sent, not where: the briefing sorts them out, so the hex sheet does not refuse for them. */
const SQUAD_ERRORS: readonly string[] = [
  'colony.error.mission_bad_squad',
  'colony.error.soldier_not_enlisted',
  'colony.error.unknown_colonist',
  'colony.error.mission_busy',
  'colony.error.mission_no_engineer',
  'colony.error.soldier_fatigued',
  'colony.error.soldier_resting',
  'colony.error.cinder_course',
];

/**
 * Whether a hex's mission action is on offer: only the target, a busy hex, the squad limit and the like refuse it
 * there (the rules, judged with the best squad the roster could field, wounded included). Who goes, and whether
 * enough are free, is the briefing's business; fewer than four soldiers free at all says so here.
 */
export function hexLaunchGate(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  minute: number,
): { enabled: boolean; reasonKey?: string } {
  const draft = defaultDraft(state, kind, minute);
  const check = canPerform(state, launchAction(kind, hex, draft), minute);
  if (check.ok) return { enabled: true };
  if (!SQUAD_ERRORS.includes(check.error as string))
    return { enabled: false, reasonKey: check.error };
  if (squadCandidates(state, minute).length < MIN_SQUAD) {
    return { enabled: false, reasonKey: 'ui.squads.reason.too_few' };
  }
  const why = notEnoughReady(state, minute);
  return why ? { enabled: false, reasonKey: why } : { enabled: true };
}

/**
 * Whether the colony rules would take this launch now; a refusal carries the rule's reason, with a plainer one when
 * the roster simply has fewer than four soldiers free.
 */
export function launchAvailability(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  draft: Draft,
  minute: number,
): { enabled: boolean; reasonKey?: string } {
  const check = canPerform(state, launchAction(kind, hex, draft), minute);
  if (check.ok) return { enabled: true };
  if (check.error === 'colony.error.mission_bad_squad') {
    if (squadCandidates(state, minute).length < MIN_SQUAD) {
      return { enabled: false, reasonKey: 'ui.squads.reason.too_few' };
    }
    const why = notEnoughReady(state, minute, draft.drop === true);
    if (why && draft.soldierIds.length < MIN_SQUAD) return { enabled: false, reasonKey: why };
  }
  return { enabled: false, reasonKey: check.error };
}

export const launchAction = (kind: MissionKind, hex: string, d: Draft): ColonyAction => ({
  type: 'launchMission',
  kind,
  hex,
  soldierIds: d.soldierIds,
  mode: d.mode,
  ...(d.supportId ? { supportId: d.supportId } : {}),
  ...(d.drop ? { drop: true } : {}),
  ...(d.callId ? { callId: d.callId } : {}),
  // Silent and Overwhelming mean nothing on a mission that makes no noise or is fought by hand: it goes out Standard.
  // A call that asks for Silent keeps it.
  doctrine:
    SIGNAL_DOCTRINES.includes(d.doctrine) &&
    !signalDoctrineFits(kind, d.mode) &&
    !(d.callId && d.doctrine === 'silent')
      ? 'standard'
      : d.doctrine,
});

/** Does the draft hold an Engineer (a Capture needs one)? */
export const hasEngineer = (state: ColonyState, d: Draft): boolean =>
  d.soldierIds.some(
    (id) => state.colonists.find((c) => c.id === id)?.soldier?.classId === 'engineer',
  );

/** The pods of a garrison as the intel shows them: nothing, a count, or every pod's make-up. */
export function garrisonRows(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  intel: IntelLevel,
): Row[] {
  if (intel === 'none') return [{ kind: 'dim', text: t('ui.squads.brief.garrison_unknown') }];
  const pods = garrisonOf(state, kind, hex);
  if (intel === 'partial') {
    return [{ kind: 'text', text: t('ui.squads.brief.garrison_pods', { count: pods.length }) }];
  }
  return pods.map((pod, i) => {
    const counts = new Map<string, number>();
    for (const e of pod) counts.set(e, (counts.get(e) ?? 0) + 1);
    const list = [...counts].map(([id, n]) => t(`ui.squads.brief.unit.${id}`, { n })).join(', ');
    return { kind: 'text' as const, text: t('ui.squads.brief.garrison_pod', { n: i + 1, list }) };
  });
}

/** The "scout first" line under the odds: how much more intel is worth, or how long the full intel lasts. */
export function intelNudge(
  state: ColonyState,
  hex: string,
  intel: IntelLevel,
  minute: number,
): Row {
  if (intel === 'none') {
    return {
      kind: 'warn',
      text: t('ui.squads.brief.nudge_none', {
        partial: INTEL_BONUS.partial,
        full: INTEL_BONUS.full,
      }),
    };
  }
  if (intel === 'partial') {
    return {
      kind: 'warn',
      text: t('ui.squads.brief.nudge_partial', { gain: INTEL_BONUS.full - INTEL_BONUS.partial }),
    };
  }
  const at = state.intel[hex] ?? minute;
  return {
    kind: 'dim',
    text: t('ui.squads.brief.intel_fresh', { time: spanText(INTEL_FULL_MINUTES - (minute - at)) }),
  };
}

const signed = (n: number): string => (n > 0 ? `+${n}%` : `${n}%`);

export interface Briefing {
  sheet: SheetModel;
  /** The odds of the chosen squad; null while fewer than one soldier is chosen. */
  odds: MissionOdds | null;
  /** The intel the roll will see: the hex's at the minute the squad arrives. */
  intel: IntelLevel;
  /** The odds are what an unattended hand-played squad would roll (Cautious), not the chosen doctrine's. */
  ifLeftAlone: boolean;
  /** Minutes until the squad is on the target, and from the target back home. */
  outMinutes: number;
  backMinutes: number;
  /** Minutes the work takes on target (auto only; a hand-played battle has no fixed time). */
  workMinutes: number | null;
  loot: ReturnType<typeof lootFor>;
  launch: { enabled: boolean; reasonKey?: string };
}

/**
 * The Signal's part of a briefing (Act II): the Detection spike the landing makes under this doctrine, a Silent squad's
 * chance of being noticed and the Suppressor note, and the sweep's doubling when one is passing. Empty in Act I, and for
 * a mission that makes no spike.
 */
export function spikeRows(
  state: ColonyState,
  kind: MissionKind,
  draft: Draft,
  minute: number,
  stealth = 0,
): Row[] {
  if (!signalOn(state)) return [];
  const base = MISSION_SPIKE[kind] ?? 0;
  if (base <= 0) return [];
  const silent = draft.doctrine === 'silent' && signalDoctrineFits(kind, draft.mode);
  const loud = draft.doctrine === 'overwhelming' && signalDoctrineFits(kind, draft.mode);
  const spike = silent ? 0 : loud ? base * OVERWHELMING_FACTOR : base;
  const rows: Row[] = [
    {
      kind: 'kv',
      text: t('ui.squads.brief.spike'),
      value:
        spike > 0
          ? t('ui.squads.brief.spike_value', { n: spike })
          : t('ui.squads.brief.spike_none'),
      art: { key: colonyKeys.signalIcon('spike') },
    },
  ];
  if (loud) {
    rows.push({ kind: 'dim', text: t('ui.squads.brief.spike_overwhelming') });
  }
  if (silent) {
    rows.push({
      kind: 'dim',
      text: t('ui.squads.brief.silent_notice', {
        chance: silentNoticeChance(state, draft.soldierIds, stealth),
      }),
    });
    const total = draft.soldierIds.length;
    const have = suppressorCarriers(state, draft.soldierIds);
    if (total > 0) {
      rows.push({
        kind: 'dim',
        text:
          have === total
            ? t('ui.squads.brief.suppressor_all')
            : t('ui.squads.brief.suppressor_some', { n: have, total }),
        art: { key: colonyKeys.signalIcon('suppressor') },
      });
    }
  }
  if (spike > 0 && sweeping(state, minute)) {
    rows.push({ kind: 'warn', text: t('ui.squads.brief.spike_sweep') });
  }
  return rows;
}

/** The briefing's support toggles: each says whether it is ticked, and why it cannot be. */
function supportToggles(c: SupportChoices): SheetAction[] {
  const mark = (on: boolean) => t(on ? 'ui.ground.plan.on' : 'ui.ground.plan.off');
  return (['orbital', 'reinforce', 'medevac'] as const).map((id): SheetAction => {
    const choice = c[id];
    return {
      id: `plan_${id}`,
      labelKey: `ui.ground.action.plan_${id}`,
      vars: { state: mark(choice.on) },
      enabled: choice.reasonKey === null,
      ...(choice.reasonKey ? { reasonKey: choice.reasonKey } : {}),
      primary: false,
      command: { kind: 'ui', id: `brief_plan_${id}` },
    };
  });
}

/**
 * A story mission's own words: the site's name and what the crew is told about it (Wren's brief). What the win means
 * is told after it, not here. A boss's brief, Auto's cap and its counters stand above the buttons.
 */
export function storyBriefRows(state: ColonyState, hex: string): Row[] {
  const site = openSiteAt(state, hex);
  if (!site) return [];
  const top = site.boss ? { top: true } : {};
  return [
    { kind: 'head', text: t(site.nameKey), ...top },
    // M4k: before the Plough, who is still out on a call.
    ...(site.id === 'plough' ? soldiersOutRows(state) : []),
    ...sheetRows(t(site.briefKey)).map((row): Row => ({ ...row, ...top })),
    ...(site.boss
      ? [
          {
            kind: 'warn' as const,
            text: t('ui.squads.brief.boss_cap', { max: STORY_BOSS_CHANCE_MAX }),
            top: true,
          },
        ]
      : []),
    ...site.counterKeys.map((key): Row => ({ kind: 'text', text: t(key), ...top })),
  ];
}

export function briefingModel(
  state: ColonyState,
  kind: MissionKind,
  hex: string,
  draft: Draft,
  minute: number,
): Briefing | null {
  const target = parseHexKey(hex);
  const h = hexAt(edenIndex(state.eden), hex);
  if (!target || !h) return null;
  const doctrine = DOCTRINES[draft.doctrine];
  const dep = departureFor(state, target, minute);
  const call = draft.callId ? callById(state, draft.callId) : undefined;
  if (draft.callId && !call) return null;
  const card = call ? callCard(state, call.id, minute) : null;
  // What the hex rolls (Act II): the modifiers a launch now would carry, and the pace they and the unit set.
  const modifiers = call
    ? call.modifier
      ? [call.modifier]
      : []
    : previewModifiers(state, kind, hex);
  const pace = factorsOf({ modifiers }).travel * supportTravelFactor(draft.supportId);
  const ground = Math.ceil(dep.ground * pace);
  // a drop skips the dropship's leg and the walk: pods, 15 minutes; home on the next shuttle
  const outMinutes = draft.drop
    ? DROP_MINUTES
    : Math.max(0, dep.departAt - minute) + dep.descent + ground;
  const arrival = minute + outMinutes;
  // the support ticked on the briefing: it counts towards the odds and is called as the squad leaves
  const choices =
    groundWarOn(state) && draft.mode === 'auto'
      ? supportChoices(state, draft, hex, modifiers, minute)
      : null;
  const planned = choices
    ? {
        ...(choices.orbital.on ? { orbital: true } : {}),
        ...(choices.reinforce.on ? { reinforce: choices.reinforce.crew } : {}),
        ...(choices.medevac.on ? { medevac: true } : {}),
      }
    : {};
  // The roll sees the hex as it is when the squad arrives, not as it is now.
  const intelNow = intelOf(state, hex, minute);
  const intel = intelOf(state, hex, arrival);
  const auto = draft.mode === 'auto';
  const workMinutes = auto ? Math.ceil(MISSION_MINUTES[kind] * doctrine.duration) : null;
  // Home: the way back, or for a drop the walk to a settlement and the next shuttle from when the work ends.
  const doneAt = arrival + (workMinutes ?? 0);
  // With no dropship the squad walks home.
  const walkHome = call?.twist === 'no_dropship';
  const backMinutes = draft.drop
    ? dropReturnAt(state, hex, doneAt) - doneAt
    : walkHome
      ? walkHomeMinutes(ground)
      : dep.descent + ground;
  // What the modifiers make of the pay (a hand-played battle pays no Hostages or Relic bonus, Timed only if it is beaten).
  const factors = factorsOf({ modifiers }, auto ? undefined : {});
  const extra = { loot: factors.loot, salvage: factors.salvage, cryo: factors.cryo };
  const loot = call
    ? callLoot({ ...call, trap: false }, 'success', auto, draft.doctrine, extra)
    : lootFor(kind, 'success', auto, draft.doctrine, h.feature, false, extra);
  // Hand-played: the battle decides, and a battle nobody fights is rolled on Cautious when the wait runs out.
  const rollDoctrine: Doctrine = auto ? draft.doctrine : 'cautious';
  const rollAt = auto
    ? arrival + (workMinutes ?? 0)
    : (timeoutResolveAt({ kind, contactAt: arrival }) ?? arrival);
  const odds =
    draft.soldierIds.length > 0
      ? briefingOdds(
          state,
          {
            kind,
            hex,
            soldierIds: draft.soldierIds,
            supportId: draft.supportId ?? null,
            doctrine: rollDoctrine,
            ...(modifiers.length > 0 ? { modifiers } : {}),
            ...(Object.keys(planned).length > 0 ? { support: planned } : {}),
            ...(call ? { callId: call.id } : {}),
          },
          minute,
          { intelAt: arrival, rollAt },
        )
      : null;

  const launch = launchAvailability(state, kind, hex, draft, minute);

  // False call: both chances, from the rules' own briefing (the screens never read which is true).
  const chanceIfTrap = (): number | null =>
    call?.twist === 'false_call' && draft.soldierIds.length > 0
      ? (callBriefing(state, call.id, draft.soldierIds, {
          doctrine: rollDoctrine,
          mode: draft.mode,
          ...(draft.supportId ? { supportId: draft.supportId } : {}),
        })?.chanceIfTrap ?? null)
      : null;

  const terrain = t(getTerrainDef(h.terrain).nameKey);
  const site = h.feature ? `${t(`eden.feature.${h.feature}`)}, ${terrain}` : terrain;
  const oddsWord = odds
    ? auto
      ? t('ui.squads.brief.odds_word', { odds: chanceText(odds.chance) })
      : t('ui.squads.brief.odds_word_alone', { odds: chanceText(odds.chance) })
    : '';
  const decays = intelNow !== intel;
  const summary = !odds
    ? t('ui.squads.brief.summary_none')
    : decays
      ? t('ui.squads.brief.sum_decay', {
          odds: oddsWord,
          now: t(`ui.squads.intel.${intelNow}`),
          then: t(`ui.squads.intel.${intel}`),
        })
      : intel === 'none'
        ? t('ui.squads.brief.sum_none', { odds: oddsWord, full: INTEL_BONUS.full })
        : intel === 'partial'
          ? t('ui.squads.brief.sum_partial', {
              odds: oddsWord,
              gain: INTEL_BONUS.full - INTEL_BONUS.partial,
            })
          : t('ui.squads.brief.sum_full', { odds: oddsWord });
  const rows: Row[] = [
    {
      kind: 'title',
      text: card
        ? t('ui.calls.brief_title', { call: t(card.nameKey) })
        : t(draft.drop ? 'ui.ground.drop.title' : 'ui.squads.brief.title', {
            kind: card ? t('ui.calls.from_eden') : t(`mission.kind.${kind}`),
            place: placeLabel(state, hex),
          }),
    },
    {
      kind: 'sub',
      text: card
        ? t('ui.calls.where', {
            kind: card ? t('ui.calls.from_eden') : t(`mission.kind.${kind}`),
            place: placeLabel(state, hex),
          })
        : site,
    },
    ...(card ? callBriefRows(state, card, chanceIfTrap(), odds) : storyBriefRows(state, hex)),
    { kind: 'sub', text: summary },
    {
      kind: 'sub',
      text: t('ui.squads.brief.times', { out: spanText(outMinutes), back: spanText(backMinutes) }),
    },
  ];
  rows.push({ kind: 'head', text: t('ui.squads.brief.odds') });
  if (odds) {
    rows.push({
      kind: 'kv',
      text: t(auto ? 'ui.squads.brief.chance' : 'ui.squads.brief.chance_alone'),
      value: chanceText(odds.chance),
    });
    rows.push({ kind: 'bar', text: '', frac: odds.chance / 100, tone: chanceBand(odds.chance) });
    const p = odds.parts;
    rows.push(
      intel === 'none'
        ? {
            // the number would give the garrison away: blind, only the squad is known
            kind: 'text',
            text: t('ui.squads.brief.part_force_blind', { strength: Math.round(odds.strength) }),
          }
        : {
            kind: 'kv',
            text: t('ui.squads.brief.part_force', {
              strength: Math.round(odds.strength),
              garrison: Math.round(odds.garrison),
            }),
            value: signed(p.base - 50),
          },
    );
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_intel', { level: t(`ui.squads.intel.${intel}`) }),
      value: signed(p.intel),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_doctrine', {
        doctrine: t(`ui.squads.doctrine.${rollDoctrine}`),
      }),
      value: signed(p.doctrine),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.part_alert', { tier: alertTier(state) }),
      value: signed(p.alert),
    });
    // What is added on top: the modifiers, the support ticked, and the officers and recon. The rows sum to the total.
    const modPoints = factorsOf({ modifiers }).chance;
    const supportPoints = factorsOf({ support: planned }).chance;
    const officer = (p.officer ?? 0) - modPoints - supportPoints;
    for (const [key, value] of [
      ['ui.squads.brief.part_mods', modPoints],
      ['ui.squads.brief.part_support', supportPoints],
      ['ui.squads.brief.part_officer', officer],
    ] as const) {
      if (value !== 0) rows.push({ kind: 'kv', text: t(key), value: signed(value) });
    }
    const raw = p.base + p.intel + p.doctrine + p.alert + (p.officer ?? 0);
    if (raw > odds.max) {
      rows.push({
        kind: 'dim',
        text: t(odds.max < CHANCE_MAX ? 'ui.squads.brief.capped_story' : 'ui.squads.brief.capped', {
          max: odds.max,
        }),
      });
    } else if (raw < CHANCE_MIN) {
      rows.push({ kind: 'dim', text: t('ui.squads.brief.floored', { min: CHANCE_MIN }) });
    }
    if (!auto) rows.push({ kind: 'dim', text: t('ui.squads.brief.alone_note') });
    if (decays) {
      rows.push({
        kind: 'warn',
        text: t('ui.squads.brief.intel_decay', {
          now: t(`ui.squads.intel.${intelNow}`),
          then: t(`ui.squads.intel.${intel}`),
        }),
      });
    }
  } else {
    rows.push({ kind: 'dim', text: t('ui.squads.brief.no_odds') });
  }
  if (intel === 'full' && !decays) rows.push(intelNudge(state, hex, intel, arrival));

  rows.push({
    kind: 'head',
    text: t('ui.squads.brief.squad', { count: draft.soldierIds.length, max: MAX_SQUAD }),
  });
  if (kind === 'capture') {
    const engineer = hasEngineer(state, draft);
    rows.push({
      kind: engineer ? 'dim' : 'warn',
      text: t(engineer ? 'ui.squads.brief.engineer_ok' : 'ui.squads.brief.engineer_needed'),
    });
  }
  const gap = draftShortfall(state, draft, minute);
  if (gap) {
    rows.push({
      kind: 'warn',
      text: t('ui.squads.brief.shortfall', {
        ready: gap.ready,
        wounded: gap.wounded,
        time: spanText(gap.fitIn),
      }),
    });
  }
  if (draft.soldierIds.length === 0)
    rows.push({ kind: 'dim', text: t('ui.squads.brief.no_squad') });
  for (const id of draft.soldierIds) {
    const c = state.colonists.find((x) => x.id === id);
    if (!c?.soldier) continue;
    rows.push({
      kind: 'kv',
      text: colonistName(c, t),
      value: `${t(`class.${c.soldier.classId}.name`)}${isWounded(fighting(c), minute) ? `, ${t('ui.squads.brief.wounded_tag')}` : ''}`,
    });
  }

  // M4k: the call's guest goes too, outside the squad's five.
  const guest = state.colonists.find((x) => x.id === call?.guestId);
  if (guest && !draft.soldierIds.includes(guest.id)) {
    rows.push({
      kind: 'kv',
      text: colonistName(guest, t),
      value: t('call.twist.guest.name'),
    });
  }

  rows.push({ kind: 'head', text: t('ui.squads.brief.plan') });
  // a battle you fight yourself is not shaped by the doctrine: its note belongs to auto-resolve
  if (auto) {
    rows.push({
      kind: 'dim',
      text: t(`ui.squads.doctrine.${draft.doctrine}.effect`, {
        chance: signed(doctrine.chance),
        loot: Math.round(doctrine.loot * 100),
        time: Math.round(doctrine.duration * 100),
      }),
      ...(draft.doctrine === 'silent' || draft.doctrine === 'overwhelming'
        ? { art: { key: colonyKeys.signalIcon(draft.doctrine) } }
        : {}),
    });
  }
  rows.push({
    kind: 'dim',
    text: t(`ui.squads.mode.${draft.mode}.effect`, { wait: spanText(MANUAL_WAIT_MINUTES) }),
  });
  const boss = bossSite(state, kind, hex);
  if (boss || (card && !auto)) {
    rows.push({ kind: 'warn', text: t('ui.squads.brief.lost_for_good') });
  }
  rows.push(...spikeRows(state, kind, draft, minute, factors.stealth));
  rows.push({ kind: 'kv', text: t('ui.squads.brief.out'), value: spanText(outMinutes) });
  rows.push({
    kind: 'kv',
    text: t('ui.squads.brief.on_target'),
    value: workMinutes === null ? t('ui.squads.brief.by_hand') : spanText(workMinutes),
  });
  rows.push({ kind: 'kv', text: t('ui.squads.brief.back'), value: spanText(backMinutes) });
  if (card) rows.push(...callPayRows(card, loot));
  else {
    rows.push({
      kind: 'kv',
      text: t('ui.squads.brief.loot'),
      value: lootText(loot) || t('ui.squads.brief.loot_none'),
    });
  }
  rows.push({
    kind: 'kv',
    text: t('ui.squads.brief.xp'),
    value: String(Math.floor((auto ? autoXp(kind, 'success') : MISSION_XP[kind]) * factors.xp)),
  });
  if (draft.drop) rows.push(...dropRows(state, hex, minute));
  rows.push(...briefingGroundRows(state, kind, hex, modifiers, draft.supportId, auto, minute));
  // A call's garrison is its own, the Plough's is all there; any other is partly away from a hand-played fight.
  if (!card && HAND_FIELD[kind] < 1 && openSiteAt(state, hex)?.id !== 'plough') {
    rows.push({ kind: 'dim', text: t('ui.squads.brief.by_hand_part') });
  }
  rows.push({ kind: 'head', text: t('ui.squads.brief.garrison') });
  rows.push(
    ...(card
      ? [{ kind: 'text' as const, text: garrisonLine(card) }]
      : garrisonRows(state, kind, hex, intel)),
  );

  const act = (a: SheetAction): SheetAction => a;
  const actions: SheetAction[] = [
    act({
      id: 'launch',
      labelKey: draft.drop ? 'ui.ground.action.drop' : 'ui.squads.action.launch',
      enabled: launch.enabled,
      ...(launch.reasonKey ? { reasonKey: launch.reasonKey } : {}),
      primary: true,
      command: { kind: 'dispatch', action: launchAction(kind, hex, draft) },
    }),
    act({
      id: 'squad',
      labelKey: 'ui.squads.action.squad',
      vars: { count: draft.soldierIds.length },
      enabled: true,
      command: { kind: 'ui', id: 'brief_squad' },
    }),
    act({
      id: 'doctrine',
      labelKey: 'ui.squads.action.doctrine',
      vars: { doctrine: t(`ui.squads.doctrine.${draft.doctrine}`) },
      enabled: !card?.silentOnly,
      ...(card?.silentOnly ? { reasonKey: 'colony.error.call_silent_only' } : {}),
      command: { kind: 'ui', id: 'brief_doctrine' },
    }),
    act({
      id: 'mode',
      labelKey: `ui.squads.action.mode_${draft.mode}`,
      enabled: true,
      ...(boss || (card && !auto) ? { noteKey: 'ui.squads.brief.lost_for_good' } : {}),
      command: { kind: 'ui', id: 'brief_mode' },
    }),
    // Back stands before the support buttons: with their reasons under them it fell below a short phone's fold.
    act({
      id: 'back',
      labelKey: 'ui.squads.action.back',
      enabled: true,
      command: { kind: 'ui', id: 'brief_back' },
    }),
    ...(draft.drop
      ? [
          act({
            id: 'drop_kind',
            labelKey: 'ui.ground.action.drop_kind',
            vars: { kind: t(`mission.kind.${kind}`) },
            enabled: true,
            command: { kind: 'ui' as const, id: 'brief_kind' },
          }),
        ]
      : []),
    ...(availableUnits(state).length > 0 || draft.supportId
      ? [
          act({
            id: 'support_unit',
            labelKey: 'ui.ground.action.support_unit',
            vars: {
              unit: draft.supportId ? unitName(draft.supportId) : t('ui.ground.brief.unit_none'),
            },
            enabled: true,
            command: { kind: 'ui' as const, id: 'brief_support' },
          }),
        ]
      : []),
    ...(choices ? supportToggles(choices).map(act) : []),
  ];
  // against a boss, Mode and what it risks sit beside Launch: on a short phone the next row is below the fold
  if (boss) {
    const at = actions.findIndex((a) => a.id === 'mode');
    actions.splice(1, 0, ...actions.splice(at, 1));
  }
  return {
    // a boss's brief, cap and counters are read before anything is pressed: the sheet takes more of the screen
    sheet: { rows, actions, ...(boss || card ? { sheetFrac: BOSS_SHEET_FRAC } : {}) },
    odds,
    intel,
    ifLeftAlone: !auto,
    outMinutes,
    backMinutes,
    workMinutes,
    loot,
    launch,
  };
}

/**
 * A call's pay, in the card's own words; and, where this way of going brings home other goods than the terms name
 * (Auto's share, a modifier), what comes home.
 */
function callPayRows(card: CallCard, loot: Partial<Record<StockId, number>>): Row[] {
  const rows: Row[] = [{ kind: 'text', text: t('ui.calls.pays', { pay: payLine(card) }) }];
  const goods = ['alloys', 'data', 'salvage', 'cryo'] as const;
  const terms = (id: StockId): number =>
    id === 'cryo' ? 0 : (card.pay[id as 'alloys' | 'data' | 'salvage'] ?? 0);
  if (goods.some((id) => (loot[id] ?? 0) !== terms(id))) {
    const list = goods
      .filter((id) => (loot[id] ?? 0) > 0)
      .map((id) => t('colony.report.made', { amount: loot[id], resource: resourceName(id) }));
    if (list.length > 0) {
      rows.push({ kind: 'dim', text: t('ui.calls.brief_goods', { loot: list.join(', ') }) });
    }
  }
  return rows;
}

/**
 * What a call's briefing says above the buttons: the twist, a guest by name, both chances for a false call and the long
 * walk home.
 */
function callBriefRows(
  state: ColonyState,
  card: CallCard,
  chanceIfTrap: number | null,
  odds: MissionOdds | null,
): Row[] {
  const rows: Row[] = [
    {
      kind: 'text',
      text: twistLine(state, card),
      art: { key: colonyKeys.regionIcon(`call.twist.${card.twist.id}`) },
    },
  ];
  if (odds && chanceIfTrap !== null) {
    rows.push({
      kind: 'kv',
      text: t('ui.calls.brief_trap'),
      value: t('ui.calls.odds_both', {
        real: chanceText(odds.chance),
        trap: chanceText(chanceIfTrap),
      }),
    });
  }
  if (card.twist.id === 'no_dropship') {
    rows.push({ kind: 'warn', text: t('ui.calls.walk_home') });
  }
  if (getArchetype(card.archetype).survivors !== undefined) {
    rows.push({ kind: 'text', text: t('ui.calls.walk_them_out') });
  }
  return rows.map((r) => ({ ...r, top: true }));
}

/** The next doctrine in the cycle (cautious, standard, aggressive; from Act II also silent and overwhelming). */
export const nextDoctrine = (
  d: Doctrine,
  state?: Pick<ColonyState, 'aegis'>,
  kind?: MissionKind,
  mode: MissionMode = 'auto',
): Doctrine => {
  const order = state ? doctrinesFor(state, kind, mode) : DOCTRINE_ORDER;
  const at = order.indexOf(d);
  return order[(at + 1) % order.length]!;
};

export const nextMode = (m: MissionMode): MissionMode => (m === 'auto' ? 'manual' : 'auto');

/**
 * The draft with its mode switched; Silent or Overwhelming force falls back to Standard where the new mode cannot use it.
 * A Silent-only call (`silentOnly`) keeps Silent in both modes, as the colony's rules ask.
 */
export function switchMode(d: Draft, kind: MissionKind, silentOnly = false): Draft {
  const mode = nextMode(d.mode);
  const lost =
    !silentOnly && SIGNAL_DOCTRINES.includes(d.doctrine) && !signalDoctrineFits(kind, mode);
  return { ...d, mode, doctrine: lost ? 'standard' : d.doctrine };
}

/** Toggle a soldier in or out of the draft; refuses a sixth. Returns the new draft and whether it changed. */
export function toggleSoldier(d: Draft, id: string): { draft: Draft; changed: boolean } {
  if (d.soldierIds.includes(id)) {
    return { draft: { ...d, soldierIds: d.soldierIds.filter((x) => x !== id) }, changed: true };
  }
  if (d.soldierIds.length >= MAX_SQUAD) return { draft: d, changed: false };
  return { draft: { ...d, soldierIds: [...d.soldierIds, id] }, changed: true };
}

/**
 * A briefing for large text on a phone (M4h): the odds stand right under the title, so the buttons (Launch first, the
 * squad's beside it) are on the first screen; the place, the times, every part of the odds and the names follow them.
 */
export function briefingFirst(sheet: SheetModel): SheetModel {
  const [title, site, ...rest] = sheet.rows;
  if (!title || !site) return sheet;
  const summary = rest.findIndex((r) => r.kind === 'sub');
  if (summary < 0) return sheet;
  const after = [site, ...rest.filter((_, i) => i !== summary)].map(
    // a `sub` row first in line would be read as part of the title and stand over the buttons
    (r): Row => (r.kind === 'sub' ? { ...r, kind: 'dim' } : r),
  );
  return { ...sheet, rows: [title, rest[summary]!, ...after], sheetFrac: 1 };
}

/**
 * A call's card for large text on a phone: the title and the odds, then the buttons, then the rest, over the whole
 * screen under the header.
 */
export function actionsSecond(sheet: SheetModel): SheetModel {
  const [title, ...rest] = sheet.rows;
  const odds = rest.findIndex((r) => r.kind === 'kv');
  if (!title || odds < 0) return { ...sheet, sheetFrac: 1 };
  const after = rest
    .filter((_, i) => i !== odds)
    .map((r): Row => ({ ...r, top: false, ...(r.kind === 'sub' ? { kind: 'dim' } : {}) }));
  return { ...sheet, rows: [title, { ...rest[odds]!, top: true }, ...after], sheetFrac: 1 };
}
