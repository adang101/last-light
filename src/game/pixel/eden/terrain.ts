/**
 * P4: the war table's hexes (TILE frame, 64 x 80 art px, hex top centred on (32, 52)). Each hex is a plinth of the
 * table: a terrain top in the restrained map palette, lit from the upper left, a 3 px side in the ground's cross
 * section and a 1 px dark outline, with its relief (trees, peaks, mesas, glass shards, stumps, surf) painted as
 * small outlined pixel sprites standing on it. `site` keeps the centre clear and low for a model. Fog is the same
 * plinth in dark static. DOM-free and deterministic.
 */
import type { TerrainId } from '../../../shared/colony/types';
import { PixelBuffer, outline } from '../buffer';
import {
  BONE,
  GLASS,
  GRASS,
  HULL,
  IVORY,
  OUTLINE,
  PEARL,
  ROCK,
  RUST,
  SCREEN,
  SOIL,
  SPACE,
  WOOD,
  type Ramp,
} from '../palette';
import { Sketch, ink, type Rows } from '../icons/ink';
import { AF, R_TOP, SIDE, SQ, WATER, edgeDist, hash, inHex, noise, rng, tn } from './inks';

const T = AF.tile;
const TERRAIN_SEED: Readonly<Record<TerrainId, number>> = {
  flats: 1,
  forest: 2,
  canyon: 3,
  mountains: 4,
  glass: 5,
  ash: 6,
  coast: 7,
};

/** Ground colour of a top pixel: screen (x, y), plan offset (px, py) from the hex centre. */
export type Ground = (x: number, y: number, px: number, py: number) => number;

export interface Look {
  ground: (seed: number) => Ground;
  /** The plinth's cross-section ramp (lit left face, shadowed right face). */
  side: Ramp;
  /** Relief sprites, placed per variant; `site` pushes them to the rim. */
  relief: (b: PixelBuffer, seed: number, site: boolean) => void;
}

// --- sprites -----------------------------------------------------------------------------------------------
/** Canopies: a step brighter than the ground they stand on (base tone GRASS 3, lit 4, shade 1). */
const CANOPY: Ramp = [GRASS[0], GRASS[1], GRASS[3], GRASS[4], GRASS[5]] as Ramp;
const CANOPY_DARK: Ramp = [GRASS[0], GRASS[1], GRASS[2], GRASS[3], GRASS[4]] as Ramp;
/** Fused-glass spikes: lighter than the flats, with a pearl edge. */
const SPIKE: Ramp = [GLASS[1], GLASS[3], GLASS[4], GLASS[5], PEARL[3]] as Ramp;
const SPRITES: Readonly<Record<string, Rows>> = {
  pine: ['..l..', '..l..', '.lll.', '.lll.', 'lllll', '.lll.', 'lllll', '..n..'],
  pineTall: [
    '...l...',
    '..lll..',
    '..lll..',
    '.lllll.',
    '..lll..',
    '.lllll.',
    'lllllll',
    '...n...',
  ],
  tree: ['.lll.', 'lllll', 'lllll', '.lll.', '..n..'],
  bush: ['.ll.', 'llll'],
  tuft: ['l.l', '.l.'],
  rock: ['.zz.', 'zzzz'],
  boulder: ['..zz..', '.zzzz.', 'zzzzzz', 'zzzzzz'],
  stump: ['.u.', '.u.', 'uuu'],
  snag: ['u...', 'u.u.', '.uu.', '..u.', '..u.', '.uuu'],
  hulk: ['..222.', '.22222', '222222'],
  shard: ['.p', 'pp', 'pp', 'pp', 'pp'],
  shardTall: ['p.', 'pp', 'pp', 'pp', 'pp', 'pp', 'pp'],
};

export function sprite(name: string, legend: Readonly<Record<string, Ramp | number>>): PixelBuffer {
  const rows = SPRITES[name] as Rows;
  const sk = new Sketch(rows[0]!.length, rows.length).put(rows);
  return ink(sk, { legend, base: 'mid' });
}

/** Stand a sprite on a plan point (its bottom row's middle on the point). */
export function stand(b: PixelBuffer, s: PixelBuffer, px: number, py: number): void {
  const x = Math.round(T.ax + px - s.w / 2);
  const y = Math.round(T.ay + py * SQ - s.h + 1);
  b.blit(s, x, y);
}

interface Spot {
  px: number;
  py: number;
}

/** Scatter n points on the hex top (plan), kept off the centre for a site, sorted back to front. */
export function scatter(seed: number, n: number, site: boolean, rMin = 0, rMax = 0.8): Spot[] {
  const r = rng(seed);
  const out: Spot[] = [];
  const lo = site ? Math.max(rMin, 0.55) : rMin;
  for (let i = 0; i < n * 6 && out.length < n; i++) {
    const a = r() * Math.PI * 2;
    const d = (lo + (rMax - lo) * Math.sqrt(r())) * R_TOP;
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    if (edgeDist(px, py, R_TOP).d < 4) continue;
    // keep sprites apart
    if (out.some((o) => Math.abs(o.px - px) < 4 && Math.abs(o.py - py) < 4)) continue;
    // a site keeps its front rim low too, so the model reads
    if (site && py > R_TOP * 0.2 && Math.abs(px) < R_TOP * 0.6) continue;
    out.push({ px, py });
  }
  return out.sort((a, b) => a.py - b.py);
}

// --- peaks and mesas -----------------------------------------------------------------------------------------
/** A mountain peak: lit left face, shadowed right face, a jagged ridge and a snow cap, outlined. */
export function peak(h: number, hw: number, seed: number, snow = true): PixelBuffer {
  const w = hw * 2 + 3;
  const b = new PixelBuffer(w, h + 2);
  const ax = hw + 1;
  const r = rng(seed);
  const ridge: number[] = [];
  let rx = 0;
  for (let y = 0; y <= h; y++) {
    if (y > 1 && r() < 0.35) rx += r() < 0.5 ? -1 : 1;
    rx = Math.max(-1, Math.min(2, rx));
    ridge.push(rx);
  }
  const snowLine = Math.round(h * (0.28 + r() * 0.12));
  for (let y = 0; y <= h; y++) {
    const k = y / h;
    const half = hw * k + (y > 0 ? (hash(y, 1, seed) < 0.3 ? 1 : 0) : 0);
    const x0 = Math.round(ax - half);
    const x1 = Math.round(ax + half);
    const mid = ax + (ridge[y] as number);
    for (let x = x0; x <= x1; x++) {
      const lit = x < mid;
      let c = lit ? tn(ROCK, k < 0.5 ? 4 : 3) : tn(ROCK, k < 0.6 ? 2 : 1);
      if (x === x0 && lit) c = tn(ROCK, 4);
      // strata and scree
      if (!lit && hash(x, y, seed) < 0.12) c = tn(ROCK, 2);
      if (lit && hash(x, y, seed + 9) < 0.1) c = tn(ROCK, 3);
      const sl = snowLine + (hash(x, 3, seed) < 0.5 ? 1 : -1) + (lit ? 1 : 0);
      if (snow && y <= sl) c = lit ? tn(IVORY, y < sl - 1 ? 5 : 4) : tn(IVORY, 3);
      b.set(x, y + 1, c);
    }
  }
  outline(b, OUTLINE);
  return b;
}

/** A canyon mesa: a flat cap over stepped cliffs in banded rust and soil, outlined. */
export function mesa(w: number, h: number, seed: number): PixelBuffer {
  const capH = Math.max(3, Math.round(w * 0.3));
  const b = new PixelBuffer(w + 2, h + capH + 2);
  const r = rng(seed);
  const cx = (w + 2) / 2;
  // cliff: the lower rows widen a little
  for (let y = 0; y < h; y++) {
    const spread = Math.floor((y / h) * 2);
    const x0 = 1 - spread + 1;
    const x1 = w - 1 + spread - 1;
    for (let x = x0; x <= x1; x++) {
      const lit = x < cx - 1;
      const band = (y + (hash(x >> 2, 0, seed) < 0.5 ? 0 : 1)) % 4 === 0;
      let c = lit ? tn(SOIL, 3) : tn(RUST, 2);
      if (band) c = lit ? tn(RUST, 3) : tn(SOIL, 1);
      if (x === x0) c = tn(SOIL, 4);
      b.set(x, capH + y, c);
    }
  }
  // cap: a squashed ellipse
  for (let y = 0; y < capH + 1; y++)
    for (let x = 0; x < w + 2; x++) {
      const dx = (x + 0.5 - cx) / (w / 2);
      const dy = (y + 0.5 - (capH + 1) / 2) / ((capH + 1) / 2);
      if (dx * dx + dy * dy > 1) continue;
      let c = tn(SOIL, dy < -0.1 && dx < 0.2 ? 5 : 4);
      if (r() < 0.08) c = tn(SOIL, 3);
      b.set(x, y + 1, c);
    }
  outline(b, OUTLINE);
  return b;
}

// --- grounds ------------------------------------------------------------------------------------------------
const flatsGround =
  (s: number): Ground =>
  (x, y) => {
    const n = noise(x, y, 6, s);
    const d = noise(x + 40, y, 9, s + 3);
    if (d > 0.8) return tn(SOIL, n > 0.5 ? 4 : 3);
    let t = n < 0.4 ? 2 : n < 0.85 ? 3 : 4;
    if (hash(x, y, s) < 0.04) t = 4;
    // mown rows: faint furrows across the flats
    if ((y + Math.floor(x / 9)) % 5 === 0 && n > 0.45) t -= 1;
    return tn(GRASS, t);
  };

const forestGround =
  (s: number): Ground =>
  (x, y) => {
    const n = noise(x, y, 5, s);
    if (hash(x, y, s) < 0.05) return tn(SOIL, 1);
    return tn(GRASS, n < 0.45 ? 1 : 2);
  };

const canyonGround =
  (s: number): Ground =>
  (x, y, px, py) => {
    const n = noise(x, y, 7, s);
    // a dry wash crossing the hex
    const wash = Math.abs(py * 0.9 + px * 0.35 + (noise(x, 0, 6, s + 1) - 0.5) * 8);
    if (wash < 1.6) return tn(SOIL, 1);
    if (wash < 3) return tn(RUST, 2);
    let t = n < 0.3 ? 2 : n < 0.65 ? 3 : 4;
    if (hash(x, y, s) < 0.05) t = 5;
    return (x + y * 3) % 11 === 0 && n > 0.5 ? tn(RUST, 3) : tn(SOIL, t);
  };

const mountainGround =
  (s: number): Ground =>
  (x, y) => {
    const n = noise(x, y, 5, s);
    const g = noise(x, y, 8, s + 5);
    if (g > 0.68) return tn(GRASS, n > 0.5 ? 2 : 1);
    let t = n < 0.3 ? 2 : n < 0.7 ? 3 : 4;
    if (hash(x, y, s) < 0.05) t = 1;
    return tn(ROCK, t);
  };

const glassGround =
  (s: number): Ground =>
  (x, y) => {
    const n = noise(x, y, 8, s);
    // fused glass: long diagonal sheen streaks
    const streak = (((x - y * 2 + Math.floor(n * 12)) % 19) + 19) % 19;
    if (streak === 0 && n > 0.35) return tn(GLASS, 5);
    if (streak === 1 && n > 0.35) return tn(GLASS, 4);
    if (hash(x, y, s) < 0.004) return tn(PEARL, 4);
    return tn(GLASS, n < 0.3 ? 2 : n < 0.7 ? 3 : 4);
  };

/** Ash: cold grey plains combed by the wind into long low drifts, with cracks where the ground baked. */
const ashGround =
  (s: number): Ground =>
  (x, y, px, py) => {
    const n = noise(x, y, 7, s);
    // drift crests: broken lines leaning across the hex, lit on their upper side
    const w = py * 1.1 + px * 0.3 + (noise(x, y, 14, s + 2) - 0.5) * 16;
    const crest = ((Math.floor(w) % 9) + 9) % 9;
    const broken = noise(x, y, 5, s + 7) > 0.42;
    if (crest === 0 && broken) return tn(BONE, 3);
    if (crest === 1 && broken) return tn(ROCK, 1);
    if (hash(x, y, s) < 0.02) return tn(ROCK, 1);
    return n < 0.32 ? tn(ROCK, 2) : tn(BONE, 2);
  };

/** Coast: sand on one side, foam at the line, shallows and deep water on the other. */
function coastGround(s: number, variant: number): Ground {
  const a = [0.4, 2.2, 3.6, 5.1][variant % 4] as number;
  const nx = Math.cos(a);
  const ny = Math.sin(a);
  return (x, y, px, py) => {
    const w = noise(x, y, 7, s);
    const d = px * nx + py * ny + (w - 0.5) * 10;
    if (d < -6) return tn(SOIL, hash(x, y, s) < 0.08 ? 4 : 5);
    if (d < -3) return tn(SOIL, 3);
    if (d < -1.5) return tn(IVORY, 4);
    // ripples on the water
    const rip = (((Math.floor(d) + (x >> 3)) % 6) + 6) % 6 === 0 && hash(x >> 1, y, s) < 0.5;
    if (rip) return tn(WATER, d < 5 ? 4 : 3);
    return tn(WATER, d < 5 ? 3 : d < 12 ? 2 : 1);
  };
}

// --- relief ---------------------------------------------------------------------------------------------------
export const LEAF = { l: CANOPY, n: WOOD };
export const DARK_LEAF = { l: CANOPY_DARK, n: WOOD };
export const STONE = { z: ROCK };
export const DEAD = { u: BONE, '2': ROCK };
const SHARD = { p: SPIKE };

function flatsRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 11);
  for (const s of scatter(seed, site ? 5 : 7, site)) {
    const k = r();
    stand(b, sprite(k < 0.25 ? 'tree' : k < 0.75 ? 'bush' : 'tuft', LEAF), s.px, s.py);
  }
}

function forestRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 12);
  for (const s of scatter(seed, site ? 9 : 16, site, 0, 0.86)) {
    const k = r();
    const name = k < 0.4 ? 'pine' : k < 0.65 ? 'pineTall' : 'tree';
    stand(b, sprite(name, k < 0.5 ? DARK_LEAF : LEAF), s.px, s.py);
  }
}

function canyonRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 13);
  const spots = site
    ? [
        { px: -16, py: -10 },
        { px: 14, py: -12 },
      ]
    : [
        { px: -10 + r() * 6, py: -8 + r() * 4 },
        { px: 12 + r() * 4, py: 4 + r() * 4 },
      ];
  for (const [i, s] of spots.entries()) {
    const w = site ? 9 + Math.round(r() * 3) : 11 + Math.round(r() * 6);
    const m = mesa(w, site ? 5 : 7 + Math.round(r() * 5), seed + i * 7);
    stand(b, m, s.px, s.py);
  }
  for (const s of scatter(seed + 3, site ? 2 : 3, site))
    stand(b, sprite('rock', STONE), s.px, s.py);
}

function mountainRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 14);
  if (site) {
    stand(b, peak(12, 8, seed), -15, -12);
    stand(b, peak(9, 6, seed + 1, false), 15, -9);
    for (const s of scatter(seed + 2, 2, true)) stand(b, sprite('rock', STONE), s.px, s.py);
    return;
  }
  const n = 2 + Math.floor(r() * 2);
  const spots = [
    { px: -2 + r() * 4, py: -4, h: 26, hw: 15 },
    { px: -15 + r() * 3, py: 4, h: 17, hw: 10 },
    { px: 14 + r() * 3, py: 3, h: 19, hw: 11 },
  ]
    .slice(0, n + 1)
    .sort((a, b2) => a.py - b2.py);
  spots.forEach((s, i) => stand(b, peak(s.h, s.hw, seed + i * 5), s.px, s.py));
  for (const s of scatter(seed + 2, 2, false, 0.6)) stand(b, sprite('boulder', STONE), s.px, s.py);
}

function glassRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 15);
  for (const s of scatter(seed, site ? 4 : 7, site, 0.1)) {
    const sp = sprite(r() < 0.5 ? 'shard' : 'shardTall', SHARD);
    // a glint on the lit edge
    const gx = 0;
    sp.set(gx + 1, 1, tn(PEARL, 5));
    stand(b, sp, s.px, s.py);
  }
}

function ashRelief(b: PixelBuffer, seed: number, site: boolean): void {
  const r = rng(seed + 16);
  for (const s of scatter(seed, site ? 4 : 6, site)) {
    const k = r();
    stand(b, sprite(k < 0.45 ? 'stump' : k < 0.8 ? 'snag' : 'hulk', DEAD), s.px, s.py);
  }
}

function coastRelief(b: PixelBuffer, seed: number, site: boolean): void {
  // a few rocks in the surf and on the sand
  for (const s of scatter(seed, site ? 2 : 3, site, 0.2))
    stand(b, sprite('rock', STONE), s.px, s.py);
}

const LOOKS: Readonly<Record<Exclude<TerrainId, 'coast'>, Look>> = {
  flats: { ground: flatsGround, side: SOIL, relief: flatsRelief },
  forest: { ground: forestGround, side: SOIL, relief: forestRelief },
  canyon: { ground: canyonGround, side: RUST, relief: canyonRelief },
  mountains: { ground: mountainGround, side: ROCK, relief: mountainRelief },
  glass: { ground: glassGround, side: GLASS, relief: glassRelief },
  ash: { ground: ashGround, side: ROCK, relief: ashRelief },
};

// --- the plinth ----------------------------------------------------------------------------------------------
/** Paint a hex plinth: the top from `ground`, rim light on the back edges, the side, then the outline. */
export function plinth(ground: Ground, side: Ramp, frame = T): PixelBuffer {
  const b = new PixelBuffer(frame.w, frame.h);
  const cx = frame.ax;
  const cy = frame.ay;
  for (let y = 0; y < frame.h; y++)
    for (let x = 0; x < frame.w; x++) {
      const px = x + 0.5 - cx;
      const py = (y + 0.5 - cy) / SQ;
      if (inHex(x, y, cx, cy, R_TOP)) {
        let c = ground(x, y, px, py);
        const e = edgeDist(px, py, R_TOP);
        // light from the upper left: the back-left edges catch it, the front-right ones fall away
        if (e.d < 1.4) {
          if (e.dir === 2 || e.dir === 3 || e.dir === 1) c = lighten(c);
          else c = darken(c);
        }
        b.set(x, y, c);
        continue;
      }
      for (let k = 1; k <= SIDE; k++) {
        if (!inHex(x, y - k, cx, cy, R_TOP)) continue;
        const left = px < 0;
        const t = k === 1 ? (left ? 3 : 2) : left ? 2 : 1;
        b.set(x, y, tn(side, t));
        break;
      }
    }
  outline(b, OUTLINE);
  return b;
}

/** Every palette index's next tone up / down within its ramp (looked up from the ramps the table uses). */
const RAMPS: readonly Ramp[] = [GRASS, SOIL, RUST, ROCK, GLASS, BONE, IVORY, WATER, HULL, SPACE];
function shift(c: number, d: number): number {
  for (const r of RAMPS) {
    const i = r.indexOf(c);
    if (i >= 0) return tn(r, i + d);
  }
  return c;
}
const lighten = (c: number): number => shift(c, 1);
const darken = (c: number): number => shift(c, -1);

/** A terrain tile: variant 0..2, or `site` (centre cleared and low for a model). */
export function terrainTile(t: TerrainId, variant: number | 'site'): PixelBuffer {
  const v = variant === 'site' ? 3 : variant;
  const seed = TERRAIN_SEED[t] * 97 + v * 13;
  const site = variant === 'site';
  if (t === 'coast') {
    const b = plinth(coastGround(seed, v), SOIL);
    coastRelief(b, seed, site);
    return b;
  }
  const look = LOOKS[t];
  const b = plinth(look.ground(seed), look.side);
  look.relief(b, seed, site);
  return b;
}

/** An unrevealed hex: a dark plinth of crawling static with a faint holo rim (frame 0 or 1). */
export function fogTile(frame: number): PixelBuffer {
  const s = 900 + frame * 31;
  const ground: Ground = (x, y, px, py) => {
    const e = edgeDist(px, py, R_TOP);
    if (e.d < 1.2 && (e.dir === 1 || e.dir === 2 || e.dir === 3)) return tn(SCREEN, 0);
    const h = hash(x, y, s);
    if (h < 0.025) return tn(SCREEN, 1);
    if (y % 3 === frame) return tn(SPACE, 1);
    return h < 0.4 ? tn(SPACE, 2) : h < 0.8 ? tn(HULL, 1) : tn(HULL, 2);
  };
  return plinth(ground, HULL);
}
