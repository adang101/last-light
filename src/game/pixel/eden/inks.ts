/**
 * P4: shared ground for the Eden war table's pixel art. Everything is painted at 1 art px = 2 nominal px of the art
 * contract (src/game/eden/art.ts), so a TILE frame (128 x 160 nominal) is 64 x 80 art px, a hex is 32 art px centre
 * to corner, and the scene shows it at whole device pixels per art pixel (EdenView snaps the zoom). DOM-free.
 *
 * Geometry: the table is seen from the south, plan north-south squashed by SQUASH (0.75). Plan coordinates here
 * are art px with y pointing south (toward the viewer), so screen y = plan y * SQUASH - height * LIFT.
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, OUTLINE, SCREEN, TRANSPARENT, type Ramp } from '../palette';
import { makeCam, type Cam } from '../rig';

/** Nominal px per art px. */
export const ART = 2;
export const SQ = 0.75;
export const LIFT_K = Math.sqrt(1 - SQ * SQ);
/** Plan circumradius of a hex in art px. */
export const R = 32;
/** The hex top of a plinth (inset so a seam of table shows between hexes). */
export const R_TOP = R * 0.95;
/** Visible plinth side, art px. */
export const SIDE = 3;
const SQRT3 = Math.sqrt(3);

/** Art-space frames: size and the pixel on the hex centre (the contract's frames halved). */
export const AF = {
  tile: { w: 64, h: 80, ax: 32, ay: 52 },
  model: { w: 64, h: 64, ax: 32, ay: 44 },
  decal: { w: 64, h: 56, ax: 32, ay: 28 },
  shuttle: { w: 36, h: 40, ax: 18, ay: 33 },
  marker: { w: 32, h: 40, ax: 16, ay: 31 },
  glyph: { w: 16, h: 16, ax: 8, ay: 8 },
  card: { w: 144, h: 80, ax: 72, ay: 40 },
  icon: { w: 24, h: 24, ax: 12, ay: 12 },
  sweep: { w: 240, h: 200, ax: 120, ay: 22 },
  backdrop: { w: 800, h: 550, ax: 400, ay: 275 },
} as const;
export type ArtFrame = keyof typeof AF;

/** Water: deep UTSC blue into the screen teal (no colour of its own in the palette). */
export const WATER: Ramp = [
  ACCENT[0] as number,
  ACCENT[1] as number,
  SCREEN[1] as number,
  SCREEN[2] as number,
  SCREEN[3] as number,
];

/**
 * The war table's camera for rig models: world X east, Y south (toward the viewer), Z up, seen from the south at
 * the table's tilt (screen y = Y * SQ - Z * LIFT).
 */
export const EDEN_CAM: Cam = makeCam([1, 0, 0], [0, -SQ, LIFT_K]);

/** Inside a pointy-top hex of circumradius r, for a plan offset from its centre. */
export function inHexPlan(px: number, py: number, r: number): boolean {
  const ax = Math.abs(px);
  const ay = Math.abs(py);
  return ax <= (r * SQRT3) / 2 && ay <= r - ax / SQRT3;
}

/** Inside the hex for a screen pixel of a frame centred on (cx, cy) (pixel centres). */
export function inHex(x: number, y: number, cx: number, cy: number, r: number): boolean {
  return inHexPlan(x + 0.5 - cx, (y + 0.5 - cy) / SQ, r);
}

/**
 * Distance (plan px, positive inside) from a plan point to the hex's edge, and the edge it is nearest to (the
 * contract's directions: 0 east, 1 north-east, 2 north-west, 3 west, 4 south-west, 5 south-east).
 */
export function edgeDist(px: number, py: number, r: number): { d: number; dir: number } {
  const ap = (r * SQRT3) / 2;
  let best = Infinity;
  let dir = 0;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    // plan y points south, so north-east is -y
    const nx = Math.cos(a);
    const ny = -Math.sin(a);
    const d = ap - (px * nx + py * ny);
    if (d < best) {
      best = d;
      dir = k;
    }
  }
  return { d: best, dir };
}

/** Plan unit vector toward the middle of edge `dir`. */
export function edgeNormal(dir: number): { x: number; y: number } {
  const a = (dir * Math.PI) / 3;
  return { x: Math.cos(a), y: -Math.sin(a) };
}

/** Plan corner `k` (0 = north, then clockwise on screen) of a hex of circumradius r. */
export function corner(k: number, r: number): { x: number; y: number } {
  const a = Math.PI / 2 - (k * Math.PI) / 3;
  return { x: r * Math.cos(a), y: -r * Math.sin(a) };
}

/** Screen pixel of a plan point (with height) in a frame centred on (cx, cy). */
export function toScreen(
  cx: number,
  cy: number,
  px: number,
  py: number,
  h = 0,
): { x: number; y: number } {
  return { x: Math.floor(cx + px), y: Math.floor(cy + py * SQ - h * LIFT_K) };
}

// --- noise -------------------------------------------------------------------------------------------------
/** A stable hash in [0, 1). */
export function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1) at a feature size of `cell` px. */
export function noise(x: number, y: number, cell: number, s = 0): number {
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s);
  const b = hash(x0 + 1, y0, s);
  const c = hash(x0, y0 + 1, s);
  const d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** A tiny deterministic generator. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- painting ----------------------------------------------------------------------------------------------
/** Set a pixel only where it is opaque already (paint onto a shape). */
export function paintOn(b: PixelBuffer, x: number, y: number, c: number): void {
  if (b.get(x, y) !== TRANSPARENT) b.set(x, y, c);
}

/** A filled plan ellipse (radius rx east-west, ry north-south in plan) at screen centre (cx, cy). */
export function planDisc(
  b: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: number | ((x: number, y: number, k: number) => number | null),
): void {
  const sy = ry * SQ;
  for (let y = Math.floor(cy - sy - 1); y <= Math.ceil(cy + sy + 1); y++)
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / sy;
      const k = dx * dx + dy * dy;
      if (k > 1) continue;
      const v = typeof c === 'number' ? c : c(x, y, k);
      if (v !== null) b.set(x, y, v);
    }
}

/** A 1 px plan ellipse ring; `on(angle)` can drop parts of it (dashes). */
export function planRing(
  b: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: number | ((a: number) => number | null),
): void {
  const n = Math.ceil(rx * 8);
  const sy = ry * SQ;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const v = typeof c === 'number' ? c : c(a);
    if (v === null) continue;
    b.set(Math.floor(cx + Math.cos(a) * rx), Math.floor(cy + Math.sin(a) * sy), v);
  }
}

/** Fill a convex or concave polygon (screen px, even-odd rule, pixel centres). */
export function fillPoly(
  b: PixelBuffer,
  pts: readonly { x: number; y: number }[],
  c: number | ((x: number, y: number) => number | null),
): void {
  const ys = pts.map((p) => p.y);
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i] as { x: number; y: number };
      const q = pts[(i + 1) % pts.length] as { x: number; y: number };
      if (p.y <= yc === q.y <= yc) continue;
      xs.push(p.x + ((yc - p.y) / (q.y - p.y)) * (q.x - p.x));
    }
    xs.sort((a, b2) => a - b2);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.round(xs[i] as number); x < Math.round(xs[i + 1] as number); x++) {
        const v = typeof c === 'number' ? c : c(x, y);
        if (v !== null) b.set(x, y, v);
      }
  }
}

/** Outline every opaque pixel with `colour` where it touches transparency (inside the shape, 4-neighbour). */
export function innerEdge(b: PixelBuffer, colour = OUTLINE): void {
  const hit: number[] = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y) === TRANSPARENT) continue;
      if (
        b.get(x - 1, y) === TRANSPARENT ||
        b.get(x + 1, y) === TRANSPARENT ||
        b.get(x, y - 1) === TRANSPARENT ||
        b.get(x, y + 1) === TRANSPARENT
      )
        hit.push(y * b.w + x);
    }
  for (const i of hit) b.px[i] = colour;
}

/** Copy `src` over `dst` with its top-left at (x, y), skipping transparent pixels. */
export function blitAt(dst: PixelBuffer, src: PixelBuffer, x: number, y: number): void {
  dst.blit(src, Math.round(x), Math.round(y));
}

/** Tone `t` of a ramp, clamped. */
export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;
