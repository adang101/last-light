/**
 * P7: the UTSC Ember in the Dark, side-on (bow to the right), as pixel art at any length (bible: "The Ember (redesign, M4j)";
 * the owner's choice of shape, C, round the great gun). The same ship as the colony's rooms and the battles show, by the same
 * plan (./shipPlan.ts), with her plating closed: two engine blocks behind one cowl, one long body in armour belts with
 * dark trenches between them, a low citadel of three steps, and the Dawnbreaker lying open in her from its breech amidships
 * to its muzzle far out between the two jaws of her prow, the wing's four hangars over and under it.
 *
 * Every place is in the plan's own art px and brought to the asked size, with detail that steps down as she gets smaller:
 * the title (~120 to 300 px), the cards (~60 to 210) and a 24 px model all come from it. Gunmetal plate, oxide primer,
 * hazard orange on the hangars, white stencils. Light from the upper left, a 1 px outline, no gradients. DOM-free and deterministic.
 */
import { HANGAR_COLUMNS, HANGAR_DECKS } from '../../../data/colony/shipGrid';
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
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import { undyingFlame, stencil, stencilWidth, tn } from './marks';
import {
  BACK,
  BELLS,
  BELLY,
  CITADEL,
  FOOT,
  GUN,
  JAWS,
  KEEL,
  MASTS,
  MOUNTS,
  MUZZLE,
  PROW,
  STERN,
  TOP,
  TURRET,
  TURRETS,
  WING_HANGARS,
  blockRect,
} from './shipPlan';

/** Gunmetal plate: the cool neutral grey ramp, darkest first. */
export const PLATE: Ramp = ROCK;

/** Her length, stern face to muzzle, in the plan's px. */
const LONG = MUZZLE - STERN;
/** How far the plume reaches behind her stern face, a share of her length. */
const PLUME = 0.155;

export interface EmberSideOpt {
  /** The Dawnbreaker's charge, 0 (dark) to 1 (glowing). Default 0.6. */
  charge?: number;
  /** How many of the sixteen Kindlings stand in the hangars, seen from behind. Default 0 (the wing is gone). */
  docked?: number;
  /** The drive plume (default true). */
  plume?: boolean;
  /** Plume length factor (default 1). */
  burn?: number;
  /** As she lay in the slip: plate still to come, her frames open. */
  half?: boolean;
  /** A warm planet-lit rim along the undersides (the title's dusk). */
  underlight?: boolean;
}

export interface EmberSide {
  buf: PixelBuffer;
  /** The Dawnbreaker's muzzle, and the middle of her stern face. */
  bow: { x: number; y: number };
  stern: { x: number; y: number };
}

/** Zones of the painted ship, for the finishing passes. */
const Z_PLATE = 1;
const Z_RECESS = 2;
const Z_GLOW = 3;

/** Her flank's three belts, and the trenches of pipework between them. */
const BELTS = { a1: 262, b0: 330, b1: 886, c0: 954 } as const;
/** Where she has no plate yet in the slip: x and y from, to. */
const UNPLATED = [
  [3480, -150, 3960, 240],
  [4600, 90, 5060, 400],
  [3300, 980, 3860, 1290],
  [4330, 800, 4700, 1060],
  [620, -150, 1080, 240],
] as const;
/** Where the engines' cowls end and the belts begin. */
const AFT = STERN + 392;
const { breech: BREECH, barrel: BARREL, bay: BAY, breechBay: ROUND } = GUN;

/** The Ember side-on, `len` px from the stern face to the muzzle (24 to ~480); the buffer has room for all of her. */
export function emberSide(len: number, o: EmberSideOpt = {}): EmberSide {
  const s = len / LONG;
  const PAD = 2;
  const aft = Math.ceil(PLUME * len);
  const X = (x: number): number => Math.round((x - STERN) * s) + aft + PAD;
  const Y = (y: number): number => Math.round((y - TOP) * s) + PAD;
  const W = X(MUZZLE) + PAD + 2;
  const H = Y(FOOT) + PAD + 2;
  const b = new PixelBuffer(W, H);
  const zone = new Uint8Array(W * H);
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
  /** A rectangle of the plan. */
  const span = (x0: number, y0: number, x1: number, y1: number, c: number, z = Z_RECESS): void =>
    rect(X(x0), Y(y0), X(x1) - X(x0), Y(y1) - Y(y0), c, z);
  /** An armour plate: one tone, its upper edge in the light, its after edge a tone up, its lower edge and what is under it dark. */
  const slab = (pts: readonly Pt[], t: number, ramp: Ramp = PLATE): void => {
    const q = pts.map(([x, y]) => [X(x), Y(y)] as const);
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
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const [x0, x1] = [Math.round(xs[k]!), Math.round(xs[k + 1]!)];
        for (let x = x0; x < Math.max(x1, x0 + 1); x++) on.add(y * W + x);
      }
    }
    for (const at of on) {
      const over = !on.has(at - W) || (big && !on.has(at - 2 * W));
      const under = !on.has(at + W);
      const tone = over ? t + 2 : under ? t - 1 : !on.has(at - 1) ? t + 1 : !on.has(at + 1) ? t - 1 : t; // prettier-ignore
      put(at % W, (at / W) | 0, tn(ramp, Math.max(0, Math.min(5, tone))));
      if (mid && under && zone[at + W] === Z_PLATE) put(at % W, ((at / W) | 0) + 1, G(1));
    }
  };
  const box = (x0: number, y0: number, x1: number, y1: number, t: number, ramp: Ramp = PLATE, cut = 0): void => // prettier-ignore
    slab([[x0, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1], [x0 + cut, y1], [x0, y1 - cut]], t, ramp); // prettier-ignore
  const onPlate = (x: number, y: number, c: number): void => {
    if (x >= 0 && y >= 0 && x < W && y < H && zone[y * W + x] === Z_PLATE) b.px[y * W + x] = c;
  };
  /** A row of lit ports, `step` px apart. */
  const ports = (x0: number, x1: number, y: number, step: number, seed: number): void => {
    for (let x = X(x0); x < X(x1); x += step) {
      const h = hash(x, seed, 13);
      if (h > 0.4) onPlate(x, y, tn(LAMP, h > 0.88 ? 2 : 1));
    }
  };

  // --- aft and under: the bells, the cryo keel, the keel's armour --------------------------------------------------------
  for (const q of BELLS) {
    const [x0, x1] = [X(q.x), X(STERN + 60)];
    for (let x = x0; x <= x1; x++) {
      const k = (x - x0) / Math.max(1, x1 - x0);
      const h = q.r * s * (1 - 0.42 * k ** 0.8);
      const hoop = big && (x - x0) % 5 === 2;
      for (let y = Math.round(Y(q.y) - h); y <= Math.round(Y(q.y) + h); y++) {
        const v = (y - Y(q.y) + h) / (2 * h || 1);
        put(x, y, G((v < 0.2 ? 4 : v < 0.5 ? 3 : v < 0.8 ? 2 : 1) + (hoop ? 1 : 0) - (k < 0.1 ? 1 : 0))); // prettier-ignore
      }
    }
  }
  slab([[420, KEEL - 60], [2380, KEEL - 60], [2290, FOOT], [480, FOOT]], 2); // prettier-ignore
  if (len >= 40)
    for (let x = X(520); x < X(2260); x += big ? 3 : 2) {
      const h = hash(x, 0, 17);
      if (h > 0.36) onPlate(x, Y((KEEL + FOOT) / 2), tn(AMBER, h > 0.9 ? 2 : 1));
    }
  slab([[-60, BELLY - 60], [3600, BELLY - 60], [3440, KEEL], [220, KEEL]], 2); // prettier-ignore

  // --- the body: the dark of the trenches, then the belts ---------------------------------------------------------------------
  span(AFT, BACK + 40, 4160, BELLY - 40, tn(HULL, 0));
  if (!small)
    for (const [t0, t1] of [
      [BELTS.a1, BELTS.b0],
      [BELTS.b1, BELTS.c0],
    ] as const) {
      const [y0, y1] = [Y(t0), Y(t1)];
      for (let y = y0 + 1, i = 0; y < y1; y += 2, i++)
        rect(X(AFT), y, X(4120) - X(AFT), 1, i % 3 === 1 ? tn(RUST, 2) : tn(HULL, 3), Z_RECESS);
      for (let x = X(AFT), i = 0; x < X(4120); i++) {
        rect(x, y0, mid ? 2 : 1, y1 - y0, tn(HULL, hash(i, 3, 5) < 0.3 ? 4 : 1), Z_RECESS);
        x += Math.round(len * (0.012 + 0.03 * hash(i, 7, 5)));
      }
    }
  slab([[AFT, BELTS.c0], [4196, BELTS.c0], [4196, 1214], [4060, BELLY], [AFT, BELLY]], 2); // prettier-ignore
  slab([[AFT, BELTS.b0], [BREECH.x - 40, BELTS.b0], [BREECH.x - 40, BELTS.b1], [AFT, BELTS.b1]], 2); // prettier-ignore
  slab([[AFT, BACK], [4060, BACK], [4196, -34], [4196, BELTS.a1], [AFT, BELTS.a1]], 3); // prettier-ignore
  // what lies between the belts and the gun forward of the breech
  slab(
    [
      [BARREL.x, BELTS.b0],
      [4196, BELTS.b0],
      [4196, BAY.y0],
      [BARREL.x, BAY.y0],
    ],
    3,
  );
  slab(
    [
      [BARREL.x, BAY.y1],
      [4196, BAY.y1],
      [4196, BELTS.b1],
      [BARREL.x, BELTS.b1],
    ],
    2,
  );
  // the prow: two jaws, the upper longer
  slab(JAWS.lower, 2);
  slab(JAWS.upper, 3);
  if (!small) {
    box(4240, 790, 4960, 960, 2, PLATE, 30);
    box(4300, 20, 4560, 130, 3, PLATE, 24);
  }

  // --- the engines: one cowl, two blocks ---------------------------------------------------------------------------------------
  slab([[STERN, -90], [STERN + 40, -232], [STERN + 300, -232], [AFT, BACK - 8], [AFT, BELLY + 8], [STERN + 300, BELLY + 56], [STERN + 40, BELLY + 56], [STERN, 1246]], 3); // prettier-ignore
  if (!tiny)
    for (const [y0, y1, i] of [
      [-120, 500, 0],
      [656, 1276, 1],
    ] as const) {
      if (mid) box(STERN + 56, y0, STERN + 288, y1, 3, PLATE, 24);
      const [x0, x1] = [X(STERN + 92), X(STERN + 252)];
      const [a, z] = [Y(y0 + 90), Y(y1 - 90)];
      rect(x0, a, x1 - x0, z - a, tn(HULL, 0), Z_RECESS);
      for (let x = x0 + 1; x < x1 - 1; x += big ? 3 : 2) rect(x, a + 1, 1, z - a - 2, G(x % 4 ? 3 : 4), Z_RECESS); // prettier-ignore
      if (mid) for (const q of [0.34, 0.68]) rect(x0, a + Math.round((z - a) * q), x1 - x0, 1, G(4), Z_RECESS); // prettier-ignore
      box(STERN + 306, i ? 850 : 10, STERN + 380, i ? 1190 : 350, i ? 2 : 3, RUST, mid ? 20 : 0);
    }
  if (!small) box(STERN, 520, AFT + 40, 636, 3);

  // --- the citadel: three low steps and her masts ----------------------------------------------------------------------------
  for (const q of CITADEL)
    slab([[q.a, q.y0 + 12], [q.a, q.y1], [q.b - 43, q.y1], [q.b, q.y0 + 12]], 3); // prettier-ignore
  const [, , roof] = CITADEL as readonly [unknown, unknown, (typeof CITADEL)[number]];
  if (len >= 40)
    for (const m of small ? MASTS.slice(0, 1) : MASTS)
      rect(X(m.x), Y(roof.y1 - m.h), 1, Y(roof.y1) - Y(roof.y1 - m.h), G(4));
  // the bridge's band of windows, and her people's under it
  const wy = Y(roof.y1) + (big ? 2 : 1);
  for (let x = X(roof.a) + 2; x < X(roof.b) - (tiny ? 1 : 4); x++)
    if (!mid || (x - X(roof.a)) % (big ? 4 : 3)) rect(x, wy, 1, 1, tn(LAMP, 2), Z_GLOW);
  if (mid)
    for (const [i, q] of CITADEL.slice(0, 2).entries()) ports(q.a + 60, q.b - 80, Y(q.y0) - 1, 3, i + 1); // prettier-ignore

  // --- plates bolted on: what breaks the long belts ------------------------------------------------------------------------------
  if (mid) {
    for (const [x0, y0, x1, y1, t, seed] of [
      [AFT + 60, BACK, 4060, BELTS.a1, 3, 3],
      [AFT + 60, BELTS.b0, BREECH.x - 60, BELTS.b1, 2, 4],
      [AFT + 60, BELTS.c0, 4000, BELLY, 2, 5],
      [300, BELLY, 3400, KEEL, 2, 6],
      [BARREL.x + 720, BELTS.b0, 4160, BAY.y0, 3, 8],
      [BARREL.x + 720, BAY.y1, 4160, BELTS.b1, 2, 9],
    ] as const)
      for (let x = X(x0), i = 0; x < X(x1); i++) {
        const w = Math.round(len * (0.018 + 0.05 * hash(i, seed, 41)));
        const [top, foot] = [Y(y0), Y(y1)];
        for (let y = top + 2; y < foot - 1; y++) onPlate(x, y, G(t - 1));
        const h = hash(i, seed, 43);
        const a = top + Math.round((foot - top) * (h < 0.5 ? 0.2 : 0.55));
        const z = top + Math.round((foot - top) * (h < 0.5 ? 0.45 : 0.85));
        const e = Math.min(x + w, X(x1)) - 1;
        if (h < 0.24)
          for (let y = a; y < z; y++) for (let q = x + 1; q < e; q++) onPlate(q, y, G(t - 1)); // prettier-ignore
        else if (h > 0.76) {
          // a small plate a step proud
          for (let y = a; y < z; y++) for (let q = x + 2; q < e - 1; q++) onPlate(q, y, G(y === a ? t + 1 : y === z - 1 ? t - 1 : t)); // prettier-ignore
        } else if (h > 0.62)
          for (let q = x + 2; q < e; q += 2) onPlate(q, a, G(1)); // a vent
        else if (h > 0.5 && e - x > 5 && foot - top > 6) {
          // a cluster of boxes
          rect(x + 2, z - 3, Math.min(6, e - x - 3), 3, G(1), Z_RECESS);
          rect(x + 3, z - 2, 2, 1, G(5), Z_RECESS);
          if (h > 0.56) put(x + 6, z - 2, tn(AMBER, 2), Z_GLOW);
        }
        x += w;
      }
    // the rooms behind her plate, deck by deck: seven rows of lit ports
    for (let d = 0; d < 7; d++) ports(40, BREECH.x - 80, Y(d * 180 + 70), 3, 20 + d);
    box(120, 380, 760, 560, 3, PLATE, 40);
    box(980, 640, 1640, 850, 3, PLATE, 40);
    box(60, 1010, 900, 1250, 3, PLATE, 40);
    box(3330, 1010, 3980, 1200, 3, PLATE, 40);
    box(200, -140, 560, 200, 3, PLATE, 40);
  }
  if (!tiny) {
    box(1180, -120, 1560, 60, 3, RUST, 20);
    box(3400, 1000, 3660, 1160, 2, RUST, 20);
  }
  if (!small) box(1140, 1020, 1330, 1250, 2, RUST);

  // plate still to come: the dark in her, her frames and a deck across it
  if (o.half)
    for (const [x0, y0, x1, y1] of UNPLATED) {
      span(x0, y0, x1, y1, tn(HULL, 0));
      const step = Math.max(3, Math.round(64 * s));
      for (let y = Y(y0 + 90); y < Y(y1) - 1; y += Math.max(3, Math.round(120 * s)))
        rect(X(x0), y, X(x1) - X(x0), 1, tn(HULL, 3), Z_RECESS);
      for (let x = X(x0) + 1; x < X(x1); x += step) {
        rect(x, Y(y0), big ? 2 : 1, Y(y1) - Y(y0), G(2), Z_RECESS);
        rect(x, Y(y0), 1, Y(y1) - Y(y0), G(4), Z_RECESS);
      }
    }

  // --- the wing's four hangars, open -----------------------------------------------------------------------------------------------
  const docked = o.docked ?? 0;
  for (const q of WING_HANGARS) {
    const r = blockRect({ x: 0, deck: 0, cols: HANGAR_COLUMNS, decks: HANGAR_DECKS });
    const [x0, x1] = [X(q.x + 14), X(q.x + r.w - 14)];
    const [y0, y1] = [Y(q.y + 6), Y(q.y + r.h - 6)];
    const [w, h] = [Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
    if (mid) rect(x0 - 1, y0 - 1, w + 2, h + 2, G(4));
    rect(x0, y0, w, h, tn(HULL, 0), Z_RECESS);
    if (tiny) continue;
    for (let x = x0; x < x0 + w; x++) put(x, y0, mid && ((x + y0) >> 1) % 2 ? tn(HULL, 0) : tn(ORANGE, 3), Z_RECESS); // prettier-ignore
    if (small) continue;
    if (mid) rect(x0, y0 + 1, w, 1, tn(HULL, 3), Z_RECESS);
    rect(x0, y1 - 1, w, 1, tn(HULL, 4), Z_RECESS);
    // the wing's frigates, two levels by two deep: a deep stern under its bridge, a long low bow, one orange band
    rect(x0, y0 + Math.round(h * 0.54), w, 1, tn(HULL, 3), Z_RECESS);
    const long = Math.round(w * 0.86);
    const high = Math.max(2, Math.round(h * 0.3));
    for (const i of [1, 0, 3, 2]) {
      if ((q.no - 1) * 4 + i >= docked) continue;
      const far = i % 2;
      if (far && high < 4) continue;
      const bx = x0 + 1 + (far ? Math.round(w * 0.05) : 0);
      const by = y0 + Math.round(h * (i < 2 ? 0.54 : 1)) - high - (i < 2 ? 0 : 1) - (far ? Math.round(h * 0.07) : 0); // prettier-ignore
      const stern = Math.round(long * 0.26);
      const step = high > 2 ? Math.round(high * 0.34) : 0;
      rect(bx, by + step, stern, high - step, G(far ? 2 : 3), Z_RECESS);
      if (step) rect(bx + (stern >> 2), by, stern >> 1, step, G(far ? 2 : 4), Z_RECESS);
      rect(bx + stern, by + step + (high > 4 ? 1 : 0), long - stern, Math.max(1, high - step - (high > 4 ? 2 : 1)), G(far ? 2 : 3), Z_RECESS); // prettier-ignore
      rect(bx, by + step, long - (high > 4 ? 1 : 0), 1, G(far ? 3 : 4), Z_RECESS);
      rect(bx + Math.round(long * 0.84), by + step, Math.max(1, Math.round(long * 0.04)), high - step - (high > 4 ? 1 : 0), tn(ORANGE, far ? 2 : 3), Z_RECESS); // prettier-ignore
      if (!far) put(bx, by + high - 2, tn(ACCENT, 4), Z_GLOW);
    }
  }

  // --- the Dawnbreaker: its bay, its breech, its coils, and out between the jaws -------------------------------------------
  const charge = Math.max(0, Math.min(1, o.charge ?? 0.6));
  const glow = charge > 0.66 ? 4 : charge > 0.33 ? 3 : charge > 0 ? 2 : 0;
  const cy = Y(GUN.y);
  span(BREECH.x - 20, ROUND.y0, BARREL.x, ROUND.y1, tn(HULL, 0));
  span(BARREL.x, BAY.y0, 4196, BAY.y1, tn(HULL, 0));
  /** Round steel from x to x, `r` of the plan's px thick each way, its light on top. */
  const steel = (x0: number, x1: number, r: number, ramp: Ramp = PLATE, lift = 0): void => {
    const n = Math.max(tiny ? 0 : 1, Math.round(r * s));
    for (let x = X(x0); x < Math.max(X(x1), X(x0) + 1); x++)
      for (let d = -n; d <= n; d++) {
        const v = (d + n) / (2 * n || 1);
        const t = n === 0 ? 4 : v < 0.12 ? 3 : v < 0.36 ? 5 : v < 0.6 ? 4 : v < 0.85 ? 3 : 2;
        put(x, cy + d, tn(ramp, Math.max(0, Math.min(5, t + lift - (ramp === PLATE ? 0 : 1)))), Z_RECESS); // prettier-ignore
      }
  };
  steel(BARREL.x - 60, MUZZLE - 60, 62, PLATE, -1);
  // the breech, in a collar at either end
  steel(BREECH.x + 40, BARREL.x - 90, 205);
  if (!small) {
    steel(BREECH.x + 40, BREECH.x + 110, 236);
    steel(BARREL.x - 170, BARREL.x - 90, 236);
    if (!glow) span(BREECH.x + 190, GUN.y - 70, BREECH.x + 350, GUN.y + 70, tn(HULL, 1));
    else for (const q of [0, 1, 2]) span(BREECH.x + 190, GUN.y - 70 + q * 52, BREECH.x + 350, GUN.y - 40 + q * 52, tn(EMBER, glow), Z_GLOW); // prettier-ignore
  }
  // the coils, copper between steel
  const step = mid ? Math.max(4, Math.round(118 * s)) : 3;
  for (let x = X(BARREL.x), i = 0; x < X(4180); x += step, i++) {
    const lit = glow > 0 && x < X(BARREL.x) + (X(4180) - X(BARREL.x)) * charge;
    const n = Math.max(1, Math.round(98 * s));
    const w = mid ? step >> 1 : 1;
    for (let d = -n; d <= n; d++) {
      const v = (d + n) / (2 * n);
      for (let k = 0; k < w; k++) put(x + k, cy + d, tn(RUST, v < 0.15 ? 2 : v < 0.45 ? 4 : v < 0.75 ? 3 : 2), Z_RECESS); // prettier-ignore
    }
    if (lit && mid) rect(x + w, cy - 1, 1, 3, tn(EMBER, glow), Z_GLOW);
  }
  // steel again where it goes through the prow, a step thinner in front of it, and the brake round its mouth
  steel(4170, PROW - 20, 88);
  if (!small) {
    steel(4170, 4230, 108);
    steel(PROW - 90, PROW - 20, 108);
    if (mid) for (let x = 4290; x < PROW - 130; x += 130) span(x, GUN.y - 34, x + 80, GUN.y - 14, tn(HULL, 0)); // prettier-ignore
  }
  const brake = MUZZLE - 290;
  steel(brake, MUZZLE, tiny ? 60 : 128);
  if (!small) {
    steel(brake - 60, brake, 96);
    for (const x of [brake + 60, brake + 140]) for (const d of [-1, 1]) span(x, GUN.y + (d < 0 ? -96 : 34), x + 44, GUN.y + (d < 0 ? -34 : 96), tn(HULL, 0)); // prettier-ignore
  }
  if (!tiny) steel(MUZZLE - 70, MUZZLE - 24, 128, ORANGE);
  if (glow) {
    const n = Math.max(0, Math.round(100 * s) - 1);
    rect(X(MUZZLE) - 1, cy - n, 1, n * 2 + 1, tn(EMBER, glow), Z_GLOW);
    rect(X(MUZZLE), cy - Math.max(0, n - 1), 1, Math.max(1, n * 2 - 1), tn(EMBER, Math.min(4, glow + 1)), Z_GLOW); // prettier-ignore
  }

  // --- what stands on her -----------------------------------------------------------------------------------------------------------
  if (!tiny)
    for (const q of mid ? TURRETS.filter((t) => !t.down) : TURRETS.slice(0, 3)) {
      const [x, y] = [X(q.x), Y(q.y)];
      const h = Math.max(2, Math.round(TURRET.h * q.k * s * 1.5));
      const w = Math.max(4, Math.round(TURRET.len * q.k * s * 1.2));
      const turn = Math.max(2, w >> 1);
      rect(x - w, y - h, turn, h, G(3));
      rect(x - w, y - h, turn - 1, 1, G(5));
      rect(x - w + turn, y - h + (h > 2 ? 1 : 0), w - turn, 1, G(4));
    }
  if (big)
    for (const [x, y] of MOUNTS) {
      rect(X(x) - 1, Y(y) - 1, 3, 1, G(3));
      rect(X(x) + 1, Y(y) - 2, 3, 1, G(4));
    }
  if (big)
    // the keel's bays
    for (let i = 0; i < 5; i++) {
      const x = X(2560 + 150 * i);
      rect(x, Y(BELLY + 26), Math.round(len * 0.016), Math.max(2, Y(KEEL - 24) - Y(BELLY + 26)), tn(HULL, 0), Z_RECESS); // prettier-ignore
      put(x + 1, Y(BELLY + 26), tn(LAMP, 1), Z_GLOW);
    }

  // --- badge, name, number --------------------------------------------------------------------------------------------------------------
  if (mid) {
    const n = Math.max(1, Math.floor(((X(5200) - X(4240)) * 0.95) / stencilWidth('CV-77')));
    stencil(b, 'CV-77', X(4715) - (stencilWidth('CV-77', n) >> 1), Y(258) - Math.floor(n * 2.5), tn(IVORY, 5), n); // prettier-ignore
    const fl = big ? 11 : 7;
    const [fx, fy] = [X(2250), Y((BACK - 20) / 2)];
    const name = 'EMBER IN THE DARK';
    if (X(4060) - fx - fl - 3 >= stencilWidth(name)) {
      undyingFlame(b, fx, fy - (fl >> 1), fl, { backing: G(1) });
      stencil(b, name, fx + fl + 3, fy - 2, tn(IVORY, 4));
    } else undyingFlame(b, X(2060), Y(120) - (fl >> 1), fl);
  }

  // navigation lights: green on the prow, red on the mast, amber at the stern
  put(X(PROW - 30), Y(250), tn(GREEN, 4), Z_GLOW);
  if (!tiny) put(X(MASTS[0]!.x), Y(roof.y1 - MASTS[0]!.h), tn(ALERT, 2), Z_GLOW);
  put(X(STERN + 60), Y(-232), tn(AMBER, 2), Z_GLOW);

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
  if (o.plume ?? true)
    for (const q of BELLS) {
      const L = Math.max(2, 0.085 * len * (o.burn ?? 1) * (q.r > 200 ? 1 : 0.6));
      const x0 = X(q.x) - 1;
      for (let i = 0; i <= L; i++) {
        const k = i / L;
        const half = q.r * 0.86 * s * (1 - k * 0.8);
        for (let y = Math.round(Y(q.y) - half); y <= Math.round(Y(q.y) + half); y++) {
          const d = Math.abs(y - Y(q.y)) / Math.max(0.5, half);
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

  return {
    buf: b,
    bow: { x: X(MUZZLE), y: cy },
    stern: { x: X(STERN), y: cy },
  };
}
