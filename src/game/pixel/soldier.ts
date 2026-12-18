/**
 * The UTSC Marine rifleman for the pixel style test: a stocky power-armour build (big helmet, broad
 * pauldrons, heavy boots) described once as primitives in model space (x forward, y to the soldier's
 * left, z up, 1 unit ~ 1 px) and rendered through rig.ts for every facing and pose.
 *
 * Poses: `idle` (low-ready, rifle across the body; 4 frames: a 1 px breath and a visor glint),
 * `aim` (rifle shouldered, staggered stance) and `downed` (on its back, rolled toward the camera, visor
 * blinking dim, rifle dropped beside it on the camera side, a red distress beacon blinking on the chest). Hand-authored pixel decals
 * (pauldron markings, chest and pack vents, panel lines, comm lights) are pinned to the model and
 * stamped after pixelling, only where that surface faces the viewer.
 */
import { PixelBuffer, type Grid } from './buffer';
import { ACCENT, ALERT, AMBER, ARMOR, GUN, POUCH, SUIT, VISOR, type Ramp } from './palette';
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

export type SoldierPose = 'idle' | 'aim' | 'downed';
export const SOLDIER_POSES: readonly SoldierPose[] = ['idle', 'aim', 'downed'];
export const SOLDIER_FRAMES: Readonly<Record<SoldierPose, number>> = { idle: 4, aim: 1, downed: 2 };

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

// --- the rifle -----------------------------------------------------------------------------------
/** The rifle is sculpted at 1:1 and enlarged so it reads at 48 px (refs carry big guns). */
const RIFLE_SCALE = 1.3;

/** Rifle in its own space: x down the barrel, origin at the top of the pistol grip. */
function rifle(): Prim[] {
  const k = RIFLE_SCALE;
  return rifleParts('rifle').map((q) => ({
    ...q,
    c: mul(q.c, k),
    size: q.shape === 'cap' ? [q.size[0] * k, q.size[1] * k, 0] : mul(q.size, k),
    round: q.round === undefined ? undefined : q.round * k,
  }));
}

function rifleParts(g: string): Prim[] {
  return [
    prim('box', [-7.5, 0, -0.4], [3.4, 1.3, 2.2], GUN, g, { round: 0.8 }), // stock
    prim('box', [2, 0, 0.6], [6.5, 1.8, 2.5], GUN, g, { round: 0.6, rim: true }), // receiver
    prim('box', [12.5, 0, 1], [4.8, 1.6, 1.9], GUN, g, { round: 0.6, bias: -1 }), // handguard
    prim('cap', [20.5, 0, 1.4], [0.95, 3.4, 0], GUN, g, { rot: alongZ([1, 0, 0]), bias: -1 }), // barrel
    prim('box', [23.8, 0, 1.4], [1.1, 1.2, 1.2], GUN, g, { round: 0.3 }), // muzzle brake
    prim('box', [4.6, 0, -3.9], [1.7, 1.3, 2.7], GUN, g, { round: 0.5, rot: rotY(-0.3) }), // magazine
    prim('box', [-0.2, 0, -2.4], [1.2, 1.1, 1.8], GUN, g, { round: 0.5, rot: rotY(0.3) }), // grip
    prim('box', [2.2, 0, 3.6], [2.8, 1, 1.1], GUN, g, { round: 0.4, bias: 1 }), // optic
    prim('box', [11.8, -1.5, 1.1], [3.4, 0.5, 0.5], VISOR, 'rifleglow', { glow: 3 }), // charge strips
    prim('box', [11.8, 1.5, 1.1], [3.4, 0.5, 0.5], VISOR, 'rifleglow', { glow: 3 }),
    prim('box', [3.6, 0, 4.7], [0.8, 0.6, 0.3], VISOR, 'rifleglow', { glow: 2 }), // optic lens
  ];
}

const FOREGRIP: V3 = mul([11, 0, -1.2], RIFLE_SCALE);

// --- the body ------------------------------------------------------------------------------------
interface BodyPose {
  /** Feet positions (x, y) on the ground. */
  footR: V3;
  footL: V3;
  /** Knee bend forward offset. */
  knee: number;
  /** Upper-body drop (breathing), in units. */
  breathe: number;
  /** Rifle origin and frame in model space, or null when dropped. */
  rifleAt: V3 | null;
  rifleRot: M3;
  /** Hands when not holding the rifle. */
  handR?: V3;
  handL?: V3;
  /** Helmet nudge (forward, down) when aiming. */
  head: V3;
  visor: number;
  glint: boolean;
  /** Distress beacon tone (on the chest), or -1. */
  beacon: number;
}

interface Model {
  prims: Prim[];
  decals: Decal[];
}

function body(p: BodyPose): Model {
  const out: Prim[] = [];
  const dec: Decal[] = [];
  const b = p.breathe + LEG_DROP;
  const up = (v: V3): V3 => [v[0], v[1], v[2] - b];
  const decal = (at: V3, n: V3, grid: Grid, minFacing = 0.2): void => {
    dec.push({ at, n, grid, minFacing });
  };

  // Legs (right = -y).
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const foot = side < 0 ? p.footR : p.footL;
    const hip: V3 = [0, side * 4.8, 24 - LEG_DROP];
    const ankle: V3 = [foot[0], foot[1], 4.6];
    const knee: V3 = [
      (hip[0] + ankle[0]) / 2 + p.knee + 1.2,
      (hip[1] + ankle[1]) / 2 + side * 0.6,
      12.6,
    ];
    out.push(
      prim('box', [foot[0] + 1.6, foot[1], 2.6], [5.6, 3.9, 2.6], ARMOR, `boot${s}`, {
        round: 1.2,
        bias: -1,
        rim: true,
      }),
      prim('box', [foot[0] + 5.6, foot[1], 1.4], [1.6, 3.7, 1.4], SUIT, `boot${s}`, {
        round: 0.6,
      }),
      slab(knee, ankle, 4, 3.8, ARMOR, `shin${s}`, { rim: true }),
      prim('ell', add(knee, [2.4, 0, 0.6]), [2.6, 3.2, 3.3], ACCENT, `knee${s}`, { rim: true }),
      slab(hip, knee, 4.4, 4.2, ARMOR, `thigh${s}`, { bias: -1 }),
    );
    decal(add(mul(add(knee, ankle), 0.5), [4, 0, -0.5]), [1, 0, 0], G_PANEL, 0.35);
  }

  // Hips, belt and pouches.
  out.push(
    prim('box', up([0, 0, 25.5]), [5.6, 8.4, 3], SUIT, 'hips', { round: 2 }),
    prim('box', up([0.2, 0, 24.6]), [5.9, 8.7, 1], POUCH, 'belt', { round: 0.8, hi: 2 }),
    prim('box', up([4.8, 4, 25.6]), [1.7, 2.1, 2.2], POUCH, 'pouch', { round: 0.6, rim: true }),
    prim('box', up([4.8, -4, 25.6]), [1.7, 2.1, 2.2], POUCH, 'pouch', { round: 0.6, rim: true }),
    prim('box', up([0.5, 8.8, 25.2]), [2.8, 1.7, 2.4], POUCH, 'pouchS', { round: 0.6, rim: true }),
    prim('box', up([-3.6, -8.2, 25.6]), [2, 1.6, 2], POUCH, 'pouchS', { round: 0.6, rim: true }),
    prim('box', up([0, 0, 30]), [4.8, 6.8, 3.2], SUIT, 'abs', { round: 2 }),
  );
  decal(up([6.1, 0, 24.8]), [1, 0, 0], G_BUCKLE);

  // Torso: chest plate, collar, backpack (with an antenna so the back reads as more than a box).
  out.push(
    prim('box', up([0.4, 0, 36.6]), [6.4, 9.4, 5.6], ARMOR, 'chest', { round: 2.6, rim: true }),
    prim('box', up([4.8, 0, 36.4]), [2.4, 6.6, 3.6], ARMOR, 'chestplate', {
      round: 1.4,
      rim: true,
    }),
    prim('box', up([6.2, 0, 31.8]), [1.2, 2.8, 1], ACCENT, 'chestmark', { round: 0.4 }),
    prim('box', up([-0.6, 0, 42.4]), [4.6, 6.6, 1.8], SUIT, 'collar', { round: 1.4 }),
    prim('box', up([-7.8, 0, 37]), [3.6, 7.4, 6.6], ARMOR, 'pack', { round: 1.6, rim: true }),
    prim('box', up([-8.2, 0, 44]), [2.6, 6, 1], SUIT, 'packtop', { round: 0.6 }),
    prim('box', up([-12, 5.4, 33]), [1.2, 1.6, 2.4], ACCENT, 'packcell', { round: 0.4 }),
    prim('box', up([-12, -5.4, 33]), [1.2, 1.6, 2.4], ACCENT, 'packcell', { round: 0.4 }),
    prim('cap', up([-9.4, -5.6, 48]), [0.55, 3.4, 0], SUIT, 'antenna', { hi: 2 }),
  );
  decal(up([7.2, 0, 37.4]), [1, 0, 0.2], G_CHEST, 0.3);
  decal(up([-11.4, 0, 37.6]), [-1, 0, 0], G_PACK, 0.25);

  // Helmet: dome, faceplate, visor, crest, comm pods.
  const h = add(up([0.6, 0, 48.2]), p.head);
  out.push(
    prim('ell', h, [7, 6.8, 6.8], ARMOR, 'helmet', { rim: true }),
    prim('box', add(h, [4.4, 0, -3.4]), [2.8, 5, 2.6], ARMOR, 'jaw', { round: 1.6, bias: -1 }),
    prim('box', add(h, [6, 0, 0.2]), [1.3, 5.2, 1.5], VISOR, 'visor', {
      round: 0.6,
      glow: p.visor,
    }),
    prim('box', add(h, [-0.6, 0, 5.2]), [5.6, 1.3, 1.4], ACCENT, 'crest', {
      round: 0.6,
      rim: true,
    }),
    prim('ell', add(h, [-0.6, 6.4, -0.8]), [2.4, 1.3, 2.4], ARMOR, 'commL', { bias: -1 }),
    prim('ell', add(h, [-0.6, -6.4, -0.8]), [2.4, 1.3, 2.4], ARMOR, 'commR', { bias: -1 }),
  );
  decal(add(h, [-0.6, 7.6, -0.8]), [0, 1, 0], G_COMM, 0.3);
  decal(add(h, [-0.6, -7.6, -0.8]), [0, -1, 0], G_COMM, 0.3);
  if (p.glint)
    out.push(prim('box', add(h, [7, 3.2, 0.7]), [0.6, 1.2, 0.5], VISOR, 'visor', { glow: 4 }));

  // Pauldrons.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const c = up([-0.4, side * 11.4, 41.6]);
    out.push(
      prim('box', c, [6.6, 4.6, 3.4], ACCENT, `pauldron${s}`, {
        rot: rotX(side * -0.42),
        round: 2.6,
        rim: true,
      }),
      prim('box', add(c, [0, side * 1.2, -3.2]), [5.8, 4.2, 2], ARMOR, `pauldronRim${s}`, {
        rot: rotX(side * -0.42),
        round: 1.4,
      }),
    );
    decal(add(c, [0.4, side * 4.4, 0.2]), [0, side, 0.45], side > 0 ? G_CHEVRON : G_TALLY, 0.25);
  }
  if (p.beacon >= 0)
    out.push(prim('ell', up([7.4, 4, 40]), [1.3, 1.3, 1.3], ALERT, 'beacon', { glow: p.beacon }));

  // Arms (IK to the rifle or to free hands).
  const rf = p.rifleAt;
  const handR = rf ? rf : (p.handR as V3);
  const handL = rf ? add(rf, mv(p.rifleRot, FOREGRIP)) : (p.handL as V3);
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const sh = up([-0.4, side * 10.4, 38.6]);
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
        p.rifleAt ? ACCENT : ARMOR,
        `fore${s}`,
        { bias: -1, hi: 3, rim: true },
        [0, 0, 1],
      ),
      prim('box', hand, [2, 1.9, 2], SUIT, `hand${s}`, { round: 0.9 }),
    );
  }

  if (rf) out.push(...xform(rifle(), p.rifleRot, rf));
  return { prims: out, decals: dec };
}

/** Shorter legs for the stocky build: everything above the hips sits this much lower. */
const LEG_DROP = 3;

const IDLE_RIFLE_ROT = alongX(norm([0.6, 0.72, -0.36]));
const AIM_RIFLE_ROT = alongX(norm([1, 0.02, -0.02]));

function poseOf(pose: SoldierPose, frame: number): BodyPose {
  const breath = pose === 'idle' && (frame === 2 || frame === 3) ? Z_PER_PX : 0;
  if (pose === 'aim')
    return {
      footR: [-3.5, -7, 0],
      footL: [4.5, 6.4, 0],
      knee: 0.5,
      breathe: 0,
      rifleAt: [1.4, -4.6, 37.6 - LEG_DROP],
      rifleRot: AIM_RIFLE_ROT,
      head: [1, -0.6, -0.9],
      visor: 3,
      glint: true,
      beacon: -1,
    };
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
  return {
    footR: [-0.5, -6.6, 0],
    footL: [0.5, 6.6, 0],
    knee: 0,
    breathe: breath,
    rifleAt: [6.4, -5.4, 31.4 - LEG_DROP - breath],
    rifleRot: IDLE_RIFLE_ROT,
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
  };
}

/** World-space primitives and decals for one frame. */
export function soldierModel(f: Facing, pose: SoldierPose, frame = 0): Model {
  const yaw = facingFrame(f);
  let m = body(poseOf(pose, frame));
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
    ['antenna', 'pouch', 'pouchS', 'commL', 'commR', 'kneeR', 'kneeL', 'chestmark', 'belt'].map(
      part,
    ),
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
  // The rifle lies beside the body on the camera side, on its flank so the glow strip shows.
  const at = add(mul(side, 13), mul(axis, -7 * RIFLE_SCALE));
  m.prims.push(...xform(rifle(), mm(alongX(axis), rotX(Math.PI / 2)), add(at, [0, 0, 2.6])));
  return m;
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

/** One rendered frame (UNIT_CELL square, feet at UNIT_ANCHOR). */
export function soldierFrame(f: Facing, pose: SoldierPose, frame = 0): PixelBuffer {
  const m = soldierModel(f, pose, frame);
  return renderPrims(m.prims, {
    w: UNIT_CELL,
    h: UNIT_CELL,
    ox: UNIT_ANCHOR.x,
    oy: UNIT_ANCHOR.y - (pose === 'downed' ? 8 : 0),
    scale: UNIT_SCALE,
    decals: m.decals,
  });
}

/** Rotate a direction with a facing's frame (exported for the lab's facing arrows). */
export function facingScreenDir(f: Facing): V3 {
  return mv(facingFrame(f), [1, 0, 0]);
}
