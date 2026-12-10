/** Fog of war and targeting helpers for the UI and the rules. */
import { canSeeFrom } from './combat';
import { activeSoldiers, getUnit } from './units';
import type { BattleState, BattleUnit, Pos } from './types';

/** visible[y][x]: tile is within vision range and line of sight of an active soldier. */
export function getVisibleTiles(state: BattleState): boolean[][] {
  const soldiers = activeSoldiers(state);
  return state.grid.tiles.map((row, y) =>
    row.map((_, x) => soldiers.some((s) => canSeeFrom(state, s.pos, { x, y }))),
  );
}

export function isTileVisible(state: BattleState, p: Pos): boolean {
  return activeSoldiers(state).some((s) => canSeeFrom(state, s.pos, p));
}

/** Living enemies currently seen by at least one active soldier. */
export function getVisibleEnemies(state: BattleState): BattleUnit[] {
  const soldiers = activeSoldiers(state);
  return state.units.filter(
    (u) =>
      u.team === 'enemy' &&
      u.status !== 'dead' &&
      soldiers.some((s) => canSeeFrom(state, s.pos, u.pos)),
  );
}

/** Enemies this unit can shoot right now (vision + line of sight). */
export function getShootTargets(state: BattleState, unitId: string): BattleUnit[] {
  const unit = getUnit(state, unitId);
  if (!unit || unit.status !== 'active') return [];
  const foe = unit.team === 'player' ? 'enemy' : 'player';
  return state.units.filter(
    (u) => u.team === foe && u.status === 'active' && canSeeFrom(state, unit.pos, u.pos),
  );
}
