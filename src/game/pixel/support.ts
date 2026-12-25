/**
 * The support units and turrets the squad fields (bible: "Squad deployment and mission resolution", support units),
 * sculpted with the Marines' own helpers and materials (soldierKit.ts) and their plate shading, and pixelled through the
 * rig for every facing and pose (units.ts bakes them into their own atlases):
 *   turret      the Engineer's Field Turret: a tall plated tripod, a boxy gun with a finned barrel behind a split blue
 *               shield, an ammo drum on its left and a cyan sensor on top.
 *   kitTurret   the turret kit set down: an olive ammo crate unfolded into a low gun mount on four splayed outriggers,
 *               twin short barrels behind a wide hazard-striped mantlet. Squat where the Field Turret is tall.
 *   reconDrone  the recon drone: a wedge-nosed quad-rotor hovering a head above the ground, four shrouded rotors, a big
 *               sensor eye under the nose; it goes down by settling on its belly.
 *   mule        the Mule (20 HP, armour 1): a four-legged cargo walker the size of a pony, a khaki hull with kit
 *               strapped on its back, a sensor head on a short neck and a pintle gun on a ring mount. It holds its
 *               tile in battle; the walk frames exist for the screens that show it moving.
 *   bulldog     the Bulldog (35 HP, armour 3): a six-wheeled armoured carrier, slab sided with a sloped glacis, a
 *               wedge turret and a long gun, a blue UTSC band round the hull. Heavier and longer than the Mule.
 * DOM-free and deterministic.
 */
import type { Build } from './constructs';
import type { Grid } from './buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CRATE,
  HAZARD,
  KHAKI,
  OLIVE_PLATE,
  POUCH,
  SUIT,
  VISOR,
} from './palette';
import { I3, Z_PER_PX, add, mm, mul, norm, rotX, rotY, rotZ, sub, type V3 } from './rig';
import {
  G_FLASH,
  G_FLASH_BIG,
  LEATHER,
  STEEL,
  Sculpt,
  at,
  frame as frameAt,
  inside,
  part,
  type Frame,
} from './soldierKit';
import type { Model } from './model';

type Pose = Parameters<Build>[0];
const W: Frame = frameAt([0, 0, 0]);
const firing = (pose: Pose): boolean => pose === 'aim' || pose === 'shoot';
/** The barrel's recoil over the three frames of a shot. */
const kickOf = (pose: Pose, fr: number, k: number): number =>
  pose === 'shoot' ? -k * ([1, 0.6, 0.2][fr] as number) : 0;
/** A gun mount's slow sweep at rest. */
const sweep = (pose: Pose, fr: number, a: number): number =>
  firing(pose) ? 0 : ([0, a, 0, -a][fr % 4] as number);
const finish = (s: Sculpt, pose: Pose, fr: number, muzzle: V3, grid: Grid = G_FLASH): Model => ({
  prims: s.prims,
  decals: s.decals,
  ...(pose === 'shoot' && fr === 0 ? { overlays: [{ at: muzzle, grid }] } : {}),
});
const sensorTone = (pose: Pose, fr: number): number => (firing(pose) ? 4 : fr % 2 === 0 ? 3 : 2);

// --- the Field Turret -------------------------------------------------------------------------------------------------
export const turret: Build = (pose, fr) => {
  const s = new Sculpt();
  // The tripod: one leg back, two forward, each with its own shin plate and pad.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI + (i * 2 * Math.PI) / 3;
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const foot = add(mul(d, 9.8), [0, 0, 0.8]);
    const top: V3 = add(mul(d, 1.6), [0, 0, 10]);
    s.cap(W, top, foot, 0.9, STEEL, 'tu-leg', { bias: -1 });
    s.plate(
      add(mul(top, 0.8), mul(foot, 0.2)),
      add(mul(top, 0.3), mul(foot, 0.7)),
      1.1,
      1.7,
      ARMOR,
      `tu-shin${i}`,
      d,
      { rim: true, bias: -1 },
    );
    s.box({ o: foot, r: rotZ(a) }, [0, 0, -0.1], [2, 1.7, 0.7], SUIT, 'tu-pad', { hi: 2 });
  }
  s.box(W, [0, 0, 10.4], [2.6, 2.6, 1.6], STEEL, 'tu-pivot', { round: 1, bias: -1 });
  const G: Frame = { o: [0, 0, 15.4], r: rotZ(sweep(pose, fr, 0.16)) };
  const K = inside(G, [kickOf(pose, fr, 1.6), 0, 0]);
  s.box(K, [-0.6, 0, 0], [5, 3, 2.9], ARMOR, 'tu-body', { round: 0.9, rim: true });
  s.box(K, [-4.6, 0, 0.2], [1.4, 2.2, 2], STEEL, 'tu-breech', { round: 0.5, bias: -1 });
  s.cap(K, [4, 0, 0.4], [14, 0, 0.4], 1, STEEL, 'tu-barrel', { rim: true });
  for (const x of [7.6, 9.8])
    s.box(K, [x, 0, 0.4], [0.6, 1.7, 1.7], STEEL, 'tu-fin', { round: 0.5 });
  s.box(K, [14.4, 0, 0.4], [1.2, 1.5, 1.5], STEEL, 'tu-muzzle', { round: 0.4, rim: true });
  // The split shield: two blue plates raked back either side of the barrel, a bright lip on top.
  for (const y of [-1, 1]) {
    s.box(G, [4.4, y * 3.6, 0.9], [0.9, 2.5, 4], ACCENT, `tu-shield${y}`, {
      rot: mm(rotZ(y * -0.08), rotY(-0.18)),
      round: 0.6,
      taper: [0, 0.1],
      rim: true,
      clean: true,
    });
  }
  s.ell(G, [-0.6, 4.6, -0.6], [2.8, 1.5, 2.8], LEATHER, 'tu-drum', { rim: true });
  s.box(G, [-0.8, 0, 3.7], [1.8, 1.7, 1.1], STEEL, 'tu-optic', { round: 0.5, rim: true });
  s.box(G, [1.1, 0, 3.8], [0.5, 1.2, 0.8], VISOR, 'tu-sensor', {
    round: 0.3,
    glow: sensorTone(pose, fr),
  });
  return finish(s, pose, fr, at(K, [17.4, 0, 0.4]));
};

// --- the turret kit -------------------------------------------------------------------------------------------------------
export const kitTurret: Build = (pose, fr) => {
  const s = new Sculpt();
  // The crate it came in, its lid folded down behind it.
  s.box(W, [0, 0, 2.6], [6, 5.4, 2.4], CRATE, 'tk-crate', { round: 0.7, rim: true, bias: -1 });
  s.box(W, [0, 0, 4.6], [6.4, 5.8, 0.7], OLIVE_PLATE, 'tk-rim', { round: 0.4, rim: true });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const d: V3 = [Math.cos(a), Math.sin(a) * 0.88, 0];
    const foot = add(mul(d, 13), [0, 0, 0.8]);
    s.plate(add(mul(d, 5.6), [0, 0, 4]), foot, 1.1, 1.8, OLIVE_PLATE, `tk-leg${i}`, [0, 0, 1], {
      rim: true,
      taper: [0, 0.14],
    });
    s.box({ o: foot, r: rotZ(a) }, [0.4, 0, -0.1], [2.2, 2, 0.7], SUIT, 'tk-foot', { hi: 2 });
  }
  s.cap(W, [0, 0, 5], [0, 0, 8], 2.4, STEEL, 'tk-pivot', { bias: -1 });
  const G: Frame = { o: [0, 0, 10.6], r: rotZ(sweep(pose, fr, 0.2)) };
  const K = inside(G, [kickOf(pose, fr, 1.4), 0, 0]);
  s.box(G, [-1, 0, 0], [4.6, 3.6, 2.4], OLIVE_PLATE, 'tk-body', { round: 0.8, rim: true });
  s.box(G, [3.8, 0, 0.5], [1, 5.8, 3], OLIVE_PLATE, 'tk-mantlet', {
    rot: rotY(-0.24),
    round: 0.6,
    taper: [0, -0.14],
    rim: true,
    clean: true,
  });
  for (const y of [-4.2, 0, 4.2])
    s.box(G, [5, y, -1.2], [0.4, 0.9, 0.7], HAZARD, 'tk-stripe', { round: 0.2, hi: 2 });
  s.box(G, [-1.4, 4.4, -0.4], [2.2, 1.2, 2], POUCH, 'tk-ammo', { round: 0.5, rim: true });
  s.box(G, [-1, 0, 3], [1.5, 1.5, 0.9], STEEL, 'tk-optic', { round: 0.4, rim: true });
  s.box(G, [0.7, 0, 3.1], [0.4, 1.1, 0.7], VISOR, 'tk-sensor', {
    round: 0.3,
    glow: sensorTone(pose, fr),
  });
  for (const y of [-1.7, 1.7]) {
    s.cap(K, [4, y, 0.4], [12, y, 0.4], 0.95, STEEL, `tk-barrel${y}`, { rim: true });
    s.box(K, [12.4, y, 0.4], [1, 1.2, 1.3], STEEL, `tk-muzzle${y}`, { round: 0.3, rim: true });
  }
  return finish(s, pose, fr, at(K, [15, 0, 0.4]));
};

// --- the recon drone ------------------------------------------------------------------------------------------------------
/** Hover height of the drone's hull (model units). */
export const DRONE_HOVER = 22;

export const reconDrone: Build = (pose, fr) => {
  const s = new Sculpt();
  const bob = pose === 'idle' ? ([0, 1, 1, 0][fr % 4] as number) * Z_PER_PX : 0;
  const lean = pose === 'walk' ? 0.2 : pose === 'shoot' ? -0.1 : 0;
  const D: Frame = { o: [0, 0, DRONE_HOVER + bob], r: rotY(lean) };
  // The hull: a wedge that narrows to the nose, a blue spine, the eye slung under the chin.
  s.box(D, [0, 0, 0], [7, 4.2, 2.2], ARMOR, 'dr-hull', { round: 1.3, rim: true, clean: true });
  s.box(D, [-1.4, 0, 2.2], [4.4, 1.5, 0.8], ACCENT, 'dr-spine', { round: 0.6, rim: true });
  s.ell(D, [6.2, 0, -1.2], [3, 3.2, 2.9], STEEL, 'dr-ball', { rim: true, bias: -1 });
  s.ell(D, [8.4, 0, -1.4], [1.3, 2.3, 1.9], VISOR, 'dr-eye', { glow: sensorTone(pose, fr) });
  s.box(D, [-7, 0, 0.4], [0.6, 0.9, 0.7], ALERT, 'dr-tail', { glow: fr % 2 ? 2 : 1 });
  s.cap(D, [-5.4, 1.8, 2], [-7.4, 2.2, 7], 0.45, SUIT, 'dr-aerial', { noCast: true });
  // Four shrouded rotors: a plated ring, a dark well, a blade that turns.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const tip: V3 = [Math.cos(a) * 11, Math.sin(a) * 10.6, 0.6];
    s.cap(D, [Math.cos(a) * 3, Math.sin(a) * 3, 0.2], tip, 0.9, STEEL, 'dr-arm', { bias: -1 });
    s.ell(D, tip, [4.9, 4.9, 1.5], ARMOR, `dr-ring${i}`, { rim: true });
    s.ell(D, add(tip, [0, 0, 0.9]), [3.9, 3.9, 0.9], SUIT, `dr-well${i}`, { hi: 1 });
    s.box(D, add(tip, [0, 0, 1.8]), [3.6, 0.55, 0.3], ARMOR, `dr-blade${i}`, {
      rot: rotZ(((fr * 3 + i) * Math.PI) / 4),
      round: 0.2,
      lo: 3,
      noCast: true,
    });
  }
  return finish(s, pose, fr, at(D, [11.4, 0, -1.4]));
};

// --- the Mule -------------------------------------------------------------------------------------------------------------
/** A foot of the trot over the six walk frames: forward of the hip, and off the ground. */
const TROT_X = [4.2, 1.6, -1.2, -4.2, -2.6, 2.2];
const TROT_Z = [0.4, 0, 0, 0.8, 3, 2];

export const mule: Build = (pose, fr) => {
  const s = new Sculpt();
  const walking = pose === 'walk';
  const bob = walking
    ? ([0.5, 1, 0][fr % 3] as number) * Z_PER_PX
    : pose === 'idle' && (fr === 1 || fr === 2)
      ? Z_PER_PX
      : 0;
  const hz = 15.6 - bob;
  // Four legs, the diagonal pairs together: a plated thigh, a backward knee, a shin plate, a broad pad.
  for (const [lx, ly, ph] of [
    [7.2, 5, 0],
    [7.2, -5, 3],
    [-7.2, 5, 3],
    [-7.2, -5, 0],
  ] as const) {
    const n = `${lx > 0 ? 'f' : 'b'}${ly > 0 ? 'l' : 'r'}`;
    const phase = (fr + ph) % 6;
    const sw = walking ? (TROT_X[phase] as number) : 0;
    const lift = walking ? (TROT_Z[phase] as number) : 0;
    const hip: V3 = [lx, ly * 1.2, hz];
    const foot: V3 = [lx + sw + 0.6, ly * 1.42, 1.6 + lift];
    const knee: V3 = [(hip[0] + foot[0]) / 2 - 3.2, ly * 1.42, (hip[2] + foot[2]) / 2 + 0.8];
    const front = norm(sub(foot, add(hip, [-8, 0, 0])));
    s.ell(W, hip, [2.8, 2.2, 2.8], STEEL, `mu-hip${n}`, { rim: true, bias: -1 });
    s.cap(W, hip, knee, 1.2, SUIT, `mu-joint${n}`, { hi: 1 });
    s.cap(W, knee, foot, 1.1, SUIT, `mu-joint${n}`, { hi: 1 });
    s.plate(
      add(mul(hip, 0.9), mul(knee, 0.1)),
      add(mul(hip, 0.2), mul(knee, 0.8)),
      1.9,
      2,
      KHAKI,
      `mu-thigh${n}`,
      front,
      { rim: true, taper: [-0.1, -0.1] },
    );
    s.plate(
      add(mul(knee, 0.8), mul(foot, 0.2)),
      add(mul(knee, 0.1), mul(foot, 0.9)),
      1.6,
      1.8,
      KHAKI,
      `mu-shin${n}`,
      front,
      { rim: true, bias: -1, taper: [0.14, 0.14] },
    );
    s.box(W, add(foot, [0.6, 0, -0.7]), [2.8, 2.2, 0.9], SUIT, `mu-pad${n}`, { round: 0.6, hi: 2 });
  }
  const H: Frame = {
    o: [0, 0, hz],
    r: rotZ(walking ? ([0.03, 0, 0, -0.03, 0, 0][fr] as number) : 0),
  };
  // The hull: a chamfered body over a dark belly, a hazard bumper.
  s.box(H, [0, 0, 2.6], [11, 5.4, 3.6], KHAKI, 'mu-hull', {
    round: 1.5,
    rim: true,
    taper: [-0.05, -0.12],
  });
  s.box(H, [0, 0, -1.2], [9.6, 4.4, 1.5], SUIT, 'mu-belly', { round: 0.8, hi: 2 });
  for (const y of [-1, 1])
    s.box(H, [-0.4, y * 5.5, 2.4], [4, 0.5, 1.8], OLIVE_PLATE, `mu-side${y}`, {
      round: 0.3,
      rim: true,
    });
  s.box(H, [11, 0, 1], [0.7, 4, 1], HAZARD, 'mu-bumper', { round: 0.4, hi: 2 });
  // Kit strapped on the back: a crate, a jerry can, a rolled tarp across the top.
  s.box(H, [-5, 0, 8.6], [4, 5, 2.8], OLIVE_PLATE, 'mu-crate', { round: 0.6, rim: true });
  for (const x of [-7, -3])
    s.box(H, [x, 0, 8.6], [0.5, 5.3, 3], LEATHER, 'mu-strap', { round: 0.2 });
  s.cap(H, [-5, -4.4, 12.6], [-5, 4.4, 12.6], 1.8, LEATHER, 'mu-tarp', { rim: true });
  s.box(H, [0.8, 3.4, 7.6], [1.6, 1.4, 2], POUCH, 'mu-can', { round: 0.5, rim: true });
  // The head: a sensor block on a short neck, a lit slot for eyes.
  s.cap(H, [9.6, 0, 3], [13.4, 0, 5], 1.7, SUIT, 'mu-neck', { hi: 2 });
  s.box(H, [14.8, 0, 5.8], [3, 3, 2.2], KHAKI, 'mu-head', { round: 0.9, rim: true });
  s.box(H, [17.6, 0, 5.8], [0.5, 2.3, 1.1], SUIT, 'mu-face', { round: 0.3, hi: 0 });
  s.box(H, [18, 0, 5.9], [0.4, 2.1, 0.8], VISOR, 'mu-eye', { round: 0.3, glow: 3 });
  s.box(H, [-11.2, -3.2, 3.6], [0.5, 0.8, 0.7], AMBER, 'mu-tail', { glow: fr % 2 ? 2 : 1 });
  s.cap(H, [-9.4, 4, 6], [-10.6, 4.4, 15], 0.45, SUIT, 'mu-aerial', { noCast: true });
  // The pintle gun on a ring mount over the shoulders.
  const G = inside(H, [4, 0, 12.4], rotZ(sweep(pose, fr, 0.14)));
  const K = inside(G, [kickOf(pose, fr, 1.2), 0, 0]);
  s.ell(H, [4, 0, 6.8], [3, 3, 1], STEEL, 'mu-ring', { rim: true, bias: -1 });
  s.cap(H, [4, 0, 7], [4, 0, 11.4], 1.2, SUIT, 'mu-pintle', { hi: 2 });
  s.box(K, [0, 0, 0.4], [3.4, 1.7, 1.8], STEEL, 'mu-gun', { round: 0.5, rim: true, bias: -1 });
  s.cap(K, [3, 0, 0.6], [10, 0, 0.6], 0.85, STEEL, 'mu-barrel', { rim: true });
  s.box(K, [10.6, 0, 0.6], [0.9, 1.1, 1.1], STEEL, 'mu-muzzle', { round: 0.3, rim: true });
  s.box(G, [-0.6, 2.3, -0.2], [1.6, 0.9, 1.5], LEATHER, 'mu-ammo', { round: 0.4 });
  return finish(s, pose, fr, at(K, [13, 0, 0.6]));
};

/** The Mule knocked down: its legs folded under it, the head drooped, the lamps out. */
export const muleWreck: Build = () => {
  const m = mule('idle', 0);
  const gone = ['thigh', 'shin', 'pad', 'joint'].flatMap((n) =>
    ['fl', 'fr', 'bl', 'br'].map((l) => part(`mu-${n}${l}`)),
  );
  const head = ['mu-head', 'mu-face', 'mu-eye'].map((n) => part(n));
  const prims = m.prims
    .filter((p) => !gone.includes(p.part))
    .map((p) => ({
      ...p,
      c: add(p.c, head.includes(p.part) ? [-0.6, 0, -12] : [0, 0, -9]),
      ...(p.glow !== undefined ? { glow: 0 } : {}),
    }));
  const s = new Sculpt();
  // The legs buckled out to the sides.
  for (const [x, y] of [
    [8, 9],
    [6, -9],
    [-8, 9],
    [-9, -9],
  ] as const)
    s.plate([x, y * 0.6, 4], [x - 4, y * 1.2, 1.2], 1.6, 1.9, KHAKI, `mu-bent${x}`, [0, 0, 1], {
      rim: true,
      bias: -1,
    });
  return { prims: [...prims, ...s.prims], decals: [] };
};

// --- the Bulldog -----------------------------------------------------------------------------------------------------------
export const bulldog: Build = (pose, fr) => {
  const s = new Sculpt();
  const rolling = pose === 'walk';
  const jolt = rolling
    ? ([0, 1, 0, 0, 1, 0][fr] as number)
    : pose === 'idle' && (fr === 1 || fr === 2)
      ? 1
      : 0;
  // Six big road wheels, half under the skirts; the hub bolts turn as it rolls.
  for (const wx of [-11.4, 0, 11.4])
    for (const y of [-1, 1]) {
      s.ell(W, [wx, y * 9.4, 4.6], [5, 2.2, 5], SUIT, `bd-wheel${wx}${y}`, { rim: true, hi: 2 });
      s.box(W, [wx, y * 11.2, 4.6], [1.7, 0.6, 1.7], STEEL, `bd-hub${wx}${y}`, {
        rot: rotY(rolling ? fr * 0.26 : 0.3),
        round: 0.4,
        rim: true,
        lo: 2,
      });
    }
  const H: Frame = { o: [0, 0, 7.6 + jolt * Z_PER_PX * (rolling ? 0.6 : 0.5)], r: I3 };
  // The hull: slab sides that lean in, a sloped glacis with a splash rail, skirts over the wheels.
  s.box(H, [-1.6, 0, 5], [15.4, 8.6, 4.6], ARMOR, 'bd-hull', {
    round: 1.2,
    rim: true,
    taper: [-0.05, -0.14],
    clean: true,
  });
  s.box(H, [14.2, 0, 3], [4, 8, 2.6], ARMOR, 'bd-glacis', {
    rot: rotY(0.62),
    round: 0.9,
    rim: true,
    clean: true,
  });
  s.box(H, [12.4, 0, 6.6], [0.8, 6, 0.8], STEEL, 'bd-rail', { round: 0.4 });
  for (const y of [-1, 1])
    for (const [i, x] of [-11.4, -1.4, 8.6].entries())
      s.box(H, [x, y * 10, 2.4], [4.6, 0.9, 2.2], ARMOR, `bd-skirt${i}${y}`, {
        round: 0.5,
        rim: true,
        rot: rotX(y * 0.14),
        bias: -1,
      });
  for (const y of [-1, 1])
    s.box(H, [-2, y * 8.6, 6.2], [13, 0.6, 0.9], ACCENT, `bd-band${y}`, {
      round: 0.3,
      rot: rotX(y * 0.14),
    });
  // Rear doors, a hazard bar, stowage, a tow hook and two headlamps.
  for (const y of [-2.7, 2.7])
    s.box(H, [-17, y, 5], [0.6, 2.4, 3.2], ARMOR, `bd-door${y}`, {
      round: 0.4,
      bias: -1,
      rim: true,
    });
  s.box(H, [-17, 0, 0.8], [0.9, 7, 0.8], HAZARD, 'bd-bar', { round: 0.3, hi: 2 });
  s.box(H, [-12, 5.2, 10.8], [3.6, 2, 1.5], LEATHER, 'bd-stow', { round: 0.7, rim: true });
  s.box(H, [-12.4, -4.8, 10.6], [2.4, 2, 1.2], OLIVE_PLATE, 'bd-crate', { round: 0.4, rim: true });
  for (const y of [-6, 6])
    s.box(H, [16.2, y, 4.2], [0.9, 1.4, 1], AMBER, 'bd-lamp', { glow: 2, round: 0.3 });
  // The turret: a wedge with cheeks, the long gun with a fume bulge, a hatch, a sensor mast with a red lamp.
  const G = inside(H, [0, 0, 12.4], rotZ(sweep(pose, fr, 0.08)));
  const K = inside(G, [kickOf(pose, fr, 2.6), 0, 0]);
  s.box(G, [-1, 0, 0], [7.4, 6.2, 2.7], ARMOR, 'bd-turret', {
    round: 1.1,
    rim: true,
    taper: [-0.14, -0.2],
    clean: true,
  });
  for (const y of [-1, 1])
    s.box(G, [4.4, y * 3.6, -0.2], [3, 2.2, 2.3], ARMOR, `bd-cheek${y}`, {
      rot: rotZ(y * -0.42),
      round: 0.7,
      rim: true,
      bias: -1,
    });
  s.box(G, [6.4, 0, 0], [1.8, 2, 1.8], STEEL, 'bd-mantlet', { round: 0.7, bias: -1 });
  s.cap(K, [7, 0, 0.2], [25, 0, 0.2], 1.25, STEEL, 'bd-gun', { rim: true });
  s.cap(K, [14.6, 0, 0.2], [17.6, 0, 0.2], 1.8, STEEL, 'bd-bulge', { rim: true });
  s.box(K, [26, 0, 0.2], [1.6, 1.9, 1.8], STEEL, 'bd-brake', { round: 0.4, rim: true });
  s.ell(G, [-3.4, 2, 2.9], [2.6, 2.6, 0.9], ARMOR, 'bd-hatch', { rim: true });
  s.box(G, [1.8, -2.6, 3.2], [1.4, 1.3, 1], STEEL, 'bd-optic', { round: 0.4, rim: true });
  s.box(G, [3.3, -2.6, 3.3], [0.4, 0.9, 0.6], VISOR, 'bd-sight', {
    round: 0.2,
    glow: firing(pose) ? 4 : 3,
  });
  s.cap(G, [-5.4, -4, 2], [-6.2, -4.4, 9.6], 0.45, SUIT, 'bd-mast', { noCast: true });
  s.ell(G, [-6.2, -4.4, 10], [0.9, 0.9, 0.9], ALERT, 'bd-mastlamp', {
    glow: fr % 2 ? 2 : 1,
    noCast: true,
  });
  return finish(s, pose, fr, at(K, [30, 0, 0.2]), G_FLASH_BIG);
};

/** The Bulldog knocked out: the gun dropped, the lamps out, smoke over the open hatch. */
export const bulldogWreck: Build = (_pose, fr) => {
  const m = bulldog('idle', 0);
  const gun = ['bd-gun', 'bd-bulge', 'bd-brake'].map((n) => part(n));
  const pivot: V3 = [6, 0, 20];
  const drop = rotY(0.3);
  const prims = m.prims.map((p) => {
    if (gun.includes(p.part)) {
      const F = frameAt(pivot, drop);
      return { ...p, c: at(F, sub(p.c, pivot)), rot: mm(drop, p.rot ?? I3) };
    }
    return p.glow !== undefined ? { ...p, glow: 0 } : p;
  });
  const s = new Sculpt();
  s.ell(W, [-4, 1.6, 27 + fr], [3.6, 3.6, 2.8], SUIT, 'bd-smoke', { hi: 2, noCast: true });
  s.ell(W, [-5.6, 2.4, 32.4 + fr], [2.6, 2.6, 2.1], SUIT, 'bd-smoke2', { hi: 2, noCast: true });
  return { prims: [...prims, ...s.prims], decals: [] };
};
