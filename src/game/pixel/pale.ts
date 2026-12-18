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
import { flashGrid, partIds, podOf, primMaker, slabOf, capOf, type Model } from './model';
import type { BodyPose, Build } from './constructs';
import { ACCENT, ARMOR, BILE, BONE, FLASH, GUN, POUCH, SINEW, VISOR, type Ramp } from './palette';
import { Z_PER_PX, add, alongZ, mm, mul, rotY, rotZ, type Prim, type V3 } from './rig';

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

const bile4: Ramp = [BILE[1], BILE[2], BILE[3], BILE[4]] as Ramp;
const drain = (pose: BodyPose, frame: number): number =>
  pose === 'shoot' && frame === 0 ? 4 : pose === 'aim' ? 3 : frame === 1 || frame === 2 ? 3 : 2;
const bobOf = (pose: BodyPose, frame: number): number =>
  pose === 'walk'
    ? frame % 2 === 0
      ? Z_PER_PX
      : 0
    : pose === 'idle' && (frame === 1 || frame === 2)
      ? Z_PER_PX
      : 0;
const shot = (at: V3, big = false): Model['overlays'] => [{ at, grid: flashGrid(bile4, big) }];

// --- Hush ---------------------------------------------------------------------------------------
export const hush: Build = (pose, frame) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const z = 22 + bobOf(pose, frame) * (pose === 'walk' ? -1 : 1);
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
export const gleaner: Build = (pose, frame) => {
  const out: Prim[] = [];
  const g = drain(pose, frame);
  const bob = bobOf(pose, frame);
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob];
  const aiming = pose === 'aim' || pose === 'shoot';
  // Long thin legs with backward knees, clawed feet.
  for (const side of [-1, 1] as const) {
    const ph = side < 0 ? frame % 4 : (frame + 2) % 4;
    const dx = pose === 'walk' ? ([5, 0, -5, 0][ph] as number) : aiming ? (side < 0 ? -3 : 4) : 0;
    const lift = pose === 'walk' && ph === 3 ? 3.4 : 0;
    const hip: V3 = [-1, side * 4.2, 29];
    const knee: V3 = [-5 + dx * 0.4, side * 5.4, 18 + lift * 0.5];
    const ankle: V3 = [1 + dx, side * 5.6, 6 + lift];
    const toe: V3 = [6 + dx, side * 5.8, 1 + lift];
    out.push(
      cap(hip, knee, 1.7, SINEW, `g-thigh${side}`),
      slab(knee, ankle, 1.5, 1.9, BONE, `g-shin${side}`, { rim: true }),
      slab(ankle, toe, 1, 1.6, BONE, `g-foot${side}`, { bias: -1 }, [0, 0, 1]),
      slab(ankle, add(ankle, [-3.6, 0, -4.4]), 0.7, 1, BONE, `g-spur${side}`),
    );
  }
  out.push(mk('ell', [-1, 0, 29.6], [3, 4.6, 2.4], BONE, 'g-pelvis', { rim: true }));
  // A stooped spine of plates, the ribcage forward, sinew beneath.
  const ch = hi([3.6, 0, 39.6]);
  out.push(
    pod(hi([-1.4, 0, 31]), ch, 2.6, 2.6, SINEW, 'g-spine'),
    mk('ell', ch, [4.8, 5, 6], BONE, 'g-ribs', { rot: rotY(0.55), rim: true }),
    mk('ell', add(ch, [2, 0, -2]), [3, 3.8, 4], SINEW, 'g-gut', { rot: rotY(0.55) }),
  );
  for (let i = 0; i < 3; i++)
    out.push(
      mk(
        'box',
        add(ch, [-3.6 + i * 1.4, 0, 3.6 - i * 2.6]),
        [1.2, 4.6 - i * 0.6, 0.6],
        BONE,
        `g-plate${i}`,
        {
          rot: rotY(0.55),
          round: 0.4,
          bias: 1,
        },
      ),
    );
  // An elongated skull, thrust forward, with two drain-glow eye slits.
  const sk = add(ch, [6.6, 0, 6.8]);
  out.push(
    mk('ell', sk, [5.4, 2.5, 2.3], BONE, 'g-skull', { rot: rotY(0.3), rim: true }),
    mk('ell', add(sk, [-3, 0, 1.6]), [3, 2.2, 1.4], BONE, 'g-crown', { rot: rotY(-0.3), bias: 1 }),
  );
  for (const side of [-1, 1] as const)
    out.push(
      mk('box', add(sk, [2.6, side * 1.5, 0.5]), [0.9, 0.4, 0.45], BILE, 'g-eye', { glow: g + 1 }),
    );
  // Left: a thin clawed arm. Right: the hook arm.
  const shL = add(ch, [-1, 5, 2]);
  const hL = add(ch, aiming ? [9, 7, -2] : [6, 7, -12]);
  out.push(
    cap(shL, add(mul(add(shL, hL), 0.5), [0, 1.6, -1]), 1.1, SINEW, 'g-armL'),
    slab(add(mul(add(shL, hL), 0.5), [0, 1.6, -1]), hL, 0.8, 1.1, BONE, 'g-foreL'),
    slab(hL, add(hL, [2.6, 0, -2.4]), 0.5, 0.9, BONE, 'g-clawL'),
  );
  const lunge = pose === 'shoot' ? (frame === 0 ? 6 : 3) : 0;
  const shR = add(ch, [-1, -5.4, 2.4]);
  const el = add(ch, aiming ? [5 + lunge * 0.5, -9.4, 4] : [3, -9.6, -4]);
  const wr = add(ch, aiming ? [13 + lunge, -9, 5 - lunge * 0.3] : [9, -10, -9]);
  const hdir: V3 = aiming ? [1, 0, 0] : [0.5, 0, -0.85];
  const h1 = add(wr, mul(hdir, 4.4));
  const h2 = add(h1, aiming ? [2, 0, -3.6] : [-0.6, 0, -4]);
  const h3 = add(h2, aiming ? [-2.6, 0, -2.6] : [-3.4, 0, -1.2]);
  out.push(
    slab(shR, el, 2, 2.4, BONE, 'g-upperR', { rim: true }),
    mk('ell', el, [2, 2, 2], SINEW, 'g-elbow'),
    slab(el, wr, 1.6, 2, BONE, 'g-foreR', { rim: true }),
    cap(wr, h1, 1.5, BONE, 'g-hook', { rim: true }),
    cap(h1, h2, 1.3, BONE, 'g-hook', { rim: true }),
    cap(h2, h3, 0.95, BONE, 'g-hook', { rim: true }),
    cap(add(wr, [0, 0.3, 0.6]), add(h1, [0, 0.3, 0.6]), 0.4, BILE, 'g-hookglow', { glow: g }),
  );
  return {
    prims: out,
    decals: [],
    ...(pose === 'shoot' && frame === 0 ? { overlays: shot(h2) } : {}),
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
  const bob = bobOf(pose, frame);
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
