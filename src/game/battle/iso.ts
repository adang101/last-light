/**
 * Pure isometric helpers for the battle view (no Phaser). Grid coordinates are continuous: a tile
 * (x, y) occupies [x, x+1] x [y, y+1]. A camera rotation turns the grid by 90 degrees steps before
 * the 2:1 projection, so "up" on screen is a different grid corner for each of the 4 angles.
 *
 * Screen coordinates here are "world pixels" centred on the middle of the grid at ground level;
 * the scene scales and offsets them (zoom, pan, viewport fit).
 */

export const TILE_W = 64;
export const TILE_H = 32;
/** Pixels per height level (1 level = a full-height wall). */
export const TILE_Z = 40;

export type Rotation = 0 | 1 | 2 | 3;

export interface Vec2 {
  x: number;
  y: number;
}

export interface GridDims {
  w: number;
  h: number;
}

export function normalizeRotation(r: number): Rotation {
  return (((Math.round(r) % 4) + 4) % 4) as Rotation;
}

/** Rotate a continuous grid point (0..w, 0..h) into the rotated frame. Rotated dims swap for odd r. */
export function rotatePoint(p: Vec2, rot: Rotation, { w, h }: GridDims): Vec2 {
  switch (rot) {
    case 0:
      return { x: p.x, y: p.y };
    case 1:
      return { x: h - p.y, y: p.x };
    case 2:
      return { x: w - p.x, y: h - p.y };
    case 3:
      return { x: p.y, y: w - p.x };
  }
}

export function unrotatePoint(p: Vec2, rot: Rotation, { w, h }: GridDims): Vec2 {
  switch (rot) {
    case 0:
      return { x: p.x, y: p.y };
    case 1:
      return { x: p.y, y: h - p.x };
    case 2:
      return { x: w - p.x, y: h - p.y };
    case 3:
      return { x: w - p.y, y: p.x };
  }
}

/** Rotate a direction vector (no translation). */
export function rotateVector(v: Vec2, rot: Rotation): Vec2 {
  switch (rot) {
    case 0:
      return { x: v.x, y: v.y };
    case 1:
      return { x: -v.y, y: v.x };
    case 2:
      return { x: -v.x, y: -v.y };
    case 3:
      return { x: v.y, y: -v.x };
  }
}

function rotatedDims(rot: Rotation, { w, h }: GridDims): GridDims {
  return rot % 2 === 0 ? { w, h } : { w: h, h: w };
}

/** Project a continuous grid point at height `z` (in levels) to world pixels. */
export function gridToScreen(
  gx: number,
  gy: number,
  z: number,
  rot: Rotation,
  dims: GridDims,
): Vec2 {
  const r = rotatePoint({ x: gx, y: gy }, rot, dims);
  const rd = rotatedDims(rot, dims);
  const u = r.x - rd.w / 2;
  const v = r.y - rd.h / 2;
  return { x: ((u - v) * TILE_W) / 2, y: ((u + v) * TILE_H) / 2 - z * TILE_Z };
}

/** Inverse of gridToScreen for a plane at height `z`. Returns continuous grid coordinates. */
export function screenToGrid(
  sx: number,
  sy: number,
  z: number,
  rot: Rotation,
  dims: GridDims,
): Vec2 {
  const a = (sx * 2) / TILE_W; // u - v
  const b = ((sy + z * TILE_Z) * 2) / TILE_H; // u + v
  const rd = rotatedDims(rot, dims);
  const u = (a + b) / 2 + rd.w / 2;
  const v = (b - a) / 2 + rd.h / 2;
  return unrotatePoint({ x: u, y: v }, rot, dims);
}

/** Painter's-algorithm key for something standing at a continuous grid point: larger = nearer. */
export function depthOf(gx: number, gy: number, rot: Rotation, dims: GridDims): number {
  const r = rotatePoint({ x: gx, y: gy }, rot, dims);
  return r.x + r.y;
}

/** The four corners of a tile's top face at height `z`, in screen order (top, right, bottom, left). */
export function tileDiamond(
  tx: number,
  ty: number,
  z: number,
  rot: Rotation,
  dims: GridDims,
): Vec2[] {
  const corners = [
    gridToScreen(tx, ty, z, rot, dims),
    gridToScreen(tx + 1, ty, z, rot, dims),
    gridToScreen(tx + 1, ty + 1, z, rot, dims),
    gridToScreen(tx, ty + 1, z, rot, dims),
  ];
  // Sort into top, right, bottom, left by screen position.
  const top = corners.reduce((a, c) => (c.y < a.y ? c : a));
  const bottom = corners.reduce((a, c) => (c.y > a.y ? c : a));
  const rest = corners.filter((c) => c !== top && c !== bottom);
  const [first, second] = rest as [Vec2, Vec2];
  const left = first.x <= second.x ? first : second;
  const right = first.x <= second.x ? second : first;
  return [top, right, bottom, left];
}

export function pointInPolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Vec2;
    const b = poly[j] as Vec2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Which tile is under a world-pixel point? `heightOf(x, y)` gives each tile's top height in levels,
 * so raised tiles and cover blocks win over the ground behind them (nearest top face wins).
 */
export function pickTile(
  sx: number,
  sy: number,
  rot: Rotation,
  dims: GridDims,
  heightOf: (x: number, y: number) => number,
): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDepth = -Infinity;
  for (let y = 0; y < dims.h; y++) {
    for (let x = 0; x < dims.w; x++) {
      const poly = tileDiamond(x, y, heightOf(x, y), rot, dims);
      if (!pointInPolygon({ x: sx, y: sy }, poly)) continue;
      const d = depthOf(x + 0.5, y + 0.5, rot, dims);
      if (d > bestDepth) {
        bestDepth = d;
        best = { x, y };
      }
    }
  }
  return best;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Bounding box of the whole board in world pixels (ground diamond plus `maxHeight` levels of walls). */
export function boardBounds(rot: Rotation, dims: GridDims, maxHeight = 1, unitHeight = 40): Bounds {
  const pts = [
    gridToScreen(0, 0, 0, rot, dims),
    gridToScreen(dims.w, 0, 0, rot, dims),
    gridToScreen(dims.w, dims.h, 0, rot, dims),
    gridToScreen(0, dims.h, 0, rot, dims),
  ];
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y)) - maxHeight * TILE_Z - unitHeight;
  const maxY = Math.max(...pts.map((p) => p.y)) + 6;
  return { minX, minY, maxX, maxY };
}

/** Scale that fits `bounds` inside an area, with a margin (in pixels). */
export function fitScale(bounds: Bounds, areaW: number, areaH: number, margin = 12): number {
  const bw = bounds.maxX - bounds.minX;
  const bh = bounds.maxY - bounds.minY;
  return Math.max(0.1, Math.min((areaW - margin * 2) / bw, (areaH - margin * 2) / bh));
}

/** Rotation after turning the camera `dir` steps (+1 = clockwise on screen). */
export function stepRotation(rot: Rotation, dir: 1 | -1): Rotation {
  return normalizeRotation(rot + dir);
}

/**
 * World-container scale (CSS px per art px) for a zoom level on a canvas with `dpr` canvas pixels per CSS
 * pixel. Level n shows each art pixel as exactly n canvas pixels, so pixel art stays crisp.
 */
export function zoomScale(level: 1 | 2 | 3, dpr: number): number {
  return level / Math.max(1, dpr);
}
