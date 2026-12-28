/**
 * Where everything of the Ember lies, seen from the side with her decks open (bible: "The rooms follow the ship: 24 by 7
 * round the gun"; the owner's choice of shape, C). Art px round the corner of column 0 on the top deck, bow to the
 * right; the cells themselves come from src/data/colony/shipGrid.ts. `hull.ts` paints her plate, `dawnbreaker.ts` the
 * gun, `forward.ts` what covers the sections that are not open.
 *
 * She is one long body: two engine blocks behind one collar, a low citadel, three quarters of her length rooms, and a prow that
 * is two jaws in steps with the Dawnbreaker between them, its muzzle far out in front.
 */
import {
  BOW_CUTS,
  GUN_BARREL,
  GUN_BREECH,
  LIFT_BEFORE_COLUMN,
  SHIP_COLUMNS,
  SHIP_DECKS,
  type CellBlock,
  type ForwardSectionId,
  HANGAR_COLUMNS,
  HANGAR_DECKS,
  forwardSectionOf,
} from '../../../data/colony/shipGrid';
import type { Pt } from '../shipbattle/sculpt';
import { CELL_H, CELL_W } from '../ship/box';
import { SLAB_H } from '../ship/cells';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PITCH = CELL_H + SLAB_H;
/** The bulkhead with the ship's one lift in it, as wide as a cell. */
export const BULKHEAD = { x: LIFT_BEFORE_COLUMN * CELL_W, w: CELL_W } as const;
/** The lift's shaft in it. */
export const LIFT_WELL = { x: BULKHEAD.x + 32, w: 112 } as const;
export const colX = (c: number): number => c * CELL_W + (c >= LIFT_BEFORE_COLUMN ? BULKHEAD.w : 0);
export const deckTop = (d: number): number => d * PITCH;
/** The block of rooms, gun and bulkhead with it. */
export const BLOCK = { w: colX(SHIP_COLUMNS), h: (SHIP_DECKS - 1) * PITCH + CELL_H } as const;
/** The cells of a block, slabs between them and none round them. */
export function blockRect(b: CellBlock): Rect {
  const x = colX(b.x);
  return { x, y: deckTop(b.deck), w: colX(b.x + b.cols - 1) + CELL_W - x, h: (b.decks - 1) * PITCH + CELL_H }; // prettier-ignore
}
const BREECH = blockRect(GUN_BREECH);
const BARREL = blockRect(GUN_BARREL);
/** Where the decks that end sooner end. */
export const CUT_X = colX(BOW_CUTS[0]!.x);

/** Her back, her belly, the armoured lip round the rooms. */
export const BACK = -184;
export const BELLY = 1340;
export const LIP = 27;
/** The foot of the keel's armour, and of the cryo keel under it. */
export const KEEL = 1428;
export const FOOT = 1512;
/** Her ends: the engines' cowls, the bells aft of them, the tip of the upper jaw, the gun's mouth. */
export const STERN = -508;
export const BELLS_X = STERN - 92;
export const PROW = 5250;
export const MUZZLE = 5944;

/** The gun's middle line, and the bay it lies in (the breech's part is taller). */
export const GUN = {
  y: BARREL.y + BARREL.h / 2,
  breech: BREECH,
  barrel: BARREL,
  /** The deck edges the hull paints itself: the bay's outer edges, over and under. */
  bay: { y0: BARREL.y - 54, y1: BARREL.y + BARREL.h + 55 },
  breechBay: { y0: BREECH.y - SLAB_H, y1: BREECH.y + BREECH.h + SLAB_H },
} as const;

/** The rooms' outline `e` px outside them, its outer corners cut by `c`: the top and bottom decks end two cells sooner. */
export const roomsRing = (e: number, c: number): Pt[] => {
  const [w, h] = [BLOCK.w, BLOCK.h];
  const [t, b] = [deckTop(1), deckTop(SHIP_DECKS - 2) + CELL_H];
  return [
    [-e + c, -e],
    [CUT_X + e - c, -e],
    [CUT_X + e, -e + c],
    [CUT_X + e, t - e],
    [w + e - c, t - e],
    [w + e, t - e + c],
    [w + e, b + e - c],
    [w + e - c, b + e],
    [CUT_X + e, b + e],
    [CUT_X + e, h + e - c],
    [CUT_X + e - c, h + e],
    [-e + c, h + e],
    [-e, h + e - c],
    [-e, -e + c],
  ];
};
/** What is left open for the rooms: x and y from, to. The gun's bay is not. */
export const OPENINGS: readonly (readonly [number, number, number, number])[] = [
  [0, 0, BULKHEAD.x, BLOCK.h],
  [LIFT_WELL.x, 0, LIFT_WELL.x + LIFT_WELL.w, BLOCK.h],
  [BREECH.x, 0, CUT_X, deckTop(1)],
  [BREECH.x, deckTop(1), BLOCK.w, BREECH.y],
  [BARREL.x, BREECH.y, BLOCK.w, BARREL.y],
  [BARREL.x, BARREL.y + BARREL.h, BLOCK.w, BREECH.y + BREECH.h],
  [BREECH.x, BREECH.y + BREECH.h, BLOCK.w, deckTop(5) + CELL_H],
  [BREECH.x, deckTop(6) - SLAB_H, CUT_X, BLOCK.h],
];

/** The two jaws of the prow, outer edge first, then along the gun back to the rooms. */
export const JAWS: { upper: readonly Pt[]; lower: readonly Pt[] } = {
  upper: [[4120, -34], [4590, -34], [4660, 56], [4980, 56], [5056, 150], [5170, 150], [PROW, 250], [PROW, 420], [5210, 462], [4120, 462]], // prettier-ignore
  lower: [[4120, 754], [5060, 754], [5096, 800], [5096, 930], [5010, 1030], [4880, 1030], [4800, 1120], [4560, 1120], [4480, 1214], [4120, 1214]], // prettier-ignore
};

export interface Step {
  a: number;
  b: number;
  y0: number;
  y1: number;
}
/** The citadel, low on her back: its steps from the lowest. */
export const CITADEL: readonly Step[] = [0, 1, 2].map((i) => ({
  a: 640 + 70 * i,
  b: 1560 - 170 * i,
  y0: BACK - 44 * i,
  y1: BACK - 44 * (i + 1),
}));
export const MASTS: readonly { x: number; h: number }[] = [
  { x: 830, h: 64 },
  { x: 900, h: 40 },
  { x: 980, h: 52 },
];
export const TOP = CITADEL[2]!.y1 - 70;

export interface Bell {
  x: number;
  y: number;
  /** Half the mouth. */
  r: number;
}
export const BELLS: readonly Bell[] = [
  { x: BELLS_X, y: 190, r: 262 },
  { x: BELLS_X, y: 966, r: 262 },
  { x: BELLS_X + 34, y: 578, r: 110 },
];

/** A deck gun's reach: from the back of its turret to the muzzle, px at scale 1; and how large hers are. */
export const TURRET = { len: 78, h: 17, axis: 9, k: 1.66 } as const;
/** Her deck guns: the muzzle's x, the edge it stands on, its scale. */
export const TURRETS: readonly { x: number; y: number; k: number; down?: true }[] = [
  { x: 2560, y: BACK, k: TURRET.k },
  { x: 3160, y: BACK, k: TURRET.k },
  { x: 3860, y: BACK, k: TURRET.k },
  { x: 330, y: BACK, k: TURRET.k * 0.9 },
  { x: 4560, y: -34, k: TURRET.k },
  { x: 4950, y: 56, k: TURRET.k * 0.8 },
  { x: 3300, y: KEEL, k: TURRET.k * 0.8, down: true },
];
/** Point-defence mounts that belong to the hull: x and what they stand on. */
export const MOUNTS: readonly (readonly [number, number])[] = [
  [2280, BACK],
  [2860, BACK],
  [3460, BACK],
  [5140, 150],
  [STERN + 90, -232],
];

/**
 * The wing's hangars as she was built, the corner of each: two above the gun and two below, side by side from where
 * the barrel begins, against her hull. Hangar 1 (upper, columns 13 to 16) is K-01's and K-02's.
 */
export const WING_HANGARS: readonly {
  no: number;
  section: ForwardSectionId;
  x: number;
  y: number;
}[] = [0, SHIP_DECKS - HANGAR_DECKS].flatMap((deck) =>
  [0, 1].map((i) => {
    const col = GUN_BARREL.x + i * HANGAR_COLUMNS;
    return {
      no: 1 + i + (deck ? 2 : 0),
      section: forwardSectionOf(deck, col)!,
      x: colX(col),
      y: deckTop(deck),
    };
  }),
);

/** Everything she covers. */
export const BOX: Rect = { x: BELLS_X, y: TOP, w: MUZZLE - BELLS_X, h: FOOT + 3 - TOP };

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
const UP: readonly Pt[] = [
  [STERN, -90],
  [STERN + 40, -232],
  [STERN + 300, -232],
  [STERN + 392, BACK - 8],
  [STERN + 420, BACK],
  ...CITADEL.flatMap((s): Pt[] => [
    [s.a - 1, s.y0],
    [s.a, s.y1],
  ]),
  ...[...CITADEL].reverse().flatMap((s): Pt[] => [
    [s.b - 43, s.y1],
    [s.b, s.y0],
  ]),
  [4060, BACK],
  [4196, -34],
  ...JAWS.upper.slice(1, 8),
  [PROW + 1, GUN.y - 100],
  [MUZZLE, GUN.y - 146],
];
const DOWN: readonly Pt[] = [
  [STERN, 1246],
  [STERN + 40, BELLY + 56],
  [STERN + 300, BELLY + 56],
  [STERN + 392, BELLY + 8],
  [-20, BELLY],
  [220, KEEL],
  [420, KEEL],
  [480, FOOT],
  [2290, FOOT],
  [2380, KEEL],
  [3440, KEEL],
  [3560, BELLY],
  [4060, BELLY],
  [4196, 1214],
  [4480, 1214],
  [4560, 1120],
  [4800, 1120],
  [4880, 1030],
  [5010, 1030],
  [5096, 930],
  [5097, GUN.y + 104],
  [MUZZLE, GUN.y + 146],
];
/** Her upper edge at any x: her back, the citadel's steps, the prow's, the gun. */
export const dorsal = (x: number): number => along(UP, x);
/** Her lower edge, the keel with it. */
export const belly = (x: number): number => along(DOWN, x);

// --- where she was hurt ---------------------------------------------------------------------------------------
export interface HullWound {
  /** Its middle and its half width. */
  x: number;
  y: number;
  r: number;
  /** What closes it: the deck restored, the section opened, or (null) while rooms lie Wrecked, `nth` of three. */
  by: number | ForwardSectionId | null;
  nth: number;
}
const wound = (x: number, y: number, r: number, by: HullWound['by'], nth = 0): HullWound => ({ x, y, r, by, nth }); // prettier-ignore
/** What the fight over Eden did to her, seen every day until it is made good (rule: src/game/colony/shipHull.ts). */
export const WOUNDS: readonly HullWound[] = [
  // small ones, over and under the rooms
  wound(420, -128, 20, null, 0),
  wound(1330, 1308, 19, null, 1),
  wound(1690, -132, 19, null, 2),
  // aft, two to a deck
  wound(-366, 150, 58, 3),
  wound(-110, 850, 44, 3),
  wound(-330, 1080, 62, 4),
  wound(700, 1470, 34, 4),
  wound(-420, 580, 36, 5),
  wound(1620, 1392, 34, 5),
  wound(-120, -60, 38, 6),
  wound(230, 1392, 30, 6),
  // forward, two to a section and more on the bow
  wound(3330, -122, 34, 'upper_mid'),
  wound(2140, 1300, 26, 'upper_mid'),
  wound(2960, 1390, 36, 'lower_mid'),
  wound(3760, 1300, 27, 'lower_mid'),
  wound(4500, 60, 50, 'upper_bow'),
  wound(5150, 300, 46, 'upper_bow'),
  wound(4760, 900, 62, 'lower_bow'),
  wound(4290, 1130, 44, 'lower_bow'),
];

/** Where she opens in a battle, and the stage of it (1 to 3, src/game/pixel/shipbattle: `hullStage`): clear of the ones above. */
export const BATTLE_WOUNDS: readonly (HullWound & { stage: number })[] = [
  { ...wound(-210, 420, 40, null), stage: 1 },
  { ...wound(2700, -116, 26, null), stage: 1 },
  { ...wound(4830, 250, 44, null), stage: 1 },
  { ...wound(1160, 1440, 32, null), stage: 2 },
  { ...wound(4440, 950, 42, null), stage: 2 },
  { ...wound(220, -120, 24, null), stage: 2 },
  { ...wound(-300, -120, 42, null), stage: 3 },
  { ...wound(2560, 1330, 28, null), stage: 3 },
  { ...wound(4700, 380, 46, null), stage: 3 },
];
