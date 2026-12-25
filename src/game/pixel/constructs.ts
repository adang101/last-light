/**
 * The Aegis roster in pixel art: every construct but the Sentinel's own body (aegis.ts, which also has the kit these
 * are built from). Bible: Enemy roster, Pixel art direction. The machines the Precursors left to guard Eden: exact,
 * old, not evil. Each posture says what the machine is for. Every builder returns the body in model space (x forward,
 * y left, z up) for the poses a body owns: `idle` (4 frames), `walk` (posed from `phase`, any number of frames), `aim`
 * and `shoot` (the discharge, then the recoil dying away); `hit` and the destroyed pose are made from the idle body
 * (units.ts).
 *
 *   mote       Mote: a hooded eye with three slow blades behind it.
 *   skitter    Picket: a low six-legged wedge, a stinger arched over it.
 *   warden     Sentinel: the wall with a lance (aegis.ts).
 *   sentry     Lancer: the tall marksman, one round lens, a rifle as long as its body, vanes down its back.
 *   stalker    Stalker: a crouched blade, two sickles of light; `cloak` is the same body as a translucent shimmer.
 *   colossus   Bulwark: a brute, all shoulders, a cannon and a fist; the core is open at its back (the weak spot).
 *              `enraged` stands its shells open and burns ember.
 *   walker     Breaker: a siege tripod with a cannon longer than its hull; `crippled` sits on its broken legs.
 *   skiff      Skiff: a manta with scythe wings, hovering a tile and a half up.
 *   hierarch   Castellan: the one that commands, robed in blades before a great halo, a maul in its hand.
 *   kel_vas    Kel-Vas, Sentinel Prime: horned, mantled, a greatblade and the shards of its overshield.
 */
import { flashGrid, swapRamp, type Model } from './model';
import { EMBER, GHOST, PEARL, TEAL, VIOLET, type Ramp } from './palette';
import {
  ARC_FLASH,
  aegisLeg,
  frameBox,
  idleBob,
  light,
  p,
  place,
  plate,
  pulseAt,
  recoil,
  seam,
  sentinel,
  shoulder,
  step,
  stepBob,
  strut,
  turn,
} from './aegis';
import {
  add,
  alongZ,
  cross,
  len,
  mm,
  mul,
  mv,
  norm,
  rotX,
  rotY,
  rotZ,
  sub,
  type M3,
  type Prim,
  type V3,
} from './rig';

export type BodyPose = 'idle' | 'walk' | 'aim' | 'shoot';
/** `phase` is how far through the pose's loop the frame is (0 to 1): a walk works for any number of frames. */
export type Build = (pose: BodyPose, frame: number, phase?: number) => Model;

const teal4 = (r: Ramp = TEAL): Ramp => [r[1], r[2], r[3], r[4]] as Ramp;
const shot = (at: V3, r: Ramp = TEAL, big = false): Model['overlays'] => [
  { at, grid: big ? flashGrid(teal4(r), true) : r === TEAL ? ARC_FLASH : flashGrid(teal4(r)) },
];

// --- Mote ---------------------------------------------------------------------------------------
/** A watching eye under a hooded shell, three long blades turning slowly behind it. */
export const mote: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const kick = recoil(pose, frame) * 1.6;
  const z = 21 + (pose === 'walk' ? -stepBob(phase / 2) : idleBob(pose === 'idle' ? frame : 0));
  const c: V3 = [-kick, 0, z];
  const lean = rotY(pose === 'walk' ? 0.3 : aiming ? 0 : 0.1);
  const at = (x: number, y: number, h: number): V3 => add(c, mvTilt(lean, [x, y, h]));
  // The blades turn a third of a circle a loop, so the loop closes; they snap shut round the eye to fire.
  const spin = aiming ? Math.PI / 6 : (phase * 2 * Math.PI) / 3 + Math.PI / 6;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * 2 * Math.PI) / 3;
    const d = (r: number, x: number, w: number): V3 =>
      at(x, r * Math.cos(a + w), r * Math.sin(a + w));
    const far = aiming ? 9.4 : 12.4;
    out.push(
      plate(
        d(4.4, -2, 0),
        d(far, aiming ? 3 : -3.4, 0.42),
        2.6,
        1.1,
        [0.25, 0.6],
        `m-blade${i}`,
        [1, 0, 0],
      ),
    );
  }
  out.push(
    p('ell', at(-0.4, 0, 0), [5.6, 5.8, 5.6], VIOLET, 'm-core', { hi: 2, rot: lean }),
    p('ell', at(3.8, 0, -0.8), [2.8, 4.2, 4], TEAL, 'm-eye', { glow: Math.min(3, pulse) }),
    p('ell', at(6, 0, -0.8), [1.4, 1.8, 1.8], TEAL, 'm-eye', { glow: 4 }),
    // the hood, a cheek a side and a keel under the eye
    plate(at(3.6, 0, 5), at(-6.4, 0, 4.6), 5, 1.8, [0.6, 0.9], 'm-hood', [0, 0, 1], {
      bias: 1,
    }),
    plate(at(2.4, 0, -4.6), at(-4.4, 0, -6.6), 3, 1.4, [0.3, 0.7], 'm-keel', [0, 0, 1]),
  );
  for (const side of [-1, 1] as const)
    out.push(
      plate(
        at(2, side * 5.4, 1.6),
        at(-6.6, side * 5, 1),
        1.1,
        3,
        [0.8, 0.35],
        `m-cheek${side}`,
        [0, 0, 1],
      ),
    );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(at(9, 0, -0.4)) } : {}),
  };
};

// --- Picket (skitter) ---------------------------------------------------------------------------
/** Low and fast: a wedge of overlapping plates slung between six high-kneed blades, a stinger arched over it. */
export const skitter: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const kick = recoil(pose, frame);
  const bz = 9 + (aiming ? 1.8 : 0) - (walking ? stepBob(phase) * 0.6 : idleBob(frame) * 0.6);
  const B = (x: number, y: number, h: number): V3 => [x - kick, y, bz + h];
  out.push(
    p('ell', B(0, 0, -0.8), [9.4, 5.8, 3.4], VIOLET, 'k-body', { hi: 2 }),
    light(B(-1.2, 0, 3.6), [6, 1.1, 1], 'k-seam', pulse),
    // three plates a side, overlapping like tiles, the light running down between them
    plate(B(10.4, 0, 0.6), B(3.4, 0, 3), 1.6, 1.4, [2.4, 1.2], 'k-brow', [0, 0, 1], { bias: 1 }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      plate(B(5, side * 3.4, 2.4), B(-2.6, side * 3.9, 3.4), 3.2, 1.5, 1.1, `k-tile1${side}`, [
        0,
        side * 0.5,
        1,
      ]),
      plate(
        B(-1.6, side * 3.2, 2.4),
        B(-9, side * 2, 2.6),
        2.6,
        1.3,
        [0.4, 0.8],
        `k-tile2${side}`,
        [0, side * 0.5, 1],
      ),
      // the jaws: two blades reaching past the eye
      plate(
        B(7, side * 2.6, -1),
        B(13.4, side * 1.4, -3.4),
        0.9,
        1.3,
        0.3,
        `k-jaw${side}`,
        [0, 0, 1],
      ),
    );
  out.push(
    light(B(9.4, 0, -0.5), [1.6, 2.9, 1.3], 'k-eye', 3),
    strut(B(6, 0, -3), B(12.6, 0, -3.2), 0.8, 'k-gun'),
  );
  // Tail: it hangs back while the Picket runs, and strikes forward over its head when it fires.
  const sway = pose === 'idle' ? ([0, 1.2, 0, -1.2][frame % 4] as number) : 0;
  const t = aiming ? 1 : walking ? -0.5 : 0;
  const t0 = B(-7.4, 0, 1.6);
  const t1 = B(-12.4, sway * 0.4, 6);
  const t2 = B(-12 + t * 3, sway, 12.4);
  const t3 = B(-6.4 + t * 6, sway, 16 - Math.abs(t) * 0.6);
  out.push(
    strut(t0, t1, 1.4, 'k-tail'),
    plate(add(t0, [-1, 0, 1]), add(t1, [-0.6, 0, 0.6]), 1.9, 1.5, 0.8, 'k-tail1', [0, 0, 1]),
    plate(t1, t2, 1.6, 1.5, 0.75, 'k-tail2'),
    plate(t2, t3, 1.4, 1.3, 0.5, 'k-tail3', [0, 0, 1], { bias: 1 }),
    p('ell', add(t3, [1.4, 0, -1.4]), [1.7, 1.1, 1.7], TEAL, 'k-tip', { glow: pulse + 1 }),
  );
  // Six legs: an alternating tripod, each a high knee and a long blade down to a point.
  for (const side of [-1, 1] as const)
    for (const i of [-1, 0, 1] as const) {
      const tri = (i + (side < 0 ? 0 : 1) + 2) % 2;
      const st = walking ? step(phase + tri * 0.5, 3, 3.4) : { dx: 0, lift: 0, up: 0 };
      const root = B(i * 5, side * 3.6, -1);
      const knee = B(i * 7 + st.dx * 0.6, side * 10.4, 4.4 + st.lift * 0.5);
      const foot: V3 = [i * 10 + st.dx, side * 14.4, 0.8 + st.lift];
      const n = `${side}${i}`;
      out.push(
        strut(root, knee, 1.1, `k-thigh${n}`),
        plate(add(root, [0, side, 1]), add(knee, [0, 0, 1]), 1.5, 1.1, 0.8, `k-leg${n}`, [0, 0, 1]),
        plate(add(knee, [0, 0, 1.4]), foot, 1.3, 1.5, [0.35, 0.25], `k-shin${n}`, [0, side, 0]),
      );
    }
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(B(15, 0, -3.2)) } : {}),
  };
};

// --- Sentinel (warden) --------------------------------------------------------------------------
export const warden: Build = (pose, frame, phase) => sentinel(frame, pose, phase);

// --- Kel-Vas, Sentinel Prime -----------------------------------------------------------------------
/**
 * The Sentinel's body a head taller and stripped of its shield wall: a crown of three horns, a mantle of long blades
 * that hangs to its heels and spreads as it moves, a greatblade in one hand and the shards of its overshield turning
 * about the other.
 */
export const kelVas: Build = (pose, frame, phase = frame / 4) => {
  const m = sentinel(frame, pose, phase, true);
  const out = m.prims;
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const kick = recoil(pose, frame) * 2;
  const bob = walking ? stepBob(phase) : pose === 'idle' ? idleBob(frame) : 1;
  const hi = (v: V3): V3 => [v[0] - kick * 0.5, v[1], v[2] - bob];
  const head = hi([2.4, 0, 57.6]);
  // the crown: a tall middle blade and two horns that rise and hook back
  out.push(
    plate(
      add(head, [1, 0, 4.6]),
      add(head, [-7, 0, 17]),
      1.3,
      3,
      [0.5, 0.2],
      'kv-crown',
      [1, 0, 1],
      {
        bias: 1,
      },
    ),
  );
  for (const side of [-1, 1] as const)
    out.push(
      plate(
        add(head, [-0.6, side * 3.6, 3]),
        add(head, [-4, side * 9.4, 8.4]),
        1.3,
        2.3,
        [0.8, 0.8],
        `kv-horn${side}`,
        [1, 0, 1],
      ),
      plate(
        add(head, [-3.6, side * 9, 7.4]),
        add(head, [-7.4, side * 9.6, 17]),
        1.1,
        1.9,
        [0.4, 0.2],
        `kv-horntip${side}`,
        [1, 0, 0],
        { bias: 1 },
      ),
    );
  // the mantle: seven blades from the shoulders to the heels, dark within, lit down the middle
  const trail = walking ? 5 + 1.6 * Math.sin(phase * 4 * Math.PI) : aiming ? 1 : 2;
  const wide = pose === 'idle' && frame % 4 === 2 ? 1 : 0;
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
    const k = Math.abs(i);
    const top = hi([-6.6 + k * 0.7, i * 3.9, 54 - k * 0.8]);
    const low = hi([-10.4 - trail + k * 1.2, i * (5.4 + wide * 0.4), 11 + (k % 2) * 5 + k * 2]);
    out.push(
      plate(top, low, 3.1, 1, [k === 0 ? 0.5 : 0.75, 0.8], `kv-mantle${i}`, [1, 0, 0], {
        bias: k % 2 ? -1 : 0,
      }),
    );
  }
  out.push(
    light(hi([-9.6 - trail * 0.4, 0, 42]), [0.8, 1, 8], 'kv-mantleglow', pulse),
    frameBox(hi([-4.6, 0, 40]), [1.6, 12, 12], 'kv-mantlein'),
    // a high collar behind the head
    plate(hi([-3, -8.6, 57]), hi([-3, 8.6, 57]), 1.4, 3, 1, 'kv-gorget', [0, 0, 1]),
  );
  // the greatblade: a heavy single edge, light down its length
  const shR = hi([-1, -11, 49]);
  const elR = aiming ? hi([2, -14.6, 42]) : hi([-1, -15.6, 40]);
  const grip = aiming ? hi([10 - kick * 1.4, -11, 44]) : hi([6, -16, 33]);
  const dir: V3 = aiming ? [0.985, 0.12, 0.12] : [0.5, -0.12, -0.86];
  const up: V3 = aiming ? [0, 0, 1] : [0.86, 0, 0.5];
  const g = (t: number, u = 0): V3 => add(add(grip, mul(dir, t)), mul(up, u));
  out.push(
    strut(shR, elR, 2.3, 'upperR'),
    strut(elR, grip, 2.1, 'lowerR'),
    plate(add(elR, [-1, -0.8, 1.6]), add(grip, [-1, -0.8, 1.6]), 3, 2.3, 0.85, 'foreR', [0, 0, 1]),
    p('box', g(1.6), [1.6, 4.6, 1.5], VIOLET, 'kv-guard', {
      rot: alongZ(dir, up),
      hi: 2,
      rim: true,
    }),
    plate(g(2, 1.4), g(aiming ? 25 : 31, 0.6), 1.2, 2.4, [0.6, 0.35], 'kv-blade', up, { bias: 1 }),
    light(g(aiming ? 11 : 13, -1.4), [1, 1, aiming ? 9 : 11], 'kv-edge', pulse + 1, {
      rot: alongZ(dir, up),
    }),
  );
  // the overshield's projector: a gauntlet and four shards standing round it
  const shL = hi([-1, 11, 49]);
  const elL = aiming ? hi([2, 15, 41]) : hi([0, 15.4, 39]);
  const handL = aiming ? hi([12, 13, 43]) : hi([8, 14.6, 35]);
  out.push(
    strut(shL, elL, 2.3, 'upperL'),
    strut(elL, handL, 2.1, 'lowerL'),
    plate(add(elL, [-1, 1, 1.6]), add(handL, [-1, 0.6, 1.6]), 3, 2.3, 0.85, 'foreL', [0, 0, 1]),
    p('ell', add(handL, [2, 0, 0]), [2, 2.3, 2.3], TEAL, 'kv-emitter', { glow: pulse + 1 }),
  );
  const turnBy = phase * (Math.PI / 2) + Math.PI / 4;
  for (let i = 0; i < 4; i++) {
    const a = turnBy + (i * Math.PI) / 2;
    const d: V3 = [0.24, Math.cos(a), Math.sin(a)];
    out.push(
      plate(
        add(handL, add([3.4, 0, 0], mul(d, 4.4))),
        add(handL, add([2, 0, 0], mul(d, 10.4))),
        1.9,
        0.9,
        [0.3, 0.8],
        `kv-shard${i}`,
      ),
    );
  }
  if (pose === 'shoot' && frame === 0) m.overlays = [{ at: g(27), grid: ARC_FLASH }];
  return m;
};

// --- Lancer (sentry) ----------------------------------------------------------------------------
/** A tall marksman: one great lens for a face, a rifle as long as its body, long vanes hanging down its back. */
export const sentry: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const bob = walking ? stepBob(phase) : pose === 'idle' ? idleBob(frame) : 2.4;
  const kick = recoil(pose, frame) * 2.4;
  const hi = (v: V3): V3 => [v[0] - kick * 0.6, v[1], v[2] - bob];
  for (const side of [-1, 1] as const)
    out.push(
      ...aegisLeg(
        side,
        walking
          ? step(phase + (side < 0 ? 0 : 0.5), 6.4, 4)
          : { dx: aiming ? side * 5 : side * 1.6, lift: 0, up: 0 },
        { hip: [-1, side * 4, 32 - bob * 0.6], out: 5.6, k: 1.06, w: 0.8, pulse },
      ),
    );
  // A wasp waist under a narrow chest that leans into the shot.
  const chest = hi([1, 0, 47]);
  out.push(
    frameBox(hi([-1, 0, 33]), [3, 4.6, 2.4], 'pelvis'),
    strut(hi([-1.2, 0, 32]), hi([0, 0, 42]), 2.5, 'waist'),
    plate(hi([2.4, 0, 36]), hi([4.4, 0, 25]), 2.5, 1.1, [0.3, 0.8], 'tasset', [1, 0, 0], {
      bias: -1,
    }),
    frameBox(add(chest, [-0.6, 0, 0]), [3.4, 5, 5.6], 'drum', { round: 1.8 }),
    light(add(chest, [3.4, 1.7, 0.4]), [0.8, 1, 4.6], 'keel', pulse + 1),
    // one long breastplate and a short one: the keel of light runs off centre, clear of the rifle's stock
    plate(add(chest, [2.6, -2.4, 6.4]), add(chest, [4, -1.2, -7]), 3.6, 1.7, [0.5, 0.8], 'breastR'),
    plate(add(chest, [2.4, 4.4, 6]), add(chest, [3.4, 3.4, -2.4]), 2, 1.5, [0.7, 0.8], 'breastL'),
    plate(
      add(chest, [2.4, 0, 8.4]),
      add(chest, [-3.4, 0, 7]),
      5.4,
      1.2,
      [0.8, 0.8],
      'yoke',
      [0, 0, 1],
    ),
  );
  // The vanes: four long plates down the back, split by light; they trail as it moves.
  const trail = walking ? 3 : aiming ? -kick : 0;
  for (const side of [-1, 1] as const)
    out.push(
      plate(
        add(chest, [-3.6, side * 2.6, 7]),
        add(chest, [-8 - trail, side * 3.6, -21]),
        2.3,
        1,
        [0.3, 0.8],
        `vane${side}`,
      ),
      plate(
        add(chest, [-2.6, side * 6, 6]),
        add(chest, [-6.4 - trail * 1.3, side * 9, -14]),
        2,
        0.9,
        [0.25, 0.8],
        `vane2${side}`,
        [1, 0, 0],
        { bias: -1 },
      ),
    );
  out.push(
    seam(add(chest, [-4.4, 0, 4]), add(chest, [-7 - trail, 0, -13]), 'vaneglow', pulse, 0.8),
  );
  // Head: a long flat sensor block, the lens low and off centre, two antennae swept back.
  const head = hi([3.4, 0, 60]);
  out.push(
    strut(add(head, [-3, 0, -6]), add(head, [-1.6, 0, 0]), 1.6, 'neck'),
    frameBox(add(head, [0.4, 0, -0.4]), [3.6, 2.6, 2.8], 'face'),
    p('ell', add(head, [4.4, -0.4, -0.5]), [1.6, 2.6, 2.6], TEAL, 'eye', { glow: 2 }),
    p('ell', add(head, [5.4, -0.4, -0.4]), [1.2, 1.5, 1.5], TEAL, 'eye', { glow: 4 }),
    plate(
      add(head, [3.6, 0, 3.2]),
      add(head, [-6.6, 0, 2.6]),
      2.8,
      1.4,
      [0.7, 0.8],
      'helm',
      [0, 0, 1],
      { bias: 1 },
    ),
    plate(add(head, [4.2, 0, -2.6]), add(head, [-2.4, 0, -3.2]), 1.9, 1, 0.7, 'jaw', [0, 0, 1]),
    plate(
      add(head, [2, 2.7, 0.6]),
      add(head, [-4.4, 2.9, 0.6]),
      1,
      1.8,
      [0.7, 0.6],
      'earL',
      [0, 0, 1],
    ),
    plate(
      add(head, [2, -2.7, 0.6]),
      add(head, [-4.4, -2.9, 0.6]),
      1,
      1.8,
      [0.7, 0.6],
      'earR',
      [0, 0, 1],
    ),
    plate(
      add(head, [-3, 2.4, 3]),
      add(head, [-15, 4.6, 8.4]),
      0.8,
      1.5,
      [0.6, 0.3],
      'fin1',
      [0, 0, 1],
      { bias: 1 },
    ),
    plate(
      add(head, [-3, -2.4, 3]),
      add(head, [-12, -4.4, 4.6]),
      0.8,
      1.4,
      [0.6, 0.3],
      'fin2',
      [0, 0, 1],
      { bias: 1 },
    ),
  );
  // The rifle: heavy at the breech, two long rails closing on a beam channel, a ring of light at the muzzle.
  const dir: V3 = aiming ? [1, 0.05, 0.01] : [0.3, 0.42, 0.86];
  const grip: V3 = aiming ? hi([7 - kick, -4.4, 47.4]) : hi([8, -6, 36]);
  const up: V3 = aiming ? [0, 0, 1] : [0.95, -0.1, -0.3];
  const g = (t: number, u = 0): V3 => add(add(grip, mul(dir, t)), mul(up, u));
  const rot = alongZ(dir, up);
  out.push(
    p('box', g(0), [2, 2.4, 6], VIOLET, 'l-breech', { rot, round: 0.6, hi: 2, rim: true }),
    plate(g(-6, 1.4), g(9, 1.9), 2, 1.5, [0.8, 0.8], 'l-top', up),
    plate(g(-12, -0.6), g(-5, 0), 1.6, 2.6, [0.9, 0.7], 'l-stock', up),
    plate(g(8, 1.8), g(29, 1.4), 1.4, 1.1, [0.6, 0.7], 'l-rail', up),
    plate(g(4, -1.8), g(24, -1.4), 1.3, 1, [0.6, 0.7], 'l-rail2', up),
    seam(g(6), g(26), 'l-beam', pulse + (aiming ? 1 : 0), 0.9),
    plate(g(1, 4.4), g(8, 4.4), 1.1, 1.2, 0.8, 'l-scope', up),
  );
  // Arms: the right one bare at the grip, the left under a shell that is its shield when it fires.
  const handR = g(-2, -1.6);
  const handL = g(11, -1.6);
  const shR = hi([-0.4, -7.4, 52]);
  const shL = hi([-0.4, 7.4, 52]);
  const elR = add(mul(add(shR, handR), 0.5), [-3, -4, -3]);
  const elL = add(mul(add(shL, handL), 0.5), [-1, 3.4, -4]);
  out.push(
    strut(shR, elR, 1.7, 'upperR'),
    strut(elR, handR, 1.5, 'lowerR'),
    plate(add(elR, [0, 0, 1]), add(handR, [-1, 0, 1]), 2, 1.7, [0.8, 0.8], 'foreR', [0, 0, 1]),
    plate(
      add(shR, [-0.6, 2, 2.6]),
      add(shR, [-0.6, -5, -1.4]),
      3.6,
      1.4,
      [0.6, 0.8],
      'shellR',
      [0, 0, 1],
    ),
    strut(shL, elL, 1.7, 'upperL'),
    strut(elL, handL, 1.5, 'lowerL'),
    ...place(shoulder(1, 'shellL', pulse, 0.86), rotZ(aiming ? 0.35 : 0.1), hi([0, 5, 55.4])),
    // the gauntlet: a long narrow plate along the forearm
    plate(
      add(elL, [1, 1.8, 6.4]),
      add(elL, [3.4, 2.6, -10]),
      3.3,
      1.1,
      [0.35, 0.8],
      'l-shield',
      [0.8, 1, 0],
    ),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(g(31.4)) } : {}),
  };
};

// --- Stalker ------------------------------------------------------------------------------------
/** A crouched blade: a flat body slung forward between its knees, two sickles of light, a mane of fins. */
export const stalker: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const cut = pose === 'shoot' ? ([1, 0.7][frame] ?? 0.3) : 0;
  const bob = walking ? stepBob(phase) : pose === 'idle' ? idleBob(frame) : -1;
  const hi = (v: V3): V3 => [v[0] + cut * 4, v[1], v[2] - bob];
  for (const side of [-1, 1] as const)
    out.push(
      ...aegisLeg(
        side,
        walking
          ? step(phase + (side < 0 ? 0 : 0.5), 8, 4)
          : { dx: aiming ? side * 5 : side * 2.4, lift: 0, up: 0 },
        { hip: [-5, side * 4, 23 - bob * 0.5], out: 8.8, k: 0.84, w: 0.84, pulse },
      ),
    );
  // A long low torso: ribs of plate over the frame, pitched so the head leads.
  const T = (x: number, y: number, h: number): V3 => {
    const q = mvTilt(rotY(0.34), [x, y, h]);
    return hi([q[0], q[1], q[2] + 29]);
  };
  out.push(
    frameBox(hi([-5, 0, 24]), [3.2, 5, 2.6], 'pelvis'),
    strut(hi([-6, 0, 24]), T(6, 0, 0), 3.4, 's-spine'),
    plate(T(9, 0, 2.6), T(-1.6, 0, 3.4), 5, 1.9, [0.8, 0.9], 's-back1', [0, 0, 1], { bias: 1 }),
    plate(T(-0.6, 0, 2.4), T(-9.6, 0, 1.4), 4.2, 1.7, [0.45, 0.7], 's-back2', [0, 0, 1]),
    plate(T(8, 0, -3), T(0, 0, -4), 3.4, 1.4, 0.5, 's-keel', [0, 0, 1], { bias: -1 }),
    p('ell', T(4, 0, -1), [4.4, 5.2, 2], TEAL, 's-core', { glow: pulse, rot: rotY(0.34) }),
  );
  // The mane: four fins down the spine, laid back when it runs, raised when it strikes.
  const raise = aiming ? 5 : walking ? 0 : 2.4;
  for (let i = 0; i < 4; i++)
    out.push(
      plate(
        T(7 - i * 4, 0, 3.6),
        T(1.4 - i * 4.4, 0, 7 + raise - i * 0.9),
        0.9,
        2.4 - i * 0.2,
        [0.5, 0.25],
        `s-fin${i}`,
        [1, 0, 0.6],
      ),
    );
  // Head: a long narrow wedge, a single slash of light down each side.
  const head = hi([14, 0, 27.6 + (aiming ? 1.6 : 0)]);
  out.push(
    strut(T(8, 0, 0), add(head, [-2, 0, 0]), 1.8, 'neck'),
    frameBox(add(head, [0, 0, -0.6]), [3.6, 2.2, 1.8], 'face'),
    plate(
      add(head, [-3.6, 0, 2.6]),
      add(head, [6, 0, -0.4]),
      2.9,
      1.3,
      [0.3, 0.7],
      's-head',
      [0, 0, 1],
      {
        bias: 1,
      },
    ),
    light(add(head, [2, 0, -0.6]), [2.4, 2.5, 0.9], 's-eye', 3, { rot: rotY(0.3) }),
  );
  // Arms: high shoulders, long forearms, and out of each wrist a sickle of light as long as the forearm.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const sh = hi([4, side * 6, 32]);
    const strike = aiming && side < 0;
    const el = hi(
      aiming ? (strike ? [8, side * 12, 37] : [6, side * 13, 30]) : [1, side * 12.4, 30],
    );
    const hand = hi(
      strike
        ? [14 + cut * 3, side * (9 - cut * 7), 40 - cut * 14]
        : aiming
          ? [13, side * 11, 24]
          : [9, side * 12, 20],
    );
    const tip = add(
      hand,
      strike
        ? [10, side * (1 - cut * 9), 7 - cut * 13]
        : aiming
          ? [9, side * -2, -8]
          : [5, side * 1.4, -14],
    );
    const mid = add(mul(add(hand, tip), 0.5), strike ? [3, side * 2, 2] : [3.4, side * 1.6, 1]);
    const tone = strike && pose === 'shoot' && frame === 0 ? 4 : pulse;
    out.push(
      strut(sh, el, 1.7, `upper${s}`),
      strut(el, hand, 1.6, `lower${s}`),
      plate(
        add(sh, [-1.6, side * 0.6, 3]),
        add(el, [-2.6, side * 1.2, 1.4]),
        3.2,
        1.4,
        [0.5, 0.7],
        `shell${s}`,
        [0, 0, 1],
      ),
      plate(
        add(el, [-3.4, 0, 3]),
        add(hand, [0.4, 0, 0.6]),
        1.7,
        1.9,
        [1, 0.8],
        `fore${s}`,
        [0, 0, 1],
      ),
      p(
        'box',
        mul(add(hand, mid), 0.5),
        [0.7, 1.7, len(sub(mid, hand)) / 2 + 0.7],
        TEAL,
        `s-blade${s}`,
        {
          rot: alongZ(sub(mid, hand), [1, 0, 0.3]),
          glow: tone,
          endScale: [1, 0.9],
        },
      ),
      p(
        'box',
        mul(add(mid, tip), 0.5),
        [0.7, 1.5, len(sub(tip, mid)) / 2 + 0.4],
        TEAL,
        `s-blade${s}`,
        {
          rot: alongZ(sub(tip, mid), [1, 0, 0.3]),
          glow: Math.min(4, tone + 1),
          endScale: [0.8, 0.15],
        },
      ),
    );
  }
  return { prims: out, decals: [] };
};

/** The cloaked Stalker: the same body as a translucent shimmer (alpha in the GHOST ramp). */
export const stalkerCloak: Build = (pose, frame, phase) => {
  const m = stalker(pose, frame, phase);
  let ps = swapRamp(m.prims, PEARL, GHOST);
  ps = swapRamp(ps, VIOLET, GHOST);
  ps = ps.map((q) =>
    q.ramp === TEAL
      ? { ...q, ramp: GHOST, glow: q.glow === undefined ? 3 : Math.min(3, q.glow) }
      : q,
  );
  return { prims: ps.map((q) => ({ ...q, rim: false, under: false, bias: 0 })), decals: [] };
};

// --- Bulwark (colossus) -------------------------------------------------------------------------
/**
 * A brute: shoulders wider than it is tall at the hip, a head sunk between them, one fist like a gate and one grav
 * cannon. Its back is open round the core (the weak spot). Enraged, its shells stand open and everything behind them
 * burns ember.
 */
function bulwark(pose: BodyPose, frame: number, phase: number, enraged: boolean): Model {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const bob = walking ? stepBob(phase) : pose === 'idle' ? idleBob(frame) : 1;
  const kick = recoil(pose, frame) * 2.4;
  const heave = walking ? Math.sin(phase * 2 * Math.PI) * 1.4 : 0;
  const lean = enraged ? 2.4 : 0;
  const hi = (v: V3): V3 => [v[0] - kick * 0.6 + lean * (v[2] / 40), v[1] + heave, v[2] - bob];
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const st = walking
      ? step(phase + (side < 0 ? 0 : 0.5), 5, 3.4, 0.6, 1.3)
      : { dx: aiming ? side * 3 : side * 1, lift: 0, up: 0 };
    const hip: V3 = [0, side * 6.4, 20 - bob * 0.5];
    const knee: V3 = [3.6 + st.dx * 0.6 + st.up, side * 9.6, 12.4 + st.lift * 0.7];
    const foot: V3 = [0.6 + st.dx, side * 10, 2.2 + st.lift];
    out.push(
      strut(hip, knee, 3.6, `b-thighbone${s}`),
      strut(knee, add(foot, [0, 0, 2]), 3.2, `b-shinbone${s}`),
      plate(
        add(hip, [3, side * 0.8, 3]),
        add(knee, [2.4, side * 0.4, 2]),
        4.8,
        2.6,
        0.8,
        `b-thigh${s}`,
        [1, 0, 0],
        {
          bias: -1,
        },
      ),
      plate(add(knee, [3.4, 0, 3.4]), add(knee, [2.6, 0, -3]), 3.6, 1.7, 0.7, `b-cop${s}`),
      plate(
        add(knee, [0.4, 0, -2]),
        add(foot, [2, 0, 0.6]),
        3.8,
        3,
        1.35,
        `b-greave${s}`,
        [1, 0, 0],
        {
          bias: -1,
        },
      ),
      plate(add(knee, [-3, 0, -1]), add(foot, [-4, 0, 1]), 3.4, 1.6, 1.2, `b-calf${s}`),
      // three blunt toes and a heel: it stands like a building
      ...[-1, 0, 1].map((t) =>
        plate(
          add(foot, [2.6, t * 3, 0.8]),
          add(foot, [9 - Math.abs(t), t * 4.2, -0.6]),
          1.7,
          2.2,
          [0.7, 0.6],
          `b-toe${s}${t}`,
          [0, 0, 1],
        ),
      ),
    );
  }
  // Trunk: a barrel of black frame under a great breastplate, slats of light at the belly.
  const t = hi([0, 0, 34]);
  out.push(
    frameBox(hi([0, 0, 23.4]), [5, 7.4, 3.4], 'b-pelvis'),
    plate(hi([5, 0, 27]), hi([7, 0, 16.4]), 4.2, 1.5, [0.5, 0.8], 'b-tasset', [1, 0, 0], {
      bias: -1,
    }),
    frameBox(t, [7, 11, 9.4], 'b-drum', { round: 3 }),
    light(add(t, [7, 0, -7.4]), [1.4, 4.6, 1.5], 'b-belly', pulse),
  );
  for (const side of [-1, 1] as const)
    out.push(
      turn(
        plate(
          add(t, [5.6, side * 6.6, 9]),
          add(t, [8.4, side * 4, -4]),
          6.4,
          2.6,
          [0.66, 0.8],
          `b-breast${side}`,
        ),
        rotZ(side * 0.24),
      ),
      plate(
        add(t, [4, side * 7.6, -4]),
        add(t, [2, side * 6.4, -10.6]),
        3,
        3.4,
        0.7,
        `b-flank${side}`,
        [1, 0, 0],
        {
          bias: -1,
        },
      ),
      // the back plates stop short of the core
      plate(
        add(t, [-6.4, side * 7.8, 8.6]),
        add(t, [-6.6, side * 6.6, -7]),
        2.8,
        2,
        0.8,
        `b-back${side}`,
      ),
    );
  out.push(
    p('ell', add(t, [-6.6, 0, 1]), [2.6, 4.6, 6], TEAL, 'b-core', { glow: Math.min(4, pulse + 1) }),
    plate(add(t, [-8.6, 0, 8.6]), add(t, [-9, 0, 2.6]), 1.2, 1, 0.7, 'b-corebar'),
    // the yoke over the shoulders, a rampart behind the head
    plate(add(t, [-5.6, -10, 11.6]), add(t, [-5.6, 10, 11.6]), 4, 2.2, 1, 'b-yoke', [0, 0, 1]),
  );
  // Head: a low wedge, a wide furnace slit.
  const head = hi([7.4 + lean * 0.4, 0, 45 - lean * 0.6]);
  out.push(
    frameBox(add(head, [-0.4, 0, -0.8]), [3.4, 4, 2.8], 'b-face', { hi: 1 }),
    light(add(head, [3, 0, -0.4]), [0.8, 3.6, 0.95], 'b-eye', 3),
    plate(add(head, [4.2, 0, 2]), add(head, [-5, 0, 3]), 4.4, 1.6, 1.1, 'b-brow', [0, 0, 1], {
      bias: 1,
    }),
    plate(add(head, [3.6, 0, -2.6]), add(head, [2.6, 0, -5.4]), 3, 1.1, 0.7, 'b-jaw'),
  );
  // Shoulders: two great shells of three lames, open when enraged.
  for (const side of [-1, 1] as const) {
    const open = enraged ? 0.34 : 0;
    out.push(
      ...place(
        shoulder(side, `b-shell${side}`, Math.min(4, pulse + (enraged ? 1 : 0)), 1.36),
        rotX(side * open),
        hi([-1, side * (8.4 + (enraged ? 1 : 0)), 49.6 + (enraged ? 1 : 0)]),
      ),
    );
    if (enraged)
      out.push(
        light(
          hi([-2, side * 11.4, 46.6]),
          [4.4, 3.4, 1.6],
          `b-vent${side}`,
          Math.min(4, pulse + 1),
        ),
        plate(
          hi([-6, side * 9, 50]),
          hi([-13, side * 12, 58]),
          2.4,
          1.2,
          0.3,
          `b-spoiler${side}`,
          [0, 0, 1],
        ),
      );
  }
  // Right: the grav cannon, a drum of coils in a split barrel.
  const shR = hi([-1, -15, 40]);
  const gun = aiming ? hi([4 - kick, -17, 33]) : hi([3, -18, 25]);
  const gdir: V3 = aiming ? [1, 0.03, 0] : [0.88, 0.05, -0.47];
  const gup: V3 = aiming ? [0, 0, 1] : [0.47, 0, 0.88];
  const G = (a: number, u = 0, y = 0): V3 =>
    add(add(gun, mul(gdir, a)), add(mul(gup, u), [0, y, 0]));
  const grot = alongZ(gdir, gup);
  out.push(
    strut(shR, G(-5), 3.4, 'b-upperR'),
    p('cap', G(1), [3.4, 6.4, 0], VIOLET, 'b-barrel', { rot: grot, hi: 2 }),
    plate(G(-8, 2.4), G(9, 3), 4.4, 2, [0.85, 0.9], 'b-cannon', gup),
    plate(G(-7, -3), G(8, -3), 3.4, 1.5, 0.8, 'b-cannon2', gup),
    p('ell', G(4, 0), [4.4, 4, 3], TEAL, 'b-coil', { rot: grot, glow: pulse }),
    p('ell', G(11), [5, 5, 1.8], PEARL, 'b-muzzlering', { rot: grot, rim: true, under: true }),
    p('ell', G(12.2), [3.4, 3.4, 1.6], TEAL, 'b-muzzle', {
      rot: grot,
      glow: Math.min(4, pulse + 1),
    }),
  );
  // Left: the fist, a gate of three slabs on a forearm like a pier.
  const shL = hi([-1, 15, 40]);
  const el = aiming ? hi([2, 20, 31]) : hi([-1, 20, 30]);
  const fist = aiming ? hi([10, 17, 24]) : hi([4.6, 19, 17 - (enraged ? 1 : 0)]);
  const fdir = sub(fist, el);
  out.push(
    strut(shL, el, 3.4, 'b-upperL'),
    strut(el, fist, 3.2, 'b-lowerL'),
    plate(add(el, [0.6, 1, 2.4]), add(fist, [0.6, 0.8, 1]), 4, 3.6, [1.25, 1.15], 'b-foreL'),
    p('box', add(fist, mul(fdir, 0.16)), [3.4, 4, 2.8], VIOLET, 'b-palm', {
      hi: 2,
      round: 0.8,
      rot: alongZ(fdir),
    }),
    light(add(el, [4, 1, -4]), [1, 1.2, 3.6], 'b-armlight', pulse, { rot: alongZ(fdir) }),
  );
  for (const i of [-1, 0, 1])
    out.push(
      plate(
        add(fist, add(mul(fdir, 0.1), [3.4, i * 2.9, 0])),
        add(fist, add(mul(fdir, 0.5), [2.4, i * 2.7, -1])),
        1.5,
        2,
        0.75,
        `b-finger${i}`,
      ),
    );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(G(17), TEAL, true) } : {}),
  };
}

export const colossus: Build = (pose, frame, phase = frame / 4) =>
  bulwark(pose, frame, phase, false);

/** The enraged Bulwark: its partner fell, its shells stand open and its seams run hot. */
export const colossusEnraged: Build = (pose, frame, phase = frame / 4) => {
  const m = bulwark(pose, frame, phase, true);
  return {
    prims: swapRamp(m.prims, TEAL, EMBER),
    decals: [],
    ...(m.overlays
      ? { overlays: m.overlays.map((o) => ({ ...o, grid: flashGrid(teal4(EMBER), true) })) }
      : {}),
  };
};

// --- Breaker (walker) ---------------------------------------------------------------------------
/**
 * A siege tripod: an armoured prow carried high on three plated legs, and along its back a cannon longer than the
 * hull. Crippled, it sits on the ground with one leg snapped off at the knee, the others buckled, its light failing.
 */
function breaker(pose: BodyPose, frame: number, phase: number, crippled: boolean): Model {
  const out: Prim[] = [];
  const pulse = crippled ? (frame % 4 === 2 ? 2 : 1) : pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const kick = recoil(pose, frame) * 3;
  const sway = walking ? Math.sin(phase * 2 * Math.PI) * 1.6 : 0;
  const hz = crippled
    ? 14
    : 51 -
      (aiming ? 2.4 : 0) -
      (walking ? stepBob(phase * 1.5) : idleBob(pose === 'idle' ? frame : 0));
  const hull: V3 = [-kick * 0.4, sway, hz];
  const tilt = crippled ? mm(rotX(0.2), rotY(0.14)) : aiming ? rotY(-0.06) : I;
  const H = (x: number, y: number, z: number): V3 => add(hull, mvTilt(tilt, [x, y, z]));
  const R = (r: M3): M3 => mm(tilt, r);
  const hp = (
    a: V3,
    b: V3,
    w: number,
    t: number,
    k: number | readonly [number, number],
    n: string,
    up: V3 = [0, 0, 1],
    x: Partial<Prim> = {},
  ): Prim => plate(H(...a), H(...b), w, t, k, n, mvTilt(tilt, up), x);
  // the hull: a black keel, a long prow plate, flank plates, the core hung beneath
  out.push(
    p('ell', H(0, 0, -1), [15, 11, 7], VIOLET, 'w-hull', { rot: tilt, hi: 2 }),
    hp([21, 0, 0], [2, 0, 7.4], 4.2, 2.2, [2.5, 1.2], 'w-prow', [0, 0, 1], { bias: 1 }),
    hp([15, 0, -3.6], [2, 0, -7], 3, 1.6, [2, 1], 'w-chin', [0, 0, 1], { bias: -1 }),
    light(H(13.4, 0, 4.6), [1.7, 5.4, 1.3], 'w-eye', crippled ? pulse : 3, { rot: tilt }),
    p('ell', H(-1, 0, -7.4), [4.6, 4.6, 3], TEAL, 'w-core', { glow: Math.min(4, pulse + 1) }),
    hp([2, 0, 7.4], [-14, 0, 4], 8, 1.8, [0.6, 0.8], 'w-deck'),
  );
  for (const side of [-1, 1] as const)
    out.push(
      hp([11, side * 8.4, 2.6], [-7, side * 12.6, 2.4], 2.4, 4.2, [1.6, 1.1], `w-flank${side}`, [
        0,
        side * 0.7,
        1,
      ]),
      hp([-6, side * 9, 1.6], [-17, side * 5, 5.6], 2.6, 2.6, [0.35, 0.5], `w-stern${side}`),
      light(H(1, side * 10, -1.6), [6, 1, 1.1], `w-seam${side}`, pulse, {
        rot: R(rotZ(side * -0.24)),
      }),
    );
  // the cannon: breech block, two rails and a barrel ringed at the mouth; laid low to march, raised to fire
  const dir = mvTilt(tilt, crippled ? [0.72, 0.3, 0.5] : aiming ? [0.8, 0, 0.6] : [0.955, 0, 0.3]);
  const up: V3 = norm([-dir[2], 0, dir[0]]);
  const m0 = add(H(-8, 0, 11), mul(dir, -kick));
  const C = (a: number, u = 0, y = 0): V3 => add(add(m0, mul(dir, a)), add(mul(up, u), [0, y, 0]));
  const rot = alongZ(dir, up);
  const L = 29;
  out.push(
    strut(H(-7, 0, 4), m0, 4, 'w-mount'),
    p('box', C(0), [4, 4, 6], VIOLET, 'w-breech', { rot, round: 1, hi: 2, rim: true }),
    plate(C(-7, 3), C(7, 3.6), 4.4, 1.7, 0.85, 'w-breechtop', up, { bias: 1 }),
    plate(C(-6, 0, -4.4), C(6, 0, -4.2), 1.2, 3.2, 0.85, 'w-breechR', up),
    plate(C(-6, 0, 4.4), C(6, 0, 4.2), 1.2, 3.2, 0.85, 'w-breechL', up),
    p('cap', C(L * 0.6), [2.8, L * 0.38, 0], VIOLET, 'w-barrel', { rot, hi: 2 }),
    plate(C(5, 2.9), C(L, 2.8), 3.4, 1.7, 0.85, 'w-rail', up, { bias: 1 }),
    plate(C(5, -2.9), C(L - 2, -2.8), 2.8, 1.5, 0.85, 'w-rail2', up),
    light(C(L * 0.62), [3.2, 1.2, L * 0.24], 'w-coil', pulse, { rot }),
    p('ell', C(L), [5, 5, 2.4], PEARL, 'w-ring', { rot, rim: true, under: true }),
    p('ell', C(L + 1.8), [3.3, 3.3, 1.6], TEAL, 'w-mouth', {
      rot,
      glow: Math.min(4, pulse + (aiming ? 1 : 0)),
    }),
  );
  // Three legs: front right, front left, back. Hip, a thigh that climbs to a high knee, a long armoured shin, a claw.
  const legs: readonly number[] = [-0.95, 0.95, Math.PI];
  legs.forEach((a, i) => {
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const st = walking ? step(phase + i / 3, 5.4, 7, 0.68, 1.4) : { dx: 0, lift: 0, up: 0 };
    const move: V3 = [st.dx, 0, st.lift];
    const broken = crippled && i === 0;
    const hip = add(hull, add(mvTilt(tilt, mul(d, 9.4)), [0, 0, -1]));
    const knee: V3 = crippled
      ? add([hull[0], hull[1], 0], add(mul(d, broken ? 17 : 21), [0, 0, broken ? 7 : 25]))
      : add([0, sway * 0.6, 0], add(mul(d, 20 + st.up * 2), add(mul(move, 0.5), [0, 0, 61])));
    const ankle = crippled ? add(mul(d, 28), [0, 0, 7]) : add(mul(d, 25.6), add(move, [0, 0, 11]));
    const foot = add(
      crippled ? mul(d, 29) : mul(d, 26.4),
      crippled ? [0, 0, 1.6] : add(move, [0, 0, 2]),
    );
    const out0 = mul(d, 1);
    out.push(
      strut(hip, knee, 2.8, `w-thighbone${i}`),
      plate(
        add(hip, add(mul(d, 1), [0, 0, 3])),
        add(knee, add(mul(d, -1), [0, 0, 2.4])),
        3.6,
        2.6,
        [1.1, 0.9],
        `w-thigh${i}`,
        [0, 0, 1],
      ),
    );
    if (broken) {
      // snapped at the knee: the stump burns, the shin lies where it fell
      out.push(
        p('ell', knee, [2.8, 2.8, 2.6], EMBER, `w-stump${i}`, { glow: frame % 4 === 2 ? 3 : 2 }),
        strut([13, -29, 2.4], [30, -21, 2.4], 2.2, `w-shinbone${i}`),
        plate([11, -30, 4], [27, -22.4, 4], 3.2, 2, 0.6, `w-shin${i}`, [0, 0, 1]),
        plate([27, -23, 3], [34, -17, 1.6], 2.4, 1.6, 0.4, `w-claw${i}`, [0, 0, 1]),
      );
      return;
    }
    out.push(
      strut(knee, ankle, 2.3, `w-shinbone${i}`),
      p('ell', knee, [3.6, 3.6, 3.6], TEAL, `w-kneeglow${i}`, { glow: pulse }),
      // the knee guard stands above the joint like a horn
      plate(
        add(knee, add(mul(d, 2.6), [0, 0, -4])),
        add(knee, add(mul(d, 1), [0, 0, 8])),
        3.6,
        2,
        [0.35, 0.6],
        `w-knee${i}`,
        out0,
        {
          bias: 1,
        },
      ),
      plate(
        add(knee, add(mul(d, 1.6), [0, 0, -5])),
        add(mul(add(knee, ankle), 0.5), mul(d, 2.4)),
        3.8,
        2.4,
        0.85,
        `w-shin${i}`,
        out0,
      ),
      plate(
        add(mul(add(knee, ankle), 0.5), add(mul(d, 1.6), [0, 0, 2])),
        add(ankle, add(mul(d, 1.6), [0, 0, 1])),
        2.6,
        2,
        1.3,
        `w-greave${i}`,
        out0,
        {
          bias: -1,
        },
      ),
      plate(
        add(knee, add(mul(d, -2.4), [0, 0, -4])),
        add(ankle, mul(d, -2)),
        2.6,
        1.1,
        0.8,
        `w-calf${i}`,
        out0,
      ),
      strut(ankle, foot, 2, `w-ankle${i}`),
      ...[-0.7, 0.7, Math.PI].map((t, n) => {
        const td: V3 = [Math.cos(a + t), Math.sin(a + t), 0];
        return plate(
          add(foot, add(td, [0, 0, 3.4])),
          add(foot, add(mul(td, 9), [0, 0, -1])),
          1.8,
          2,
          [0.4, 0.4],
          `w-claw${i}${n}`,
          [0, 0, 1],
        );
      }),
    );
  });
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(C(L + 6), TEAL, true) } : {}),
  };
}
const I = rotZ(0);
const mvTilt = mv;
export const walker: Build = (pose, frame, phase = frame / 4) => breaker(pose, frame, phase, false);
export const walkerCrippled: Build = (pose, frame, phase = frame / 4) =>
  breaker(pose === 'walk' ? 'idle' : pose, frame, phase, true);

// --- Skiff --------------------------------------------------------------------------------------
/** A manta of plate: two long scythe wings swept forward past the nose, a dark bay between them, engines behind. */
export const skiff: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const z = 34 + (pose === 'idle' ? idleBob(frame) : 0);
  const pitch = pose === 'walk' ? rotY(0.14) : I;
  const S = (x: number, y: number, h: number): V3 => add([0, 0, z], mvTilt(pitch, [x, y, h]));
  const sp = (
    a: V3,
    b: V3,
    w: number,
    t: number,
    k: number | readonly [number, number],
    n: string,
    up: V3 = [0, 0, 1],
    x: Partial<Prim> = {},
  ): Prim => plate(S(...a), S(...b), w, t, k, n, mvTilt(pitch, up), x);
  out.push(
    p('ell', S(-1, 0, -1), [17, 7.4, 4], VIOLET, 'f-hull', { rot: pitch, hi: 2 }),
    sp([19, 0, 0], [3, 0, 3.4], 2.2, 1.8, [3, 1.2], 'f-nose', [0, 0, 1], { bias: 1 }),
    sp([4, 0, 3.8], [-15, 0, 3], 6, 1.7, [0.6, 0.8], 'f-back'),
    light(S(12.4, 0, 2.9), [1.6, 3.8, 1], 'f-eye', 3, { rot: pitch }),
    sp([2, 0, 5], [-16, 0, 12.4], 0.9, 2.8, [0.6, 0.35], 'f-fin', [1, 0, 0.4], { bias: 1 }),
    // the bay: a lit slot along the belly with its doors a little open
    light(S(-3, 0, -4.8), [7, 2.4, 0.9], 'f-bay', pulse, { rot: pitch }),
  );
  for (const side of [-1, 1] as const) {
    out.push(
      sp([5, side * 3.2, -4.2], [-10, side * 3.6, -4.8], 1.6, 1.2, 0.9, `f-door${side}`),
      // the wing: root plate, then a long blade swept forward
      sp([-1, side * 6, 1], [-6, side * 16, 2.4], 7.4, 1.4, [0.72, 0.8], `f-wing${side}`),
      sp(
        [-9.6, side * 15.4, 2.4],
        [13, side * 22, -1.4],
        3.2,
        1.2,
        [0.16, 0.5],
        `f-blade${side}`,
        [0, 0, 1],
        {
          bias: 1,
        },
      ),
      light(S(-3.6, side * 11, 2.4), [4.4, 0.9, 0.8], `f-wingseam${side}`, pulse, {
        rot: mm(pitch, rotZ(side * -0.2)),
      }),
      p('cap', S(-13, side * 6, -1), [3, 3.4, 0], VIOLET, `f-engine${side}`, {
        rot: alongZ(mvTilt(pitch, [1, 0, 0.1])),
        hi: 2,
        rim: true,
      }),
      p('ell', S(-18.4, side * 6, -1.4), [1.8, 2.2, 2.2], TEAL, `f-thrust${side}`, {
        glow: pose === 'walk' ? 4 : pulse,
      }),
      sp([-7, side * 6.6, 1.6], [-18, side * 6.4, 1.4], 2.8, 1, 0.8, `f-cowl${side}`),
    );
  }
  // The ventral turret: a ball and twin barrels.
  const tdir: V3 = aiming ? [0.96, 0, -0.28] : [0.8, 0, -0.6];
  const tc = add(S(8, 0, -5.4), mul(tdir, -recoil(pose, frame) * 1.4));
  out.push(
    p('ell', tc, [3.2, 3.2, 2.6], PEARL, 'f-turret', { rim: true, under: true }),
    strut(add(tc, [0, -1.2, 0]), add(add(tc, mul(tdir, 8)), [0, -1.2, 0]), 0.9, 'f-barrelR'),
    strut(add(tc, [0, 1.2, 0]), add(add(tc, mul(tdir, 8)), [0, 1.2, 0]), 0.9, 'f-barrelL'),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(tc, mul(tdir, 10))) } : {}),
  };
};

// --- Castellan (hierarch) -----------------------------------------------------------------------
/**
 * The one that commands: it does not walk, it stands on the air. A robe of long blades, a broad high collar, a
 * three-eyed mask, and behind it a great halo, an unbroken ring with rays of plate standing on it. A grav maul taller
 * than a soldier.
 */
export const hierarch: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const pulse = pulseAt(pose, frame);
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const hover = 5 + (pose === 'idle' ? idleBob(frame) : walking ? stepBob(phase / 2) : 0);
  const lean = walking ? 2.4 : 0;
  const H = (v: V3): V3 => [v[0] + (lean * (v[2] - 12)) / 40, v[1], v[2] + hover];
  // The robe: a dark core lit from below, long blades hung round it in two tiers.
  out.push(
    p('cap', H([0, 0, 17]), [5.4, 9, 0], VIOLET, 'h-column', { hi: 2, endScale: 0.7 }),
    p('ell', H([0, 0, 3]), [4.4, 4.4, 2.2], TEAL, 'h-under', { glow: Math.min(4, pulse + 1) }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const back = walking ? 3 * (1 - d[0]) : 0;
    const sway = Math.sin(phase * 2 * Math.PI + i) * 0.7;
    out.push(
      plate(
        H(add(mul(d, 5), [0, 0, 27])),
        H(add(mul(d, 9.6 + sway), [-back, 0, i % 2 ? 0.6 : 5])),
        3.6,
        1.1,
        [i % 2 ? 0.45 : 0.7, 0.8],
        `h-robe${i}`,
        d,
        { bias: i % 2 ? 0 : -1 },
      ),
    );
  }
  for (const side of [-1, 1] as const)
    out.push(
      plate(H([1, side * 6, 32]), H([1.4, side * 10.6, 17]), 4, 1.3, [0.4, 0.8], `h-hip${side}`, [
        0,
        side,
        0,
      ]),
    );
  out.push(
    plate(H([5, 0, 32]), H([8.4, 0, 12]), 2.4, 1.3, [0.35, 0.8], 'h-stole', [1, 0, 0], { bias: 1 }),
  );
  const chest = H([0, 0, 39]);
  out.push(
    frameBox(chest, [4.4, 7, 7], 'h-drum', { round: 2 }),
    p('box', add(chest, [5.2, 0, 1]), [0.9, 2.6, 2.6], TEAL, 'h-core', {
      glow: Math.min(4, pulse + 1),
      rot: rotX(Math.PI / 4),
    }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      turn(
        plate(
          add(chest, [2.4, side * 6.2, 7.6]),
          add(chest, [5, side * 2.4, -7.4]),
          4,
          1.9,
          [0.4, 0.8],
          `h-breast${side}`,
        ),
        rotZ(side * 0.3),
      ),
      plate(
        add(chest, [-4.4, side * 4, 7]),
        add(chest, [-5, side * 3, -7]),
        3.8,
        1.6,
        0.6,
        `h-back${side}`,
      ),
      // the collar: two tall blades framing the head
      plate(
        add(chest, [-1, side * 5.4, 6.6]),
        add(chest, [-4.4, side * 8.8, 18]),
        3,
        1,
        [0.35, 0.8],
        `h-collar${side}`,
        [0, side, 0],
      ),
      ...place(
        shoulder(side, `h-shell${side}`, pulse, 0.96),
        I,
        add(chest, [-0.6, side * 7.6, 9.4]),
      ),
    );
  // Head: a long mask, two eyes and a third above them.
  const head = add(chest, [1.8, 0, 15.6]);
  out.push(
    strut(add(chest, [0, 0, 6]), head, 2, 'neck'),
    frameBox(add(head, [0.6, 0, 0]), [2.8, 3.2, 4], 'h-face', { hi: 1 }),
    plate(add(head, [2.6, 0, 4.4]), add(head, [-4.6, 0, 4]), 3.4, 1.4, 0.9, 'h-helm', [0, 0, 1], {
      bias: 1,
    }),
    plate(add(head, [3.6, 0, 1.2]), add(head, [4, 0, -6.4]), 1.1, 0.9, 0.6, 'h-mask', [1, 0, 0], {
      bias: 1,
    }),
    plate(
      add(head, [2.4, 0, 4.6]),
      add(head, [-1, 0, 12.4]),
      1.2,
      1.8,
      [0.4, 0.3],
      'h-spike',
      [1, 0, 0],
    ),
    light(add(head, [3.4, -2.1, 0.4]), [0.7, 1.1, 1.1], 'h-eye', 3),
    light(add(head, [3.4, 2.1, 0.4]), [0.7, 1.1, 1.1], 'h-eye', 3),
  );
  for (const side of [-1, 1] as const)
    out.push(
      plate(
        add(head, [0.6, side * 3.4, 3]),
        add(head, [1.4, side * 2.8, -5.4]),
        2.3,
        0.9,
        0.6,
        `h-cheek${side}`,
        [0, side, 0],
      ),
    );
  // The halo: a ring of light in a rim of plate, five rays standing on it, the middle one the tallest.
  const hc = add(head, [-7, 0, 2]);
  const R0 = 11;
  const N = 12;
  const open = pose === 'idle' && frame % 4 === 2 ? 0.8 : 0;
  for (let i = 0; i < N; i++) {
    const a0 = -0.62 + (i * (Math.PI + 1.24)) / N;
    const a1 = -0.62 + ((i + 1) * (Math.PI + 1.24)) / N;
    const at = (a: number, r: number, x = 0): V3 => add(hc, [x, r * Math.cos(a), r * Math.sin(a)]);
    out.push(
      p(
        'box',
        mul(add(at(a0, R0), at(a1, R0)), 0.5),
        [1.4, 1, len(sub(at(a1, R0), at(a0, R0))) / 2 + 0.5],
        PEARL,
        'h-halo',
        {
          rot: alongZ(sub(at(a1, R0), at(a0, R0)), [1, 0, 0]),
          rim: true,
          under: true,
          round: 0.3,
        },
      ),
      p(
        'cap',
        mul(add(at(a0, R0 - 1.7), at(a1, R0 - 1.7)), 0.5),
        [0.8, len(sub(at(a1, R0 - 1.7), at(a0, R0 - 1.7))) / 2, 0],
        TEAL,
        'h-haloglow',
        {
          rot: alongZ(sub(at(a1, R0 - 1.7), at(a0, R0 - 1.7))),
          glow: pulse,
        },
      ),
    );
  }
  [0.06, 0.28, 0.5, 0.72, 0.94].forEach((u, i) => {
    const a = u * Math.PI;
    const d: V3 = [-0.12, Math.cos(a), Math.sin(a)];
    const l = [6, 5, 8.4, 5, 6][i] as number;
    out.push(
      plate(
        add(hc, mul(d, R0 + 0.6 + open)),
        add(hc, mul(d, R0 + l + open)),
        1.7,
        1,
        [0.25, 0.7],
        `h-ray${i}`,
        [1, 0, 0],
        {
          bias: 1,
        },
      ),
    );
  });
  // The grav maul: a long haft, a slab of a head split round a bar of light. Grounded, raised, then slammed.
  const swing = pose === 'shoot' ? ([1, 0.85][frame] ?? 0.5) : 0;
  const grip = add(chest, aiming ? [6 + swing * 6, -13 + swing * 6, 3 - swing * 6] : [7, -13, -5]);
  const sdir = norm(aiming ? [0.25 + swing * 0.7, 0.06, 0.95 - swing * 1.25] : [0.06, -0.03, 1]);
  const sup: V3 = norm(cross([0, 1, 0], sdir));
  const M = (a: number, u = 0): V3 => add(add(grip, mul(sdir, a)), mul(sup, u));
  const mrot = alongZ(sdir, [0, 1, 0]);
  const top = aiming ? 16 : 19;
  out.push(
    p('cap', M(top / 2 - 7), [1.1, 14, 0], VIOLET, 'h-shaft', { rot: mrot, hi: 3 }),
    plate(M(-19), M(-24), 1.3, 1.3, 0.3, 'h-ferrule'),
    p('box', M(top), [5.4, 2.4, 1.6], TEAL, 'h-maulglow', {
      rot: mrot,
      glow: Math.min(4, pulse + (aiming ? 1 : 0)),
    }),
  );
  for (const u of [-1, 1] as const)
    out.push(
      p('box', M(top, u * 4), [3, 3.4, 4], PEARL, `h-maul${u}`, {
        rot: mrot,
        round: 0.8,
        rim: true,
        under: true,
        bias: 1,
      }),
    );
  const shR = add(chest, [-1, -10, 5]);
  const shL = add(chest, [-1, 10, 5]);
  const handL = aiming ? M(-7) : add(chest, [7, 12.4, 0.6]);
  for (const [sh, hand, s] of [
    [shR, grip, 'R'],
    [shL, handL, 'L'],
  ] as const) {
    const el = add(mul(add(sh, hand), 0.5), [-3, s === 'R' ? -2.6 : 3.4, -3.4]);
    out.push(
      strut(sh, el, 1.9, `upper${s}`),
      strut(el, hand, 1.7, `lower${s}`),
      plate(add(el, [-1, 0, 1.4]), add(hand, [-1, 0, 1.4]), 2.6, 2.1, 0.8, `fore${s}`, [0, 0, 1]),
    );
  }
  // the free hand is held out, palm up, over a small light: it gives the orders
  if (!aiming)
    out.push(
      p('ell', add(handL, [2, 0.4, 3.8]), [1.7, 1.7, 1.7], TEAL, 'h-order', {
        glow: Math.min(4, pulse + 1),
      }),
      ...[-1, 0, 1].map((i) =>
        plate(handL, add(handL, [4.4, i * 2, 1.4]), 0.8, 0.7, 0.5, `h-finger${i}`, [0, 0, 1]),
      ),
    );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(M(top + 5), TEAL, true) } : {}),
  };
};
