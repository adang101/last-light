/**
 * Dressing stage: loose cover in `scatter` sockets and along streets, a minimum of cover in every wide-open
 * region, default surfaces, and sealing of tiny walkable pockets that nothing can reach.
 *
 * Cover pieces are placed with a one-tile gap to any other solid tile, so scatter never pinches a street or
 * a doorway shut; the validation stage double-checks connectivity anyway.
 */
import { Rng } from '../rng';
import { isSolidChar, walkDistances } from './blueprint';
import type { Blueprint, Poi } from './types';

/** Regions of the cover-density check (tiles per side). */
export const REGION = 8;
export const MIN_REGION_COVER = 2;
export const MAX_REGION_COVER_SHARE = 0.55;
/** A region needs this many open outdoor tiles before it must hold cover. */
export const MIN_OUTDOOR_OPEN = 36;

const PIECES: { weight: number; cells: [number, number][]; ch: string }[] = [
  { weight: 58, cells: [[0, 0]], ch: 'h' },
  {
    weight: 14,
    cells: [
      [0, 0],
      [1, 0],
    ],
    ch: 'h',
  },
  {
    weight: 10,
    cells: [
      [0, 0],
      [0, 1],
    ],
    ch: 'h',
  },
  { weight: 12, cells: [[0, 0]], ch: 'F' },
  {
    weight: 6,
    cells: [
      [0, 0],
      [1, 0],
    ],
    ch: 'F',
  },
];

function pickPiece(rng: Rng) {
  const total = PIECES.reduce((s, p) => s + p.weight, 0);
  let roll = rng.int(1, total);
  for (const p of PIECES) {
    roll -= p.weight;
    if (roll <= 0) return p;
  }
  return PIECES[0] as (typeof PIECES)[number];
}

function poiTiles(pois: readonly Poi[]): { x: number; y: number }[] {
  return pois.flatMap((p) => [p.pos, ...p.area]);
}

/** Tiles inside any building footprint, and tiles within 2 of a doorway. */
function buildingMasks(bp: Blueprint): { inside: Uint8Array; nearDoor: Uint8Array } {
  const { width, height } = bp;
  const inside = new Uint8Array(width * height);
  const nearDoor = new Uint8Array(width * height);
  for (const b of bp.buildings) {
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) {
        inside[y * width + x] = 1;
        const edge = x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1;
        if (edge && !isSolidChar(bp.terrain[y]?.[x])) {
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < width && ny < height) nearDoor[ny * width + nx] = 1;
            }
        }
      }
    }
  }
  return { inside, nearDoor };
}

export function dress(bp: Blueprint, seed: number): void {
  const rng = new Rng(seed);
  const { width, height, terrain } = bp;
  const idx = (x: number, y: number) => y * width + x;
  const { inside, nearDoor } = buildingMasks(bp);

  // Tiles that must stay clear: landing zone, POI areas, pods, patrol routes, poi/pod/lz sockets.
  const keep = new Uint8Array(width * height);
  const mark = (x: number, y: number, r = 0) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height) keep[idx(nx, ny)] = 1;
      }
  };
  for (const p of bp.landingZone) mark(p.x, p.y, 1);
  for (const p of poiTiles(bp.pois)) mark(p.x, p.y, 1);
  for (const pod of bp.pods) {
    for (const u of pod.units) mark(u.pos.x, u.pos.y, 1);
    for (const w of pod.patrol ?? []) mark(w.x, w.y);
  }
  for (const s of bp.sockets) {
    if (s.kind === 'scatter') continue;
    for (let y = s.y; y < s.y + s.h; y++)
      for (let x = s.x; x < s.x + s.w; x++) mark(x, y, s.kind === 'poi' ? 1 : 0);
  }

  const solidAt = (x: number, y: number) => isSolidChar(terrain[y]?.[x]);
  const place = (x: number, y: number, piece: (typeof PIECES)[number]): boolean => {
    const cells = piece.cells.map(([dx, dy]) => [x + dx, y + dy] as const);
    for (const [cx, cy] of cells) {
      if (cx < 0 || cy < 0 || cx >= width || cy >= height) return false;
      if (terrain[cy]?.[cx] !== '.' || keep[idx(cx, cy)] || nearDoor[idx(cx, cy)]) return false;
    }
    // One-tile gap to anything solid that is not part of the piece.
    for (const [cx, cy] of cells)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (cells.some(([qx, qy]) => qx === nx && qy === ny)) continue;
          if (solidAt(nx, ny)) return false;
        }
    for (const [cx, cy] of cells) (terrain[cy] as string[])[cx] = piece.ch;
    return true;
  };

  // 1. Scatter sockets.
  for (const s of bp.sockets) {
    if (s.kind !== 'scatter') continue;
    const target = Math.max(1, Math.round(s.w * s.h * 0.4));
    let placed = 0;
    for (let tries = 0; tries < target * 10 && placed < target; tries++) {
      const x = s.x + rng.int(0, s.w - 1);
      const y = s.y + rng.int(0, s.h - 1);
      if (place(x, y, pickPiece(rng))) placed++;
    }
  }

  // 2. Along streets (surface `=`), off the junctions.
  const road = (x: number, y: number) => bp.surfaces[y]?.[x] === '=';
  const streetTiles: [number, number][] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!road(x, y) || terrain[y]?.[x] !== '.') continue;
      const horiz = road(x - 2, y) && road(x + 2, y);
      const vert = road(x, y - 2) && road(x, y + 2);
      if (!(horiz && vert)) streetTiles.push([x, y]);
    }
  const streetTarget = Math.round(streetTiles.length * 0.05);
  let streetPlaced = 0;
  for (const [x, y] of rng.shuffle(streetTiles)) {
    if (streetPlaced >= streetTarget) break;
    if (place(x, y, pickPiece(rng))) streetPlaced++;
  }

  // 3. Every wide-open outdoor region gets a minimum of cover.
  for (let ry = 0; ry < height; ry += REGION) {
    for (let rx = 0; rx < width; rx += REGION) {
      const open: [number, number][] = [];
      let cover = 0;
      let lz = false;
      for (let y = ry; y < Math.min(height, ry + REGION); y++)
        for (let x = rx; x < Math.min(width, rx + REGION); x++) {
          const ch = terrain[y]?.[x];
          if (ch === 'h' || ch === 'F' || ch === 'D') cover++;
          else if (!inside[idx(x, y)]) open.push([x, y]);
          if (keep[idx(x, y)] && bp.landingZone.some((p) => p.x === x && p.y === y)) lz = true;
        }
      if (lz || open.length < MIN_OUTDOOR_OPEN) continue;
      for (const [x, y] of rng.shuffle(open)) {
        if (cover >= MIN_REGION_COVER + 1) break;
        if (place(x, y, pickPiece(rng))) cover++;
      }
    }
  }

  // 4. Default surfaces.
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (bp.surfaces[y]?.[x] === '.') (bp.surfaces[y] as string[])[x] = 'd';

  sealPockets(bp);
}

/** Fill walkable pockets (up to 8 tiles) that cannot be reached from the landing zone. */
export function sealPockets(bp: Blueprint): void {
  const dist = walkDistances(bp, bp.soldierSpawns.slice(0, 1));
  const { width, height } = bp;
  const seen = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (seen[i] || dist[i] !== -1 || isSolidChar(bp.terrain[y]?.[x])) continue;
      const comp: number[] = [i];
      seen[i] = 1;
      for (let q = 0; q < comp.length; q++) {
        const cur = comp[q] as number;
        const cx = cur % width;
        const cy = (cur - cx) / width;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const ni = ny * width + nx;
          if (seen[ni] || isSolidChar(bp.terrain[ny]?.[nx])) continue;
          seen[ni] = 1;
          comp.push(ni);
        }
      }
      if (comp.length <= 8)
        for (const c of comp) (bp.terrain[Math.floor(c / width)] as string[])[c % width] = 'F';
    }
  }
}
