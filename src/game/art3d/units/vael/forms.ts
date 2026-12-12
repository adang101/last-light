/**
 * The Vael as outfitted toy figures: the same simple bevelled-block base as the squad, with a clean
 * layer of armour plates and attachments on top (the Fallout Shelter way). Plum and charcoal plates,
 * dark-pearl trim, teal only inside recessed slits and cores. Eyes and visors sit set into the head
 * under a brow, never proud of it. Warden: hunched armoured elite with a kite shield and a grav-lance.
 * Mote: hooded armour drone. Skitter: low scything predator.
 */
import * as THREE from 'three';
import { blk, joint, localBox, toy } from '../toy';
import { flat, plate } from './parts';

export type VaelPose = 'idle' | 'aim' | 'downed';

export interface Form {
  /** Holds every part; the wrapper lays it on the ground for downed poses. */
  root: THREE.Group;
  pose(p: VaelPose): void;
  /** Whether the downed pose should be laid on the floor and centred. */
  lay: boolean;
}

const PLUM = 0x3f3556;
const PLUMD = 0x282238;
const CHAR = 0x1c1a24;
const BONE = 0x6a6455;
const PEARL = 0x7a7364;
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

function mats() {
  return {
    plum: toy(PLUM),
    plumD: toy(PLUMD),
    char: toy(CHAR),
    bone: toy(BONE),
    pearl: toy(PEARL),
    g: glows(),
  };
}

const rot = (j: THREE.Object3D, x: number, y = 0, z = 0): void => void j.rotation.set(x, y, z);

/** Plant the lowest point of `feet` on y = 0 by moving `body`. */
function ground(root: THREE.Object3D, body: THREE.Object3D, feet: THREE.Object3D[]): void {
  body.position.y = 0;
  const b = new THREE.Box3();
  for (const f of feet) b.union(localBox(root, f));
  body.position.y = -b.min.y;
}

export function buildWarden(): Form {
  const { plum, plumD, char, bone, pearl, g } = mats();
  const root = new THREE.Group();
  root.scale.setScalar(0.82);
  const body = joint(root);
  const hipY = 0.8;

  // Digitigrade legs: thigh forward, shin back, foot flat with two claw toes.
  const leg = (s: 1 | -1) => {
    const hip = joint(body, [s * 0.27, hipY, 0]);
    blk(hip, [0.3, 0.44, 0.32], char, [0, -0.21, 0], [0, 0, 0], 0.04);
    blk(hip, [0.36, 0.24, 0.4], plum, [0, -0.1, 0.02], [0, 0, 0], 0.05);
    const knee = joint(hip, [0, -0.44, 0]);
    blk(knee, [0.3, 0.2, 0.2], plumD, [0, 0, 0.14], [0, 0, 0], 0.05);
    blk(knee, [0.22, 0.44, 0.24], char, [0, -0.22, -0.02], [0, 0, 0], 0.04);
    blk(knee, [0.26, 0.24, 0.12], plum, [0, -0.18, 0.12], [0, 0, 0], 0.04);
    const ankle = joint(knee, [0, -0.44, 0]);
    blk(ankle, [0.3, 0.12, 0.34], char, [0, -0.03, 0.1], [0, 0, 0], 0.04);
    for (const t of [-1, 0, 1]) flat(ankle, [0.08, 0.08, 0.24], bone, [t * 0.1, -0.03, 0.34]);
    return { hip, knee, ankle };
  };
  const legL = leg(1);
  const legR = leg(-1);

  // Torso: pelvis, abdomen, chest with split carapace plates around a recessed core, gorget.
  const torso = joint(body, [0, hipY, 0]);
  blk(torso, [0.72, 0.26, 0.5], char, [0, 0.02, 0], [0, 0, 0], 0.04);
  blk(torso, [0.44, 0.34, 0.1], plumD, [0, -0.1, 0.3], [0.08, 0, 0], 0.04);
  blk(torso, [0.58, 0.26, 0.42], char, [0, 0.22, 0], [0, 0, 0], 0.04);
  blk(torso, [1.0, 0.52, 0.62], plumD, [0, 0.62, 0], [0, 0, 0], 0.05);
  for (const s of [1, -1] as const)
    blk(torso, [0.4, 0.4, 0.14], plum, [s * 0.26, 0.66, 0.35], [0.08, s * -0.08, 0], 0.05);
  flat(torso, [0.3, 0.05, 0.05], g.teal, [0, 0.5, 0.32]);
  blk(torso, [0.64, 0.14, 0.52], bone, [0, 0.9, 0.02], [0, 0, 0], 0.04);
  // Back: power cell with a recessed vent and three swept ridge fins.
  blk(torso, [0.5, 0.4, 0.2], char, [0, 0.58, -0.4], [0, 0, 0], 0.04);
  flat(torso, [0.3, 0.06, 0.04], g.teal, [0, 0.58, -0.5]);
  [0, 1].forEach((i) => {
    const f = plate(
      torso,
      [
        [0.12, 0],
        [-0.12, 0],
        [-0.42, 0.34],
        [-0.04, 0.22],
      ],
      0.1,
      i === 1 ? plumD : plum,
      [0, 0.98 + i * 0.0, -0.18],
      [0, 0, 0],
      'zy',
    );
    f.position.set(0, 0.74 + i * 0.22, -0.22 - i * 0.04);
    f.scale.set(1, 1 - i * 0.2, 1 - i * 0.15);
  });

  // Head: set-back face block, heavy brow and jaw plates frame a recessed slit, swept crest.
  const head = joint(torso, [0, 0.94, 0.1]);
  blk(head, [0.56, 0.42, 0.54], char, [0, 0.24, 0.02], [0, 0, 0], 0.04);
  blk(head, [0.72, 0.16, 0.62], plum, [0, 0.45, 0.06], [0, 0, 0], 0.05);
  blk(head, [0.5, 0.14, 0.56], plumD, [0, 0.07, 0.06], [0, 0, 0], 0.04);
  flat(head, [0.42, 0.1, 0.05], g.teal, [0, 0.24, 0.285]);
  plate(
    head,
    [
      [0.26, 0],
      [0.02, 0.15],
      [-0.3, 0.22],
      [-0.6, 0.12],
      [-0.5, 0],
    ],
    0.13,
    plum,
    [0, 0.53, 0],
    [0, 0, 0],
    'zy',
    0.03,
  );

  // Shoulders: three stacked pauldron plates and a swept spike, then a two-part arm.
  const arm = (s: 1 | -1) => {
    const sh = joint(torso, [s * 0.74, 0.8, 0]);
    blk(sh, [0.5, 0.14, 0.54], plum, [s * 0.04, 0.02, 0], [0, 0, s * -0.22], 0.05);
    blk(sh, [0.4, 0.14, 0.46], plumD, [s * 0.02, 0.15, 0], [0, 0, s * -0.22], 0.05);
    const sp = plate(
      sh,
      [
        [0, 0],
        [0.26, 0],
        [0.2, 0.36],
      ],
      0.12,
      pearl,
      [s * 0.08, 0.2, 0],
      [0, 0, 0],
      'xy',
    );
    sp.scale.x = s;
    const up = joint(sh, [0, -0.04, 0]);
    blk(up, [0.26, 0.42, 0.28], char, [0, -0.2, 0], [0, 0, 0], 0.04);
    const el = joint(up, [0, -0.4, 0]);
    blk(el, [0.32, 0.4, 0.34], plumD, [0, -0.2, 0], [0, 0, 0], 0.05);
    blk(el, [0.36, 0.18, 0.38], plum, [0, -0.1, 0], [0, 0, 0], 0.05);
    blk(el, [0.22, 0.2, 0.24], bone, [0, -0.46, 0.02], [0, 0, 0], 0.04);
    return { sh, up, el };
  };
  const armL = arm(1);
  const armR = arm(-1);

  // Shield on the left forearm: kite plate, pale rim behind, inset glowing core line.
  const shield = joint(armL.el, [0.22, -0.28, 0.1]);
  shield.scale.setScalar(0.88);
  const kite = [
    [-0.34, 0.52],
    [0.34, 0.52],
    [0.34, -0.06],
    [0, -0.52],
    [-0.34, -0.06],
  ] as const;
  plate(
    shield,
    kite.map((q) => [q[0] * 1.14, q[1] * 1.1 + (q[1] < 0 ? -0.03 : 0.03)] as const),
    0.07,
    bone,
    [0.03, 0, 0],
    [0, 0, 0],
    'zy',
    0.02,
  );
  plate(shield, kite, 0.1, plumD, [0, 0, 0], [0, 0, 0], 'zy', 0.03);
  plate(
    shield,
    kite.map((q) => [q[0] * 0.66, q[1] * 0.7 + 0.03] as const),
    0.06,
    plum,
    [-0.07, 0, 0],
    [0, 0, 0],
    'zy',
    0.02,
  );
  flat(shield, [0.04, 0.5, 0.08], char, [-0.1, 0.02, 0]);
  flat(shield, [0.04, 0.42, 0.04], g.teal, [-0.115, 0.02, 0]);

  // Grav-lance in the right hand: receiver, cell, fork prongs around a recessed teal core.
  const lance = joint(armR.el, [0, -0.46, 0.05]);
  blk(lance, [0.2, 0.22, 0.62], char, [0, 0, 0.12], [0, 0, 0], 0.04);
  blk(lance, [0.24, 0.08, 0.4], plum, [0, 0.15, 0.1], [0, 0, 0], 0.03);
  blk(lance, [0.28, 0.3, 0.24], plumD, [0, 0.02, -0.26], [0, 0, 0], 0.05);
  for (const s of [1, -1] as const)
    blk(lance, [0.07, 0.18, 0.34], bone, [s * 0.1, 0, 0.58], [0, 0, 0], 0.025);
  flat(lance, [0.06, 0.08, 0.28], g.teal, [0, 0, 0.56]);

  const feet = [legL.hip, legR.hip];
  const stance = (a: typeof legL, h: number, k: number, sp = 0): void => {
    rot(a.hip, h, sp, 0);
    rot(a.knee, k);
    rot(a.ankle, -(h + k));
  };
  const pose = (p: VaelPose): void => {
    body.rotation.set(0, 0, 0);
    g.dim(1);
    rot(torso, 0.18);
    rot(head, 0.1);
    rot(armL.sh, 0);
    rot(armR.sh, 0);
    rot(armL.up, 0);
    rot(armR.up, 0);
    rot(shield, 0);
    rot(lance, 0);
    if (p === 'idle') {
      stance(legL, -0.5, 0.95, 0.06);
      stance(legR, -0.3, 0.8, -0.06);
      rot(torso, 0.22, -0.08, 0);
      rot(head, 0.14, 0.1, 0);
      rot(armL.sh, -0.35, 0, -0.18);
      rot(armL.el, -0.6, 0, 0);
      rot(shield, 0, 0.55, 0);
      rot(armR.sh, -0.3, 0, 0.1);
      rot(armR.el, -0.9, 0, 0);
      rot(lance, 0.95, 0.35, 0);
    } else if (p === 'aim') {
      stance(legL, -0.6, 1.1, 0.1);
      stance(legR, -0.1, 0.7, -0.1);
      rot(torso, 0.1, -0.3, 0);
      rot(head, 0.06, 0.3, 0);
      rot(armL.sh, -0.7, 0, -0.35);
      rot(armL.el, -1.2, 0, 0);
      rot(shield, 0, 0.55, 0);
      rot(armR.sh, -0.95, 0, 0.1);
      rot(armR.el, -0.35, 0, 0);
      rot(lance, -0.1, 0, 0);
    } else {
      body.rotation.set(-Math.PI / 2, 0, 0);
      stance(legL, -1.2, 1.9);
      stance(legR, -0.9, 1.6);
      rot(torso, 0.3);
      rot(head, 0.2, 0.3, 0.1);
      rot(armL.sh, -0.2, 0, -0.05);
      rot(armL.el, -1.3);
      rot(shield, 0, 1.2, 0);
      rot(armR.sh, 0.1, 0, 0.05);
      rot(armR.el, -1.2);
      rot(lance, 0.1, 0, 0);
      g.dim(0.12);
      return;
    }
    ground(root, body, feet);
  };
  pose('idle');
  return { root, pose, lay: true };
}

export function buildMote(): Form {
  const { plum, plumD, char, bone, pearl, g } = mats();
  const root = new THREE.Group();
  const hover = joint(root, [0, 0.95, 0]);
  const body = joint(hover);

  // Core with a hooded shell: the eye sits in a window under the hood, behind the shell's front edge.
  blk(body, [0.62, 0.5, 0.62], char, [0, 0, 0], [0, 0, 0], 0.06);
  blk(body, [0.8, 0.18, 0.8], plumD, [0, 0.33, 0.02], [0.06, 0, 0], 0.06);
  blk(body, [0.2, 0.1, 0.6], plum, [0, 0.45, -0.04], [0, 0, 0], 0.04);
  for (const s of [1, -1] as const)
    blk(body, [0.3, 0.1, 0.22], plumD, [s * 0.17, 0.25, 0.4], [0.15, 0, s * -0.25], 0.04);
  blk(body, [0.72, 0.14, 0.76], plumD, [0, -0.34, 0.04], [0, 0, 0], 0.05);
  for (const s of [1, -1] as const)
    blk(body, [0.1, 0.42, 0.72], plum, [s * 0.4, 0, 0.04], [0, 0, 0], 0.04);
  const eye = joint(body, [0, 0.0, 0.31]);
  flat(eye, [0.4, 0.1, 0.05], g.teal, [0, -0.02, 0.0]);
  const pupil = flat(eye, [0.12, 0.08, 0.05], g.core, [0, -0.02, 0.03]);
  // Back thruster and under-slung emitter.
  blk(body, [0.4, 0.3, 0.2], plumD, [0, -0.04, -0.4], [0, 0, 0], 0.05);
  flat(body, [0.24, 0.05, 0.04], g.teal, [0, -0.04, -0.5]);
  const emitter = joint(body, [0, -0.42, 0.16]);
  blk(emitter, [0.24, 0.1, 0.24], bone, [0, 0.02, 0], [0, 0, 0], 0.03);
  blk(emitter, [0.16, 0.16, 0.42], char, [0, -0.08, 0.16], [0, 0, 0], 0.04);
  flat(emitter, [0.1, 0.1, 0.05], g.teal, [0, -0.08, 0.38]);
  // Four armour petals around the shell.
  const petals = [45, 135, 225, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const j = joint(body, [Math.cos(a) * 0.4, 0.06, Math.sin(a) * 0.4], [0, -a, 0]);
    plate(
      j,
      [
        [0, 0.2],
        [0.5, 0.1],
        [0.58, -0.04],
        [0, -0.22],
      ],
      0.07,
      deg === 45 || deg === 315 ? bone : pearl,
      [0, 0, 0],
      [0, 0, 0],
      'xz',
    );
    return j;
  });
  // Two hanging antenna blocks.
  const ants = [1, -1].map((s) => {
    const j = joint(body, [s * 0.22, -0.3, -0.3]);
    blk(j, [0.09, 0.34, 0.09], bone, [0, -0.16, 0], [0, 0, 0], 0.025);
    blk(j, [0.13, 0.1, 0.13], char, [0, -0.36, 0], [0, 0, 0], 0.03);
    return j;
  });
  void pearl;

  const pose = (p: VaelPose): void => {
    g.dim(1);
    hover.position.set(0, 0.95, 0);
    rot(body, 0);
    eye.scale.set(1, 1, 1);
    pupil.scale.set(1, 1, 1);
    ants.forEach((a, i) => rot(a, -0.5, 0, (i ? -1 : 1) * 0.2));
    petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, 0.35));
    if (p === 'idle') {
      rot(body, 0.04, 0.0, 0);
    } else if (p === 'aim') {
      rot(body, 0.3, 0, 0.1);
      eye.scale.set(1.2, 1.5, 1);
      pupil.scale.set(1.4, 1.4, 1);
      g.dim(1.5);
      petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, -0.1));
      ants.forEach((a, i) => rot(a, -0.9, 0, (i ? -1 : 1) * 0.3));
    } else {
      hover.position.set(0, 0.5, 0);
      rot(body, 0.3, 0.3, 0.35);
      petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, 0.9));
      ants.forEach((a, i) => rot(a, -0.2, 0, (i ? -1 : 1) * 0.6));
      g.dim(0.12);
    }
  };
  pose('idle');
  return { root, pose, lay: false };
}

export function buildSkitter(): Form {
  const { plum, plumD, char, bone, pearl, g } = mats();
  const root = new THREE.Group();
  root.scale.setScalar(0.86);
  const body = joint(root, [0, 0.45, -0.2]);
  blk(body, [0.74, 0.34, 0.92], char, [0, 0, 0], [0, 0, 0], 0.05);
  // Four overlapping back carapace plates, shrinking toward the tail.
  const shell: THREE.Mesh[] = [];
  [
    [0.78, 0.14, 0.4, 0.32, 0.2, plum],
    [0.72, 0.14, 0.4, 0.04, 0.22, plumD],
    [0.64, 0.14, 0.38, -0.22, 0.2, plum],
    [0.52, 0.13, 0.36, -0.46, 0.16, plumD],
  ].forEach(([w, h, d, z, y, m]) => {
    shell.push(
      blk(
        body,
        [w as number, h as number, d as number],
        m as THREE.Material,
        [0, y as number, z as number],
        [-0.12, 0, 0],
        0.05,
      ),
    );
  });
  // Head: face block, overhanging brow plate, eye cluster recessed under it, two mandibles.
  const head = joint(body, [0, 0.02, 0.5]);
  blk(head, [0.5, 0.3, 0.4], char, [0, 0, 0.14], [0, 0, 0], 0.04);
  blk(head, [0.64, 0.1, 0.5], plum, [0, 0.19, 0.16], [0.1, 0, 0], 0.04);
  flat(head, [0.42, 0.12, 0.04], plumD, [0, 0.02, 0.345]);
  flat(head, [0.14, 0.1, 0.04], g.teal, [0, 0.02, 0.36]);
  for (const s of [1, -1] as const) {
    flat(head, [0.1, 0.08, 0.04], g.teal, [s * 0.16, 0.0, 0.36]);
    blk(head, [0.1, 0.1, 0.3], bone, [s * 0.14, -0.14, 0.34], [0, s * -0.3, 0], 0.03);
  }
  // Six legs, two blocky segments each with a claw tip.
  const legs: { hip: THREE.Group; knee: THREE.Group; s: 1 | -1; yaw: number }[] = [];
  for (const s of [1, -1] as const)
    [0.3, -0.02, -0.34].forEach((z, i) => {
      const hip = joint(body, [s * 0.34, -0.06, z]);
      blk(hip, [0.42, 0.15, 0.17], i === 1 ? plumD : plum, [s * 0.2, 0, 0], [0, 0, 0], 0.04);
      const knee = joint(hip, [s * 0.4, 0, 0]);
      blk(knee, [0.16, 0.46, 0.18], char, [0, -0.22, 0], [0, 0, 0], 0.04);
      flat(knee, [0.1, 0.14, 0.2], bone, [0, -0.48, 0.03]);
      legs.push({ hip, knee, s, yaw: [0.55, 0, -0.5][i]! });
    });
  // Scything forelimbs.
  const fore = (s: 1 | -1) => {
    const sh = joint(body, [s * 0.42, 0.1, 0.34]);
    blk(sh, [0.17, 0.17, 0.5], plum, [0, 0, 0.22], [0, 0, 0], 0.04);
    const el = joint(sh, [0, 0, 0.46]);
    plate(
      el,
      [
        [-0.08, 0.1],
        [0.3, 0.17],
        [0.6, 0.12],
        [0.72, -0.14],
        [0.5, -0.02],
        [0.26, 0.0],
        [-0.08, -0.1],
      ],
      0.16,
      pearl,
      [0, 0, 0],
      [0, 0, 0],
      'zy',
      0.03,
    );
    return { sh, el };
  };
  const foreL = fore(1);
  const foreR = fore(-1);
  // Tail: two tapering segments and a curved spike.
  const tail1 = joint(body, [0, 0.05, -0.5]);
  blk(tail1, [0.24, 0.2, 0.34], char, [0, 0, -0.14], [0, 0, 0], 0.04);
  const tail2 = joint(tail1, [0, 0, -0.32]);
  blk(tail2, [0.16, 0.15, 0.3], plumD, [0, 0, -0.12], [0, 0, 0], 0.04);
  const tail3 = joint(tail2, [0, 0, -0.26]);
  plate(
    tail3,
    [
      [0.1, 0.08],
      [-0.16, 0.1],
      [-0.34, 0.26],
      [-0.22, 0.04],
      [-0.1, -0.08],
      [0.1, -0.08],
    ],
    0.11,
    pearl,
    [0, 0, 0],
    [0, 0, 0],
    'zy',
    0.025,
  );

  const pose = (p: VaelPose): void => {
    g.dim(1);
    body.position.set(0, 0.45, -0.2);
    rot(body, 0);
    rot(head, 0);
    shell.forEach((m, i) => rot(m, -0.12 + i * 0.05));
    legs.forEach(({ hip, knee, s, yaw }) => {
      rot(hip, 0, -s * yaw, s * 0.35);
      rot(knee, 0, 0, s * (-0.35 + 0.22));
    });
    if (p === 'idle') {
      // Crouched, scythes folded up in front of the face, tail arched.
      rot(foreL.sh, -0.05, -0.35, 0.1);
      rot(foreR.sh, -0.05, 0.35, -0.1);
      rot(foreL.el, 0.45, 0.2, 0);
      rot(foreR.el, 0.45, -0.2, 0);
      rot(tail1, 0.25);
      rot(tail2, 0.35);
      rot(tail3, 0.4);
    } else if (p === 'aim') {
      // Reared up, scythes raised high and wide.
      rot(body, -0.4);
      rot(head, 0.2);
      rot(foreL.sh, -0.8, -0.5, 0.25);
      rot(foreR.sh, -0.8, 0.5, -0.25);
      rot(foreL.el, -0.1, 0.2, 0);
      rot(foreR.el, -0.1, -0.2, 0);
      rot(tail1, 0.55);
      rot(tail2, 0.5);
      rot(tail3, 0.5);
      legs.forEach(({ hip, knee, s, yaw }, i) => {
        rot(hip, 0, -s * yaw, s * (i % 3 === 0 ? 0.8 : 0.35));
        rot(knee, 0, 0, s * (i % 3 === 0 ? -0.2 : -0.13));
      });
    } else {
      // Flipped onto its back, legs curled up, scythes slack, tail down.
      rot(body, 0, 0.3, Math.PI);
      rot(head, 0.2, 0.3, 0);
      rot(foreL.sh, 0.1, -0.9, 0.2);
      rot(foreR.sh, 0.1, 0.9, -0.2);
      rot(foreL.el, 0.2, 0.6);
      rot(foreR.el, 0.2, -0.6);
      rot(tail1, 0.5);
      rot(tail2, 0.7);
      rot(tail3, 0.7);
      legs.forEach(({ hip, knee, s }, i) => {
        rot(hip, 0, 0, s * (0.5 + 0.15 * (i % 2)));
        rot(knee, 0, 0, s * (i < 3 ? 1.5 : -1.5));
      });
      g.dim(0.12);
      return;
    }
    ground(
      root,
      body,
      legs.map((l) => l.hip),
    );
  };
  pose('idle');
  return { root, pose, lay: true };
}
