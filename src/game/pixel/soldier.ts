/**
 * The UTSC Marines in pixel art: a stocky power-armour build (big helmet, broad pauldrons, heavy boots)
 * described once as primitives in model space (x forward, y to the soldier's left, z up, 1 unit ~ 1 px)
 * and rendered through rig.ts for every facing and pose.
 *
 * The style test's rifleman is the reference kit; P1 adds the other five classes as kits on the same
 * body (bible: Base classes, Soldiers), each told apart at 1x by silhouette, weapon and colour:
 *   rifleman  gunmetal and UTSC blue, faceted helmet, bullpup rifle (the approved style test);
 *   scout     charcoal and gold, small tall helmet with a chevron visor, slim pack and whip antenna,
 *             magazine pouches, a suppressed carbine; a build down from the line troopers;
 *   heavy     gunmetal olive and red, a bucket helmet with a T-slit, huge pauldrons, an ammo pack
 *             feeding a belt-fed gun held at the hip;
 *   marksman  dark plates under a ranger-brown duster, a brimmed helmet with twin cyan goggles and a
 *             respirator, a bandolier, a long scoped rifle;
 *   medic     field white and green, a smooth dome with a big faceplate, green crosses (never red), a
 *             white medical pack, a compact SMG;
 *   engineer  khaki and orange, a utility helmet with a band visor, mono lens and headlamp, a tool
 *             arm over the shoulder and a docked drone on the pack, a pump shotgun.
 *
 * Poses (all 8 facings): `idle` (4 frames: breath and a visor glint), `walk` (4: contact, pass,
 * contact, pass), `aim` (weapon shouldered), `shoot` (2: recoil with a muzzle flash, then settle), `hit`
 * (1: knocked back from the hips) and `downed` (2: on its back, rolled toward the camera, visor and
 * a red distress beacon blinking, weapon dropped on the camera side). Hand-authored pixel decals are
 * pinned to the model and stamped after pixelling, only where that surface faces the viewer.
 */
import { PixelBuffer, type Grid } from './buffer';
import { flashGrid, type Model } from './model';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CHARCOAL,
  DUSTER,
  FLASH,
  GOLD,
  GREEN,
  GUN,
  IVORY,
  KHAKI,
  OLIVE_PLATE,
  ORANGE,
  POUCH,
  RED,
  RUST,
  EMBER,
  SUIT,
  VISOR,
  type Ramp,
} from './palette';
import {
  I3,
  Z_PER_PX,
  add,
  alongX,
  alongZ,
  dot,
  len,
  mm,
  mul,
  mv,
  norm,
  renderPrims,
  rotX,
  rotY,
  rotZ,
  sub,
  type Decal,
  type M3,
  type Prim,
  type Shape,
  type V3,
} from './rig';

/** The 8 battle facings, as grid directions (iso.ts: +x runs down-right on screen, +y down-left). */
export const FACINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Facing = (typeof FACINGS)[number];
export const FACING_VEC: Readonly<Record<Facing, readonly [number, number]>> = {
  N: [0, -1],
  NE: [1, -1],
  E: [1, 0],
  SE: [1, 1],
  S: [0, 1],
  SW: [-1, 1],
  W: [-1, 0],
  NW: [-1, -1],
};

/** The style test's poses (the lab's rifleman sheet). */
export type SoldierPose = 'idle' | 'aim' | 'downed';
export const SOLDIER_POSES: readonly SoldierPose[] = ['idle', 'aim', 'downed'];
export const SOLDIER_FRAMES: Readonly<Record<SoldierPose, number>> = { idle: 4, aim: 1, downed: 2 };

/** Every battle pose of a Marine (P1). */
export type MarinePose = 'idle' | 'walk' | 'aim' | 'shoot' | 'hit' | 'downed';

/** Frame cell and the feet anchor inside it. */
export const UNIT_CELL = 64;
export const UNIT_ANCHOR = { x: 32, y: 55 } as const;
/** Model units to pixels: the model is sculpted ~60 units tall, drawn ~48 px tall. */
export const UNIT_SCALE = 0.9;

/** Model-to-world frame for a facing: columns are the soldier's forward, left and up. */
export function facingFrame(f: Facing): M3 {
  const [dx, dy] = FACING_VEC[f];
  const t = Math.atan2(dy, dx);
  return [
    [Math.cos(t), Math.sin(t), 0],
    [Math.sin(t), -Math.cos(t), 0],
    [0, 0, 1],
  ];
}

// --- building blocks ------------------------------------------------------------------------------
let PART = 0;
const parts: Record<string, number> = {};
function part(name: string): number {
  return (parts[name] ??= ++PART);
}

function prim(
  shape: Shape,
  c: V3,
  size: V3,
  ramp: Ramp,
  partName: string,
  extra: Partial<Prim> = {},
): Prim {
  return { shape, c, size, rot: I3, ramp, part: part(partName), ...extra };
}

/** A rounded box spanning `a` to `b` (its local z), `w` x `d` half thickness. */
function slab(
  a: V3,
  b: V3,
  w: number,
  d: number,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
  up: V3 = [1, 0, 0],
): Prim {
  const c = mul(add(a, b), 0.5);
  return prim('box', c, [w, d, len(sub(b, a)) / 2 + 0.5], ramp, name, {
    rot: alongZ(sub(b, a), up),
    round: Math.min(w, d) * 0.6,
    ...extra,
  });
}

/** A capsule between two points. */
function cap(a: V3, b: V3, r: number, ramp: Ramp, name: string, extra: Partial<Prim> = {}): Prim {
  return prim('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], ramp, name, {
    rot: alongZ(sub(b, a)),
    ...extra,
  });
}

/** Two-bone IK: elbow position for a shoulder, a hand target and a bend hint. */
function elbow(sh: V3, hand: V3, l1: number, l2: number, hint: V3): V3 {
  const d = sub(hand, sh);
  const dist = Math.min(len(d), l1 + l2 - 0.01);
  const dir = norm(d);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // Component of the hint perpendicular to the arm.
  const perp = norm(sub(hint, mul(dir, hint[0] * dir[0] + hint[1] * dir[1] + hint[2] * dir[2])));
  return add(add(sh, mul(dir, a)), mul(perp, h));
}

/** Transform a list of prims by a rotation and a translation. */
function xform(ps: readonly Prim[], r: M3, t: V3): Prim[] {
  return ps.map((p) => ({ ...p, c: add(mv(r, p.c), t), rot: mm(r, p.rot) }));
}

// --- hand-authored decals (stamped after pixelling, see rig.ts Decal) ------------------------------
const D = {
  hi: ARMOR[5] as number,
  lo: ARMOR[1] as number,
  dk: SUIT[0] as number,
  amb: AMBER[1] as number,
  cy: VISOR[3] as number,
  red: ALERT[1] as number,
};
/** UTSC chevron on the left pauldron. */
const G_CHEVRON: Grid = { rows: ['h.h', '.h.'], key: { h: D.hi } };
/** Squad tally on the right pauldron. */
const G_TALLY: Grid = { rows: ['a.a'], key: { a: D.amb } };
/** Chest vents. */
const G_CHEST: Grid = { rows: ['l.l.l', 'l.l.l'], key: { l: D.lo } };
/** Belt buckle. */
const G_BUCKLE: Grid = { rows: ['aa'], key: { a: D.amb } };
/** Backpack: two vent banks and a status light. */
const G_PACK: Grid = {
  rows: ['dd.dd', '.....', 'dd.dd', '.....', 'dd.dd', 'c....'],
  key: { d: D.dk, c: D.cy },
};
/** Shin and thigh panel lines. */
const G_PANEL: Grid = { rows: ['l', 'l', 'l'], key: { l: D.lo } };
/** Helmet comm light. */
const G_COMM: Grid = { rows: ['c'], key: { c: D.cy } };
/** The medic's green cross (shoulder and helmet), and the big one on the medical pack. */
const G_CROSS: Grid = { rows: ['.g.', 'ggg', '.g.'], key: { g: GREEN[3] as number } };
const G_CROSS_BIG: Grid = {
  rows: ['..g..', '..g..', 'ggggg', '..g..', '..g..'],
  key: { g: GREEN[3] as number },
};
/** The marksman's bandolier rounds. */
const G_ROUNDS: Grid = { rows: ['a.a.a'], key: { a: AMBER[2] as number } };
/** The heavy's ammo-box stencil. */
const G_STENCIL: Grid = { rows: ['hh.h', 'h..h'], key: { h: POUCH[3] as number } };

// --- the class kits ---------------------------------------------------------------------------------
export const SOLDIER_CLASSES = [
  'rifleman',
  'marksman',
  'heavy',
  'engineer',
  'medic',
  'scout',
] as const;
export type SoldierClass = (typeof SOLDIER_CLASSES)[number];

type Helmet = 'standard' | 'scout' | 'bucket' | 'brim' | 'dome' | 'utility';
type Pack = 'standard' | 'slim' | 'ammo' | 'medic' | 'tool';
type WeaponId = 'rifle' | 'carbine' | 'heavygun' | 'longrifle' | 'smg' | 'shotgun';

export interface MarineKit {
  plate: Ramp;
  accent: Ramp;
  /** Visor and weapon charge-strip glow. */
  visor: Ramp;
  helmet: Helmet;
  pack: Pack;
  weapon: WeaponId;
  /** Width of hips, torso and shoulders (1 = the rifleman). */
  bulk: number;
  /** Pauldron size (1 = the rifleman). */
  pauldron: number;
  /** The marksman's long open coat and bandolier. */
  duster?: boolean;
  /**
   * M4e: Cinder drop armour over the class kit: soot-darkened plate, an ablative heat shield on the back with two
   * swept fins above the shoulders and twin retro nozzles under it, a charred brow plate on the helmet and scorch
   * streaks. The class's helmet, pack, weapon and accent stay, so the silhouette and colour still say the class.
   */
  cinder?: boolean;
}

export const MARINE_KITS: Readonly<Record<SoldierClass, MarineKit>> = {
  rifleman: {
    plate: ARMOR,
    accent: ACCENT,
    visor: VISOR,
    helmet: 'standard',
    pack: 'standard',
    weapon: 'rifle',
    bulk: 1,
    pauldron: 1,
  },
  scout: {
    plate: CHARCOAL,
    accent: GOLD,
    visor: GOLD,
    helmet: 'scout',
    pack: 'slim',
    weapon: 'carbine',
    bulk: 0.88,
    pauldron: 0.72,
  },
  heavy: {
    plate: OLIVE_PLATE,
    accent: RED,
    visor: RED,
    helmet: 'bucket',
    pack: 'ammo',
    weapon: 'heavygun',
    bulk: 1.14,
    pauldron: 1.22,
  },
  marksman: {
    plate: ARMOR,
    accent: DUSTER,
    visor: VISOR,
    helmet: 'brim',
    pack: 'slim',
    weapon: 'longrifle',
    bulk: 0.94,
    pauldron: 0.84,
    duster: true,
  },
  medic: {
    plate: IVORY,
    accent: GREEN,
    visor: GREEN,
    helmet: 'dome',
    pack: 'medic',
    weapon: 'smg',
    bulk: 0.95,
    pauldron: 0.92,
  },
  engineer: {
    plate: KHAKI,
    accent: ORANGE,
    visor: ORANGE,
    helmet: 'utility',
    pack: 'tool',
    weapon: 'shotgun',
    bulk: 1,
    pauldron: 0.96,
  },
};

// --- the weapons ------------------------------------------------------------------------------------
interface WeaponSpec {
  /** Sculpted at 1:1 in weapon space (x down the barrel, origin at the top of the pistol grip). */
  parts(glow: Ramp): Prim[];
  scale: number;
  /** Support-hand point and muzzle, weapon space (unscaled). */
  foregrip: V3;
  muzzle: V3;
  /** Held positions (model space, before the leg drop) and barrel directions. */
  idleAt: V3;
  idleDir: V3;
  aimAt: V3;
  aimDir: V3;
  /** Aim-pose head nudge. */
  aimHead: V3;
  bigFlash?: boolean;
}

function rifleParts(glow: Ramp): Prim[] {
  const g = 'rifle';
  return [
    prim('box', [-7.5, 0, -0.4], [3.4, 1.3, 2.2], GUN, g, { round: 0.8 }), // stock
    prim('box', [2, 0, 0.6], [6.5, 1.8, 2.5], GUN, g, { round: 0.6, rim: true }), // receiver
    prim('box', [12.5, 0, 1], [4.8, 1.6, 1.9], GUN, g, { round: 0.6, bias: -1 }), // handguard
    prim('cap', [20.5, 0, 1.4], [0.95, 3.4, 0], GUN, g, { rot: alongZ([1, 0, 0]), bias: -1 }), // barrel
    prim('box', [23.8, 0, 1.4], [1.1, 1.2, 1.2], GUN, g, { round: 0.3 }), // muzzle brake
    prim('box', [4.6, 0, -3.9], [1.7, 1.3, 2.7], GUN, g, { round: 0.5, rot: rotY(-0.3) }), // magazine
    prim('box', [-0.2, 0, -2.4], [1.2, 1.1, 1.8], GUN, g, { round: 0.5, rot: rotY(0.3) }), // grip
    prim('box', [2.2, 0, 3.6], [2.8, 1, 1.1], GUN, g, { round: 0.4, bias: 1 }), // optic
    prim('box', [11.8, -1.5, 1.1], [3.4, 0.5, 0.5], glow, 'rifleglow', { glow: 3 }), // charge strips
    prim('box', [11.8, 1.5, 1.1], [3.4, 0.5, 0.5], glow, 'rifleglow', { glow: 3 }),
    prim('box', [3.6, 0, 4.7], [0.8, 0.6, 0.3], glow, 'rifleglow', { glow: 2 }), // optic lens
  ];
}

const X: V3 = [1, 0, 0];
const IDLE_DIR = norm([0.6, 0.72, -0.36]);
const AIM_DIR = norm([1, 0.02, -0.02]);

const WEAPONS: Readonly<Record<WeaponId, WeaponSpec>> = {
  rifle: {
    parts: rifleParts,
    scale: 1.3,
    foregrip: [11, 0, -1.2],
    muzzle: [25.4, 0, 1.4],
    idleAt: [6.4, -5.4, 31.4],
    idleDir: IDLE_DIR,
    aimAt: [1.4, -4.6, 37.6],
    aimDir: AIM_DIR,
    aimHead: [1, -0.6, -0.9],
  },
  carbine: {
    parts: (glow) => [
      prim('box', [-6.2, 0, -0.2], [2.8, 1.1, 1.9], GUN, 'rifle', { round: 0.7 }),
      prim('box', [1.5, 0, 0.6], [5.5, 1.6, 2.3], GUN, 'rifle', { round: 0.6, rim: true }),
      prim('box', [9.8, 0, 1], [3.4, 1.5, 1.7], GUN, 'rifle', { round: 0.6, bias: -1 }),
      prim('cap', [16.4, 0, 1.2], [1.3, 3.4, 0], GUN, 'rifle', { rot: alongZ(X), rim: true }),
      prim('box', [4, 0, -3.6], [1.5, 1.2, 2.5], GUN, 'rifle', { round: 0.5, rot: rotY(-0.2) }),
      prim('box', [-0.2, 0, -2.4], [1.1, 1, 1.7], GUN, 'rifle', { round: 0.5, rot: rotY(0.3) }),
      prim('box', [2, 0, 3.4], [2, 0.9, 1], GUN, 'rifle', { round: 0.4, bias: 1 }),
      prim('box', [9.6, -1.4, 1], [2.6, 0.45, 0.45], glow, 'rifleglow', { glow: 3 }),
      prim('box', [9.6, 1.4, 1], [2.6, 0.45, 0.45], glow, 'rifleglow', { glow: 3 }),
    ],
    scale: 1.25,
    foregrip: [9.5, 0, -1],
    muzzle: [20.6, 0, 1.2],
    idleAt: [6.2, -5, 31.6],
    idleDir: IDLE_DIR,
    aimAt: [1.6, -4.4, 37.6],
    aimDir: AIM_DIR,
    aimHead: [1, -0.6, -0.9],
  },
  smg: {
    parts: (glow) => [
      prim('box', [1, 0, 0.6], [5, 1.7, 2.4], GUN, 'rifle', { round: 0.6, rim: true }),
      prim('box', [-5, 0, 0.6], [1.6, 1.1, 1.6], GUN, 'rifle', { round: 0.5 }),
      prim('box', [6.6, 0, 1], [2.2, 1.6, 1.8], GUN, 'rifle', { round: 0.5, bias: -1 }),
      prim('cap', [9.6, 0, 1.2], [0.9, 1.6, 0], GUN, 'rifle', { rot: alongZ(X) }),
      prim('box', [2.4, 0, -4.2], [1.3, 1.1, 3], GUN, 'rifle', { round: 0.4 }),
      prim('box', [-1, 0, -2.4], [1.1, 1, 1.7], GUN, 'rifle', { round: 0.5, rot: rotY(0.3) }),
      prim('box', [1.4, 0, 3.4], [1.6, 0.8, 0.9], GUN, 'rifle', { round: 0.3, bias: 1 }),
      prim('box', [4, -1.6, 1], [2.4, 0.45, 0.45], glow, 'rifleglow', { glow: 3 }),
      prim('box', [4, 1.6, 1], [2.4, 0.45, 0.45], glow, 'rifleglow', { glow: 3 }),
    ],
    scale: 1.25,
    foregrip: [6.5, 0, -1.4],
    muzzle: [11.8, 0, 1.2],
    idleAt: [6.6, -5.2, 31.8],
    idleDir: norm([0.55, 0.7, -0.45]),
    aimAt: [3, -4.4, 38],
    aimDir: AIM_DIR,
    aimHead: [1, -0.6, -0.9],
  },
  shotgun: {
    parts: () => [
      prim('box', [-7.4, 0, -0.6], [3.4, 1.3, 2.2], GUN, 'rifle', { round: 0.8 }),
      prim('box', [1.5, 0, 0.6], [4.6, 1.7, 2.4], GUN, 'rifle', { round: 0.6, rim: true }),
      prim('cap', [13, 0, 1.6], [1.05, 7.4, 0], GUN, 'rifle', { rot: alongZ(X), rim: true }),
      prim('cap', [11.5, 0, -0.7], [0.95, 5.6, 0], GUN, 'rifle', { rot: alongZ(X), bias: -1 }),
      prim('box', [9.6, 0, -0.7], [2.8, 1.5, 1.4], ORANGE, 'pump', { round: 0.6, hi: 3 }),
      prim('box', [-0.4, 0, -2.4], [1.2, 1.1, 1.8], GUN, 'rifle', { round: 0.5, rot: rotY(0.3) }),
      prim('box', [2.4, -1.75, 0.4], [1.8, 0.45, 0.45], AMBER, 'rifleglow', { glow: 1 }),
    ],
    scale: 1.3,
    foregrip: [9.6, 0, -1.6],
    muzzle: [21, 0, 1.6],
    idleAt: [6.4, -5.4, 31.2],
    idleDir: IDLE_DIR,
    aimAt: [1.4, -4.6, 37.4],
    aimDir: AIM_DIR,
    aimHead: [1, -0.6, -0.9],
    bigFlash: true,
  },
  longrifle: {
    parts: (glow) => [
      prim('box', [-8.4, 0, -0.6], [4, 1.3, 2.4], GUN, 'rifle', { round: 0.9 }),
      prim('box', [1.8, 0, 0.6], [5.6, 1.7, 2.2], GUN, 'rifle', { round: 0.6, rim: true }),
      prim('box', [11.4, 0, 0.8], [4.2, 1.5, 1.7], GUN, 'rifle', { round: 0.6, bias: -1 }),
      prim('cap', [20, 0, 1.1], [0.8, 4.8, 0], GUN, 'rifle', { rot: alongZ(X), bias: -1 }),
      prim('box', [25.4, 0, 1.1], [1.3, 1.15, 1.15], GUN, 'rifle', { round: 0.3 }),
      prim('cap', [2.8, 0, 4.6], [1.5, 4.2, 0], GUN, 'scope', { rot: alongZ(X), rim: true }),
      prim('ell', [7.8, 0, 4.6], [0.5, 1.15, 1.15], glow, 'rifleglow', { glow: 3 }),
      prim('box', [4.6, 0, -3], [1.4, 1.1, 1.6], GUN, 'rifle', { round: 0.4 }),
      prim('box', [-0.2, 0, -2.4], [1.2, 1.1, 1.8], GUN, 'rifle', { round: 0.5, rot: rotY(0.3) }),
    ],
    scale: 1.25,
    foregrip: [11, 0, -1],
    muzzle: [26.8, 0, 1.1],
    idleAt: [5.6, -5.6, 31.6],
    idleDir: norm([0.5, 0.74, -0.45]),
    aimAt: [1.2, -4.6, 37.4],
    aimDir: AIM_DIR,
    aimHead: [1.2, -0.8, -1.1],
  },
  heavygun: {
    parts: (glow) => [
      prim('box', [1, 0, 0.8], [5.6, 2.3, 3], GUN, 'rifle', { round: 0.7, rim: true }),
      prim('box', [0.4, 0, 4.4], [2.8, 0.7, 0.8], GUN, 'rifle', { round: 0.3, bias: 1 }),
      prim('box', [-6.2, 0, 0], [2.4, 1.6, 2.4], GUN, 'rifle', { round: 0.8 }),
      prim('cap', [10.6, 0, 1.2], [1.95, 4.2, 0], GUN, 'rifle', { rot: alongZ(X), rim: true }),
      prim('cap', [17, 0, 1.2], [1.05, 2.4, 0], GUN, 'rifle', { rot: alongZ(X), bias: -1 }),
      prim('box', [19.8, 0, 1.2], [1.3, 1.4, 1.4], GUN, 'rifle', { round: 0.4 }),
      prim('box', [2.4, 3, -2], [2.8, 1.4, 2.8], POUCH, 'ammobox', { round: 0.5, rim: true }),
      prim('box', [-1.2, 0, -2.6], [1.3, 1.2, 1.9], GUN, 'rifle', { round: 0.5, rot: rotY(0.3) }),
      prim('box', [8.4, 0, -2.4], [1.1, 1, 1.6], GUN, 'rifle', { round: 0.4 }),
      prim('box', [10.6, -2.05, 1.6], [3, 0.5, 0.5], glow, 'rifleglow', { glow: 3 }),
    ],
    scale: 1.45,
    foregrip: [8.4, 0, -3.4],
    muzzle: [21.2, 0, 1.2],
    idleAt: [5.6, -6.4, 29.4],
    idleDir: norm([0.78, 0.55, -0.22]),
    aimAt: [3.6, -6.8, 32.6],
    aimDir: norm([1, 0.06, 0.02]),
    aimHead: [0.6, -0.4, -0.6],
    bigFlash: true,
  },
};

function weaponPrims(kit: MarineKit): Prim[] {
  const w = WEAPONS[kit.weapon];
  const k = w.scale;
  return w.parts(kit.visor).map((q) => ({
    ...q,
    c: mul(q.c, k),
    size: q.shape === 'cap' ? [q.size[0] * k, q.size[1] * k, 0] : mul(q.size, k),
    round: q.round === undefined ? undefined : q.round * k,
  }));
}

// --- the body ------------------------------------------------------------------------------------
interface BodyPose {
  /** Feet positions (x, y) on the ground; z lifts the foot (walk). */
  footR: V3;
  footL: V3;
  /** Knee bend forward offset. */
  knee: number;
  /** Upper-body drop (breathing), in units. */
  breathe: number;
  /** Weapon origin and frame in model space, or null when dropped. */
  rifleAt: V3 | null;
  rifleRot: M3;
  /** Hands when not holding the weapon. */
  handR?: V3;
  handL?: V3;
  /** Helmet nudge (forward, down) when aiming. */
  head: V3;
  visor: number;
  glint: boolean;
  /** Distress beacon tone (on the chest), or -1. */
  beacon: number;
  /** Upper body pitched back from the hips (hit), radians. */
  lean?: number;
  /** Muzzle flash on this frame. */
  flash?: boolean;
  /** The duster's swing (walk), radians. */
  swing?: number;
}

function body(p: BodyPose, kit: MarineKit): Model {
  const out: Prim[] = [];
  const dec: Decal[] = [];
  const b = p.breathe + LEG_DROP;
  const up = (v: V3): V3 => [v[0], v[1], v[2] - b];
  const decal = (at: V3, n: V3, grid: Grid, minFacing = 0.2): void => {
    dec.push({ at, n, grid, minFacing });
  };
  const PL = kit.plate;
  const AC = kit.accent;
  const k = kit.bulk;
  const isRef = kit.helmet === 'standard' && kit.pack === 'standard';
  // The marksman's accent is the duster: shoulder plates and knee pads stay plate-coloured.
  const trim = kit.duster ? PL : AC;

  // Legs (right = -y).
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const foot = side < 0 ? p.footR : p.footL;
    const lift = foot[2];
    const hip: V3 = [0, side * 4.8 * k, 24 - LEG_DROP];
    const ankle: V3 = [foot[0], foot[1], 4.6 + lift];
    const knee: V3 = [
      (hip[0] + ankle[0]) / 2 + p.knee + 1.2 + lift * 0.5,
      (hip[1] + ankle[1]) / 2 + side * 0.6,
      12.6 + lift * 0.6,
    ];
    out.push(
      prim('box', [foot[0] + 1.6, foot[1], 2.6 + lift], [5.6, 3.9, 2.6], PL, `boot${s}`, {
        round: 1.2,
        bias: -1,
        rim: true,
      }),
      prim('box', [foot[0] + 5.6, foot[1], 1.4 + lift], [1.6, 3.7, 1.4], SUIT, `boot${s}`, {
        round: 0.6,
      }),
      slab(knee, ankle, 4, 3.8, PL, `shin${s}`, { rim: true }),
      prim('ell', add(knee, [2.4, 0, 0.6]), [2.6, 3.2, 3.3], trim, `knee${s}`, { rim: true }),
      slab(hip, knee, 4.4, 4.2, PL, `thigh${s}`, { bias: -1 }),
    );
    decal(add(mul(add(knee, ankle), 0.5), [4, 0, -0.5]), [1, 0, 0], G_PANEL, 0.35);
  }
  const legPrims = out.length;
  const legDecals = dec.length;

  // Hips, belt and pouches.
  out.push(
    prim('box', up([0, 0, 25.5]), [5.6, 8.4 * k, 3], SUIT, 'hips', { round: 2 }),
    prim('box', up([0.2, 0, 24.6]), [5.9, 8.7 * k, 1], POUCH, 'belt', { round: 0.8, hi: 2 }),
    prim('box', up([4.8, 4, 25.6]), [1.7, 2.1, 2.2], POUCH, 'pouch', { round: 0.6, rim: true }),
    prim('box', up([4.8, -4, 25.6]), [1.7, 2.1, 2.2], POUCH, 'pouch', { round: 0.6, rim: true }),
    prim('box', up([0.5, 8.8 * k, 25.2]), [2.8, 1.7, 2.4], POUCH, 'pouchS', {
      round: 0.6,
      rim: true,
    }),
    prim('box', up([-3.6, -8.2 * k, 25.6]), [2, 1.6, 2], POUCH, 'pouchS', {
      round: 0.6,
      rim: true,
    }),
    prim('box', up([0, 0, 30]), [4.8, 6.8 * k, 3.2], SUIT, 'abs', { round: 2 }),
  );
  decal(up([6.1, 0, 24.8]), [1, 0, 0], G_BUCKLE);

  // Torso: chest plate, collar.
  out.push(
    prim('box', up([0.4, 0, 36.6]), [6.4, 9.4 * k, 5.6], PL, 'chest', { round: 2.6, rim: true }),
    prim('box', up([4.8, 0, 36.4]), [2.4, 6.6 * k, 3.6], PL, 'chestplate', {
      round: 1.4,
      rim: true,
    }),
    prim('box', up([6.2, 0, 31.8]), [1.2, 2.8, 1], AC, 'chestmark', { round: 0.4 }),
    prim('box', up([-0.6, 0, 42.4]), [4.6, 6.6 * k, 1.8], SUIT, 'collar', { round: 1.4 }),
  );
  decal(up([7.2, 0, 37.4]), [1, 0, 0.2], G_CHEST, 0.3);
  backpack(out, dec, up, kit, p);
  if (kit.cinder) cinderRig(out, dec, up, kit, p);

  // Helmet.
  const h = add(up([0.6, 0, 48.2]), p.head);
  helmet(out, dec, h, kit, p);

  // Pauldrons.
  const pk = kit.pauldron;
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const c = up([-0.4, side * 11.4 * k * (isRef ? 1 : 0.5 + pk * 0.5), 41.6 + (pk - 1) * 2]);
    out.push(
      prim('box', c, [6.6 * pk, 4.6 * pk, 3.4 * pk], trim, `pauldron${s}`, {
        rot: rotX(side * -0.42),
        round: 2.6 * pk,
        rim: true,
      }),
      prim(
        'box',
        add(c, [0, side * 1.2 * pk, -3.2 * pk]),
        [5.8 * pk, 4.2 * pk, 2 * pk],
        PL,
        `pauldronRim${s}`,
        {
          rot: rotX(side * -0.42),
          round: 1.4 * pk,
        },
      ),
    );
    const mark = kit.helmet === 'dome' ? G_CROSS : side > 0 ? G_CHEVRON : G_TALLY;
    decal(add(c, [0.4, side * 4.4 * pk, 0.2]), [0, side, 0.45], mark, 0.25);
  }
  if (p.beacon >= 0)
    out.push(prim('ell', up([7.4, 4, 40]), [1.3, 1.3, 1.3], ALERT, 'beacon', { glow: p.beacon }));

  // Arms (IK to the weapon or to free hands).
  const ws = WEAPONS[kit.weapon];
  const rf = p.rifleAt;
  const handR = rf ? rf : (p.handR as V3);
  const handL = rf ? add(rf, mv(p.rifleRot, mul(ws.foregrip, ws.scale))) : (p.handL as V3);
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const sh = up([-0.4, side * 10.4 * k, 38.6]);
    const hand = side < 0 ? handR : handL;
    const el = elbow(sh, hand, 9.5, 10, [-0.4, side * 1, -0.5]);
    out.push(
      prim('cap', mul(add(sh, el), 0.5), [3, len(sub(el, sh)) / 2, 0], SUIT, `upper${s}`, {
        rot: alongZ(sub(el, sh)),
      }),
      slab(
        el,
        hand,
        3.5,
        3.3,
        p.rifleAt ? trim : PL,
        `fore${s}`,
        { bias: -1, hi: 3, rim: true },
        [0, 0, 1],
      ),
      prim('box', hand, [2, 1.9, 2], SUIT, `hand${s}`, { round: 0.9 }),
    );
  }

  let overlays: Model['overlays'];
  if (rf) {
    out.push(...xform(weaponPrims(kit), p.rifleRot, rf));
    if (kit.pack === 'ammo') {
      // The belt feed: brass links from the ammo pack to the gun's box.
      const feed = add(rf, mv(p.rifleRot, mul([2.4, 3, -3.6], ws.scale)));
      const from = up([-6.4, 7.6 * k, 31]);
      const mid: V3 = add(mul(add(from, feed), 0.5), [0, 1.6, -3.4]);
      out.push(cap(from, mid, 0.95, AMBER, 'belt-feed'), cap(mid, feed, 0.95, AMBER, 'belt-feed'));
    }
    if (p.flash)
      overlays = [
        {
          at: add(rf, mv(p.rifleRot, mul(add(ws.muzzle, [2.2, 0, 0]), ws.scale))),
          grid: flashGrid(FLASH, ws.bigFlash),
        },
      ];
  }
  if (kit.duster) duster(out, dec, up, k, p.swing ?? 0);

  let m: Model = { prims: out, decals: dec, ...(overlays ? { overlays } : {}) };
  if (p.lean) m = leanUpper(m, legPrims, legDecals, p.lean);
  return m;
}

/** Pitch everything above the legs back about the hips (a hit's knock-back). */
function leanUpper(m: Model, nPrims: number, nDecals: number, lean: number): Model {
  const piv: V3 = [0, 0, 24 - LEG_DROP];
  const r = rotY(-lean);
  const move = (v: V3): V3 => add(mv(r, sub(v, piv)), piv);
  return {
    prims: m.prims.map((q, i) => (i < nPrims ? q : { ...q, c: move(q.c), rot: mm(r, q.rot) })),
    decals: m.decals.map((d, i) => (i < nDecals ? d : { ...d, at: move(d.at), n: mv(r, d.n) })),
    ...(m.overlays ? { overlays: m.overlays.map((o) => ({ ...o, at: move(o.at) })) } : {}),
  };
}

function backpack(out: Prim[], dec: Decal[], up: (v: V3) => V3, kit: MarineKit, p: BodyPose): void {
  const PL = kit.plate;
  const AC = kit.accent;
  const decal = (at: V3, n: V3, grid: Grid, minFacing = 0.25): void => {
    dec.push({ at, n, grid, minFacing });
  };
  if (kit.pack === 'standard') {
    // With an antenna so the back reads as more than a box.
    out.push(
      prim('box', up([-7.8, 0, 37]), [3.6, 7.4, 6.6], PL, 'pack', { round: 1.6, rim: true }),
      prim('box', up([-8.2, 0, 44]), [2.6, 6, 1], SUIT, 'packtop', { round: 0.6 }),
      prim('box', up([-12, 5.4, 33]), [1.2, 1.6, 2.4], AC, 'packcell', { round: 0.4 }),
      prim('box', up([-12, -5.4, 33]), [1.2, 1.6, 2.4], AC, 'packcell', { round: 0.4 }),
      prim('cap', up([-9.4, -5.6, 48]), [0.55, 3.4, 0], SUIT, 'antenna', { hi: 2 }),
    );
    decal(up([-11.4, 0, 37.6]), [-1, 0, 0], G_PACK);
    return;
  }
  if (kit.pack === 'slim') {
    // A slim recon pack with a tall whip antenna, and a row of magazine pouches on the chest.
    out.push(
      prim('box', up([-7, 0, 37.4]), [2.8, 6, 5.4], PL, 'pack', { round: 1.4, rim: true }),
      prim('box', up([-10, 0, 34]), [1, 3.4, 1.8], POUCH, 'packcell', { round: 0.4 }),
      cap(up([-8.4, -4.6, 42]), up([-9.6, -5.4, 55]), 0.5, SUIT, 'antenna', { hi: 2 }),
    );
    if (!kit.duster)
      for (const y of [-3.4, 0, 3.4])
        out.push(
          prim('box', up([7.2, y, 33.4]), [1.3, 1.45, 2], POUCH, 'pouch', {
            round: 0.5,
            rim: true,
          }),
        );
    decal(up([-9.9, 0, 39]), [-1, 0, 0], G_PACK);
    return;
  }
  if (kit.pack === 'ammo') {
    // A big ammo pack with a drum underneath.
    out.push(
      prim('box', up([-9, 0, 37]), [4.8, 8.6, 7.6], PL, 'pack', { round: 1.8, rim: true }),
      prim('box', up([-9.4, 0, 45.4]), [3, 7, 1], SUIT, 'packtop', { round: 0.6 }),
      prim('cap', up([-9.6, 0, 28.6]), [3.4, 5.6, 0], GUN, 'drum', {
        rot: alongZ([0, 1, 0]),
        rim: true,
      }),
      prim('box', up([-14, 0, 38]), [0.8, 5.4, 1.2], AC, 'packcell', { round: 0.3 }),
    );
    decal(up([-13.9, 0, 34.6]), [-1, 0, 0], G_STENCIL);
    return;
  }
  if (kit.pack === 'medic') {
    // A white medical pack with a big green cross, and two green vials at the sides.
    out.push(
      prim('box', up([-8.2, 0, 37.4]), [3.8, 7.2, 6.4], IVORY, 'pack', { round: 2, rim: true }),
      prim('cap', up([-8, 8, 35]), [1.4, 2.6, 0], GREEN, 'packcell', { hi: 3, rim: true }),
      prim('cap', up([-8, -8, 35]), [1.4, 2.6, 0], GREEN, 'packcell', { hi: 3, rim: true }),
    );
    decal(up([-12.1, 0, 38]), [-1, 0, 0], G_CROSS_BIG);
    return;
  }
  // tool: the Engineer's rig, a pack with a jointed tool arm over the right shoulder and a drone.
  out.push(
    prim('box', up([-8, 0, 37]), [3.8, 7.4, 6.4], PL, 'pack', { round: 1.6, rim: true }),
    prim('box', up([-12, 0, 33]), [1, 4.8, 2.2], AC, 'packcell', { round: 0.4 }),
  );
  const mount = up([-8.6, -6.4, 44]);
  const joint = up([-4.6, -11.4, 53]);
  const tip = up([3.6 + (p.flash ? 1 : 0), -12, 50.4]);
  out.push(
    cap(mount, joint, 1.3, GUN, 'toolarm', { rim: true }),
    cap(joint, tip, 1.1, GUN, 'toolarm', { rim: true }),
    prim('ell', joint, [1.8, 1.8, 1.8], AC, 'toolarmjoint', { rim: true }),
    prim('box', add(tip, [1.6, 0.9, -0.6]), [1.6, 0.45, 0.7], AC, 'claw', { round: 0.3 }),
    prim('box', add(tip, [1.6, -0.9, -0.6]), [1.6, 0.45, 0.7], AC, 'claw', { round: 0.3 }),
    prim('ell', up([-9.6, 4, 45.8]), [3.8, 3.8, 1.7], PL, 'drone', { rim: true }),
    prim('ell', up([-9.6, 4, 44]), [2.6, 2.6, 1.1], SUIT, 'drone'),
    prim('box', up([-6.2, 4, 45.8]), [0.6, 1.2, 0.6], AC, 'dronelight', { glow: 3 }),
  );
  decal(up([-11.9, 0, 38]), [-1, 0, 0], G_PACK);
}

// --- M4e: Cinder drop armour ---------------------------------------------------------------------------------
/** Ablative heat-shield material: charred black-brown with rust-red where the burn bit deepest (existing tones). */
export const SCORCH: Ramp = [
  CHARCOAL[0] as number,
  CHARCOAL[1] as number,
  RUST[1] as number,
  RUST[2] as number,
  RUST[3] as number,
];
/** Scorch streaks on the chest and thighs: burnt edges with an ember fleck. */
const G_SCORCH: Grid = {
  rows: ['s.s', 'ses', '.s.'],
  key: { s: CHARCOAL[0] as number, e: EMBER[2] as number },
};
/** The Cinder flash on the heat shield: a downward ember chevron (the OAST mark). */
const G_CINDER: Grid = {
  rows: ['e...e', '.e.e.', '..e..'],
  key: { e: EMBER[3] as number },
};

/** A plate ramp sooted a tone down (its brightest tone lost), so a Cinder's plates read scorched in its own hue. */
export function sootRamp(r: Ramp): Ramp {
  return [r[0] as number, ...r.slice(0, r.length - 1)];
}

/** The Cinder version of a class kit. */
export function cinderKit(cls: SoldierClass): MarineKit {
  const k = MARINE_KITS[cls];
  return { ...k, plate: sootRamp(k.plate), cinder: true };
}

function cinderRig(
  out: Prim[],
  dec: Decal[],
  up: (v: V3) => V3,
  kit: MarineKit,
  p: BodyPose,
): void {
  const k = kit.bulk;
  const back = kit.pack === 'ammo' ? -14.6 : kit.pack === 'slim' ? -10.6 : -12.4;
  // The ablative shell over the pack: a curved shield plate, fins swept up past the shoulders.
  out.push(
    prim('box', up([back, 0, 37.6]), [1.4, 7.8 * k, 7.6], SCORCH, 'cshield', {
      round: 1.2,
      rim: true,
      rot: rotY(-0.12),
    }),
  );
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    out.push(
      slab(
        up([back + 0.4, side * 6 * k, 41]),
        up([back - 3.6, side * 7 * k, 49]),
        1.6,
        0.6,
        SCORCH,
        `cfin${s}`,
        {
          rim: true,
        },
      ),
      cap(
        up([back + 0.4, side * 3.6, 30.4]),
        up([back - 0.4, side * 3.8, 27]),
        1.4,
        GUN,
        `cnozzle${s}`,
      ),
      prim('ell', up([back - 0.4, side * 3.8, 26.2]), [1, 1, 0.6], EMBER, `cburn${s}`, {
        glow: p.flash ? 4 : 2,
      }),
    );
  }
  dec.push({ at: up([back - 1.5, 0, 40]), n: [-1, 0, 0], grid: G_CINDER, minFacing: 0.25 });
  // Scorch on the chest plate and the thighs (only the faces turned to the viewer show them).
  dec.push({ at: up([6.6, 3.4 * k, 34]), n: [1, 0.3, 0], grid: G_SCORCH, minFacing: 0.3 });
  dec.push({ at: up([4.4, -5, 18]), n: [1, -0.2, 0], grid: G_SCORCH, minFacing: 0.35 });
}

function helmet(out: Prim[], dec: Decal[], h: V3, kit: MarineKit, p: BodyPose): void {
  if (kit.cinder)
    // The charred brow plate: a heat guard over the visor line, whatever the helmet.
    out.push(
      prim('box', add(h, [3.6, 0, 4.4]), [2.6, 5.2, 0.9], SCORCH, 'cbrow', {
        round: 0.6,
        rim: true,
        rot: rotY(0.35),
      }),
    );
  const PL = kit.plate;
  const AC = kit.accent;
  const VI = kit.visor;
  const comm = (y: number, s: string, r = 1): void => {
    out.push(
      prim('ell', add(h, [-0.6, y, -0.8]), [2.4 * r, 1.3 * r, 2.4 * r], PL, `comm${s}`, {
        bias: -1,
      }),
    );
  };
  switch (kit.helmet) {
    case 'standard':
      out.push(
        prim('ell', h, [7, 6.8, 6.8], PL, 'helmet', { rim: true }),
        prim('box', add(h, [4.4, 0, -3.4]), [2.8, 5, 2.6], PL, 'jaw', { round: 1.6, bias: -1 }),
        prim('box', add(h, [6, 0, 0.2]), [1.3, 5.2, 1.5], VI, 'visor', {
          round: 0.6,
          glow: p.visor,
        }),
        prim('box', add(h, [-0.6, 0, 5.2]), [5.6, 1.3, 1.4], AC, 'crest', {
          round: 0.6,
          rim: true,
        }),
        prim('ell', add(h, [-0.6, 6.4, -0.8]), [2.4, 1.3, 2.4], PL, 'commL', { bias: -1 }),
        prim('ell', add(h, [-0.6, -6.4, -0.8]), [2.4, 1.3, 2.4], PL, 'commR', { bias: -1 }),
      );
      dec.push(
        { at: add(h, [-0.6, 7.6, -0.8]), n: [0, 1, 0], grid: G_COMM, minFacing: 0.3 },
        { at: add(h, [-0.6, -7.6, -0.8]), n: [0, -1, 0], grid: G_COMM, minFacing: 0.3 },
      );
      if (p.glint)
        out.push(prim('box', add(h, [7, 3.2, 0.7]), [0.6, 1.2, 0.5], VI, 'visor', { glow: 4 }));
      return;
    case 'scout': {
      // Small, tall and narrow, with an angular chevron visor and gold side stripes.
      const hs = add(h, [0, 0, 0.6]);
      out.push(
        prim('ell', hs, [6.2, 5.6, 7], PL, 'helmet', { rim: true }),
        prim('box', add(hs, [4, 0, -3.8]), [2.6, 4.2, 2.4], PL, 'jaw', { round: 1.4, bias: -1 }),
      );
      for (const side of [-1, 1] as const)
        out.push(
          prim('box', add(hs, [5.4, side * 2.1, 0.8]), [1.1, 2.5, 0.95], VI, 'visor', {
            round: 0.3,
            rot: rotX(side * 0.5),
            glow: p.visor,
          }),
          prim('box', add(hs, [0.6, side * 5.3, 1.2]), [4.2, 0.6, 0.8], AC, 'crest', {
            round: 0.3,
          }),
        );
      comm(5.4, 'L', 0.8);
      comm(-5.4, 'R', 0.8);
      if (p.glint)
        out.push(prim('box', add(hs, [6.2, 2.4, 1.6]), [0.5, 0.8, 0.4], VI, 'visor', { glow: 4 }));
      return;
    }
    case 'bucket': {
      // A broad boxy bucket with a T-slit visor, a red crown stripe and a flared neck guard.
      out.push(
        prim('box', add(h, [0.2, 0, -0.2]), [7.2, 7.4, 6.2], PL, 'helmet', {
          round: 2.6,
          rim: true,
        }),
        prim('box', add(h, [-2.4, 0, -5.6]), [4.6, 8, 1.4], PL, 'jaw', { round: 0.8, bias: -1 }),
        prim('box', add(h, [7.1, 0, 1.4]), [0.9, 5, 0.95], VI, 'visor', {
          round: 0.3,
          glow: p.visor,
        }),
        prim('box', add(h, [7.1, 0, -1.7]), [0.9, 0.95, 2.3], VI, 'visor', {
          round: 0.3,
          glow: p.visor - 1,
        }),
        prim('box', add(h, [0, 0, 6.1]), [6, 1.7, 0.7], AC, 'crest', { round: 0.3, rim: true }),
      );
      return;
    }
    case 'brim': {
      // A round combat helmet with a brim, twin goggle lenses and a respirator with a canister.
      out.push(
        prim('ell', add(h, [0, 0, 0.6]), [6.6, 6.4, 6.2], PL, 'helmet', { rim: true }),
        prim('ell', add(h, [0.6, 0, 1.2]), [9.2, 8.8, 1.1], DUSTER, 'brim', { rim: true }),
        prim('box', add(h, [4.6, 0, -3.6]), [2.4, 3.4, 2.2], SUIT, 'jaw', { round: 1.2 }),
        prim('cap', add(h, [5.4, -3.6, -4.6]), [1.2, 1.2, 0], GUN, 'canister', {
          rot: alongZ([0.4, -1, -0.4]),
        }),
      );
      for (const side of [-1, 1] as const)
        out.push(
          prim('ell', add(h, [5.6, side * 2.5, -0.6]), [1.2, 1.6, 1.5], VI, 'visor', {
            glow: p.visor,
          }),
        );
      if (p.glint)
        out.push(prim('ell', add(h, [6.2, 2.9, 0]), [0.6, 0.6, 0.6], VI, 'visor', { glow: 4 }));
      return;
    }
    case 'dome': {
      // A smooth dome with a big rounded faceplate in a raised rim; green crosses on both sides.
      out.push(
        prim('ell', h, [7, 6.8, 7.2], PL, 'helmet', { rim: true }),
        prim('box', add(h, [4.6, 0, -1]), [2.2, 5.4, 3.8], PL, 'jaw', { round: 2, rim: true }),
        prim('box', add(h, [6, 0, -0.4]), [1.3, 4.2, 2.3], VI, 'visor', {
          round: 1,
          glow: p.visor - 1,
        }),
      );
      comm(6.4, 'L');
      comm(-6.4, 'R');
      dec.push(
        { at: add(h, [-1, 7.4, 1.6]), n: [0, 1, 0], grid: G_CROSS, minFacing: 0.3 },
        { at: add(h, [-1, -7.4, 1.6]), n: [0, -1, 0], grid: G_CROSS, minFacing: 0.3 },
      );
      if (p.glint)
        out.push(prim('box', add(h, [7, 2.6, 0.9]), [0.6, 1, 0.5], VI, 'visor', { glow: 4 }));
      return;
    }
    case 'utility': {
      // A utility helmet with a brow ridge, a narrow band visor, a mono lens and a headlamp.
      out.push(
        prim('ell', h, [7, 6.8, 6.4], PL, 'helmet', { rim: true }),
        prim('box', add(h, [4.4, 0, -3.4]), [2.8, 5, 2.4], PL, 'jaw', { round: 1.6, bias: -1 }),
        prim('box', add(h, [4.6, 0, 3]), [2.2, 6, 1.1], PL, 'brow', { round: 0.6, rim: true }),
        prim('box', add(h, [6.3, 0, 0.6]), [1, 5.2, 0.8], VI, 'visor', {
          round: 0.3,
          glow: p.visor,
        }),
        prim('ell', add(h, [6.2, -3.8, -0.8]), [1.4, 1.5, 1.5], VI, 'lens', { glow: 4 }),
        prim('box', add(h, [5.6, 2.8, 4.4]), [1.2, 1.4, 1], AMBER, 'lamp', { glow: 2 }),
      );
      comm(6.4, 'L');
      comm(-6.4, 'R');
      return;
    }
  }
}

/** The marksman's duster: a back panel and two open front flaps to the knees, and a bandolier. */
function duster(out: Prim[], dec: Decal[], up: (v: V3) => V3, k: number, swing: number): void {
  const back = up([-5.8, 0, 22.6]);
  out.push(
    prim('box', back, [1.2, 8.4 * k, 12], DUSTER, 'duster', {
      rot: rotY(-0.18 + swing * 0.5),
      round: 0.8,
      rim: true,
    }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      prim('box', up([0.2, side * 8.4 * k, 22.4]), [5.4, 1.1, 11.4], DUSTER, `flap${side}`, {
        rot: mm(rotX(side * 0.16), rotY(side * swing)),
        round: 0.7,
        rim: true,
      }),
    );
  out.push(
    prim('box', up([-1.6, 0, 33.6]), [5.2, 8.9 * k, 1.1], DUSTER, 'halfbelt', { round: 0.5 }),
    slab(
      up([5.6, 6.4, 41]),
      up([6.4, -6.6, 29]),
      1.1,
      0.8,
      DUSTER,
      'bandolier',
      {
        hi: 3,
      },
      [1, 0, 0],
    ),
  );
  dec.push({ at: up([7.4, 0, 35.4]), n: [1, 0, 0], grid: G_ROUNDS, minFacing: 0.35 });
}

/** Shorter legs for the stocky build: everything above the hips sits this much lower. */
const LEG_DROP = 3;

function poseOf(pose: MarinePose, frame: number, kit: MarineKit): BodyPose {
  const ws = WEAPONS[kit.weapon];
  const aimRot = alongX(ws.aimDir);
  const aimAt: V3 = [ws.aimAt[0], ws.aimAt[1], ws.aimAt[2] - LEG_DROP];
  const breath = pose === 'idle' && (frame === 2 || frame === 3) ? Z_PER_PX : 0;
  if (pose === 'aim' || pose === 'shoot') {
    // Shooting: the weapon kicks back along the barrel, with a flash on the first frame.
    const kick = pose === 'shoot' ? (frame === 0 ? 1.6 : 0.7) : 0;
    return {
      footR: [-3.5, -7, 0],
      footL: [4.5, 6.4, 0],
      knee: 0.5,
      breathe: 0,
      rifleAt: add(aimAt, mul(ws.aimDir, -kick)),
      rifleRot: aimRot,
      head: add(ws.aimHead, [-kick * 0.3, 0, 0]),
      visor: 3,
      glint: true,
      beacon: -1,
      flash: pose === 'shoot' && frame === 0,
      lean: pose === 'shoot' ? kick * 0.03 : 0,
    };
  }
  if (pose === 'downed')
    return {
      footR: [0, -5.4, 0],
      footL: [1.5, 6, 0],
      knee: 1,
      breathe: 0,
      rifleAt: null,
      rifleRot: I3,
      handR: [1, -10.5, 21],
      handL: [1, 10.5, 21],
      head: [0, 0, 0],
      visor: frame === 0 ? 3 : 2,
      glint: false,
      beacon: frame === 0 ? 2 : 1,
    };
  const idleRot = alongX(ws.idleDir);
  if (pose === 'walk') {
    // Contact, pass, contact, pass: the body dips a pixel on each contact, the passing foot lifts.
    const f = frame % 4;
    const reach = 5.2;
    const fr = [reach, 0.6, -reach, 0.2][f] as number;
    const fl = [-reach, 0.2, reach, 0.6][f] as number;
    const dip = f % 2 === 0 ? Z_PER_PX : 0;
    return {
      footR: [fr, -6.2, f === 3 ? 3 : 0],
      footL: [fl, 6.2, f === 1 ? 3 : 0],
      knee: f % 2 === 0 ? 0.6 : 1.2,
      breathe: dip,
      rifleAt: [ws.idleAt[0] + 0.6, ws.idleAt[1], ws.idleAt[2] - LEG_DROP - dip + 0.6],
      rifleRot: idleRot,
      head: [0.4, 0, 0],
      visor: 3,
      glint: false,
      beacon: -1,
      swing: [0.12, 0, -0.12, 0][f] as number,
    };
  }
  if (pose === 'hit')
    return {
      footR: [-1.2, -6.6, 0],
      footL: [1.6, 6.6, 0],
      knee: 1,
      breathe: 0,
      rifleAt: [ws.idleAt[0] - 0.6, ws.idleAt[1], ws.idleAt[2] - LEG_DROP + 1.2],
      rifleRot: alongX(norm([ws.idleDir[0], ws.idleDir[1], ws.idleDir[2] + 0.35])),
      head: [-1, 0, 0.4],
      visor: 4,
      glint: false,
      beacon: -1,
      lean: 0.3,
    };
  return {
    footR: [-0.5, -6.6, 0],
    footL: [0.5, 6.6, 0],
    knee: 0,
    breathe: breath,
    rifleAt: [ws.idleAt[0], ws.idleAt[1], ws.idleAt[2] - LEG_DROP - breath],
    rifleRot: idleRot,
    head: [0, 0, 0],
    visor: 3,
    glint: frame === 1 || frame === 2,
    beacon: -1,
  };
}

function xformModel(m: Model, r: M3, t: V3): Model {
  return {
    prims: xform(m.prims, r, t),
    decals: m.decals.map((d) => ({ ...d, at: add(mv(r, d.at), t), n: mv(r, d.n) })),
    ...(m.overlays ? { overlays: m.overlays.map((o) => ({ ...o, at: add(mv(r, o.at), t) })) } : {}),
  };
}

/** World-space primitives and decals for one frame of a class (the rifleman by default). */
export function marineModel(
  cls: SoldierClass,
  f: Facing,
  pose: MarinePose,
  frame = 0,
  cinder = false,
): Model {
  const kit = cinder ? cinderKit(cls) : MARINE_KITS[cls];
  const yaw = facingFrame(f);
  let m = body(poseOf(pose, frame, kit), kit);
  if (pose !== 'downed') return xformModel(m, yaw, [0, 0, 0]);
  // On its back, rolled a little toward the camera so the visor shows; pouches and antenna dropped
  // to keep the silhouette clean;
  // slewed off the facing (22.5 or 67.5 degrees, whichever lies flattest across the screen) so a
  // body never lies foreshortened down the camera axis.
  const along = (a: number): V3 => mv(yaw, mv(rotZ(a), [1, 0, 0]));
  const across = (a: number): number => Math.abs(along(a)[0] - along(a)[1]);
  const slewAngle = [Math.PI / 8, -Math.PI / 8, (3 * Math.PI) / 8, (-3 * Math.PI) / 8].reduce(
    (best, a) => (across(a) > across(best) + 1e-6 ? a : best),
  );
  const slew = rotZ(slewAngle);
  const axis = along(slewAngle);
  let side: V3 = [-axis[1], axis[0], 0];
  if (side[0] + side[1] < 0) side = mul(side, -1);
  const lie = (roll: number): M3 => mm(yaw, mm(slew, mm(rotX(roll), rotY(-Math.PI / 2))));
  const chest = (roll: number): V3 => mv(lie(roll), [1, 0, 0]);
  const roll = dot(chest(0.4), side) > dot(chest(-0.4), side) ? 0.4 : -0.4;
  const drop = new Set(
    [
      'antenna',
      'pouch',
      'pouchS',
      'commL',
      'commR',
      'kneeR',
      'kneeL',
      'chestmark',
      'belt',
      'toolarm',
      'toolarmjoint',
      'claw',
      'drone',
      'dronelight',
      'brim',
      'canister',
      'lamp',
      'bandolier',
      'halfbelt',
      'flap-1',
      'flap1',
      'drum',
      'cfinL',
      'cfinR',
      'cnozzleL',
      'cnozzleR',
      'cburnL',
      'cburnR',
      'cbrow',
    ].map(part),
  );
  // Fewer seams: body parts merge by material, so the lying figure reads as a few big masses.
  const keep = new Set(['helmet', 'jaw', 'visor', 'beacon', 'pauldronR', 'pauldronL'].map(part));
  m = {
    prims: m.prims
      .filter((q) => !drop.has(q.part))
      .map((q) => (keep.has(q.part) ? q : { ...q, part: 900 + (q.ramp[0] as number) })),
    decals: m.decals.filter((d) => d.grid === G_CHEST),
  };
  m = xformModel(m, lie(roll), [0, 0, 0]);
  m = xformModel(m, I3, mul(axis, 27));
  m = xformModel(m, I3, [0, 0, -lowest(m.prims) - 0.6]);
  // The weapon lies beside the body on the camera side, on its flank so the glow strip shows.
  const ws = WEAPONS[kit.weapon];
  const at = add(mul(side, 13), mul(axis, -7 * ws.scale));
  m.prims.push(
    ...xform(weaponPrims(kit), mm(alongX(axis), rotX(Math.PI / 2)), add(at, [0, 0, 2.6])),
  );
  return m;
}

/** The style test's rifleman (kept as the reference API). */
export function soldierModel(f: Facing, pose: SoldierPose, frame = 0): Model {
  return marineModel('rifleman', f, pose, frame);
}

/** Lowest world z of a set of primitives (their bounding extents). */
function lowest(ps: readonly Prim[]): number {
  let z = Infinity;
  for (const q of ps) {
    const [ax, ay, az] = [q.rot[0][2], q.rot[1][2], q.rot[2][2]];
    const ext =
      q.shape === 'cap'
        ? Math.abs(az) * q.size[1] + q.size[0]
        : Math.abs(ax) * q.size[0] + Math.abs(ay) * q.size[1] + Math.abs(az) * q.size[2];
    z = Math.min(z, q.c[2] - ext * (q.shape === 'ell' ? 0.8 : 1));
  }
  return z;
}

/** World-space primitives for one frame (decals excluded). */
export function soldierPrims(f: Facing, pose: SoldierPose, frame = 0): Prim[] {
  return soldierModel(f, pose, frame).prims;
}

/** One rendered frame of a class (UNIT_CELL square, feet at UNIT_ANCHOR). */
export function marineFrame(
  cls: SoldierClass,
  f: Facing,
  pose: MarinePose,
  frame = 0,
  cinder = false,
): PixelBuffer {
  const m = marineModel(cls, f, pose, frame, cinder);
  return renderPrims(m.prims, {
    w: UNIT_CELL,
    h: UNIT_CELL,
    ox: UNIT_ANCHOR.x,
    oy: UNIT_ANCHOR.y - (pose === 'downed' ? 8 : 0),
    scale: UNIT_SCALE,
    decals: m.decals,
    ...(m.overlays ? { overlays: m.overlays } : {}),
  });
}

/** One rendered frame of the style test's rifleman. */
export function soldierFrame(f: Facing, pose: SoldierPose, frame = 0): PixelBuffer {
  return marineFrame('rifleman', f, pose, frame);
}

/** Rotate a direction with a facing's frame (exported for the lab's facing arrows). */
export function facingScreenDir(f: Facing): V3 {
  return mv(facingFrame(f), [1, 0, 0]);
}
