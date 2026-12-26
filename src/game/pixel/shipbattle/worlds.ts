/**
 * K3: the two worlds of the opening, seen from low orbit. Steadfast under the slip: grey-brown country at dusk with its
 * towns lit, which go dark from the coasts inward (in bands, `steadfastGround`), and over it the ring of outer stations,
 * going missing one by one from the far end. Eden: all the colour of the game at once, with one grey scar down its side. Both are painted at
 * any size from the same recipe, so the backdrop and the story card are the same place. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  BONE,
  FABRIC,
  GRASS,
  GREEN,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  PLANET,
  ROCK,
  SCREEN,
  SOIL,
  SPACE,
  STAR,
  VISOR,
  WARM,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { tn, vnoise } from './sculpt';

/** The backdrop's size behind a battle or the slip (shown at 2x on a desktop); it may be drawn smaller. */
export const WORLD_SIZE = { w: 720, h: 405 } as const;
/** Steadfast's fall under the slip: 0 alive .. 4 every town dark. */
export const FALL_STAGES = 5;
/** The towns in bands from the coast inward (`inland` where each begins): one goes dark at each stage. */
const TOWN_BANDS = [0, 0.045, 0.09, 0.145] as const;
export const OUTER_STATIONS = 14;

const BAYER = [0, 0.5, 0.75, 0.25] as const;
const dither = (x: number, y: number): number =>
  (BAYER[(x & 1) + ((y & 1) << 1)] as number) - 0.375;
const fbm = (x: number, y: number, cell: number, s: number): number =>
  vnoise(x, y, cell, s) * 0.6 +
  vnoise(x, y, cell / 2.3, s + 1) * 0.28 +
  vnoise(x, y, cell / 5, s + 2) * 0.12;

function sky(b: PixelBuffer, seed: number, stars = 0.0045): void {
  const m = Math.min(1, b.w / 480);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const milk = vnoise(x + y * 0.6, y * 1.7, 90 * m, seed) + dither(x, y) * 0.3;
      b.set(x, y, milk > 0.88 ? tn(SPACE, 2) : tn(SPACE, 1));
      const s = hash(x, y, seed + 1);
      if (s < stars) b.set(x, y, tn(STAR, s < stars * 0.16 ? 2 : s < stars * 0.45 ? 1 : 0));
    }
}

export interface FallOpt {
  w?: number;
  h?: number;
  /** 0..4: how many bands of towns have gone dark. */
  stage?: number;
  /** How many of the outer stations still answer, 0..14 (the far end, on the right, goes first). */
  stations?: number;
  /** 0..1: how much of the sky is empty, from the right edge: the Pale are seen only by the stars they hide. */
  pale?: number;
}

interface Place {
  x: number;
  y: number;
  /** Height of the ground above the coast (under 0 the sea). */
  inland: number;
  gx: number;
  gy: number;
  nz: number;
}
/** Every pixel of Steadfast's disc in a picture `w` x `h`, a row at a time, and its horizon. */
function* country(
  w: number,
  h: number,
  put: (p: Place) => void,
  o: { r: number; top: number } = { r: 1150 * (w / 720), top: h * 0.6 },
): Generator<void, (x: number) => number> {
  const r = o.r;
  const cx = w * 0.42;
  const cy = o.top + r;
  for (let y = Math.floor(cy - r); y < h; y++, yield)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const gx = (dx * 1150) / (0.75 + nz * 0.5);
      const gy = nz * 900;
      put({ x, y, inland: fbm(gx + 900, gy + 200, 120, 730) - 0.46, gx, gy, nz });
    }
  return (x) => Math.floor(cy - Math.sqrt(Math.max(0, r * r - (x + 0.5 - cx) ** 2)));
}
/** A town's or a road's lamp at a place, or 0. */
function lampAt({ x, y, inland, gx, gy, nz }: Place, from: number, to: number): number {
  if (inland <= 0.004 || inland < from || inland >= to) return 0;
  // towns: tight knots of light, strung along the roads between them
  const town = fbm(gx * 1.4, gy * 1.4, 44, 750);
  const q = hash(x, y, 752);
  if (town > 0.64 && q < (town - 0.62) * 3.4 * (0.5 + 1.2 * nz))
    return q < 0.02 ? tn(ORANGE, 4) : q < 0.09 ? tn(LAMP, 3) : tn(LAMP, 2);
  if (Math.abs(vnoise(gx, gy, 52, 751) - 0.5) < 0.011 && q < 0.5) return tn(LAMP, q < 0.16 ? 2 : 1);
  return town > 0.635 && q > 0.55 ? tn(WARM, 3) : 0;
}
const finish = <T>(g: Generator<void, T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

/** The bare country at a place, by a low light from the left. */
function landAt({ x, y, inland, gx, gy, nz }: Place, w: number): number {
  const light =
    1.9 - (x / w) * 1.7 + nz * 0.9 + (fbm(gx, gy, 26, 740) - 0.5) * 1.6 + dither(x, y) * 0.5;
  const t = Math.max(0, Math.min(4, light));
  if (inland < 0) return tn(FABRIC, t * 0.45);
  if (inland < 0.012) return tn(WARM, t + 0.4);
  if (inland > 0.16) return tn(ROCK, t * 0.9);
  if (vnoise(gx, gy, 40, 742) > 0.6) return tn(ROCK, t * 0.7);
  return vnoise(gx, gy, 23, 743) > 0.62 ? tn(WARM, t * 0.6) : tn(SOIL, t * 0.85);
}
/** The air: a thin lit line and one step above it. */
function air(b: PixelBuffer, horizon: (x: number) => number): void {
  for (let x = 0; x < b.w; x++) {
    const y = horizon(x);
    b.set(x, y, tn(LAMP, 2));
    b.set(x, y - 1, tn(WARM, 4));
    if (x % 2) b.set(x, y - 2, tn(WARM, 3));
  }
}

/** Steadfast's curve in `steadfastGround`: how far under the picture's top the horizon is at `x`. */
export const GROUND_R = 1150;
export const groundDrop = (x: number, w: number): number =>
  4 + GROUND_R - Math.sqrt(GROUND_R ** 2 - (x - w * 0.42) ** 2);
/**
 * Steadfast from its horizon down, no sky: the country with every town dark, and each band of towns on its own, to be put
 * out one after another. A row between two `next()`s, for painting in slices.
 */
export function* steadfastGround(
  w: number,
  h: number,
): Generator<void, { land: PixelBuffer; towns: PixelBuffer[] }> {
  const land = new PixelBuffer(w, h);
  const towns = TOWN_BANDS.map(() => new PixelBuffer(w, h));
  const horizon = yield* country(
    w,
    h,
    (p) => {
      land.set(p.x, p.y, landAt(p, w));
      const c = lampAt(p, 0, 9);
      if (!c) return;
      let band = 0;
      while (p.inland >= (TOWN_BANDS[band + 1] ?? 9)) band++;
      (towns[band] as PixelBuffer).set(p.x, p.y, c);
    },
    { r: GROUND_R, top: 4 },
  );
  air(land, horizon);
  return { land, towns };
}

/** Steadfast under the slip. */
export function steadfastBelow(o: FallOpt = {}): PixelBuffer {
  const w = o.w ?? WORLD_SIZE.w;
  const h = o.h ?? WORLD_SIZE.h;
  const stage = o.stage ?? 0;
  const stations = o.stations ?? OUTER_STATIONS;
  const pale = o.pale ?? 0;
  const u = w / 720;
  const b = new PixelBuffer(w, h);
  sky(b, 700, pale > 0 ? 0.016 : 0.006);
  // no edge and nothing to see: only the stars missing, first a few, then all
  if (pale > 0)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const f =
          (x / w - (1 - pale)) * 3.4 +
          (vnoise(x, y, 60 * u, 720) - 0.5) * 0.9 +
          (vnoise(x, y, 17 * u, 721) - 0.5) * 0.24 -
          (y / h) * 0.2;
        if (f > 0) b.set(x, y, tn(SPACE, 0));
      }
  const lit = TOWN_BANDS[stage] ?? 9;
  air(b, finish(country(w, h, (p) => b.set(p.x, p.y, lampAt(p, lit, 9) || landAt(p, w)))));
  // the outer stations: a string of little works standing off the horizon, nearest on the left
  for (let i = 0; i < OUTER_STATIONS; i++) {
    const k = i / (OUTER_STATIONS - 1);
    const x = Math.round((0.05 + 0.9 * k) * w);
    const y = Math.round(h * (0.17 + 0.23 * k ** 1.5));
    const s = Math.max(1, Math.round((3.4 - 2.4 * k) * Math.max(0.6, u)));
    if (i >= stations) continue;
    // a spindle through a wheel seen nearly edge on, lamps round the rim
    const R = s * 5;
    const E = Math.max(1, Math.round(s * 1.4));
    for (let e = -R - 1; e <= R + 1; e++) {
      const v = Math.round(E * Math.sqrt(Math.max(0, 1 - (e / (R + 1)) ** 2)));
      b.rect(x + e, y - v, 1, 1, tn(ROCK, 2));
    }
    b.rect(x - s, y - s * 4, s * 2, s * 8, tn(ROCK, 2));
    b.rect(x - s, y - s * 4, s, s * 8, tn(ROCK, 4));
    b.rect(x - s * 2, y - s * 2, s * 4, s, tn(ROCK, 3));
    b.rect(x - 1, y - s * 4 - s, 1, s, tn(ORANGE, 4));
    for (let e = -R - 1; e <= R + 1; e++) {
      const v = Math.round(E * Math.sqrt(Math.max(0, 1 - (e / (R + 1)) ** 2)));
      b.rect(x + e, y + v, 1, s, tn(ROCK, e < 0 ? 5 : 3));
      if ((e + R) % (s + 2) === 1) b.set(x + e, y + v, tn(LAMP, 2));
    }
  }
  return b;
}

export const EDEN_STAGES = 3;
/** Five lights in one long canyon (parts of the picture's width and height), for the climb out. */
export const EDEN_LIGHTS = [
  [0.555, 0.62],
  [0.572, 0.675],
  [0.581, 0.735],
  [0.6, 0.79],
  [0.612, 0.855],
] as const;

export interface EdenOpt {
  w?: number;
  h?: number;
  /** 0 the dark with a line of light coming, 1 the day running over it, 2 all of it. */
  stage?: number;
  /** Which of the five canyon lights are on (bits). */
  lights?: number;
  /** The world and its air alone, on nothing: to lie behind something else. */
  bare?: boolean;
}
/** Where the top of the world is in a picture of Eden, in parts of its height. */
export const EDEN_TOP = 0.27;

/** How far (in parts of the width) a point is from the canyon's floor: a long crack through the five lights. */
function canyon(x: number, y: number): number {
  if (y < 0.56 || y > 0.93) return 1;
  const L = EDEN_LIGHTS;
  let i = 0;
  while (i < L.length - 2 && y > (L[i + 1] as readonly [number, number])[1]) i++;
  const [x0, y0] = L[i] as readonly [number, number];
  const [x1, y1] = L[i + 1] as readonly [number, number];
  const at = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0) + 0.0022 * Math.sin(y * 190);
  return Math.abs(x - at) + Math.max(0, 0.59 - y) * 0.12 + Math.max(0, y - 0.89) * 0.12;
}

/** Eden, enormous, with the scar. */
export function edenReveal(o: EdenOpt = {}): PixelBuffer {
  const w = o.w ?? WORLD_SIZE.w;
  const h = o.h ?? WORLD_SIZE.h;
  const stage = o.stage ?? 2;
  const u = w / 720;
  const b = new PixelBuffer(w, h);
  if (!o.bare) sky(b, 760);
  const r = 560 * u;
  const cx = w * 0.47;
  const cy = h * EDEN_TOP + r;
  const lx = -0.42;
  const ly = -0.6;
  const lz = 0.68;
  for (let y = Math.floor(cy - r) - 8; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        // three hard steps of air
        const out = (d - 1) * r;
        const lit = dx * lx + dy * ly + 0.35;
        if (stage === 0 && lit > 0.3 && out < 1.2) b.set(x, y, tn(VISOR, 4));
        if (stage > 0 && lit > 0) {
          if (out < 1.6) b.set(x, y, tn(VISOR, 4));
          else if (out < 4) b.set(x, y, tn(SCREEN, 3));
          else if (out < 7 && (x + y) % 2) b.set(x, y, tn(ACCENT, 3));
        }
        continue;
      }
      const nz = Math.sqrt(1 - d * d);
      const lam = dx * lx + dy * ly + nz * lz;
      const day =
        stage === 2
          ? 1
          : stage === 1
            ? dx * -0.6 + dy * -0.66 - nz * 0.45 + dither(x, y) * 0.05 > 0.22
              ? 1
              : 0
            : 0;
      const gx = (dx / (0.55 + nz * 0.6)) * 620;
      const gy = (dy / (0.55 + nz * 0.6)) * 620;
      // the country round the canyon is always land
      const can = canyon(x / w, y / h);
      const land =
        fbm(gx + 300, gy + 1200, 150, 761) +
        0.3 * Math.exp(-((x / w - 0.575) ** 2 * 150 + (y / h - 0.75) ** 2 * 26));
      const high = fbm(gx, gy + 700, 34, 764);
      let t = lam * 4.9 - 0.5 + dither(x, y) * 0.45;
      const cloudAt = (ax: number, ay: number): number => {
        const wx = ax + (vnoise(ax, ay, 90, 771) - 0.5) * 90;
        return fbm(wx * 0.62, ay * 1.7 + wx * 0.2, 84, 768) + (vnoise(ax, ay, 9, 772) - 0.5) * 0.07;
      };
      const cl = cloudAt(gx, gy);
      const shade = cloudAt(gx - 9, gy - 11) > 0.6;
      if (shade && cl < 0.6) t -= 1;
      let c: number;
      // the scar: one long grey wound from pole to pole down the right side, ragged, black at the lips
      const sx = 215 + 46 * Math.sin(gy / 130 + 1) + (vnoise(gx, gy, 24, 780) - 0.5) * 46;
      const wide = 38 + 26 * vnoise(1, gy + 900, 90, 781);
      const sc = Math.abs(gx - sx) / wide;
      if (land > 0.5) {
        c = high > 0.62 ? tn(ROCK, t + 0.6) : high < 0.4 ? tn(GRASS, t + 1.3) : tn(EDEN_LAND, t);
        if (land < 0.512) c = tn(WARM, t + 1.2);
      } else c = land > 0.47 ? tn(EDEN_SHOAL, t) : tn(ACCENT, t * 0.95);
      if (sc < 1) c = sc > 0.82 ? tn(ROCK, t * 0.4) : tn(BONE, t * 0.7 + (high > 0.55 ? 0.8 : 0));
      if (can < 0.0042) c = can < 0.0022 ? OUTLINE : tn(ROCK, 1);
      else if (can < 0.0075 && land > 0.5) c = tn(SOIL, t + 0.8);
      if (cl > 0.6 && can > 0.04 && (sc > 1.15 || cl > 0.72))
        c = tn(IVORY, Math.min(5, t + (cl > 0.66 ? 1.5 : 0.6)));
      if (!day) c = stage === 0 ? tn(SPACE, 0) : land > 0.5 ? tn(SPACE, 1) : tn(SPACE, 0);
      b.set(x, y, c);
    }
  EDEN_LIGHTS.forEach(([fx, fy], i) => {
    const x = Math.round(fx * w);
    const y = Math.round(fy * h);
    if (!((o.lights ?? 0) & (1 << i))) return;
    b.rect(x - 1, y - 1, 4, 4, OUTLINE);
    b.rect(x, y, 2, 2, tn(LAMP, 3));
    if (u > 0.9)
      for (const [ax, ay] of [
        [-2, 0],
        [3, 0],
        [0, -2],
        [0, 3],
      ] as const)
        b.rect(x + ax, y + ay, ax ? 1 : 2, ax ? 2 : 1, tn(ORANGE, 4));
  });
  return b;
}

/** Eden's own greens and shallows: brighter than anything on Steadfast (made of tones the palette has). */
const EDEN_LAND = [PLANET[0], PLANET[1], GREEN[2], PLANET[3], PLANET[4]] as unknown as Ramp;
const EDEN_SHOAL = [SCREEN[0], SCREEN[1], SCREEN[2], VISOR[2], VISOR[3]] as unknown as Ramp;
