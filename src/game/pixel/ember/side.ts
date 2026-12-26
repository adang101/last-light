/**
 * P7: the UTSC Ember in the Dark, side-on (bow to the right), as pixel art at any length (bible: "The Ember (redesign, M4j)";
 * the owner's choice of shape, C). The same ship as `cutaway.ts` builds round the colony's rooms, with her plating closed:
 * one long body of even depth in three armour belts with dark trenches between them, two engine blocks behind one cowl
 * hardly taller than it, a low citadel of three steps over her after half, eight Kindling doors in the middle belt, a
 * prow that comes down in steps to the Dawnbreaker's own housing, the cryo keel slung under her.
 *
 * Everything is said in shares: `f` along her (0 the stern face, 1 the muzzle's housing) and `v` down her side (0 her back, 1
 * the foot of the lowest belt), painted straight at the asked size with detail that steps down as she gets smaller:
 * the title (~120 to 300 px), the cards (~60 to 210) and a 24 px model all come from it. Gunmetal plate, oxide primer, hazard
 * orange on the doors, white stencils. Light from the upper left, a 1 px outline, no gradients. DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  EMBER,
  GREEN,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  STAR,
  TRANSPARENT,
  WARM,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { BELT, CITADEL, KEEL } from './cutawayShape';
import { undyingFlame, stencil, stencilWidth, tn } from './marks';

/** Gunmetal plate: the cool neutral grey ramp, darkest first. */
export const PLATE: Ramp = ROCK;

/** How many times her depth goes into her length. */
const LEAN = 5.2;
/** What is drawn round her, in shares: the plume and the bells aft, the masts over her, the keel under her. */
const F0 = -0.17;
const F1 = 1.02;
const V0 = -0.36;
const V1 = 1.24;

export interface EmberSideOpt {
  /** The Dawnbreaker's charge, 0 (dark) to 1 (glowing). Default 0.6. */
  charge?: number;
  /** Doors with a Kindling still behind them (seen tail-on), counted from the bow. Default 0 (the wing is gone). */
  docked?: number;
  /** The drive plume (default true). */
  plume?: boolean;
  /** Plume length factor (default 1). */
  burn?: number;
  /** A warm planet-lit rim along the undersides (the title's dusk). */
  underlight?: boolean;
}

export interface EmberSide {
  buf: PixelBuffer;
  /** The end of her prow, and the middle of her stern face. */
  bow: { x: number; y: number };
  stern: { x: number; y: number };
}

type Pt = readonly [number, number];

/** Zones of the painted ship, for the finishing passes. */
const Z_PLATE = 1;
const Z_RECESS = 2;
const Z_GLOW = 3;

/** The Ember side-on, `len` px from the stern face to the end of the prow (24 to ~480); the buffer has room for all of her. */
export function emberSide(len: number, o: EmberSideOpt = {}): EmberSide {
  const deep = len / LEAN;
  const PAD = 2;
  const W = Math.ceil((F1 - F0) * len) + PAD * 2;
  const H = Math.ceil((V1 - V0) * deep) + PAD * 2;
  const b = new PixelBuffer(W, H);
  const zone = new Uint8Array(W * H);
  const X = (f: number): number => Math.round((f - F0) * len) + PAD;
  const Y = (v: number): number => Math.round((v - V0) * deep) + PAD;
  const big = len >= 280;
  const mid = len >= 150;
  const small = len < 100;
  const tiny = len < 60;
  const G = (t: number): number => tn(PLATE, t);

  const put = (x: number, y: number, c: number, z = Z_PLATE): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    b.px[y * W + x] = c;
    zone[y * W + x] = z;
  };
  const rect = (x: number, y: number, w: number, h: number, c: number, z = Z_PLATE): void => {
    for (let j = y; j < y + Math.max(1, h); j++)
      for (let i = x; i < x + Math.max(1, w); i++) put(i, j, c, z);
  };
  /**
   * An armour plate: one tone, its upper edge in the light, its after edge a tone up, its lower edge and the line under
   * it dark.
   */
  const slab = (pts: readonly Pt[], t: number, drop = mid, ramp: Ramp = PLATE): void => {
    const q = pts.map(([f, v]) => [X(f), Y(v)] as Pt);
    const y0 = Math.min(...q.map((p) => p[1]));
    const y1 = Math.max(...q.map((p) => p[1]));
    const on = new Set<number>();
    for (let y = y0; y < Math.max(y1, y0 + 1); y++) {
      const yc = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < q.length; i++) {
        const [ax, ay] = q[i]!;
        const [bx, by] = q[(i + 1) % q.length]!;
        if (ay <= yc !== by <= yc) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (
          let x = Math.round(xs[k]!);
          x < Math.max(Math.round(xs[k + 1]!), Math.round(xs[k]!) + 1);
          x++
        )
          // prettier-ignore
          on.add(y * W + x);
    }
    const thick = big ? 2 : 1;
    for (const at of on) {
      const x = at % W;
      const y = (at / W) | 0;
      const over = !on.has(at - W) || (thick > 1 && !on.has(at - 2 * W));
      const under = !on.has(at + W);
      const tone = over ? t + 2 : under ? t - 1 : !on.has(at - 1) ? t + 1 : !on.has(at + 1) ? t - 1 : t; // prettier-ignore
      put(x, y, tn(ramp, Math.max(0, Math.min(5, tone))));
      if (drop && under && zone[at + W] === Z_PLATE) put(x, y + 1, G(1));
    }
  };
  const box = (
    f0: number,
    v0: number,
    f1: number,
    v1: number,
    t: number,
    ramp: Ramp = PLATE,
    cut = 0,
  ): void =>
    // prettier-ignore
    slab(
      cut
        ? [[f0, v0], [f1 - cut, v0], [f1, v0 + cut * LEAN], [f1, v1], [f0 + cut, v1], [f0, v1 - cut * LEAN]] // prettier-ignore
        : [[f0, v0], [f1, v0], [f1, v1], [f0, v1]], // prettier-ignore
      t,
      mid,
      ramp,
    );
  const onPlate = (x: number, y: number, c: number): void => {
    if (x >= 0 && y >= 0 && x < W && y < H && zone[y * W + x] === Z_PLATE) b.px[y * W + x] = c;
  };

  // --- aft and under: the bells, the cryo keel, the keel's armour --------------------------------------------------------
  const BELLS = [0.25, 0.75] as const;
  const mouth = 0.19;
  for (const v of BELLS)
    for (let x = X(-0.042); x <= X(0.01); x++) {
      const k = (x - X(-0.042)) / Math.max(1, X(0.01) - X(-0.042));
      const h = mouth * deep * (1 - 0.42 * k ** 0.8);
      const hoop = big && (x - X(-0.042)) % 6 === 0;
      for (let y = Math.round(Y(v) - h); y <= Math.round(Y(v) + h); y++) {
        const q = (y - Y(v) + h) / (2 * h || 1);
        put(x, y, G((q < 0.2 ? 4 : q < 0.5 ? 3 : q < 0.8 ? 2 : 1) + (hoop ? 1 : 0) - (k < 0.1 ? 1 : 0))); // prettier-ignore
      }
    }
  slab([[0.288, 1.04], [0.664, 1.04], [0.645, KEEL.foot], [0.3, KEEL.foot]], 2); // prettier-ignore
  if (mid) for (let i = 1; i < 8; i++) rect(X(0.288 + (0.376 * i) / 8), Y(KEEL.armour), 1, Y(KEEL.foot) - Y(KEEL.armour), G(1)); // prettier-ignore
  const lamps = Math.max(1, Math.floor((Y(KEEL.foot) - Y(KEEL.armour)) / (big ? 3 : 4)));
  if (len >= 40)
    for (let r = 0; r < lamps; r++)
      for (let x = X(0.31); x < X(0.64); x += big ? 3 : 2) {
        const h = hash(x, r, 17);
        if (h > 0.36) onPlate(x, Y(KEEL.armour) + 2 + r * 3, tn(AMBER, h > 0.9 ? 2 : 1));
      }
  slab([[0.175, 0.94], [0.76, 0.94], [0.735, KEEL.armour], [0.2, KEEL.armour]], 2); // prettier-ignore

  // --- the body: the dark first, then the belts ----------------------------------------------------------------------------
  rect(X(0.12), Y(0.1), X(0.82) - X(0.12), Y(0.98) - Y(0.1), tn(HULL, 0), Z_RECESS);
  for (const [v0, v1] of [
    [BELT.a1, BELT.b0],
    [BELT.b1, BELT.c0],
  ] as const) {
    const [y0, y1] = [Y(v0), Y(v1)];
    rect(X(0.13), y0, X(0.8) - X(0.13), y1 - y0, tn(HULL, 0), Z_RECESS);
    // the pipes in it, and what holds them
    if (small) continue;
    for (let y = y0 + 1, i = 0; y < y1; y += 2, i++)
      rect(X(0.13), y, X(0.8) - X(0.13), 1, i % 3 === 1 ? tn(RUST, 2) : tn(HULL, 3), Z_RECESS);
    for (let x = X(0.14), i = 0; x < X(0.8); i++) {
      rect(x, y0, mid ? 2 : 1, y1 - y0, tn(HULL, hash(i, 3, 5) < 0.3 ? 4 : 1), Z_RECESS);
      x += Math.round(len * (0.012 + 0.03 * hash(i, 7, 5)));
    }
  }
  slab([[0.13, BELT.c0], [0.9, BELT.c0], [0.93, 0.8], [0.93, 0.93], [0.9, 1], [0.16, 1], [0.13, 0.95]], 2); // prettier-ignore
  // the prow: the gun's housing, the cheek under it
  slab([[0.76, 0.33], [0.965, 0.33], [1, 0.41], [1, 0.72], [0.975, 0.79], [0.8, 0.79], [0.76, 0.72]], 3); // prettier-ignore
  slab(
    [
      [0.13, BELT.b0],
      [0.79, BELT.b0],
      [0.79, BELT.b1],
      [0.13, BELT.b1],
    ],
    2,
  );
  slab(
    [
      [0.7, 0.1],
      [0.87, 0.1],
      [0.905, 0.19],
      [0.905, 0.4],
      [0.72, 0.4],
    ],
    3,
  );
  slab(
    [
      [0.13, -0.02],
      [0.74, -0.02],
      [0.785, 0.08],
      [0.785, 0.34],
      [0.13, 0.34],
    ],
    3,
  );

  // --- the engines: one cowl, two blocks ---------------------------------------------------------------------------------------
  slab([[0, 0.06], [0.014, -0.05], [0.1, -0.05], [0.135, 0.02], [0.17, 0.05], [0.17, 0.95], [0.135, 0.98], [0.1, 1.05], [0.014, 1.05], [0, 0.94]], 3); // prettier-ignore
  if (!tiny)
    for (const [v0, v1, i] of [
      [0.02, 0.43, 0],
      [0.57, 0.98, 1],
    ] as const) {
      if (mid) box(0.02, v0, 0.107, v1, 3, PLATE, 0.006);
      const [x0, x1] = [X(0.032), X(0.094)];
      const [y0, y1] = [Y(v0 + 0.06), Y(v1 - 0.06)];
      rect(x0, y0, x1 - x0, y1 - y0, tn(HULL, 0), Z_RECESS);
      for (let x = x0 + 1; x < x1 - 1; x += big ? 3 : 2) rect(x, y0 + 1, 1, y1 - y0 - 2, G(x % 4 ? 3 : 4), Z_RECESS); // prettier-ignore
      if (mid) for (const q of [0.34, 0.68]) rect(x0, y0 + Math.round((y1 - y0) * q), x1 - x0, 1, G(4), Z_RECESS); // prettier-ignore
      box(0.114, i ? 0.65 : 0.12, 0.154, i ? 0.86 : 0.36, i ? 2 : 3, RUST, mid ? 0.006 : 0);
    }
  if (!small) box(0, 0.455, 0.17, 0.545, 3);

  // --- the citadel: three low steps and her masts ----------------------------------------------------------------------------
  const wide = CITADEL.x1 - CITADEL.x0;
  const high = 0.17;
  for (let i = 0; i < 3; i++) {
    const a = CITADEL.x0 + wide * 0.06 * i;
    const z = CITADEL.x1 - wide * 0.17 * i;
    const v = -0.02 - (high * i) / 3;
    slab([[a, v + 0.01], [a, v - high / 3], [z - 0.013, v - high / 3], [z, v + 0.01]], 3); // prettier-ignore
  }
  const roof = -0.02 - high;
  const m0 = CITADEL.x0 + wide * 0.12;
  if (len >= 40)
    for (const [k, h] of [
      [0.08, 0.1],
      [0.2, 0.06],
      [0.36, 0.08],
    ] as const)
      if (!small || k < 0.1) rect(X(m0 + wide * 0.54 * k), Y(roof - h), 1, Y(roof) - Y(roof - h), G(4)); // prettier-ignore
  // the bridge's band of windows, and her people's under it
  const wy = Y(roof) + (big ? 3 : 1);
  for (let x = X(m0) + 2; x < X(CITADEL.x1 - wide * 0.34) - (tiny ? 2 : 5); x++)
    if (!mid || (x - X(m0)) % (big ? 4 : 3)) rect(x, wy, 1, big ? 2 : 1, tn(LAMP, 2), Z_GLOW);
  const ports = (f0: number, f1: number, y: number, step: number, seed: number): void => {
    for (let x = X(f0); x < X(f1); x += step) {
      const h = hash(x, seed, 13);
      if (h > 0.4) onPlate(x, y, tn(LAMP, h > 0.88 ? 2 : 1));
    }
  };
  if (!small) {
    ports(CITADEL.x0 + 0.02, CITADEL.x1 - 0.045, Y(-0.02 - high / 3) - (mid ? 3 : 1), 3, 1);
    ports(CITADEL.x0 + 0.01, CITADEL.x1 - 0.025, Y(-0.02) - (mid ? 3 : 1), 3, 2);
  }

  // --- plates bolted on: what breaks the long belts ------------------------------------------------------------------------------
  if (mid) {
    for (const [f0, v0, f1, v1, t, seed] of [
      [0.17, -0.02, 0.74, 0.33, 3, 3],
      [0.17, BELT.b0, 0.54, BELT.b1, 2, 4],
      [0.2, BELT.c0, 0.88, 1, 2, 5],
      [0.21, 1, 0.7, KEEL.armour, 2, 6],
    ] as const)
      for (let x = X(f0), i = 0; x < X(f1); i++) {
        const w = Math.round(len * (0.018 + 0.05 * hash(i, seed, 41)));
        for (let y = Y(v0) + 2; y < Y(v1) - 1; y++) onPlate(x, y, G(t - 1));
        const h = hash(i, seed, 43);
        const [a, z] = [Y(v0 + (v1 - v0) * (h < 0.5 ? 0.18 : 0.55)), Y(v0 + (v1 - v0) * (h < 0.5 ? 0.45 : 0.85))]; // prettier-ignore
        const e = Math.min(x + w, X(f1)) - 1;
        if (h < 0.24)
          for (let y = a; y < z; y++) for (let q = x + 1; q < e; q++) onPlate(q, y, G(t - 1)); // prettier-ignore
        else if (h > 0.76) {
          // a small plate a step proud
          for (let y = a; y < z; y++) for (let q = x + 2; q < e - 1; q++) onPlate(q, y, G(y === a ? t + 1 : y === z - 1 ? t - 1 : t)); // prettier-ignore
        } else if (h > 0.62)
          for (let q = x + 2; q < e; q += 2) onPlate(q, a, G(1)); // a vent
        else if (h > 0.5 && e - x > 5) {
          // a cluster of boxes
          rect(x + 2, z - 3, Math.min(6, e - x - 3), 3, G(1), Z_RECESS);
          rect(x + 3, z - 2, 2, 1, G(5), Z_RECESS);
          if (h > 0.56) put(x + 6, z - 2, tn(AMBER, 2), Z_GLOW);
        }
        x += w;
      }
    box(0.19, 0.04, 0.34, 0.26, 3, PLATE, 0.012);
    box(0.24, 0.77, 0.4, 0.93, 3, PLATE, 0.012);
    box(0.565, 0.77, 0.7, 0.91, 3, PLATE, 0.012);
    box(0.36, 0.45, 0.5, 0.62, 3, PLATE, 0.01);
    box(0.785, 0.815, 0.895, 0.955, 3, PLATE, 0.01);
    box(0.45, 0.05, 0.482, 0.26, 3, RUST);
    box(0.46, 0.78, 0.49, 0.91, 2, RUST);
  }
  if (!tiny) box(0.725, 0.09, 0.756, 0.27, 3, RUST);
  if (!small) {
    box(0.715, 0.77, 0.745, 0.91, 2, RUST);
    box(0.918, 0.36, 0.955, 0.42, 3, RUST);
  }

  // --- the eight doors in the middle belt ------------------------------------------------------------------------------------------
  const docked = o.docked ?? 0;
  if (!tiny)
    for (let i = 0; i < 8; i++) {
      const f = 0.55 + (0.202 * i) / 8;
      const [x0, x1] = [X(f), X(f + (0.202 / 8) * 0.78)];
      const [y0, y1] = [Y(0.455), Y(0.63)];
      const w = Math.max(1, x1 - x0);
      rect(x0, y0, w, y1 - y0, tn(HULL, 0), Z_RECESS);
      const lintel = big ? 3 : mid ? 2 : 1;
      for (let y = y0; y < y0 + lintel; y++)
        for (let x = x0; x < x0 + w; x++)
          put(x, y, mid && ((x + y) >> 1) % 2 ? tn(HULL, 0) : tn(ORANGE, 3), Z_RECESS);
      if (mid) {
        rect(x0 - 1, y0, 1, y1 - y0, G(4));
        rect(x0, y1, w, 1, G(4));
        rect(x0 + 1, y1 - 2, w - 2, 1, tn(HULL, 3), Z_RECESS);
      }
      // a Kindling tail-on: a blunt grey wedge, twin engine glows
      if (docked > 7 - i) {
        rect(x0 + (mid ? 1 : 0), y0 + lintel + 1, w - (mid ? 2 : 0), y1 - y0 - lintel - 2, G(3), Z_RECESS); // prettier-ignore
        put(x0 + 1, y1 - 2, tn(ACCENT, 4), Z_GLOW);
        if (w > 3) put(x0 + w - 2, y1 - 2, tn(ACCENT, 4), Z_GLOW);
      }
    }
  if (mid) ports(0.545, 0.775, Y(0.425) + 1, 3, 7);

  // --- the Dawnbreaker in its housing ------------------------------------------------------------------------------------------
  const charge = Math.max(0, Math.min(1, o.charge ?? 0.6));
  const [sx, sy0, sy1] = [X(0.915), Y(0.47), Y(0.65)];
  rect(sx, sy0, X(1) - sx + 1, sy1 - sy0, tn(HULL, 0), Z_RECESS);
  const r = Math.max(tiny ? 0 : 1, Math.round(deep * 0.056));
  const cy = Y(0.56);
  const end = X(0.99);
  for (let x = sx - 1; x <= end; x++)
    for (let d = -r; d <= r; d++) {
      const hoop = mid && (end - x) % (big ? 6 : 4) === 0;
      put(x, cy + d, G((d < -r * 0.3 ? 4 : d <= r * 0.4 ? 3 : 2) + (hoop ? 1 : 0)), Z_RECESS);
    }
  if (mid) {
    slab([[0.865, 0.43], [0.905, 0.46], [0.925, 0.5], [0.925, 0.62], [0.905, 0.66], [0.865, 0.69]], 2); // prettier-ignore
    rect(X(0.97), Y(0.41), X(0.999) - X(0.97), Math.max(1, sy0 - Y(0.41)), G(4));
    rect(X(0.97), sy1, X(0.999) - X(0.97), Math.max(1, Y(0.71) - sy1), G(4));
    ports(0.81, 0.9, Y(0.36), 3, 8);
  }
  const glow = charge > 0.66 ? 4 : charge > 0.33 ? 3 : charge > 0 ? 2 : 0;
  if (glow) {
    rect(end - (mid ? 2 : 0), cy - r, mid ? 3 : 1, r * 2 + 1, tn(EMBER, glow), Z_GLOW);
    rect(end, cy - Math.max(0, r - 1), 1, Math.max(1, r * 2 - 1), tn(EMBER, Math.min(4, glow + 1)), Z_GLOW); // prettier-ignore
    // the coils light one after another toward the mouth
    if (mid)
      for (let i = 0; i < Math.round(charge * 4); i++)
        rect(end - (big ? 10 : 7) * (i + 1), cy, big ? 4 : 2, 1, tn(EMBER, 3), Z_GLOW);
  }

  // --- what stands on her -----------------------------------------------------------------------------------------------------------
  const gun = (f: number, v: number): void => {
    const [x, y] = [X(f), Y(v)];
    const h = Math.max(2, Math.round(deep * 0.07));
    const w = Math.max(3, Math.round(len * 0.022));
    const turn = Math.max(2, Math.round(w * 0.9));
    rect(x - w, y - 1, w + 1, 1, G(2));
    rect(x - w, y - h, turn, h - 1, G(3));
    rect(x - w, y - h, turn - 1, 1, G(5));
    rect(x - w + turn, y - h + 1, w, 1, G(4));
    if (big) rect(x - w + turn, y - h + 3, w, 1, G(4));
  };
  if (!tiny) {
    for (const f of mid ? [0.51, 0.605, 0.7] : [0.53, 0.66]) gun(f, -0.02);
    if (mid) gun(0.82, 0.1);
    if (big) {
      for (const f of [0.17, 0.205, 0.46, 0.56, 0.65]) {
        rect(X(f) - 2, Y(-0.02) - 2, 5, 2, G(3));
        rect(X(f) + 1, Y(-0.02) - 3, 4, 1, G(4));
      }
      for (const f of [0.24, 0.71]) rect(X(f) - 3, Y(KEEL.armour), 7, 2, G(2));
    }
  }
  if (big) {
    // the keel's bays
    for (let i = 0; i < 5; i++) {
      const x = X(0.5 + 0.0264 * i);
      rect(x, Y(1.01), Math.round(len * 0.02), Y(1.055) - Y(1.01) + 1, tn(HULL, 0), Z_RECESS);
      put(x + 1, Y(1.01), tn(LAMP, 1), Z_GLOW);
    }
  }

  // --- badge, name, number --------------------------------------------------------------------------------------------------------------
  if (mid) {
    const n = Math.max(1, Math.floor(((X(0.895) - X(0.79)) * 0.95) / stencilWidth('CV-77')));
    const w = stencilWidth('CV-77', n);
    stencil(b, 'CV-77', X(0.838) - (w >> 1), Y(0.225) - Math.floor(n * 2.5), tn(IVORY, 5), n);
    const fl = big ? 15 : 9;
    undyingFlame(b, X(0.527), Y(0.15) - (fl >> 1), fl, { backing: G(1) });
    const name = 'EMBER IN THE DARK';
    if (X(0.73) - X(0.527) - fl - 3 >= stencilWidth(name)) stencil(b, name, X(0.527) + fl + 3, Y(0.15) - 3, tn(IVORY, 4)); // prettier-ignore
  } else if (!small) undyingFlame(b, X(0.6), Y(0.02), 7);

  // navigation lights: green on the prow, red on the mast, amber at the stern
  put(X(0.96), Y(0.33), tn(GREEN, 4), Z_GLOW);
  if (!tiny) put(X(m0 + wide * 0.54 * 0.08), Y(roof - 0.1), tn(ALERT, 2), Z_GLOW);
  put(X(0.02), Y(-0.05), tn(AMBER, 2), Z_GLOW);

  // worn edges: chips in the lit rims
  if (big)
    for (let i = 0; i < b.px.length; i++)
      if (b.px[i] === G(5) && hash(i % W, (i / W) | 0, 77) < 0.14) b.px[i] = G(3);

  if (o.underlight) {
    // the dusk below catches the undersides: plate whose next pixel down is open sky turns warm
    const snap = b.px.slice();
    for (let i = 0; i < snap.length - W; i++)
      if (zone[i] === Z_PLATE && snap[i + W] === TRANSPARENT) b.px[i] = tn(WARM, 3);
  }

  outline(b, OUTLINE);

  // --- the drive plume: short and blue-white, drawn over the outline (it is light) -------------------------------
  if (o.plume ?? true) {
    const L = Math.max(2, 0.085 * len * (o.burn ?? 1));
    const x0 = X(-0.042) - 1;
    for (const v of BELLS) {
      for (let i = 0; i <= L; i++) {
        const k = i / L;
        const half = mouth * 0.86 * deep * (1 - k * 0.8);
        for (let y = Math.round(Y(v) - half); y <= Math.round(Y(v) + half); y++) {
          const d = Math.abs(y - Y(v)) / Math.max(0.5, half);
          const c =
            k < 0.35 && d < 0.45
              ? tn(IVORY, 5)
              : k < 0.6 && d < 0.75
                ? tn(STAR, 2)
                : d < 0.9 && k < 0.85
                  ? tn(STAR, 1)
                  : tn(ACCENT, 4);
          b.set(x0 - i, y, c);
        }
      }
    }
  }

  return {
    buf: b,
    bow: { x: X(1), y: Y(0.56) },
    stern: { x: X(0), y: Y(0.5) },
  };
}
