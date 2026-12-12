/**
 * One squad soldier as a collectible minifigure: a big rounded helmet with a recessed visor, a chunky
 * chest plate, domed pauldrons, one molded armour piece per leg, a pack and an oversized weapon. About
 * 24 parts, all smooth and soft-edged; stripes and emblems are printed flush on the plates, never built.
 * Hands are placed on the weapon grips by stretching the sleeves (no IK).
 */
import * as THREE from 'three';
import {
  blk,
  blockGeo,
  frameGeo,
  fuse,
  joint,
  localBox,
  mold,
  ovoidGeo,
  print,
  toy,
  type V3,
} from '../toy';

export type SquadClass = 'rifleman' | 'marksman' | 'heavy' | 'medic';
export type SquadVariant = 'base' | 'engineer' | 'scout';
export type UnitPose = 'idle' | 'aim' | 'downed';

interface Look {
  /** Armour plates (chest, thighs, shins). */
  main: number;
  /** Helmet shell and pauldrons. */
  helm: number;
  /** Visor frame, crest, pack. */
  trim: number;
  /** Undersuit showing at hips, sleeves and neck. */
  under: number;
  accent: number;
  torso: V3;
  /** Uniform helmet scale (the helmet is modelled 0.64 x 0.54 x 0.62). */
  headK: number;
  legW: number;
  armW: number;
  /** Pauldron scale. */
  pk: number;
  weapon: 'rifle' | 'long' | 'mg' | 'smg' | 'carbine';
}

const LOOKS: Record<SquadClass, Look> = {
  rifleman: {
    main: 0x5f6a45,
    helm: 0x6b7650,
    trim: 0x414a33,
    under: 0x2e3427,
    accent: 0xe8a82c,
    torso: [0.78, 0.58, 0.5],
    headK: 1,
    legW: 0.27,
    armW: 0.22,
    pk: 1,
    weapon: 'rifle',
  },
  marksman: {
    main: 0x55616c,
    helm: 0x626f7b,
    trim: 0x3d4955,
    under: 0x272d34,
    accent: 0x4fd2e4,
    torso: [0.72, 0.58, 0.46],
    headK: 0.98,
    legW: 0.24,
    armW: 0.2,
    pk: 0.9,
    weapon: 'long',
  },
  heavy: {
    main: 0xa08c5a,
    helm: 0xad9962,
    trim: 0x5e5233,
    under: 0x40392a,
    accent: 0xe0452c,
    torso: [1.0, 0.62, 0.6],
    headK: 1.05,
    legW: 0.33,
    armW: 0.27,
    pk: 1.4,
    weapon: 'mg',
  },
  medic: {
    main: 0xb4b6ae,
    helm: 0xc6c8c0,
    trim: 0x8c918f,
    under: 0x5a5f5e,
    accent: 0x3cc46c,
    torso: [0.76, 0.56, 0.48],
    headK: 1,
    legW: 0.26,
    armW: 0.21,
    pk: 1,
    weapon: 'smg',
  },
};

const GLOVE = 0x2b2d30;
const BOOT = 0x26231f;
const GUN = 0x5a6068;
const GUN_DARK = 0x30353b;
const SMOKE = 0x1a2630;

interface Gun {
  grip: { fore: V3; rear: V3 };
}

/** The oversized chunky weapon: three to four smooth parts. */
function buildGun(parent: THREE.Object3D, w: Look['weapon'], accent: number): Gun {
  const steel = toy(GUN, 0, 0.5, 0);
  const dark = toy(GUN_DARK, 0, 0.5, 0);
  const lens = toy(accent, 0.9);
  const lensPanel = (z: number, y: number, wd: number): void => {
    print(parent, lens, [wd, 0.05, 0.012], [0, y, z], [0, 0, 0]);
  };
  switch (w) {
    case 'rifle':
      blk(parent, [0.28, 0.34, 0.76], steel, [0, 0, 0], [0, 0, 0], 0.35);
      blk(parent, [0.19, 0.2, 0.44], dark, [0, 0.02, 0.54], [0, 0, 0], 0.4);
      blk(parent, [0.22, 0.34, 0.32], dark, [0, -0.02, -0.5], [0, 0, 0], 0.35);
      blk(parent, [0.2, 0.17, 0.3], dark, [0, 0.25, 0.02], [0, 0, 0], 0.4);
      lensPanel(0.162, 0.25, 0.12);
      return { grip: { fore: [0, -0.06, 0.44], rear: [0, -0.1, -0.22] } };
    case 'carbine':
      blk(parent, [0.24, 0.3, 0.6], steel, [0, 0, 0], [0, 0, 0], 0.35);
      blk(parent, [0.15, 0.16, 0.42], dark, [0, 0.02, 0.48], [0, 0, 0], 0.4);
      blk(parent, [0.19, 0.3, 0.26], dark, [0, -0.02, -0.4], [0, 0, 0], 0.35);
      blk(parent, [0.17, 0.15, 0.26], dark, [0, 0.22, 0.0], [0, 0, 0], 0.4);
      lensPanel(0.132, 0.22, 0.1);
      return { grip: { fore: [0, -0.06, 0.34], rear: [0, -0.1, -0.2] } };
    case 'long':
      blk(parent, [0.24, 0.3, 0.72], steel, [0, 0, -0.04], [0, 0, 0], 0.35);
      blk(parent, [0.14, 0.15, 0.5], dark, [0, 0.02, 0.56], [0, 0, 0], 0.45);
      blk(parent, [0.2, 0.34, 0.3], dark, [0, -0.02, -0.5], [0, 0, 0], 0.35);
      mold(
        parent,
        fuse([
          { geo: blockGeo(0.16, 0.16, 0.56, 0.45) },
          { geo: ovoidGeo(0.22, 0.22, 0.14, 3), p: [0, 0, 0.3] },
        ]),
        dark,
        [0, 0.27, 0.02],
      );
      lensPanel(0.4, 0.27, 0.1);
      return { grip: { fore: [0, -0.06, 0.34], rear: [0, -0.1, -0.34] } };
    case 'mg':
      blk(parent, [0.38, 0.4, 0.8], steel, [0, 0, 0], [0, 0, 0], 0.35);
      blk(parent, [0.26, 0.26, 0.36], dark, [0, 0.02, 0.58], [0, 0, 0], 0.4);
      blk(parent, [0.42, 0.34, 0.4], dark, [0, -0.35, -0.04], [0, 0, 0], 0.3);
      blk(parent, [0.24, 0.28, 0.32], dark, [0, 0.02, -0.56], [0, 0, 0], 0.35);
      lensPanel(-0.0, 0.206, 0.16);
      return { grip: { fore: [0, -0.1, 0.4], rear: [0, -0.14, -0.34] } };
    case 'smg':
      blk(parent, [0.28, 0.32, 0.6], steel, [0, 0, 0], [0, 0, 0], 0.35);
      blk(parent, [0.17, 0.18, 0.4], dark, [0, 0.02, 0.48], [0, 0, 0], 0.4);
      blk(parent, [0.16, 0.3, 0.2], dark, [0, -0.22, -0.02], [0.1, 0, 0], 0.4);
      blk(parent, [0.2, 0.3, 0.26], dark, [0, -0.01, -0.42], [0, 0, 0], 0.35);
      lensPanel(0.0, 0.166, 0.16);
      return { grip: { fore: [0, -0.06, 0.3], rear: [0, -0.1, -0.2] } };
  }
}

interface Arm {
  j: THREE.Group;
  sleeve: THREE.Mesh;
  mitt: THREE.Mesh;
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
}

const HIP_Y = 0.62;

/** Helmet: a rounded shell with a brow overhang and a molded face frame around a recessed smoked visor. */
function buildHelmet(head: THREE.Group, cls: SquadClass, variant: SquadVariant, L: Look): void {
  const h = joint(head);
  h.scale.setScalar(L.headK);
  const shell = toy(L.helm, 0, 0.48);
  const trim = toy(L.trim, 0, 0.5);
  const glass = toy(SMOKE, 0, 0.08, 0.7);
  const glint = toy(L.accent, 1.2);
  const wide = cls === 'heavy' ? 1.06 : 1;
  // Shell: squarish molded dome; the front sits back so the frame stands proud of it.
  mold(
    h,
    ovoidGeo(0.66 * wide, 0.56, 0.56, cls === 'medic' ? 3 : 4, 16, 10),
    shell,
    [0, 0.26, -0.05],
  );
  // Face frame, brow and cheek flares fused into one molded piece around a slot window; tipped forward
  // so the brow shades the glass.
  const rim = fuse([
    {
      geo: frameGeo(
        0.64 * wide,
        0.4,
        0.13,
        { w: 0.46 * wide, h: 0.15, y: 0.0, chamfer: 0.55 },
        0.1,
        0.03,
      ),
      p: [0, 0, 0],
    },
    { geo: ovoidGeo(0.68 * wide, 0.12, 0.26, 3, 12, 6), p: [0, 0.2, 0.0] },
    { geo: ovoidGeo(0.1, 0.26, 0.28, 3, 8, 6), p: [0.33 * wide, -0.02, -0.08] },
    { geo: ovoidGeo(0.1, 0.26, 0.28, 3, 8, 6), p: [-0.33 * wide, -0.02, -0.08] },
    { geo: ovoidGeo(0.46 * wide, 0.12, 0.2, 3, 10, 6), p: [0, -0.2, 0.0] },
  ]);
  mold(h, rim, trim, [0, 0.27, 0.25], [0.09, 0, 0]);
  // Visor glass sits 0.06 behind the frame's front face; the glint is a printed strip on it.
  blk(h, [0.52 * wide, 0.19, 0.04], glass, [0, 0.27, 0.235], [0.09, 0, 0], 0.4);
  print(h, glint, [0.3 * wide, 0.022, 0.01], [0, 0.235, 0.262], [0.09, 0, 0]);
  if (cls === 'marksman') return;
  // Crest ridge on top (the medic gets a printed cross instead).
  if (cls === 'medic') {
    const g = toy(L.accent);
    print(h, g, [0.22, 0.012, 0.06], [0, 0.545, -0.05]);
    print(h, g, [0.06, 0.012, 0.22], [0, 0.545, -0.05]);
  } else mold(h, ovoidGeo(0.16 * wide, 0.13, 0.5, 3, 10, 6), trim, [0, 0.52, -0.07]);
  void variant;
}

export function buildSoldier(cls: SquadClass, variant: SquadVariant = 'base'): Soldier {
  const L0 = LOOKS[cls];
  const L: Look = { ...L0 };
  if (variant === 'scout') {
    L.main = 0x73818e;
    L.helm = 0x82909c;
    L.trim = 0x3b444d;
    L.weapon = 'carbine';
    L.torso = [0.68, 0.56, 0.44];
    L.legW = 0.23;
    L.armW = 0.19;
    L.pk = 0.8;
  }
  if (variant === 'engineer') L.accent = 0xee7a2a;
  const main = toy(L.main);
  const helm = toy(L.helm, 0, 0.48);
  const trim = toy(L.trim);
  const under = toy(L.under);
  const acc = toy(L.accent);
  const glove = toy(GLOVE);
  const boot = toy(BOOT, 0, 0.6);
  const root = new THREE.Group();
  const body = joint(root);
  const [tw, th, td] = L.torso;
  const heavy = cls === 'heavy';
  const medic = cls === 'medic';
  const marks = cls === 'marksman';

  // Legs: undersuit column, one fused armour piece (thigh plate, knee pad, shin guard), boot.
  const lw = L.legW;
  const mkLeg = (side: 1 | -1): THREE.Group => {
    const j = joint(body, [side * (lw / 2 + 0.025), HIP_Y, 0]);
    blk(j, [lw, 0.58, lw + 0.03], under, [0, -0.29, 0], [0, 0, 0], 0.3);
    mold(
      j,
      fuse([
        { geo: blockGeo(lw + 0.07, 0.5, lw + 0.08, 0.28), p: [0, -0.28, 0.0] },
        { geo: ovoidGeo(lw + 0.05, 0.19, 0.16, 2.6, 10, 6), p: [0, -0.3, lw / 2 + 0.05] },
      ]),
      main,
    );
    blk(j, [lw + 0.04, 0.17, lw + 0.2], boot, [0, -0.535, 0.06], [0, 0, 0], 0.35);
    return j;
  };
  const legL = mkLeg(1);
  const legR = mkLeg(-1);

  // Torso: undersuit core and one chest plate that wraps it; accent stripes printed on the plate.
  const torso = joint(body, [0, HIP_Y - 0.03, 0]);
  blk(torso, [tw, th, td], under, [0, th / 2, 0], [0, 0, 0], 0.3);
  const cpH = th * 0.72;
  const cpD = td + 0.08;
  blk(torso, [tw + 0.07, cpH, cpD], main, [0, th - cpH / 2 + 0.03, 0], [0, 0, 0], 0.22, 2);
  const fz = cpD / 2 + 0.004;
  const cy = th - cpH / 2 + 0.03;
  const seam = toy(L.trim);
  print(torso, seam, [0.012, cpH * 0.9, 0.012], [0, cy, fz - 0.002]);
  if (medic) {
    print(torso, acc, [0.3, 0.085, 0.012], [0, cy + 0.02, fz]);
    print(torso, acc, [0.085, 0.3, 0.012], [0, cy + 0.02, fz]);
  } else {
    print(torso, acc, [tw * 0.5, 0.04, 0.012], [0, cy - 0.01, fz]);
    print(torso, acc, [tw * 0.3, 0.04, 0.012], [0, cy + 0.08, fz]);
  }

  // Pauldrons: big domed caps; a printed accent block on top of each.
  for (const s of [1, -1] as const) {
    const sh = joint(torso, [s * (tw / 2 + 0.06), th - 0.03, 0], [0, 0, s * -0.22]);
    const pw = 0.4 * L.pk;
    const ph = 0.26 * (heavy ? 1.1 : 1);
    mold(sh, ovoidGeo(pw, ph, 0.46 * L.pk, 3.8, 12, 8), helm);
    print(sh, acc, [pw * 0.36, 0.012, 0.22 * L.pk], [0, ph / 2 - 0.004, 0.0]);
  }

  // Head and helmet.
  const head = joint(torso, [0, th - 0.02, 0]);
  buildHelmet(head, cls, variant, L);

  // Back: pack (and a hood, scarf or toolbox per class).
  const backZ = -(td / 2);
  if (marks && variant === 'base') {
    // Hooded cowl round the neck and down the back, plus a slim pack.
    mold(
      torso,
      fuse([
        { geo: ovoidGeo(tw + 0.2, 0.3, td + 0.2, 2.8, 12, 8), p: [0, 0, 0.0] },
        { geo: ovoidGeo(0.68, 0.5, 0.34, 3, 12, 8), p: [0, 0.2, -0.3] },
      ]),
      trim,
      [0, th + 0.01, 0],
    );
    blk(torso, [0.38, 0.42, 0.2], trim, [0, th * 0.45, backZ - 0.1], [0, 0, 0], 0.3);
  } else if (marks) {
    // Scout: one smooth scarf ring with a tail hanging down the back, and a small pack.
    mold(
      torso,
      fuse([
        { geo: ovoidGeo(tw + 0.1, 0.17, td + 0.14, 2.6, 12, 6), p: [0, 0, 0] },
        { geo: ovoidGeo(0.18, 0.54, 0.06, 2.6, 8, 6), p: [0.16, -0.3, -0.3], r: [-0.08, 0, 0.05] },
      ]),
      acc,
      [0, th + 0.02, 0],
    );
    blk(torso, [0.36, 0.36, 0.2], trim, [0, th * 0.45, backZ - 0.1], [0, 0, 0], 0.3);
  } else if (medic) {
    mold(torso, ovoidGeo(0.6, 0.5, 0.3, 2.8, 12, 8), main, [0, th * 0.52, backZ - 0.13]);
    print(torso, acc, [0.26, 0.07, 0.012], [0, th * 0.52, backZ - 0.28]);
    print(torso, acc, [0.07, 0.26, 0.012], [0, th * 0.52, backZ - 0.28]);
  } else if (heavy) {
    blk(torso, [0.74, 0.52, 0.3], trim, [0, th * 0.5, backZ - 0.14], [0, 0, 0], 0.25);
    print(torso, acc, [0.3, 0.06, 0.012], [0, th * 0.5, backZ - 0.294]);
  } else if (variant === 'engineer') {
    // Toolbox pack in hazard orange with a big wrench in steel, one molded piece.
    blk(torso, [0.62, 0.44, 0.28], acc, [0, th * 0.5, backZ - 0.13], [0, 0, 0], 0.25);
    const steel = toy(0x9aa0a6, 0, 0.35, 0.5);
    mold(
      torso,
      fuse([
        { geo: blockGeo(0.09, 0.62, 0.07, 0.4) },
        { geo: ovoidGeo(0.24, 0.2, 0.07, 2.6, 10, 6), p: [0, 0.34, 0] },
      ]),
      steel,
      [0.16, th * 0.62, backZ - 0.31],
      [0, 0, 0.22],
    );
  } else {
    blk(torso, [0.52, 0.46, 0.26], trim, [0, th * 0.5, backZ - 0.12], [0, 0, 0], 0.28);
  }

  // Arms: undersuit sleeve and a rounded mitt; the sleeve stretches to reach the weapon.
  const armLen = 0.52;
  const aw = L.armW;
  const mkArm = (side: 1 | -1): Arm => {
    const j = joint(torso, [side * (tw / 2 + aw / 2 - 0.0), th - 0.1, 0]);
    const sleeve = blk(j, [aw, armLen, aw + 0.03], main, [0, -armLen / 2, 0], [0, 0, 0], 0.35);
    const mitt = mold(j, ovoidGeo(aw + 0.06, 0.2, aw + 0.08, 2.8, 10, 6), glove, [0, -armLen, 0.0]);
    return { j, sleeve, mitt, len: armLen, side };
  };
  const arms: [Arm, Arm] = [mkArm(1), mkArm(-1)];

  const gun = joint(torso);
  const grips = buildGun(gun, L.weapon, L.accent).grip;
  const s: Soldier = { root, look: L, body, torso, head, legL, legR, arms, gun, grips };
  for (const a of arms) setArm(a, 1);
  void medic;
  return s;
}

function setArm(a: Arm, k: number): void {
  a.sleeve.scale.y = k;
  a.sleeve.position.y = (-a.len * k) / 2;
  a.mitt.position.y = -a.len * k;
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
  torso.position.set(0, HIP_Y - 0.03, 0);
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
    gun.position.set(cls === 'long' ? 0.75 : 0.9, 0, -0.7);
    const floor = localBox(s.root, body).min.y;
    gun.position.y += floor - localBox(s.root, gun).min.y;
    return;
  }

  const wide = 1;
  if (p === 'idle') {
    // Weapon at low ready, weight on the back foot, leaning in.
    legL.rotation.set(-0.16, 0, 0.04);
    legR.rotation.set(0.14, 0, -0.04);
    torso.rotation.set(0.1, 0.08, 0);
    head.rotation.set(-0.05, -0.12, 0);
    gun.position.set(-0.04, 0.34, 0.42 * wide);
    gun.rotation.set(0.5, 0.0, 0);
  } else {
    // Shouldered, hunched over the sights.
    legL.rotation.set(-0.42, 0, 0.1);
    legR.rotation.set(0.34, 0, -0.1);
    torso.rotation.set(0.12, -0.32, 0);
    head.rotation.set(0.0, 0.32, 0);
    gun.position.set(-0.06, 0.5, 0.34 * wide);
    gun.rotation.set(-0.02, 0.1, 0);
  }
  torso.updateMatrixWorld(true);
  const toTorso = (v: V3): THREE.Vector3 =>
    torso.worldToLocal(gun.localToWorld(new THREE.Vector3(...v)));
  reach(s.arms[0], toTorso(s.grips.fore));
  reach(s.arms[1], toTorso(s.grips.rear));
}
