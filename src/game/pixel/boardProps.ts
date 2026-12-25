/**
 * P2 board pieces: every cover object, walk-in building piece and biome cover of the battle board, sculpted as
 * primitives and pixelled through the rig (rig.ts) like the units, so they share the units' light, outline and
 * ramps. Heights follow the battle's TILE_Z (40 px a level): half cover about 20 px, full cover about 40 px, a
 * Marine's head 44 px.
 *
 * Two families:
 * - **Props** (crates, sandbags, vehicles, barrels, ...) are baked at the 4 camera rotations (`PROP_ROTATIONS`);
 *   a tile whose object runs along the other axis uses the next rotation.
 * - **Runs** (building walls, roofs, cliffs, hedges, fences, solid blocks) depend on which of the 4 neighbours
 *   continue the run: a 4-bit mask (1 = -y, 2 = +x, 4 = +y, 8 = -x, as art3d/shared.ts). They are baked once
 *   per mask; for a camera rotation the renderer rotates the mask instead (`rotateMask`). Where a run continues,
 *   the piece is clipped at the tile edge without an outline, so neighbouring tiles join seamlessly.
 *
 * World units are rig.ts's: a tile side is TILE_SIDE (45.25), 1 px of height is Z_PX units.
 */
import { PixelBuffer } from './buffer';
import {
  ACCENT,
  AMBER,
  ASPHALT,
  CONCRETE,
  CRATE,
  EMBER,
  FLASH,
  HULL,
  IVORY,
  ORANGE,
  SKIN,
  SOIL,
  FABRIC,
  GLASS,
  GRASS,
  GUN,
  HAZARD,
  KHAKI,
  LAMP,
  OLIVE,
  PAINT,
  PEARL,
  POUCH,
  RED,
  ROCK,
  RUST,
  TEAL,
  VIOLET,
  WOOD,
  type Ramp,
} from './palette';
import {
  I3,
  Z_PER_PX,
  mm,
  mv,
  renderPrims,
  rotX,
  rotY,
  rotZ,
  type Clip,
  type Decal,
  type M3,
  type Prim,
  type V3,
} from './rig';
import { TILE_SIDE, hash, propDecals, propPrims } from './tiles';
import { CALL_PROP_KINDS, callPropModel, type CallPropKind } from './boardCall';
import { HANGAR_PROP_KINDS, hangarPropModel, type HangarPropKind } from './boardHangar';
import { warPropModel, type WarPropKind } from './boardWar';
import type { Grid } from './buffer';

/** Half a tile side, in world units. */
const T = TILE_SIDE / 2;
/** World units per px of height. */
export const Z_PX = Z_PER_PX;

/** Building materials: the colony's prefabs or the Aegis's pearl halls. */
export type BuildMat = 'human' | 'aegis';

export const PROP_KINDS = [
  'sandbags',
  'crates',
  'barrier',
  'lowblocks',
  'car',
  'blockwall',
  'container',
  'container_b',
  'cratepile',
  'generator',
  'tank',
  'van',
  'truck',
  'barrels',
  'barrels_b',
  'bcrate',
  'btable',
  'boulders',
  'boulders_b',
  'outcrop',
  'bales',
  'pylon',
  'shards',
  'vent',
  'acunit',
] as const;
/**
 * P7 props, baked into their own sets (tileAtlas.ts): the Kindling crash site (the `wreck` set: the sheared wing and
 * debris as half cover, the burning engine pod, and the objective sprites the screens draw on the parcel's sockets:
 * the cockpit with the black-box socket, the cargo crate, the survivors' camp and a survivor waving or waiting) and
 * the Anvil range (the `range` set: hazard-striped barriers, blast walls, pop-up targets).
 */
export const WRECK_PROP_KINDS = [
  'wreck_wing',
  'wreck_debris',
  'wreck_pod',
  'wreck_cockpit',
  'cargo_crate',
  'survivor_camp',
  'survivor',
  'survivor_wave',
] as const;
export const RANGE_PROP_KINDS = ['range_barrier', 'range_wall', 'range_target'] as const;
/** M4e: the ground war's pieces (the `war` set): the drop pod, the Sabotage cores and charge, the Rescue pen (boardWar.ts). */
export { WAR_PROP_KINDS } from './boardWar';
/** M4k: the calls' pieces (the `calls` set, boardCall.ts). */
export { CALL_PROP_KINDS };
/** K3: the hangar deck's pieces (the `hangar` set, boardHangar.ts). */
export { HANGAR_PROP_KINDS };
const isHangarProp = (k: PropKind): k is HangarPropKind =>
  (HANGAR_PROP_KINDS as readonly string[]).includes(k);
const isCallProp = (k: PropKind): k is CallPropKind =>
  (CALL_PROP_KINDS as readonly string[]).includes(k);
export type PropKind =
  | (typeof PROP_KINDS)[number]
  | WarPropKind
  | CallPropKind
  | HangarPropKind
  | (typeof WRECK_PROP_KINDS)[number]
  | (typeof RANGE_PROP_KINDS)[number];

export const RUN_KINDS = [
  'h_wall',
  'h_window',
  'h_inner',
  'h_roof',
  'h_roofdoor',
  'a_wall',
  'a_window',
  'a_inner',
  'a_roof',
  'a_roofdoor',
  'block',
  'cliff',
  'hedge',
  'stonewall',
  'fence',
  'drystone',
  'vwall',
  'vlow',
  'wreck_hull',
] as const;
export type RunKind = (typeof RUN_KINDS)[number];

/** A finished piece: its pixels and the screen pixel of the tile centre at ground level inside them. */
export interface PieceSprite {
  buf: PixelBuffer;
  ax: number;
  ay: number;
}

// --- helpers -------------------------------------------------------------------------------------
function box(c: V3, s: V3, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'box', c, size: s, rot: I3, ramp, part, round: 0.8, ...x };
}
function ell(c: V3, s: V3, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'ell', c, size: s, rot: I3, ramp, part, ...x };
}
/** A vertical cylinder (a rounded box with round = radius reads as one at this size). */
function cyl(c: V3, r: number, hz: number, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return box(c, [r, r, hz], ramp, part, { round: r * 0.92, ...x });
}
/** A horizontal cylinder along x. */
function hcyl(c: V3, r: number, hx: number, ramp: Ramp, part: number, x: Partial<Prim> = {}): Prim {
  return { shape: 'cap', c, size: [r, hx, 0], rot: rotY(Math.PI / 2), ramp, part, ...x };
}
/** Height in px to world z. */
const z = (px: number): number => px * Z_PX;

function rotatePrims(prims: Prim[], r: M3): Prim[] {
  return prims.map((p) => ({ ...p, c: mv(r, p.c), rot: mm(r, p.rot) }));
}
function rotateDecals(decals: Decal[], r: M3): Decal[] {
  return decals.map((d) => ({ ...d, at: mv(r, d.at), n: mv(r, d.n) }));
}

const RW = 168;
const RH = 200;
const ROX = 84;
const ROY = 156;

/** Render primitives around a tile centre and crop to the opaque pixels (plus the anchor). */
function finish(prims: Prim[], decals: Decal[] = [], clip?: Clip): PieceSprite {
  // Tones are ramp indices: a fractional bias would index between two colours.
  const whole = prims.map((p) => (p.bias === undefined ? p : { ...p, bias: Math.round(p.bias) }));
  const full = renderPrims(whole, {
    w: RW,
    h: RH,
    ox: ROX,
    oy: ROY,
    decals,
    steps: 400,
    ...(clip ? { clip } : {}),
  });
  const b = full.bounds();
  if (!b) return { buf: new PixelBuffer(1, 1), ax: 0, ay: 0 };
  const w = b.x1 - b.x0 + 1;
  const h = b.y1 - b.y0 + 1;
  const buf = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) buf.set(x, y, full.get(b.x0 + x, b.y0 + y));
  return { buf, ax: ROX - b.x0, ay: ROY - b.y0 };
}

// --- hand-authored decals ------------------------------------------------------------------------
const G_STRIPE: Grid = {
  rows: ['ab', 'ba'],
  key: { a: HAZARD[1] as number, b: ASPHALT[1] as number },
};
const G_VENT: Grid = {
  rows: ['kkkk', 'k..k', 'kkkk', 'k..k', 'kkkk'],
  key: { k: GUN[1] as number },
};
const G_RIB: Grid = {
  rows: ['k', 'l', 'k', 'l', 'k', 'l', 'k'],
  key: { k: RUST[1] as number, l: RUST[3] as number },
};
const G_RIB_B: Grid = {
  rows: ['k', 'l', 'k', 'l', 'k', 'l', 'k'],
  key: { k: FABRIC[1] as number, l: FABRIC[3] as number },
};
const G_STENCIL: Grid = {
  rows: ['aaa.a.a', 'a...a.a', 'aaa.aaa', '..a...a', 'aaa...a'],
  key: { a: CONCRETE[5] as number },
};
const G_WINDOW_LIT: Grid = {
  rows: ['kkkk', 'kllk', 'kllk', 'kkkk'],
  key: { k: GUN[1] as number, l: LAMP[1] as number },
};
const G_SEAM: Grid = { rows: ['tt', 'tt'], key: { t: TEAL[2] as number } };
const G_CROSS: Grid = {
  rows: ['.k.', 'kkk', '.k.'],
  key: { k: CONCRETE[1] as number },
};

// --- props ---------------------------------------------------------------------------------------
function sandbags(): Prim[] {
  const out: Prim[] = [];
  let part = 1;
  for (let row = 0; row < 3; row++) {
    const n = row === 2 ? 3 : 4;
    const zc = 3.6 + row * 6.6;
    for (let i = 0; i < n; i++) {
      const x =
        -T + 6 + (i + (row % 2 ? 0.5 : 0)) * ((2 * T - 12) / (n - 0.5 + (row === 2 ? 1 : 0)));
      out.push(
        ell([x, (row % 2) * 1.2, zc], [7.2, 5.2, 3.8], row % 2 ? KHAKI : POUCH, part++, {
          bias: row % 2 ? 0 : 0,
        }),
      );
    }
  }
  return out;
}

function lowBlocks(): Prim[] {
  const out: Prim[] = [];
  for (let row = 0; row < 2; row++) {
    const n = row ? 2 : 3;
    const w = (2 * T - 4) / n;
    for (let i = 0; i < n; i++)
      out.push(
        box(
          [-T + 2 + w * (i + 0.5), 0, 5.6 + row * 11.2],
          [w / 2 - 0.6, 5, 5.4],
          CONCRETE,
          10 + row * 4 + i,
          {
            rim: true,
            round: 1,
            bias: (i + row) % 2 ? -0.4 : 0,
          },
        ),
      );
  }
  return out;
}

function car(): Prim[] {
  const L = 24;
  const W = 11;
  return [
    box([0, 0, 7], [L, W, 4.5], PAINT, 1, { round: 2.5, rim: true }),
    box([-3, 0, 14], [13, W - 1.5, 4], PAINT, 2, { round: 2.5, rim: true }),
    box([-3, 0, 14.5], [13.3, W - 1.2, 2.2], GLASS, 3, { round: 1, bias: 1 }),
    box([L - 1, 0, 6], [1.4, W - 2, 2], GUN, 4),
    ...[-15, 15].flatMap((x, i) => [
      hcyl([x, W - 1, 4.2], 4.2, 1.4, GUN, 5 + i, { rot: rotX(Math.PI / 2) }),
      hcyl([x, -W + 1, 4.2], 4.2, 1.4, GUN, 7 + i, { rot: rotX(Math.PI / 2) }),
    ]),
    box([L - 0.5, 6, 8], [0.8, 2, 1.2], LAMP, 9, { glow: 1 }),
    box([L - 0.5, -6, 8], [0.8, 2, 1.2], LAMP, 9, { glow: 1 }),
    box([4, 0, 11.6], [6, W + 0.2, 1.2], RUST, 10, { round: 0.4 }),
  ];
}

function blockWall(): Prim[] {
  const out: Prim[] = [];
  for (let row = 0; row < 4; row++) {
    const n = row % 2 ? 2 : 3;
    const w = (2 * T - 3) / n;
    for (let i = 0; i < n; i++)
      out.push(
        box(
          [-T + 1.5 + w * (i + 0.5), 0, 5.8 + row * 11.4],
          [w / 2 - 0.5, 7, 5.5],
          CONCRETE,
          10 + row * 3 + i,
          { rim: true, round: 1.1, bias: hash(row, i, 5) > 0.6 ? -1 : 0 },
        ),
      );
  }
  out.push({
    shape: 'ell',
    c: [T - 4, 0, 46],
    size: [10, 9, 8],
    rot: I3,
    ramp: CONCRETE,
    part: 0,
    cut: true,
  });
  out.push(box([-6, 7.3, 31], [5, 0.5, 1.2], HAZARD, 30, { round: 0.2, hi: 1 }));
  return out;
}

function container(blue: boolean): Prim[] {
  const r = blue ? FABRIC : RUST;
  const out: Prim[] = [
    box([0, 0, 24], [T + 6, 12.5, 23], r, 1, { round: 1, rim: true }),
    box([0, 0, 47.5], [T + 6.4, 12.9, 1.2], r, 2, { round: 0.6, bias: 1 }),
    box([0, 0, 1.2], [T + 6.4, 12.9, 1.2], GUN, 3, { round: 0.6 }),
    // Door end: locking bars.
    box([T + 6.2, -5, 24], [0.6, 0.6, 21], GUN, 4, { round: 0.3 }),
    box([T + 6.2, 5, 24], [0.6, 0.6, 21], GUN, 4, { round: 0.3 }),
  ];
  return out;
}
function containerDecals(blue: boolean): Decal[] {
  const g = blue ? G_RIB_B : G_RIB;
  const out: Decal[] = [];
  for (let i = -3; i <= 3; i++) out.push({ at: [i * 5.4, 12.6, 30], n: [0, 1, 0], grid: g });
  for (let i = -1; i <= 1; i++) out.push({ at: [i * 7, -12.6, 30], n: [0, -1, 0], grid: g });
  out.push({ at: [-T + 2, 12.6, 14], n: [0, 1, 0], grid: G_STENCIL });
  return out;
}

function cratePile(): Prim[] {
  const c = (
    x: number,
    y: number,
    zb: number,
    s: number,
    rz: number,
    part: number,
    bias = 0,
  ): Prim[] => [
    box([x, y, zb + s], [s, s, s], CRATE, part, { rot: rotZ(rz), round: 1, rim: true, bias }),
    box([x, y, zb + s], [s + 0.3, s + 0.3, 1.1], CRATE, part + 50, {
      rot: rotZ(rz),
      round: 0.5,
      bias: -1,
    }),
  ];
  return [
    ...c(-8, -7, 0, 10, 0.08, 1),
    ...c(10, -6, 0, 10, -0.1, 2, -0.4),
    ...c(-1, 11, 0, 9.5, 0.2, 3),
    ...c(-8, -6, 20, 9.4, -0.06, 4, 0.4),
    ...c(9, -5, 20, 8.6, 0.12, 5),
    box([0, 2, 41], [15, 12, 2], KHAKI, 6, { round: 1.6, rot: rotZ(0.1) }),
  ];
}

function generator(): Prim[] {
  return [
    box([0, 0, 1.6], [T, 11, 1.6], GUN, 1, { round: 0.5 }),
    box([0, 0, 21], [T - 1.5, 10, 18], OLIVE, 2, { round: 1.2, rim: true }),
    box([0, 0, 40], [T - 1.2, 10.3, 1.4], OLIVE, 3, { round: 0.6, bias: 1 }),
    cyl([-12, -3, 48], 1.8, 7, GUN, 4),
    box([12, 10.2, 22], [4, 0.5, 5], HAZARD, 5, { round: 0.3, hi: 1 }),
    box([T - 1, 5, 7], [3, 2.4, 5], RED, 6, { round: 0.8 }),
  ];
}
const generatorDecals = (): Decal[] => [
  { at: [-6, 10.2, 22], n: [0, 1, 0], grid: G_VENT },
  { at: [-12, 10.2, 22], n: [0, 1, 0], grid: G_VENT },
];

function tank(): Prim[] {
  return [
    box([-13, 0, 8], [3.5, 12, 8], CONCRETE, 1, { round: 1 }),
    box([13, 0, 8], [3.5, 12, 8], CONCRETE, 2, { round: 1 }),
    hcyl([0, 0, 25], 13, T, OLIVE, 3, { rim: true }),
    box([2, 0, 39], [4, 4, 1.6], GUN, 4, { round: 0.8 }),
    box([0, 12.8, 25], [5, 0.5, 2.5], HAZARD, 5, { round: 0.3, hi: 1 }),
  ];
}

function van(): Prim[] {
  const W = 12.5;
  return [
    box([0, 0, 5], [T + 2, W - 3, 2], GUN, 1, { round: 0.6 }),
    box([-4, 0, 22], [16, W, 15], RUST, 2, { round: 2, rim: true }),
    box([16, 0, 15], [7, W - 0.5, 9], RUST, 3, { round: 2.4, rim: true }),
    box([19, 0, 19], [3.5, W - 2, 4], GLASS, 4, { round: 1 }),
    box([-4, 0, 37.6], [15, W - 1.5, 1.2], ASPHALT, 5, { round: 0.6 }),
    ...[-12, 14].flatMap((x, i) => [
      hcyl([x, W - 1, 5], 5, 1.6, GUN, 6 + i, { rot: rotX(Math.PI / 2) }),
      hcyl([x, -W + 1, 5], 5, 1.6, GUN, 8 + i, { rot: rotX(Math.PI / 2) }),
    ]),
    { shape: 'ell', c: [-10, W, 30], size: [7, 3, 5], rot: I3, ramp: RUST, part: 0, cut: true },
  ];
}

function truck(): Prim[] {
  const W = 13;
  return [
    box([0, 0, 5], [T + 6, W - 3, 2.2], GUN, 1, { round: 0.6 }),
    box([-7, 0, 26], [19, W, 20], PAINT, 2, { round: 1.2, rim: true }),
    box([17, 0, 15], [7, W - 1, 11], CONCRETE, 3, { round: 2, rim: true }),
    box([21, 0, 20], [3, W - 2.5, 4], GLASS, 4, { round: 0.8 }),
    box([-7, 0, 23], [19.4, W + 0.3, 1.4], HAZARD, 5, { round: 0.3, hi: 1, lo: 1 }),
    ...[-18, -6, 17].flatMap((x, i) => [
      hcyl([x, W - 1, 5], 5, 1.6, GUN, 6 + i, { rot: rotX(Math.PI / 2) }),
      hcyl([x, -W + 1, 5], 5, 1.6, GUN, 9 + i, { rot: rotX(Math.PI / 2) }),
    ]),
  ];
}

function barrels(b: boolean): Prim[] {
  const ramps: Ramp[] = b ? [OLIVE, RED, CONCRETE, OLIVE] : [RED, OLIVE, RED, GUN];
  const spots: [number, number][] = [
    [-8, -8],
    [8, -7],
    [-7, 8],
    [8, 9],
  ];
  const out: Prim[] = [
    box([0, 0, 1.2], [T - 3, T - 3, 1.2], WOOD, 1, { round: 0.4, rot: rotZ(0.2) }),
  ];
  spots.forEach(([x, y], i) => {
    out.push(cyl([x, y, 13], 7, 11, ramps[i] as Ramp, 2 + i, { rim: true }));
    out.push(cyl([x, y, 24.4], 7.2, 0.8, GUN, 10 + i));
  });
  out.push(hcyl([0, 0, 31], 6.5, 10, b ? OLIVE : RED, 20, { rot: rotZ(0.5 + (b ? 1 : 0)) }));
  out.push(box([8, 15.2, 12], [3, 0.4, 3], HAZARD, 21, { round: 0.2, hi: 1 }));
  return out;
}
const barrelDecals = (): Decal[] => [{ at: [-7, 15, 14], n: [0, 1, 0], grid: G_STRIPE }];

function bcrate(): Prim[] {
  return [
    box([-7, -6, 9], [9, 9, 9], CRATE, 1, { rim: true, round: 1 }),
    box([-6, -5, 24], [6, 6, 6], CRATE, 2, { rim: true, round: 1, rot: rotZ(0.3) }),
    box([10, 9, 7], [7, 7, 7], CRATE, 3, { rim: true, round: 1, rot: rotZ(-0.2), bias: -0.5 }),
  ];
}
function btable(): Prim[] {
  const out: Prim[] = [box([0, 0, 18], [17, 10, 1.6], WOOD, 1, { round: 0.6, rim: true })];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) out.push(box([sx * 14, sy * 7, 8.5], [1.2, 1.2, 8.5], GUN, 2));
  out.push(box([-6, 0, 23], [5, 4, 3.5], CRATE, 3, { round: 0.6 }));
  out.push(box([7, 2, 21], [3, 2, 1.8], LAMP, 4, { glow: 2 }));
  return out;
}

function boulders(b: boolean): Prim[] {
  const out: Prim[] = [];
  const spots: [number, number, number, number][] = b
    ? [
        [-6, -2, 8, 10],
        [9, 6, 6, 7.5],
        [-9, 11, 4, 5],
      ]
    : [
        [2, 0, 8, 11],
        [-11, -6, 5, 7],
        [10, 10, 4, 5.5],
        [-6, 12, 3, 4],
      ];
  spots.forEach(([x, y, zc, r], i) => {
    const a = hash(i, 1, b ? 91 : 79) * Math.PI;
    out.push({
      shape: 'box',
      c: [x, y, zc],
      size: [r * (0.9 + hash(i, 4, 79) * 0.5), r * (0.65 + hash(i, 5, 79) * 0.3), r * 0.9],
      rot: mm(rotZ(a), mm(rotX((hash(i, 2, 79) - 0.5) * 1.1), rotY((hash(i, 3, 79) - 0.5) * 1.1))),
      ramp: ROCK,
      part: 30 + i,
      round: r * 0.12,
      rim: true,
    });
  });
  return out;
}

function bales(): Prim[] {
  return [
    {
      shape: 'cap',
      c: [-6, -4, 9.5],
      size: [9.5, 7, 0],
      rot: rotX(Math.PI / 2),
      ramp: KHAKI,
      part: 1,
      rim: true,
    },
    {
      shape: 'cap',
      c: [9, 7, 9.5],
      size: [9.5, 7, 0],
      rot: mm(rotZ(0.9), rotX(Math.PI / 2)),
      ramp: KHAKI,
      part: 2,
      rim: true,
    },
    box([-6, -4, 9.5], [1, 7.6, 9.8], WOOD, 3, { round: 0.3, rot: rotZ(0), bias: -1 }),
  ];
}

function shards(): Prim[] {
  const out: Prim[] = [];
  const spots: [number, number, number, number, number][] = [
    [-3, -2, 14, 4, 0.2],
    [8, 5, 10, 3.2, -0.35],
    [-10, 8, 8, 3, 0.45],
    [5, -11, 7, 2.6, -0.2],
  ];
  spots.forEach(([x, y, h, r, tilt], i) => {
    const rot = mm(rotZ(hash(i, 1, 33) * 3), rotX(tilt));
    out.push({
      shape: 'box',
      c: [x, y, h],
      size: [r, r * 0.7, h],
      rot,
      ramp: GLASS,
      part: 1 + i,
      round: 0.5,
      rim: true,
    });
    out.push({
      shape: 'box',
      c: [x, y, h * 1.9],
      size: [r * 0.6, r * 0.4, h * 0.18],
      rot,
      ramp: TEAL,
      part: 10 + i,
      glow: 2,
      round: 0.4,
    });
  });
  return out;
}

function vent(): Prim[] {
  return [
    cyl([-5, 3, 4], 3.2, 4, GUN, 1, { rim: true }),
    cyl([-5, 3, 8.6], 4, 0.7, GUN, 2),
    cyl([6, -5, 3], 2.6, 3, GUN, 3, { rim: true }),
  ];
}
function acunit(): Prim[] {
  return [
    box([0, 0, 5], [8, 6, 5], CONCRETE, 1, { rim: true, round: 0.8 }),
    cyl([3, 0, 10.4], 3.6, 0.5, GUN, 2),
  ];
}

function propModel(kind: PropKind): { prims: Prim[]; decals: Decal[] } {
  switch (kind) {
    case 'sandbags':
      return { prims: sandbags(), decals: [] };
    case 'crates':
      return { prims: propPrims('crates'), decals: [] };
    case 'barrier':
      return { prims: propPrims('barrier'), decals: [] };
    case 'lowblocks':
      return { prims: lowBlocks(), decals: [] };
    case 'car':
      return { prims: car(), decals: [] };
    case 'blockwall':
      return { prims: blockWall(), decals: [{ at: [8, 7.1, 18], n: [0, 1, 0], grid: G_CROSS }] };
    case 'container':
      return { prims: container(false), decals: containerDecals(false) };
    case 'container_b':
      return { prims: container(true), decals: containerDecals(true) };
    case 'cratepile':
      return { prims: cratePile(), decals: [] };
    case 'generator':
      return { prims: generator(), decals: generatorDecals() };
    case 'tank':
      return { prims: tank(), decals: [] };
    case 'van':
      return { prims: van(), decals: [] };
    case 'truck':
      return { prims: truck(), decals: [] };
    case 'barrels':
      return { prims: barrels(false), decals: barrelDecals() };
    case 'barrels_b':
      return { prims: barrels(true), decals: barrelDecals() };
    case 'bcrate':
      return { prims: bcrate(), decals: [] };
    case 'btable':
      return { prims: btable(), decals: [] };
    case 'boulders':
      return { prims: boulders(false), decals: [] };
    case 'boulders_b':
      return { prims: boulders(true), decals: [] };
    case 'outcrop':
      return { prims: propPrims('rocks'), decals: propDecals('rocks') };
    case 'bales':
      return { prims: bales(), decals: [] };
    case 'pylon':
      return { prims: propPrims('pylon'), decals: [] };
    case 'shards':
      return { prims: shards(), decals: [] };
    case 'vent':
      return { prims: vent(), decals: [] };
    case 'acunit':
      return { prims: acunit(), decals: [] };
    case 'wreck_wing':
      return { prims: wreckWing(), decals: [] };
    case 'wreck_debris':
      return { prims: wreckDebris(), decals: [] };
    case 'wreck_pod':
      return { prims: wreckPod(), decals: [] };
    case 'wreck_cockpit':
      return wreckCockpit();
    case 'cargo_crate':
      return cargoCrate();
    case 'survivor_camp':
      return { prims: survivorCamp(), decals: [] };
    case 'survivor':
      return { prims: survivor(false), decals: [] };
    case 'survivor_wave':
      return { prims: survivor(true), decals: [] };
    case 'range_barrier':
      return rangeBarrier();
    case 'range_wall':
      return rangeWall();
    case 'range_target':
      return rangeTarget();
    default:
      if (isHangarProp(kind)) return hangarPropModel(kind);
      return isCallProp(kind) ? callPropModel(kind) : warPropModel(kind);
  }
}

/** Rotations each prop is baked at (the camera's 4 quarter turns). */
export const PROP_ROTATIONS = 4;

/** A prop at camera rotation `rot` (0..3): the model turned a quarter turn per step, as iso.ts turns the grid. */
export function propPiece(kind: PropKind, rot: number): PieceSprite {
  const m = propModel(kind);
  const r = rotZ((((rot % 4) + 4) % 4) * (Math.PI / 2));
  return finish(rotatePrims(m.prims, r), rotateDecals(m.decals, r));
}

// --- runs ----------------------------------------------------------------------------------------
/** Sides of a tile: bit, outward normal, and which axis the side's wall runs along. */
const SIDES: { bit: number; n: V3; along: 'x' | 'y' }[] = [
  { bit: 1, n: [0, -1, 0], along: 'x' },
  { bit: 2, n: [1, 0, 0], along: 'y' },
  { bit: 4, n: [0, 1, 0], along: 'x' },
  { bit: 8, n: [-1, 0, 0], along: 'y' },
];

/** Rotate a run mask into the camera frame (one quarter turn per step, as iso.ts rotateVector). */
export function rotateMask(mask: number, rot: number): number {
  let m = mask & 15;
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
}

/** Clip planes on the sides where the run continues. */
function runClip(mask: number): Clip {
  const c: Clip = {};
  if (mask & 1) c.y0 = -T;
  if (mask & 2) c.x1 = T;
  if (mask & 4) c.y1 = T;
  if (mask & 8) c.x0 = -T;
  return c;
}

/** Extend a span on its continuing ends so the clip, not the solid's rounded end, makes the joint. */
function span(lo: number, hi: number, extLo: boolean, extHi: boolean): [number, number] {
  return [lo - (extLo ? 6 : 0), hi + (extHi ? 6 : 0)];
}

/** A slab along one side of the tile (outer wall), from z0 to z1 (world). */
function sideSlab(
  sd: (typeof SIDES)[number],
  mask: number,
  t: number,
  z0: number,
  z1: number,
  ramp: Ramp,
  part: number,
  x: Partial<Prim> = {},
  inset = 0,
): Prim {
  const off = T - t - inset;
  if (sd.along === 'x') {
    const [a, b] = span(-T, T, !!(mask & 8), !!(mask & 2));
    return box(
      [(a + b) / 2, sd.n[1] * off, (z0 + z1) / 2],
      [(b - a) / 2, t, (z1 - z0) / 2],
      ramp,
      part,
      x,
    );
  }
  const [a, b] = span(-T, T, !!(mask & 1), !!(mask & 4));
  return box(
    [sd.n[0] * off, (a + b) / 2, (z0 + z1) / 2],
    [t, (b - a) / 2, (z1 - z0) / 2],
    ramp,
    part,
    x,
  );
}

/**
 * The span of a straight run along one axis inside a tile: to the tile edge (and past it, for the clip) where the
 * run continues; a free end stops at the centre when the run turns there (a corner or a T), else near the edge.
 */
function lineSpan(mask: number, along: 'x' | 'y', inset: number, half = 0): [number, number] {
  const [lo, hi] = along === 'x' ? [8, 2] : [1, 4];
  const cross = along === 'x' ? mask & 5 : mask & 10;
  const free = cross ? -half : -T + inset;
  return [mask & lo ? -T - 6 : free, mask & hi ? T + 6 : -free];
}
function runAxes(mask: number): ('x' | 'y')[] {
  const out: ('x' | 'y')[] = [];
  if (mask & 10 || !(mask & 5)) out.push('x');
  if (mask & 5) out.push('y');
  return out;
}

/** Building palettes. */
function bmat(m: BuildMat): { wall: Ramp; base: Ramp; trim: Ramp; upper: Ramp; roof: Ramp } {
  return m === 'human'
    ? { wall: CONCRETE, base: ASPHALT, trim: CONCRETE, upper: PAINT, roof: ASPHALT }
    : { wall: PEARL, base: VIOLET, trim: PEARL, upper: VIOLET, roof: PEARL };
}

const LOW = z(22);
const EAVES = z(54);
const WALL_T = 2.8;

function buildingWall(
  mat: BuildMat,
  mask: number,
  window: boolean,
): { prims: Prim[]; decals: Decal[] } {
  const p = bmat(mat);
  const out: Prim[] = [];
  const decals: Decal[] = [];
  let part = 1;
  for (const sd of SIDES) {
    if (mask & sd.bit) continue;
    out.push(sideSlab(sd, mask, WALL_T, 0, LOW, p.wall, part++, { round: 0.5, rim: true }));
    out.push(
      sideSlab(sd, mask, WALL_T + 0.6, LOW - 1.2, LOW + 1.2, p.trim, part++, {
        round: 0.4,
        bias: 1,
      }),
    );
    out.push(sideSlab(sd, mask, WALL_T + 0.3, 0, 4.5, p.base, part++, { round: 0.3 }));
    if (window) {
      // An opening in the middle of the side, with a lighter sill.
      const along = sd.along === 'x' ? [1, 0, 0] : [0, 1, 0];
      const off = T - WALL_T;
      out.push({
        shape: 'box',
        c: [sd.n[0] * off, sd.n[1] * off, LOW + 1],
        size: [along[0] * 15 + (1 - along[0]) * 6, along[1] * 15 + (1 - along[1]) * 6, 7],
        rot: I3,
        ramp: p.wall,
        part: 0,
        cut: true,
      });
      out.push(
        box(
          [sd.n[0] * off, sd.n[1] * off, LOW - 6.4],
          [
            along[0] * 15 + (1 - along[0]) * (WALL_T + 0.8),
            along[1] * 15 + (1 - along[1]) * (WALL_T + 0.8),
            0.9,
          ],
          p.trim,
          part++,
          { round: 0.3, bias: 1 },
        ),
      );
    }
    if (mat === 'aegis')
      decals.push({ at: [sd.n[0] * T, sd.n[1] * T, 6], n: sd.n, grid: G_SEAM, minFacing: 0.1 });
  }
  return { prims: out, decals };
}

function innerWall(mat: BuildMat, mask: number): Prim[] {
  const p = bmat(mat);
  const t = 2.2;
  const x0 = mask & 8 ? -T - 6 : -t;
  const x1 = mask & 2 ? T + 6 : t;
  const out: Prim[] = [
    box([(x0 + x1) / 2, 0, LOW / 2], [(x1 - x0) / 2, t, LOW / 2], p.wall, 1, {
      round: 0.5,
      rim: true,
    }),
    box([(x0 + x1) / 2, 0, LOW], [(x1 - x0) / 2 + 0.4, t + 0.5, 1.1], p.trim, 2, {
      round: 0.4,
      bias: 1,
    }),
  ];
  if (mask & 1) {
    out.push(
      box([0, (-T - 6 - t) / 2, LOW / 2], [t, (T + 6 - t) / 2, LOW / 2], p.wall, 3, {
        round: 0.5,
        rim: true,
      }),
    );
    out.push(
      box([0, (-T - 6 - t) / 2, LOW], [t + 0.5, (T + 6 - t) / 2, 1.1], p.trim, 4, {
        round: 0.4,
        bias: 1,
      }),
    );
  }
  if (mask & 4) {
    out.push(
      box([0, (T + 6 + t) / 2, LOW / 2], [t, (T + 6 - t) / 2, LOW / 2], p.wall, 5, {
        round: 0.5,
        rim: true,
      }),
    );
    out.push(
      box([0, (T + 6 + t) / 2, LOW], [t + 0.5, (T + 6 - t) / 2, 1.1], p.trim, 6, {
        round: 0.4,
        bias: 1,
      }),
    );
  }
  return out;
}

function roof(mat: BuildMat, mask: number, doorway: boolean): { prims: Prim[]; decals: Decal[] } {
  const p = bmat(mat);
  const out: Prim[] = [];
  const decals: Decal[] = [];
  let part = 1;
  if (!doorway)
    for (const sd of SIDES) {
      if (mask & sd.bit) continue;
      out.push(
        sideSlab(sd, mask, WALL_T, LOW + 1.3, EAVES, p.upper, part++, { round: 0.4, rim: true }),
      );
      if (mat === 'human')
        decals.push({
          at: [sd.n[0] * (T - 0.2), sd.n[1] * (T - 0.2), (LOW + EAVES) / 2 + 2],
          n: sd.n,
          grid: G_WINDOW_LIT,
        });
      else
        decals.push({
          at: [sd.n[0] * (T - 0.2), sd.n[1] * (T - 0.2), EAVES - 5],
          n: sd.n,
          grid: G_SEAM,
          minFacing: 0.1,
        });
    }
  // The slab: over the whole tile, overhanging the outer sides a little.
  const ov = 1.5;
  const [x0, x1] = span(
    -T - (mask & 8 ? 0 : ov),
    T + (mask & 2 ? 0 : ov),
    !!(mask & 8),
    !!(mask & 2),
  );
  const [y0, y1] = span(
    -T - (mask & 1 ? 0 : ov),
    T + (mask & 4 ? 0 : ov),
    !!(mask & 1),
    !!(mask & 4),
  );
  out.push(
    box(
      [(x0 + x1) / 2, (y0 + y1) / 2, EAVES + 1.6],
      [(x1 - x0) / 2, (y1 - y0) / 2, 1.6],
      p.roof,
      part++,
      { round: 0.4 },
    ),
  );
  for (const sd of SIDES) {
    if (mask & sd.bit) continue;
    out.push(
      sideSlab(
        sd,
        mask,
        1.5,
        EAVES + 2,
        EAVES + 6.5,
        p.trim,
        part++,
        { round: 0.4, rim: true },
        -ov,
      ),
    );
  }
  return { prims: out, decals };
}

/** A solid block of full cover outside buildings: a prefab module mass, joined over its whole run. */
function block(mask: number): { prims: Prim[]; decals: Decal[] } {
  const H = z(44);
  const [x0, x1] = span(-T + 1, T - 1, !!(mask & 8), !!(mask & 2));
  const [y0, y1] = span(-T + 1, T - 1, !!(mask & 1), !!(mask & 4));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const prims: Prim[] = [
    box([cx, cy, H / 2], [(x1 - x0) / 2, (y1 - y0) / 2, H / 2], RUST, 1, { round: 0.6, rim: true }),
    box([cx, cy, H + 1], [(x1 - x0) / 2 + 0.4, (y1 - y0) / 2 + 0.4, 1.4], ASPHALT, 2, {
      round: 0.4,
      bias: 1,
    }),
    box([cx, cy, 2], [(x1 - x0) / 2 + 0.3, (y1 - y0) / 2 + 0.3, 2], GUN, 3, { round: 0.3 }),
  ];
  const decals: Decal[] = [];
  for (const sd of SIDES) {
    if (mask & sd.bit) continue;
    for (let i = -3; i <= 3; i++) {
      const a = i * 6;
      const at: V3 =
        sd.along === 'x' ? [a, sd.n[1] * (T - 1), H * 0.55] : [sd.n[0] * (T - 1), a, H * 0.55];
      decals.push({ at, n: sd.n, grid: G_RIB });
    }
  }
  return { prims, decals };
}

/** Canyon cliff: a rock wall of tilted, faceted slabs that runs on with its neighbours. */
function cliff(mask: number, variant: number): Prim[] {
  const H = z(46);
  const out: Prim[] = [];
  const [x0, x1] = span(-T + 5, T - 5, !!(mask & 8), !!(mask & 2));
  const [y0, y1] = span(-T + 5, T - 5, !!(mask & 1), !!(mask & 4));
  out.push(
    box([(x0 + x1) / 2, (y0 + y1) / 2, H * 0.3], [(x1 - x0) / 2, (y1 - y0) / 2, H * 0.3], ROCK, 1, {
      round: 4,
      bias: -1,
    }),
  );
  const n = 9;
  for (let i = 0; i < n; i++) {
    const s = 7 + variant * 13 + i * 3;
    const px = x0 + 2 + hash(i, 1, s) * (x1 - x0 - 4);
    const py = y0 + 2 + hash(i, 2, s) * (y1 - y0 - 4);
    const r = 8 + hash(i, 3, s) * 6;
    const top = H * (0.55 + hash(i, 4, s) * 0.45);
    out.push({
      shape: 'box',
      c: [px, py, top - r],
      size: [r, r * 0.85, r * 1.1],
      rot: mm(
        rotZ(hash(i, 5, s) * 3),
        mm(rotX((hash(i, 6, s) - 0.5) * 0.9), rotY((hash(i, 7, s) - 0.5) * 0.9)),
      ),
      ramp: ROCK,
      part: 2 + i,
      round: 1,
      rim: true,
      bias: hash(i, 8, s) > 0.7 ? 1 : 0,
    });
  }
  return out;
}

/** Farm hedge: clumped leafy masses on a woody base. */
function hedge(mask: number, variant: number): Prim[] {
  const H = z(40);
  const [x0, x1] = span(-T + 4, T - 4, !!(mask & 8), !!(mask & 2));
  const [y0, y1] = span(-T + 4, T - 4, !!(mask & 1), !!(mask & 4));
  const out: Prim[] = [
    box(
      [(x0 + x1) / 2, (y0 + y1) / 2, H * 0.32],
      [(x1 - x0) / 2, (y1 - y0) / 2, H * 0.32],
      GRASS,
      1,
      { round: 6, bias: -1 },
    ),
  ];
  for (let i = 0; i < 11; i++) {
    const s = 41 + variant * 7;
    const px = x0 + 3 + hash(i, 1, s) * (x1 - x0 - 6);
    const py = y0 + 3 + hash(i, 2, s) * (y1 - y0 - 6);
    const r = 7 + hash(i, 3, s) * 5;
    out.push(
      ell([px, py, H * 0.5 + hash(i, 4, s) * 12], [r, r, r * 0.9], GRASS, 2 + (i % 3), {
        rim: true,
      }),
    );
  }
  return out;
}

/** A dry-stone field wall (farmland full cover): courses of rough stones with a capping row. */
function stoneWall(mask: number, low: boolean): Prim[] {
  const H = z(low ? 20 : 40);
  const t = low ? 5.5 : 6.5;
  const out: Prim[] = [];
  let part = 1;
  const runs = runAxes(mask).map((along) => {
    const [a, b] = lineSpan(mask, along, 6, t);
    return { along, a, b };
  });
  for (const r of runs) {
    const len = r.b - r.a;
    const courses = low ? 2 : 4;
    for (let c = 0; c < courses; c++) {
      const n = 4 + (c % 2);
      const w = len / n;
      for (let i = 0; i < n; i++) {
        const along = r.a + w * (i + 0.5) + (c % 2 ? w / 4 : 0);
        const zc = (H / courses) * (c + 0.5);
        const hz = H / courses / 2;
        const jit = hash(i, c, part) - 0.5;
        const ctr: V3 = r.along === 'x' ? [along, jit * 1.2, zc] : [jit * 1.2, along, zc];
        const sz: V3 =
          r.along === 'x' ? [w / 2 - 0.3, t - c * 0.4, hz] : [t - c * 0.4, w / 2 - 0.3, hz];
        out.push(
          box(ctr, sz, ROCK, part++, {
            round: 1.6,
            rim: true,
            bias: jit > 0.25 ? 0.6 : jit < -0.3 ? -0.6 : 0,
          }),
        );
      }
    }
  }
  return out;
}

/** A post-and-rail wooden fence (farmland half cover). */
function fence(mask: number): Prim[] {
  const H = z(20);
  const out: Prim[] = [];
  let part = 1;
  for (const along of runAxes(mask)) {
    const [a, b] = lineSpan(mask, along, 3, 2);
    for (const k of [-T + 4, 0, T - 4].filter((k) => k >= a - 0.1 && k <= b + 0.1)) {
      const c: V3 = along === 'x' ? [k, 0, H / 2 + 1] : [0, k, H / 2 + 1];
      out.push(box(c, [1.8, 1.8, H / 2 + 1], WOOD, part++, { round: 0.5, rim: true }));
    }
    for (const zr of [H * 0.45, H * 0.85]) {
      const c: V3 = along === 'x' ? [(a + b) / 2, 0.6, zr] : [0.6, (a + b) / 2, zr];
      const s: V3 = along === 'x' ? [(b - a) / 2, 0.9, 1.5] : [0.9, (b - a) / 2, 1.5];
      out.push(box(c, s, WOOD, part++, { round: 0.4, bias: 1 }));
    }
  }
  return out;
}

/** Vael wall: a pearl slab with a violet foot and a teal seam, smooth and seamless along its run. */
function vaelWall(mask: number, low: boolean): { prims: Prim[]; decals: Decal[] } {
  const H = z(low ? 20 : 46);
  const t = low ? 5 : 6;
  const out: Prim[] = [];
  const decals: Decal[] = [];
  let part = 1;
  for (const along of runAxes(mask)) {
    const [a, b] = lineSpan(mask, along, 4, t);
    const c = (a + b) / 2;
    const L = (b - a) / 2;
    const ctr = (zc: number): V3 => (along === 'x' ? [c, 0, zc] : [0, c, zc]);
    const sz = (w: number, hz: number): V3 => (along === 'x' ? [L, w, hz] : [w, L, hz]);
    out.push(box(ctr(H / 2), sz(t, H / 2), PEARL, part++, { round: 2.2, rim: true }));
    out.push(box(ctr(3), sz(t + 1.2, 3), VIOLET, part++, { round: 1 }));
    out.push(box(ctr(H * 0.62), sz(t + 0.25, 0.9), TEAL, part++, { glow: 2, round: 0.3 }));
    if (!low)
      out.push(box(ctr(H + 1.5), sz(t - 1.5, 1.6), VIOLET, part++, { round: 0.8, bias: 1 }));
  }
  return { prims: out, decals };
}

/** A run piece for a mask (0..15) in the camera frame of rotation 0. `variant` varies natural runs. */
export function runPiece(kind: RunKind, mask: number, variant = 0): PieceSprite {
  const clip = runClip(mask);
  switch (kind) {
    case 'h_wall':
    case 'a_wall':
    case 'h_window':
    case 'a_window': {
      const m = buildingWall(
        kind.startsWith('h') ? 'human' : 'aegis',
        mask,
        kind.endsWith('window'),
      );
      return finish(m.prims, m.decals, clip);
    }
    case 'h_inner':
    case 'a_inner':
      return finish(innerWall(kind.startsWith('h') ? 'human' : 'aegis', mask), [], clip);
    case 'h_roof':
    case 'a_roof':
    case 'h_roofdoor':
    case 'a_roofdoor': {
      const m = roof(kind.startsWith('h') ? 'human' : 'aegis', mask, kind.endsWith('door'));
      return finish(m.prims, m.decals, clip);
    }
    case 'block': {
      const m = block(mask);
      return finish(m.prims, m.decals, clip);
    }
    case 'cliff':
      return finish(cliff(mask, variant), [], clip);
    case 'hedge':
      return finish(hedge(mask, variant), [], clip);
    case 'stonewall':
      return finish(stoneWall(mask, false), [], clip);
    case 'drystone':
      return finish(stoneWall(mask, true), [], clip);
    case 'fence':
      return finish(fence(mask), [], clip);
    case 'vwall':
    case 'vlow': {
      const m = vaelWall(mask, kind === 'vlow');
      return finish(m.prims, m.decals, clip);
    }
    case 'wreck_hull': {
      const m = wreckHull(mask, variant);
      return finish(m.prims, m.decals, clip);
    }
  }
}

/**
 * Variants baked per mask for the natural runs (rock and leaves vary along a cliff or a hedge); the wreck's hull has
 * plain plate, a walk-in tear and a hazard band.
 */
export function runVariants(kind: RunKind): number {
  if (kind === 'wreck_hull') return 3;
  return kind === 'cliff' || kind === 'hedge' ? 2 : 1;
}

// --- P7: the Kindling crash site ------------------------------------------------------------------------------
/** The Kindling's gunmetal plate (the Ember's PLATE: ROCK). */
const KPLATE = ROCK;

/**
 * The broken hull, a full-cover run: a gunmetal slab buckled at the top that joins its hull neighbours, rounded where
 * the hull ends. Variant 1 tears a walk-in gash in a free side (dark interior, a bent frame); variant 2 carries the
 * hazard band behind the nose.
 */
function wreckHull(mask: number, variant: number): { prims: Prim[]; decals: Decal[] } {
  const H = z(32);
  const [x0, x1] = span(-T + 3, T - 3, !!(mask & 8), !!(mask & 2));
  const [y0, y1] = span(-T + 3, T - 3, !!(mask & 1), !!(mask & 4));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const prims: Prim[] = [
    box([cx, cy, H / 2], [(x1 - x0) / 2, (y1 - y0) / 2, H / 2], KPLATE, 1, { round: 9, rim: true }),
    // soot streaked up the flank from the belly
    box([cx, cy, H * 0.22], [(x1 - x0) / 2 + 0.3, (y1 - y0) / 2 + 0.3, H * 0.22], HULL, 9, {
      round: 6,
      lo: 2,
      hi: 4,
    }),
    // the belly ploughed into the dirt
    box([cx, cy, 2], [(x1 - x0) / 2 + 1, (y1 - y0) / 2 + 1, 3], SOIL, 2, { round: 2, bias: -1 }),
  ];
  // buckled plates on the top
  for (let i = 0; i < 3; i++) {
    const px = -T * 0.6 + hash(i, mask, 51) * T * 1.2;
    const py = -T * 0.6 + hash(i, mask, 52) * T * 1.2;
    prims.push(
      box([px, py, H + 0.5], [5 + hash(i, 3, 53) * 4, 4 + hash(i, 4, 53) * 3, 1.2], KPLATE, 3 + i, {
        round: 0.4,
        rot: mm(rotZ(hash(i, 5, 53) * 3), rotX((hash(i, 6, 53) - 0.5) * 0.5)),
        rim: true,
        bias: i === 1 ? -1 : 0,
      }),
    );
  }
  const decals: Decal[] = [];
  const free = SIDES.filter((sd) => !(mask & sd.bit));
  if (variant === 1 && free.length) {
    // the tear: a dark gash through a free side, a bent frame across it
    const sd = free.find((f) => f.n[1] > 0 || f.n[0] > 0) ?? (free[0] as (typeof SIDES)[number]);
    const at: V3 = [sd.n[0] * (T - 3), sd.n[1] * (T - 3), H * 0.42];
    prims.push(
      ell(at, [sd.along === 'x' ? 10 : 7, sd.along === 'x' ? 7 : 10, 12], KPLATE, 0, { cut: true }),
    );
    const inner: V3 = [sd.n[0] * (T - 9), sd.n[1] * (T - 9), H * 0.4];
    prims.push(
      box(inner, [sd.along === 'x' ? 9 : 1, sd.along === 'x' ? 1 : 9, 10], HULL, 20, { bias: -2 }),
    );
    prims.push(
      box([at[0], at[1], H * 0.5], sd.along === 'x' ? [9, 0.8, 0.8] : [0.8, 9, 0.8], KPLATE, 21, {
        rot: sd.along === 'x' ? rotY(0.4) : rotX(0.4),
      }),
    );
  }
  if (variant === 2)
    for (const sd of free)
      decals.push({
        at: [sd.n[0] * (T - 3), sd.n[1] * (T - 3), H * 0.55],
        n: sd.n,
        grid: G_HBAND,
      });
  // plate seams on the free sides
  for (const sd of free)
    for (const a of [-12, 4]) {
      const at: V3 =
        sd.along === 'x' ? [a, sd.n[1] * (T - 3), H * 0.5] : [sd.n[0] * (T - 3), a, H * 0.5];
      decals.push({ at, n: sd.n, grid: G_KSEAM });
    }
  return { prims, decals };
}

const G_HBAND: Grid = {
  rows: ['abab', 'baba', 'abab', 'baba'],
  key: { a: ORANGE[3] as number, b: ASPHALT[1] as number },
};
const G_KSEAM: Grid = { rows: ['a', 'a', 'a', 'a', 'a', 'a'], key: { a: ROCK[1] as number } };

/** The sheared wing lying tilted in the dirt, its down-turned tip in the air (half cover). */
function wreckWing(): Prim[] {
  return [
    box([0, 0, 9], [18, 11, 1.4], KPLATE, 1, {
      round: 0.6,
      rot: mm(rotZ(0.5), rotX(0.42)),
      rim: true,
    }),
    box([-12, 9, 18], [5, 1, 5], KPLATE, 2, { round: 0.4, rot: rotZ(0.5), rim: true }),
    box([-10, 10.5, 22], [1.6, 0.6, 0.8], ACCENT, 3, { glow: 2, round: 0 }),
    box([12, -8, 3], [5, 4, 1], KPLATE, 4, { round: 0.3, rot: rotZ(1.1), bias: -1 }),
    ell([0, -8, 1.5], [12, 5, 3], SOIL, 5, { rim: true }),
  ];
}

/** Debris: torn plates, a spar and a heap of earth (half cover). */
function wreckDebris(): Prim[] {
  const out: Prim[] = [ell([2, 2, 3], [14, 10, 5], SOIL, 1, { rim: true })];
  for (let i = 0; i < 5; i++)
    out.push(
      box(
        [-12 + hash(i, 1, 61) * 24, -12 + hash(i, 2, 61) * 24, 5 + hash(i, 3, 61) * 8],
        [3 + hash(i, 4, 61) * 5, 2.5 + hash(i, 5, 61) * 3, 0.8],
        KPLATE,
        2 + i,
        {
          round: 0.3,
          rot: mm(rotZ(hash(i, 6, 61) * 3), rotX((hash(i, 7, 61) - 0.5) * 1.6)),
          rim: true,
        },
      ),
    );
  out.push(box([4, -4, 12], [12, 1, 1], GUN, 10, { round: 0.5, rot: mm(rotZ(0.7), rotY(-0.5)) }));
  return out;
}

/** The engine pod thrown clear of the hull, burning (it sits on the parcel's fire hazard). */
function wreckPod(): Prim[] {
  return [
    hcyl([0, 0, 9], 8, 13, GUN, 1, { rot: mm(rotZ(0.6), rotY(Math.PI / 2 + 0.2)), rim: true }),
    ell([-8, -6, 8], [3, 5, 5], ACCENT, 2, { glow: 0 }),
    ell([4, 3, 17], [7, 6, 8], FLASH, 3, { glow: 2 }),
    ell([3, 2, 26], [4, 4, 6], FLASH, 4, { glow: 3 }),
    ell([6, 4, 36], [6, 5, 4], ROCK, 5, { bias: -1 }),
    ell([9, 6, 44], [5, 4, 3], ROCK, 6),
  ];
}

/** The cockpit: the Kindling's nose ploughed in, the bridge glass shattered, the black box's socket glowing amber. */
function wreckCockpit(): { prims: Prim[]; decals: Decal[] } {
  const r = rotY(0.35);
  return {
    prims: [
      ell([0, 0, 2], [16, 13, 4], SOIL, 1, { rim: true }),
      box([0, 0, 11], [12, 10, 8], KPLATE, 2, { round: 5, rot: r, rim: true }),
      box([-4, 0, 19], [6, 7, 2.6], KPLATE, 3, { round: 1, rot: r, rim: true }),
      box([2, 0, 19.5], [1, 6.4, 1.2], HULL, 4, { round: 0, rot: r }),
      box([-8, 0, 13], [1.2, 10.4, 3], ORANGE, 5, { round: 0.4, lo: 2, hi: 3, rot: r }),
      box([-6, 10.3, 13], [3, 0.8, 3], AMBER, 6, { glow: 2, round: 0 }),
      box([-6, 10.2, 13], [4, 0.6, 4], HULL, 7, { round: 0, bias: -1 }),
    ],
    decals: [],
  };
}

const G_CARGO: Grid = {
  rows: ['a.a.a.a', '.......', 'bbbbbbb'],
  key: { a: IVORY[4] as number, b: HAZARD[1] as number },
};

/** The cargo crate: a UTSC load crate, strapped, hazard-banded, a handle bar to carry it by. */
function cargoCrate(): { prims: Prim[]; decals: Decal[] } {
  return {
    prims: [
      box([0, 0, 8], [10, 7, 8], CRATE, 1, { round: 1, rim: true }),
      box([0, 0, 8.2], [10.3, 7.3, 1.2], HAZARD, 2, { round: 0.4, hi: 1 }),
      box([-5, 0, 8], [0.8, 7.4, 8.2], GUN, 3, { round: 0.2 }),
      box([5, 0, 8], [0.8, 7.4, 8.2], GUN, 3, { round: 0.2 }),
      box([0, 0, 17], [6, 1, 0.8], GUN, 4, { round: 0.4 }),
      box([8, 6, 11], [1, 1, 1], AMBER, 5, { glow: 1, round: 0 }),
    ],
    decals: [{ at: [0, 7.1, 12], n: [0, 1, 0], grid: G_CARGO }],
  };
}

/** The survivors' camp: a tarp lean-to on a strut, crates and a small stove. */
function survivorCamp(): Prim[] {
  return [
    box([0, -2, 10], [14, 0.8, 10], POUCH, 1, { round: 0.4, rot: rotX(0.75), rim: true }),
    box([0, 6, 6], [0.8, 0.8, 6], GUN, 2),
    box([-9, 9, 4], [4, 3.5, 4], CRATE, 3, { rim: true }),
    box([10, 10, 3], [3, 3, 3], CRATE, 4, { rim: true, rot: rotZ(0.4) }),
    box([2, 12, 1.2], [2, 2, 1.2], EMBER, 5, { glow: 2, round: 0.6 }),
    box([2, 12, 3.4], [1.2, 1.2, 1.2], FLASH, 6, { glow: 3, round: 0.5 }),
  ];
}

/**
 * A survivor of the wreck: a Kindling crew member in a blue-grey flight suit with an orange collar and arm bands, bare
 * headed, waiting (arms down) or waving (right arm up). About 40 px tall, a little shorter than a Marine.
 */
function survivor(wave: boolean): Prim[] {
  const suit = FABRIC;
  const out: Prim[] = [
    // legs and boots
    box([0, 2.4, 7], [1.9, 1.9, 7], suit, 1, { round: 1.6 }),
    box([0, -2.4, 7], [1.9, 1.9, 7], suit, 2, { round: 1.6 }),
    box([0.6, 2.4, 1], [2.6, 2, 1], GUN, 3, { round: 0.6 }),
    box([0.6, -2.4, 1], [2.6, 2, 1], GUN, 3, { round: 0.6 }),
    // torso, collar, belt
    box([0, 0, 20], [2.6, 4.6, 6.4], suit, 4, { round: 2, rim: true }),
    box([0, 0, 26.6], [2.4, 3.6, 0.9], ORANGE, 5, { round: 0.6, lo: 2, hi: 3 }),
    box([0, 0, 14.2], [2.8, 4.8, 0.8], GUN, 6, { round: 0.4 }),
    // head
    ell([0, 0, 30.5], [2.6, 2.4, 3], SKIN, 7, { rim: true }),
    ell([-0.6, 0, 32.2], [2.5, 2.5, 1.6], WOOD, 8),
    // left arm down
    box([0, -5.6, 19], [1.4, 1.4, 6], suit, 9, { round: 1.2 }),
    box([0, -5.6, 17], [1.5, 1.5, 0.8], ORANGE, 10, { round: 0.5, lo: 2, hi: 3 }),
  ];
  if (wave)
    out.push(
      box([0, 6.4, 30], [1.4, 1.4, 6], suit, 11, { round: 1.2, rot: rotX(-0.35) }),
      ell([0, 7.6, 36.5], [1.2, 1.2, 1.2], SKIN, 12),
    );
  else out.push(box([0, 5.6, 19], [1.4, 1.4, 6], suit, 11, { round: 1.2 }));
  return out;
}

// --- P7: the Anvil range ----------------------------------------------------------------------------------------
const G_CHEVRON: Grid = {
  rows: ['aab', 'abb', 'bba', 'baa'],
  key: { a: HAZARD[2] as number, b: ASPHALT[0] as number },
};

/** A range barrier: a low concrete jersey barrier painted in hazard chevrons (half cover). */
function rangeBarrier(): { prims: Prim[]; decals: Decal[] } {
  const prims: Prim[] = [
    box([0, 0, 4], [T - 1, 6, 4], CONCRETE, 1, { round: 1, rim: true }),
    box([0, 0, 13], [T - 1.5, 3.4, 6], CONCRETE, 2, { round: 1.4, rim: true }),
    box([0, 0, 19.2], [T - 1.4, 3.6, 0.9], HAZARD, 3, { round: 0.4, lo: 1, hi: 2 }),
  ];
  const decals: Decal[] = [];
  for (let i = -3; i <= 3; i++) {
    decals.push({ at: [i * 5.6, 3.5, 12], n: [0, 1, 0], grid: G_CHEVRON });
    decals.push({ at: [i * 5.6, -3.5, 12], n: [0, -1, 0], grid: G_CHEVRON });
  }
  return { prims, decals };
}

const G_RANGE_NUM: Grid = {
  rows: ['aaa.a', '..a.a', 'aaa.a', 'a...a', 'aaa.a'],
  key: { a: IVORY[5] as number },
};

/** A blast wall: tall poured panels with a hazard cap, a lane number and a lamp on a bracket (full cover). */
function rangeWall(): { prims: Prim[]; decals: Decal[] } {
  const prims: Prim[] = [];
  for (let i = 0; i < 2; i++)
    prims.push(
      box([-T / 2 + i * T, 0, 21], [T / 2 - 0.6, 5, 21], CONCRETE, 1 + i, {
        round: 0.8,
        rim: true,
        bias: i ? -0.4 : 0,
      }),
    );
  prims.push(box([0, 0, 43], [T - 0.4, 5.4, 1.4], HAZARD, 3, { round: 0.4, lo: 1, hi: 2 }));
  prims.push(box([0, 0, 1.5], [T, 6.4, 1.5], ASPHALT, 4, { round: 0.4 }));
  prims.push(box([T - 6, 6, 36], [1, 1.6, 1], GUN, 5));
  prims.push(box([T - 6, 7.4, 35], [1.4, 0.6, 1], LAMP, 6, { glow: 2 }));
  return {
    prims,
    decals: [
      { at: [-8, 5.1, 26], n: [0, 1, 0], grid: G_RANGE_NUM },
      { at: [8, 5.1, 12], n: [0, 1, 0], grid: G_STRIPE },
    ],
  };
}

const G_TARGET: Grid = {
  rows: ['..aaa..', '.abbba.', 'abaaaba', 'abacaba', 'abaaaba', '.abbba.', '..aaa..'],
  key: { a: IVORY[4] as number, b: RED[3] as number, c: RED[4] as number },
};

/** A pop-up target: a steel silhouette plate on a sprung arm over a sandbagged base (destructible). */
function rangeTarget(): { prims: Prim[]; decals: Decal[] } {
  return {
    prims: [
      ell([0, 0, 3], [10, 8, 3.6], KHAKI, 1, { rim: true }),
      box([0, 0, 8], [6, 4, 2.4], GUN, 2, { round: 0.8 }),
      box([0, 0, 14], [0.8, 0.8, 5], GUN, 3),
      box([0, 0, 25], [6, 0.8, 8], HAZARD, 4, { round: 1.8, rim: true }),
      ell([0, 0, 35], [3.4, 0.9, 3.2], HAZARD, 5, { rim: true }),
    ],
    decals: [{ at: [0, 1, 26], n: [0, 1, 0], grid: G_TARGET }],
  };
}
