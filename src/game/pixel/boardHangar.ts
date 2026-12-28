/**
 * K3: the hangar deck's board pieces (src/data/maps/hangar_deck.ts, drawn through `hangarTheme` in boardThemes.ts), sculpted
 * like the calls' and baked at the four camera rotations into the `hangar` tile set. Runs are laid along x; the theme
 * turns them a quarter for a run along y.
 *
 *   hangar_wall, _lamp            the ship's side: olive frames over gunmetal; every few tiles a work lamp
 *   hangar_door                   the outer door: tall ribbed leaves with a hazard foot
 *   hangar_cut_l, _cut_r          the door either side of the hole, its edge cut round and still hot
 *   boat_tail, boat_mid1, boat_mid2, boat_nose   a burnt Kindling, a tile each; the middle one says K-01 or K-02
 *   loader, loader_fork           the hangar loader and its forks with a crate on
 *   hangar_crate, hangar_drums    low cover; hangar_stack: high cover; hangar_gas: bottles in a rack (destructible)
 */
import {
  AMBER,
  ALERT,
  CRATE,
  EMBER,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  SUIT,
  VISOR,
  type Ramp,
} from './palette';
import type { Grid } from './buffer';
import { rotY, rotZ, type Decal, type Prim, type V3 } from './rig';
import { P, box, cap, ell, resetParts } from './boardWar';
import { hash } from './tiles';

export const HANGAR_PROP_KINDS = [
  'hangar_wall',
  'hangar_wall_lamp',
  'hangar_door',
  'hangar_cut_l',
  'hangar_cut_r',
  'boat_tail',
  'boat_mid1',
  'boat_mid2',
  'boat_nose',
  'loader',
  'loader_fork',
  'hangar_crate',
  'hangar_drums',
  'hangar_stack',
  'hangar_gas',
] as const;
export type HangarPropKind = (typeof HANGAR_PROP_KINDS)[number];

/** Half a tile, world units (runs reach just past it so they join). */
const T = 22.6;
type Model = { prims: Prim[]; decals: Decal[] };

/** Digits of the boats' numbers, white on their plates (3 x 5). */
const DIGIT: Record<string, readonly string[]> = {
  K: ['a.a', 'a.a', 'aa.', 'a.a', 'a.a'],
  '-': ['...', '...', 'aaa', '...', '...'],
  '0': ['aaa', 'a.a', 'a.a', 'a.a', 'aaa'],
  '1': ['.a.', 'aa.', '.a.', '.a.', 'aaa'],
  '2': ['aaa', '..a', 'aaa', 'a..', 'aaa'],
};
function words(s: string): Grid {
  const rows = ['', '', '', '', ''];
  [...s].forEach((c, i) =>
    rows.forEach((_, r) => (rows[r] += (i ? '.' : '') + (DIGIT[c] as readonly string[])[r])),
  );
  return { rows, key: { a: IVORY[4] as number } };
}
const STRIPE: Grid = {
  rows: ['aabbaabbaabbaabb', 'abbaabbaabbaabba', 'bbaabbaabbaabbaa'],
  key: { a: HAZARD[1] as number, b: OUTLINE },
};

function wall(lamp: boolean): Model {
  const H = 23;
  const prims = [
    box([0, 0, H], [T + 0.6, 5, H], HULL, P(), { round: 0.4, bias: 1 }),
    box([0, 0, 2 * H + 1], [T + 0.6, 6.4, 1.6], OLIVE, P(), { round: 0.6, rim: true }),
    box([0, 0, 3], [T + 0.6, 6.6, 3], OLIVE, P(), { round: 0.6, rim: true }),
    ...[-15, 0, 15].map((x) => box([x, 0, H], [2, 6, H], OLIVE, P(), { round: 0.6, rim: true })),
    box([-7.5, 5.2, 31], [4.6, 0.8, 6], HULL, P(), { round: 0.3, bias: -1 }),
    box([-7.5, -5.2, 31], [4.6, 0.8, 6], HULL, P(), { round: 0.3, bias: -1 }),
  ];
  if (lamp)
    for (const e of [-1, 1])
      prims.push(
        box([7.5, e * 6.4, 37], [4.4, 1.4, 2.4], GUN, P(), { round: 0.4 }),
        box([7.5, e * 7.4, 36], [3.4, 1, 1.6], LAMP, P(), { glow: 3, round: 0.2 }),
      );
  return { prims, decals: [] };
}

function door(cut: 0 | -1 | 1): Model {
  const H = 27;
  const prims: Prim[] = [];
  const decals: Decal[] = [];
  const leaf = (x0: number, x1: number, z0: number, z1: number): void => {
    prims.push(
      box([(x0 + x1) / 2, 0, (z0 + z1) / 2], [(x1 - x0) / 2, 4, (z1 - z0) / 2], ROCK, 9400, {
        round: 0.2,
        bias: -1,
      }),
    );
  };
  if (!cut) {
    leaf(-T - 0.6, T + 0.6, 0, 2 * H);
    for (let k = 1; k < 5; k++)
      prims.push(box([0, 0, k * 11], [T + 0.6, 4.9, 1.1], ROCK, P(), { round: 0.5, rim: true }));
    for (const e of [-1, 1]) decals.push({ at: [0, e * 4.1, 4], n: [0, e, 0], grid: STRIPE });
  } else {
    // the edge of a circle, in steps the height of a rib: wide at the top and the foot, narrow at the middle
    const n = 9;
    for (let k = 0; k < n; k++) {
      const z0 = (k / n) * 2 * H;
      const z1 = ((k + 1) / n) * 2 * H;
      const u = ((k + 0.5) / n) * 2 - 1;
      const keep = 2 * T * (0.96 - 0.72 * Math.sqrt(Math.max(0, 1 - u * u)));
      const inner = cut * (-T + keep);
      const [x0, x1] = cut < 0 ? [inner, T + 0.6] : [-T - 0.6, inner];
      // cut -1: the hole is on the piece's low side
      leaf(Math.min(x0, x1), Math.max(x0, x1), z0, z1);
      const hot = hash(k, 1, 940);
      prims.push(
        box(
          [inner, 0, (z0 + z1) / 2],
          [1.4, 4.6, (z1 - z0) / 2 + 0.4],
          hot > 0.5 ? EMBER : ORANGE,
          P(),
          { glow: hot > 0.5 ? 3 : 3, round: 0.3 },
        ),
      );
    }
    for (let k = 1; k < 5; k++) {
      const u = (k * 11) / H - 1;
      const keep = 2 * T * (0.96 - 0.72 * Math.sqrt(Math.max(0, 1 - u * u)));
      const c = cut < 0 ? T - keep / 2 : -T + keep / 2;
      prims.push(
        box([c, 0, k * 11], [Math.max(0.5, keep / 2 - 1), 4.9, 1.1], ROCK, P(), {
          round: 0.5,
          rim: true,
        }),
      );
    }
  }
  prims.push(
    box([0, 0, 2 * H + 2], [T + 0.6, 7, 2.6], HAZARD, P(), { round: 0.6, hi: 1, rim: true }),
  );
  return { prims, decals };
}

/** An eight-sided drum standing on the deck. */
const drum = (
  x: number,
  y: number,
  z0: number,
  r: number,
  hz: number,
  ramp: Ramp,
  part: number,
): Prim[] =>
  [0, 1, 2, 3].map((i) =>
    box([x, y, z0], [r, r * 0.44, hz], ramp, part, {
      round: 0.5,
      rot: rotZ((i * Math.PI) / 4),
      rim: true,
      hi: 3,
    }),
  );
const char = (at: V3, s: V3): Prim => ell(at, s, GUN, P(), { bias: -1 });

/** Her long slab side: a deep lower body with its armour belt, a narrower one on it, a pipe trench between. */
function slabs(x0: number, x1: number, part: number): Prim[] {
  const [c, hx] = [(x0 + x1) / 2, (x1 - x0) / 2];
  return [
    box([c, 0, 13], [hx, 13, 12], ROCK, part, { round: 0.8, rim: true }),
    box([c, 0, 27], [hx, 8.6, 3.6], ROCK, part + 1, { round: 0.6, rim: true }),
    ...[-1, 1].flatMap((e) => [
      box([c, e * 13.4, 9], [hx, 2.4, 6], ROCK, part + 2, { round: 0.8, rim: true }),
      box([c, e * 12.8, 20.6], [hx, 0.8, 1.2], RUST, part + 3, { round: 0.2 }),
    ]),
  ];
}

/** A burnt frigate, a tile at a time (bible: "What the craft look like"): stern and bridge, waist, the two prows. */
function boat(seg: 'tail' | 'mid1' | 'mid2' | 'nose'): Model {
  const prims: Prim[] = [];
  const decals: Decal[] = [];
  if (seg === 'tail') {
    prims.push(
      ...slabs(-13, T + 0.6, 9500),
      ...[-8, 0, 8].flatMap((y) => [
        cap([-20, y, 13], [-12, y, 13], 3.6, ROCK, P(), { rim: true }),
        box([-21.6, y, 13], [0.8, 2.2, 2.2], GUN, P(), { round: 1.8 }),
      ]),
      // the bridge in its steps, its glass dark
      box([2, 0, 33], [13, 8, 3], ROCK, P(), { round: 0.5, rim: true, bias: 1 }),
      box([-1, 0, 38.6], [8, 6, 2.8], ROCK, P(), { round: 0.5, rim: true, bias: 1 }),
      box([7.2, 0, 39], [0.6, 5, 1], VISOR, P(), { round: 0, lo: 0, hi: 1 }),
      char([13, 10, 24], [8, 6, 6]),
      ell([12, 10, 28], [3, 3, 3.6], EMBER, P(), { glow: 2 }),
      ell([13, 10.6, 31], [1.8, 1.8, 3], EMBER, P(), { glow: 3 }),
    );
  } else if (seg === 'nose') {
    prims.push(
      ...slabs(-T - 0.6, -13, 9500),
      // side by side, a dark gap between them; the far one has lost its tip
      box([1, 8, 13], [16, 5, 9], ROCK, P(), { round: 0.8, rim: true }),
      box([18.6, 8, 11], [3, 3.6, 6], ROCK, P(), { round: 1, rim: true, rot: rotY(0.3) }),
      box([-3, -8, 15], [12, 5, 9], ROCK, P(), { round: 0.8, rim: true }),
      box([9.4, -8, 15], [0.8, 4, 7], GUN, P(), { round: 0 }),
      box([9, 8, 13], [2, 5.4, 9.4], ORANGE, P(), { round: 0.3, lo: 1, hi: 2 }),
      box([-2, -8, 25], [3, 3, 1.6], ROCK, P(), { round: 0.5, rim: true }),
      cap([-2, 8, 24], [9, 8, 24.6], 1, GUN, P()),
      cap([-12, 0, 5], [T, 0, 5], 1.8, GUN, P()),
      char([-12, 10, 22], [6, 5, 6]),
    );
  } else {
    const n = seg === 'mid1' ? 1 : 2;
    prims.push(
      ...slabs(-T - 0.6, T + 0.6, 9500),
      box([n === 1 ? 10 : -10, 0, 32], [5, 5, 2], ROCK, P(), { round: 0.5, rim: true, bias: 1 }),
      cap([n === 1 ? 14 : -6, 0, 33], [n === 1 ? 21 : 2, 0, 33.6], 1, GUN, P()),
      // where she was hit
      char([n === 1 ? -14 : 15, 6, 28], [9, 8, 4.4]),
      char([n === 1 ? 16 : -17, -12, 18], [6, 5, 8]),
      box([n === 1 ? -13 : 14, 5, 31], [1, 7, 1], ROCK, P(), { rot: rotZ(0.4) }),
    );
    for (const e of [-1, 1])
      decals.push({ at: [0, e * 15.9, 10], n: [0, e, 0], grid: words(`K-0${n}`), minFacing: 0.1 });
  }
  return { prims, decals };
}

function model(k: HangarPropKind): Model {
  switch (k) {
    case 'hangar_wall':
      return wall(false);
    case 'hangar_wall_lamp':
      return wall(true);
    case 'hangar_door':
      return door(0);
    case 'hangar_cut_l':
      return door(1);
    case 'hangar_cut_r':
      return door(-1);
    case 'boat_tail':
      return boat('tail');
    case 'boat_mid1':
      return boat('mid1');
    case 'boat_mid2':
      return boat('mid2');
    case 'boat_nose':
      return boat('nose');
    case 'loader':
      return {
        prims: [
          box([4, 0, 13], [15, 12, 8], HAZARD, P(), { round: 2, rim: true, hi: 2 }),
          box([15, 0, 24], [5, 11, 5], SUIT, P(), { round: 1.4, rim: true, bias: 1 }),
          // the cage
          ...(
            [
              [-9, 10],
              [-9, -10],
              [9, 10],
              [9, -10],
            ] as const
          ).map(([x, y]) => cap([x, y, 20], [x * 0.9, y * 0.9, 42], 1.3, GUN, P())),
          box([0, 0, 43], [10.4, 11, 1.4], HAZARD, P(), { round: 0.6, rim: true, hi: 2 }),
          box([-2, 0, 26], [4, 5, 5], CRATE, P(), { round: 1.4, bias: -1 }),
          // the mast to the forks, on the west side
          box([-17, 8, 23], [1.6, 1.6, 22], ROCK, P(), { round: 0.4, rim: true }),
          box([-17, -8, 23], [1.6, 1.6, 22], ROCK, P(), { round: 0.4, rim: true }),
          box([-17, 0, 43], [1.6, 9, 1.4], ROCK, P(), { round: 0.4 }),
          ...(
            [
              [-7, 12.4],
              [13, 12.4],
              [-7, -12.4],
              [13, -12.4],
            ] as const
          ).flatMap(([x, y]) => [
            box([x, y, 6.4], [6.4, 2.6, 6.4], GUN, P(), { round: 5.4 }),
            box([x, y + Math.sign(y) * 2.4, 6.4], [2.4, 0.6, 2.4], HAZARD, P(), {
              round: 2,
              hi: 1,
            }),
          ]),
          ell([0, 0, 47], [2.4, 2.4, 2.4], ORANGE, P(), { glow: 3 }),
        ],
        decals: [-1, 1].map((e) => ({
          at: [4, e * 12.1, 16] as V3,
          n: [0, e, 0] as V3,
          grid: STRIPE,
        })),
      };
    case 'loader_fork':
      return {
        prims: [
          box([10, 7, 3], [13, 1.8, 1], ROCK, P(), { round: 0.3, rim: true }),
          box([10, -7, 3], [13, 1.8, 1], ROCK, P(), { round: 0.3, rim: true }),
          box([-2, 0, 12.6], [13, 12, 8.4], CRATE, P(), { round: 0.8, rim: true }),
          box([-2, 0, 12.6], [13.4, 12.4, 1.4], GUN, P(), { round: 0.4, bias: 1 }),
          box([-9, 12.6, 16], [2, 0.6, 2], IVORY, P(), { round: 0.2 }),
        ],
        decals: [],
      };
    case 'hangar_crate':
      return {
        prims: [
          box([-10, 1, 9.4], [10.4, 10, 9.4], CRATE, P(), { round: 0.8, rim: true }),
          box([-10, 1, 9.4], [10.9, 10.5, 1.3], CRATE, P(), { round: 0.3, bias: -1 }),
          box([11, -1, 8], [9, 9, 8], HULL, P(), { round: 0.8, rim: true, bias: 1 }),
          box([11, -1, 12.6], [9.4, 9.4, 1.1], ORANGE, P(), { round: 0.3, hi: 3 }),
          box([12, -2, 18.4], [5, 4, 2.4], CRATE, P(), { round: 0.6, rim: true, rot: rotZ(0.3) }),
          box([-10, 11.4, 13], [2.6, 0.5, 2], IVORY, P(), { round: 0.2 }),
          box([-10, -9.4, 13], [2.6, 0.5, 2], IVORY, P(), { round: 0.2 }),
        ],
        decals: [],
      };
    case 'hangar_drums':
      return {
        prims: (
          [
            [-12, -3, ORANGE],
            [3, 4, FABRIC_DRUM],
            [14, -5, ORANGE],
          ] as const
        ).flatMap(([x, y, r]) => [
          ...drum(x, y, 11, 8, 11, r, P()),
          ...drum(x, y, 7.4, 8.5, 0.9, GUN, P()),
          ...drum(x, y, 15, 8.5, 0.9, GUN, P()),
        ]),
        decals: [],
      };
    case 'hangar_stack':
      return {
        prims: [
          box([-10, 0, 10], [10.4, 13, 10], CRATE, P(), { round: 0.8, rim: true }),
          box([11.4, 0, 10], [10, 13, 10], HULL, P(), { round: 0.8, rim: true, bias: 1 }),
          box([0, 0, 30], [15, 12.4, 9.6], CRATE, P(), { round: 0.8, rim: true }),
          box([2, 0, 45], [9, 9, 5], RUST, P(), { round: 0.8, rim: true, rot: rotZ(0.2) }),
          box([-10, 0, 10], [10.9, 13.5, 1.3], CRATE, P(), { round: 0.3, bias: -1 }),
          box([0, 0, 30], [15.5, 12.9, 1.3], GUN, P(), { round: 0.3, bias: 1 }),
          box([11.4, 0, 15], [10.4, 13.4, 1.1], ORANGE, P(), { round: 0.3, hi: 3 }),
        ],
        decals: [],
      };
    case 'hangar_gas':
      return {
        prims: [
          box([0, 0, 2], [17, 9, 2], GUN, P(), { round: 0.6, rim: true, bias: 1 }),
          ...[-11, -3.6, 3.8, 11.2].flatMap((x, i) => {
            const r = i % 2 ? GREEN : ALERT_CAN;
            return [
              box([x, 0, 15], [3.4, 3.4, 12], r, P(), { round: 3.2, rim: true, hi: 3 }),
              box([x, 0, 28.6], [1.2, 1.2, 1.8], ROCK, P(), { round: 0.6 }),
            ];
          }),
          box([0, 4.4, 20], [17, 0.8, 1], HAZARD, P(), { round: 0.3, hi: 1 }),
          box([0, -4.4, 20], [17, 0.8, 1], HAZARD, P(), { round: 0.3, hi: 1 }),
          box([-16.6, 0, 12], [1, 5, 11], GUN, P(), { round: 0.4, bias: 1 }),
          box([16.6, 0, 12], [1, 5, 11], GUN, P(), { round: 0.4, bias: 1 }),
          box([-11, 3.6, 17], [1.4, 0.4, 1.4], AMBER, P(), { glow: 2, round: 0.1 }),
        ],
        decals: [],
      };
  }
}
const FABRIC_DRUM = ROCK;
/** The bottles' red: rust body, never the bright alert tone (that is the interface's). */
const ALERT_CAN: Ramp = [RUST[0], ALERT[0], ALERT[0], ALERT[1]] as unknown as Ramp;

export function hangarPropModel(k: HangarPropKind): Model {
  resetParts();
  return model(k);
}
