/**
 * One squad soldier: a simple toy figure (block legs, torso, helmet, block arms) with a hard outfit
 * layered on top, like a Fallout Shelter vault suit under combat gear: a helmet shell with a recessed
 * visor, chest / ab plates, stacked pauldrons, belt kit, knee and elbow pads, boots with toe caps, a pack and
 * a class weapon. About 45 to 60 blocks, mostly plain boxes with bevelled ones for the big plates.
 * Hands are placed on the weapon grips by stretching the arm blocks (no IK).
 */
import * as THREE from 'three';
import { blk, joint, localBox, toy, type V3 } from '../toy';

export type SquadClass = 'rifleman' | 'marksman' | 'heavy' | 'medic';
export type SquadVariant = 'base' | 'engineer' | 'scout';
export type UnitPose = 'idle' | 'aim' | 'downed';

interface Look {
  cloth: number;
  plate: number;
  helm: number;
  dark: number;
  accent: number;
  torso: V3;
  /** Uniform helmet scale (the helmet is modelled 0.6 x 0.46 x 0.56). */
  headK: number;
  legW: number;
  armW: number;
  weapon: 'rifle' | 'long' | 'mg' | 'smg';
}

const LOOKS: Record<SquadClass, Look> = {
  rifleman: {
    cloth: 0x535a3d,
    plate: 0x3c4332,
    helm: 0x4a5239,
    dark: 0x2b2f26,
    accent: 0xe0a22e,
    torso: [0.78, 0.58, 0.46],
    headK: 0.82,
    legW: 0.27,
    armW: 0.21,
    weapon: 'rifle',
  },
  marksman: {
    cloth: 0x4d5760,
    plate: 0x353c44,
    helm: 0x424b53,
    dark: 0x24292e,
    accent: 0x4fc3d6,
    torso: [0.7, 0.58, 0.42],
    headK: 0.78,
    legW: 0.24,
    armW: 0.19,
    weapon: 'long',
  },
  heavy: {
    cloth: 0x84754f,
    plate: 0x5f5538,
    helm: 0x75673f,
    dark: 0x3b3526,
    accent: 0xd8442f,
    torso: [1.04, 0.64, 0.56],
    headK: 0.9,
    legW: 0.33,
    armW: 0.27,
    weapon: 'mg',
  },
  medic: {
    cloth: 0x8b8b80,
    plate: 0x646a69,
    helm: 0x9d9c90,
    dark: 0x575b5a,
    accent: 0x3fae62,
    torso: [0.74, 0.56, 0.44],
    headK: 0.82,
    legW: 0.25,
    armW: 0.2,
    weapon: 'smg',
  },
};

const GLOVE = 0x2a2c2e;
const BOOT = 0x25221e;
const GUN = 0x59616a;
const GUN_DARK = 0x2a2f35;
const SMOKE = 0x12171b;

interface Gun {
  grip: { fore: V3; rear: V3 };
}

/** Small fittings are plain boxes (12 tris), plates are bevelled. */
const B = 0.03;

function buildGun(parent: THREE.Object3D, w: Look['weapon'], accent: number): Gun {
  const gun = toy(GUN, 0, 0.5, 0.45);
  const dark = toy(GUN_DARK, 0, 0.6, 0.2);
  const lens = toy(accent, 0.9);
  switch (w) {
    case 'rifle':
      blk(parent, [0.15, 0.25, 0.34], dark, [0, -0.03, -0.47], [0, 0, 0], B);
      blk(parent, [0.19, 0.24, 0.6], gun, [0, 0, -0.04], [0, 0, 0], B);
      blk(parent, [0.14, 0.15, 0.3], dark, [0, -0.01, 0.4], [0, 0, 0], 0);
      blk(parent, [0.07, 0.07, 0.3], dark, [0, 0.01, 0.65], [0, 0, 0], 0);
      blk(parent, [0.11, 0.1, 0.07], gun, [0, 0.01, 0.82], [0, 0, 0], 0);
      blk(parent, [0.11, 0.3, 0.14], dark, [0, -0.24, -0.04], [0.14, 0, 0], B);
      blk(parent, [0.12, 0.1, 0.24], dark, [0, 0.17, -0.05], [0, 0, 0], B);
      blk(parent, [0.08, 0.07, 0.03], lens, [0, 0.17, 0.08], [0, 0, 0], 0);
      return { grip: { fore: [0, -0.06, 0.4], rear: [0, -0.1, -0.2] } };
    case 'long':
      blk(parent, [0.14, 0.25, 0.38], dark, [0, -0.03, -0.64], [0, 0, 0], B);
      blk(parent, [0.17, 0.21, 0.74], gun, [0, 0, -0.1], [0, 0, 0], B);
      blk(parent, [0.07, 0.07, 0.62], dark, [0, 0.02, 0.58], [0, 0, 0], 0);
      blk(parent, [0.1, 0.09, 0.08], gun, [0, 0.02, 0.92], [0, 0, 0], 0);
      // Big scope: tube, rear and front bells, lens.
      blk(parent, [0.14, 0.14, 0.44], dark, [0, 0.2, -0.04], [0, 0, 0], B);
      blk(parent, [0.19, 0.19, 0.1], dark, [0, 0.2, 0.21], [0, 0, 0], 0.02);
      blk(parent, [0.14, 0.14, 0.1], dark, [0, 0.2, -0.3], [0, 0, 0], 0.02);
      blk(parent, [0.12, 0.12, 0.03], lens, [0, 0.2, 0.27], [0, 0, 0], 0);
      // Bipod legs folded forward.
      blk(parent, [0.035, 0.035, 0.3], dark, [-0.07, -0.08, 0.5], [0, 0.18, 0], 0);
      blk(parent, [0.035, 0.035, 0.3], dark, [0.07, -0.08, 0.5], [0, -0.18, 0], 0);
      blk(parent, [0.1, 0.2, 0.12], dark, [0, -0.19, -0.2], [0.1, 0, 0], 0);
      return { grip: { fore: [0, -0.06, 0.3], rear: [0, -0.1, -0.36] } };
    case 'mg':
      blk(parent, [0.22, 0.3, 0.32], dark, [0, -0.02, -0.56], [0, 0, 0], B);
      blk(parent, [0.3, 0.32, 0.82], gun, [0, 0, 0], [0, 0, 0], B);
      blk(parent, [0.2, 0.2, 0.34], dark, [0, 0.0, 0.58], [0, 0, 0], B);
      blk(parent, [0.09, 0.09, 0.24], dark, [0, 0.02, 0.85], [0, 0, 0], 0);
      blk(parent, [0.1, 0.1, 0.1], gun, [0, 0.02, 1.0], [0, 0, 0], 0);
      blk(parent, [0.06, 0.12, 0.36], dark, [0, 0.22, 0.05], [0, 0, 0], 0);
      // Ammo drum under the receiver with a belt running up into it.
      blk(parent, [0.36, 0.3, 0.3], dark, [0, -0.3, -0.05], [0, 0, 0], B);
      blk(parent, [0.1, 0.08, 0.1], gun, [0, -0.1, -0.05], [0, 0, 0], 0);
      blk(parent, [0.07, 0.07, 0.3], toy(accent, 0.25), [0.14, -0.14, 0.12], [0.3, 0, 0.35], 0);
      return { grip: { fore: [0, -0.1, 0.38], rear: [0, -0.14, -0.34] } };
    case 'smg':
      blk(parent, [0.19, 0.24, 0.52], gun, [0, 0, 0], [0, 0, 0], B);
      blk(parent, [0.12, 0.2, 0.3], dark, [0, -0.01, -0.38], [0, 0, 0], 0);
      blk(parent, [0.11, 0.11, 0.3], dark, [0, 0.03, 0.4], [0, 0, 0], 0);
      blk(parent, [0.1, 0.3, 0.14], dark, [0, -0.22, 0.04], [0.1, 0, 0], B);
      blk(parent, [0.2, 0.04, 0.34], toy(accent), [0, 0.13, 0.0], [0, 0, 0], 0);
      return { grip: { fore: [0, -0.06, 0.28], rear: [0, -0.1, -0.2] } };
  }
}

interface ArmPart {
  m: THREE.Object3D;
  /** Fraction of the arm length below the shoulder. */
  f: number;
}

interface Arm {
  j: THREE.Group;
  mesh: THREE.Mesh;
  parts: ArmPart[];
  len: number;
  side: 1 | -1;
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

const HIP_Y = 0.64;

/** Visored helmet: shell with a brow ridge, cheek and chin guards around a face opening; the smoked visor sits inside it. */
function buildHelmet(head: THREE.Group, cls: SquadClass, L: Look, accent: THREE.Material): void {
  const W = 0.6;
  const D = 0.56;
  const helm = toy(L.helm, 0, 0.55);
  const plate = toy(L.plate, 0, 0.6, 0.1);
  const dark = toy(L.dark);
  const smoke = toy(SMOKE, 0, 0.18, 0.3);
  const h = joint(head);
  h.scale.setScalar(L.headK);
  // Shell: skull cap above the face opening, rear neck guard, faceted crown.
  blk(h, [W, 0.24, D], helm, [0, 0.37, 0], [0, 0, 0], 0.07);
  blk(h, [W * 0.9, 0.2, 0.2], helm, [0, 0.13, -D / 2 + 0.1], [0, 0, 0], 0.05);
  if (cls === 'medic') {
    blk(h, [0.3, 0.04, 0.09], accent, [0, 0.5, 0.0], [0, 0, 0], 0);
    blk(h, [0.09, 0.04, 0.3], accent, [0, 0.5, 0.0], [0, 0, 0], 0);
  } else {
    blk(h, [W * 0.76, 0.07, D * 0.8], helm, [0, 0.5, -0.02], [0, 0, 0], 0.03);
    blk(h, [W * 0.4, 0.05, D * 0.5], plate, [0, 0.55, -0.06], [0, 0, 0], 0.02);
  }
  // Face opening frame: brow ridge overhanging, cheek guards, chin guard.
  blk(h, [W + 0.03, 0.1, 0.17], plate, [0, 0.285, D / 2 - 0.02], [0.18, 0, 0], 0.03);
  for (const s of [1, -1]) {
    blk(h, [0.1, 0.23, 0.32], plate, [s * (W / 2 - 0.045), 0.15, D / 2 - 0.16], [0, 0, 0], 0.03);
  }
  blk(h, [W - 0.16, 0.07, 0.12], plate, [0, 0.075, D / 2 - 0.06], [0, 0, 0], 0.025);
  // Recessed smoked visor: dark cavity, glass plate 0.04 behind the frame front, accent glow line.
  blk(h, [0.42, 0.17, 0.4], dark, [0, 0.175, 0.0], [0, 0, 0], 0);
  blk(h, [0.4, 0.125, 0.04], smoke, [0, 0.175, D / 2 - 0.06], [0, 0, 0], 0);
  blk(h, [0.3, 0.025, 0.012], accent, [0, 0.155, D / 2 - 0.034], [0, 0, 0], 0);
  // Comms ear piece and antenna on the left.
  blk(h, [0.07, 0.14, 0.13], dark, [W / 2 + 0.03, 0.27, -0.04], [0, 0, 0], 0);
  blk(h, [0.025, 0.3, 0.025], dark, [W / 2 + 0.03, 0.42, -0.12], [0, 0, 0.1], 0);
}

export function buildSoldier(cls: SquadClass, variant: SquadVariant = 'base'): Soldier {
  const L = LOOKS[cls];
  const cloth = toy(L.cloth);
  const plate = toy(L.plate, 0, 0.6, 0.1);
  const dark = toy(L.dark);
  const acc = toy(L.accent);
  const glove = toy(GLOVE);
  const boot = toy(BOOT, 0, 0.75);
  const root = new THREE.Group();
  const body = joint(root);
  const [tw, th, td] = L.torso;
  const heavy = cls === 'heavy';
  const medic = cls === 'medic';
  const marks = cls === 'marksman';

  // Legs: trousers, knee pad, boot with toe cap, plus a thigh holster / drop pouch.
  const lw = L.legW;
  const mkLeg = (side: 1 | -1): THREE.Group => {
    const j = joint(body, [side * (lw / 2 + 0.03), HIP_Y, 0]);
    blk(j, [lw, 0.46, lw + 0.04], cloth, [0, -0.2, 0], [0, 0, 0], B);
    blk(j, [lw + 0.05, 0.14, 0.1], plate, [0, -0.28, (lw + 0.04) / 2 + 0.03], [0.1, 0, 0], 0.025);
    blk(j, [lw + 0.04, 0.22, lw + 0.16], boot, [0, -0.53, 0.05], [0, 0, 0], B);
    blk(
      j,
      [lw + 0.05, 0.12, 0.1],
      plate,
      [0, -0.57, 0.05 + (lw + 0.16) / 2 - 0.02],
      [0, 0, 0],
      0.02,
    );
    if (heavy)
      blk(j, [0.07, 0.26, lw + 0.06], plate, [side * (lw / 2 + 0.03), -0.12, 0], [0, 0, 0], 0.02);
    return j;
  };
  const legL = mkLeg(1);
  const legR = mkLeg(-1);
  // Right thigh holster; the medic carries a green drop pouch on the left.
  if (medic) blk(legL, [0.1, 0.17, 0.18], acc, [lw / 2 + 0.06, -0.12, 0.0], [0, 0, 0], 0);
  blk(legR, [0.09, 0.22, 0.16], dark, [-(lw / 2 + 0.06), -0.14, 0.02], [0, 0, 0], 0);
  blk(
    legR,
    [0.07, 0.1, 0.06],
    toy(GUN_DARK, 0, 0.6, 0.3),
    [-(lw / 2 + 0.06), -0.02, 0.1],
    [0, 0, 0],
    0,
  );

  // Torso: undersuit core, belt, chest plate, ab plate, collar, yoke.
  const torso = joint(body, [0, HIP_Y - 0.02, 0]);
  blk(torso, [tw, th, td], cloth, [0, th / 2, 0], [0, 0, 0], B);
  blk(torso, [tw + 0.04, 0.1, td + 0.04], dark, [0, 0.07, 0], [0, 0, 0], 0.02);
  blk(torso, [tw * 0.62, 0.15, 0.08], plate, [0, 0.2, td / 2 + 0.02], [0, 0, 0], 0.02);
  const cpH = th * 0.5;
  blk(
    torso,
    [tw + 0.03, cpH, 0.13],
    plate,
    [0, th - cpH / 2 - 0.02, td / 2 + 0.03],
    [0, 0, 0],
    0.035,
  );
  blk(torso, [tw * 0.55, 0.1, td * 0.9], plate, [0, th + 0.03, 0], [0, 0, 0], 0.03);
  if (heavy) blk(torso, [0.74, 0.16, 0.5], plate, [0, th + 0.07, 0], [0, 0, 0], 0.04);
  // Chest kit: mags, or medic injector + cross.
  if (medic) {
    blk(torso, [0.28, 0.08, 0.03], acc, [0, th * 0.66, td / 2 + 0.1], [0, 0, 0], 0);
    blk(torso, [0.08, 0.28, 0.03], acc, [0, th * 0.66, td / 2 + 0.1], [0, 0, 0], 0);
    blk(
      torso,
      [0.06, 0.22, 0.06],
      toy(0xd7d9d4, 0, 0.4),
      [-0.23, th * 0.56, td / 2 + 0.11],
      [0, 0, 0.5],
      0,
    );
    blk(torso, [0.07, 0.07, 0.07], acc, [-0.28, th * 0.46, td / 2 + 0.11], [0, 0, 0.5], 0);
  } else {
    for (const s of [1, -1])
      blk(torso, [0.13, 0.17, 0.07], dark, [s * 0.15, th * 0.62, td / 2 + 0.11], [0, 0, 0], 0);
  }
  // Belt kit: pouches and grenades.
  const front = td / 2 + 0.06;
  blk(torso, [0.16, 0.15, 0.1], medic ? acc : dark, [-0.27, 0.09, front - 0.02], [0, 0, 0], 0);
  blk(torso, [0.16, 0.15, 0.1], dark, [0.27, 0.09, front - 0.02], [0, 0, 0], 0);
  const gren = toy(medic ? 0x8e9a8f : 0x4a4f3a, 0, 0.6);
  blk(torso, [0.09, 0.13, 0.09], gren, [-0.09, 0.07, front + 0.01], [0, 0, 0], 0);

  // Pauldrons: two stacked plates per shoulder (three on the heavy), class accent stripe on the top one.
  for (const s of [1, -1]) {
    const px = s * (tw / 2 + 0.05);
    const pk = heavy ? 1.15 : 1;
    blk(
      torso,
      [0.36 * pk, 0.11, 0.42 * pk],
      plate,
      [px + s * 0.02, th - 0.03, 0],
      [0, 0, s * -0.22],
      0.03,
    );
    blk(
      torso,
      [0.3 * pk, 0.11, 0.36 * pk],
      toy(L.helm, 0, 0.6, 0.1),
      [px + s * 0.01, th + 0.07, 0],
      [0, 0, s * -0.12],
      0.03,
    );
    blk(torso, [0.05, 0.03, 0.3], acc, [px + s * 0.01, th + 0.125, 0], [0, 0, s * -0.12], 0);
  }

  // Head and helmet.
  const head = joint(torso, [0, th + 0.04, 0]);
  buildHelmet(head, cls, L, toy(L.accent, 0.95));

  // Back kit.
  const pk = torso;
  const backZ = -(td / 2);
  if (marks || variant === 'scout') {
    if (marks) {
      // Cowl round the neck and a cape-ish back panel.
      blk(pk, [tw * 0.95, 0.22, td * 0.95], toy(0x2e353d), [0, th + 0.05, -0.06], [0, 0, 0], 0.05);
      blk(
        pk,
        [tw * 0.9, 0.7, 0.05],
        toy(0x39424b, 0, 0.8),
        [0, th * 0.55, backZ - 0.1],
        [-0.08, 0, 0],
        0.02,
      );
      blk(
        pk,
        [0.24, 0.5, 0.05],
        toy(0x2e353d, 0, 0.8),
        [tw * 0.28, th * 0.4, backZ - 0.14],
        [-0.1, 0, 0.06],
        0.02,
      );
      blk(pk, [0.3, 0.26, 0.14], dark, [0, th * 0.55, backZ - 0.2], [0, 0, 0], B);
    } else {
      // Scout: light pouch pack and a scarf in the accent colour.
      blk(pk, [0.38, 0.34, 0.16], dark, [0, th * 0.55, backZ - 0.08], [0, 0, 0], B);
      blk(pk, [tw * 0.8, 0.15, td * 1.05], acc, [0, th + 0.1, 0.0], [0, 0, 0], 0.03);
      blk(pk, [0.11, 0.3, 0.04], acc, [0.12, th * 0.78, td / 2 + 0.1], [0, 0, 0.06], 0);
      blk(pk, [0.12, 0.36, 0.05], acc, [0.12, th * 0.55, backZ - 0.07], [0.05, 0, 0.05], 0);
    }
  } else if (medic) {
    blk(pk, [0.58, 0.5, 0.26], toy(0xc9cabf), [0, th * 0.55, backZ - 0.12], [0, 0, 0], B);
    blk(pk, [0.58, 0.1, 0.27], acc, [0, th * 0.55 + 0.1, backZ - 0.12], [0, 0, 0], 0);
    blk(pk, [0.26, 0.07, 0.03], acc, [0, th * 0.55 - 0.08, backZ - 0.27], [0, 0, 0], 0);
    blk(pk, [0.07, 0.26, 0.03], acc, [0, th * 0.55 - 0.08, backZ - 0.27], [0, 0, 0], 0);
    blk(pk, [0.12, 0.2, 0.08], dark, [0.34, th * 0.4, backZ - 0.06], [0, 0, 0], 0);
  } else if (heavy) {
    blk(pk, [0.7, 0.5, 0.26], dark, [0, th * 0.55, backZ - 0.12], [0, 0, 0], B);
    blk(pk, [0.46, 0.2, 0.2], plate, [0, th * 0.55 + 0.34, backZ - 0.1], [0, 0, 0], 0.03);
    blk(pk, [0.2, 0.3, 0.06], acc, [0.0, th * 0.4, backZ - 0.27], [0, 0, 0], 0);
  } else {
    blk(pk, [0.52, 0.46, 0.24], dark, [0, th * 0.52, backZ - 0.11], [0, 0, 0], B);
    if (variant === 'engineer') {
      blk(pk, [0.56, 0.2, 0.28], toy(0x6a5a30), [0, th * 0.52 - 0.28, backZ - 0.12], [0, 0, 0], B);
      blk(
        pk,
        [0.06, 0.62, 0.05],
        toy(0x8d9096, 0, 0.4, 0.6),
        [0.2, th * 0.55 + 0.05, backZ - 0.29],
        [0, 0, 0.08],
        0,
      );
      blk(
        pk,
        [0.17, 0.08, 0.06],
        toy(0x8d9096, 0, 0.4, 0.6),
        [0.22, th * 0.55 + 0.38, backZ - 0.29],
        [0, 0, 0.08],
        0,
      );
    } else {
      blk(
        pk,
        [0.54, 0.15, 0.2],
        toy(0x6d6a50, 0, 0.8),
        [0, th * 0.52 + 0.3, backZ - 0.1],
        [0, 0, 0],
        0.03,
      );
    }
    blk(
      pk,
      [0.22, 0.16, 0.08],
      toy(0x3a3f45),
      [-0.12, th * 0.52 + 0.02, backZ - 0.27],
      [0, 0, 0],
      0,
    );
    blk(
      pk,
      [0.025, 0.55, 0.025],
      toy(0x1d2024),
      [-0.18, th * 0.52 + 0.4, backZ - 0.27],
      [0, 0, 0.05],
      0,
    );
  }

  // Arms: sleeve, elbow pad, cuff, glove; all stretch with the reach.
  const armLen = 0.52;
  const aw = L.armW;
  const mkArm = (side: 1 | -1): Arm => {
    const j = joint(torso, [side * (tw / 2 + aw / 2 + 0.01), th - 0.1, 0]);
    const mesh = blk(j, [aw, armLen, aw + 0.03], cloth, [0, -armLen / 2, 0], [0, 0, 0], B);
    const parts: ArmPart[] = [];
    const add = (o: THREE.Object3D, f: number): void => {
      parts.push({ m: o, f });
    };
    add(blk(j, [aw + 0.06, 0.13, aw + 0.09], plate, [0, 0, 0], [0, 0, 0], 0.025), 0.5);
    add(blk(j, [aw + 0.05, 0.2, aw + 0.09], glove, [0, 0, 0.01], [0, 0, 0], 0.03), 1);
    return { j, mesh, parts, len: armLen, side };
  };
  const arms: [Arm, Arm] = [mkArm(1), mkArm(-1)];

  const gun = joint(torso);
  const grips = buildGun(gun, L.weapon, L.accent).grip;
  const s: Soldier = {
    root,
    look: L,
    body,
    torso,
    head,
    legL,
    legR,
    arms,
    gun,
    grips,
    hipY: HIP_Y,
  };
  for (const a of arms) setArm(a, 1);
  return s;
}

function setArm(a: Arm, k: number): void {
  a.mesh.scale.y = k;
  a.mesh.position.y = (-a.len * k) / 2;
  for (const p of a.parts) p.m.position.y = -a.len * k * p.f;
}

const Y_DOWN = new THREE.Vector3(0, -1, 0);

/** Point an arm at `target` (torso space) and stretch it to land the hand there. */
function reach(a: Arm, target: THREE.Vector3): void {
  const d = target.clone().sub(a.j.position);
  const dist = d.length();
  a.j.quaternion.setFromUnitVectors(Y_DOWN, d.normalize());
  setArm(a, THREE.MathUtils.clamp(dist / a.len, 0.65, 1.6));
}

function relax(a: Arm, x: number, z: number): void {
  a.j.rotation.set(x, 0, z);
  setArm(a, 1);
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
    head.rotation.set(0, 0.35, 0);
    legL.rotation.set(0, 0, 0.14);
    legR.rotation.set(0.1, 0, -0.12);
    relax(s.arms[0], 0, 0.16);
    relax(s.arms[1], 0, -0.16);
    gun.removeFromParent();
    s.root.add(gun);
    gun.rotation.set(0, 0.08, 0);
    gun.position.set(cls === 'long' ? 0.7 : 0.9, 0, -0.7);
    const floor = localBox(s.root, body).min.y;
    gun.position.y += floor - localBox(s.root, gun).min.y;
    return;
  }

  const wide = cls === 'mg' ? 1.25 : 1;
  if (p === 'idle') {
    // Weapon at low ready, weight on the back foot, leaning in.
    legL.rotation.set(-0.16, 0, 0.04);
    legR.rotation.set(0.14, 0, -0.04);
    torso.rotation.set(0.1, 0.08, 0);
    head.rotation.set(-0.05, -0.12, 0);
    gun.position.set(-0.05, 0.3, 0.16 * wide);
    gun.rotation.set(0.42, 0.0, 0);
  } else {
    // Shouldered, hunched over the sights.
    legL.rotation.set(-0.42, 0, 0.1);
    legR.rotation.set(0.34, 0, -0.1);
    torso.rotation.set(0.12, -0.32, 0);
    head.rotation.set(0.0, 0.32, 0);
    gun.position.set(-0.08, 0.46, 0.14 * wide);
    gun.rotation.set(-0.02, 0.1, 0);
  }
  torso.updateMatrixWorld(true);
  const toTorso = (v: V3): THREE.Vector3 =>
    torso.worldToLocal(gun.localToWorld(new THREE.Vector3(...v)));
  reach(s.arms[0], toTorso(s.grips.fore));
  reach(s.arms[1], toTorso(s.grips.rear));
}
