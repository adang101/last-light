/**
 * The M3c scripted squad player. It plays the same gather mission two ways: blind (launch at once) and scouted (fly a
 * Scout mission to the hex first, repeat it if it failed, wait for the squad to heal and the intel to be full, then
 * launch). It uses only the public colony API, so it can never do what the rules would refuse. Each trial has its own
 * colony seed, so each mission has its own battle seed (the launch minute no longer enters it).
 */
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState, IntelLevel, MissionOutcome } from '../../src/shared/colony/types';
import { isSuccess } from '../../src/shared/missions';
import { baseWithSquad, launch, mission, must, soldier, target } from './helpers';

/** Three hexes from the Landfall Base: a Gather there faces 4 pods (G = 192) against a recruit squad (S = 226). */
export const GATHER_HEX = { q: 3, r: 0 };
const MAX_SCOUTS = 3;

export interface Trial {
  seed: number;
  scouted: boolean;
  /** Intel the squad had on arrival at the gather hex. */
  intel: IntelLevel;
  /** The odds the rules gave it. */
  chance: number;
  outcome: MissionOutcome;
  success: boolean;
  scoutsFlown: number;
}

const wounded = (s: ColonyState, ids: string[]): boolean =>
  ids.some(
    (id) => soldier(s, id).woundedUntil > s.minute || (soldier(s, id).fatigueUntil ?? 0) > s.minute,
  );

/** Run the colony until `ok(state)`, minute by minute (the player checking the app now and then). */
function waitFor(s: ColonyState, ok: (s: ColonyState) => boolean, limit = 3000): ColonyState {
  let state = s;
  const stop = state.minute + limit;
  while (!ok(state) && state.minute < stop) state = simulate(state, state.minute + 1).state;
  return state;
}

export function playGather(seed: number, startMinute: number, scouted: boolean): Trial {
  const { s: base, ids } = baseWithSquad(seed, startMinute);
  const hex = target(base, GATHER_HEX.q, GATHER_HEX.r, 'canyon');
  let s = base;
  let scoutsFlown = 0;
  const squad = ids; // the whole roster of five
  if (scouted) {
    while (scoutsFlown < MAX_SCOUTS) {
      s = must(s, launch('scout', hex, squad));
      scoutsFlown++;
      s = waitFor(s, (x) => x.missions.length === 0);
      s = waitFor(s, (x) => !wounded(x, squad));
      if ((s.intel[hex] ?? -Infinity) > s.minute - 1440) break;
    }
  } else {
    s = waitFor(s, (x) => !wounded(x, squad));
  }
  s = must(s, launch('gather', hex, squad));
  s = waitFor(s, (x) => x.missions.length === 0 || x.missions[0]!.status === 'returning');
  const result = mission(s).result!;
  return {
    seed,
    scouted,
    intel: mission(s).intel,
    chance: result.chance as number,
    outcome: result.outcome,
    success: isSuccess(result.outcome),
    scoutsFlown,
  };
}
