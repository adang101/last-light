/**
 * Live fire (M4j; bible: "Trials: live fire"): Sgt. Hale's range on the Anvil. The M1 battle on the hand-made Anvil
 * range map, three Marines against range drones. The drones are Motes and Pickets on training charges: a downed Marine
 * is tagged out and never hurt, and the range cannot be lost. The three join the roster afterwards.
 */
import { ANVIL_RANGE } from '../../data/maps/anvil_range';
import type { BattleSetup } from '../battle/engine';
import type { SquadMember } from '../battle/types';
import { isAboard } from '../colony/colonists';
import type { BattleResult, ColonyState, Colonist } from '../colony/types';
import type { ClassId } from '../types';
import { seedFromString } from '../rng';

/** The three Marines' classes, in the order they take the spawns. */
export const LIVE_FIRE_CLASSES: readonly ClassId[] = ['rifleman', 'marksman', 'heavy'];

/** The range's battle seed: the one a hand-played result must echo. */
export const liveFireSeed = (s: Pick<ColonyState, 'seed'>): number =>
  seedFromString(`${s.seed}:livefire`);

const numeric = (id: string): number => Number(id.slice(1));

/** The three Marines: the best fighters aboard (Combat, then id), well and not at a build. */
export function liveFireSquad(s: ColonyState): string[] {
  const ready = (c: Colonist): boolean =>
    isAboard(s, c) && !c.building && (c.injuredUntil ?? 0) <= s.minute;
  return s.colonists
    .filter(ready)
    .sort((a, b) => b.skills.combat - a.skills.combat || numeric(a.id) - numeric(b.id))
    .slice(0, LIVE_FIRE_CLASSES.length)
    .map((c) => c.id);
}

/** The battle for the range: the Anvil map and the three Marines (a callsign is the colonist's id until the screen names them). */
export function liveFireSetup(s: ColonyState, squad: readonly string[]): BattleSetup {
  const members: SquadMember[] = squad.map((id, i) => ({
    id,
    callsign: id,
    classId: LIVE_FIRE_CLASSES[i] ?? 'rifleman',
  }));
  return { seed: liveFireSeed(s), map: ANVIL_RANGE, squad: members };
}

export interface LiveFireOutcome {
  /** Every drone down (the range is cleared). */
  cleared: boolean;
  /** Marines tagged out: downed or dead in the battle, never hurt. */
  taggedOut: string[];
}

/** What a hand-played range result means: nobody is hurt, a downed Marine is only tagged out. */
export function liveFireOutcome(result: BattleResult): LiveFireOutcome {
  return {
    cleared: result.outcome === 'success',
    taggedOut: result.soldiers.filter((x) => x.dead || x.hp <= 0).map((x) => x.id),
  };
}
