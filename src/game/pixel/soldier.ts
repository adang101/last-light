/**
 * The UTSC Marine rifleman for the pixel style test: a stocky power-armour build (big helmet, broad
 * pauldrons, heavy boots) described once as primitives in model space (x forward, y to the soldier's
 * left, z up, 1 unit ~ 1 px) and rendered through rig.ts for every facing and pose.
 *
 * Poses: `idle` (low-ready, rifle across the body; 4 frames: a 1 px breath and a visor glint),
 * `aim` (rifle shouldered, staggered stance) and `downed` (face down, rifle dropped beside it,
 * a red distress beacon blinking on the backpack).
 */
import { PixelBuffer } from './buffer';
import { ACCENT, ALERT, ARMOR, GUN, POUCH, SUIT, VISOR, type Ramp } from './palette';
import {
  I3,
  Z_PER_PX,
  add,
  alongX,
  alongZ,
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

// --- the rifle -----------------------------------------------------------------------------------
/** Rifle in its own space: x down the barrel, origin at the top of the pistol grip. */
/** The rifle is sculpted at 1:1 and enlarged a little so it reads at 48 px. */
const RIFLE_SCALE = 1.2;

function rifle(): Prim[] {
  const g = 'rifle';
  const k = RIFLE_SCALE;
  return rifleParts(g).map((q) => ({
    ...q,
    c: mul(q.c, k),
    size: q.shape === 'cap' ? [q.size[0] * k, q.size[1] * k, 0] : mul(q.size, k),
    round: q.round === undefined ? undefined : q.round * k,
  }));
}

function rifleParts(g: string): Prim[] {
  return [
    prim('box', [-7.5, 0, -0.2], [3.6, 1.3, 2.3], GUN, g, { round: 0.8 }), // stock
    prim('box', [2, 0, 0.6], [6.5, 1.7, 2.4], GUN, g, { round: 0.6 }), // receiver
    prim('box', [12.5, 0, 1], [4.5, 1.5, 1.8], GUN, g, { round: 0.6, bias: -1 }), // handguard
    prim('cap', [19, 0, 1.4], [0.95, 2.6, 0], GUN, g, { rot: alongZ([1, 0, 0]), bias: -1 }), // barrel
    prim('box', [4.5, 0, -3.6], [1.6, 1.2, 2.4], GUN, g, { round: 0.5, rot: rotY(-0.25) }), // magazine
    prim('box', [-0.2, 0, -2.4], [1.2, 1.1, 1.8], GUN, g, { round: 0.5, rot: rotY(0.3) }), // grip
    prim('box', [2.2, 0, 3.5], [2.6, 1, 1.1], GUN, g, { round: 0.4, bias: 1 }), // optic
    prim('box', [11.5, -1.4, 1.2], [2.5, 0.5, 0.45], VISOR, 'rifleglow', { glow: 3 }), // charge strip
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
  beacon: number;
}

function body(p: BodyPose): Prim[] {
  const out: Prim[] = [];
  const b = p.breathe + LEG_DROP;
  const up = (v: V3): V3 => [v[0], v[1], v[2] - b];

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
      prim('box', [foot[0] + 1.6, foot[1], 2.6], [5.6, 3.7, 2.6], ARMOR, `boot${s}`, {
        round: 1.2,
        bias: -1,
      }),
      prim('box', [foot[0] + 5.6, foot[1], 1.4], [1.6, 3.5, 1.4], SUIT, `boot${s}`, {
        round: 0.6,
      }),
      slab(knee, ankle, 3.9, 3.7, ARMOR, `shin${s}`),
      prim('ell', add(knee, [2.4, 0, 0.6]), [2.4, 3.1, 3.2], ACCENT, `knee${s}`),
      slab(hip, knee, 4.3, 4.1, ARMOR, `thigh${s}`, { bias: -1 }),
    );
  }

  // Hips, belt and pouches.
  out.push(
    prim('box', up([0, 0, 25.5]), [5.4, 8.2, 3], SUIT, 'hips', { round: 2 }),
    prim('box', up([4.6, 3.6, 25.4]), [1.6, 2.1, 2.1], POUCH, 'pouch', { round: 0.6 }),
    prim('box', up([4.6, -3.6, 25.4]), [1.6, 2.1, 2.1], POUCH, 'pouch', { round: 0.6 }),
    prim('box', up([0.5, 8.4, 25.2]), [2.6, 1.6, 2.3], POUCH, 'pouchS', { round: 0.6 }),
    prim('box', up([0, 0, 30]), [4.8, 6.8, 3.2], SUIT, 'abs', { round: 2 }),
  );

  // Torso: chest plate, collar, backpack.
  out.push(
    prim('box', up([0.4, 0, 36.6]), [6.4, 9.4, 5.6], ARMOR, 'chest', { round: 2.6 }),
    prim('box', up([4.8, 0, 36]), [2.4, 6.4, 3.4], ARMOR, 'chestplate', { round: 1.4 }),
    prim('box', up([6.2, 0, 31.8]), [1.2, 2.8, 1], ACCENT, 'chestmark', { round: 0.4 }),
    prim('box', up([-0.6, 0, 42.4]), [4.6, 6.6, 1.8], SUIT, 'collar', { round: 1.4 }),
    prim('box', up([-7.6, 0, 37]), [3.4, 7.2, 6.4], ARMOR, 'pack', { round: 1.6, bias: -1 }),
    prim('box', up([-11, 3.6, 38]), [0.6, 1.4, 3.6], SUIT, 'packvent', { round: 0.4 }),
    prim('box', up([-11, -3.6, 38]), [0.6, 1.4, 3.6], SUIT, 'packvent', { round: 0.4 }),
  );

  // Helmet: dome, faceplate, visor, crest.
  const h = add(up([0.6, 0, 48.2]), p.head);
  out.push(
    prim('ell', h, [7, 6.8, 6.8], ARMOR, 'helmet'),
    prim('box', add(h, [4.4, 0, -3.4]), [2.8, 5, 2.6], ARMOR, 'helmet', { round: 1.6, bias: -1 }),
    prim('box', add(h, [6, 0, 0.2]), [1.3, 5.2, 1.5], VISOR, 'visor', {
      round: 0.6,
      glow: p.visor,
    }),
    prim('box', add(h, [-0.6, 0, 5.2]), [5.6, 1.3, 1.4], ACCENT, 'crest', { round: 0.6 }),
  );
  if (p.glint)
    out.push(prim('box', add(h, [7, 3.2, 0.7]), [0.6, 1.2, 0.5], VISOR, 'visor', { glow: 4 }));

  // Pauldrons.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const c = up([-0.4, side * 11.4, 41.6]);
    out.push(
      prim('box', c, [6.4, 4.6, 3.4], ACCENT, `pauldron${s}`, {
        rot: rotX(side * -0.42),
        round: 2.6,
      }),
      prim('box', add(c, [0, side * 1.2, -3.2]), [5.8, 4.2, 2], ARMOR, `pauldronRim${s}`, {
        rot: rotX(side * -0.42),
        round: 1.4,
      }),
    );
  }
  if (p.beacon >= 0)
    out.push(
      prim('ell', up([-11.4, 3.2, 41.5]), [1.2, 1.2, 1.2], ALERT, 'beacon', { glow: p.beacon }),
    );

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
      slab(el, hand, 3.4, 3.2, ACCENT, `fore${s}`, { bias: -1, hi: 3 }, [0, 0, 1]),
      prim('box', hand, [2, 1.9, 2], SUIT, `hand${s}`, { round: 0.9 }),
    );
  }

  if (rf) out.push(...xform(rifle(), p.rifleRot, rf));
  return out;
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
      rifleAt: [5.4, -4.6, 37.6 - LEG_DROP],
      rifleRot: AIM_RIFLE_ROT,
      head: [1, -0.6, -0.9],
      visor: 3,
      glint: true,
      beacon: -1,
    };
  if (pose === 'downed')
    return {
      footR: [0, -6.4, 0],
      footL: [3.5, 6.6, 0],
      knee: 1.5,
      breathe: 0,
      rifleAt: null,
      rifleRot: I3,
      handR: [-2, -13, 22],
      handL: [9, 11, 33],
      head: [0, 0, 0],
      visor: 1,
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

/** World-space primitives for one frame. */
export function soldierPrims(f: Facing, pose: SoldierPose, frame = 0): Prim[] {
  const yaw = facingFrame(f);
  let ps = body(poseOf(pose, frame));
  if (pose === 'downed') {
    // Fall face down: up -> forward, chest -> ground, the backpack and its beacon on top.
    // Slewed 22.5 degrees off the facing so a body never lies straight down the camera axis.
    const r = mm(rotZ(Math.PI / 8), mm(rotX(0.1), rotY(Math.PI / 2 - 0.05)));
    ps = xform(ps, r, [-25, -10, 7.6]);
    // The rifle lies on the ground beside the body.
    ps.push(...xform(rifle(), rotZ(0.9), [6, -13, 2.2]));
  }
  return xform(ps, yaw, [0, 0, 0]);
}

/** One rendered frame (UNIT_CELL square, feet at UNIT_ANCHOR). */
export function soldierFrame(f: Facing, pose: SoldierPose, frame = 0): PixelBuffer {
  return renderPrims(soldierPrims(f, pose, frame), {
    w: UNIT_CELL,
    h: UNIT_CELL,
    ox: UNIT_ANCHOR.x,
    oy: UNIT_ANCHOR.y - (pose === 'downed' ? 6 : 0),
    scale: UNIT_SCALE,
  });
}

/** Rotate a direction with a facing's frame (exported for the lab's facing arrows). */
export function facingScreenDir(f: Facing): V3 {
  return mv(facingFrame(f), [1, 0, 0]);
}
