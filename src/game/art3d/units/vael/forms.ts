/**
 * The Vael as molded collectible figures, in the squad's language: big smooth carapace shapes (ovoids and
 * rounded blocks), about 15 to 25 parts each. Plum and charcoal plates, dark-bone trim, teal only deep in
 * recessed eye slits and cores. Warden: tall hunched elite with a crest helm, kite shield and grav-lance.
 * Mote: hooded armour drone with a recessed eye. Skitter: low scything predator on six smooth legs.
 */
import * as THREE from 'three';
import { frameGeo, fuse, joint, localBox, mold, ovoidGeo, print, toy, blockGeo } from '../toy';
import { flat, plate } from './parts';

export type VaelPose = 'idle' | 'aim' | 'downed';

export interface Form {
  /** Holds every part; the wrapper lays it on the ground for downed poses. */
  root: THREE.Group;
  pose(p: VaelPose): void;
  /** Whether the downed pose should be laid on the floor and centred. */
  lay: boolean;
}

const PLUM = 0x4a4160;
const PLUMD = 0x2c2639;
const CHAR = 0x1c1a25;
const BONE = 0x7b7462;
const PEARL = 0x8a8370;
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

const ov = ovoidGeo;

export function buildWarden(): Form {
  const { plum, plumD, char, bone, g } = mats();
  const root = new THREE.Group();
  root.scale.setScalar(0.68);
  const body = joint(root);
  const hipY = 0.8;

  // Digitigrade legs: smooth plum thigh, dark shin with a knee cap, bone foot with claw toes.
  const leg = (s: 1 | -1) => {
    const hip = joint(body, [s * 0.27, hipY, 0]);
    mold(hip, ov(0.36, 0.52, 0.4, 3.8, 12, 8), plum, [0, -0.2, 0.03]);
    const knee = joint(hip, [0, -0.44, 0]);
    mold(
      knee,
      fuse([
        { geo: ov(0.24, 0.5, 0.26, 3.8, 10, 6), p: [0, -0.22, -0.02] },
        { geo: ov(0.28, 0.22, 0.2, 3.4, 10, 6), p: [0, 0, 0.14] },
      ]),
      plumD,
    );
    const ankle = joint(knee, [0, -0.44, 0]);
    mold(
      ankle,
      fuse([
        { geo: ov(0.3, 0.14, 0.34, 3.8, 10, 6), p: [0, -0.03, 0.1] },
        ...[-1, 0, 1].map((t) => ({
          geo: ov(0.09, 0.1, 0.2, 3.4, 6, 4),
          p: [t * 0.1, -0.05, 0.3] as [number, number, number],
        })),
      ]),
      bone,
    );
    return { hip, knee, ankle };
  };
  const legL = leg(1);
  const legR = leg(-1);

  // Torso: pelvis, abdomen with a teal core line printed in its dark recess, big carapace chest, back ridge.
  const torso = joint(body, [0, hipY, 0]);
  mold(torso, ov(0.72, 0.3, 0.5, 3.8, 12, 6), char, [0, 0.03, 0]);
  mold(torso, ov(0.56, 0.38, 0.42, 3.8, 12, 6), char, [0, 0.27, 0]);
  print(torso, g.teal, [0.26, 0.04, 0.012], [0, 0.26, 0.205]);
  mold(torso, ov(1.0, 0.62, 0.68, 4.2, 16, 10), plum, [0, 0.66, 0]);
  mold(
    torso,
    fuse(
      [0, 1, 2].map((i) => ({
        geo: ov(0.46 - i * 0.08, 0.1, 0.3, 3.8, 10, 6),
        p: [0, 0.2 - i * 0.2, -0.04 * i] as [number, number, number],
        r: [0.4, 0, 0] as [number, number, number],
      })),
    ),
    plumD,
    [0, 0.8, -0.4],
  );

  // Head: smooth shell under a swept crest; a char face frame with a recessed teal slit and a brow shading it.
  const head = joint(torso, [0, 0.96, 0.1]);
  head.scale.setScalar(1.12);
  mold(head, ov(0.6, 0.5, 0.62, 4.0, 14, 10), plumD, [0, 0.26, -0.02]);
  mold(
    head,
    fuse([
      { geo: frameGeo(0.54, 0.3, 0.12, { w: 0.4, h: 0.1, y: -0.01, chamfer: 0.5 }, 0.09, 0.025) },
      { geo: ov(0.6, 0.1, 0.24, 3.8, 10, 6), p: [0, 0.16, 0.0] },
    ]),
    char,
    [0, 0.2, 0.26],
    [0.08, 0, 0],
  );
  mold(head, blockGeo(0.46, 0.12, 0.03, 0.4), g.teal, [0, 0.19, 0.225], [0.08, 0, 0]);
  plate(
    head,
    [
      [0.3, 0],
      [0.06, 0.2],
      [-0.3, 0.34],
      [-0.7, 0.22],
      [-0.56, 0],
    ],
    0.13,
    plumD,
    [0, 0.5, 0],
    [0, 0, 0],
    'zy',
    0.04,
  );

  // Arms: domed pauldron, smooth upper arm, one forearm gauntlet with its fist fused on.
  const arm = (s: 1 | -1) => {
    const sh = joint(torso, [s * 0.74, 0.8, 0]);
    mold(sh, ov(0.52, 0.36, 0.58, 4.2, 12, 8), plum, [s * 0.04, 0.04, 0], [0, 0, s * -0.22]);
    const up = joint(sh, [0, -0.04, 0]);
    mold(up, ov(0.27, 0.5, 0.29, 3.8, 10, 6), char, [0, -0.2, 0]);
    const el = joint(up, [0, -0.4, 0]);
    mold(
      el,
      fuse([
        { geo: ov(0.32, 0.44, 0.34, 3.8, 10, 6), p: [0, -0.2, 0] },
        { geo: ov(0.24, 0.22, 0.26, 3.4, 8, 6), p: [0, -0.46, 0.02] },
      ]),
      plumD,
    );
    return { sh, up, el };
  };
  const armL = arm(1);
  const armR = arm(-1);

  // Kite shield on the left forearm: one molded plate with a teal core line inset on it.
  const shield = joint(armL.el, [0.22, -0.28, 0.1]);
  shield.scale.setScalar(0.88);
  const kite = [
    [-0.34, 0.52],
    [0.34, 0.52],
    [0.34, -0.06],
    [0, -0.52],
    [-0.34, -0.06],
  ] as const;
  plate(shield, kite, 0.12, plum, [0, 0, 0], [0, 0, 0], 'zy', 0.05);
  plate(
    shield,
    kite.map((q) => [q[0] * 0.5, q[1] * 0.55 + 0.04] as const),
    0.14,
    bone,
    [0, 0, 0],
    [0, 0, 0],
    'zy',
    0.03,
  );
  flat(shield, [0.02, 0.3, 0.05], g.teal, [-0.075, 0.04, 0]);

  // Grav-lance in the right hand: chunky body, bone fork prongs around a recessed teal core.
  const lance = joint(armR.el, [0, -0.46, 0.05]);
  mold(lance, ov(0.22, 0.24, 0.94, 3.8, 12, 8), char, [0, 0, 0.1]);
  mold(
    lance,
    fuse(
      [-1, 1].map((s) => ({
        geo: ov(0.08, 0.2, 0.44, 3.8, 8, 6),
        p: [s * 0.1, 0, 0] as [number, number, number],
      })),
    ),
    bone,
    [0, 0, 0.7],
  );
  flat(lance, [0.06, 0.08, 0.3], g.teal, [0, 0, 0.7]);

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
      rot(torso, 0.32, -0.08, 0);
      rot(head, 0.05, 0.1, 0);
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

  // Smooth core under a hooded shell; the eye is a teal slot deep behind a dark frame, brow above it.
  mold(body, ov(0.68, 0.58, 0.68, 3.4, 14, 10), char);
  mold(body, ov(0.86, 0.4, 0.86, 3.8, 14, 8), plum, [0, 0.3, 0.02], [0.06, 0, 0]);
  const eye = joint(body, [0, 0.0, 0.33]);
  mold(
    eye,
    fuse([
      {
        geo: frameGeo(0.58, 0.28, 0.1, { w: 0.42, h: 0.11, y: -0.01, chamfer: 0.45 }, 0.08, 0.025),
      },
      { geo: ov(0.62, 0.1, 0.2, 3.8, 10, 6), p: [0, 0.17, 0.0] },
    ]),
    plumD,
    [0, 0.0, 0.0],
  );
  mold(eye, blockGeo(0.46, 0.14, 0.03, 0.4), g.teal, [0, -0.01, -0.035]);
  const pupil = flat(eye, [0.12, 0.08, 0.03], g.core, [0, -0.02, -0.016]);
  mold(body, ov(0.76, 0.18, 0.8, 3.8, 12, 6), plumD, [0, -0.34, 0.04]);
  // Back thruster with a printed teal vent, and a smooth under-slung emitter.
  mold(body, ov(0.42, 0.32, 0.24, 3.6, 10, 6), plumD, [0, -0.04, -0.4]);
  print(body, g.teal, [0.24, 0.05, 0.012], [0, -0.04, -0.52]);
  const emitter = joint(body, [0, -0.42, 0.16]);
  mold(emitter, ov(0.2, 0.2, 0.46, 3.6, 10, 6), char, [0, -0.06, 0.14]);
  mold(emitter, ov(0.1, 0.1, 0.1, 3.2, 6, 4), g.teal, [0, -0.06, 0.38]);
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
      0.08,
      deg === 45 || deg === 315 ? bone : pearl,
      [0, 0, 0],
      [0, 0, 0],
      'xz',
      0.03,
    );
    return j;
  });

  const pose = (p: VaelPose): void => {
    g.dim(1);
    hover.position.set(0, 0.95, 0);
    rot(body, 0);
    eye.scale.set(1, 1, 1);
    pupil.scale.set(1, 1, 1);
    petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, 0.35));
    if (p === 'idle') {
      rot(body, 0.04, 0.0, 0);
    } else if (p === 'aim') {
      rot(body, 0.3, 0, 0.1);
      pupil.scale.set(1.4, 1.4, 1);
      g.dim(1.5);
      petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, -0.1));
    } else {
      hover.position.set(0, 0.5, 0);
      rot(body, 0.3, 0.3, 0.35);
      petals.forEach((pt, i) => rot(pt, 0, -((45 + i * 90) * Math.PI) / 180, 0.9));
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
  mold(body, ov(0.76, 0.38, 1.0, 3.6, 14, 8), char);
  // Two overlapping back carapace shells.
  const shell = [
    mold(body, ov(0.82, 0.3, 0.86, 4.0, 14, 8), plum, [0, 0.17, 0.08], [-0.12, 0, 0]),
    mold(body, ov(0.66, 0.26, 0.54, 4.0, 12, 8), plumD, [0, 0.15, -0.34], [-0.15, 0, 0]),
  ];
  // Head: smooth face block, brow, a recessed eye cluster behind a dark frame, two bone mandibles.
  const head = joint(body, [0, 0.02, 0.5]);
  mold(head, ov(0.54, 0.34, 0.46, 3.8, 12, 8), char, [0, 0, 0.12]);
  mold(head, ov(0.68, 0.13, 0.5, 3.8, 12, 6), plum, [0, 0.19, 0.14], [0.1, 0, 0]);
  mold(
    head,
    frameGeo(0.46, 0.22, 0.07, { w: 0.34, h: 0.09, y: 0 }, 0.07, 0.02),
    plumD,
    [0, 0.0, 0.34],
  );
  mold(
    head,
    fuse(
      [-1, 0, 1].map((s) => ({
        geo: ov(0.09, 0.09, 0.05, 3.2, 8, 6),
        p: [s * 0.12, 0, 0] as [number, number, number],
      })),
    ),
    g.teal,
    [0, 0.0, 0.325],
  );
  mold(
    head,
    fuse(
      [1, -1].map((s) => ({
        geo: ov(0.11, 0.1, 0.32, 3.4, 8, 6),
        p: [s * 0.15, -0.14, 0.0] as [number, number, number],
        r: [0, s * -0.3, 0] as [number, number, number],
      })),
    ),
    bone,
    [0, 0, 0.34],
  );
  // Six legs, two smooth segments each.
  const legs: { hip: THREE.Group; knee: THREE.Group; s: 1 | -1; yaw: number }[] = [];
  for (const s of [1, -1] as const)
    [0.3, -0.02, -0.34].forEach((z, i) => {
      const hip = joint(body, [s * 0.34, -0.06, z]);
      mold(hip, ov(0.44, 0.17, 0.19, 3.4, 10, 6), i === 1 ? plumD : plum, [s * 0.2, 0, 0]);
      const knee = joint(hip, [s * 0.4, 0, 0]);
      mold(knee, ov(0.17, 0.5, 0.19, 3.2, 8, 6), char, [0, -0.23, 0]);
      legs.push({ hip, knee, s, yaw: [0.55, 0, -0.5][i]! });
    });
  // Scything forelimbs: one swept hooked blade each, hung from a shoulder joint.
  const fore = (s: 1 | -1) => {
    const sh = joint(body, [s * 0.42, 0.1, 0.34]);
    const el = joint(sh, [0, 0, 0.12]);
    plate(
      el,
      [
        [-0.1, 0.12],
        [0.3, 0.2],
        [0.62, 0.15],
        [0.76, -0.14],
        [0.52, -0.01],
        [0.26, -0.0],
        [-0.1, -0.12],
      ],
      0.17,
      pearl,
      [0, 0, 0],
      [0, 0, 0],
      'zy',
      0.04,
    );
    return { sh, el };
  };
  const foreL = fore(1);
  const foreR = fore(-1);
  // Tail: one tapering segment and a curved spike.
  const tail1 = joint(body, [0, 0.05, -0.5]);
  mold(tail1, ov(0.26, 0.22, 0.5, 3.6, 10, 6), char, [0, 0, -0.2]);
  const tail3 = joint(tail1, [0, 0, -0.44]);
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
    0.12,
    bone,
    [0, 0, 0],
    [0, 0, 0],
    'zy',
    0.03,
  );
  void shell;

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
      rot(tail3, 0.5);
    } else if (p === 'aim') {
      // Reared up, scythes raised high and wide.
      rot(body, -0.4);
      rot(head, 0.2);
      rot(foreL.sh, -0.8, -0.5, 0.25);
      rot(foreR.sh, -0.8, 0.5, -0.25);
      rot(foreL.el, -0.1, 0.2, 0);
      rot(foreR.el, -0.1, -0.2, 0);
      rot(tail1, 0.55);
      rot(tail3, 0.7);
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
      rot(tail3, 0.9);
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
