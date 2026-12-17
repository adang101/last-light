/** Fog of war and targeting helpers for the UI and the rules. */
import { CLOAK_SIGHT_RANGE, VISION_RANGE } from './constants';
import { canSeeFrom } from './combat';
import { activeSoldiers, getUnit } from './units';
import type { BattleState, BattleUnit, Pos } from './types';

/** visible[y][x]: tile is within vision range and line of sight of an active soldier. */
export function getVisibleTiles(state: BattleState): boolean[][] {
  const { width, height } = state.grid;
  const out: boolean[][] = [];
  for (let y = 0; y < height; y++) out.push(new Array<boolean>(width).fill(false));
  for (const s of activeSoldiers(state)) {
    const x0 = Math.max(0, s.pos.x - VISION_RANGE);
    const x1 = Math.min(width - 1, s.pos.x + VISION_RANGE);
    const y0 = Math.max(0, s.pos.y - VISION_RANGE);
    const y1 = Math.min(height - 1, s.pos.y + VISION_RANGE);
    for (let y = y0; y <= y1; y++) {
      const row = out[y] as boolean[];
      for (let x = x0; x <= x1; x++) {
        if (!row[x] && canSeeFrom(state, s.pos, { x, y })) row[x] = true;
      }
    }
  }
  return out;
}

export function isTileVisible(state: BattleState, p: Pos): boolean {
  return activeSoldiers(state).some((s) => canSeeFrom(state, s.pos, p));
}

/** A cloaked boss is hidden unless an active soldier stands within `CLOAK_SIGHT_RANGE` tiles of it. */
export function isConcealed(state: BattleState, u: BattleUnit): boolean {
  if (!u.cloaked) return false;
  return !activeSoldiers(state).some(
    (s) => Math.max(Math.abs(s.pos.x - u.pos.x), Math.abs(s.pos.y - u.pos.y)) <= CLOAK_SIGHT_RANGE,
  );
}

/** Living enemies currently seen by at least one active soldier. */
export function getVisibleEnemies(state: BattleState): BattleUnit[] {
  const soldiers = activeSoldiers(state);
  return state.units.filter(
    (u) =>
      u.team === 'enemy' &&
      u.status !== 'dead' &&
      !isConcealed(state, u) &&
      soldiers.some((s) => canSeeFrom(state, s.pos, u.pos)),
  );
}

/** Enemies this unit can shoot right now (vision + line of sight). */
export function getShootTargets(state: BattleState, unitId: string): BattleUnit[] {
  const unit = getUnit(state, unitId);
  if (!unit || unit.status !== 'active') return [];
  const foe = unit.team === 'player' ? 'enemy' : 'player';
  return state.units.filter(
    (u) =>
      u.team === foe &&
      u.status === 'active' &&
      !isConcealed(state, u) &&
      canSeeFrom(state, unit.pos, u.pos),
  );
}
