/**
 * M4f: the war table's looks for the Act II regions (TILE frame, painted on terrain.ts's plinth). Silverrun Basin is
 * old farmland gone back to grass: plots with furrows running their own ways, hedgerows, fence posts, and wet meadows
 * with reeds along the river. The Glass Flats are one fused sheet: big plates split by cracks, frozen ripples, black
 * sand and spikes. The Canyon rim is cut by a gorge with banded walls. Restored ash is young grass in planted rows
 * with the last of the ash at its edges. Each look has enough variants that a region does not look tiled, and a
 * `site` with a clear, low centre for a model. DOM-free and deterministic.
 */
import type { TerrainLook } from '../../eden/art';
import { PixelBuffer } from '../buffer';
import {
  ASPHALT,
  BONE,
  GLASS,
  GRASS,
  IVORY,
  KHAKI,
  OUTLINE,
  PEARL,
  ROCK,
  RUST,
  SOIL,
  SPACE,
  STAR,
  WOOD,
  type Ramp,
} from '../palette';
import { ink, Sketch, type Rows } from '../icons/ink';
import { R_TOP, WATER, edgeDist, hash, noise, rng, tn } from './inks';
import {
  DEAD,
  LEAF,
  STONE,
  mesa,
  plinth,
  scatter,
  sprite,
  stand,
  type Ground,
  type Look,
} from './terrain';

const mod = (n: number, m: number): number => ((n % m) + m) % m;

function art(rows: Rows, legend: Readonly<Record<string, Ramp | number>>): PixelBuffer {
  return ink(new Sketch(rows[0]!.length, rows.length).put(rows), { legend, base: 'mid' });
}

/** Thin things (reeds, stems, a lattice): an outline would fill their gaps, so they stand on a shadow instead. */
function thin(rows: Rows, legend: Readonly<Record<string, Ramp | number>>): PixelBuffer {
  return ink(new Sketch(rows[0]!.length, rows.length).put(rows), {
    legend,
    base: 'mid',
    outline: false,
  });
}

// --- Silverrun: farmland ----------------------------------------------------------------------------------------
/** How a variant is split into plots: a boundary's angle and offset, and a second one across it (or none). */
const PLOTS: readonly { a: number; o: number; b: number | null }[] = [
  { a: 0.35, o: -3, b: 5 },
  { a: -0.4, o: 4, b: null },
  { a: 1.25, o: 2, b: -6 },
  { a: 0.1, o: 6, b: -4 },
  { a: -1.1, o: -5, b: null },
  { a: 0.75, o: 0, b: 8 },
];

/** Which plot a plan point is in (0..3), and how far it is from the nearest boundary. */
function plotAt(v: number, px: number, py: number): { id: number; d: number } {
  const p = PLOTS[v % PLOTS.length] as (typeof PLOTS)[number];
  const c = Math.cos(p.a);
  const s = Math.sin(p.a);
  const u = -s * px + c * py - p.o;
  const w = c * px + s * py;
  let id = u < 0 ? 0 : 1;
  let d = Math.abs(u);
  if (p.b !== null && u < 0) {
    if (w > p.b) id = 2;
    d = Math.min(d, Math.abs(w - p.b));
  }
  return { id, d };
}

/** A plot's crop: the row direction, spacing, and the two tones of its rows. */
const CROPS: readonly { a: number; gap: number; row: number; between: number }[] = [
  { a: 0, gap: 3, row: tn(GRASS, 4), between: tn(GRASS, 3) }, // green rows
  { a: 1.05, gap: 4, row: tn(KHAKI, 3), between: tn(GRASS, 4) }, // hay stubble
  { a: 0.5, gap: 3, row: tn(SOIL, 2), between: tn(SOIL, 3) }, // ploughed
  { a: -0.7, gap: 4, row: tn(GRASS, 3), between: tn(GRASS, 2) }, // fallow
];

const farmGround =
  (v: number) =>
  (s: number): Ground =>
  (x, y, px, py) => {
    const { id, d } = plotAt(v, px, py);
    const n = noise(x, y, 7, s);
    // the track or hedge line between plots
    if (d < 1) return tn(GRASS, 2);
    // the wild has come back in patches
    if (n > 0.74) return tn(GRASS, hash(x, y, s) < 0.15 ? 4 : 3);
    const crop = CROPS[(id + v) % CROPS.length] as (typeof CROPS)[number];
    const a = crop.a + (PLOTS[v % PLOTS.length] as (typeof PLOTS)[number]).a;
    const w = Math.floor(-Math.sin(a) * px + Math.cos(a) * py + 100);
    return w % crop.gap === 0 ? crop.row : crop.between;
  };

const POST: Rows = ['w.', 'w.', 'w#'];
const BALE: Rows = ['.kkk.', 'kKkkk', 'kkkkk'];
/** A windpump gone still: a lattice mast and a bent wheel. */
const PUMP: Rows = [
  '..W..W..',
  '...ww...',
  'W.wwww.W',
  '.wwssww.',
  '.wwssww.',
  'W.wwww.W',
  '...ww...',
  '..WnnW..',
  '...nn...',
  '...nn...',
  '..nnnn..',
  '..n..n..',
  '.nn..nn.',
];

function farmRelief(v: number) {
  return (b: PixelBuffer, seed: number, site: boolean): void => {
    const r = rng(seed + 31);
    const p = PLOTS[v % PLOTS.length] as (typeof PLOTS)[number];
    const c = Math.cos(p.a);
    const sn = Math.sin(p.a);
    const things: { px: number; py: number; s: PixelBuffer }[] = [];
    // a hedgerow along the main boundary, with gaps
    for (let w = -28; w <= 28; w += 5) {
      const px = c * w - sn * p.o + (r() - 0.5) * 2;
      const py = sn * w + c * p.o;
      if (edgeDist(px, py, R_TOP).d < 4.5) continue;
      if (site && Math.hypot(px, py) < R_TOP * 0.66) continue;
      const k = r();
      if (k < 0.24) continue;
      things.push({ px, py, s: k > 0.86 && !site ? sprite('tree', LEAF) : sprite('bush', LEAF) });
    }
    // fence posts along the second boundary
    if (p.b !== null)
      for (let u = -26; u < p.o - 3; u += 5) {
        const px = c * p.b - sn * u;
        const py = sn * p.b + c * u;
        if (edgeDist(px, py, R_TOP).d < 4 || (site && Math.hypot(px, py) < R_TOP * 0.66)) continue;
        things.push({ px, py, s: thin(POST, { w: tn(WOOD, 3) }) });
      }
    if (!site) {
      const spots = scatter(seed + 5, 3, false, 0.25, 0.72);
      spots.forEach((s, i) => {
        if (v % 3 === 1 && i === 0)
          things.push({ ...s, s: art(PUMP, { w: IVORY, s: ROCK, n: WOOD }) });
        else if (v % 2 === 0) things.push({ ...s, s: art(BALE, { k: KHAKI }) });
        else things.push({ ...s, s: sprite('tuft', LEAF) });
      });
    }
    for (const t of things.sort((a, z) => a.py - z.py)) stand(b, t.s, t.px, t.py);
  };
}

// --- Silverrun: the river's meadows ----------------------------------------------------------------------------
/** Wet meadow: lush by the water, pools of standing silver, silt where the river has been. */
const meadowGround =
  (s: number): Ground =>
  (x, y, _px, py) => {
    const n = noise(x, y, 8, s);
    const m = noise(x, y * 1.6, 9, s + 4);
    if (m > 0.86) return tn(WATER, y % 3 === 0 ? 4 : 3);
    if (m > 0.8) return tn(KHAKI, 4);
    let t = n < 0.35 ? 3 : 4;
    if (mod(Math.floor(py * 0.8 + n * 6), 7) === 0 && n > 0.4) t = 5;
    if (hash(x, y, s) < 0.04) t = 5;
    return tn(GRASS, t);
  };

const REEDS: Rows = ['k...k..', 'k.k.k.k', 'l.k.l.k', 'lll.lll', 'dllllld', '.ddddd.'];

function meadowRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 32);
  for (const s of scatter(seed, site ? 6 : 9, site, 0.42)) {
    const k = r();
    stand(
      b,
      k < 0.6
        ? thin(REEDS, { k: tn(KHAKI, 5), l: tn(GRASS, 5), d: tn(GRASS, 1) })
        : sprite(k < 0.85 ? 'bush' : 'tree', LEAF),
      s.px,
      s.py,
    );
  }
}

// --- the Glass Flats --------------------------------------------------------------------------------------------
/** Plate seeds per variant: the fused sheet cracked into a few big plates around these plan points. */
function plates(seed: number, n: number): { x: number; y: number; t: number }[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({
    x: (r() - 0.5) * 60,
    y: (r() - 0.5) * 60,
    t: r() < 0.6 ? 3 : 4,
  }));
}

/** The sheet's highlight: starlight caught on glass (cool, never the Aegis's violet or teal). */
const SHEEN = tn(STAR, 0);

const fusedGround =
  (v: number) =>
  (s: number): Ground => {
    const ps = plates(s, 5 + (v % 3));
    const r = rng(s + 3);
    // variants 1 and 3 hold a frozen ripple: the ring a lance or a strike left when the ground was liquid
    const ripple = v === 1 || v === 3 ? { x: (r() - 0.5) * 18, y: (r() - 0.5) * 18 } : null;
    const sand = v === 2 || v === 4;
    return (x, y, px, py) => {
      const wx = px + (noise(x, y, 6, s) - 0.5) * 4;
      const wy = py + (noise(x + 50, y, 6, s) - 0.5) * 4;
      if (sand && noise(x, y, 13, s + 8) > 0.6) {
        // black sand drifted over the sheet
        return tn(SAND, mod(Math.floor(wy * 1.2 + wx * 0.3), 5) === 0 ? 3 : 2);
      }
      let a = Infinity;
      let b = Infinity;
      let near = ps[0]!;
      for (const p of ps) {
        const d = Math.hypot(wx - p.x, wy - p.y);
        if (d < a) {
          b = a;
          a = d;
          near = p;
        } else if (d < b) b = d;
      }
      if (ripple) {
        const d = Math.hypot(px - ripple.x, py - ripple.y);
        const k = mod(Math.floor(d), 5);
        if (d < 19 && k === 0) return py < ripple.y ? tn(GLASS, 1) : tn(GLASS, 5);
        if (d < 19 && k === 1) return tn(GLASS, 4);
        if (d < 3) return tn(GLASS, 0);
      }
      // the crack: a black line with its lower lip catching the light
      if (b - a < 1.1) return tn(GLASS, 0);
      if (b - a < 2.6 && wy > near.y - 2 && hash(x >> 1, y >> 1, s) < 0.75) return tn(GLASS, 5);
      // long sheen across a plate
      const st = mod(Math.floor(px - py * 1.6 + near.t * 7), 23);
      if (st < 2) return st === 0 ? SHEEN : tn(GLASS, 5);
      if (hash(x, y, s) < 0.003) return tn(IVORY, 4);
      return tn(GLASS, near.t);
    };
  };
const SAND: Ramp = [SPACE[0], SPACE[1], GLASS[2], ASPHALT[2], GLASS[4]] as Ramp;

/** Clear spikes: pale edges on black bodies, taller and rarer than Act I's shards. */
const SPIKE: Ramp = [GLASS[1], GLASS[3], GLASS[5], STAR[1], PEARL[5]] as Ramp;
const SPIRES: readonly Rows[] = [
  ['...p....', '..pp....', '..pp..p.', '..ppp.p.', '.pppp.pp', '.pppppp.', 'pppppppp', '.pppppp.'],
  ['.p...', '.pp..', '.pp.p', 'ppp.p', 'ppppp', '.ppp.'],
  ['..p.', '.pp.', '.pp.', 'ppp.', 'pppp'],
];
/** A blister in the sheet: a glass bubble that never burst. */
const BLISTER: Rows = ['..ppp..', '.pPpgg.', 'pPpgggg', 'ppggggg', '.ggggg.'];

function fusedRelief(v: number) {
  return (b: PixelBuffer, seed: number, site: boolean): void => {
    const r = rng(seed + 33);
    const n = site ? 3 : ([6, 1, 2, 2, 3, 4][v] ?? 3);
    for (const s of scatter(seed, n, site, 0.2, 0.78)) {
      const k = r();
      const row = v === 0 && k < 0.6 ? SPIRES[0]! : k < 0.5 ? SPIRES[1]! : SPIRES[2]!;
      stand(
        b,
        v === 5 && k < 0.6 ? art(BLISTER, { p: SPIKE, g: GLASS }) : art(row, { p: SPIKE }),
        s.px,
        s.py,
      );
    }
  };
}

// --- the Canyon rim ---------------------------------------------------------------------------------------------
/** The gorge's line across a variant: a wandering curve, its angle and its half width at a point along it. */
function gorge(v: number, seed: number, px: number, py: number): { d: number; w: number } {
  const a = [0.25, -0.45, 0.9, -0.95][v % 4] as number;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const along = c * px + s * py;
  const bend = Math.sin(along * 0.13 + v * 2) * 4 + (noise(along + 60, v, 6, seed) - 0.5) * 5;
  return { d: -s * px + c * py - bend, w: 5 + noise(along + 90, v, 9, seed + 2) * 3 };
}

const rimGround =
  (v: number, open: boolean) =>
  (s: number): Ground =>
  (x, y, px, py) => {
    const n = noise(x, y, 7, s);
    // a site keeps its gorge at the back rim, clear of the model
    const g = open ? gorge(v, s, px, py) : gorge(0, s, px, py + 19);
    if (Math.abs(g.d) < g.w) {
      const k = (g.d + g.w) / (2 * g.w); // 0 at the far wall's lip, 1 at the near lip
      // the far wall faces the viewer: banded strata, then the dark floor, then the near lip hides the rest
      if (k < 0.14) return tn(SOIL, 5);
      if (k < 0.3) return tn(RUST, 4);
      if (k < 0.42) return tn(SOIL, 2);
      if (k < 0.56) return tn(RUST, 2);
      if (k < 0.66) return tn(SOIL, 1);
      return k > 0.93 ? tn(SOIL, 0) : OUTLINE;
    }
    // stepped terraces following the gorge
    const e = Math.abs(g.d) - g.w;
    if (e < 1.2) return tn(SOIL, 5);
    if (mod(Math.floor(e), 9) === 0 && n > 0.35) return tn(RUST, 3);
    if (hash(x, y, s) < 0.04) return tn(SOIL, 5);
    return tn(SOIL, n < 0.3 ? 3 : 4);
  };

function rimRelief(v: number) {
  return (b: PixelBuffer, seed: number, site: boolean): void => {
    const r = rng(seed + 34);
    for (const s of scatter(seed, site ? 2 : 6, site, 0.3)) {
      const g = gorge(v, seed, s.px, s.py);
      if (!site && Math.abs(g.d) < g.w + 3) continue;
      stand(
        b,
        r() < 0.5 && !site
          ? mesa(6 + Math.floor(r() * 3), 6 + Math.floor(r() * 4), seed)
          : sprite('rock', STONE),
        s.px,
        s.py,
      );
    }
  };
}

// --- restored ash -----------------------------------------------------------------------------------------------
/** Young grass coming in from the planted rows, the last ash lying along the edges. */
const restoredGround =
  (s: number): Ground =>
  (x, y, px, py) => {
    const e = edgeDist(px, py, R_TOP).d;
    const n = noise(x, y, 6, s);
    if (e < 3 + n * 9) {
      if (e > 1 + n * 7) return tn(SOIL, 2);
      return hash(x, y, s) < 0.12 ? tn(BONE, 3) : tn(BONE, 2);
    }
    // seeded rows, still in line
    if (mod(Math.floor(py + px * 0.25), 10) === 0) return tn(SOIL, 3);
    if (hash(x, y, s) < 0.018) return tn(IVORY, 4); // first flowers
    return tn(GRASS, n < 0.5 ? 4 : 5);
  };

const SAPLING: Rows = ['.LL..', 'LLll.', 'Lllld', '.lldd', '..n.d', '.ddd.'];

function restoredRelief(b: PixelBuffer, seed: number, site: boolean): void {
  // saplings in planted lines, and one stump left from before
  for (let row = -2; row <= 2; row++)
    for (let k = -2; k <= 2; k++) {
      const px = k * 9 + (row & 1) * 4;
      const py = row * 9 - px * 0.25;
      if (edgeDist(px, py, R_TOP).d < 9) continue;
      if (site && Math.hypot(px, py) < R_TOP * 0.62) continue;
      if (hash(row, k, seed) < 0.25) continue;
      stand(
        b,
        thin(SAPLING, { l: tn(GRASS, 3), L: tn(GRASS, 5), n: tn(WOOD, 2), d: tn(GRASS, 1) }),
        px,
        py,
      );
    }
  for (const s of scatter(seed + 9, 1, true, 0.7)) stand(b, sprite('stump', DEAD), s.px, s.py);
}

// --- the table ----------------------------------------------------------------------------------------------------
function lookOf(look: TerrainLook, v: number, site: boolean): Look {
  switch (look) {
    case 'farmland':
      return { ground: farmGround(v), side: SOIL, relief: farmRelief(v) };
    case 'meadow':
      return { ground: meadowGround, side: SOIL, relief: meadowRelief };
    case 'fused':
      return { ground: fusedGround(v), side: GLASS, relief: fusedRelief(v) };
    case 'rim':
      return { ground: rimGround(v, !site), side: RUST, relief: rimRelief(v) };
    case 'restored':
      return { ground: restoredGround, side: SOIL, relief: restoredRelief };
  }
}

const SEED: Readonly<Record<TerrainLook, number>> = {
  farmland: 21,
  meadow: 22,
  fused: 23,
  rim: 24,
  restored: 25,
};

/** A regional terrain tile: variant 0..LOOK_VARIANTS[look]-1, or `site` (the centre clear and low for a model). */
export function lookTile(look: TerrainLook, variant: number | 'site'): PixelBuffer {
  const site = variant === 'site';
  const v = site ? 0 : variant;
  const seed = SEED[look] * 97 + (site ? 61 : v * 13);
  const l = lookOf(look, v, site);
  const b = plinth(l.ground(seed), l.side);
  l.relief(b, seed, site);
  return b;
}
