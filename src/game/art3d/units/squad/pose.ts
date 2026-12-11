/**
 * Poses for the squad skeleton: two-bone IK puts the gloves on the weapon's grips and the boots on the
 * ground, so idle (weight shifted, rifle at low ready), aim (shouldered, cheek to stock) and downed read
 * from joint angles alone. Everything is in the parent joint's local frame (no world matrices).
 */
import * as THREE from 'three';
import { ARM, HIP_Y, LEG, armScale, type Soldier } from './body';

type V3 = [number, number, number];
const Q = THREE.Quaternion;
const V = THREE.Vector3;

const E = (x: number, y: number, z: number): THREE.Quaternion =>
  new Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

/** Orientation whose local -y runs along `dir` and whose +z leans toward `ref`. */
function basis(dir: THREE.Vector3, ref: THREE.Vector3): THREE.Quaternion {
  const y = dir.clone().negate().normalize();
  let z = ref.clone().addScaledVector(y, -ref.dot(y));
  if (z.lengthSq() < 1e-5) z = new V(0, 0, 1).addScaledVector(y, -y.z);
  if (z.lengthSq() < 1e-5) z = new V(1, 0, 0);
  z.normalize();
  const x = new V().crossVectors(y, z);
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** Solve a two-bone chain. Returns the lower bone's orientation in the parent frame and the miss. */
function ik2(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  S: THREE.Vector3,
  T: THREE.Vector3,
  pole: THREE.Vector3,
  a: number,
  b: number,
): { q: THREE.Quaternion; miss: number } {
  const d = T.clone().sub(S);
  const full = d.length();
  const L = Math.min(Math.max(full, Math.abs(a - b) + 0.01), a + b - 0.003);
  const u = d.clone().normalize();
  const x = (a * a - b * b + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const pp = pole.clone().addScaledVector(u, -pole.dot(u));
  if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1);
  pp.normalize();
  const el = S.clone().addScaledVector(u, x).addScaledVector(pp, h);
  const tip = S.clone().addScaledVector(u, L);
  const qa = basis(el.clone().sub(S), pole);
  const qb = basis(tip.clone().sub(el), pole);
  upper.quaternion.copy(qa);
  lower.quaternion.copy(qa.clone().invert().multiply(qb));
  return { q: qb, miss: tip.distanceTo(T) };
}

interface Foot {
  p: V3;
  yaw: number;
  pitch?: number;
  lift?: number;
}

interface PoseSpec {
  hips: { p: V3; r: V3 };
  spine: V3;
  neck: { p?: V3; r: V3 };
  feet: [Foot, Foot];
  /** Stock butt target (spine frame) and gun euler (x,y,z). */
  butt: V3;
  gun: V3;
  /** Gloves sit this far behind the grip points (gun frame), left then right. */
  wrist: [V3, V3];
}

const WRIST: [V3, V3] = [
  [0.0, -0.085, -0.1],
  [0.02, -0.04, -0.1],
];

function spec(s: Soldier, name: 'idle' | 'aim'): PoseSpec {
  const k = s.bulk;
  const marksman = s.cls === 'marksman';
  const heavy = s.cls === 'heavy';
  if (name === 'idle') {
    return {
      hips: { p: [0.04, HIP_Y - 0.04, 0], r: [0.02, -0.3, 0.05] },
      spine: [0.04, -0.3, -0.06],
      neck: { r: [0.02, 0.5, 0.04] },
      feet: [
        { p: [0.2 * (0.9 + 0.1 * k), LEG.ankle, 0.06], yaw: 0.25 },
        { p: [-0.2 * (0.9 + 0.1 * k), LEG.ankle, -0.1], yaw: -0.3, pitch: -0.05, lift: 0.01 },
      ],
      butt: heavy ? [-0.1, 0.24, 0.08] : [-0.05, 0.37, 0.2],
      gun: heavy ? [0.35, 0.5, 0.0] : marksman ? [0.4, 0.5, 0.02] : [0.3, 0.5, 0.02],
      wrist: WRIST,
    };
  }
  return {
    hips: { p: [0.0, HIP_Y - 0.09, 0.02], r: [0.04, -0.4, 0.0] },
    spine: [0.14, -0.2, 0.0],
    neck: { p: [-0.045, 0, 0.01], r: [0.2, 0.7, -0.1] },
    feet: [
      { p: [0.22, LEG.ankle, 0.36], yaw: 0.55 },
      { p: [-0.2, LEG.ankle, -0.2], yaw: -0.2 },
    ],
    butt: heavy ? [-0.24, 0.3, 0.03] : [-0.19, marksman ? 0.38 : 0.39, 0.1],
    gun: [0.02, 0.62 - (heavy ? 0.2 : 0), 0.0],
    wrist: WRIST,
  };
}

export const lastMiss = [0, 0];

function pose2(s: Soldier, ps: PoseSpec): number {
  const { hips, spine, neck, head, gun, weapon, sides } = s;
  hips.position.set(...ps.hips.p);
  hips.rotation.set(ps.hips.r[0], ps.hips.r[1], ps.hips.r[2], 'YXZ');
  spine.rotation.set(ps.spine[0], ps.spine[1], ps.spine[2], 'YXZ');
  neck.position.set(ps.neck.p?.[0] ?? 0, 0.5 + (ps.neck.p?.[1] ?? 0), ps.neck.p?.[2] ?? 0);
  neck.rotation.set(ps.neck.r[0], ps.neck.r[1], ps.neck.r[2], 'YXZ');
  head.rotation.set(0, 0, 0);
  // Gun and arms. The gun is nudged toward the support side (and turned in) until both gloves reach
  // their grips, so a pose never leaves a hand floating.
  spine.add(gun);
  const grips = [weapon.leftGrip, weapon.rightGrip];
  const solve = (dx: number, dyaw: number): number => {
    const qg = E(ps.gun[0], ps.gun[1] + dyaw, ps.gun[2]);
    gun.quaternion.copy(qg);
    gun.position
      .set(ps.butt[0] + dx, ps.butt[1], ps.butt[2])
      .sub(weapon.butt.clone().applyQuaternion(qg));
    let worst = 0;
    sides.forEach((sd, i) => {
      const sgn = i === 0 ? 1 : -1;
      const wr = new V(...ps.wrist[i]!);
      const T = grips[i]!.clone().add(wr).applyQuaternion(qg).add(gun.position);
      const pole = new V(sgn * 0.7, -0.7, -0.35);
      const r = ik2(
        sd.upper,
        sd.fore,
        sd.shoulder.position,
        T,
        pole,
        ARM.upper * armScale(s.bulk),
        ARM.fore * armScale(s.bulk),
      );
      worst = Math.max(worst, r.miss);
      lastMiss[i] = r.miss;
      sd.hand.quaternion.copy(r.q.clone().invert().multiply(qg));
      sd.glove.position.copy(wr).negate();
      sd.glove.quaternion.identity();
    });
    return worst;
  };
  let miss = solve(0, 0);
  let best: [number, number, number] = [miss, 0, 0];
  for (let dyaw = 0; dyaw <= 0.6 && miss > 0.015; dyaw += 0.1)
    for (let dx = 0; dx <= 0.3 && miss > 0.015; dx += 0.02) {
      miss = solve(dx, dyaw);
      if (miss < best[0]) best = [miss, dx, dyaw];
    }
  if (miss > 0.015) miss = solve(best[1], best[2]);
  legs(s, ps.feet);
  return miss;
}

function legs(s: Soldier, feet: [Foot, Foot]): void {
  const hq = s.hips.quaternion.clone().invert();
  s.sides.forEach((sd, i) => {
    const f = feet[i]!;
    const sgn = i === 0 ? 1 : -1;
    const T = new V(f.p[0], f.p[1] + (f.lift ?? 0), f.p[2])
      .sub(s.hips.position)
      .applyQuaternion(hq);
    const r = ik2(
      sd.thigh,
      sd.shin,
      sd.thigh.position,
      T,
      new V(sgn * 0.12, 0, 1),
      LEG.thigh,
      LEG.shin,
    );
    const fq = E(f.pitch ?? 0, f.yaw, 0);
    const parent = s.hips.quaternion.clone().multiply(r.q);
    sd.foot.quaternion.copy(parent.invert().multiply(fq));
  });
}

function downed(s: Soldier): void {
  const { hips, spine, neck, gun, sides, root } = s;
  const [L, R] = sides;
  // Prone on the right side (the figure is rotated about z afterwards): one straight body line,
  // legs trailing, the upper arm draped forward, head in line.
  hips.position.set(0, HIP_Y - 0.1, 0);
  hips.rotation.set(0.0, 0.1, 0.0, 'YXZ');
  spine.rotation.set(0.08, -0.1, 0.0, 'YXZ');
  neck.position.set(0, 0.5, 0);
  neck.rotation.set(0.1, -0.2, 0.0, 'YXZ');
  const set = (n: THREE.Object3D, x: number, y: number, z: number): void => {
    n.quaternion.copy(E(x, y, z));
  };
  set(L.thigh, -0.32, 0.05, 0.05);
  set(L.shin, 0.28, 0, 0);
  set(L.foot, 0.1, 0, 0);
  set(R.thigh, -0.18, 0.0, -0.04);
  set(R.shin, 0.14, 0, 0);
  set(R.foot, 0.1, 0, 0);
  set(L.upper, -0.75, 0.0, 0.1);
  set(L.fore, -0.5, 0.0, 0.0);
  set(R.upper, -0.35, 0.0, -0.1);
  set(R.fore, -0.8, 0.0, 0.0);
  for (const sd of sides) {
    sd.hand.quaternion.copy(E(0.2, 0, 0));
    sd.glove.position.set(0, -0.04, 0.03);
    sd.glove.quaternion.identity();
  }
  // Weapon dropped well clear, lying flat on the ground in front of the body, parallel to it.
  root.add(gun);
  gun.quaternion
    .setFromAxisAngle(new V(0, 1, 0), -Math.PI / 2)
    .multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -Math.PI / 2));
  gun.position.set(-0.4, 0.2, 0.95);
}

export function poseSoldier(s: Soldier, p: 'idle' | 'aim' | 'downed'): number {
  if (p === 'downed') {
    downed(s);
    return 0;
  }
  return pose2(s, spec(s, p));
}
