/** Grid helpers: map parsing, cover, line of sight. Pure and deterministic. */
import { VISION_RANGE } from './constants';
import type { CoverLevel, Direction, Grid, MapDef, Pos, TileType } from './types';

const CHAR_TO_TILE: Record<string, TileType> = {
  '.': 'open',
  h: 'half',
  F: 'full',
  '^': 'high',
  '~': 'hazard',
  D: 'destructible',
};

export function parseMap(def: MapDef): Grid {
  if (def.rows.length !== def.height) throw new Error(`map ${def.id}: bad height`);
  const tiles = def.rows.map((row, y) => {
    if (row.length !== def.width) throw new Error(`map ${def.id}: bad width on row ${y}`);
    return [...row].map((ch) => {
      const tile = CHAR_TO_TILE[ch];
      if (!tile) throw new Error(`map ${def.id}: unknown tile "${ch}" on row ${y}`);
      return tile;
    });
  });
  return { width: def.width, height: def.height, tiles };
}

export function inBounds(grid: Grid, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < grid.width && p.y < grid.height;
}

export function tileAt(grid: Grid, p: Pos): TileType | null {
  return inBounds(grid, p) ? (grid.tiles[p.y]?.[p.x] ?? null) : null;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Cover objects cannot be entered. */
export function isBlockingTile(tile: TileType | null): boolean {
  return tile === null || tile === 'half' || tile === 'full' || tile === 'destructible';
}

/** Only tall objects stop line of sight; half cover can be shot over. */
export function blocksSight(tile: TileType | null): boolean {
  return tile === 'full' || tile === 'destructible';
}

export function coverOf(tile: TileType | null): CoverLevel {
  if (tile === 'half') return 'half';
  if (tile === 'full' || tile === 'destructible') return 'full';
  return 'none';
}

export function isWalkable(grid: Grid, p: Pos): boolean {
  return !isBlockingTile(tileAt(grid, p));
}

export function distSq(a: Pos, b: Pos): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Euclidean distance in tiles (Math.sqrt is exactly rounded, so this is cross-platform stable). */
export function distance(a: Pos, b: Pos): number {
  return Math.sqrt(distSq(a, b));
}

export function chebyshev(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

const DIRS: Record<Direction, Pos> = {
  n: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  s: { x: 0, y: 1 },
  w: { x: -1, y: 0 },
};
export const DIRECTIONS: readonly Direction[] = ['n', 'e', 's', 'w'];
export const DIR_VECTORS = DIRS;

/** Cover on each edge of a tile, for the UI's edge shield icons. */
export function getCoverEdges(grid: Grid, pos: Pos): Record<Direction, CoverLevel> {
  const out = { n: 'none', e: 'none', s: 'none', w: 'none' } as Record<Direction, CoverLevel>;
  for (const d of DIRECTIONS) {
    out[d] = coverOf(tileAt(grid, { x: pos.x + DIRS[d].x, y: pos.y + DIRS[d].y }));
  }
  return out;
}

export interface CoverInfo {
  /** Best cover protecting `target` from `attacker`. */
  level: CoverLevel;
  /** Cover objects that protect against this attacker (destroyed by explosives). */
  sources: Pos[];
  /** True if the tile has cover on any edge (even if not facing the attacker). */
  anyCover: boolean;
}

/**
 * Cover model: a neighbouring cover object protects the target when the attacker is on that side.
 * With d = attacker - target and n = direction to the object, it counts when d.n > 0 and
 * d.n >= |d x n| (the attacker is within the 45 degree wedge behind the object; an exact diagonal
 * is covered by both adjacent objects).
 */
export function getCoverAgainst(grid: Grid, target: Pos, attacker: Pos): CoverInfo {
  const dx = attacker.x - target.x;
  const dy = attacker.y - target.y;
  let level: CoverLevel = 'none';
  let anyCover = false;
  const sources: Pos[] = [];
  for (const d of DIRECTIONS) {
    const n = DIRS[d];
    const p = { x: target.x + n.x, y: target.y + n.y };
    const c = coverOf(tileAt(grid, p));
    if (c === 'none') continue;
    anyCover = true;
    const along = dx * n.x + dy * n.y;
    const perp = Math.abs(dx * n.y - dy * n.x);
    if (along > 0 && along >= perp) {
      sources.push(p);
      if (c === 'full') level = 'full';
      else if (level === 'none') level = 'half';
    }
  }
  return { level, sources, anyCover };
}

/** Tiles on the Bresenham line from a to b, inclusive of both ends. */
export function lineTiles(a: Pos, b: Pos): Pos[] {
  const out: Pos[] = [];
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

function clearLine(grid: Grid, a: Pos, b: Pos): boolean {
  // Tall cover hugged by either end (the first/last tile on the line) is shot over, not through:
  // that is what makes it cover. Anything farther out is a wall and blocks the line. Walks the same
  // Bresenham line as lineTiles() without allocating (this runs thousands of times per AI turn).
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const len = Math.max(dx, dy) + 1;
  if (len <= 4) return true;
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let x = a.x;
  let y = a.y;
  let err = dx - dy;
  for (let i = 0; i < len - 2; i++) {
    if (i >= 2) {
      const row = grid.tiles[y];
      const tile = row ? row[x] : undefined;
      if (tile === 'full' || tile === 'destructible') return false;
    }
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return true;
}

/**
 * Line of sight: clear Bresenham line in either direction (makes LOS symmetric). Full cover blocks the
 * line except on the tiles right next to the shooter or the target.
 */
export function hasLineOfSight(grid: Grid, a: Pos, b: Pos): boolean {
  return clearLine(grid, a, b) || clearLine(grid, b, a);
}

export function withinVision(a: Pos, b: Pos, range = VISION_RANGE): boolean {
  return distSq(a, b) <= range * range;
}

/** Orthogonal + diagonal neighbours inside the grid. */
export function neighbors8(grid: Grid, p: Pos): Pos[] {
  const out: Pos[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const q = { x: p.x + dx, y: p.y + dy };
      if (inBounds(grid, q)) out.push(q);
    }
  }
  return out;
}

/**
 * Walkable steps from `p` the way units actually move: 8-connected, but a diagonal may not cut the
 * corner of a cover object. `passable` decides what counts as walkable (default: real terrain).
 */
export function stepNeighbors(
  grid: Grid,
  p: Pos,
  passable: (q: Pos) => boolean = (q) => isWalkable(grid, q),
): Pos[] {
  const out: Pos[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const q = { x: p.x + dx, y: p.y + dy };
      if (!inBounds(grid, q) || !passable(q)) continue;
      if (
        dx !== 0 &&
        dy !== 0 &&
        (!passable({ x: p.x + dx, y: p.y }) || !passable({ x: p.x, y: p.y + dy }))
      )
        continue;
      out.push(q);
    }
  }
  return out;
}
