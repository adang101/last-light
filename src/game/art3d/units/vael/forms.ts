/**
 * The Vael as toy figures in the same block language as the squad: plum and violet blocks, dark-pearl
 * trim and teal only on eyes and seams. Warden (tall, crested, shield on one arm), Mote (floating
 * block with one eye and two fins) and Skitter (low block, six block legs, two blades).
 */
import * as THREE from 'three';
import { blk, joint, toy, type V3 } from '../toy';

export type VaelPose = 'idle' | 'aim' | 'downed';

export interface Form {
  /** Holds every part; the wrapper lays it on the ground for downed poses. */
  root: THREE.Group;
  pose(p: VaelPose): void;
  /** Whether the downed pose should be laid on the floor and centred. */
  lay: boolean;
}

const BODY_Y = 0.6;
const PLUM = 0x54427a;
const VIOLET = 0x33284f;
const DEEP = 0x1f1c27;
const PEARL = 0x8a8274;
const TEAL = 0x2ff0d0;
const CORE = 0xd8fff6;

/** Fresh, per-unit glowing materials so a downed unit dims without touching the others. */
function glows(): {
  teal: THREE.MeshStandardMaterial;
  core: THREE.MeshStandardMaterial;
  dim(k: number): void;
} {
  const teal = toy(TEAL, 3.2).clone();
  const core = toy(CORE, 4.2).clone();
  const base = [teal.emissiveIntensity, core.emissiveIntensity];
  return {
    teal,
    core,
    dim(k) {
      teal.emissiveIntensity = base[0]! * k;
      core.emissiveIntensity = base[1]! * k;
    },
  };
}

const rot = (j: THREE.Object3D, x: number, y = 0, z = 0): void => void j.rotation.set(x, y, z);

export function buildWarden(): Form {
  const plum = toy(PLUM);
  const violet = toy(VIOLET);
  const pearl = toy(PEARL);
  const deep = toy(DEEP);
  const g = glows();
  const root = new THREE.Group();
  const body = joint(root);
  const hipY = 0.64;

  const leg = (s: 1 | -1): THREE.Group => {
    const j = joint(body, [s * 0.23, hipY, 0]);
    blk(j, [0.32, 0.5, 0.36], violet, [0, -0.27, 0]);
    blk(j, [0.36, 0.16, 0.5], deep, [0, -0.56, 0.06]);
    return j;
  };
  const legL = leg(1);
  const legR = leg(-1);

  const torso = joint(body, [0, hipY - 0.04, 0]);
  blk(torso, [0.88, 0.74, 0.54], plum, [0, 0.37, 0]);

  const head = joint(torso, [0, 0.7, 0]);
  blk(head, [0.72, 0.54, 0.64], violet, [0, 0.27, 0], [0, 0, 0], 0.05);
  blk(head, [0.18, 0.2, 0.74], pearl, [0, 0.6, -0.02], [0, 0, 0], 0.04);
  blk(head, [0.54, 0.08, 0.06], g.teal, [0, 0.32, 0.33], [0, 0, 0], 0.01);

  const shoulder = (s: 1 | -1) => {
    const j = joint(torso, [s * 0.6, 0.62, 0]);
    blk(j, [0.3, 0.2, 0.46], pearl, [s * 0.02, 0.1, 0]);
    blk(j, [0.22, 0.5, 0.26], violet, [0, -0.25, 0]);
    blk(j, [0.26, 0.2, 0.3], deep, [0, -0.55, 0.02]);
    return j;
  };
  // Shield arm (character's left, +x): a tall plum slab with a pearl boss and a teal seam.
  const shArm = shoulder(1);
  const shield = joint(shArm, [0.26, -0.4, 0.14]);
  blk(shield, [0.12, 0.98, 0.56], plum, [0, 0, 0], [0, 0, 0], 0.04);
  blk(shield, [0.18, 0.34, 0.28], pearl, [0.02, 0.04, 0.04], [0, 0, 0], 0.04);
  blk(shield, [0.14, 0.05, 0.4], g.teal, [0.0, 0.34, 0.0], [0, 0, 0], 0.01);
  // Spear arm (right, -x): a pole with a teal tip.
  const spArm = shoulder(-1);
  const spear = joint(spArm, [0, -0.55, 0.02]);
  blk(spear, [0.14, 1.05, 0.14], pearl, [0, 0.15, 0], [0, 0, 0], 0.03);
  blk(spear, [0.2, 0.22, 0.2], g.teal, [0, 0.77, 0], [0, 0, 0], 0.03);

  const pose = (p: VaelPose): void => {
    body.rotation.set(0, 0, 0);
    g.dim(1);
    rot(legL, 0, 0, 0.02);
    rot(legR, 0, 0, -0.02);
    rot(torso, 0);
    rot(head, 0);
    if (p === 'idle') {
      rot(legL, -0.1, 0, 0.03);
      rot(legR, 0.08, 0, -0.03);
      rot(shArm, -0.5, 0, -0.12);
      rot(shield, 0, 0.25, 0);
      rot(spArm, -0.15, 0, 0.06);
      rot(spear, 0.1, 0, 0);
      rot(head, 0.02, -0.1, 0);
    } else if (p === 'aim') {
      rot(legL, -0.34, 0, 0.1);
      rot(legR, 0.28, 0, -0.08);
      rot(torso, -0.02, -0.25, 0);
      rot(head, 0.05, 0.25, 0);
      rot(shArm, -1.0, 0, -0.25);
      rot(shield, 0, 0.15, 0);
      rot(spArm, -0.7, 0, 0.12);
      rot(spear, 1.15, 0, 0);
    } else {
      body.rotation.set(0, 0, -Math.PI / 2);
      rot(legL, -0.5, 0, 0);
      rot(legR, -0.25, 0, 0);
      rot(head, 0.1, 0.2, 0);
      rot(shArm, -0.4, 0, -0.1);
      rot(shield, 0, 0.0, 0);
      rot(spArm, -0.2, 0, 0.1);
      rot(spear, 1.57, 0, 0);
      g.dim(0.15);
    }
  };
  pose('idle');
  return { root, pose, lay: true };
}

export function buildMote(): Form {
  const plum = toy(PLUM);
  const violet = toy(VIOLET);
  const pearl = toy(PEARL);
  const deep = toy(DEEP);
  const g = glows();
  const root = new THREE.Group();
  const hover = joint(root, [0, 0.95, 0]);
  const body = joint(hover);
  blk(body, [0.86, 0.66, 0.86], plum, [0, 0, 0], [0, 0, 0], 0.12);
  blk(body, [0.62, 0.14, 0.62], violet, [0, -0.38, 0], [0, 0, 0], 0.05);
  blk(body, [0.3, 0.1, 0.56], pearl, [0, 0.37, -0.04], [0, 0, 0], 0.04);
  blk(body, [0.5, 0.4, 0.1], deep, [0, 0.02, 0.43], [0, 0, 0], 0.04);
  blk(body, [0.34, 0.24, 0.06], g.teal, [0, 0.02, 0.5], [0, 0, 0], 0.02);
  blk(body, [0.12, 0.12, 0.05], g.core, [0, 0.02, 0.53], [0, 0, 0], 0.01);
  const fin = (s: 1 | -1) => {
    const j = joint(body, [s * 0.43, 0.04, -0.05]);
    blk(j, [0.5, 0.08, 0.38], pearl, [s * 0.25, 0, 0], [0, 0, 0], 0.03);
    return j;
  };
  const finL = fin(1);
  const finR = fin(-1);
  const pose = (p: VaelPose): void => {
    g.dim(1);
    hover.position.set(0, 0.95, 0);
    rot(body, 0);
    if (p === 'idle') {
      rot(finL, 0, 0, 0.2);
      rot(finR, 0, 0, -0.2);
    } else if (p === 'aim') {
      rot(body, 0.22);
      rot(finL, 0, 0, 0.55);
      rot(finR, 0, 0, -0.55);
    } else {
      hover.position.set(0, 0.5, 0);
      rot(body, 0.3, 0.3, 0.35);
      rot(finL, 0, 0, -0.5);
      rot(finR, 0, 0, 0.6);
      g.dim(0.15);
    }
  };
  pose('idle');
  return { root, pose, lay: false };
}

export function buildSkitter(): Form {
  const plum = toy(PLUM);
  const violet = toy(VIOLET);
  const pearl = toy(PEARL);
  const g = glows();
  const root = new THREE.Group();
  const body = joint(root, [0, BODY_Y, -0.28]);
  blk(body, [0.7, 0.42, 1.0], plum, [0, 0, 0], [0, 0, 0], 0.06);
  blk(body, [0.3, 0.14, 0.7], pearl, [0, 0.26, -0.05], [0, 0, 0], 0.04);
  const head = joint(body, [0, -0.02, 0.58]);
  blk(head, [0.46, 0.32, 0.36], violet, [0, 0, 0.1], [0, 0, 0], 0.05);
  blk(head, [0.34, 0.07, 0.05], g.teal, [0, 0.03, 0.29], [0, 0, 0], 0.01);
  const legs: THREE.Group[] = [];
  for (const s of [1, -1] as const)
    for (const z of [0.36, 0, -0.36]) {
      const j = joint(body, [s * 0.3, -0.12, z]);
      blk(j, [0.17, 0.66, 0.19], violet, [s * 0.17, -0.2, 0], [0, 0, s * 0.6], 0.04);
      legs.push(j);
    }
  const blade = (s: 1 | -1) => {
    const j = joint(head, [s * 0.2, -0.04, 0.2]);
    blk(j, [0.12, 0.13, 0.6], pearl, [0, 0, 0.28], [0, 0, 0], 0.04);
    return j;
  };
  const bladeL = blade(1);
  const bladeR = blade(-1);
  const pose = (p: VaelPose): void => {
    g.dim(1);
    body.position.set(0, BODY_Y, -0.28);
    rot(body, 0);
    rot(head, 0);
    legs.forEach((l) => rot(l, 0, 0, 0));
    if (p === 'idle') {
      rot(bladeL, 0.35, -0.2, 0);
      rot(bladeR, 0.35, 0.2, 0);
    } else if (p === 'aim') {
      rot(body, -0.12);
      rot(head, -0.1);
      rot(bladeL, -0.25, 0.25, 0);
      rot(bladeR, -0.25, -0.25, 0);
    } else {
      // Flipped onto its back, legs curled up.
      rot(body, 0, 0.3, Math.PI);
      rot(bladeL, 0.5, -0.4, 0);
      rot(bladeR, 0.3, 0.5, 0);
      legs.forEach((l, i) => rot(l, 0.2 * ((i % 3) - 1), 0, i < 3 ? 0.3 : -0.3));
      g.dim(0.15);
    }
  };
  pose('idle');
  return { root, pose, lay: true };
}
export type { V3 };
