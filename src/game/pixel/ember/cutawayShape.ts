/**
 * The Ember seen from the side with her decks open (bible: "The Ember (redesign, M4j)", "In section"; the owner's choice of
 * shape, C): the hull round a block of rooms `iw` x `ih`, for any number of columns and decks, bow to the right. One
 * shape serves the ship battles, the everyday view and her side view. Everything here is geometry, in art px with
 * the first deck's top left corner (the lift's edge) at 0, 0; `cutaway.ts` paints it.
 *
 * She is one long body of even depth: three armour belts with trenches between, an engine block hardly taller than they are, a
 * low citadel of three steps, and a prow that comes down in steps to the Dawnbreaker's own housing. The rooms lie
 * wholly inside the body, so she is the same ship whether a deck is sealed or open.
 *
 * Places are given in shares: `X(f)` along her (0 the stern, `HOLE0`..`HOLE1` the rooms, 1 the muzzle's housing) and `Y(f)`
 * down her side (0 her back, 1 the foot of the lowest belt).
 */
import type { Pt } from '../shipbattle/sculpt';

/** What the owner may want longer, deeper or higher. */
export interface Proportions {
  /** The engine block's length: so much, and so much of her depth. */
  aft: readonly [number, number];
  /** Her length forward of the rooms, the same way. */
  fore: readonly [number, number];
  /** Armour over and under the rooms: so much, and so much of their height. */
  over: readonly [number, number];
  under: readonly [number, number];
  /** The citadel's height. */
  citadel: number;
}
export const PROPORTIONS: Proportions = {
  aft: [120, 0.65],
  fore: [320, 1.8],
  over: [66, 0.05],
  under: [50, 0.045],
  citadel: 50,
};

export interface Bell {
  x: number;
  y: number;
  /** Half the mouth. */
  r: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the rooms begin and end along her, in shares. */
export const HOLE0 = 0.178;
export const HOLE1 = 0.51;
/** The belts' edges down her side, in shares: upper belt, trench, middle belt, trench, lower belt. */
export const BELT = { a0: 0, a1: 0.34, b0: 0.41, b1: 0.67, c0: 0.73, c1: 1 } as const;
/** The lowest edge of the keel's armour and of the cryo keel. */
export const KEEL = { armour: 1.08, foot: 1.17 } as const;
/** The citadel, in shares of her length. */
export const CITADEL = { x0: 0.25, x1: 0.43 } as const;

export interface HullShape {
  iw: number;
  ih: number;
  /** How large the parts are drawn. */
  k: number;
  /** The armoured lip round the rooms, px. */
  lip: number;
  /** Everything the ship covers, art px round the rooms' corner. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  X: (f: number) => number;
  Y: (f: number) => number;
  /** Her upper edge at any x: her back, the citadel's steps, the prow's. */
  dorsal: (x: number) => number;
  /** Her lower edge, the keel with it. */
  belly: (x: number) => number;
  /** Her depth, back to lowest belt. */
  depth: number;
  /** The citadel's steps, from the lowest: x from, x to, foot and top. */
  steps: readonly { a: number; b: number; y0: number; y1: number }[];
  masts: readonly { x: number; y0: number; y1: number }[];
  bells: readonly Bell[];
  /** The two deck guns that fight: their muzzles. */
  guns: readonly { x: number; y: number }[];
  /** The hatches of the missile battery. */
  hatches: Rect;
  /** The Kindlings' doors, the first the nearest to the rooms. */
  doors: readonly Rect[];
  /** The Dawnbreaker's slot in its housing, and the middle line of the barrel. */
  slot: { x0: number; x1: number; y0: number; y1: number; y: number };
  tip: number;
}

const R = Math.round;
/** y on a run of points at x. */
export function along(line: readonly Pt[], x: number): number {
  const a = line[0] as Pt;
  if (x <= a[0]) return a[1];
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1] as Pt;
    const q = line[i] as Pt;
    if (x <= q[0]) return p[1] + ((q[1] - p[1]) * (x - p[0])) / Math.max(1e-6, q[0] - p[0]);
  }
  return (line[line.length - 1] as Pt)[1];
}

/** How large her parts are drawn: a deeper ship is a bigger ship, not a nearer one, so they grow slower than she does. */
export const hullScale = (ih: number): number => 1.5 + ((ih - 316) / 900) * 1.05;
/** How large the deck guns are drawn. */
export const gunScale = (k: number): number => 0.62 + 0.4 * k;
/** A deck gun's reach: from the back of its turret to the muzzle, px at scale 1. */
export const GUN = { len: 78, h: 17, axis: 9 } as const;

const known = new Map<string, HullShape>();
export function hullShape(iw: number, ih: number, p: Proportions = PROPORTIONS): HullShape {
  const key = `${iw}.${ih}`;
  const had = p === PROPORTIONS ? known.get(key) : undefined;
  if (had) return had;
  const k = hullScale(ih);
  const u = (v: number): number => Math.max(1, R(v * k));
  const over = R(p.over[0] + p.over[1] * ih);
  const under = R(p.under[0] + p.under[1] * ih);
  const depth = ih + over + under;
  const aft = R(p.aft[0] + p.aft[1] * depth);
  const fore = R(p.fore[0] + p.fore[1] * depth);
  const lip = R(14 + 5 * k);
  const tip = iw + fore;
  // the block ends where the lip begins
  const knots: readonly Pt[] = [
    [0, -aft],
    [0.17, -lip - R(9 * k)],
    [HOLE0, 0],
    [HOLE1, iw],
    [1, tip],
  ];
  const X = (f: number): number => R(f < 0 ? -aft + f * (aft / 0.17) : along(knots, f));
  const Y = (f: number): number => R(-over + depth * f);

  // --- the citadel -------------------------------------------------------------------------------------------------
  const [c0, c1] = [X(CITADEL.x0), X(CITADEL.x1)];
  const cw = c1 - c0;
  const ch = u(p.citadel);
  const back = Y(-0.02);
  const steps = [0, 1, 2].map((i) => ({
    a: c0 + R(cw * 0.06 * i),
    b: c1 - R(cw * 0.17 * i),
    y0: back - R((ch * i) / 3),
    y1: back - R((ch * (i + 1)) / 3),
  }));
  const rake = u(17);
  const top: Pt[] = [
    [X(0), Y(0.06)],
    [X(0.014), Y(-0.05)],
    [X(0.1), Y(-0.05)],
    [X(0.135), Y(0.0)],
    [X(0.14), back],
    [steps[0]!.a - 1, back],
    [steps[0]!.a, steps[0]!.y1],
    [steps[1]!.a - 1, steps[0]!.y1],
    [steps[1]!.a, steps[1]!.y1],
    [steps[2]!.a - 1, steps[1]!.y1],
    [steps[2]!.a, steps[2]!.y1],
    [steps[2]!.b - rake, steps[2]!.y1],
    [steps[2]!.b, steps[1]!.y1],
    [steps[1]!.b - rake, steps[1]!.y1],
    [steps[1]!.b, steps[0]!.y1],
    [steps[0]!.b - rake, steps[0]!.y1],
    [steps[0]!.b, back],
    [X(0.74), back],
    [X(0.784), Y(0.08)],
    [X(0.785), Y(0.1)],
    [X(0.87), Y(0.1)],
    [X(0.905), Y(0.19)],
    [X(0.906), Y(0.33)],
    [X(0.965), Y(0.33)],
    [tip, Y(0.41)],
  ];
  const low: Pt[] = [
    [X(0), Y(0.94)],
    [X(0.014), Y(1.05)],
    [X(0.1), Y(1.05)],
    [X(0.17), Y(1)],
    [X(0.2), Y(KEEL.armour)],
    [X(0.29), Y(KEEL.armour)],
    [X(0.3), Y(KEEL.foot)],
    [X(0.65), Y(KEEL.foot)],
    [X(0.67), Y(KEEL.armour)],
    [X(0.735), Y(KEEL.armour)],
    [X(0.76), Y(1)],
    [X(0.9), Y(1)],
    [X(0.93), Y(0.93)],
    [X(0.931), Y(0.79)],
    [X(0.975), Y(0.79)],
    [tip, Y(0.72)],
  ];
  const m0 = steps[2]!.a;
  const mw = steps[2]!.b - m0;
  const mt = steps[2]!.y1;
  const masts = [
    { x: m0 + R(mw * 0.08), y0: mt - u(24), y1: mt },
    { x: m0 + R(mw * 0.2), y0: mt - u(15), y1: mt },
    { x: m0 + R(mw * 0.36), y0: mt - u(19), y1: mt },
  ];

  // --- what fights ---------------------------------------------------------------------------------------------------
  const gk = gunScale(k);
  const guns = [iw + R(12 * k), X(0.6) + R(30 * k)].map((x) => ({
    x,
    y: back - R(GUN.axis * gk),
  }));
  const d0 = X(0.55);
  const pitch = (X(0.752) - d0) / 8;
  const [dy0, dy1] = [Y(0.46), Y(0.625)];
  const dw = R(Math.min(pitch * 0.74, (dy1 - dy0) * 1.7));
  const doors = Array.from({ length: 8 }, (_, i) => ({
    x: R(d0 + pitch * (i + 0.5) - dw / 2),
    y: dy0,
    w: dw,
    h: dy1 - dy0,
  }));
  const out: HullShape = {
    iw,
    ih,
    k,
    lip,
    depth,
    x0: X(0) - u(28),
    y0: Math.min(...masts.map((m) => m.y0)) - 4,
    x1: tip + 3,
    y1: Y(KEEL.foot) + 3,
    X,
    Y,
    dorsal: (x) => along(top, x),
    belly: (x) => along(low, x),
    steps,
    masts,
    bells: [0.25, 0.75].map((f) => ({ x: X(0) - u(24), y: Y(f), r: R(depth * 0.19) })),
    guns,
    hatches: { x: c1 + u(8), y: back + u(6), w: u(62), h: u(20) },
    doors,
    slot: { x0: X(0.915), x1: tip, y0: Y(0.47), y1: Y(0.65), y: Y(0.56) },
    tip,
  };
  if (p === PROPORTIONS) known.set(key, out);
  return out;
}

// --- where she was hurt ---------------------------------------------------------------------------------------
export interface HullWound {
  /** Its middle, round the rooms' corner, and its size. */
  x: number;
  y: number;
  r: number;
  /** The deck whose restoration closes it, or null: it is open while rooms lie Wrecked, `nth` of three. */
  deck: number | null;
  nth: number;
}

/** What the fight over Eden did to her, seen every day until it is made good (rule: src/game/colony/shipHull.ts). */
export function hullWounds(s: HullShape): HullWound[] {
  const { X, Y, k } = s;
  const at = (x: number, y: number, r: number, deck: number | null, nth = 0): HullWound => ({
    x: X(x),
    y: Y(y),
    r: R(r * k),
    deck,
    nth,
  });
  return [
    // small ones, over and beside the rooms
    at(0.215, 0.02, 8, null, 0),
    at(0.47, 0.015, 8, null, 1),
    at(0.545, 0.2, 13, null, 2),
    // the big ones, two to a deck
    at(0.765, 0.21, 22, 3),
    at(0.07, 0.72, 25, 3),
    at(0.845, 0.52, 22, 4),
    at(0.55, 0.86, 21, 4),
    at(0.78, 0.86, 24, 5),
    at(0.075, 0.2, 17, 5),
    at(0.895, 0.25, 13, 6),
    at(0.6, 1.04, 13, 6),
  ];
}
