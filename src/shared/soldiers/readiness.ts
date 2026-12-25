/**
 * Readiness (M4b): fatigue, rest after a respec, the Barracks' roster, the Bridge's squads, the leader rule and
 * squad presets. Pure reads of the state, plus the one write that tires a squad.
 */
import {
  BARRACKS_RECOVERY,
  BARRACKS_ROSTER,
  BRIDGE_SQUADS,
  CAPTAIN_SQUAD_BONUS,
  FATIGUE_FACTOR,
  FATIGUE_MAX,
  FATIGUE_MIN,
  LEADER_FROM_ACT,
  LEADER_RANK_LEVEL,
  MAX_SQUADS,
} from '../../data/soldiers/balance';
import { RANK_LEVEL, ROSTER_MAX } from '../../data/missions/balance';
import type { Colonist, ColonyState, SoldierRecord, Tier } from '../colony/types';

type Rooms = Pick<ColonyState, 'rooms'>;

/** The best tier of a finished room of this type that is not offline, 0 when there is none. */
export function roomTier(s: Rooms, type: string): 0 | Tier {
  let best = 0;
  for (const r of s.rooms) {
    if (r.type === type && !r.construction && !r.down && r.powered && r.tier > best) best = r.tier;
  }
  return best as 0 | Tier;
}

/** The Bridge's tier (a Bridge that is down still counts as tier 1: the squads never fall below one). */
export function bridgeTier(s: Rooms): Tier {
  const t = s.rooms.find((r) => r.type === 'command_bunker')?.tier ?? 1;
  return t;
}

/** Squads that may be in the field at once: 1 / 2 / 3 by the Bridge, +1 with a Captain on the roster, at most 4. */
export function squadSlots(s: Pick<ColonyState, 'rooms' | 'colonists'>): number {
  const captain = s.colonists.some(
    (c) => c.soldier?.active === true && RANK_LEVEL[c.soldier.rank] >= RANK_LEVEL.captain,
  );
  return Math.min(
    MAX_SQUADS,
    (BRIDGE_SQUADS[bridgeTier(s) - 1] as number) + (captain ? CAPTAIN_SQUAD_BONUS : 0),
  );
}

/** The roster cap: 8, and 8 / 16 / 24 more by the best working Barracks. */
export function rosterCap(s: Rooms): number {
  const t = roomTier(s, 'barracks');
  return ROSTER_MAX + (t > 0 ? (BARRACKS_ROSTER[t - 1] as number) : 0);
}

/** Fatigue after a mission of `onTargetMinutes` on target: half of it, 30 to 120 minutes, shorter in a Barracks. */
export function fatigueMinutes(s: Rooms, onTargetMinutes: number): number {
  const base = Math.min(
    FATIGUE_MAX,
    Math.max(FATIGUE_MIN, Math.ceil(onTargetMinutes * FATIGUE_FACTOR)),
  );
  const t = roomTier(s, 'barracks');
  return t > 0 ? Math.ceil(base / (1 + (BARRACKS_RECOVERY[t - 1] as number))) : base;
}

export const isFatigued = (r: Pick<SoldierRecord, 'fatigueUntil'>, minute: number): boolean =>
  (r.fatigueUntil ?? 0) > minute;

export const isResting = (r: Pick<SoldierRecord, 'respecUntil'>, minute: number): boolean =>
  (r.respecUntil ?? 0) > minute;

/** Why a soldier cannot be sent now, as an error key; null when they can go (a wounded soldier can, at half strength). */
export function notReady(
  r: Pick<SoldierRecord, 'fatigueUntil' | 'respecUntil'> &
    Partial<Pick<SoldierRecord, 'cinderUntil'>>,
  minute: number,
):
  | 'colony.error.soldier_fatigued'
  | 'colony.error.soldier_resting'
  | 'colony.error.cinder_course'
  | null {
  if ((r.cinderUntil ?? 0) > minute) return 'colony.error.cinder_course'; // in the Drop Bay's course (M4e)
  if (isResting(r, minute)) return 'colony.error.soldier_resting';
  if (isFatigued(r, minute)) return 'colony.error.soldier_fatigued';
  return null;
}

/** Tired soldiers start their rest when the squad is home: apply the mission's fatigue to a soldier. */
export function tire(s: Rooms, r: SoldierRecord, now: number, onTargetMinutes: number): void {
  r.fatigueUntil = Math.max(r.fatigueUntil ?? 0, now + fatigueMinutes(s, onTargetMinutes));
}

/** From Act II a squad needs a leader of Corporal or higher. */
export const needsLeader = (s: Pick<ColonyState, 'campaign'>): boolean =>
  s.campaign.mode === 'story' && s.campaign.act >= LEADER_FROM_ACT;

export const isLeader = (r: Pick<SoldierRecord, 'rank'>): boolean =>
  RANK_LEVEL[r.rank] >= LEADER_RANK_LEVEL;

export const hasLeader = (records: readonly Pick<SoldierRecord, 'rank'>[]): boolean =>
  records.some(isLeader);

/**
 * The soldiers a preset would send now: its members that are still on the roster, aboard, rested and not
 * resting. The screens fill a briefing from it; the launch itself checks again.
 */
export function presetSquad(s: ColonyState, slot: number): Colonist[] {
  const ids = s.military.presets[slot] ?? [];
  return ids.flatMap((id) => {
    const c = s.colonists.find((x) => x.id === id);
    const r = c?.soldier;
    if (!c || !r?.active || r.missionId !== null || (r.stationedAt ?? null) !== null) return [];
    if (r.homeAt !== undefined) return [];
    if (c.settlementId !== null || notReady(r, s.minute)) return [];
    return [c];
  });
}
