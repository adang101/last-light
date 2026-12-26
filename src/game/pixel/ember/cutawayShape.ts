/**
 * The Ember seen from the side with her decks open (bible: "The Ember (redesign, M4j)", "In section"): the shape of the
 * hull round a block of rooms `iw` x `ih`, for any number of columns and decks, bow to the right. One shape serves the
 * ship battles and the everyday view. Everything here is geometry, in art px with the first deck's top left corner
 * (the lift's edge) at 0, 0; `cutaway.ts` paints it.
 *
 * The rooms are a rectangle and stay one, so what is round them carries the ship: an engine block that overtops them
 * at both ends, a dorsal line that steps down in three terraces, a tower on the highest of them, and a bow that
 * starts as deep as the rooms and closes from above and below to the two jaws.
 */
import type { Pt } from '../shipbattle/sculpt';

/** The share each part takes; the sheet of silhouettes tries others. */
export interface Proportions {
  /** The bow's length over the rooms' width, and at least so many times their height. */
  bow: number;
  bowDepth: number;
  /** The engine block: its width over the rooms' height, and how far it stands over the hull. */
  block: number;
  over: number;
  /** The tower's height over its foot on the first terrace, for two decks. */
  tower: number;
}
export const PROPORTIONS: Proportions = {
  bow: 0.7,
  bowDepth: 1.3,
  block: 0.46,
  over: 0.21,
  tower: 186,
};

export interface Bell {
  x: number;
  y: number;
  /** Half the mouth. */
  r: number;
}

export interface HullShape {
  iw: number;
  /** The height of all the decks, and of those that are open. */
  ih: number;
  live: number;
  /** How large the parts are drawn. */
  k: number;
  /** The hole over the sealed decks, or null: whoever shows her draws the wrecked bays behind it. */
  wreck: Pt[] | null;
  /** Everything the ship covers, art px round the rooms' corner. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Heights of the terraces over the rooms, and where each ends. */
  terraces: readonly { x: number; y: number }[];
  /** The top deck's edge at any x between the tower's foot and the prow. */
  dorsal: (x: number) => number;
  /** The belly's edge (the keel apart). */
  belly: (x: number) => number;
  hull: Pt[];
  upperJaw: Pt[];
  lowerJaw: Pt[];
  gallery: Pt[];
  keel: Pt[];
  block: Pt[];
  collar: Pt[];
  fins: Pt[][];
  pods: Pt[][];
  decks: Pt[][];
  /** x and top of the crown's masts. */
  masts: readonly { x: number; y0: number; y1: number }[];
  bells: Bell[];
  podBells: Bell[];
  /** The gap between the jaws: from the throat to the lower jaw's tip. */
  gap: { x0: number; x1: number; y0: number; y1: number };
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

/** Up to three decks she grows as she is; past that the tower, the terraces and the overhangs hardly do, and the bow does. */
const THREE = 496;
const PITCH = 180;
/** How large her parts are drawn, for a hull whose open decks are `live` px high. */
export const hullScale = (live: number): number =>
  0.55 + (0.45 * (Math.min(live, THREE) + Math.max(0, live - THREE) * 0.3)) / 316;

/**
 * `total` is the height of all the decks; the `sealed` lowest of them lie in the belly, which runs in under them to a
 * narrow foot and closes over their ends.
 */
export function hullShape(
  iw: number,
  total: number,
  sealed = 0,
  p: Proportions = PROPORTIONS,
): HullShape {
  const ih = total - sealed * PITCH;
  // detail grows slower than the ship: a deeper ship is a bigger ship, not a nearer one
  const k = hullScale(ih);
  const tall = Math.max(0, ih - THREE);
  const sunk = total - ih;
  const bow = R(Math.max(p.bow * iw, p.bowDepth * Math.min(ih, THREE) + 130) + tall * 1.9 + sunk * 0.5); // prettier-ignore
  const tip = iw + bow;
  const t1 = -R(98 * k);
  const t2 = -R(66 * k);
  const t3 = -R(38 * k);
  const neck = -34;
  // --- the dorsal line: three terraces, then the prow in two falling facets ---
  const e1 = R(iw * 0.5);
  const e2 = R(iw * 0.78);
  const e3 = iw + R(bow * 0.05);
  const yc = R(ih * 0.6);
  const half = R(20 + 5 * k);
  const jaw = R(18 + ih * 0.11);
  const top: Pt[] = [
    [neck, t1],
    [e1, t1],
    [e1 + (t2 - t1) * 1.4, t2],
    [e2, t2],
    [e2 + (t3 - t2) * 1.4, t3],
    [e3, t3],
    [iw + R(bow * 0.44), R(ih * 0.09)],
    [iw + R(bow * 0.44) + R(12 * k), R(ih * 0.09) + R(12 * k)],
    [tip - R(26 * k), yc - half - jaw],
    [tip, yc - half - R(jaw * 0.45)],
  ];
  // --- the belly: flat under the stern, a step for the gallery, then rising in facets to the lower jaw ---
  const b1 = ih + R(26 * k);
  const b2 = ih + R(58 * k);
  const lower = tip - R(bow * 0.07);
  const throat = iw + R(bow * 0.56);
  const under: Pt[] = [
    [neck, b1],
    [R(iw * 0.05), b1],
    [R(iw * 0.05) + (b2 - b1), b2],
    [iw - R(iw * 0.01), b2],
    [iw + R(bow * 0.07), b1],
    [iw + R(bow * 0.3), R(ih * 0.985)],
    [iw + R(bow * 0.3) + R(16 * k), R(ih * 0.985) - R(16 * k)],
    [throat + R(bow * 0.06), yc + half + jaw + R(6 * k)],
    [lower - R(24 * k), yc + half + jaw - R(4 * k)],
    [lower, yc + half + R(jaw * 0.35)],
  ];
  const gap = { x0: throat, x1: lower, y0: yc - half, y1: yc + half };
  const hull: Pt[] = [
    ...top,
    [tip - R(6 * k), gap.y0],
    [throat, gap.y0],
    [throat, gap.y1],
    [lower, gap.y1],
    ...under.slice().reverse(),
  ];
  const cut = iw + R(bow * 0.36);
  const upperJaw: Pt[] = [
    [cut, along(top, cut)],
    ...top.filter((q) => q[0] > cut),
    [tip - R(6 * k), gap.y0],
    [throat - R(30 * k), gap.y0],
    [throat - R(44 * k), gap.y0 - R(14 * k)],
    [cut, gap.y0 - R(14 * k)],
  ];
  const lowerJaw: Pt[] = [
    [cut, gap.y1 + R(12 * k)],
    [throat - R(40 * k), gap.y1 + R(12 * k)],
    [throat - R(28 * k), gap.y1],
    [lower, gap.y1],
    ...under
      .filter((q) => q[0] > cut)
      .slice()
      .reverse(),
    [cut, along(under, cut)],
  ];
  const gallery: Pt[] = [
    [R(iw * 0.05) - 2, b1 - R(8 * k)],
    [iw + R(bow * 0.07), b1 - R(8 * k)],
    [iw + R(bow * 0.07), b1],
    [iw - R(iw * 0.01), b2],
    [R(iw * 0.05) + (b2 - b1), b2],
    [R(iw * 0.05) - 2, b1],
  ];
  // --- the cryo keel: a strongbox slung under the gallery, its ends cut at an angle ---
  const k0 = R(iw * 0.19);
  const k1 = R(iw * 0.8);
  const kd = R(76 * k);
  const box: Pt[] = [
    [k0, b2],
    [k1, b2],
    [k1 - R(kd * 0.25), b2 + R(kd * 0.5)],
    [k1 - R(kd * 0.8), b2 + kd],
    [k0 + R(kd * 0.55), b2 + kd],
    [k0 + R(kd * 0.1), b2 + R(kd * 0.55)],
  ];
  // with sealed decks over it the keel is the foot of a deep belly, long at the top, swept in from both ends
  const foot0 = total + R(44 * k);
  const dep = foot0 - b2;
  const [q0, q1] = [R(iw * 0.05) + (b2 - b1), iw - R(iw * 0.01)];
  const sweep = Math.min(1.25, (iw * 0.52) / dep);
  const keel: Pt[] = !sealed
    ? box
    : [
        [q0, b2],
        [q1, b2],
        [q1 - R(dep * sweep * 0.3), b2 + R(dep * 0.42)],
        [q1 - R(dep * sweep), foot0],
        [q0 + R(dep * 0.4), foot0],
        [q0 + R(dep * 0.12), b2 + R(dep * 0.5)],
      ];
  const g = R(62 * k);
  const wreck: Pt[] | null = !sealed
    ? null
    : [
        [q0 + g, b2 + R(g * 0.7)],
        [q1 - R(g * 1.5), b2 + R(g * 0.7)],
        [q1 - R(dep * sweep * 0.3) - R(g * 1.2), b2 + R(dep * 0.42) - 4],
        [q1 - R(dep * sweep) + R((40 * k * sweep * 0.7) / 0.58) - R(g * 1.4), total + 3],
        [q0 + R(dep * 0.4) - R(28 * k * 0.5) + g, total + 3],
        [q0 + R(dep * 0.12) + g, b2 + R(dep * 0.5)],
      ];
  // --- aft: the block, taller than the hull at both ends, a collar between them ---
  const bw = R(p.block * Math.min(ih, THREE) + tall * 0.4 + 84);
  const br = neck - 6;
  const bl = br - bw;
  const over = R((Math.min(ih, THREE) + tall * 0.2) * p.over + 18);
  const by0 = t1 - over;
  const by1 = b1 + R(over * 1.35) + R(sunk * 0.16);
  const c = R(24 * k);
  const block: Pt[] = [
    [bl, by0 + c * 1.6],
    [bl + c * 0.8, by0 + R(c * 0.3)],
    [bl + R(bw * 0.3), by0],
    [br - c, by0],
    [br, by0 + c * 1.3],
    [br, by1 - c * 1.5],
    [br - c * 1.2, by1],
    [bl + c, by1],
    [bl, by1 - c],
  ];
  const collar: Pt[] = [
    [br - 4, t1 - R(over * 0.45)],
    [2, t1 - R(over * 0.45)],
    [R(26 * k), t1],
    [R(26 * k), t1 + 12],
    [-8, t1 + 14],
    [-8, b1 - 12],
    [-2, b1 + R(over * 0.3)],
    [br - 4, b1 + R(over * 0.7)],
  ];
  const fins: Pt[][] = [];
  const fw = R(bw * 0.13);
  const fh = R(26 * k);
  for (let i = 0; i < 4; i++) {
    const fx = bl + R(bw * 0.3) + i * R(bw * 0.17);
    fins.push([
      [fx, by0 + 3],
      [fx - R(fh * 0.6), by0 - fh],
      [fx - R(fh * 0.6) + R(fw * 0.7), by0 - fh],
      [fx + fw, by0 + 3],
    ]);
    fins.push([
      [fx + fw, by1 - 3],
      [fx - R(fh * 0.5) + R(fw * 0.7), by1 + R(fh * 0.8)],
      [fx - R(fh * 0.5), by1 + R(fh * 0.8)],
      [fx, by1 - 3],
    ]);
  }
  const ph = R(26 * k);
  const pod = (y: number): Pt[] => [
    [bl - R(8 * k), y + 5],
    [bl + 4, y],
    [bl + R(bw * 0.4), y],
    [bl + R(bw * 0.52), y + R(ph * 0.45)],
    [bl + R(bw * 0.52), y + ph],
    [bl - R(8 * k), y + ph - 3],
  ];
  const pt = by0 - fh - R(6 * k);
  const pb = by1 + R(4 * k);
  const pods = [pod(pt), pod(pb)];
  const bh = by1 - by0;
  const rr = R(bh * 0.115);
  const bells: Bell[] = [0.27, 0.71].map((v) => ({ x: bl - R(44 * k), y: by0 + R(bh * v), r: rr }));
  const podBells: Bell[] = [pt, pb].map((y) => ({
    x: bl - R(26 * k),
    y: y + (ph >> 1),
    r: R(11 * k),
  }));
  // --- the tower: four decks on the first terrace, each set back from the one below, the stack leaning aft ---
  const th = R(p.tower * k);
  const foot = R(Math.min(iw * 0.42, 370 * k));
  const tx = R(30 * k);
  const decks: Pt[][] = [];
  const hs = [0.29, 0.24, 0.21, 0.26];
  let y = t1;
  let a = tx;
  let f = tx + foot;
  hs.forEach((h, i) => {
    const y1 = y - R(th * h);
    const lean = R(th * h * 0.2);
    const rake = R(th * h * 0.72);
    decks.push([
      [a, y],
      [a - lean, y1],
      [f - rake, y1],
      [f, y],
    ]);
    y = y1;
    a -= lean;
    f = f - rake - R(foot * (i === 0 ? 0.075 : 0.055));
  });
  const cw = f - a;
  const masts = [
    { x: a + R(cw * 0.22), y0: y - R(62 * k), y1: y },
    { x: a + R(cw * 0.5), y0: y - R(40 * k), y1: y },
    { x: a + R(cw * 0.76), y0: y - R(24 * k), y1: y },
  ];
  return {
    iw,
    ih: total,
    live: ih,
    k,
    wreck,
    x0: bl - R(44 * k) - 2,
    y0: (masts[0] as { y0: number }).y0 - 3,
    x1: tip + 2,
    y1: Math.max(b2 + kd, sealed ? foot0 : 0, pb + ph, by1 + fh) + 3,
    terraces: [
      { x: e1, y: t1 },
      { x: e2, y: t2 },
      { x: e3, y: t3 },
    ],
    dorsal: (x) => along(top, x),
    belly: (x) => along(under, x),
    hull,
    upperJaw,
    lowerJaw,
    gallery,
    keel,
    block,
    collar,
    fins,
    pods,
    decks,
    masts,
    bells,
    podBells,
    gap,
    tip,
  };
}

/** How large the deck guns are drawn. */
export const gunScale = (k: number): number => Math.min(1.5, 0.35 + 0.65 * k);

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
  const { iw, k, live: ih, gap } = s;
  const bow = s.tip - iw;
  const J = (f: number): number => iw + bow * f;
  const bl = (s.block[0] as Pt)[0];
  const br = (s.block[4] as Pt)[0];
  const by0 = (s.block[2] as Pt)[1];
  const by1 = (s.block[6] as Pt)[1];
  const at = (x: number, y: number, r: number, deck: number | null, nth = 0): HullWound => ({
    x: R(x),
    y: R(y),
    r: R(r * k),
    deck,
    nth,
  });
  const foot = (s.keel[4] as Pt)[1];
  return [
    // small ones, over the rooms
    at(iw * 0.4, -56 * k, 15, null, 0),
    at(iw * 0.94, -22 * k, 13, null, 1),
    at(30 * k + 190 * k, -122 * k, 14, null, 2),
    // the big ones, two to a deck
    at(J(0.285), ih * 0.24, 40, 3),
    at(bl + (br - bl) * 0.44, by0 + (by1 - by0) * 0.74, 38, 3),
    at(J(0.6), s.dorsal(J(0.6)) + (gap.y0 - s.dorsal(J(0.6))) * 0.42, 30, 4),
    at(iw * 0.42, foot - 24 * k, 17, 4),
    at(J(0.21), ih * 0.86, 34, 5),
    at(bl + (br - bl) * 0.82, by0 + (by1 - by0) * 0.2, 24, 5),
    at(J(0.87), s.dorsal(J(0.87)) + 26 * k, 17, 6),
    at(J(0.42), gap.y1 + (s.belly(J(0.42)) - gap.y1) * 0.62, 26, 6),
  ];
}
