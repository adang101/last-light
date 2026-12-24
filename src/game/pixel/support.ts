/**
 * M4e: the Hangar's support units in battle (bible: "Squad deployment and mission resolution", support units), sculpted
 * as primitives in model space (x forward, y to the unit's left, z up) like the constructs, and pixelled through the rig
 * for every facing and pose (units.ts bakes them into their own atlases):
 *   reconDrone  the recon drone: a squat UTSC quad-rotor hovering a head above the ground, its sensor ball lit cyan
 *               under the hull, the rotors blurring frame by frame; it goes down by settling on its belly.
 *   kitTurret   the turret kit set down: an olive ammo crate unfolded into a low gun mount on four splayed outrigger
 *               feet, twin short barrels behind a hazard-banded mantlet. Squatter than the Engineer's Field Turret
 *               (a tall tripod with a blue shield), so the two read apart at 1x.
 *   mule        the Mule (20 HP, armour 1): a four-legged cargo walker the size of a pony, a khaki hull with kit
 *               strapped on its back, a sensor head on a short neck and a pintle gun on a ring mount. It holds its
 *               tile in battle; the walk frames exist for the screens that show it moving.
 *   bulldog     the Bulldog (35 HP, armour 3): a six-wheeled armoured carrier, slab sided with a sloped glacis, a
 *               squat turret and a long gun, a blue UTSC band round the hull. Heavier and longer than the Mule.
 * DOM-free and deterministic.
 */
import { flashGrid, partIds, primMaker, capOf, slabOf, type Model } from './model';
import type { Build } from './constructs';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CRATE,
  FLASH,
  GUN,
  HAZARD,
  KHAKI,
  OLIVE_PLATE,
  POUCH,
  SUIT,
  VISOR,
} from './palette';
import { Z_PER_PX, add, alongZ, rotX, rotY, rotZ, type Prim, type V3 } from './rig';

const part = partIds(800);
const mk = primMaker(part);
const cap = (a: V3, b: V3, r: number, ramp: Prim['ramp'], name: string, x: Partial<Prim> = {}) =>
  capOf(mk, a, b, r, ramp, name, x);
const slab = (
  a: V3,
  b: V3,
  w: number,
  d: number,
  ramp: Prim['ramp'],
  name: string,
  x: Partial<Prim> = {},
) => slabOf(mk, a, b, w, d, ramp, name, x);

type Pose = Parameters<Build>[0];
const firing = (pose: Pose): boolean => pose === 'aim' || pose === 'shoot';
const kickOf = (pose: Pose, frame: number, k: number): number =>
  pose === 'shoot' ? (frame === 0 ? -k : -k * 0.4) : 0;
const flashAt = (pose: Pose, frame: number, at: V3, big = false): Partial<Model> =>
  pose === 'shoot' && frame === 0 ? { overlays: [{ at, grid: flashGrid(FLASH, big) }] } : {};

// --- the recon drone --------------------------------------------------------------------------------------------
/** Hover height of the drone's hull (model units). */
export const DRONE_HOVER = 22;

export const reconDrone: Build = (pose, frame) => {
  const bob = pose === 'idle' ? ([0, 1, 1, 0][frame % 4] as number) * Z_PER_PX : 0;
  const z = DRONE_HOVER + bob;
  const tilt = pose === 'walk' ? rotY(0.18) : pose === 'shoot' ? rotY(-0.08) : rotY(0);
  const out: Prim[] = [
    mk('ell', [0, 0, z], [7.4, 6, 3], ARMOR, 'dr-hull', { rot: tilt, rim: true }),
    mk('box', [0.4, 0, z + 2], [3.6, 2.6, 1.2], ACCENT, 'dr-spine', { rot: tilt, round: 0.8 }),
    mk('ell', [2.6, 0, z - 2.6], [1.9, 1.9, 1.9], SUIT, 'dr-ball', { rim: true }),
    mk('box', [4.1, 0, z - 2.8], [0.6, 0.9, 0.9], VISOR, 'dr-eye', {
      glow: firing(pose) ? 4 : frame % 2 ? 3 : 2,
      round: 0.3,
    }),
    mk('box', [-5.8, 0, z + 0.4], [0.5, 0.6, 0.6], ALERT, 'dr-tail', { glow: frame % 2 ? 2 : 1 }),
  ];
  // Four arms out to the rotors; the discs blur between two tones, a blade glint on alternate frames.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const tip: V3 = [Math.cos(a) * 8.4, Math.sin(a) * 8.4, z + 1.4];
    out.push(cap([Math.cos(a) * 3, Math.sin(a) * 3, z + 0.6], tip, 0.8, GUN, 'dr-arm'));
    out.push(mk('box', add(tip, [0, 0, -0.8]), [1.2, 1.2, 1.2], SUIT, 'dr-motor', { round: 0.6 }));
    out.push(
      mk('ell', add(tip, [0, 0, 0.8]), [3.2, 3.2, 0.3], ARMOR, `dr-rotor${i}`, {
        lo: (frame + i) % 2 ? 2 : 1,
        hi: (frame + i) % 2 ? 3 : 2,
      }),
    );
  }
  return { prims: out, decals: [] };
};

// --- the turret kit -----------------------------------------------------------------------------------------------
export const kitTurret: Build = (pose, frame) => {
  const aiming = firing(pose);
  const yaw = aiming ? 0 : ([0, 0.2, 0, -0.2][frame % 4] as number);
  const kick = kickOf(pose, frame, 1);
  const r = rotZ(yaw);
  const G = (v: V3): V3 => {
    const x = v[0] + kick;
    return [r[0][0] * x + r[1][0] * v[1], r[0][1] * x + r[1][1] * v[1], v[2]];
  };
  const out: Prim[] = [
    // The crate it came in, opened flat as a base.
    mk('box', [0, 0, 2.2], [6.4, 5.6, 2.2], CRATE, 'tk-crate', { round: 0.8, rim: true }),
    mk('box', [0, 0, 2.4], [6.6, 5.8, 0.6], HAZARD, 'tk-band', { round: 0.3, hi: 1 }),
  ];
  // Four outrigger feet splayed from the crate.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    out.push(
      slab(
        [Math.cos(a) * 5, Math.sin(a) * 4.4, 3],
        [Math.cos(a) * 12, Math.sin(a) * 10.4, 0.9],
        0.9,
        1.4,
        OLIVE_PLATE,
        'tk-leg',
      ),
      mk('box', [Math.cos(a) * 12.4, Math.sin(a) * 10.8, 0.6], [1.6, 1.6, 0.6], GUN, 'tk-foot', {
        round: 0.5,
      }),
    );
  }
  out.push(
    cap([0, 0, 4], [0, 0, 8.6], 1.8, GUN, 'tk-pivot'),
    mk('box', G([0, 0, 10.2]), [4, 3.6, 2.2], OLIVE_PLATE, 'tk-body', {
      rot: r,
      round: 0.9,
      rim: true,
    }),
    mk('box', G([4.2, 0, 10.8]), [0.9, 4.4, 2.8], OLIVE_PLATE, 'tk-mantlet', {
      rot: r,
      round: 0.5,
      rim: true,
    }),
    mk('box', G([4.9, 0, 9.4]), [0.4, 4.5, 0.6], HAZARD, 'tk-stripe', {
      rot: r,
      round: 0.2,
      hi: 2,
    }),
    mk('box', G([-2.6, 3.6, 9.6]), [1.6, 1, 1.6], POUCH, 'tk-ammo', { rot: r, round: 0.4 }),
    mk('box', G([1, 0, 13]), [1, 1.2, 0.8], VISOR, 'tk-sensor', {
      rot: r,
      glow: aiming ? 4 : frame % 2 === 0 ? 3 : 2,
      round: 0.3,
    }),
  );
  for (const s of [-1, 1])
    out.push(
      mk('cap', G([9.2, s * 1.4, 10.8]), [0.75, 4.2, 0], GUN, 'tk-barrel', {
        rot: alongZ([Math.cos(yaw), Math.sin(yaw), 0]),
      }),
    );
  return { prims: out, decals: [], ...flashAt(pose, frame, G([14.6, 0, 10.8])) };
};

// --- the Mule -----------------------------------------------------------------------------------------------------
/** Leg swing of the walk cycle (front-left and back-right together). */
const MULE_STRIDE = [2.6, 0, -2.6, 0];

export const mule: Build = (pose, frame) => {
  const walking = pose === 'walk';
  const bob = walking
    ? frame % 2 === 0
      ? Z_PER_PX
      : 0
    : pose === 'idle' && (frame === 1 || frame === 2)
      ? Z_PER_PX * 0.5
      : 0;
  const hz = 15 - bob;
  const out: Prim[] = [];
  // Four legs: hip joint, thigh, backward knee, shin, a broad pad.
  for (const [lx, ly, ph] of [
    [6.8, 4.6, 0],
    [6.8, -4.6, 2],
    [-6.8, 4.6, 2],
    [-6.8, -4.6, 0],
  ] as const) {
    const sw = walking ? (MULE_STRIDE[(frame + ph) % 4] as number) : 0;
    const lift = walking && (frame + ph) % 4 === 1 ? 1.6 : 0;
    const hip: V3 = [lx, ly * 1.15, hz - 1];
    const foot: V3 = [lx + sw, ly * 1.3, 0.9 + lift];
    const knee: V3 = [(hip[0] + foot[0]) / 2 - 2.4, ly * 1.3, (hip[2] + foot[2]) / 2 + 0.6];
    out.push(
      mk('ell', hip, [2.2, 2.2, 2.2], GUN, 'mu-hip', { rim: true }),
      slab(hip, knee, 1.5, 1.6, KHAKI, 'mu-thigh', { rim: true }),
      slab(knee, foot, 1.1, 1.3, GUN, 'mu-shin'),
      mk('box', add(foot, [0.4, 0, -0.3]), [2.2, 1.8, 0.7], SUIT, 'mu-pad', { round: 0.6 }),
    );
  }
  out.push(
    // The hull: a rounded khaki body with a darker belly pan.
    mk('box', [0, 0, hz + 2], [10.4, 5.6, 3.6], KHAKI, 'mu-hull', { round: 2.4, rim: true }),
    mk('box', [0, 0, hz - 1.4], [9.2, 4.6, 1.4], GUN, 'mu-belly', { round: 1 }),
    mk('box', [10.2, 0, hz + 1.6], [0.6, 4.4, 1.4], HAZARD, 'mu-bumper', { round: 0.4, hi: 2 }),
    // Kit strapped on the back: two crates and a rolled tarp.
    mk('box', [-4.2, 0, hz + 7.4], [3.4, 4.6, 2.4], OLIVE_PLATE, 'mu-crate', {
      round: 0.6,
      rim: true,
    }),
    mk('box', [1.8, 1.6, hz + 6.8], [2.4, 2.4, 1.8], OLIVE_PLATE, 'mu-box', {
      round: 0.6,
      rim: true,
    }),
    mk('cap', [-4.2, 0, hz + 10.8], [1.5, 4, 0], POUCH, 'mu-tarp', { rot: rotX(Math.PI / 2) }),
    mk('box', [-4.2, 0, hz + 7.4], [0.5, 4.8, 2.6], SUIT, 'mu-strap', { round: 0.2 }),
    // The head: a sensor block on a short neck, two cyan eyes.
    cap([9, 0, hz + 3.6], [12.4, 0, hz + 6], 1.4, GUN, 'mu-neck'),
    mk('box', [13.6, 0, hz + 6.6], [2.4, 2.2, 1.6], KHAKI, 'mu-head', { round: 1, rim: true }),
    mk('box', [15.9, 1, hz + 6.8], [0.4, 0.6, 0.5], VISOR, 'mu-eye', { glow: 3, round: 0.2 }),
    mk('box', [15.9, -1, hz + 6.8], [0.4, 0.6, 0.5], VISOR, 'mu-eye', { glow: 3, round: 0.2 }),
    mk('box', [-10.2, -3.4, hz + 3.4], [0.5, 0.6, 0.6], AMBER, 'mu-tail', {
      glow: frame % 2 ? 2 : 1,
    }),
  );
  // The pintle gun on a ring mount over the front crate, swinging a little at rest.
  const aiming = firing(pose);
  const yaw = aiming ? 0 : ([0, 0.14, 0, -0.14][frame % 4] as number);
  const r = rotZ(yaw);
  const kick = kickOf(pose, frame, 0.8);
  const at = (v: V3): V3 => {
    const x = v[0] + kick;
    return [5 + r[0][0] * x + r[1][0] * v[1], r[0][1] * x + r[1][1] * v[1], hz + v[2]];
  };
  out.push(
    mk('ell', [5, 0, hz + 6], [2.4, 2.4, 0.9], GUN, 'mu-ring'),
    mk('box', at([0.4, 0, 8.2]), [2.6, 1.6, 1.6], GUN, 'mu-gun', { rot: r, round: 0.6, rim: true }),
    mk('cap', at([5.6, 0, 8.4]), [0.6, 3.6, 0], GUN, 'mu-barrel', {
      rot: alongZ([Math.cos(yaw), Math.sin(yaw), 0]),
    }),
    mk('box', at([-0.8, 1.6, 7.6]), [1.2, 0.7, 1.1], POUCH, 'mu-ammo', { rot: r, round: 0.3 }),
  );
  return { prims: out, decals: [], ...flashAt(pose, frame, at([10, 0, 8.4])) };
};

// --- the Bulldog ----------------------------------------------------------------------------------------------------
export const bulldog: Build = (pose, frame) => {
  const rolling = pose === 'walk';
  const idleBob = pose === 'idle' && (frame === 1 || frame === 2) ? Z_PER_PX * 0.5 : 0;
  const hz = 7.6 + idleBob;
  const out: Prim[] = [];
  // Six road wheels under the skirts; the hub caps turn on the roll frames.
  for (const wx of [-11, 0, 11])
    for (const s of [-1, 1]) {
      out.push(
        mk('cap', [wx, s * 8.8, 3.6], [3.6, 1.4, 0], SUIT, 'bd-wheel', {
          rot: rotX(Math.PI / 2),
          rim: true,
        }),
        mk('box', [wx, s * 10.3, 3.6], [1.2, 0.3, 1.2], GUN, 'bd-hub', {
          rot: rotY(rolling ? frame * 0.4 : 0),
          round: 0.2,
          lo: 3,
          hi: 4,
        }),
      );
    }
  out.push(
    // The hull: a slab-sided box, a sloped glacis, skirts over the wheels.
    mk('box', [-1, 0, hz + 4], [15.6, 8.4, 5.2], ARMOR, 'bd-hull', { round: 1.6, rim: true }),
    mk('box', [14.6, 0, hz + 2.4], [3.4, 8, 3.2], ARMOR, 'bd-glacis', {
      rot: rotY(0.62),
      round: 1.2,
      rim: true,
    }),
    mk('box', [-1, 0, hz + 0.6], [15.4, 10.4, 2], ARMOR, 'bd-skirt', { round: 0.8, bias: -1 }),
    mk('box', [-1, 0, hz + 5.6], [15.8, 8.6, 0.8], ACCENT, 'bd-band', { round: 0.4, lo: 2, hi: 3 }),
    // Rear doors, a hazard bar, stowage and two headlamps.
    mk('box', [-16.8, 0, hz + 4], [0.6, 5, 3.4], ARMOR, 'bd-door', { round: 0.4, bias: -1 }),
    mk('box', [-16.6, 0, hz + 0.8], [0.8, 7, 0.6], HAZARD, 'bd-bar', { round: 0.3, hi: 2 }),
    mk('box', [-9, 6.4, hz + 10.2], [3.6, 1.6, 1.4], POUCH, 'bd-stow', { round: 0.5, rim: true }),
    mk('box', [16.4, 5.4, hz + 5.4], [0.5, 1.1, 0.8], AMBER, 'bd-lamp', { glow: 2, round: 0.3 }),
    mk('box', [16.4, -5.4, hz + 5.4], [0.5, 1.1, 0.8], AMBER, 'bd-lamp', { glow: 2, round: 0.3 }),
  );
  // The turret: a low wedge, the long gun, a sensor mast with a red lamp.
  const aiming = firing(pose);
  const yaw = aiming ? 0 : ([0, 0.08, 0, -0.08][frame % 4] as number);
  const r = rotZ(yaw);
  const kick = kickOf(pose, frame, 1.4);
  const at = (v: V3): V3 => {
    const x = v[0] + (v[0] > 4 ? kick : 0);
    return [1 + r[0][0] * x + r[1][0] * v[1], r[0][1] * x + r[1][1] * v[1], hz + v[2]];
  };
  out.push(
    mk('box', at([0, 0, 11.6]), [6.6, 5.6, 2.6], ARMOR, 'bd-turret', {
      rot: r,
      round: 1.8,
      rim: true,
    }),
    mk('box', at([5.6, 0, 11.4]), [1.6, 3, 1.8], GUN, 'bd-mantlet', { rot: r, round: 0.6 }),
    mk('cap', at([15.6, 0, 11.6]), [1, 8.6, 0], GUN, 'bd-gun', {
      rot: alongZ([Math.cos(yaw), Math.sin(yaw), 0]),
      rim: true,
    }),
    mk('box', at([24.4, 0, 11.6]), [1.2, 1.4, 1.4], GUN, 'bd-brake', { rot: r, round: 0.4 }),
    cap(at([-4, -3.6, 13.6]), at([-4.6, -3.8, 20]), 0.45, SUIT, 'bd-mast'),
    mk('ell', at([-4.6, -3.8, 20.6]), [0.8, 0.8, 0.8], ALERT, 'bd-mastlamp', {
      glow: frame % 2 ? 2 : 1,
    }),
    mk('box', at([1.2, 3.4, 14.4]), [1.2, 1, 0.8], VISOR, 'bd-sight', {
      rot: r,
      glow: aiming ? 4 : 3,
      round: 0.3,
    }),
  );
  return { prims: out, decals: [], ...flashAt(pose, frame, at([26.8, 0, 11.6]), true) };
};

/** The Bulldog knocked out: the gun dropped, smoke over the open hatch (its downed body). */
export const bulldogWreck: Build = (_pose, frame) => {
  const m = bulldog('idle', 0);
  const prims = m.prims.map((p) =>
    p.part === part('bd-gun')
      ? { ...p, rot: alongZ([0.96, 0, -0.28]), c: add(p.c, [0, 0, -2.4]) }
      : p.glow !== undefined
        ? { ...p, glow: 0 }
        : p,
  );
  prims.push(
    mk('ell', [-2, 0, 27 + frame], [3.4, 3.4, 2.6], SUIT, 'bd-smoke', { bias: 1 }),
    mk('ell', [-3.4, 0.8, 32 + frame], [2.4, 2.4, 2], SUIT, 'bd-smoke2', { bias: 1 }),
  );
  return { prims, decals: [] };
};

/** The Mule knocked down: its legs folded under it, the head drooped, the lamps out. */
export const muleWreck: Build = () => {
  const m = mule('idle', 0);
  const prims = m.prims
    .filter((p) => !['mu-thigh', 'mu-shin', 'mu-pad'].some((n) => p.part === part(n)))
    .map((p) => ({
      ...p,
      c: add(p.c, [0, 0, -9]) as V3,
      ...(p.glow !== undefined ? { glow: 0 } : {}),
    }));
  return { prims, decals: [] };
};
