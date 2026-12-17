import { ONLINE_MINUTES, ONLINE_STRICT_MINUTES } from '../../data/aegis/balance';
import type { AegisState } from '../colony/types';

/**
 * Online (bible: Cohesion): the game is open, or was within the last `ONLINE_MINUTES`. The state keeps the last
 * minute the player was here (`aegis.lastSeen`, set by every action and every sync), so the rules can tell a
 * minute the player could have answered from one they could not, however the time is simulated.
 */
export const isOnline = (
  a: Pick<AegisState, 'lastSeen'>,
  now: number,
  within: number = ONLINE_MINUTES,
): boolean => now - a.lastSeen <= within;

/** Strictly here (an action or heartbeat in the last `ONLINE_STRICT_MINUTES`): what a death in a shot-down shuttle needs. */
export const isHereNow = (a: Pick<AegisState, 'lastSeen'>, now: number): boolean =>
  isOnline(a, now, ONLINE_STRICT_MINUTES);

/** The state with the player marked as here at `minute` (mutates and returns it; callers pass their own copy). */
export function markSeen<T extends { aegis: AegisState }>(s: T, minute: number): T {
  if (minute > s.aegis.lastSeen) s.aegis.lastSeen = minute;
  return s;
}
