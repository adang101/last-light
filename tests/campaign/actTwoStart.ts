/**
 * A ready-made Act II start (M4a): the scripted Act I player plays the act out, then the colony steps into Act II.
 * Tests and the `?story=act2` dev URL use it, so nobody has to play Act I to reach what comes after.
 */
import { startActTwo } from '../../src/shared/campaign';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { runActOne } from './actOnePlayer';

/** Act I played to its end from minute 0 with `seed`, then Act II begun at the minute the act ended. */
export function actTwoStart(seed: number): ColonyState {
  return actTwoStartAt(seed, 0);
}

/**
 * The same, with the colony's first minute at `startMinute`. The state is at (or just after) the minute Act I ended;
 * `actTwoStartTo` carries it on to a later minute.
 */
export function actTwoStartAt(seed: number, startMinute: number): ColonyState {
  const run = runActOne(seed, { startMinute });
  if (run.finishedSession === null) throw new Error(`Act I did not finish for seed ${seed}`);
  const s = structuredClone(run.state);
  if (!startActTwo(s, s.minute)) throw new Error('Act II could not start');
  return s;
}

/** An Act II colony whose clock reads `minute` (the act is played in the days before it). */
export function actTwoStartTo(seed: number, minute: number): ColonyState {
  const s = actTwoStartAt(seed, minute - ACT_ONE_DAYS * 1440);
  if (s.minute > minute) throw new Error('Act I ran past the requested minute');
  return simulate(s, minute).state;
}

/** Act I takes under this many days for the scripted player (40 sessions, three a day, with room to spare). */
export const ACT_ONE_DAYS = 16;
