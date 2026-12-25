/**
 * Mission objectives. A battle without `mission` is a plain eliminate battle. An `interact` objective
 * (hack the relay) is done when a soldier spends 1 AP next to the POI; then the squad wins by evacuating
 * (each soldier spends 1 AP in the evac zone; downed ones are left behind) or by killing every enemy.
 * Every map has an evac zone on the landing zone from turn 1. Pure helpers: the engine calls them from
 * `canPerform` and `checkOutcome`.
 */
import { chebyshev, samePos } from './grid';
import { livingEnemies } from './units';
import type { BattleObjective, BattlePoi, BattleState, Pos } from './types';

export function getPoi(state: BattleState, id: string): BattlePoi | undefined {
  return state.pois?.find((p) => p.id === id);
}

export function objectiveOf(state: BattleState): BattleObjective {
  return state.mission?.objective ?? { kind: 'eliminate' };
}

/** The POI the squad must interact with, if the mission has one. */
export function interactPoi(state: BattleState): BattlePoi | undefined {
  const o = objectiveOf(state);
  return o.kind === 'interact' ? getPoi(state, o.poiId) : undefined;
}

/** The evac zone (the landing zone): present on every map from turn 1. */
export function evacZone(state: BattleState): BattlePoi | undefined {
  return state.pois?.find((p) => p.tag === 'extraction');
}

export function inArea(poi: BattlePoi, p: Pos): boolean {
  return poi.area.some((a) => samePos(a, p)) || samePos(poi.pos, p);
}

/** On the POI, or next to its anchor tile. */
export function isAtPoi(poi: BattlePoi, p: Pos): boolean {
  return inArea(poi, p) || chebyshev(poi.pos, p) <= 1;
}

export type ObjectivePhase = 'eliminate' | 'interact' | 'extract' | 'clear';

/** Where the mission stands, for the HUD: what the squad has to do right now. */
export function objectivePhase(state: BattleState): ObjectivePhase {
  const o = objectiveOf(state);
  if (o.kind === 'eliminate') return 'eliminate';
  if (!state.objectiveDone) return 'interact';
  return o.thenExtract && evacZone(state) ? 'extract' : 'clear';
}

/**
 * True when the battle is won on the spot: every enemy dead (eliminate, or any mission that allows
 * clearing the map), or a no-extraction objective done. Otherwise the battle goes on until no active
 * soldier is left on the map; the engine decides victory / aborted / defeat then.
 */
export function missionVictory(state: BattleState): boolean {
  const o = objectiveOf(state);
  if (o.kind === 'eliminate') return livingEnemies(state).length === 0;
  if (!state.objectiveDone) return false;
  if (!o.thenExtract) return true;
  // A crash site, a held crew's pen and a Sabotage that carries a Rescue are won with the objective done and every
  // survivor at the extraction point. A Cinder drop has none: every survivor only has to have been reached (they ride
  // the next shuttle with the squad).
  const zone = evacZone(state);
  if ((state.survivors ?? []).some((s) => (zone ? s.status !== 'out' : s.status === 'waiting'))) {
    return false;
  }
  return livingEnemies(state).length === 0;
}

/** Capture node: the console must be hacked by an Engineer (a Hack relay terminal is a plain 1 AP Interact). */
export function needsHack(state: BattleState): boolean {
  return state.mission?.type === 'capture_node' && interactPoi(state) !== undefined;
}
