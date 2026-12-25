/**
 * The Aegis ground roster in pixel art (P1), sculpted for rig.ts like the style test's Sentinel
 * (aegis.ts): smooth pearl and violet shells, no hard edges, teal seams and eyes (bible: Enemy roster,
 * Art direction). Every builder returns the body in model space (x forward, y left, z up) for the
 * poses a body owns: `idle` (4 frames), `walk` (4), `aim` and `shoot` (2: the discharge, then the
 * afterglow); `hit` and the destroyed pose are made generically from the idle body (units.ts).
 *
 *   mote       Mote: a floating drone, a single eye in a ring of eight blades that turns.
 *   skitter    Picket: a low six-legged crawler with a tail spine and a needle pistol under its head.
 *   warden     Sentinel: the style test's body (aegis.ts) with its new walk and lance poses.
 *   sentry     Lancer: a slim marksman, swept-back head fins, a long beam rifle, a narrow shield gauntlet.
 *   stalker    Stalker: hunched and forward-leaning, long arms ending in energy blades; `cloak` is the
 *              same body as a translucent shimmer.
 *   colossus   Bulwark: broad and squat, huge shoulder shells, a grav cannon arm and a fist, a glowing
 *              core vent on its back (the weak spot); `enraged` runs its seams hot.
 *   walker     Breaker: a tripod siege walker carrying a mortar; `crippled` sits on its buckled legs.
 *   skiff      Skiff: a manta-like dropship hovering a tile and a half up, with a ventral turret.
 *   hierarch   Castellan: a tall command construct hovering on a skirt of blades, a halo of floating
 *              blades behind its head, a grav maul.
 *   kel_vas    Kel-Vas, Sentinel Prime: a Sentinel a head taller, with a double crest and a mantle.
 */
import { flashGrid, swapRamp, type Model } from './model';
import { EMBER, GHOST, PEARL, TEAL, VIOLET, type Ramp } from './palette';
import {
  ARC_FLASH,
  aegisLeg,
  blade,
  frameBox,
  idleBob,
  light,
  p,
  place,
  plate,
  pod,
  pulseAt,
  recoil,
  seam,
  sentinel,
  shoulder,
  step,
  stepBob,
  strut,
} from './aegis';
import { Z_PER_PX, add, alongZ, mul, rotX, rotY, rotZ, mm, sub, type Prim, type V3 } from './rig';

export type BodyPose = 'idle' | 'walk' | 'aim' | 'shoot';
/** `phase` is how far through the pose's loop the frame is (0 to 1): a walk works for any number of frames. */
export type Build = (pose: BodyPose, frame: number, phase?: number) => Model;

/** The teal bands for a frame: seams breathe between two tones, flare when firing. */
const pulseOf = (pose: BodyPose, frame: number): number =>
  pose === 'shoot' && frame === 0 ? 4 : pose === 'aim' ? 3 : frame === 2 || frame === 3 ? 3 : 2;
/** Idle bob (1 px on frames 1 and 2), walk bob (1 px on the contact frames). */
const bobOf = (pose: BodyPose, frame: number): number =>
  pose === 'walk'
    ? frame % 2 === 0
      ? Z_PER_PX
      : 0
    : pose === 'idle' && (frame === 1 || frame === 2)
      ? Z_PER_PX
      : 0;

const teal4 = (r: Ramp = TEAL): Ramp => [r[1], r[2], r[3], r[4]] as Ramp;
const shot = (at: V3, r: Ramp = TEAL, big = false): Model['overlays'] => [
  { at, grid: big ? flashGrid(teal4(r), true) : r === TEAL ? ARC_FLASH : flashGrid(teal4(r)) },
];

/** Digitigrade leg: hip, knee forward, ankle back, toe forward; walk phase moves the foot. */
function digiLeg(
  out: Prim[],
  s: string,
  side: -1 | 1,
  hip: V3,
  scale: number,
  pulse: number,
  dx: number,
  lift: number,
  w = 1,
): void {
  const k = scale;
  const knee: V3 = [
    hip[0] + 6 * k + dx * 0.5 + lift * 0.4,
    side * 7 * k * w,
    hip[2] - 10 * k + lift * 0.5,
  ];
  const ankle: V3 = [hip[0] - 2 * k + dx, side * 7.5 * k * w, 8 * k + lift];
  const toe: V3 = [hip[0] + 8.5 * k + dx, side * 7.5 * k * w, 1.4 + lift];
  out.push(
    blade(hip, knee, 3.4 * k, 4 * k, PEARL, `thigh${s}`, [1, 0, 0]),
    seam(add(hip, [2 * k, 0, -2]), add(knee, [2 * k, 0, 1.5]), `thighseam${s}`, pulse, 0.4),
    pod(knee, ankle, 2 * k, 2 * k, VIOLET, `shin${s}`),
    blade(ankle, toe, 1.6 * k, 3 * k, PEARL, `foot${s}`, [0, 0, 1], { bias: -1 }),
    p('ell', knee, [1.9 * k, 1.9 * k, 1.9 * k], TEAL, `kneeglow${s}`, { glow: pulse }),
    p('ell', ankle, [1.5 * k, 1.5 * k, 1.5 * k], VIOLET, `ankle${s}`),
  );
}

/** Walk phase for a side: foot reach and lift (contact, pass, contact, pass). */
function stride(
  side: -1 | 1,
  pose: BodyPose,
  frame: number,
  reach = 5,
  liftH = 3,
): [number, number] {
  if (pose === 'aim' || pose === 'shoot') return [side < 0 ? -3 : 3, 0];
  if (pose !== 'walk') return [0, 0];
  const ph = side < 0 ? frame % 4 : (frame + 2) % 4;
  return [[reach, 0, -reach, 0][ph] as number, ph === 3 ? liftH : 0];
}

// --- Mote ---------------------------------------------------------------------------------------
export const mote: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const z = 21 + bobOf(pose, frame) * (pose === 'walk' ? -1 : 1);
  const c: V3 = [0, 0, z];
  out.push(
    p('ell', c, [5, 5, 5], PEARL, 'm-core', { rim: true }),
    p('ell', c, [5.3, 5.3, 1.3], VIOLET, 'm-band'),
    p('ell', add(c, [3.6, 0, 0.4]), [1.8, 3.1, 3.1], VIOLET, 'm-lid'),
    p('ell', add(c, [4.7, 0, 0.4]), [1.2, 2.1, 2.1], TEAL, 'm-eye', { glow: pulse + 1 }),
  );
  // The ring: eight blades in the y-z plane, turning a sixteenth each frame.
  const spin = (frame * Math.PI) / 16 + (pose === 'aim' || pose === 'shoot' ? Math.PI / 8 : 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + spin;
    const at = add(c, [-0.6, 8.6 * Math.cos(a), 8.6 * Math.sin(a)]);
    out.push(
      p('box', at, [1.5, 1.1, 2.9], i % 2 ? PEARL : VIOLET, 'm-ring', {
        rot: rotX(a),
        round: 0.5,
        rim: true,
      }),
    );
    if (i % 2 === 0)
      out.push(p('ell', add(at, [1.4, 0, 0]), [0.6, 0.8, 0.8], TEAL, 'm-node', { glow: pulse }));
  }
  // Three trailing fins under the core.
  for (const [y, x] of [
    [-2.6, 0],
    [2.6, 0],
    [0, -2.4],
  ] as const)
    out.push(
      blade(
        add(c, [x, y * 0.6, -3.6]),
        add(c, [x - 1.4, y, -10]),
        0.7,
        1.4,
        PEARL,
        'm-fin',
        [1, 0, 0],
      ),
    );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(c, [8.4, 0, 0.4])) } : {}),
  };
};

// --- Picket (skitter) ---------------------------------------------------------------------------
export const skitter: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const raise = pose === 'aim' || pose === 'shoot' ? 1.6 : 0;
  const bz = 11 + raise - bobOf(pose, frame) * 0.6;
  const sway = pose === 'idle' ? ([0, 0.8, 0, -0.8][frame % 4] as number) : 0;
  out.push(
    p('ell', [0, 0, bz], [8, 5, 3.6], PEARL, 'k-body', { rot: rotY(0.08), rim: true }),
    p('box', [-1, 0, bz + 3], [5.6, 3.2, 1], PEARL, 'k-back', { round: 0.8, rim: true, bias: 1 }),
    seam([-6, 0, bz + 4], [4, 0, bz + 4], 'k-seam', pulse, 0.4),
    p('ell', [0, 0, bz - 2.4], [6.4, 4, 1.6], VIOLET, 'k-belly'),
    p('box', [8, 0, bz + 1 + raise * 0.5], [2.8, 3, 2.2], PEARL, 'k-head', {
      rot: rotY(0.15 - raise * 0.12),
      round: 1,
      rim: true,
    }),
    p('box', [10.6, 0, bz + 1.4 + raise * 0.5], [0.5, 2.1, 0.7], TEAL, 'k-eye', {
      glow: pulse + 1,
      round: 0.2,
    }),
    p('cap', [10, 0, bz - 2], [0.7, 2.4, 0], VIOLET, 'k-gun', { rot: alongZ([1, 0, 0]) }),
  );
  // Tail spine: three tapering segments arching up and over, a glowing tip.
  const t0: V3 = [-7, 0, bz + 2];
  const t1: V3 = [-11, sway * 0.5, bz + 6 + raise];
  const t2: V3 = [-12, sway, bz + 11 + raise];
  const t3: V3 = [-9.6 + raise, sway, bz + 15 + raise];
  out.push(
    pod(t0, t1, 1.7, 1.7, PEARL, 'k-tail', { rim: true }),
    pod(t1, t2, 1.4, 1.4, PEARL, 'k-tail2', { rim: true }),
    pod(t2, t3, 1, 1, PEARL, 'k-tail3', { rim: true }),
    p('ell', t3, [1.1, 1.1, 1.1], TEAL, 'k-tip', { glow: pulse + 1 }),
  );
  // Six legs: an alternating tripod on the walk.
  for (const side of [-1, 1] as const)
    for (const i of [-1, 0, 1] as const) {
      const tri = (i + (side < 0 ? 0 : 1) + 2) % 2; // 0 or 1
      const up = pose === 'walk' && ((frame === 1 && tri === 0) || (frame === 3 && tri === 1));
      const dx = pose === 'walk' ? (tri === (frame < 2 ? 0 : 1) ? 1.6 : -1.6) : 0;
      const root: V3 = [i * 4.6, side * 4, bz - 0.6];
      const knee: V3 = [i * 6 + dx * 0.5, side * 10, bz + 4 + (up ? 1.6 : 0)];
      const foot: V3 = [i * 7.6 + dx, side * 12.4, 0.9 + (up ? 2.4 : 0)];
      out.push(
        blade(root, knee, 1, 1.4, PEARL, `k-leg${side}${i}`, [0, 0, 1], { rim: true }),
        pod(knee, foot, 0.9, 0.9, VIOLET, `k-shin${side}${i}`),
      );
    }
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot([13.4, 0, bz - 2]) } : {}),
  };
};

// --- Sentinel (warden) --------------------------------------------------------------------------
export const warden: Build = (pose, frame, phase) => sentinel(frame, pose, phase);

// --- Kel-Vas, Sentinel Prime -----------------------------------------------------------------------
export const kelVas: Build = (pose, frame, phase) => {
  const m = sentinel(frame, pose, phase);
  const pulse = pulseOf(pose, frame);
  const bob = bobOf(pose, frame) * 0.5;
  const head: V3 = [1.4, 0, 56.5 - bob * 2];
  // A second, taller crest pair and a mantle of three floating blades behind the shoulders.
  for (const side of [-1, 1] as const)
    m.prims.push(
      blade(
        add(head, [0, side * 2.6, 2]),
        add(head, [-12, side * 6.4, 10]),
        0.8,
        2.2,
        PEARL,
        'kv-crest',
        [0, 0, 1],
        {
          bias: 1,
        },
      ),
      seam(
        add(head, [-1.4, side * 3, 3]),
        add(head, [-11, side * 6.2, 9.6]),
        'kv-crestglow',
        pulse,
        0.4,
      ),
    );
  for (const i of [-1, 0, 1] as const)
    m.prims.push(
      blade(
        [-7.4, i * 6.4, 52 - bob - Math.abs(i) * 3],
        [-9.6, i * 9.6, 30 - Math.abs(i) * 2],
        2.6,
        0.8,
        PEARL,
        'kv-mantle',
        [1, 0, 0],
      ),
      seam(
        [-8.6, i * 6.4, 50 - bob - Math.abs(i) * 3],
        [-10.2, i * 9.4, 33 - Math.abs(i) * 2],
        'kv-mantleglow',
        pulse - 1,
        0.35,
      ),
    );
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
export const stalker: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const bob = bobOf(pose, frame);
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  const aiming = pose === 'aim' || pose === 'shoot';
  for (const side of [-1, 1] as const) {
    const [dx, lift] = stride(side, pose, frame, 6, 3.4);
    digiLeg(out, side < 0 ? 'R' : 'L', side, [-2, side * 5, 24], 0.8, pulse, dx, lift, 1.15);
  }
  // A forward-pitched torso, its spine a row of violet blades, the head low and thrust forward.
  const pitch = rotY(0.62);
  const t = hi([3, 0, 31]);
  out.push(
    p('box', [-1.6, 0, 25], [3.4, 5.4, 2.6], PEARL, 'pelvis', {
      rot: rotY(0.4),
      round: 1,
      rim: true,
    }),
    p('box', t, [6.4, 4.6, 4.4], PEARL, 's-torso', { rot: pitch, round: 1.8, rim: true }),
    p('ell', add(t, [1.4, 0, -3.4]), [5, 3.4, 2], VIOLET, 's-belly', { rot: pitch }),
  );
  for (let i = 0; i < 3; i++)
    out.push(
      blade(
        add(t, [-3 + i * 3.4, 0, 3.4 - i * 1.8]),
        add(t, [-6 + i * 3.4, 0, 7.2 - i * 1.6]),
        0.7,
        2.2,
        VIOLET,
        `s-spine${i}`,
        [1, 0, 0],
      ),
    );
  const head = hi([10.4, 0, 35]);
  out.push(
    p('box', head, [3.2, 2.6, 2.2], PEARL, 's-head', { rot: rotY(0.2), round: 1, rim: true }),
    p('box', add(head, [2.9, 0, 0.3]), [0.5, 2.2, 0.5], TEAL, 's-eye', { glow: 4, round: 0.2 }),
  );
  // Long arms ending in energy blades: low and trailing at rest, raised to strike, one slashing.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const sh = hi([5, side * 6.4, 35]);
    const slash = pose === 'shoot' && side < 0;
    const el = hi(aiming ? [7, side * 10, 32] : [5, side * 9.6, 25]);
    const hand = hi(
      slash
        ? frame === 0
          ? [15, side * 4, 28]
          : [14, side * 6, 30]
        : aiming
          ? [12, side * 9, 36]
          : [10, side * 9, 19],
    );
    const tip = add(hand, slash ? [5, side * -4, -5] : aiming ? [6, side * -1, 6] : [7, 0, -3]);
    out.push(
      pod(sh, el, 1.6, 1.6, VIOLET, `upper${s}`),
      blade(el, hand, 1.8, 2, PEARL, `fore${s}`, [0, 0, 1], { rim: true }),
      p('cap', mul(add(hand, tip), 0.5), [0.7, 4.2, 0], TEAL, `s-blade${s}`, {
        rot: alongZ(sub(tip, hand)),
        glow: slash && frame === 0 ? 4 : pulse + 1,
      }),
    );
  }
  return { prims: out, decals: [] };
};

/** The cloaked Stalker: the same body as a translucent shimmer (alpha in the GHOST ramp). */
export const stalkerCloak: Build = (pose, frame) => {
  const m = stalker(pose, frame);
  let ps = swapRamp(m.prims, PEARL, GHOST);
  ps = swapRamp(ps, VIOLET, GHOST);
  ps = ps.map((q) =>
    q.ramp === TEAL
      ? { ...q, ramp: GHOST, glow: q.glow === undefined ? 3 : Math.min(3, q.glow) }
      : q,
  );
  return { prims: ps.map((q) => ({ ...q, rim: false })), decals: [] };
};

// --- Bulwark (colossus) -------------------------------------------------------------------------
export const colossus: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const bob = bobOf(pose, frame);
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  const aiming = pose === 'aim' || pose === 'shoot';
  // Short, thick legs and big feet.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const [dx, lift] = stride(side, pose, frame, 4, 2.4);
    const hip: V3 = [0, side * 7.6, 19];
    const knee: V3 = [3 + dx * 0.5, side * 9, 11 + lift * 0.6];
    const foot: V3 = [3.4 + dx, side * 9.6, 2.4 + lift];
    out.push(
      blade(hip, knee, 4, 4.4, PEARL, `b-thigh${s}`, [1, 0, 0], { bias: -1 }),
      p('ell', knee, [3, 3, 3], VIOLET, `b-knee${s}`),
      blade(knee, add(foot, [0, 0, 1.6]), 3.4, 3.8, PEARL, `b-shin${s}`, [1, 0, 0]),
      p('box', foot, [6, 4.2, 2.4], PEARL, `b-foot${s}`, { round: 1.4, rim: true, bias: -1 }),
      seam(add(knee, [2.6, 0, -1]), add(foot, [4.6, 0, 1.6]), `b-shinseam${s}`, pulse, 0.4),
    );
  }
  const t = hi([0, 0, 33]);
  out.push(
    p('box', hi([1, 0, 23.6]), [5.6, 7.6, 3], VIOLET, 'b-belly', { round: 1.6 }),
    p('box', t, [8, 10.4, 8.4], PEARL, 'b-torso', { round: 3.4, rim: true }),
    p('box', add(t, [6.6, 0, 1.6]), [2.2, 7, 5], PEARL, 'b-chest', { round: 1.6, rim: true }),
    seam(add(t, [8.8, -4, -3.6]), add(t, [8.8, 4, -3.6]), 'b-chestseam', pulse),
    p('ell', add(t, [-8.2, 0, 1]), [1.4, 4, 4.6], TEAL, 'b-core', { glow: pulse + 1 }),
    p('box', add(t, [-7.6, 0, 1]), [1, 5.6, 6.2], VIOLET, 'b-corering', { round: 0.8 }),
  );
  const head = hi([6.2, 0, 43]);
  out.push(
    p('box', head, [3.2, 3.8, 2.6], PEARL, 'b-head', { round: 1.2, rim: true }),
    p('box', add(head, [3, 0, 0.2]), [0.5, 3, 0.7], TEAL, 'b-eye', { glow: 4, round: 0.2 }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      p('box', hi([-1, side * 14.4, 43]), [8, 4.4, 5.4], PEARL, `b-shell${side}`, {
        rot: rotX(side * -0.48),
        round: 2,
        rim: true,
      }),
      p('box', hi([-1, side * 12.6, 39.4]), [6.6, 2.4, 1], TEAL, `b-shellglow${side}`, {
        rot: rotX(side * -0.48),
        glow: pulse - 1,
        round: 0.4,
      }),
    );
  // Right: the grav cannon. Left: a massive fist.
  const shR = hi([-1, -13.4, 36]);
  const gun = aiming ? hi([8, -14, 33]) : hi([6, -14.6, 24]);
  const kick = pose === 'shoot' ? (frame === 0 ? -1.6 : -0.7) : 0;
  const g = add(gun, [kick, 0, 0]);
  const gdir: V3 = aiming ? [1, 0, 0] : [0.92, 0, -0.38];
  out.push(
    pod(shR, add(g, [-5, 0, 0]), 2.6, 2.6, VIOLET, 'b-upperR'),
    p('cap', g, [3.6, 5.6, 0], PEARL, 'b-cannon', { rot: alongZ(gdir), rim: true }),
    p('ell', add(g, mul(gdir, 5.8)), [4, 4, 1.3], VIOLET, 'b-muzzlering', { rot: alongZ(gdir) }),
    p('ell', add(g, mul(gdir, 6.8)), [2.4, 2.4, 0.8], TEAL, 'b-muzzle', {
      rot: alongZ(gdir),
      glow: pulse + 1,
    }),
    seam(
      add(g, add(mul(gdir, -4), [0, -3.4, 1.4])),
      add(g, add(mul(gdir, 4), [0, -3.4, 1.4])),
      'b-cannonseam',
      pulse,
      0.45,
    ),
  );
  const shL = hi([-1, 13.4, 36]);
  const fist = aiming ? hi([7, 14, 27]) : hi([4, 15.4, 19]);
  out.push(
    pod(shL, fist, 2.8, 2.8, VIOLET, 'b-upperL'),
    blade(add(shL, [2, 0, -6]), fist, 3.2, 3.4, PEARL, 'b-foreL', [0, 0, 1], { rim: true }),
    p('box', add(fist, [1.4, 0, -1.6]), [3.6, 3.4, 3.4], PEARL, 'b-fist', {
      round: 1.4,
      rim: true,
    }),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0
      ? { overlays: shot(add(g, mul(gdir, 9)), TEAL, true) }
      : {}),
  };
};

/** The enraged Bulwark: its partner fell, its seams run hot. */
export const colossusEnraged: Build = (pose, frame) => {
  const m = colossus(pose, frame);
  return {
    prims: swapRamp(m.prims, TEAL, EMBER),
    decals: [],
    ...(m.overlays
      ? { overlays: m.overlays.map((o) => ({ ...o, grid: flashGrid(teal4(EMBER), true) })) }
      : {}),
  };
};

// --- Breaker (walker) ---------------------------------------------------------------------------
function breaker(pose: BodyPose, frame: number, crippled: boolean): Model {
  const out: Prim[] = [];
  const pulse = crippled ? 1 : pulseOf(pose, frame);
  const aiming = pose === 'aim' || pose === 'shoot';
  const lifted = pose === 'walk' ? frame : -1; // walk: legs 0, 1, 2 lift in turn, frame 3 all down
  const sway = pose === 'walk' ? ([1.2, 0, -1.2, 0][frame] as number) : 0;
  const hz = crippled ? 17 : 52 - (aiming ? 2 : 0) - bobOf(pose, frame);
  const hull: V3 = [0, sway, hz];
  const tilt = crippled ? rotY(0.16) : I;
  const H = (v: V3): V3 => add(hull, mvTilt(tilt, v));
  out.push(
    p('ell', hull, [14, 11, 7.6], PEARL, 'w-hull', { rot: tilt, rim: true }),
    p('box', H([-1, 0, 6]), [9, 6, 2], PEARL, 'w-top', {
      rot: tilt,
      round: 1.6,
      rim: true,
      bias: 1,
    }),
    p('ell', H([0, 0, -5]), [11, 8.6, 3.6], VIOLET, 'w-under'),
    p('ell', H([0, 0, -8.2]), [3, 3, 1.6], TEAL, 'w-core', { glow: pulse + 1 }),
    p('box', H([13.6, 0, 0.6]), [2.2, 5.4, 2.6], PEARL, 'w-head', {
      rot: tilt,
      round: 1,
      rim: true,
    }),
    p('box', H([15.8, 0, 1]), [0.5, 4, 0.8], TEAL, 'w-eye', { glow: crippled ? 1 : 4, round: 0.2 }),
    seam(H([-12, -7, 1]), H([10, -7, 1]), 'w-seam', pulse, 0.5),
    seam(H([-12, 7, 1]), H([10, 7, 1]), 'w-seam', pulse, 0.5),
  );
  // The mortar on top, angled up and forward.
  const kick = pose === 'shoot' ? (frame === 0 ? -1.4 : -0.6) : 0;
  const mdir: V3 = aiming ? [0.55, 0, 0.84] : [0.3, 0, 0.95];
  const m0 = H([-3 + kick * 0.5, 0, 7]);
  const m1 = add(m0, mul(mdir, 13 + kick));
  out.push(
    p('cap', mul(add(m0, m1), 0.5), [2.8, 6.5 + kick * 0.5, 0], PEARL, 'w-mortar', {
      rot: alongZ(mdir),
      rim: true,
    }),
    p('ell', m1, [3.4, 3.4, 1.2], VIOLET, 'w-mortarring', { rot: alongZ(mdir) }),
    p('ell', add(m1, mul(mdir, 0.8)), [1.8, 1.8, 0.6], TEAL, 'w-mortarglow', {
      rot: alongZ(mdir),
      glow: pulse,
    }),
    p('box', H([-5, 0, 8.4]), [4, 4.4, 2], VIOLET, 'w-mount', { rot: tilt, round: 1 }),
  );
  // Three legs: front right, front left, back.
  const legs: readonly number[] = [-0.95, 0.95, Math.PI];
  legs.forEach((a, i) => {
    const dir: V3 = [Math.cos(a), Math.sin(a), 0];
    const up = lifted === i;
    const reach = pose === 'walk' ? (up ? 3 : -1) : 0;
    const hip = add(hull, add(mul(dir, 9), [0, 0, -3]));
    const knee = crippled
      ? add(hull, add(mul(dir, 20), [0, 0, 5]))
      : add(
          [hull[0], hull[1] - sway, 0],
          add(mul(dir, 21 + reach * 0.5), [0, 0, 60 + (up ? 3 : 0)]),
        );
    const ankle = crippled
      ? add(mul(dir, 27), [0, 0, 4])
      : add(mul(dir, 25 + reach), [0, 0, 9 + (up ? 4 : 0)]);
    const foot = crippled
      ? add(mul(dir, 30), [0, 0, 1.2])
      : add(mul(dir, 26.5 + reach), [0, 0, 1.6 + (up ? 4 : 0)]);
    out.push(
      blade(hip, knee, 2.4, 3, PEARL, `w-thigh${i}`, [0, 0, 1], { rim: true }),
      p('ell', knee, [2.6, 2.6, 2.6], VIOLET, `w-knee${i}`),
      blade(knee, ankle, 1.8, 2.6, PEARL, `w-shin${i}`, [0, 0, 1], { rim: true }),
      seam(
        add(knee, [0, 0, -2]),
        add(ankle, [0, 0, 2]),
        `w-shinseam${i}`,
        crippled ? 0 : pulse,
        0.45,
      ),
      p('ell', ankle, [1.8, 1.8, 1.8], VIOLET, `w-ankle${i}`),
      p('box', foot, [3.6, 3, 1.6], PEARL, `w-foot${i}`, { rot: rotZ(a), round: 1, bias: -1 }),
    );
  });
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0
      ? { overlays: shot(add(m1, mul(mdir, 3)), TEAL, true) }
      : {}),
  };
}
const I = rotZ(0);
function mvTilt(r: typeof I, v: V3): V3 {
  return [
    r[0][0] * v[0] + r[1][0] * v[1] + r[2][0] * v[2],
    r[0][1] * v[0] + r[1][1] * v[1] + r[2][1] * v[2],
    r[0][2] * v[0] + r[1][2] * v[1] + r[2][2] * v[2],
  ];
}
export const walker: Build = (pose, frame) => breaker(pose, frame, false);
export const walkerCrippled: Build = (pose, frame) =>
  breaker(pose === 'walk' ? 'idle' : pose, frame, true);

// --- Skiff --------------------------------------------------------------------------------------
export const skiff: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const z = 34 + (pose === 'idle' ? ([0, 1, 1, 0][frame % 4] as number) : 0) * Z_PER_PX;
  const pitch = pose === 'walk' ? rotY(0.12) : I;
  const S = (v: V3): V3 => add([0, 0, z], mvTilt(pitch, v));
  out.push(
    p('ell', S([0, 0, 0]), [17, 8.4, 4.6], PEARL, 'f-hull', { rot: pitch, rim: true }),
    p('ell', S([14, 0, -0.6]), [5.6, 5, 3.6], PEARL, 'f-nose', { rot: pitch, rim: true }),
    p('ell', S([18.6, 0, 0.2]), [1.4, 3, 1.3], TEAL, 'f-eye', { glow: pulse + 1 }),
    blade(S([4, 0, 4]), S([-12, 0, 7.6]), 0.9, 3, PEARL, 'f-fin', [1, 0, 0], { bias: 1 }),
    seam(S([10, 0, 4.4]), S([-10, 0, 6.6]), 'f-finseam', pulse, 0.4),
    p('box', S([-2, 0, -4.2]), [8.6, 5, 1.4], VIOLET, 'f-bay', { rot: pitch, round: 1 }),
  );
  for (const side of [-1, 1] as const) {
    out.push(
      p('box', S([-3, side * 12.4, 0.4]), [8.4, 4.6, 0.9], PEARL, `f-wing${side}`, {
        rot: mm(pitch, mm(rotX(side * 0.22), rotZ(side * -0.18))),
        round: 0.5,
        rim: true,
      }),
      seam(S([-9, side * 16, 1.6]), S([3, side * 15, 1.4]), `f-wingseam${side}`, pulse, 0.4),
      p('ell', S([-12, side * 5.4, -2.6]), [3.6, 2.6, 2.4], VIOLET, `f-engine${side}`),
      p('ell', S([-12.4, side * 5.4, -4.8]), [2, 1.8, 0.7], TEAL, `f-thrust${side}`, {
        glow: pose === 'walk' ? 4 : pulse,
      }),
    );
  }
  // The ventral turret.
  const aiming = pose === 'aim' || pose === 'shoot';
  const tdir: V3 = aiming ? [0.96, 0, -0.28] : [0.7, 0, -0.7];
  const tc = S([7, 0, -4.4]);
  out.push(
    p('ell', tc, [2.6, 2.6, 2], VIOLET, 'f-turret'),
    p('cap', add(tc, mul(tdir, 3.4)), [0.8, 2.6, 0], PEARL, 'f-barrel', { rot: alongZ(tdir) }),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(tc, mul(tdir, 7.6))) } : {}),
  };
};

// --- Castellan (hierarch) -----------------------------------------------------------------------
export const hierarch: Build = (pose, frame) => {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  const hover = 6 + (pose === 'idle' ? ([0, 1, 1, 0][frame % 4] as number) * Z_PER_PX : 0);
  const H = (v: V3): V3 => [v[0], v[1], v[2] + hover];
  const aiming = pose === 'aim' || pose === 'shoot';
  const lean = pose === 'walk' ? 1.4 : 0;
  // A skirt of six blades around a violet column, a glow beneath.
  out.push(
    p('ell', H([0, 0, 16]), [4, 4, 11], VIOLET, 'h-column'),
    p('ell', H([0, 0, 3]), [2.4, 2.4, 1.6], TEAL, 'h-under', { glow: pulse + 1 }),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    out.push(
      blade(
        H(add(mul(d, 4.6), [lean, 0, 27])),
        H(add(mul(d, 9.6), [-lean, 0, 6])),
        2.8,
        0.8,
        PEARL,
        `h-skirt${i}`,
        d,
      ),
    );
  }
  out.push(seam(H([4.4, 0, 26]), H([9, 0, 8]), 'h-skirtseam', pulse, 0.45));
  const chest = H([lean, 0, 38]);
  out.push(
    p('box', chest, [5, 7.4, 7], PEARL, 'h-chest', { round: 2, rim: true }),
    p('box', add(chest, [-3.8, 0, 0]), [2.4, 6, 6.6], VIOLET, 'h-spine', { round: 1.6 }),
    seam(add(chest, [5.1, 0, -6]), add(chest, [5.1, 0, 5.4]), 'h-keel', pulse),
    p('box', add(chest, [5.4, 0, 1.6]), [0.9, 1.6, 1.6], TEAL, 'h-core', {
      glow: pulse + 1,
      rot: rotX(Math.PI / 4),
    }),
  );
  const head = add(chest, [1, 0, 13.4]);
  out.push(
    p('cap', add(head, [0, 0, -4.4]), [2, 1.6, 0], VIOLET, 'neck'),
    p('box', head, [3.4, 3, 4], PEARL, 'h-head', { rot: rotY(0.15), round: 1.2, rim: true }),
    p('box', add(head, [3.6, -1.3, 0.2]), [0.5, 0.6, 0.6], TEAL, 'h-eye', { glow: 4 }),
    p('box', add(head, [3.6, 1.3, 0.2]), [0.5, 0.6, 0.6], TEAL, 'h-eye', { glow: 4 }),
    p('box', add(head, [3.6, 0, 1.6]), [0.5, 0.6, 0.6], TEAL, 'h-eye', { glow: 4 }),
  );
  // The halo: seven floating blades on an arc behind the head, turning a little each frame.
  const turn = (frame % 4) * 0.06;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 6 + (i * (4 * Math.PI)) / 3 / 6 + turn;
    const at = add(head, [-6, 11 * Math.cos(a), 1 + 11 * Math.sin(a)]);
    out.push(
      p('box', at, [0.7, 1.2, 3], i === 3 ? TEAL : PEARL, 'h-halo', {
        rot: rotX(a - Math.PI / 2),
        round: 0.4,
        rim: true,
        ...(i === 3 ? { glow: pulse } : {}),
      }),
    );
  }
  for (const side of [-1, 1] as const)
    out.push(
      p('box', add(chest, [-1, side * 11, 7]), [5.6, 1.3, 3.8], PEARL, `h-shell${side}`, {
        rot: rotX(side * -0.6),
        round: 0.6,
        rim: true,
      }),
    );
  // The grav maul: a long shaft with a heavy head, held upright, raised, then slammed.
  const shR = add(chest, [-1, -9, 5]);
  const shL = add(chest, [-1, 9, 5]);
  const slam = pose === 'shoot' && frame === 0;
  const grip = add(chest, aiming ? (slam ? [11, -4, 0] : [6, -6, 6]) : [6, -10, -6]);
  const sdir: V3 = slam ? [0.95, 0, -0.3] : aiming ? [0.5, 0.1, 0.86] : [0.1, 0, 1];
  const top = add(grip, mul(sdir, 15));
  out.push(
    p('cap', add(grip, mul(sdir, 4)), [0.8, 13, 0], VIOLET, 'h-shaft', { rot: alongZ(sdir) }),
    p('box', top, [3, 4.4, 3.4], PEARL, 'h-maul', {
      rot: alongZ(sdir, [1, 0, 0]),
      round: 1,
      rim: true,
    }),
    p('ell', add(top, mul(sdir, 0.4)), [1.5, 4.6, 1.5], TEAL, 'h-maulglow', {
      rot: alongZ(sdir, [1, 0, 0]),
      glow: pulse,
    }),
  );
  const handL = add(grip, mul(sdir, 5));
  for (const [sh, hand, s] of [
    [shR, grip, 'R'],
    [shL, handL, 'L'],
  ] as const) {
    const el = add(mul(add(sh, hand), 0.5), [-2, s === 'R' ? -3 : 3, -2]);
    out.push(
      pod(sh, el, 1.8, 1.8, VIOLET, `upper${s}`),
      blade(el, hand, 2.2, 2.4, PEARL, `fore${s}`, [0, 0, 1]),
    );
  }
  return {
    prims: out,
    decals: [],
    ...(slam ? { overlays: shot(add(top, mul(sdir, 3)), TEAL, true) } : {}),
  };
};
