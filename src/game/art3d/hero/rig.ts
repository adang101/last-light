// Skeleton-free humanoid rig: a group hierarchy with pivots at the joints, plus analytic
// two-bone IK so hands lock onto weapon grips and feet stay planted in every pose.
import * as THREE from 'three';

export type PoseName = 'idle' | 'aim' | 'crouch' | 'hero';

export interface RigDims {
  hipX: number;
  hipY: number; // hips pivot height (standing)
  thigh: number;
  shin: number;
  ankleY: number; // ankle height above ground
  spineY: number; // hips -> spine pivot
  chestY: number; // spine -> chest pivot
  neckY: number; // chest -> neck pivot
  headY: number; // neck -> head pivot
  shoulderX: number;
  shoulderY: number; // chest pivot -> shoulder
  upper: number;
  fore: number;
  gripOffset: number; // wrist -> palm-centre distance along the hand
}

export interface Rig {
  dims: RigDims;
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  /** index 0 = right (-X), 1 = left (+X) */
  thigh: THREE.Group[];
  shin: THREE.Group[];
  foot: THREE.Group[];
  shoulder: THREE.Group[];
  upperArm: THREE.Group[];
  foreArm: THREE.Group[];
  hand: THREE.Group[];
  /** pauldron pivots follow the arm partially */
  pauldron: THREE.Group[];
  weapon: THREE.Object3D | null;
  weaponSlots: Record<string, THREE.Group>;
}

function grp(name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function createRig(d: RigDims): Rig {
  const root = new THREE.Group();
  root.name = 'character';
  const hips = grp('hips', root, 0, d.hipY, 0);
  const spine = grp('spine', hips, 0, d.spineY, 0);
  const chest = grp('chest', spine, 0, d.chestY, 0);
  const neck = grp('neck', chest, 0, d.neckY, 0);
  const head = grp('head', neck, 0, d.headY, 0);
  const sides = [-1, 1];
  const thigh = sides.map((s, i) => grp(`thigh${i ? 'L' : 'R'}`, hips, s * d.hipX, -0.03, 0));
  const shin = thigh.map((t, i) => grp(`shin${i ? 'L' : 'R'}`, t, 0, -d.thigh, 0));
  const foot = shin.map((t, i) => grp(`foot${i ? 'L' : 'R'}`, t, 0, -d.shin, 0));
  const shoulder = sides.map((s, i) =>
    grp(`shoulder${i ? 'L' : 'R'}`, chest, s * d.shoulderX, d.shoulderY, 0),
  );
  const pauldron = sides.map((s, i) =>
    grp(`pauldron${i ? 'L' : 'R'}`, chest, s * d.shoulderX, d.shoulderY, 0),
  );
  const upperArm = shoulder.map((t, i) => grp(`upperArm${i ? 'L' : 'R'}`, t, 0, 0, 0));
  const foreArm = upperArm.map((t, i) => grp(`foreArm${i ? 'L' : 'R'}`, t, 0, -d.upper, 0));
  const hand = foreArm.map((t, i) => grp(`hand${i ? 'L' : 'R'}`, t, 0, -d.fore, 0));
  return {
    dims: d,
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    thigh,
    shin,
    foot,
    shoulder,
    pauldron,
    upperArm,
    foreArm,
    hand,
    weapon: null,
    weaponSlots: {},
  };
}

// ---------------------------------------------------------------- IK

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/**
 * Two-bone solve. Bones hang along local -Y. hingeSign -1: lower bone swings toward +Z of upper (elbow),
 * +1: lower bone swings toward -Z (knee).
 */
function solveLimb(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  L1: number,
  L2: number,
  hingeSign: number,
) {
  upper.parent!.updateWorldMatrix(true, false);
  const O = new THREE.Vector3().setFromMatrixPosition(
    upper.matrixWorld.clone().multiply(new THREE.Matrix4()),
  );
  // account for upper's own local position
  O.copy(upper.parent!.localToWorld(upper.position.clone()));
  const d = target.clone().sub(O);
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(L1 - L2) + 0.002, L1 + L2 - 0.002);
  const along = d.clone().normalize();
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pp = pole.clone().sub(along.clone().multiplyScalar(pole.dot(along)));
  if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1);
  pp.normalize();
  const E = O.clone().add(along.clone().multiplyScalar(a)).add(pp.clone().multiplyScalar(h));
  const T = O.clone().add(along.clone().multiplyScalar(dist));
  const du = E.clone().sub(O).normalize();
  const dl = T.clone().sub(E).normalize();
  let s = dl.clone().sub(du.clone().multiplyScalar(dl.dot(du)));
  if (s.lengthSq() < 1e-6) s = pp.clone().multiplyScalar(-hingeSign);
  s.normalize();
  const Z = s.multiplyScalar(-hingeSign);
  const Y = du.clone().negate();
  const X = Y.clone().cross(Z).normalize();
  const Zc = X.clone().cross(Y).normalize();
  _m.makeBasis(X, Y, Zc);
  const qw = new THREE.Quaternion().setFromRotationMatrix(_m);
  const pq = upper.parent!.getWorldQuaternion(_q.clone()).invert();
  upper.quaternion.copy(pq.multiply(qw));
  const ang = Math.acos(THREE.MathUtils.clamp(du.dot(dl), -1, 1));
  lower.quaternion.setFromEuler(new THREE.Euler(hingeSign * ang, 0, 0));
  upper.updateWorldMatrix(false, true);
}

// ---------------------------------------------------------------- poses

interface PoseDef {
  hipsY: number;
  hipsYaw: number;
  hipsPitch?: number;
  spine: [number, number, number];
  chest: [number, number, number];
  neck: [number, number, number];
  head: [number, number, number];
  /** ankle targets in root space (x offset from hip line, z) and lift */
  footR: { x: number; z: number; lift?: number; yaw?: number };
  footL: { x: number; z: number; lift?: number; yaw?: number };
  /** weapon transform in chest-local space */
  weapon: { pos: [number, number, number]; rot: [number, number, number] };
  /** free hand fallback when no weapon */
  armFK?: { R: [number, number, number, number]; L: [number, number, number, number] };
}

const POSES: Record<PoseName, PoseDef> = {
  idle: {
    hipsY: 0.955,
    hipsYaw: 0.06,
    spine: [0.1, -0.05, 0],
    chest: [0.08, -0.05, 0.015],
    neck: [0, 0.05, 0],
    head: [0.02, 0.06, 0],
    footR: { x: 0.02, z: 0.07, yaw: -0.2 },
    footL: { x: 0.04, z: -0.09, yaw: 0.14 },
    weapon: { pos: [-0.04, -0.06, 0.2], rot: [0.95, 0.12, -0.05] },
  },
  aim: {
    hipsY: 0.92,
    hipsYaw: 0.42,
    spine: [0.16, -0.26, 0],
    chest: [0.1, -0.2, 0.02],
    neck: [-0.02, 0.2, 0],
    head: [0.02, 0.28, 0.07],
    footR: { x: -0.02, z: 0.22, yaw: -0.2 },
    footL: { x: 0.18, z: -0.14, yaw: 0.5 },
    weapon: { pos: [-0.17, 0.04, 0.3], rot: [-0.02, 0.0, -0.04] },
  },
  crouch: {
    hipsY: 0.64,
    hipsYaw: 0.5,
    spine: [0.2, -0.25, 0],
    chest: [0.12, -0.2, 0.02],
    neck: [-0.14, 0.2, 0],
    head: [-0.06, 0.3, 0.05],
    footR: { x: -0.02, z: 0.34, yaw: -0.1 },
    footL: { x: 0.16, z: -0.2, yaw: 0.7, lift: 0.0 },
    weapon: { pos: [-0.17, -0.0, 0.3], rot: [-0.04, 0.0, -0.04] },
  },
  hero: {
    hipsY: 0.97,
    hipsYaw: 0.5,
    hipsPitch: 0,
    spine: [-0.05, -0.34, 0.02],
    chest: [-0.07, -0.26, 0.03],
    neck: [-0.02, 0.25, 0],
    head: [-0.1, 0.34, 0.1],
    footR: { x: -0.03, z: 0.2, yaw: -0.15 },
    footL: { x: 0.2, z: -0.22, yaw: 0.9 },
    weapon: { pos: [-0.16, -0.02, 0.3], rot: [-0.12, 0.08, 0.04] },
  },
};

interface HandGrip {
  R: { p: THREE.Vector3; q: THREE.Quaternion };
  L: { p: THREE.Vector3; q: THREE.Quaternion };
}

/** Attach a weapon to the rig; grips are in weapon-local space. */
export function mountWeapon(rig: Rig, weapon: THREE.Object3D, grips: HandGrip) {
  rig.weapon = weapon;
  weapon.userData.grips = grips;
  rig.chest.add(weapon);
}

export function gripFrame(
  x: number,
  y: number,
  z: number,
  roll = 0,
): { p: THREE.Vector3; q: THREE.Quaternion } {
  // hand local: -Y -> weapon +Z, hand Z -> weapon +Y, hand X -> weapon +X
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 0, -1);
  const Z = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
  return { p: new THREE.Vector3(x, y, z), q };
}

const GRIP_LOCAL = (d: RigDims, side: number) =>
  new THREE.Vector3(side * 0.036 * (d.gripOffset / 0.1), -d.gripOffset, 0);

export function applyPose(g: THREE.Group, name: PoseName) {
  const rig = g.userData.rig as Rig | undefined;
  if (!rig) return;
  const P = POSES[name];
  const d = rig.dims;
  rig.hips.position.set(0, P.hipsY * (d.hipY / 1.0), 0);
  rig.hips.rotation.set(P.hipsPitch ?? 0, P.hipsYaw, 0);
  rig.spine.rotation.set(...P.spine);
  rig.chest.rotation.set(...P.chest);
  rig.neck.rotation.set(...P.neck);
  rig.head.rotation.set(...P.head);
  g.updateMatrixWorld(true);
  // legs
  const legs = [P.footR, P.footL];
  const rootQ = rig.root.getWorldQuaternion(new THREE.Quaternion());
  for (let i = 0; i < 2; i++) {
    const f = legs[i];
    const side = i === 0 ? -1 : 1;
    const target = rig.root.localToWorld(
      new THREE.Vector3(side * d.hipX + (i === 0 ? -f.x : f.x), d.ankleY + (f.lift ?? 0), f.z),
    );
    const pole = new THREE.Vector3(0, 0, 1).applyQuaternion(
      rig.hips.getWorldQuaternion(new THREE.Quaternion()),
    );
    solveLimb(
      rig.thigh[i],
      rig.shin[i],
      target,
      pole.add(new THREE.Vector3(side * 0.15, 0, 0)),
      d.thigh,
      d.shin,
      1,
    );
    rig.shin[i].updateWorldMatrix(true, false);
    const sq = rig.shin[i].getWorldQuaternion(new THREE.Quaternion());
    const yaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      (i === 0 ? 1 : 1) * (f.yaw ?? 0),
    );
    rig.foot[i].quaternion.copy(sq.invert().multiply(rootQ.clone().multiply(yaw)));
  }
  g.updateMatrixWorld(true);
  // weapon
  const w = rig.weapon;
  if (w) {
    w.position.set(...P.weapon.pos);
    w.rotation.set(...P.weapon.rot);
    w.updateMatrixWorld(true);
  }
  // arms
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const grips = w?.userData.grips as HandGrip | undefined;
    let handQ: THREE.Quaternion;
    let target: THREE.Vector3;
    if (w && grips) {
      const gf = i === 0 ? grips.R : grips.L;
      const wq = w.getWorldQuaternion(new THREE.Quaternion());
      handQ = wq.clone().multiply(gf.q);
      const gp = w.localToWorld(gf.p.clone());
      const off = GRIP_LOCAL(d, i === 0 ? 1 : -1).applyQuaternion(handQ);
      target = gp.sub(off);
    } else {
      handQ = rig.chest.getWorldQuaternion(new THREE.Quaternion());
      target = rig.shoulder[i].localToWorld(
        new THREE.Vector3(side * 0.05, -(d.upper + d.fore) * 0.97, 0.06),
      );
    }
    const chestQ = rig.chest.getWorldQuaternion(new THREE.Quaternion());
    const pole = new THREE.Vector3(side * 0.55, -1, -0.25).applyQuaternion(chestQ);
    solveLimb(rig.upperArm[i], rig.foreArm[i], target, pole, d.upper, d.fore, -1);
    rig.foreArm[i].updateWorldMatrix(true, false);
    const fq = rig.foreArm[i].getWorldQuaternion(new THREE.Quaternion());
    rig.hand[i].quaternion.copy(fq.invert().multiply(handQ));
    // pauldron follows the arm partially
    const base = new THREE.Quaternion();
    const rel = rig.chest
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(rig.upperArm[i].getWorldQuaternion(new THREE.Quaternion()));
    rig.pauldron[i].quaternion.copy(base.slerp(rel, 0.28));
  }
  g.updateMatrixWorld(true);
  void _v;
}
