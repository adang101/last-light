/**
 * Mission objectives. A battle without `mission` is a plain eliminate battle. An `interact` objective
 * (hack the relay) is done when a soldier spends 1 AP next to the POI; then the squad wins by standing
 * together in the extraction zone (every active soldier inside; downed ones are left behind) or by
 * killing every enemy. Pure helpers: the engine calls them from `canPerform` and `checkOutcome`.
 */
import { chebyshev, samePos } from './grid';
import { activeSoldiers, livingEnemies } from './units';
import type { BattleObjective, BattlePoi, BattleState, BattleUnit, Pos } from './types';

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

/** The extraction zone, once it applies (objective done on a mission that extracts). */
export function extractionPoi(state: BattleState): BattlePoi | undefined {
  const o = objectiveOf(state);
  if (o.kind !== 'interact' || !o.thenExtract || !o.extractionPoiId) return undefined;
  return getPoi(state, o.extractionPoiId);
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
  return o.thenExtract && extractionPoi(state) ? 'extract' : 'clear';
}

/** True when every active soldier stands in the extraction zone (and there is at least one). */
export function squadInExtraction(state: BattleState): boolean {
  const zone = extractionPoi(state);
  if (!zone) return false;
  const s = activeSoldiers(state);
  return s.length > 0 && s.every((u: BattleUnit) => inArea(zone, u.pos));
}

/**
 * Victory by the objective rules, or null if the battle goes on. (Defeat is "no active soldier left"
 * and is decided by the engine.)
 */
export function missionVictory(state: BattleState): boolean {
  const o = objectiveOf(state);
  if (o.kind === 'eliminate') return livingEnemies(state).length === 0;
  if (!state.objectiveDone) return false;
  if (!o.thenExtract) return true;
  return squadInExtraction(state) || livingEnemies(state).length === 0;
}
