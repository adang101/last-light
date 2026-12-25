/**
 * What a screen needs of the calls (M4k): the open cards with their time left and everything a card shows before launch,
 * the pairs, and a squad's briefing. The cards read the state directly and are cheap enough to build every frame;
 * `callBriefing` tries the launch on a copy, so it is for when a squad is being chosen. A false call's truth is never in
 * anything returned here: only the odds Wren gives.
 */
import { CALL_PARTIAL_PAY, getArchetype, getTwist } from '../../data/calls';
import type { ArchetypeId, TwistId } from '../../data/calls';
import { MAX_ACTIVE_MISSIONS, MIN_SQUAD } from '../../data/missions/balance';
import { ENEMY_VALUE } from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import { getModifier } from '../../data/missions/modifiers';
import type { ModifierId } from '../../data/missions/modifiers';
import { applyAction } from '../colony/actions';
import { isAboard } from '../colony/colonists';
import type {
  Call,
  CallPay,
  ColonyErrorKey,
  ColonyState,
  Doctrine,
  IntelLevel,
  MissionKind,
  MissionMode,
  RegionId,
} from '../colony/types';
import { isUnlocked } from '../campaign/state';
import { parseHexKey } from '../eden/hex';
import { intelOf } from '../missions/intel';
import { briefingOdds, oddsFor } from '../missions/plan';
import { actOfState } from '../signal/state';
import { hasLeader, needsLeader, notReady, squadSlots } from '../soldiers/readiness';
import { callPods, callStrength } from './garrison';
import { callById, guestState } from './mission';

export interface CallCard {
  id: string;
  archetype: ArchetypeId;
  nameKey: string;
  /** Wren's opening line, the one drawn for this call. */
  lineKey: string;
  kind: MissionKind;
  /** The battle mission type, when it is not the kind's own (`rescue`, `hack_relay`). */
  battle?: string;
  hex: string;
  region: RegionId;
  openedAt: number;
  closesAt: number;
  minutesLeft: number;
  /** A squad has it: the clock no longer runs against it. */
  missionId: string | null;
  twist: {
    id: TwistId;
    nameKey: string;
    descKey: string;
    /** For the description: the wave's turn, the odds of a trap, the guest. */
    vars: { turn?: number; odds?: number; givenKey?: string; familyKey?: string };
  };
  modifier: ModifierId | null;
  garrison: {
    /** G as auto-resolve weighs it, without whatever a false call hides. */
    strength: number;
    intel: IntelLevel;
    /** From partial intel: the pods on the map at the start (no second wave, no bait). */
    podCount: number | null;
    /** With full intel: every pod's units. */
    pods: Pod[] | null;
  };
  pay: CallPay;
  payKey: string;
  payVars: Record<string, string | number>;
  costKey: string;
  chain: number;
  /** The other call of a pair: one squad cannot take both. */
  pairedWith: string | null;
  /** Some of these people went to ground before. */
  theirs: boolean;
  silentOnly: boolean;
  /** Why no squad can be sent right now, or null. */
  refusal: ColonyErrorKey | null;
}

const regionAt = (s: Pick<ColonyState, 'eden'>, hex: string): RegionId => {
  const at = parseHexKey(hex);
  return (
    s.eden.hexes.find((h) => h.q === at?.q && h.r === at?.r)?.region ?? ('ashfall_canyon' as const)
  );
};

/** Why no squad at all could be sent to this call right now (the card's greyed button says it). */
export function callRefusal(s: ColonyState, c: Call, minute = s.minute): ColonyErrorKey | null {
  if (c.missionId !== undefined) return 'colony.error.call_taken';
  if (minute >= c.closesAt) return 'colony.error.call_gone';
  if (!isUnlocked(s, 'missions')) return 'colony.error.story_locked';
  if (s.missions.length >= Math.max(MAX_ACTIVE_MISSIONS, squadSlots(s))) {
    return 'colony.error.mission_squad_limit';
  }
  if (guestState(s, c) === 'away') return 'colony.error.call_guest_away';
  const kind = getArchetype(c.archetype).kind;
  if (kind === 'capture' && s.eden.settlements.length === 0) return 'colony.error.mission_no_base';
  const ready = s.colonists.filter(
    (x) =>
      x.soldier?.active === true &&
      isAboard(s, x) &&
      notReady(x.soldier, minute) === null &&
      !c.spent?.includes(x.id),
  );
  if (ready.length < MIN_SQUAD) return 'colony.error.call_no_squad';
  if (kind === 'capture' && !ready.some((x) => x.soldier?.classId === 'engineer')) {
    return 'colony.error.mission_no_engineer';
  }
  if (needsLeader(s) && !hasLeader(ready.map((x) => x.soldier!))) {
    return 'colony.error.mission_no_leader';
  }
  return null;
}

function payVars(s: ColonyState, c: Call): Record<string, string | number> {
  const p = c.pay;
  return {
    alloys: p.alloys ?? 0,
    data: p.data ?? 0,
    salvage: p.salvage ?? 0,
    colonists: p.colonists ?? 0,
    hexes: p.intel?.length ?? 0,
    detection: p.detection ?? 0,
    signature: p.signature ?? 0,
    gear: p.gear ? 'yes' : 'none',
    lead: c.lead ? 'yes' : 'none',
    region: p.intelRegion ?? regionAt(s, c.hex),
  };
}

function card(s: ColonyState, c: Call, minute: number): CallCard {
  const a = getArchetype(c.archetype);
  const t = getTwist(c.twist);
  const intel = intelOf(s, c.hex, minute);
  const guest = c.guestId === undefined ? undefined : s.colonists.find((x) => x.id === c.guestId);
  // Bait is never counted here, whatever the truth of it.
  const pods = callPods(c, false);
  const act1Noise = a.cost.id === 'noise' && actOfState(s) < 2;
  return {
    id: c.id,
    archetype: c.archetype,
    nameKey: a.nameKey,
    lineKey: a.openKeys[c.line] ?? a.openKeys[0],
    kind: a.kind,
    ...(a.battle ? { battle: a.battle } : {}),
    hex: c.hex,
    region: regionAt(s, c.hex),
    openedAt: c.openedAt,
    closesAt: c.closesAt,
    minutesLeft: Math.max(0, c.closesAt - minute),
    missionId: c.missionId ?? null,
    twist: {
      id: c.twist,
      nameKey: t.nameKey,
      descKey: t.descKey,
      vars: {
        ...(c.waveTurn !== undefined ? { turn: c.waveTurn } : {}),
        ...(c.trapOdds !== undefined ? { odds: c.trapOdds } : {}),
        ...(guest ? { givenKey: guest.givenKey, familyKey: guest.familyKey } : {}),
      },
    },
    modifier: c.modifier && getModifier(c.modifier) ? c.modifier : null,
    garrison: {
      strength: Math.round(callStrength(c, s.campaign.act, false)),
      intel,
      // A second wave is in neither: the twist's own line says it comes, as on the map at the start.
      podCount: intel === 'none' ? null : pods.length,
      pods: intel === 'full' ? pods : null,
    },
    pay: { ...c.pay },
    payKey: a.payKey,
    payVars: payVars(s, c),
    costKey: act1Noise ? `${a.costKey}_act1` : a.costKey,
    chain: c.chain,
    pairedWith: c.pair !== undefined && callById(s, c.pair) ? c.pair : null,
    theirs: c.theirs === true,
    silentOnly: a.silent === true,
    refusal: callRefusal(s, c, minute),
  };
}

/** The calls on the board at `minute`, the one closing first leading. */
export function callCards(s: ColonyState, minute = s.minute): CallCard[] {
  return (s.calls?.open ?? [])
    .filter((c) => c.missionId !== undefined || c.closesAt > minute)
    .map((c) => card(s, c, minute))
    .sort((a, b) => a.closesAt - b.closesAt || (a.id < b.id ? -1 : 1));
}

export function callCard(s: ColonyState, id: string, minute = s.minute): CallCard | null {
  const c = callById(s, id);
  return c ? card(s, c, minute) : null;
}

/** The pairs on the board (both calls still standing), to be shown side by side. */
export function callPairs(s: Pick<ColonyState, 'calls'>): [string, string][] {
  return (s.calls?.open ?? []).flatMap((c) =>
    c.pair !== undefined && callById(s, c.pair) && c.id === `call${c.n}` && c.n < numberOf(c.pair)
      ? [[c.id, c.pair] as [string, string]]
      : [],
  );
}

const numberOf = (id: string): number => Number(id.slice('call'.length));

/** Units of a pod list by value, for a screen that wants to show the heaviest first. */
export const byWeight = (pod: Pod): string[] =>
  [...pod].sort((a, b) => (ENEMY_VALUE[b] ?? 0) - (ENEMY_VALUE[a] ?? 0));

export interface CallBriefing {
  /** Why this squad cannot be launched, or null. */
  refusal: ColonyErrorKey | null;
  strength: number;
  garrison: number;
  chance: number;
  /** False call: the chance if the beacon is bait. */
  chanceIfTrap: number | null;
  /** What a partial success pays, as a share of the terms. */
  partialShare: number;
}

/** A squad's odds against a call, and why it cannot go. Tries the launch on a copy: not for every frame. */
export function callBriefing(
  s: ColonyState,
  id: string,
  soldierIds: string[],
  opts: { doctrine?: Doctrine; mode?: MissionMode; supportId?: string; drop?: boolean } = {},
): CallBriefing | null {
  const c = callById(s, id);
  if (!c) return null;
  const a = getArchetype(c.archetype);
  const doctrine = opts.doctrine ?? (a.silent ? 'silent' : 'standard');
  const tried = applyAction(
    s,
    {
      type: 'launchMission',
      kind: a.kind,
      hex: c.hex,
      soldierIds,
      mode: opts.mode ?? 'auto',
      doctrine,
      callId: c.id,
      ...(opts.supportId ? { supportId: opts.supportId } : {}),
      ...(opts.drop ? { drop: true } : {}),
    },
    s.minute,
  );
  const m = {
    kind: a.kind,
    hex: c.hex,
    soldierIds,
    supportId: opts.supportId ?? null,
    doctrine,
    callId: c.id,
    ...(c.modifier ? { modifiers: [c.modifier] } : {}),
  };
  const odds = briefingOdds(s, m, s.minute);
  let chanceIfTrap: number | null = null;
  if (c.twist === 'false_call') {
    const as = (trap: boolean): ColonyState => ({
      ...s,
      calls: { ...s.calls!, open: s.calls!.open.map((x) => (x.id === id ? { ...x, trap } : x)) },
    });
    const bait = as(true);
    chanceIfTrap = oddsFor(bait, m, intelOf(bait, c.hex, s.minute), s.minute, true).chance;
  }
  return {
    refusal: tried.ok ? null : (tried.error as ColonyErrorKey),
    strength: odds.strength,
    garrison: odds.garrison,
    chance: odds.chance,
    chanceIfTrap,
    partialShare: CALL_PARTIAL_PAY,
  };
}
