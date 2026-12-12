/** Helpers shared by the mission and pod stages: terrain grid, walking distances, LZ sight, stage errors. */
import { canSeeFrom, stepNeighbors, VISION_RANGE } from '../battle';
import type { BattleState, Grid, Pos, TileType } from '../battle';
import type { Blueprint, StageName } from './types';

/** A stage could not do its job (no fitting socket, no room for pods, ...). The orchestrator retries with the next sub-seed. */
export class StageError extends Error {
  readonly stage: StageName;
  constructor(stage: StageName, message: string) {
    super(`${stage} stage: ${message}`);
    this.name = 'StageError';
    this.stage = stage;
  }
}

const TILE: Record<string, TileType> = {
  '.': 'open',
  h: 'half',
  F: 'full',
  '^': 'high',
  '~': 'hazard',
  D: 'destructible',
};

/** The blueprint's terrain as an engine grid (unknown characters count as open ground). */
export function blueprintGrid(bp: Blueprint): Grid {
  return {
    width: bp.width,
    height: bp.height,
    tiles: bp.terrain.map((row) => row.map((ch) => TILE[ch] ?? 'open')),
  };
}

/** Just enough state for the engine's line-of-sight helpers. */
export function probeState(grid: Grid): BattleState {
  return { grid, units: [] } as unknown as BattleState;
}

/** Walking distance in steps (units move 8-connected, no corner cutting) from any of `from`; Infinity if unreachable. */
export function walkDistances(grid: Grid, from: readonly Pos[]): number[][] {
  const field = grid.tiles.map((row) => row.map(() => Infinity));
  const queue: Pos[] = [];
  for (const p of from) {
    const row = field[p.y];
    if (!row || row[p.x] !== Infinity) continue;
    row[p.x] = 0;
    queue.push({ x: p.x, y: p.y });
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as Pos;
    const d = (field[cur.y] as number[])[cur.x] as number;
    for (const n of stepNeighbors(grid, cur)) {
      const row = field[n.y] as number[];
      if (row[n.x] !== Infinity) continue;
      row[n.x] = d + 1;
      queue.push(n);
    }
  }
  return field;
}

/**
 * mask[y][x] is true when a unit on that tile can see (or be seen from) some landing-zone tile.
 * Only tiles within vision range of the LZ are checked.
 */
export function lzSightMask(grid: Grid, lz: readonly Pos[]): boolean[][] {
  const mask = grid.tiles.map((row) => row.map(() => false));
  const probe = probeState(grid);
  for (const l of lz) {
    for (
      let y = Math.max(0, l.y - VISION_RANGE);
      y <= Math.min(grid.height - 1, l.y + VISION_RANGE);
      y++
    ) {
      const row = mask[y] as boolean[];
      for (
        let x = Math.max(0, l.x - VISION_RANGE);
        x <= Math.min(grid.width - 1, l.x + VISION_RANGE);
        x++
      ) {
        if (row[x]) continue;
        const p = { x, y };
        if (canSeeFrom(probe, l, p, VISION_RANGE) || canSeeFrom(probe, p, l, VISION_RANGE))
          row[x] = true;
      }
    }
  }
  return mask;
}

export const euclid = (a: Pos, b: Pos): number => Math.hypot(a.x - b.x, a.y - b.y);

/** A tile a POI or enemy may stand on: walkable and not hazardous. */
export function isStandable(grid: Grid, p: Pos): boolean {
  const t = grid.tiles[p.y]?.[p.x];
  return t === 'open' || t === 'high';
}
