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
import { flashGrid, partIds, primMaker, capOf, type Model } from './model';
import type { BodyPose, Build } from './constructs';
import { ACCENT, ARMOR, BILE, BONE, FLASH, GUN, POUCH, SINEW, VISOR, type Ramp } from './palette';
import {
  Z_PER_PX,
  add,
  alongZ,
  len,
  mm,
  mul,
  mv,
  rotY,
  rotZ,
  sub,
  type Prim,
  type V3,
} from './rig';

const mk = primMaker(partIds(600));
const cap = (a: V3, b: V3, r: number, ramp: Ramp, n: string, x: Partial<Prim> = {}): Prim =>
  capOf(mk, a, b, r, ramp, n, x);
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
/**
 * A listening thing: no face, only a great pale bell of bone turned toward the sound, split like a moth's wings, with
 * a wet hollow in the middle. It hangs in the air from nothing and trails its feeding cords.
 */
export const hush: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const tw = twitch(pose, frame);
  const pull = pose === 'shoot' ? ([1, 0.6][frame] ?? 0.2) : 0;
  const z = 23 + (walking ? stepBob(phase / 2 + 0.1) : -sag(pose, frame));
  const pitch = rotY(walking ? 0.3 : aiming ? -0.05 : 0.08);
  const at = (x: number, y: number, h: number): V3 => {
    const q = mv(pitch, [x, y, h]);
    return [q[0], q[1], q[2] + z];
  };
  // the hollow, and what listens in it
  out.push(
    mk('ell', at(-2.4, 0, -0.6), [4.4, 3.4, 5.6], SINEW, 'hu-body', {
      rot: pitch,
      hi: 2,
      rim: true,
    }),
    hollow(at(1.6, 0, 0.6), [1.8, 3, 4.6], 'hu-pit', { rot: pitch }),
    gland(at(3, 0, 0), [0.9, 1.1, aiming ? 2.8 : 1.7], 'hu-ear', g + (aiming ? 1 : 0), {
      rot: pitch,
    }),
  );
  // Two wings of bone a side, cupped round the hollow: wide to listen, folding forward to feed.
  const cup = aiming ? 0.75 : 0.28 + tw * 0.2;
  for (const side of [-1, 1] as const) {
    const fan = (
      a: V3,
      b: V3,
      w: number,
      k: readonly [number, number],
      n: string,
      x: Partial<Prim> = {},
    ): void => {
      const f = rotZ(side * cup);
      const m = (v: V3): V3 => {
        const q = mv(f, sub(v, [0, side * 2, 0]));
        return at(q[0], q[1] + side * 2, q[2]);
      };
      out.push(bone(m(a), m(b), w, 0.9, k, n, [1, 0, 0], x));
    };
    fan([0.4, side * 2.4, 2.4], [-1.4, side * 11.4, 9.6], 3.9, [0.34, 0.8], `hu-fan${side}`, {
      bias: 1,
    });
    fan([0.6, side * 2.6, 0.4], [-1, side * 12.4, 1.4], 2.9, [0.3, 0.8], `hu-fan2${side}`);
    fan([0.6, side * 2.4, -2], [-0.6, side * 8.4, -7.4], 2.6, [0.25, 0.8], `hu-fan3${side}`, {
      bias: -1,
    });
  }
  // a ridge over the top and a keel below hold the bell together
  out.push(
    bone(at(2.2, 0, 5), at(-7, 0, 9.4), 1.9, 1.7, [0.3, 0.3], 'hu-crest', [0, 0, 1], { bias: 1 }),
    bone(at(1.6, 0, -4), at(-1, 0, -9.4), 1.6, 1.4, [0.3, 0.5], 'hu-chin'),
  );
  // The cords: they hang in still air and lag behind it when it drifts; the middle one is the siphon.
  const lag = walking ? 3.4 + Math.sin(phase * 2 * Math.PI) : 0;
  [-3, -1.4, 1.4, 3].forEach((y, i) => {
    const sway =
      Math.sin(phase * 2 * Math.PI + i * 1.7) * (walking ? 1.6 : 1) + (i === 2 ? tw * 2 : 0);
    const a = at(-2.6, y, -4.4);
    const m = add(a, [-1 - lag * 0.6, y * 0.4 + sway * 0.5, -5.4]);
    const b = add(m, [-0.6 - lag, y * 0.3 + sway, i % 2 ? -6 : -3.6]);
    out.push(cord(a, m, 1.1, 0.8, `hu-cord${i}`), cord(m, b, 0.9, 0.5, `hu-cord${i}`));
  });
  const root = at(0.6, 0, -5);
  const bend = aiming ? at(7, 0, -9 + pull * 2) : add(root, [2 - lag, tw, -5.4]);
  const tip = aiming
    ? at(15 + pull * 3, 0, -4 + pull * 2)
    : add(bend, [2.4 - lag * 0.6, tw * 2, -5]);
  out.push(
    cord(root, bend, 1.5, 0.85, 'hu-siphon'),
    cord(bend, tip, 1.3, 0.7, 'hu-siphon'),
    bone(
      add(tip, mul(sub(bend, tip), 0.2)),
      add(tip, mul(sub(tip, bend), 0.24)),
      1,
      1,
      0.3,
      'hu-barb',
    ),
  );
  if (aiming) out.push(gland(tip, [1.5, 1.5, 1.5], 'hu-tip', g + 1));
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(tip, [2.4, 0, 0])) } : {}),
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
/**
 * A rooted spire: ribs of bone grown up round a throat of light and hooked together at the top, one of them broken
 * short. It has no front. Its roots lie across the ground and draw.
 */
export const winnower: Build = (pose, frame, phase = frame / 4) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const wake = pose === 'aim' || pose === 'shoot' ? 1 : 0;
  const tw = twitch(pose, frame);
  // Roots: they rise, bend and go under; bone has grown on their knuckles.
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3 + (i % 2) * 0.16;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const side: V3 = [-d[1], d[0], 0];
    const r = i % 2 ? 13 : 16.4;
    const m = add(mul(d, 8.6), add(mul(side, 1.4), [0, 0, 5.6]));
    const e = add(mul(d, r), add(mul(side, -1.6), [0, 0, 0.6]));
    out.push(
      cord(add(mul(d, 3), [0, 0, 6]), m, 2.7, 0.8, `wi-root${i}`),
      cord(m, e, 2.1, 0.35, `wi-root${i}`),
      bone(
        add(m, add(mul(d, -2.4), [0, 0, 1.8])),
        add(m, add(mul(d, 3), [0, 0, -0.4])),
        1.9,
        1,
        0.4,
        `wi-knuckle${i}`,
        [0, 0, 1],
      ),
    );
  }
  // The throat: a column of dark sinew with the drain climbing it, one swallow a cycle.
  out.push(
    cord([0, 0, 4], [0, 0, 47], 5.4, 0.4, 'wi-throat'),
    mk('ell', [0, 0, 6], [7.4, 7.4, 4.4], SINEW, 'wi-base', { hi: 2, rim: true }),
  );
  const climb = pose === 'idle' ? frame % 4 : wake ? 3 : Math.floor(phase * 4) % 4;
  for (let i = 0; i < 4; i++)
    out.push(
      gland(
        [0, 0, 13 + i * 9.4],
        [6 - i * 0.9, 6 - i * 0.9, 2.9],
        `wi-gulp${i}`,
        wake ? g : i === climb ? 3 : i === (climb + 3) % 4 ? 2 : 1,
      ),
    );
  // The ribs: four hooked staves round it. They lean apart when it draws.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.5;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const R = (r: number, z: number, t = 0): V3 =>
      add(add(mul(d, r), mul([-d[1], d[0], 0], t)), [0, 0, z]);
    const o = wake * 1.6;
    const pts: V3[] =
      i === 1
        ? [R(6.4, 3), R(8, 14), R(6.6, 25, 0.8), R(6 + tw, 33, 1.8)]
        : [
            R(6.4, 3),
            R(8.2, 15),
            R(6.2 + o * 0.5, 30, 0.8),
            R(4.4 + o, 45, 1.4),
            R(3 + o * 1.4, 54 + (i % 2) * 3, -0.4),
            R(-1.4 + o, 60 + i * 1.6, -2),
          ];
    out.push(
      ...hook(pts, 3.6, i === 1 ? 2.2 : 0.8, 1.15, `wi-rib${i}`, d).map((q, n) => ({
        ...q,
        bias: n > 1 ? 1 : 0,
      })),
    );
    // thorns up the outside, for climbing things to be caught on
    for (const [z, l] of [
      [16, 5],
      [29, 4.2],
    ] as const)
      if (!(i === 1 && z > 20))
        out.push(
          bone(
            R(8.6 - z * 0.06, z),
            R(8.6 - z * 0.06 + l, z + 4.6),
            1.4,
            1.3,
            0.2,
            `wi-thorn${i}${z}`,
            [0, 0, 1],
          ),
        );
  }
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot([0, 0, 52], true) } : {}),
  };
};

/** Cut through, the ribs fall open round the stump like a dead flower, and the throat goes dark. */
export const winnowerWreck: Build = () => {
  const out: Prim[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    out.push(
      cord(add(mul(d, 3), [0, 0, 5]), add(mul(d, 8), [0, 0, 3]), 2.6, 0.8, `wi-root${i}`),
      cord(add(mul(d, 8), [0, 0, 3]), add(mul(d, 13), [0, 0, 0.6]), 2, 0.35, `wi-root${i}`),
    );
  }
  out.push(
    mk('ell', [0, 0, 5], [7.4, 7.4, 4.4], SINEW, 'wi-base', { hi: 2, rim: true }),
    cord([0, 0, 4], [1.6, 1, 17], 5.2, 0.8, 'wi-throat'),
    hollow([1.7, 1, 17], [3.4, 3.4, 1.4], 'wi-cut'),
    cord([10, 3, 2], [18, -7, 1.6], 2.6, 0.6, 'wi-throatend'),
  );
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.5 + (i % 2) * 0.2;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const n: V3 = [-d[1], d[0], 0];
    const R = (r: number, z: number, t = 0): V3 => add(add(mul(d, r), mul(n, t)), [0, 0, z]);
    out.push(
      ...hook([R(5, 3), R(8.4, 10), R(11, i === 1 ? 15 : 13)], 3.6, 2.8, 1.15, `wi-rib${i}`, d),
      // the length above the break lies where it fell
      ...hook([R(12, 3, -4), R(17, 3.4, 5), R(15, 2.4, 14)], 3, 0.7, 1, `wi-fallen${i}`, [0, 0, 1]),
    );
  }
  return { prims: out, decals: [] };
};

// --- Thresher -----------------------------------------------------------------------------------
/**
 * A mass of limbs that feeds: a hunched carapace of overlapping slabs carried on six bent legs that do not match, and
 * for a head only a mouth, a ring of hooked jaws round the drain.
 */
const reaper = (pose: BodyPose, frame: number, phase: number, dead: boolean): Model => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const tw = twitch(pose, frame);
  const pull = pose === 'shoot' ? ([1, 0.6][frame] ?? 0.2) : 0;
  const bob = walking ? stepBob(phase - 0.12) : sag(pose, frame);
  const roll = walking ? Math.sin(phase * 2 * Math.PI) * 1.2 : 0;
  const b: V3 = [-1 - pull * 1.4, roll, dead ? 7 : 27 - bob + (aiming ? 1.4 : 0)];
  const B = (x: number, y: number, z: number): V3 => add(b, [x, y, z]);
  out.push(
    mk('ell', B(0, 0, -1), [11.6, 7.6, 7.4], SINEW, 't-body', { hi: 2, rim: true }),
    mk('ell', B(-2, 0, -6), [8, 5, 3.6], SINEW, 't-belly', { hi: 1 }),
  );
  // The carapace: four slabs, each riding over the one behind it, cracked down the middle; spines off the ridge.
  for (let i = 0; i < 4; i++) {
    const x = 7.4 - i * 5.6;
    const h = [8.4, 11.4, 10, 5.4][i] as number;
    const w = [6, 7.6, 7, 5][i] as number;
    for (const side of [-1, 1] as const)
      out.push(
        bone(
          B(x + 1, side * 0.4, h),
          B(x - 1.6, side * (w + 3.4), h - 9.4 + i * 0.6),
          3.9,
          1.5,
          [0.8, 0.9],
          `t-slab${i}${side}`,
          [0.3 - i * 0.24, side * 0.8, 1],
        ),
      );
    if (i < 3)
      out.push(
        bone(
          B(x, 0, h),
          B(x - 5 - i, (i - 1) * 1.6, h + 6.4 - i * 0.6),
          1.9,
          2.1,
          0.2,
          `t-spine${i}`,
          [1, 0, 1],
          { bias: 1 },
        ),
      );
  }
  // Legs: three a side, hip up to a high backward knee, then a long hooked shank. Tripod gait, dragged.
  for (const side of [-1, 1] as const)
    [8, 0.6, -8].forEach((x, i) => {
      const tri = (i + (side < 0 ? 0 : 1)) % 2;
      const st = walking
        ? drag(phase + tri * 0.5, 3.4, 5)
        : { dx: aiming ? (i - 1) * -1.2 : 0, lift: 0, up: 0 };
      const odd = side > 0 && i === 1 ? 3 : 0; // one leg has grown wrong
      const hip = B(x * 0.8, side * 6, -2);
      const knee: V3 = dead
        ? [x * 1.1, side * (15 - Math.abs(i - 1) * 2), 13 + ((i * 5 + (side > 0 ? 2 : 0)) % 7)]
        : [
            x * 1.25 + st.dx * 0.6,
            side * (14 + odd * 0.3),
            26 + odd + st.lift * 0.8 + (i === 1 ? 2.4 : 0) + tw * (tri ? 0.6 : 0),
          ];
      // dead, the shanks draw in over the body, as a spider's do
      const foot: V3 = dead
        ? [x * 0.7 + side, side * (5 + i), 16 + i * 1.4]
        : [x * 1.42 + st.dx, side * (17 - Math.abs(i - 1) * 2.4), 0.8 + st.lift];
      const mid = add(mul(add(knee, foot), 0.5), [x * 0.08, side * 2.4, 0]);
      const n = `${side}${i}`;
      out.push(
        cord(hip, knee, 2.9, 0.75, `t-thigh${n}`),
        bone(
          add(hip, [0, side, 2.6]),
          add(knee, [0, side * 0.8, 1.6]),
          2.4,
          1.3,
          0.8,
          `t-thighp${n}`,
          [0, 0, 1],
        ),
        ...hook([add(knee, [0, 0, 2]), mid, foot], 2.8, 0.8, 0.9, `t-shin${n}`, [0, side, 0]),
      );
    });
  // The mouth. No eyes: a wet pit, the lens in it, and five jaws that open like a hand.
  const open = dead ? 0.7 : aiming ? 1 : 0.25 + tw * 0.2;
  const m = B(12.4 + (aiming ? 2 : 0) + pull * 3, 0, -1.6);
  out.push(
    mk('ell', add(m, [-2.4, 0, 0]), [4, 6.2, 6.2], SINEW, 't-neck', { hi: 2, rim: true }),
    hollow(add(m, [0.8, 0, 0]), [2.2, 4.6, 4.6], 't-pit'),
    gland(add(m, [2, 0, 0]), [1.4, aiming ? 3.6 : 2.6, aiming ? 3.6 : 2.6], 't-lens', g),
  );
  if (aiming) out.push(gland(add(m, [3, 0, 0]), [1, 1.8, 1.8], 't-lens', 4));
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const d: V3 = [0, Math.cos(a), Math.sin(a)];
    out.push(
      ...hook(
        [
          add(m, mul(d, 5)),
          add(m, add(mul(d, 6.4 + open * 3.6), [4.4, 0, 0])),
          add(m, add(mul(d, 1.8 + open * 6.4), [9.6 - open * 1.4, 0, 0])),
        ],
        2.1,
        0.6,
        0.8,
        `t-jaw${i}`,
        d,
      ),
    );
  }
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(add(m, [8, 0, 0]), true) } : {}),
  };
};
export const thresher: Build = (pose, frame, phase = frame / 4) =>
  reaper(pose, frame, phase, false);
export const thresherWreck: Build = () => reaper('idle', 0, 0, true);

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
