/**
 * Pilots (bible: "Pilots"). Recovered Kindling pilots are the only flight officers the Ember has left. A pilot at the
 * shuttle's stick lowers interception by 2, 3 or 4 points (flight rating 1, 2, 3) and shortens the run by 10%; one
 * pilot posted in Point Defense raises its block chance by 5 points.
 */
import { PILOT_INTERCEPT, PILOT_RUN_FACTOR, SPOTTER_BLOCK } from '../../data/kindlings/balance';
import { SHUTTLE_PERIOD_MINUTES } from '../../data/eden/balance';
import { isAboard } from '../colony/colonists';
import type { Colonist, ColonyState } from '../colony/types';
import { isInjured } from '../vault/rooms';

/** A pilot's flight rating (1 to 3), or 0 for anyone who is not a Kindling pilot. */
export const flightRating = (c: Pick<Colonist, 'kindling'>): number =>
  c.kindling?.role === 'pilot' ? (c.kindling.rating ?? 0) : 0;

/** The pilot at the shuttle's stick, if there is one aboard, fit to fly and at no other post (no room, not building). */
export function shuttlePilot(
  s: Pick<ColonyState, 'eden' | 'colonists' | 'minute'>,
  now: number = s.minute,
): Colonist | undefined {
  const id = s.eden.shuttle.pilot;
  if (id === undefined || id === null) return undefined;
  const c = s.colonists.find((x) => x.id === id);
  if (
    !c ||
    flightRating(c) <= 0 ||
    c.soldier?.active ||
    c.roomId !== null ||
    c.building ||
    isInjured(c, now) ||
    !isAboard(s, c)
  ) {
    return undefined;
  }
  return c;
}

/** The interception points the pilot at the stick takes off (a negative number; 0 with nobody). */
export function pilotIntercept(
  s: Pick<ColonyState, 'eden' | 'colonists' | 'minute'>,
  now?: number,
): number {
  const pilot = shuttlePilot(s, now);
  return pilot ? -(PILOT_INTERCEPT[flightRating(pilot) - 1] as number) : 0;
}

/** Minutes between shuttle runs: three hours, 10% shorter with a pilot at the stick. */
export function shuttlePeriod(s: Pick<ColonyState, 'eden' | 'colonists' | 'minute'>): number {
  return shuttlePilot(s)
    ? Math.round(SHUTTLE_PERIOD_MINUTES * PILOT_RUN_FACTOR)
    : SHUTTLE_PERIOD_MINUTES;
}

/** Block points a pilot posted in a staffed, standing Point Defense room adds (`crew` are those at the room's posts). */
export const spotterBlock = (crew: readonly Pick<Colonist, 'kindling'>[]): number =>
  crew.some((c) => flightRating(c) > 0) ? SPOTTER_BLOCK : 0;
