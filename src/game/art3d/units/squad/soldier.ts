/**
 * One squad soldier: a hardened colonial trooper with slightly big-headed, long-legged human proportions,
 * dressed like a Fallout Shelter outfit: steel pot helmet with a brim, a gas-mask respirator with two glowing
 * round lenses (class accent colour) and a filter canister, a long field coat (or short jacket) hanging in
 * panels from the hips, over layered chest / shoulder / knee / shin plates, a bandolier, belt pouches,
 * wrapped forearms, gloves and boots. Shapes are flat-faceted (tapered hulls, small chamfers), never round.
 * About 40 to 50 parts. Hands are placed on the weapon grips by stretching the arm blocks (no IK).
 */
import * as THREE from 'three';
import { PALETTE } from '../../../ui/theme';
import { blk, hull, joint, localBox, prism, ring, toy, type V3 } from '../toy';

export type SquadClass = 'rifleman' | 'marksman' | 'heavy' | 'medic';
export type SquadVariant = 'base' | 'engineer' | 'scout';
export type UnitPose = 'idle' | 'aim' | 'downed';

interface Look {
  /** Coat / jacket cloth, a darker shade than the plates. */
  coat: number;
  trou: number;
  plate: number;
  helm: number;
  dark: number;
  accent: number;
  torso: V3;
  /** Uniform helmet scale (the helmet is modelled about 0.6 wide). */
  headK: number;
  legW: number;
  armW: number;
  /** Long duster, short jacket, or none plus thigh plates (heavy). */
  coatLen: 'long' | 'short' | 'plates';
  weapon: 'rifle' | 'long' | 'mg' | 'smg' | 'carbine';
}

const LOOKS: Record<SquadClass, Look> = {
  rifleman: {
    coat: 0x31382a,
    trou: 0x3b4230,
    plate: 0x6d7952,
    helm: 0x6c7857,
    dark: 0x23261e,
    accent: PALETTE.classAccent.rifleman,
    torso: [0.52, 0.54, 0.32],
    headK: 0.8,
    legW: 0.2,
    armW: 0.15,
    coatLen: 'long',
    weapon: 'rifle',
  },
  marksman: {
    coat: 0x333c46,
    trou: 0x3a444e,
    plate: 0x6e7c8a,
    helm: 0x5d6b78,
    dark: 0x1e2328,
    accent: PALETTE.classAccent.marksman,
    torso: [0.48, 0.54, 0.3],
    headK: 0.78,
    legW: 0.19,
    armW: 0.14,
    coatLen: 'long',
    weapon: 'long',
  },
  heavy: {
    coat: 0x574e37,
    trou: 0x665c40,
    plate: 0x96875b,
    helm: 0x86794f,
    dark: 0x332e21,
    accent: PALETTE.classAccent.heavy,
    torso: [0.68, 0.56, 0.4],
    headK: 0.86,
    legW: 0.25,
    armW: 0.2,
    coatLen: 'plates',
    weapon: 'mg',
  },
  medic: {
    coat: 0x555a59,
    trou: 0x666c6a,
    plate: 0x9b9f98,
    helm: 0x8c9089,
    dark: 0x34383a,
    accent: PALETTE.classAccent.medic,
    torso: [0.5, 0.52, 0.31],
    headK: 0.8,
    legW: 0.2,
    armW: 0.15,
    coatLen: 'short',
    weapon: 'smg',
  },
};

/** Variant palettes layered over a class look. */
const VARIANT: Record<SquadVariant, Partial<Look>> = {
  base: {},
  engineer: {
    coat: 0x3a3d2a,
    trou: 0x434630,
    plate: 0x6e703f,
    helm: 0x6a6c47,
    accent: PALETTE.classAccent.engineer,
    coatLen: 'short',
  },
  scout: {
    coat: 0x4a5662,
    trou: 0x535f6b,
    plate: 0x76848f,
    helm: 0x66747f,
    dark: 0x2a3138,
    torso: [0.45, 0.52, 0.28],
    headK: 0.76,
    legW: 0.18,
    armW: 0.13,
    weapon: 'carbine',
  },
};

const GLOVE = 0x1d1e20;
const BOOT = 0x2b2824;
const WRAP = 0x3b3328;
const MASK = 0x5a6062;
const GUN = 0x59616a;
const GUN_DARK = 0x2a2f35;

interface Gun {
  grip: { fore: V3; rear: V3 };
}

/** Small fittings are plain boxes (12 tris), plates are bevelled. */
const B = 0.02;

function buildGun(parent: THREE.Object3D, w: Look['weapon'], accent: number): Gun {
  const gun = toy(GUN, 0, 0.5, 0.45);
  const dark = toy(GUN_DARK, 0, 0.6, 0.2);
  const lens = toy(accent, 0.9);
  switch (w) {
    case 'rifle':
      blk(parent, [0.14, 0.22, 0.32], dark, [0, -0.03, -0.45], [0, 0, 0], B);
      blk(parent, [0.17, 0.2, 0.58], gun, [0, 0, -0.04], [0, 0, 0], B);
      blk(parent, [0.12, 0.13, 0.3], dark, [0, -0.01, 0.4], [0, 0, 0], 0);
      blk(parent, [0.06, 0.06, 0.34], dark, [0, 0.01, 0.65], [0, 0, 0], 0);
      blk(parent, [0.1, 0.28, 0.12], dark, [0, -0.23, -0.04], [0.14, 0, 0], B);
      blk(parent, [0.1, 0.08, 0.22], dark, [0, 0.15, -0.05], [0, 0, 0], B);
      return { grip: { fore: [0, -0.06, 0.4], rear: [0, -0.1, -0.2] } };
    case 'carbine':
      blk(parent, [0.12, 0.2, 0.3], dark, [0, -0.03, -0.38], [0, 0, 0], B);
      blk(parent, [0.15, 0.17, 0.5], gun, [0, 0, -0.04], [0, 0, 0], B);
      blk(parent, [0.1, 0.11, 0.26], dark, [0, -0.01, 0.34], [0, 0, 0], 0);
      blk(parent, [0.05, 0.05, 0.26], dark, [0, 0.01, 0.56], [0, 0, 0], 0);
      blk(parent, [0.09, 0.26, 0.11], dark, [0, -0.21, -0.04], [0.14, 0, 0], B);
      return { grip: { fore: [0, -0.06, 0.34], rear: [0, -0.1, -0.18] } };
    case 'long':
      blk(parent, [0.13, 0.23, 0.36], dark, [0, -0.03, -0.64], [0, 0, 0], B);
      blk(parent, [0.15, 0.19, 0.74], gun, [0, 0, -0.1], [0, 0, 0], B);
      blk(parent, [0.06, 0.06, 0.66], dark, [0, 0.02, 0.6], [0, 0, 0], 0);
      blk(parent, [0.09, 0.08, 0.08], gun, [0, 0.02, 0.95], [0, 0, 0], 0);
      // Scope: tube, bells and lens.
      blk(parent, [0.12, 0.12, 0.44], dark, [0, 0.18, -0.04], [0, 0, 0], B);
      blk(parent, [0.16, 0.16, 0.08], dark, [0, 0.18, 0.2], [0, 0, 0], 0);
      blk(parent, [0.1, 0.1, 0.03], lens, [0, 0.18, 0.25], [0, 0, 0], 0);
      blk(parent, [0.1, 0.2, 0.11], dark, [0, -0.19, -0.2], [0.1, 0, 0], 0);
      return { grip: { fore: [0, -0.06, 0.3], rear: [0, -0.1, -0.36] } };
    case 'mg':
      blk(parent, [0.2, 0.28, 0.3], dark, [0, -0.02, -0.56], [0, 0, 0], B);
      blk(parent, [0.28, 0.3, 0.8], gun, [0, 0, 0], [0, 0, 0], B);
      blk(parent, [0.18, 0.18, 0.32], dark, [0, 0.0, 0.58], [0, 0, 0], B);
      blk(parent, [0.08, 0.08, 0.28], dark, [0, 0.02, 0.86], [0, 0, 0], 0);
      blk(parent, [0.06, 0.1, 0.34], dark, [0, 0.2, 0.05], [0, 0, 0], 0);
      // Ammo drum under the receiver with a belt running up into it.
      blk(parent, [0.34, 0.28, 0.28], dark, [0, -0.28, -0.05], [0, 0, 0], B);
      blk(parent, [0.07, 0.07, 0.3], toy(accent, 0.25), [0.14, -0.14, 0.12], [0.3, 0, 0.35], 0);
      return { grip: { fore: [0, -0.1, 0.38], rear: [0, -0.14, -0.34] } };
    case 'smg':
      blk(parent, [0.17, 0.22, 0.5], gun, [0, 0, 0], [0, 0, 0], B);
      blk(parent, [0.11, 0.18, 0.28], dark, [0, -0.01, -0.36], [0, 0, 0], 0);
      blk(parent, [0.1, 0.1, 0.3], dark, [0, 0.03, 0.4], [0, 0, 0], 0);
      blk(parent, [0.09, 0.28, 0.12], dark, [0, -0.21, 0.04], [0.1, 0, 0], B);
      blk(parent, [0.18, 0.04, 0.32], toy(accent), [0, 0.12, 0.0], [0, 0, 0], 0);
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

const HIP_Y = 0.92;

/**
 * Steel pot helmet over a gas mask. The brim overhangs two round recessed lenses set in dark rims, a snout
 * with a filter canister sits between them; straps run down the cheeks and a comms box sits on one side.
 */
function buildHead(
  head: THREE.Group,
  cls: SquadClass,
  variant: SquadVariant,
  L: Look,
  lensMat: THREE.Material,
): void {
  const steel = toy(L.helm, 0, 0.42, 0.25);
  const rubber = toy(MASK, 0, 0.7);
  const dark = toy(L.dark);
  const can = toy(0x7d8588, 0, 0.4, 0.4);
  const marks = cls === 'marksman' && variant === 'base';
  const heavy = cls === 'heavy';
  const h = joint(head);
  h.scale.setScalar(L.headK * 0.86);
  // Tilted forward a touch, like a trooper looking down his sights.
  const helm = joint(h, [0, 0, 0], [0.02, 0, 0]);

  // Mask: a V-shaped respirator plate (wide at the eyes, narrowing to the jaw) that juts out past the helmet,
  // with two round lenses in dark rims, tipped up a little so the high camera sees them.
  hull(h, [0.22, 0.2], [0.4, 0.3], 0.25, rubber, [0, 0.145, 0.02], [0, 0, 0], [0, 0.01]);
  const tip = -0.32;
  for (const s of [1, -1]) {
    const rim = ring(h, 0.108, 0.072, 0.06, 8, dark, [s * 0.1, 0.175, 0.15]);
    rim.rotation.x = tip;
    const lens = prism(
      h,
      0.076,
      0.076,
      0.02,
      8,
      lensMat,
      [s * 0.1, 0.175 + 0.0, 0.158],
      [Math.PI / 2 + tip, 0, 0],
    );
    lens.position.y += Math.sin(-tip) * 0.0;
  }
  // Snout and filter canister(s).
  hull(h, [0.14, 0.1], [0.2, 0.12], 0.1, rubber, [0, 0.07, 0.19], [Math.PI / 2, 0, 0]);
  if (heavy) {
    for (const s of [1, -1])
      prism(h, 0.065, 0.065, 0.12, 8, can, [s * 0.15, 0.07, 0.2], [Math.PI / 2, 0, 0]);
  } else {
    prism(h, 0.075, 0.075, 0.13, 8, can, [0, 0.07, 0.29], [Math.PI / 2, 0, 0]);
  }

  // Helmet: faceted dome set back over the mask, a slim brim, comb. (Marksman wears a hood over the dome.)
  const domeMat = marks ? toy(L.coat, 0, 0.85) : steel;
  prism(helm, 0.285, 0.2, 0.22, 8, domeMat, [0, 0.4, -0.065], [0, 0, 0], 0.88);
  prism(helm, 0.3, 0.295, 0.04, 8, steel, [0, 0.3, -0.06], [0, 0, 0], 0.95);
  if (variant === 'engineer')
    prism(helm, 0.274, 0.262, 0.05, 8, toy(L.accent, 0, 0.6), [0, 0.335, -0.065], [0, 0, 0], 0.88);
  if (marks) {
    // Hood drape down the back and cowl over the shoulders.
    hull(
      helm,
      [0.5, 0.3],
      [0.4, 0.26],
      0.36,
      toy(L.coat, 0, 0.85),
      [0, 0.2, -0.2],
      [0.08, 0, 0],
      [0, 0.04],
    );
  }
  // Cheek straps and a side comms box / lamp.
  for (const s of [1, -1]) blk(h, [0.03, 0.22, 0.05], dark, [s * 0.215, 0.17, 0.05], [0, 0, 0], 0);
  blk(helm, [0.08, 0.13, 0.17], dark, [0.32, 0.38, -0.02], [0, 0, 0], 0.012);
}

export function buildSoldier(cls: SquadClass, variant: SquadVariant = 'base'): Soldier {
  const L: Look = { ...LOOKS[cls], ...VARIANT[variant] };
  const coat = toy(L.coat, 0, 0.82);
  const trou = toy(L.trou, 0, 0.8);
  const plate = toy(L.plate, 0, 0.5, 0.15);
  const dark = toy(L.dark);
  const strap = toy(WRAP, 0, 0.85);
  const acc = toy(L.accent);
  const glove = toy(GLOVE);
  const boot = toy(BOOT, 0, 0.75);
  const root = new THREE.Group();
  const body = joint(root);
  const [tw, th, td] = L.torso;
  const heavy = cls === 'heavy';
  const medic = cls === 'medic';
  const marks = cls === 'marksman' && variant === 'base';
  const engineer = variant === 'engineer';
  const scout = variant === 'scout';

  // Legs: tapered trousers, knee and shin plates, boot, plus coat panels that swing with the thigh.
  const lw = L.legW;
  const ld = lw + 0.03;
  const mkLeg = (side: 1 | -1): THREE.Group => {
    const j = joint(body, [side * (lw / 2 + 0.025), HIP_Y, 0]);
    hull(j, [lw - 0.03, ld - 0.04], [lw + 0.01, ld], 0.76, trou, [0, -0.36, 0]);
    blk(j, [lw + 0.04, 0.13, 0.07], plate, [0, -0.4, ld / 2 + 0.035], [0.12, 0, 0], B);
    hull(j, [lw - 0.05, 0.04], [lw - 0.02, 0.05], 0.28, plate, [0, -0.6, ld / 2 + 0.03]);
    hull(
      j,
      [lw + 0.03, 0.36],
      [lw + 0.02, 0.28],
      0.18,
      boot,
      [0, -0.83, 0.06],
      [0, 0, 0],
      [0, -0.03],
    );
    if (L.coatLen === 'long') {
      // Duster: a flared back panel and a wide outer front flap per leg, hem below the knee.
      hull(j, [lw + 0.09, 0.04], [lw + 0.0, 0.05], 0.7, coat, [
        side * 0.01,
        -0.3,
        -(ld / 2 + 0.03 + (side > 0 ? 0 : 0.008)),
      ]);
      hull(
        j,
        [0.15, 0.035],
        [0.12, 0.04],
        0.66,
        coat,
        [side * (lw / 2 - 0.005), -0.28, ld / 2 + 0.03],
        [0, side * -0.3, 0],
      );
    } else if (L.coatLen === 'short') {
      hull(j, [lw + 0.04, 0.04], [lw, 0.05], 0.3, coat, [side * 0.005, -0.1, -(ld / 2 + 0.03)]);
      hull(
        j,
        [0.1, 0.035],
        [0.09, 0.04],
        0.28,
        coat,
        [side * (lw / 2 + 0.005), -0.1, ld / 2 + 0.03],
        [0, side * -0.3, 0],
      );
    } else {
      // Heavy: no coat; a tasset on the front of each thigh and a plate on the outer thigh.
      blk(j, [lw + 0.03, 0.26, 0.06], plate, [0, -0.17, ld / 2 + 0.035], [0.06, 0, 0], B);
      blk(j, [0.06, 0.3, ld + 0.02], plate, [side * (lw / 2 + 0.035), -0.17, 0], [0, 0, 0], B);
    }
    return j;
  };
  const legL = mkLeg(1);
  const legR = mkLeg(-1);

  // Torso: coat body, flared waist skirt, belt, plates, collar, bandolier.
  const torso = joint(body, [0, HIP_Y - 0.02, 0]);
  blk(torso, [tw, th, td], coat, [0, th / 2, 0], [0, 0, 0], B);
  hull(torso, [tw + 0.07, td + 0.07], [tw + 0.01, td + 0.01], 0.14, coat, [0, 0.04, 0]);
  blk(torso, [tw + 0.04, 0.07, td + 0.05], strap, [0, 0.14, 0], [0, 0, 0], 0.012);
  for (const s of [1, -1])
    blk(torso, [0.1, 0.11, 0.07], dark, [s * (tw / 2 - 0.06), 0.15, td / 2 + 0.05], [0, 0, 0], 0);
  // Chest plate (trapezoid, wider at the top) over a smaller ab plate.
  hull(torso, [tw * 0.6, 0.08], [tw * 0.92, 0.1], 0.27, plate, [0, th - 0.2, td / 2 + 0.045]);
  blk(torso, [tw * 0.42, 0.1, 0.05], plate, [0, 0.25, td / 2 + 0.03], [0, 0, 0], B);
  hull(
    torso,
    [tw * 0.62, td * 0.92],
    [tw * 0.82, td * 1.04],
    0.13,
    coat,
    [0, th + 0.04, 0],
    [0, 0, 0],
    [0, -0.01],
  );
  // Bandolier across the chest with a mag pouch.
  blk(torso, [0.065, 0.56, 0.025], strap, [0.02, th * 0.55, td / 2 + 0.105], [0, 0, 0.55], 0);
  if (medic) {
    // Green cross on the chest plate.
    blk(torso, [0.16, 0.045, 0.02], acc, [0.09, th - 0.17, td / 2 + 0.1], [0, 0, 0], 0);
    blk(torso, [0.045, 0.16, 0.02], acc, [0.09, th - 0.17, td / 2 + 0.1], [0, 0, 0], 0);
  }

  // Pauldrons: a domed top plate (class stripe) plus a lower plate on the heavy and the rifleman.
  for (const s of [1, -1]) {
    const px = s * (tw / 2 + 0.07);
    const k = heavy ? 1.2 : 1;
    hull(
      torso,
      [0.26 * k, 0.32 * k],
      [0.2 * k, 0.26 * k],
      0.07,
      plate,
      [px, th + 0.0, 0],
      [0, 0, -s * 0.14],
    );
    blk(torso, [0.05, 0.02, 0.16 * k], acc, [px - s * 0.005, th + 0.04, 0], [0, 0, -s * 0.14], 0);
    if (heavy)
      blk(
        torso,
        [0.24 * k, 0.07, 0.32 * k],
        toy(L.helm, 0, 0.5, 0.15),
        [px + s * 0.03, th - 0.07, 0],
        [0, 0, -s * 0.34],
        B,
      );
  }

  // Head and helmet.
  const head = joint(torso, [0, th + 0.06, 0]);
  buildHead(head, cls, variant, L, toy(L.accent, 1.1));

  // Back kit.
  const pk = torso;
  const backZ = -(td / 2);
  if (marks) {
    hull(pk, [tw + 0.1, 0.04], [tw, 0.05], 0.7, coat, [0, th * 0.5, backZ - 0.04], [0.05, 0, 0]);
    blk(pk, [0.2, 0.3, 0.12], dark, [0, th * 0.5, backZ - 0.12], [0, 0, 0], B);
  } else if (scout) {
    blk(pk, [0.32, 0.3, 0.14], dark, [0, th * 0.45, backZ - 0.08], [0, 0, 0], B);
    // Scarf: collar ring plus a tail hanging down the back.
    hull(pk, [tw * 0.66, td * 0.98], [tw * 0.84, td * 1.08], 0.1, toy(0x2d96a8, 0, 0.85), [
      0,
      th + 0.08,
      0,
    ]);
    hull(
      pk,
      [0.12, 0.04],
      [0.14, 0.04],
      0.4,
      toy(0x2d96a8, 0, 0.85),
      [0.1, th * 0.5, backZ - 0.05],
      [0.04, 0, 0.05],
    );
  } else if (medic) {
    blk(pk, [0.46, 0.44, 0.2], toy(0xa9ada3), [0, th * 0.5, backZ - 0.1], [0, 0, 0], B);
    blk(pk, [0.2, 0.05, 0.02], acc, [0, th * 0.5, backZ - 0.21], [0, 0, 0], 0);
    blk(pk, [0.05, 0.2, 0.02], acc, [0, th * 0.5, backZ - 0.21], [0, 0, 0], 0);
    blk(pk, [0.46, 0.07, 0.21], acc, [0, th * 0.5 + 0.2, backZ - 0.1], [0, 0, 0], 0);
  } else if (heavy) {
    blk(pk, [0.58, 0.46, 0.22], dark, [0, th * 0.5, backZ - 0.11], [0, 0, 0], B);
    blk(pk, [0.34, 0.14, 0.2], plate, [0, th * 0.5 + 0.3, backZ - 0.1], [0, 0, 0], B);
    blk(pk, [0.18, 0.3, 0.05], acc, [0, th * 0.4, backZ - 0.24], [0, 0, 0], 0);
  } else {
    blk(pk, [0.4, 0.36, 0.17], dark, [0, th * 0.5, backZ - 0.085], [0, 0, 0], B);
    if (engineer) {
      blk(
        pk,
        [0.42, 0.18, 0.22],
        toy(0xb5561a, 0, 0.6),
        [0, th * 0.5 - 0.26, backZ - 0.11],
        [0, 0, 0],
        B,
      );
      blk(
        pk,
        [0.05, 0.62, 0.05],
        toy(0x8d9096, 0, 0.4, 0.6),
        [0.17, th * 0.5 + 0.1, backZ - 0.2],
        [0, 0, 0.1],
        0,
      );
      blk(
        pk,
        [0.15, 0.07, 0.05],
        toy(0x8d9096, 0, 0.4, 0.6),
        [0.2, th * 0.5 + 0.42, backZ - 0.2],
        [0, 0, 0.1],
        0,
      );
    } else {
      prism(
        pk,
        0.075,
        0.075,
        0.42,
        8,
        toy(0x6b6a4c, 0, 0.85),
        [0, th * 0.5 + 0.25, backZ - 0.09],
        [0, 0, Math.PI / 2],
      );
    }
  }

  // Arms: sleeve, leather forearm wrap, plate cuff, glove; all stretch with the reach.
  const armLen = 0.58;
  const aw = L.armW;
  const mkArm = (side: 1 | -1): Arm => {
    const j = joint(torso, [side * (tw / 2 + aw / 2 + 0.01), th - 0.1, 0]);
    const mesh = blk(j, [aw, armLen, aw + 0.03], coat, [0, -armLen / 2, 0], [0, 0, 0], B);
    const parts: ArmPart[] = [];
    const add = (o: THREE.Object3D, f: number): void => {
      parts.push({ m: o, f });
    };
    add(blk(j, [aw + 0.03, 0.14, aw + 0.06], strap, [0, 0, 0], [0, 0, 0], 0.012), 0.68);
    add(blk(j, [aw + 0.02, 0.17, aw + 0.05], glove, [0, 0, 0.01], [0, 0, 0], 0.02), 1);
    if (medic && side === 1)
      add(blk(j, [aw + 0.04, 0.09, aw + 0.07], acc, [0, 0, 0], [0, 0, 0], 0.012), 0.3);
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
    gun.position.set(cls === 'long' ? 0.8 : 1.0, 0, -0.8);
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
    gun.position.set(-0.05, 0.26, 0.18 * wide);
    gun.rotation.set(0.42, 0.0, 0);
  } else {
    // Shouldered, hunched over the sights.
    legL.rotation.set(-0.42, 0, 0.1);
    legR.rotation.set(0.34, 0, -0.1);
    torso.rotation.set(0.12, -0.32, 0);
    head.rotation.set(0.0, 0.32, 0);
    gun.position.set(-0.08, 0.42, 0.14 * wide);
    gun.rotation.set(-0.02, 0.1, 0);
  }
  torso.updateMatrixWorld(true);
  const toTorso = (v: V3): THREE.Vector3 =>
    torso.worldToLocal(gun.localToWorld(new THREE.Vector3(...v)));
  reach(s.arms[0], toTorso(s.grips.fore));
  reach(s.arms[1], toTorso(s.grips.rear));
}
