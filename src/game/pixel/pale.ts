/**
 * The Pale's landing force (Act V) and the squad's Field Turret in pixel art (P1).
 *
 * The Pale are cold, industrial harvesters grown rather than built: bone-white carapace over ash grey,
 * dried-blood sinew underneath, and a pale chartreuse drain glow (palette BONE, SINEW, BILE), so they
 * share no hue with the Marines' blue-cyan or the Aegis's violet-teal. Their silhouettes are long and
 * insect-like where the Aegis are upright and elegant (bible: Enemy roster, the Pale).
 *
 *   hush      Hush: a floating seed-pod drone trailing sinew tendrils, a siphon proboscis.
 *   gleaner   Gleaner: a stooped, long-limbed hunter with an elongated skull and a huge hook arm.
 *   winnower  Winnower: a rooted extraction spike with glowing drain rings and splayed roots.
 *   thresher  Thresher: a hulking four-legged harvester with an extraction lens and mandibles.
 *
 * The Field Turret (engine def `turret`, built by the Engineer's Field Turret and Turret Nest) is
 * UTSC kit: a tripod, a boxy gun with a blue shield plate and a cyan sensor.
 */
import { step, stepBob, type Step } from './aegis';
import { flashGrid, partIds, podOf, primMaker, slabOf, capOf, type Model } from './model';
import type { BodyPose, Build } from './constructs';
import { ACCENT, ARMOR, BILE, BONE, FLASH, GUN, POUCH, SINEW, VISOR, type Ramp } from './palette';
import { Z_PER_PX, add, alongZ, len, mm, mul, rotY, rotZ, sub, type Prim, type V3 } from './rig';

const mk = primMaker(partIds(600));
const slab = (
  a: V3,
  b: V3,
  w: number,
  d: number,
  r: Ramp,
  n: string,
  x: Partial<Prim> = {},
  up: V3 = [1, 0, 0],
): Prim => slabOf(mk, a, b, w, d, r, n, x, up);
const cap = (a: V3, b: V3, r: number, ramp: Ramp, n: string, x: Partial<Prim> = {}): Prim =>
  capOf(mk, a, b, r, ramp, n, x);
const pod = (
  a: V3,
  b: V3,
  rx: number,
  ry: number,
  r: Ramp,
  n: string,
  x: Partial<Prim> = {},
): Prim => podOf(mk, a, b, rx, ry, r, n, x);

// --- the kit ------------------------------------------------------------------------------------
/** A grown plate of bone from `a` to `b`: half width `w`, half thickness `t` along `up`, `taper` left at `b`. */
const bone = (
  a: V3,
  b: V3,
  w: number,
  t: number,
  taper: number | readonly [number, number],
  n: string,
  up: V3 = [1, 0, 0],
  x: Partial<Prim> = {},
): Prim =>
  mk('box', mul(add(a, b), 0.5), [w, t, len(sub(b, a)) / 2], BONE, n, {
    rot: alongZ(sub(b, a), up),
    round: Math.min(w, t) * 0.7,
    rim: true,
    under: true,
    taper,
    ...x,
  });
/** Wet dark sinew: a tapering cord. */
const cord = (a: V3, b: V3, r: number, taper: number, n: string, x: Partial<Prim> = {}): Prim =>
  mk('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], SINEW, n, {
    rot: alongZ(sub(b, a)),
    taper,
    hi: 2,
    rim: true,
    ...x,
  });
/** A hollow: a pit so dark it reads as a hole. */
const hollow = (c: V3, size: V3, n: string, x: Partial<Prim> = {}): Prim =>
  mk('ell', c, size, SINEW, n, { glow: 0, ...x });
/** The drain glow, only where they feed or listen. */
const gland = (c: V3, size: V3, n: string, tone: number, x: Partial<Prim> = {}): Prim =>
  mk('ell', c, size, BILE, n, { glow: tone, ...x });

/** A curve through control points as tapering bone segments (hooks, horns, ribs): widths run from `w0` to `w1`. */
function hook(pts: readonly V3[], w0: number, w1: number, flat: number, n: string, up: V3): Prim[] {
  const out: Prim[] = [];
  const last = pts.length - 1;
  for (let i = 0; i < last; i++) {
    const a = w0 + ((w1 - w0) * i) / last;
    const b = w0 + ((w1 - w0) * (i + 1)) / last;
    const p0 = pts[i] as V3;
    const p1 = pts[i + 1] as V3;
    const d = mul(sub(p1, p0), 0.12);
    out.push(bone(sub(p0, d), add(p1, d), a * flat, a, b / a, n, up));
  }
  return out;
}

/** The glow of the drain: dull at rest, wet when they aim, bright on the pull. */
const drain = (pose: BodyPose, frame: number): number =>
  pose === 'shoot' && frame === 0
    ? 4
    : pose === 'aim' || pose === 'shoot'
      ? 3
      : frame % 4 === 2
        ? 3
        : 2;
/** The Pale breathe wrong: a slow sag and one quick twitch a cycle (the last idle frame). */
const sag = (pose: BodyPose, frame: number): number =>
  pose === 'idle' && (frame % 4 === 1 || frame % 4 === 2) ? Z_PER_PX : 0;
const twitch = (pose: BodyPose, frame: number): number =>
  pose === 'idle' && frame % 4 === 3 ? 1 : 0;
/** Their walk: the foot drags, then jerks forward. */
const drag = (phase: number, reach: number, lift: number): Step =>
  step(phase, reach, lift, 0.64, 2.4);
const bile4: Ramp = [BILE[1], BILE[2], BILE[3], BILE[4]] as Ramp;
const shot = (at: V3, big = false): Model['overlays'] => [{ at, grid: flashGrid(bile4, big) }];

// --- Hush ---------------------------------------------------------------------------------------
export const hush: Build = (pose, frame) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const z = 22 + sag(pose, frame) * (pose === 'walk' ? -1 : 1);
  const pitch = rotY(pose === 'walk' ? 0.32 : 0.18);
  const c: V3 = [0, 0, z];
  out.push(
    mk('ell', c, [7, 4.8, 4.4], BONE, 'hu-shell', { rot: pitch, rim: true }),
    mk('ell', add(c, [-0.6, 0, -2.6]), [5.4, 3.6, 2.2], SINEW, 'hu-belly', { rot: pitch }),
  );
  for (const x of [-3.2, 0, 3.2])
    out.push(
      mk('box', add(c, [x, 0, 0.4 - x * 0.18]), [0.7, 5.2, 4.8], BONE, 'hu-rib', {
        rot: pitch,
        round: 0.6,
        bias: 1,
      }),
    );
  for (const side of [-1, 1] as const)
    out.push(mk('ell', add(c, [5.4, side * 2, 0.4]), [0.8, 0.8, 0.8], BILE, 'hu-eye', { glow: g }));
  const reach = pose === 'aim' || pose === 'shoot' ? 2.4 : 0;
  const tip = add(c, [12 + reach, 0, -4.2 + reach * 0.6]);
  out.push(
    cap(add(c, [5.6, 0, -1.6]), tip, 1, SINEW, 'hu-siphon'),
    mk('ell', tip, [1.2, 1.2, 1.2], BILE, 'hu-tip', { glow: g + 1 }),
  );
  // Three hanging tendrils, swaying.
  const sway = ([0, 1, 0, -1][frame % 4] as number) * (pose === 'walk' ? 2 : 1);
  [-2.2, 0, 2.2].forEach((y, i) => {
    const a = add(c, [-2.4 - Math.abs(y) * 0.3, y, -3]);
    const m = add(a, [-1.6 + sway * 0.4, y * 0.3, -5]);
    const b = add(m, [-1.4 + sway * (i === 1 ? -0.6 : 0.8), y * 0.2, -5]);
    out.push(
      cap(a, m, 0.75, SINEW, 'hu-tendril'),
      cap(m, b, 0.55, SINEW, 'hu-tendril'),
      mk('ell', b, [0.6, 0.6, 0.6], BILE, 'hu-tendriltip', { glow: 1 }),
    );
  });
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(tip, [2.6, 0, -1])) } : {}),
  };
};

// --- Gleaner ------------------------------------------------------------------------------------
/**
 * A gaunt reaper: starved legs that bend the wrong way, a spine arched higher than its skull, a hollow where the face
 * should be, and one arm grown into a scythe as long as its leg.
 */
export const gleaner: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const bob = walking ? stepBob(phase - 0.12) : sag(pose, frame);
  const tw = twitch(pose, frame);
  const pull = pose === 'shoot' ? ([1, 0.6][frame] ?? 0.25) : 0;
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const st = walking
      ? drag(phase + (side < 0 ? 0 : 0.5), 7, 4.4)
      : { dx: aiming ? side * -5 : side * 2.4, lift: 0, up: 0 };
    const hip: V3 = [-3, side * 3.4, 29 - bob * 0.5];
    const knee: V3 = [-8.4 + st.dx * 0.5 + st.up, side * 8.8, 18.6 + st.lift * 0.8];
    const ankle: V3 = [0.6 + st.dx - st.up * 2, side * 6.4, 7.6 + st.lift];
    out.push(
      cord(hip, knee, 2.5, 0.62, `g-thigh${s}`),
      cord(knee, ankle, 1.5, 0.8, `g-shank${s}`),
      bone(
        add(hip, [-1.4, side, 1]),
        add(knee, [-1.6, side * 0.6, 1.6]),
        1.7,
        1,
        [0.6, 0.8],
        `g-thighp${s}`,
      ),
      bone(add(knee, [-2.6, 0, 4]), add(ankle, [0.6, 0, 0.6]), 1.6, 1.3, [0.6, 0.7], `g-shin${s}`),
      // two long toes and a back claw
      bone(ankle, add(ankle, [6.6, side * 2.6, -6.4]), 1.1, 1.2, 0.35, `g-toe${s}`, [0, 0, 1], {
        bias: -1,
      }),
      bone(ankle, add(ankle, [7, side * -2, -6.6]), 1.1, 1.2, 0.35, `g-toe2${s}`, [0, 0, 1], {
        bias: -1,
      }),
      bone(ankle, add(ankle, [-4, 0, -6]), 0.9, 1, 0.4, `g-claw${s}`, [1, 0, 0], { bias: -1 }),
    );
  }
  // The arch of the back: pelvis, a bare cord of a waist, then the hump with a row of spines.
  const hump = hi([-1.4, 0, 45 + tw]);
  const chest = hi([4.4, 0, 41]);
  out.push(
    mk('ell', hi([-3, 0, 29.6]), [3, 4.6, 2.6], BONE, 'g-pelvis', { rim: true, bias: -1 }),
    cord(hi([-3.4, 0, 30]), hump, 2, 1.5, 'g-waist'),
    mk('ell', add(chest, [-2.6, 0, 0.6]), [6, 4.6, 6], SINEW, 'g-lung', {
      rot: rotY(0.7),
      hi: 2,
      rim: true,
    }),
  );
  // ribs: three pairs of hooked bones closing round the lung, the gaps left open
  for (let i = 0; i < 3; i++)
    for (const side of [-1, 1] as const) {
      const root = add(hump, [2.4 * i - 2.4, side * 1.6, 2.4 - i * 1.6]);
      out.push(
        ...hook(
          [
            root,
            add(root, [2.6, side * (5.6 - i * 0.6), -3.4]),
            add(root, [7, side * (4.4 - i * 0.6), -7.4]),
          ],
          1.3,
          0.7,
          0.9,
          `g-rib${i}${side}`,
          [1, 0, 0.6],
        ),
      );
    }
  const back: readonly V3[] = [
    [-7.4, 0, 37],
    [-7, 0, 43],
    [-3.6, 0, 48],
    [1.6, 0, 50],
  ];
  back.forEach((v, i) => {
    const at = hi(add(v, [0, 0, tw]));
    const d: V3 = (
      [
        [-5, 0, 0.6],
        [-5.4, 0, 3.4],
        [-3.4, 0, 5.6],
        [-0.4, 0, 4.4],
      ] as const
    )[i] as V3;
    out.push(
      bone(add(at, [1.4, 0, -0.6]), add(at, d), 1.9, 1.9, [0.2, 0.3], `g-spine${i}`, [1, 0, 1]),
    );
  });
  // The skull hangs below the hump on a long neck: a split bone hood round a pit, a glow far back in it.
  const sk = add(chest, [aiming ? 9 : 8, tw * 1.4, aiming ? 5.4 : 3]);
  out.push(
    cord(hi([1.6, 0, 47]), add(sk, [-2, 0, 0.6]), 1.8, 0.9, 'g-neck'),
    hollow(add(sk, [1.8, 0, -1]), [2.2, 2.2, 3.4], 'g-pit', { rot: rotY(-0.25) }),
    gland(add(sk, [3.7, 0, -0.4]), [0.7, 0.9, aiming ? 2 : 1.2], 'g-glow', g),
    bone(
      add(sk, [4.4, 0, 3]),
      add(sk, [-7.4, 0, 4.6]),
      2.9,
      1.5,
      [0.5, 0.5],
      'g-crown',
      [0, 0, 1],
      { bias: 1 },
    ),
  );
  for (const side of [-1, 1] as const)
    out.push(
      // the two halves of the hood, running down to a pair of mandibles
      bone(
        add(sk, [2, side * 2.6, 3]),
        add(sk, [3.4, side * 1.5, -7]),
        1.9,
        0.9,
        [0.3, 0.7],
        `g-hood${side}`,
        [0, side, 0],
      ),
    );
  // Left: a starved arm, three long fingers. It reaches for the ground as it goes.
  const shL = hi([1.4, 5.6, 44]);
  const elL: V3 = aiming ? hi([4, 12.4, 37]) : hi([-1, 13, 34]);
  const hL: V3 = aiming ? hi([14, 9, 36]) : hi([5 + (walking ? 1.6 : 0), 10.4, 21 - tw]);
  out.push(
    cord(shL, elL, 1.5, 0.8, 'g-armL'),
    bone(add(elL, [-1.4, 0.6, 1.4]), hL, 1.2, 1.2, 0.6, 'g-foreL'),
  );
  for (const k of [-1, 0, 1])
    out.push(
      bone(
        hL,
        add(hL, aiming ? [6.4, k * 2.4, 1 - Math.abs(k)] : [2.6, k * 2, -6.6]),
        0.7,
        0.8,
        0.4,
        `g-finger${k}`,
      ),
    );
  // Right: the scythe. A thick shoulder, a short forearm and the long hook, laid back along the body or thrown out.
  const shR = hi([0.4, -6, 45.6]);
  const elR: V3 = aiming ? hi([4 + pull * 4, -12, 43]) : hi([-3, -12, 38]);
  const wr: V3 = aiming ? hi([13 + pull * 4, -10, 46 - pull * 5]) : hi([5, -12.4, 33]);
  const blade: V3[] = aiming
    ? [
        wr,
        add(wr, [8, 1, 4 - pull * 3]),
        add(wr, [15, 3, 0.6 - pull * 5]),
        add(wr, [17 - pull * 3, 4.6, -9 - pull * 3]),
      ]
    : [
        wr,
        add(wr, [6.4, -3, 0.6]),
        add(wr, [10, -5.4, -8]),
        add(wr, [8.6, -4, -18.6]),
        add(wr, [4, 1, -27]),
      ];
  out.push(
    mk('ell', shR, [4.4, 4, 4], BONE, 'g-shoulderR', { rim: true, bias: 1 }),
    bone(add(shR, [1, -1, 3]), add(elR, [-1, -1, 1]), 2.6, 2.2, [0.7, 0.7], 'g-upperR', [0, 0, 1]),
    cord(elR, wr, 2.2, 0.9, 'g-foreR'),
    bone(
      add(elR, [-5, -0.4, 3]),
      add(wr, [0, -0.4, 1.6]),
      1.8,
      1.6,
      [1.1, 1],
      'g-guardR',
      [0, 0, 1],
    ),
    ...hook(blade, 3.3, 0.6, 0.55, 'g-hook', [0, 1, 0]),
    gland(add(wr, [0.6, 0, -1.2]), [2, 1.9, 1.5], 'g-hookglow', g),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0
      ? { overlays: shot(add(blade[blade.length - 1] as V3, [0, 0, -1])) }
      : {}),
  };
};

// --- Winnower -----------------------------------------------------------------------------------
export const winnower: Build = (pose, frame) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  // Splayed roots: five sinew tendrils into the ground, their tips glowing faintly.
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + 0.3;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const m = add(mul(d, 8.6), [0, 0, 3.2]);
    const e = add(mul(d, 14), [0, 0, 0.8]);
    out.push(
      cap(add(mul(d, 3), [0, 0, 5]), m, 1.8, SINEW, 'wi-root'),
      cap(m, e, 1.3, SINEW, 'wi-root'),
    );
    out.push(mk('ell', e, [0.9, 0.9, 0.7], BILE, 'wi-roottip', { glow: Math.max(1, g - 2) }));
  }
  // The spike: stacked tapering bone, three fins, two drain rings that pulse in turn.
  out.push(
    mk('ell', [0, 0, 6], [7.6, 7.6, 5], BONE, 'wi-base', { rim: true }),
    mk('ell', [0, 0, 16], [5.8, 5.8, 8.4], BONE, 'wi-s1', { rim: true }),
    mk('ell', [0, 0, 30], [4.4, 4.4, 9], BONE, 'wi-s2', { rim: true }),
    mk('ell', [0, 0, 43], [3, 3, 8.4], BONE, 'wi-s3', { rim: true }),
    cap([0, 0, 50], [0.6, 0, 59], 1.1, BONE, 'wi-tip', { rim: true }),
  );
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    out.push(
      slab(
        add(mul(d, 5.4), [0, 0, 10]),
        add(mul(d, 2.6), [0, 0, 47]),
        0.7,
        1.8,
        BONE,
        `wi-fin${i}`,
        { bias: 1 },
        d,
      ),
    );
  }
  const ringA = frame % 2 === 0 ? g : g - 1;
  const ringB = frame % 2 === 0 ? g - 1 : g;
  out.push(
    mk('ell', [0, 0, 22], [6.3, 6.3, 0.9], BILE, 'wi-ring', { glow: ringA }),
    mk('ell', [0, 0, 36], [5, 5, 0.8], BILE, 'wi-ring', { glow: ringB }),
    mk('ell', [0, 0, 47.4], [3.3, 3.3, 0.7], BILE, 'wi-ring', { glow: g }),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot([0.6, 0, 61], true) } : {}),
  };
};

// --- Thresher -----------------------------------------------------------------------------------
export const thresher: Build = (pose, frame) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const bob = sag(pose, frame);
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  const b = hi([0, 0, 25]);
  out.push(
    mk('ell', b, [12.6, 9, 8.4], BONE, 't-body', { rim: true }),
    mk('ell', add(b, [1, 0, -6]), [10, 7, 3.6], SINEW, 't-belly'),
  );
  for (let i = 0; i < 3; i++)
    out.push(
      mk(
        'box',
        add(b, [-6 + i * 5, 0, 7.6 - Math.abs(i - 1) * 1.2]),
        [2, 7.6 - Math.abs(i - 1), 1.2],
        BONE,
        `t-plate${i}`,
        {
          rot: rotY(-0.2 + i * 0.2),
          round: 0.8,
          rim: true,
          bias: 1,
        },
      ),
    );
  // Two exhaust chimneys venting drain glow.
  for (const side of [-1, 1] as const) {
    const top = add(b, [-6, side * 3.6, 15]);
    out.push(
      cap(add(b, [-4, side * 3.2, 7]), top, 1.6, BONE, 't-chimney', { rim: true }),
      mk('ell', add(top, [0, 0, 1.2]), [1.1, 1.1, 0.6], BILE, 't-vent', { glow: g }),
    );
  }
  // Four thick legs on a diagonal gait.
  const legs: readonly (readonly [number, -1 | 1])[] = [
    [1, -1],
    [1, 1],
    [-1, -1],
    [-1, 1],
  ];
  legs.forEach(([fx, side], i) => {
    const diag = fx > 0 === side > 0 ? 0 : 1;
    const up = pose === 'walk' && frame % 2 === 1 && diag === (frame === 1 ? 0 : 1);
    const dx = pose === 'walk' ? (diag === (frame < 2 ? 0 : 1) ? 2 : -2) : 0;
    const hip = add(b, [fx * 7, side * 6.4, -2]);
    const knee: V3 = [fx * 10 + dx * 0.5, side * 13, 17 + (up ? 2 : 0)];
    const foot: V3 = [fx * 11 + dx, side * 13.6, 1.4 + (up ? 3 : 0)];
    out.push(
      pod(hip, knee, 2.6, 2.6, SINEW, `t-thigh${i}`),
      slab(knee, foot, 2.2, 2.6, BONE, `t-shin${i}`, { rim: true }),
      mk('ell', knee, [2.6, 2.6, 2.6], BONE, `t-knee${i}`, { rim: true }),
    );
  });
  // The extraction lens on the front, flanked by mandibles.
  const aiming = pose === 'aim' || pose === 'shoot';
  const head = add(b, [13, 0, aiming ? 1 : -1]);
  out.push(
    mk('ell', head, [3.4, 5.8, 5.8], BONE, 't-head', { rot: rotY(aiming ? 0 : 0.2), rim: true }),
    mk('ell', add(head, [2.4, 0, 0]), [1.2, 4, 4], BILE, 't-lens', { glow: g + 1 }),
    mk('ell', add(head, [3, 0, 0]), [0.8, 2, 2], BILE, 't-lenscore', { glow: 4 }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      cap(
        add(head, [1, side * 4.6, -4]),
        add(head, [6.4, side * 2.4, -8.6]),
        1.1,
        BONE,
        `t-mandible${side}`,
        {
          rim: true,
        },
      ),
    );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(head, [6, 0, 0]), true) } : {}),
  };
};

// --- Field Turret -------------------------------------------------------------------------------
export const turret: Build = (pose, frame) => {
  const out: Prim[] = [];
  const aiming = pose === 'aim' || pose === 'shoot';
  // The tripod and pivot.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI + (i * 2 * Math.PI) / 3;
    out.push(cap([0, 0, 9], [Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0.9], 0.9, GUN, 'tu-leg'));
  }
  out.push(cap([0, 0, 7.6], [0, 0, 12.4], 1.7, GUN, 'tu-pivot'));
  // The gun sweeps a little at rest (idle), holds level when aiming, recoils when it fires.
  const yaw = aiming ? 0 : ([0, 0.16, 0, -0.16][frame % 4] as number);
  const kick = pose === 'shoot' ? (frame === 0 ? -1.2 : -0.5) : 0;
  const r = rotZ(yaw);
  const G = (v: V3): V3 => {
    const x = v[0] + kick;
    return [r[0][0] * x + r[1][0] * v[1], r[0][1] * x + r[1][1] * v[1], v[2]];
  };
  out.push(
    mk('box', G([1, 0, 15]), [4.4, 2.8, 2.8], ARMOR, 'tu-body', { rot: r, round: 0.9, rim: true }),
    mk('cap', G([8.4, 0, 15.4]), [1, 3.6, 0], GUN, 'tu-barrel', {
      rot: alongZ([Math.cos(yaw), Math.sin(yaw), 0]),
    }),
    mk('box', G([12.2, 0, 15.4]), [0.9, 1.1, 1.1], GUN, 'tu-muzzle', { rot: r, round: 0.3 }),
    mk('box', G([4.8, 0, 16.6]), [0.8, 4.8, 3.6], ACCENT, 'tu-shield', {
      rot: mm(r, rotY(-0.12)),
      round: 0.6,
      rim: true,
    }),
    mk('box', G([-2.4, -3.8, 14]), [1.8, 1.2, 1.8], POUCH, 'tu-ammo', { rot: r, round: 0.4 }),
    mk('box', G([2.4, 0, 18.4]), [1.2, 1.4, 0.9], VISOR, 'tu-sensor', {
      rot: r,
      glow: aiming ? 4 : frame % 2 === 0 ? 3 : 2,
      round: 0.3,
    }),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0
      ? { overlays: [{ at: G([15, 0, 15.4]), grid: flashGrid(FLASH) }] }
      : {}),
  };
};
