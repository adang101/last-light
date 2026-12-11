/**
 * One toy soldier: legs, torso, head with a visor band, two block arms with mitten hands, a pack and
 * an oversized weapon, about 17 blocks. Hands are placed on the weapon grips by stretching the arm
 * blocks a little (the toy way), so nothing needs real IK.
 */
import * as THREE from 'three';
import { blk, joint, localBox, toy, type V3 } from '../toy';

export type SquadClass = 'rifleman' | 'marksman' | 'heavy' | 'medic';
export type UnitPose = 'idle' | 'aim' | 'downed';

interface Look {
  main: number;
  dark: number;
  accent: number;
  hood?: number;
  /** Torso, head and limb sizes. */
  torso: V3;
  head: V3;
  legW: number;
  armW: number;
  pack: V3;
  weapon: 'rifle' | 'long' | 'mg' | 'smg';
}

const LOOKS: Record<SquadClass, Look> = {
  rifleman: {
    main: 0x6d7952,
    dark: 0x4c523f,
    accent: 0xe0a22e,
    torso: [0.74, 0.58, 0.44],
    head: [0.84, 0.5, 0.6],
    legW: 0.27,
    armW: 0.21,
    pack: [0.5, 0.44, 0.2],
    weapon: 'rifle',
  },
  marksman: {
    main: 0x74889d,
    dark: 0x4c5b6b,
    hood: 0x3f4a56,
    accent: 0x4fc3d6,
    torso: [0.64, 0.58, 0.4],
    head: [0.76, 0.48, 0.58],
    legW: 0.23,
    armW: 0.19,
    pack: [0.42, 0.4, 0.18],
    weapon: 'long',
  },
  heavy: {
    main: 0xa68f58,
    dark: 0x76663f,
    accent: 0xd8442f,
    torso: [1.0, 0.66, 0.54],
    head: [0.94, 0.56, 0.68],
    legW: 0.32,
    armW: 0.27,
    pack: [0.62, 0.5, 0.24],
    weapon: 'mg',
  },
  medic: {
    main: 0xdcd9cc,
    dark: 0xa9a799,
    accent: 0x3fae62,
    torso: [0.7, 0.56, 0.42],
    head: [0.82, 0.5, 0.6],
    legW: 0.25,
    armW: 0.2,
    pack: [0.5, 0.42, 0.24],
    weapon: 'smg',
  },
};

const GLOVE = 0x3a3d40;
const BOOT = 0x2c2924;
const GUN = 0x6a737c;
const GUN_DARK = 0x3a4047;

interface Gun {
  grip: { fore: V3; rear: V3 };
}

function buildGun(parent: THREE.Object3D, w: Look['weapon']): Gun {
  const gun = toy(GUN);
  const dark = toy(GUN_DARK);
  switch (w) {
    case 'rifle':
      blk(parent, [0.16, 0.26, 0.34], dark, [0, -0.02, -0.46]);
      blk(parent, [0.2, 0.26, 0.6], gun, [0, 0, -0.05]);
      blk(parent, [0.12, 0.12, 0.36], dark, [0, 0.04, 0.43]);
      blk(parent, [0.13, 0.3, 0.16], dark, [0, -0.2, 0.0], [0.12, 0, 0]);
      return { grip: { fore: [0, -0.06, 0.32], rear: [0, -0.1, -0.2] } };
    case 'long':
      blk(parent, [0.15, 0.26, 0.36], dark, [0, -0.02, -0.62]);
      blk(parent, [0.18, 0.22, 0.7], gun, [0, 0, -0.1]);
      blk(parent, [0.1, 0.1, 0.55], dark, [0, 0.03, 0.55]);
      blk(parent, [0.14, 0.15, 0.4], dark, [0, 0.17, -0.05]);
      return { grip: { fore: [0, -0.06, 0.22], rear: [0, -0.09, -0.34] } };
    case 'mg':
      blk(parent, [0.2, 0.3, 0.3], dark, [0, -0.02, -0.55]);
      blk(parent, [0.28, 0.32, 0.8], gun, [0, 0, 0]);
      blk(parent, [0.16, 0.16, 0.45], dark, [0, 0.03, 0.62]);
      blk(parent, [0.34, 0.34, 0.26], dark, [0, -0.26, 0.0]);
      return { grip: { fore: [0, -0.1, 0.32], rear: [0, -0.12, -0.3] } };
    case 'smg':
      blk(parent, [0.2, 0.26, 0.56], gun, [0, 0, 0]);
      blk(parent, [0.12, 0.12, 0.3], dark, [0, 0.03, 0.42]);
      blk(parent, [0.13, 0.3, 0.15], dark, [0, -0.2, 0.05], [0.12, 0, 0]);
      return { grip: { fore: [0, -0.06, 0.2], rear: [0, -0.1, -0.16] } };
  }
}

export interface Soldier {
  root: THREE.Group;
  look: Look;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  arms: [Arm, Arm];
  gun: THREE.Group;
  grips: Gun['grip'];
  hipY: number;
}

interface Arm {
  j: THREE.Group;
  mesh: THREE.Mesh;
  hand: THREE.Mesh;
  len: number;
  side: 1 | -1;
}

const HIP_Y = 0.54;

export function buildSoldier(cls: SquadClass): Soldier {
  const L = LOOKS[cls];
  const main = toy(L.main);
  const dark = toy(L.dark);
  const acc = toy(L.accent);
  const root = new THREE.Group();
  const body = joint(root);
  const [tw, th, td] = L.torso;
  const [hw, hh, hd] = L.head;

  // Legs: one block and one boot each.
  const mkLeg = (side: 1 | -1): THREE.Group => {
    const j = joint(body, [side * (L.legW / 2 + 0.03), HIP_Y, 0]);
    blk(j, [L.legW, 0.42, L.legW + 0.05], dark, [0, -0.2, 0]);
    blk(j, [L.legW + 0.03, 0.18, L.legW + 0.18], toy(BOOT), [0, -0.45, 0.05]);
    return j;
  };
  const legL = mkLeg(1);
  const legR = mkLeg(-1);

  // Torso, class band, pack.
  const torso = joint(body, [0, HIP_Y - 0.02, 0]);
  blk(torso, [tw, th, td], main, [0, th / 2, 0]);
  blk(torso, [tw + 0.03, 0.1, td + 0.03], acc, [0, 0.08, 0]);
  const pack = new THREE.Group();
  torso.add(pack);
  blk(pack, L.pack, cls === 'medic' ? acc : dark, [0, th * 0.5, -(td / 2 + L.pack[2] / 2 - 0.02)]);

  // Head: one big helmet block and one wide visor band.
  const head = joint(torso, [0, th - 0.04, 0]);
  blk(head, [hw, hh, hd], main, [0, hh / 2, 0], [0, 0, 0], 0.11);
  const visorMat = toy(cls === 'heavy' ? 0xe0503a : L.accent, 0.7);
  blk(head, [hw + 0.03, hh * 0.32, 0.12], visorMat, [0, hh * 0.52, hd / 2 + 0.01], [0, 0, 0], 0.03);
  if (L.hood !== undefined) {
    const hood = toy(L.hood);
    blk(
      head,
      [hw + 0.04, hh + 0.16, 0.24],
      hood,
      [0, hh * 0.5 + 0.04, -(hd / 2 + 0.05)],
      [0, 0, 0],
      0.05,
    );
  }
  if (cls === 'medic') {
    // Green cross on the helmet crown and on the chest.
    blk(head, [0.34, 0.05, 0.11], acc, [0, hh + 0.01, -0.02], [0, 0, 0], 0.012);
    blk(head, [0.11, 0.05, 0.34], acc, [0, hh + 0.01, -0.02], [0, 0, 0], 0.012);
    blk(torso, [0.3, 0.09, 0.04], acc, [0, th * 0.62, td / 2 + 0.01], [0, 0, 0], 0.012);
    blk(torso, [0.09, 0.3, 0.04], acc, [0, th * 0.62, td / 2 + 0.01], [0, 0, 0], 0.012);
  }
  if (cls === 'heavy') {
    for (const s of [1, -1])
      blk(
        torso,
        [0.36, 0.2, 0.5],
        dark,
        [s * (tw / 2 - 0.02), th - 0.06, 0],
        [0, 0, s * -0.1],
        0.04,
      );
  }

  // Arms: a block and a mitten, stretched to reach the weapon in poseSoldier.
  const armLen = 0.5;
  const mkArm = (side: 1 | -1): Arm => {
    const j = joint(torso, [side * (tw / 2 + L.armW / 2 + 0.01), th - 0.1, 0]);
    const mesh = blk(j, [L.armW, armLen, L.armW + 0.03], main, [0, -armLen / 2, 0]);
    const hand = blk(j, [L.armW + 0.04, 0.2, L.armW + 0.08], toy(GLOVE), [0, -armLen, 0.01]);
    return { j, mesh, hand, len: armLen, side };
  };
  const arms: [Arm, Arm] = [mkArm(1), mkArm(-1)];

  const gun = joint(torso);
  const grips = buildGun(gun, L.weapon).grip;
  return { root, look: L, body, torso, head, legL, legR, arms, gun, grips, hipY: HIP_Y };
}

const Y_DOWN = new THREE.Vector3(0, -1, 0);

/** Point an arm at `target` (torso space) and stretch it to land the hand there. */
function reach(s: Soldier, a: Arm, target: THREE.Vector3): void {
  const from = a.j.position;
  const d = target.clone().sub(from);
  const dist = d.length();
  a.j.quaternion.setFromUnitVectors(Y_DOWN, d.normalize());
  const k = THREE.MathUtils.clamp(dist / a.len, 0.65, 1.6);
  a.mesh.scale.y = k;
  a.mesh.position.y = (-a.len * k) / 2;
  a.hand.position.y = -a.len * k;
  void s;
}

function relax(a: Arm, x: number, z: number): void {
  a.j.rotation.set(x, 0, z);
  a.mesh.scale.y = 1;
  a.mesh.position.y = -a.len / 2;
  a.hand.position.y = -a.len;
}

export function poseSoldier(s: Soldier, p: UnitPose): void {
  const { torso, head, legL, legR, gun, body } = s;
  const cls = s.look.weapon;
  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  torso.position.set(0, HIP_Y - 0.02, 0);
  torso.rotation.set(0, 0, 0);
  head.rotation.set(0, 0, 0);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);
  s.gun.removeFromParent();
  torso.add(gun);
  gun.rotation.order = 'YXZ';

  if (p === 'downed') {
    // Flat on its back, arms at its sides; the weapon lies on the ground beside it.
    body.rotation.set(-Math.PI / 2, 0, 0);
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0.35, 0);
    legL.rotation.set(0, 0, 0.12);
    legR.rotation.set(0.1, 0, -0.1);
    relax(s.arms[0], 0, 0.12);
    relax(s.arms[1], 0, -0.12);
    gun.removeFromParent();
    s.root.add(gun);
    gun.rotation.set(0, 0.08, 0);
    gun.position.set(s.look.weapon === 'long' ? 0.58 : 0.78, 0, -0.8);
    const floor = localBox(s.root, body).min.y;
    gun.position.y += floor - localBox(s.root, gun).min.y;
    return;
  }

  const wide = cls === 'mg' ? 1.2 : 1;
  if (p === 'idle') {
    legL.rotation.set(-0.12, 0, 0.03);
    legR.rotation.set(0.1, 0, -0.03);
    torso.rotation.set(0, 0.06, 0);
    head.rotation.set(0.02, -0.1, 0);
    gun.position.set(-0.05, 0.3, 0.16 * wide);
    gun.rotation.set(0.42, 0.0, 0);
  } else {
    legL.rotation.set(-0.38, 0, 0.1);
    legR.rotation.set(0.3, 0, -0.1);
    torso.rotation.set(-0.02, -0.3, 0);
    head.rotation.set(0.06, 0.3, 0);
    gun.position.set(-0.08, 0.46, 0.14 * wide);
    gun.rotation.set(-0.02, 0.1, 0);
  }
  torso.updateMatrixWorld(true);
  const toTorso = (v: V3): THREE.Vector3 =>
    torso.worldToLocal(gun.localToWorld(new THREE.Vector3(...v)));
  reach(s, s.arms[0], toTorso(s.grips.fore));
  reach(s, s.arms[1], toTorso(s.grips.rear));
}
