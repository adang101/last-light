/**
 * Eden battle ground for the pixel style test: 64 x 32 isometric diamonds (TILE_W x TILE_H of
 * src/game/battle/iso.ts, same 2:1 projection and the same grid-to-screen mapping), painted as one
 * continuous field so scrub grass, rust regolith and grey stone blend across tile borders, plus
 * hand-authored detail stamps (grass tufts, pebbles, cracks) and cover props (half: crates and a
 * hazard-striped barrier; full: a broken wall, a boulder outcrop and a precursor pylon).
 */
import { PixelBuffer, stamp, type Grid } from './buffer';
import {
  CONCRETE,
  CRATE,
  GRASS,
  HAZARD,
  PEARL,
  ROCK,
  SOIL,
  TEAL,
  TRANSPARENT,
  VIOLET,
  type Ramp,
} from './palette';
import { I3, mm, renderPrims, rotX, rotY, rotZ, type Decal, type Prim, type V3 } from './rig';

export const TILE_W = 64;
export const TILE_H = 32;
/** World units along one tile side (rig.ts units: TILE_W / sqrt 2). */
export const TILE_SIDE = TILE_W * Math.SQRT1_2;

// --- noise ---------------------------------------------------------------------------------------
export function hash(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const s = (t: number): number => t * t * (3 - 2 * t);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  const u = s(xf);
  const v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number): number {
  return (
    (vnoise(x, y, seed) * 4 +
      vnoise(x * 2.1, y * 2.1, seed + 7) * 2 +
      vnoise(x * 4.3, y * 4.3, seed + 13)) /
    7
  );
}

// --- ground ---------------------------------------------------------------------------------------
type Ground = 'grass' | 'soil' | 'rock';

function groundAt(gx: number, gy: number, seed: number): Ground {
  const n = fbm(gx * 0.42, gy * 0.42, seed);
  if (n > 0.56) return 'grass';
  if (n < 0.33) return 'rock';
  return 'soil';
}

const GROUND_RAMP: Record<Ground, Ramp> = { grass: GRASS, soil: SOIL, rock: ROCK };

/** Grass tuft, pebble and crack stamps (hand-authored). a = light, b = mid, c = dark. */
const TUFT_A: Grid = {
  rows: ['.a..a', 'ab.ab', '.bab.'],
  key: { a: GRASS[5] as number, b: GRASS[4] as number },
};
const TUFT_B: Grid = {
  rows: ['a.a', 'bab'],
  key: { a: GRASS[5] as number, b: GRASS[3] as number },
};
const PEBBLE: Grid = {
  rows: ['ab', 'cc'],
  key: { a: ROCK[5] as number, b: ROCK[4] as number, c: SOIL[1] as number },
};
const PEBBLE_B: Grid = {
  rows: ['.ab.', 'abbc', '.cc.'],
  key: { a: ROCK[5] as number, b: ROCK[3] as number, c: SOIL[1] as number },
};
const CRACK: Grid = {
  rows: ['cc....', '..cc..', '..a.cc'],
  key: { c: ROCK[1] as number, a: ROCK[4] as number },
};

/** The hand-authored ground stamps (checked by tests/pixel). */
export const GROUND_STAMPS: readonly Grid[] = [TUFT_A, TUFT_B, PEBBLE, PEBBLE_B, CRACK];

/** Screen offset of a grid point (tile corner coordinates) relative to the grid's (0, 0) corner. */
export function gridPx(gx: number, gy: number): { x: number; y: number } {
  return { x: ((gx - gy) * TILE_W) / 2, y: ((gx + gy) * TILE_H) / 2 };
}

export interface Patch {
  buf: PixelBuffer;
  /** Screen pixel of grid point (0, 0) inside the buffer. */
  ox: number;
  oy: number;
  n: number;
}

/** Paint an n x n patch of ground with a cliff skirt, at 1x. */
export function paintGround(n: number, seed = 3, pad = 24, skirt = 14, top = 70): Patch {
  const w = n * TILE_W + pad * 2;
  const h = n * TILE_H + skirt + pad + top;
  const buf = new PixelBuffer(w, h);
  const ox = pad + (n * TILE_W) / 2;
  const oy = top;
  // Top surface: every pixel centre inside the patch's big diamond.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = x - ox + 0.5;
      const sy = y - oy + 0.5;
      const gx = sy / TILE_H + sx / TILE_W;
      const gy = sy / TILE_H - sx / TILE_W;
      if (gx < 0 || gy < 0 || gx >= n || gy >= n) continue;
      const g = groundAt(gx, gy, seed);
      const r = GROUND_RAMP[g];
      const t = fbm(gx * 1.3 + 9, gy * 1.3, seed + 3);
      let tn = t > 0.62 ? 4 : t > 0.42 ? 3 : 2;
      // A darker lip where grass meets bare ground (grass sits a hair higher).
      if (g !== 'grass' && groundAt(gx - 0.09, gy - 0.09, seed) === 'grass') tn = 1;
      if (g === 'grass' && groundAt(gx + 0.07, gy + 0.07, seed) !== 'grass') tn = 2;
      // Sparse 2 px dashes of texture (iso ground reads in horizontal strokes).
      const hsh = hash(x >> 1, y, seed + 21);
      if (hsh < 0.06) tn += 1;
      else if (hsh > 0.95) tn -= 1;
      buf.set(x, y, r[Math.max(1, Math.min(r.length - 1, tn))] as number);
    }
  // Faint tile grid: every fourth pixel along tile edges, one tone darker.
  for (let k = 0; k <= n; k++)
    for (let t = 0; t <= n * TILE_W; t++)
      for (const [ax, ay] of [
        [k, t / TILE_W],
        [t / TILE_W, k],
      ] as const) {
        const p = gridPx(ax, ay);
        const x = Math.floor(ox + p.x);
        const y = Math.floor(oy + p.y);
        if ((x >> 1) % 2 !== 0) continue;
        const c = buf.get(x, y);
        if (c !== TRANSPARENT) buf.set(x, y, darker(c));
      }
  // Detail stamps.
  for (let i = 0; i < n * n * 7; i++) {
    const gx = hash(i, 1, seed) * n;
    const gy = hash(i, 2, seed) * n;
    const p = gridPx(gx, gy);
    const x = Math.round(ox + p.x);
    const y = Math.round(oy + p.y);
    const g = groundAt(gx, gy, seed);
    const k = hash(i, 3, seed);
    if (g === 'grass') stamp(buf, k < 0.5 ? TUFT_A : TUFT_B, x - 2, y - 2, k < 0.25);
    else if (g === 'soil' && k < 0.45) stamp(buf, k < 0.15 ? PEBBLE_B : PEBBLE, x, y);
    else if (g === 'rock' && k < 0.5) stamp(buf, CRACK, x - 3, y - 1, k < 0.25);
  }
  // Cliff skirt under the two front edges: strata of regolith with stones, lit from the left.
  for (let s = 0; s < n * TILE_W; s++) {
    // Left front edge (gy = n), screen x from left corner to bottom corner.
    for (const side of [0, 1] as const) {
      const gx = side === 0 ? (s / (n * TILE_W)) * n : n;
      const gy = side === 0 ? n : n - (s / (n * TILE_W)) * n;
      const p = gridPx(gx, gy);
      const x = Math.floor(ox + p.x);
      const y0 = Math.floor(oy + p.y);
      for (let d = 0; d < skirt; d++) {
        const y = y0 + d;
        if (buf.get(x, y) !== TRANSPARENT && d === 0) continue;
        const band = Math.floor((d + Math.floor(vnoise(x * 0.15, 0, seed) * 3)) / 4) % 3;
        let c: number = (side === 0 ? [4, 3, 3] : [3, 2, 2])[band] ?? 2;
        if (hash(x >> 1, y, seed + 5) < 0.08) c -= 1;
        if (d === skirt - 1) c = 1;
        const ramp = band === 1 && hash(x >> 2, y >> 1, seed + 8) < 0.3 ? ROCK : SOIL;
        buf.set(x, y, ramp[c] as number);
      }
    }
  }
  return { buf, ox, oy, n };
}

/** One tone darker in whichever ramp the colour belongs to (for shadows and grid lines). */
const DARKER = new Map<number, number>();
for (const r of [GRASS, SOIL, ROCK, CONCRETE, CRATE])
  r.forEach((c, i) => DARKER.set(c, r[Math.max(0, i - 1)] as number));
export function darker(c: number): number {
  return DARKER.get(c) ?? c;
}

/** Darken the ground under a unit: a pixel ellipse centred on (cx, cy). */
export function shadow(buf: PixelBuffer, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const c = buf.get(x, y);
      if (c !== TRANSPARENT) buf.set(x, y, darker(darker(c)));
    }
}

// --- cover props (sculpted, rendered through rig.ts like the units) -------------------------------
export type PropKind = 'crates' | 'barrier' | 'wall' | 'rocks' | 'pylon';
export const PROP_COVER: Readonly<Record<PropKind, 'half' | 'full'>> = {
  crates: 'half',
  barrier: 'half',
  wall: 'full',
  rocks: 'full',
  pylon: 'full',
};

const T = TILE_SIDE / 2;

function box(c: V3, s: V3, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'box', c, size: s, rot: I3, ramp, part, round: 1, ...x };
}

/** The sculpt of a style-test cover prop (board pieces reuse them, see boardProps.ts). */
export function propPrims(kind: PropKind): Prim[] {
  switch (kind) {
    case 'crates':
      return [
        box([-4, 2, 10], [13, 13, 10], CRATE, 1),
        box([-4, 2, 10], [13.4, 13.4, 1.4], CRATE, 2, { bias: -1 }),
        box([9, -12, 7], [8, 8, 7], CRATE, 3, { rot: rotZ(0.3) }),
        box([-3, 3, 24], [8.5, 8.5, 4.5], CRATE, 4, { rot: rotZ(-0.2), bias: 1 }),
      ];
    case 'barrier': {
      const out: Prim[] = [
        box([0, 0, 6], [T - 1, 6, 6], CONCRETE, 10, { round: 1.5 }),
        box([0, 0, 15], [T - 3, 4.6, 3.5], CONCRETE, 11, { round: 1.5 }),
      ];
      for (let i = 0; i < 5; i++)
        out.push(
          box([-T + 8 + i * 8, 4.7, 15], [2, 0.6, 3.2], HAZARD, 12 + i, { round: 0.4, lo: 1 }),
        );
      return out;
    }
    case 'wall':
      return [
        box([0, 0, 22], [TILE_SIDE - 1, 5.5, 22], CONCRETE, 20, { round: 1.2, rim: true }),
        box([-T, 0, 46.5], [T - 2, 5.8, 3], CONCRETE, 21, { round: 1.2, rim: true }),
        box([-T - 6, 6.2, 37], [T - 8, 0.6, 1.1], HAZARD, 25, { round: 0.3, hi: 1 }),
        // Pilasters at the ends and the middle.
        box([-TILE_SIDE + 3, 0.5, 23], [3.2, 6.6, 23], CONCRETE, 23, {
          round: 1,
          bias: -1,
          rim: true,
        }),
        box([TILE_SIDE - 3, 0.5, 21], [3.2, 6.6, 21], CONCRETE, 24, {
          round: 1,
          bias: -1,
          rim: true,
        }),
        box([0, 0.5, 24], [2.6, 6.4, 24], CONCRETE, 26, { round: 1, rim: true }),
        // Damage: a shell bite out of the right top corner, a chipped edge and a gouge.
        {
          shape: 'ell',
          c: [T + 14, 0, 46],
          size: [17, 12, 15],
          rot: I3,
          ramp: CONCRETE,
          part: 0,
          cut: true,
        },
        {
          shape: 'ell',
          c: [T - 4, 6, 30],
          size: [5, 3, 4],
          rot: I3,
          ramp: CONCRETE,
          part: 0,
          cut: true,
        },
        {
          shape: 'ell',
          c: [-T + 6, 6.5, 14],
          size: [6, 2.4, 3],
          rot: I3,
          ramp: CONCRETE,
          part: 0,
          cut: true,
        },
        // Exposed rebar in the broken corner, rubble at its foot.
        {
          shape: 'cap',
          c: [T + 3, 0, 38],
          size: [0.55, 6, 0],
          rot: rotY(0.4),
          ramp: SOIL,
          part: 27,
        },
        {
          shape: 'cap',
          c: [T + 8, 1.5, 34],
          size: [0.55, 5, 0],
          rot: rotY(-0.5),
          ramp: SOIL,
          part: 27,
        },
        box([T + 10, 10, 2.4], [3.4, 2.8, 2.4], CONCRETE, 28, {
          rot: mm(rotZ(0.5), rotX(0.3)),
          round: 0.6,
        }),
        box([T + 18, 9, 1.8], [2.4, 2, 1.8], CONCRETE, 29, { rot: rotZ(1.1), round: 0.5 }),
        box([T + 3, 12, 1.4], [1.8, 1.6, 1.4], CONCRETE, 30, { rot: rotZ(0.2), round: 0.4 }),
      ];
    case 'rocks':
      return rockCluster();
    case 'pylon':
      return [
        box([0, 0, 3], [9, 9, 3], VIOLET, 40, { rot: rotZ(Math.PI / 4), round: 2, hi: 3 }),
        {
          shape: 'ell',
          c: [0, 0, 30],
          size: [6.5, 6.5, 26],
          rot: I3,
          ramp: PEARL,
          part: 41,
        },
        box([0, 0, 30], [6.8, 1, 20], TEAL, 42, { glow: 3, round: 0.5, rot: rotZ(Math.PI / 4) }),
        { shape: 'ell', c: [0, 0, 60], size: [3, 3, 3], rot: I3, ramp: TEAL, part: 43, glow: 3 },
      ];
  }
}

/** An irregular outcrop: overlapping, sharply faceted boulders tilted on every axis (seeded). */
function rockCluster(): Prim[] {
  const out: Prim[] = [];
  const spots: [number, number, number, number][] = [
    [-1, 0, 11, 14],
    [10, -8, 8, 9],
    [-12, 8, 7, 8.5],
    [14, 9, 4, 5.5],
    [-15, -9, 3.5, 5],
    [3, 14, 3.5, 4.5],
    [1, -3, 23, 7.5],
  ];
  spots.forEach(([x, y, z, r], i) => {
    const a = hash(i, 1, 77) * Math.PI;
    const b = (hash(i, 2, 77) - 0.5) * 1.3;
    const c = (hash(i, 3, 77) - 0.5) * 1.3;
    out.push({
      shape: 'box',
      c: [x, y, z],
      size: [r * (0.9 + hash(i, 4, 77) * 0.5), r * (0.6 + hash(i, 5, 77) * 0.3), r * 0.85],
      rot: mm(rotZ(a), mm(rotX(b), rotY(c))),
      ramp: ROCK,
      part: 30 + i,
      round: r * 0.1,
      rim: true,
    });
  });
  // Chips carved off a few edges make the faces irregular.
  out.push(
    {
      shape: 'box',
      c: [9, 3, 18],
      size: [5, 5, 5],
      rot: mm(rotZ(0.7), rotX(0.6)),
      ramp: ROCK,
      part: 0,
      cut: true,
    },
    {
      shape: 'box',
      c: [-10, -4, 16],
      size: [4, 4, 4],
      rot: mm(rotZ(0.3), rotY(0.7)),
      ramp: ROCK,
      part: 0,
      cut: true,
    },
  );
  return out;
}

/** Bullet pocks for the wall and cracks for the rocks (hand-authored, pinned with rig decals). */
const G_POCK: Grid = {
  rows: ['.d.', 'dkd', '.l.'],
  key: { d: CONCRETE[2] as number, k: CONCRETE[0] as number, l: CONCRETE[4] as number },
};
const G_CRACK_A: Grid = {
  rows: ['k...', '.k..', '.kk.', '...k'],
  key: { k: ROCK[1] as number },
};
const G_CRACK_B: Grid = {
  rows: ['..k', '.k.', 'kk.', 'k..'],
  key: { k: ROCK[1] as number },
};
const G_MOSS: Grid = {
  rows: ['.gg.', 'gGgg'],
  key: { g: GRASS[3] as number, G: GRASS[4] as number },
};
const G_STENCIL: Grid = {
  rows: ['kkk.kkk', 'k.k...k', 'k.k.kkk', 'k.k.k..', 'kkk.kkk'],
  key: { k: CONCRETE[1] as number },
};

export function propDecals(kind: PropKind): Decal[] {
  const face: V3 = [0, 1, 0];
  if (kind === 'wall')
    return [
      { at: [-T - 8, 5.6, 26], n: face, grid: G_POCK },
      { at: [-T + 2, 5.6, 21], n: face, grid: G_POCK },
      { at: [-T - 3, 5.6, 16], n: face, grid: G_POCK },
      { at: [T - 10, 5.6, 22], n: face, grid: G_POCK },
      { at: [-TILE_SIDE + 14, 5.6, 26], n: face, grid: G_STENCIL },
    ];
  if (kind === 'rocks')
    return [
      { at: [0, 12, 18], n: [0, 1, 0.2], grid: G_CRACK_A },
      { at: [10, 4, 26], n: [1, 0.3, 0.3], grid: G_CRACK_B },
      { at: [12, 10, 9], n: [0.6, 0.6, 0.4], grid: G_CRACK_A },
      { at: [-3, 0, 30], n: [0, 0, 1], grid: G_MOSS, minFacing: 0.1 },
      { at: [6, -6, 37], n: [0, 0, 1], grid: G_MOSS, minFacing: 0.1 },
      { at: [-10, 6, 33], n: [0, 0, 1], grid: G_MOSS, minFacing: 0.1 },
    ];
  return [];
}

/** A rendered prop with its tile-centre anchor. */
export function propSprite(kind: PropKind): { buf: PixelBuffer; ax: number; ay: number } {
  const w = kind === 'wall' ? 144 : 80;
  const h = 96;
  const ax = w / 2;
  const ay = h - 30;
  return {
    buf: renderPrims(propPrims(kind), { w, h, ox: ax, oy: ay, decals: propDecals(kind) }),
    ax,
    ay,
  };
}
