/**
 * A ready-made Act II start (M4a): the scripted Act I player plays the act out, then the colony steps into Act II.
 * Tests and the `?story=act2` dev URL use it, so nobody has to play Act I to reach what comes after.
 */
import { GRID_WIDTH } from '../../src/data/colony/balance';
import { startActTwo } from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { isAboard } from '../../src/shared/colony/colonists';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction, ColonyState, ImprovementId } from '../../src/shared/colony/types';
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
  const s = settleForActTwo(structuredClone(run.state));
  if (!startActTwo(s, s.minute)) throw new Error('Act II could not start');
  return s;
}

/**
 * The scripted Act I player ends the act with 900 Alloys unspent and the bare minimum built. A real player spends the
 * surplus before the act turns: a second Reactor cell, Mines, a Habitat, a Landing Pad and a Sensor Mast (as many as the
 * land and the Alloys allow), one job at a time. That is the colony the bible's Signature scale describes (about 19 at the
 * start of Act II), and what the Signal's gate is measured on. Nothing here counts in Act I: the Signal begins with the act.
 */
export function settleForActTwo(start: ColonyState): ColonyState {
  let s = start;
  const act = (a: ColonyAction): boolean => {
    const r = applyAction(s, a, s.minute);
    if (r.ok) s = r.state;
    return r.ok;
  };
  const run = (minutes: number): void => {
    s = simulate(s, s.minute + minutes).state;
  };
  // A second Reactor cell on the first free spot of an open deck.
  const builder = s.colonists.find(
    (c) => !c.building && !c.locked && isAboard(s, c) && !c.soldier?.active,
  );
  if (builder) {
    spots: for (let layer = 1; layer <= s.layersOpen; layer++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        const r = act({
          type: 'build',
          roomType: 'reactor',
          layer,
          x,
          cells: 1,
          builderId: builder.id,
        });
        if (r) break spots;
      }
    }
    run(30);
  }
  const home = s.eden.settlements[0];
  if (!home) return s;
  const wanted: ImprovementId[] = ['mine', 'mine', 'habitat', 'landing_pad', 'sensor_mast'];
  for (const improvement of wanted) {
    // The crew finishes the job in hand first (the story's Wall, a Road), then takes the next.
    for (let i = 0; i < 40 && s.eden.settlements[0]?.job; i++) run(30);
    const hexes = s.eden.hexes.map((h) => `${h.q},${h.r}`).sort();
    const placed = hexes.some((hex) =>
      act({ type: 'improve', settlementId: home.id, hex, improvement }),
    );
    if (placed) run(30);
  }
  for (let i = 0; i < 40 && s.eden.settlements[0]?.job; i++) run(30);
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
