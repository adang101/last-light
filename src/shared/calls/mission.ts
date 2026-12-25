/**
 * A call answered (M4k): what the launch checks on top of the mission rules', what the squad's battle pays, and how the
 * call ends when the squad is home. The mission rules call in here; everything else about the mission is theirs.
 */
import {
  CALL_GUEST_INJURY,
  CALL_WALK_FATIGUE,
  CALL_WALK_FACTOR,
  CALL_WALK_MINUTES,
  getArchetype,
  getTwist,
  TRAP_PAY,
} from '../../data/calls';
import { AUTO_LOOT_FACTOR, DOCTRINES, PARTIAL_LOOT_FACTOR } from '../../data/missions/balance';
import { isAboard } from '../colony/colonists';
import type {
  Call,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Doctrine,
  Mission,
  MissionKind,
  MissionOutcome,
  StockId,
} from '../colony/types';
import { isSuccess } from '../missions/autoresolve';
import { isOnline } from '../aegis/online';
import { closeCall } from './step';

export const callById = (s: Pick<ColonyState, 'calls'>, id: unknown): Call | undefined =>
  typeof id === 'string' ? s.calls?.open.find((c) => c.id === id) : undefined;

export const callOf = (
  s: Pick<ColonyState, 'calls'>,
  m: Pick<Mission, 'callId'>,
): Call | undefined => (m.callId === undefined ? undefined : callById(s, m.callId));

/** Can the guest go now? Somebody no longer in the colony is no longer expected: the call goes without them. */
export function guestState(s: ColonyState, c: Pick<Call, 'guestId'>): 'none' | 'ready' | 'away' {
  const g = c.guestId === undefined ? undefined : s.colonists.find((x) => x.id === c.guestId);
  if (!g) return 'none';
  const free = isAboard(s, g) && !g.building && !g.onCall && (g.injuredUntil ?? 0) <= s.minute;
  return free ? 'ready' : 'away';
}

/** Why this call cannot be taken with this launch, beyond the mission rules' own reasons; null when it can. */
export function callLaunchError(
  s: ColonyState,
  c: Call | undefined,
  a: {
    kind: MissionKind;
    hex: string;
    doctrine: Doctrine;
    drop?: boolean;
    soldierIds: readonly unknown[];
  },
): ColonyErrorKey | null {
  if (!c) return 'colony.error.call_gone';
  if (c.missionId !== undefined) return 'colony.error.call_taken';
  if (c.closesAt <= s.minute) return 'colony.error.call_gone';
  const def = getArchetype(c.archetype);
  if (a.kind !== def.kind || a.hex !== c.hex) return 'colony.error.call_mismatch';
  if (def.silent && a.doctrine !== 'silent') return 'colony.error.call_silent_only';
  if (a.drop === true && (c.twist === 'scattered' || c.twist === 'no_dropship')) {
    return 'colony.error.call_no_drop';
  }
  if (a.soldierIds.some((id) => c.spent?.includes(id as string))) {
    return 'colony.error.call_pair_spent';
  }
  // A guest in the squad already is coming along anyway.
  if (!a.soldierIds.includes(c.guestId) && guestState(s, c) === 'away') {
    return 'colony.error.call_guest_away';
  }
  return null;
}

/** The squad has left: the call is theirs, its guest goes with them and its pair cannot have them. */
export function takeCall(s: ColonyState, c: Call, m: Mission): void {
  c.missionId = m.id;
  const partner = c.pair === undefined ? undefined : callById(s, c.pair);
  if (partner) partner.spent = [...new Set([...(partner.spent ?? []), ...m.soldierIds])];
  if (
    c.guestId !== undefined &&
    !m.soldierIds.includes(c.guestId) &&
    guestState(s, c) === 'ready'
  ) {
    const g = s.colonists.find((x) => x.id === c.guestId)!;
    g.onCall = true;
    g.roomId = null;
    m.guestId = g.id;
  }
}

/** The minutes home on foot, for a call with no dropship: the walk out, several times over. */
export const walkHomeMinutes = (groundOut: number): number =>
  groundOut * CALL_WALK_FACTOR + CALL_WALK_MINUTES;

/** A squad that walked home (no dropship) rests longer: how many times as long. */
export const callFatigue = (s: Pick<ColonyState, 'calls'>, m: Pick<Mission, 'callId'>): number =>
  callOf(s, m)?.twist === 'no_dropship' ? CALL_WALK_FATIGUE : 1;

/**
 * A people call fought by hand that brought nobody out: whatever the battle came to, the call is failed. No people and
 * no other reward of the call; the soldiers keep their XP.
 */
export const nobodyOut = (
  c: Pick<Call, 'archetype'>,
  r: { auto: boolean; survivors?: number },
): boolean =>
  getArchetype(c.archetype).survivors !== undefined && !r.auto && (r.survivors ?? 0) === 0;

/** A call's outcome as the call judges it: a Silent call's patrol that woke, or a guest who fell, is half a job. */
export function callOutcome(
  m: Pick<Mission, 'guestId' | 'noticed' | 'silentCall'>,
  outcome: MissionOutcome,
  r: { auto: boolean; dead: readonly string[]; kills?: Record<string, number> },
): MissionOutcome {
  if (!isSuccess(outcome)) return outcome;
  const guestLost = m.guestId !== undefined && r.dead.includes(m.guestId);
  // By hand, "without waking it" means without a shot landing home.
  const woken =
    m.silentCall === true &&
    (r.auto ? m.noticed === true : Object.values(r.kills ?? {}).some((k) => k > 0));
  return guestLost || woken ? 'partial' : outcome;
}

/** The goods a call's battle brings home: its terms by grade, with auto's haircut and the doctrine's factor. */
export function callLoot(
  c: Call,
  outcome: MissionOutcome,
  auto: boolean,
  doctrine: Doctrine,
  extra: { loot: number; salvage: number; cryo: number },
): Partial<Record<StockId, number>> {
  const grade = isSuccess(outcome) ? 1 : outcome === 'partial' ? PARTIAL_LOOT_FACTOR : 0;
  const factor = grade * (auto ? AUTO_LOOT_FACTOR * DOCTRINES[doctrine].loot : 1) * extra.loot;
  const out: Partial<Record<StockId, number>> = {};
  if (factor <= 0) return out;
  const bait = c.twist === 'false_call' && c.trap === true ? TRAP_PAY : 1;
  for (const id of ['alloys', 'data', 'salvage'] as const) {
    const n = Math.floor((c.pay[id] ?? 0) * factor * bait);
    if (n > 0) out[id] = n;
  }
  if (isSuccess(outcome) && extra.salvage > 0) out.salvage = (out.salvage ?? 0) + extra.salvage;
  if (isSuccess(outcome) && extra.cryo > 0) out.cryo = extra.cryo;
  return out;
}

/**
 * The squad of a call is home: the guest is let go, and the call ends with what the battle came to. A squad pulled out
 * hands the call back while its clock still runs.
 */
export function finishCall(s: ColonyState, m: Mission, now: number, events: ColonyEvent[]): void {
  const g = m.guestId === undefined ? undefined : s.colonists.find((x) => x.id === m.guestId);
  if (g) {
    delete g.onCall;
    if (m.result?.injured.includes(g.id)) {
      g.injuredUntil = Math.max(g.injuredUntil ?? 0, now + CALL_GUEST_INJURY);
    }
  }
  const c = callOf(s, m);
  if (!c || c.missionId !== m.id) return;
  const away = !isOnline(s.aegis, now);
  if (m.support?.extracted === true && now < c.closesAt) {
    delete c.missionId;
    return;
  }
  const outcome = m.result?.outcome ?? 'failure';
  const empty = m.result !== null && m.result !== undefined && nobodyOut(c, m.result);
  const result =
    m.support?.extracted || empty
      ? 'failed'
      : isSuccess(outcome)
        ? 'won'
        : outcome === 'partial'
          ? 'partial'
          : 'failed';
  closeCall(s, c, result, away, now, events, m.result?.survivors);
}

/** What a call's twist and clock add to the chance on auto (its guards' weight is in `callStrength`). */
export function callOddsChance(c: Call): number {
  const clock = getArchetype(c.archetype).clock;
  return getTwist(c.twist).chance + (clock?.chance ?? 0);
}
