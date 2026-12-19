/**
 * Fog of war: the `explored` bitset (every tile a soldier has ever seen) and the "what does the squad
 * know" helpers the UI uses so unexplored terrain, cover and enemies never leak.
 */
import { VISION_RANGE } from './constants';
import { canSeeFrom } from './combat';
import { DIRECTIONS, DIR_VECTORS, coverOf, tileAt } from './grid';
import { sightOf } from './modifiers';
import { activeSoldiers } from './units';
import type { BattleState, CoverLevel, Direction, Grid, Pos, TileType } from './types';

export function createExplored(width: number, height: number): number[] {
  return new Array<number>(Math.ceil((width * height) / 32)).fill(0);
}

export function isExplored(state: BattleState, x: number, y: number): boolean {
  const { width, height } = state.grid;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const i = y * width + x;
  return ((state.explored[i >> 5] ?? 0) & (1 << (i & 31))) !== 0;
}

function setExplored(state: BattleState, x: number, y: number): boolean {
  const i = y * state.grid.width + x;
  const w = i >> 5;
  const bit = 1 << (i & 31);
  const cur = state.explored[w] ?? 0;
  if ((cur & bit) !== 0) return false;
  state.explored[w] = cur | bit;
  return true;
}

/** Mark everything a viewer standing on `pos` can see. Returns how many tiles were new. */
export function markExploredFrom(state: BattleState, pos: Pos, range = VISION_RANGE): number {
  const { grid } = state;
  let fresh = 0;
  const x0 = Math.max(0, pos.x - range);
  const x1 = Math.min(grid.width - 1, pos.x + range);
  const y0 = Math.max(0, pos.y - range);
  const y1 = Math.min(grid.height - 1, pos.y + range);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (isExplored(state, x, y)) continue;
      if (canSeeFrom(state, pos, { x, y }, range) && setExplored(state, x, y)) fresh++;
    }
  }
  return fresh;
}

/** Mark what every active soldier sees right now. Returns the number of newly explored tiles. */
export function refreshExplored(state: BattleState): number {
  let fresh = 0;
  for (const s of activeSoldiers(state)) fresh += markExploredFrom(state, s.pos, sightOf(s));
  return fresh;
}

/** explored[y][x] as a grid, for rendering. */
export function getExploredTiles(state: BattleState): boolean[][] {
  const { width, height } = state.grid;
  const out: boolean[][] = [];
  for (let y = 0; y < height; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < width; x++) row.push(isExplored(state, x, y));
    out.push(row);
  }
  return out;
}

export function exploredCount(state: BattleState): number {
  let n = 0;
  for (let y = 0; y < state.grid.height; y++)
    for (let x = 0; x < state.grid.width; x++) if (isExplored(state, x, y)) n++;
  return n;
}

/** The terrain of a tile as the squad knows it: null while unexplored (so UI never reads hidden terrain). */
export function knownTile(state: BattleState, p: Pos): TileType | null {
  return isExplored(state, p.x, p.y) ? tileAt(state.grid, p) : null;
}

/** Cover on each edge of a tile, counting only neighbours the squad has explored. */
export function getKnownCoverEdges(state: BattleState, pos: Pos): Record<Direction, CoverLevel> {
  const out = { n: 'none', e: 'none', s: 'none', w: 'none' } as Record<Direction, CoverLevel>;
  if (!isExplored(state, pos.x, pos.y)) return out;
  for (const d of DIRECTIONS) {
    const v = DIR_VECTORS[d];
    const q = { x: pos.x + v.x, y: pos.y + v.y };
    if (isExplored(state, q.x, q.y)) out[d] = coverOf(tileAt(state.grid, q));
  }
  return out;
}

/** Grid view with unexplored tiles blanked to null (the whole map the squad knows). */
export function knownGrid(state: BattleState): (TileType | null)[][] {
  const g: Grid = state.grid;
  return g.tiles.map((row, y) => row.map((tile, x) => (isExplored(state, x, y) ? tile : null)));
}

/** True once the squad has seen (or woken) every pod, so the enemy count is no longer a secret. */
export function allPodsRevealed(state: BattleState): boolean {
  return state.pods.every((p) => p.revealed);
}

/** Living enemies the squad knows about; null while some pod is still undiscovered. */
export function knownEnemyCount(state: BattleState): number | null {
  if (!allPodsRevealed(state)) return null;
  return state.units.filter((u) => u.team === 'enemy' && u.status !== 'dead').length;
}
