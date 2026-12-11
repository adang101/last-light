/**
 * The squad skeleton and its armoured parts. Every body part is a merged group of chamfered boxes
 * parented to a joint; joints are hidden by overlapping armour (pauldrons, knee pads, gauntlets, boots).
 * Units face +z and stand on y = 0. Metres; the wrapper scales to game size.
 */
import * as THREE from 'three';
import { Part } from './geo';
import { classMats, sharedMats, type ClassMats, type SharedMats, type SquadClass } from './mats';
import { buildWeapon, type Weapon } from './weapons';

type V3 = [number, number, number];

export const LEG = { thigh: 0.45, shin: 0.45, ankle: 0.12 };
export const ARM = { upper: 0.35, fore: 0.33 };
/** Arm length factor per class (heavy gets longer arms to reach the big gun). */
export const armScale = (k: number): number => Math.max(1, 1 + 0.55 * (k - 1));
export const HIP_Y = LEG.thigh + LEG.shin + LEG.ankle;

export interface Side {
  shoulder: THREE.Group;
  upper: THREE.Group;
  fore: THREE.Group;
  hand: THREE.Group;
  glove: THREE.Group;
  thigh: THREE.Group;
  shin: THREE.Group;
  foot: THREE.Group;
}

export interface Soldier {
  cls: SquadClass;
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  gun: THREE.Group;
  weapon: Weapon;
  /** Index 0 = character's left (+x), 1 = right (-x). */
  sides: [Side, Side];
  /** Class build factor (1 = rifleman), used by the poses. */
  bulk: number;
}

const BULK: Record<SquadClass, number> = { rifleman: 1, marksman: 0.9, heavy: 1.3, medic: 1.03 };

function joint(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** White plate with a green cross, facing +z at the origin. */
function cross(p: Part, s: SharedMats, at: V3, size: number, r: V3 = [0, 0, 0]): void {
  p.box(s.white, [size, size, 0.014], at, { c: 0.004 }, r);
  const f = new THREE.Euler(...r, 'YXZ');
  const off = new THREE.Vector3(0, 0, 0.009).applyEuler(f);
  const q: V3 = [at[0] + off.x, at[1] + off.y, at[2] + off.z];
  p.box(s.green, [size * 0.7, size * 0.22, 0.012], q, {}, r);
  p.box(s.green, [size * 0.22, size * 0.7, 0.012], q, {}, r);
}

export function buildSoldier(cls: SquadClass): Soldier {
  const cm = classMats(cls);
  const s = sharedMats();
  const k = BULK[cls];
  const root = new THREE.Group();
  const hips = joint(root, 0, HIP_Y, 0);
  const spine = joint(hips, 0, 0.1, 0);
  const neck = joint(spine, 0, 0.5, 0);
  const head = joint(neck, 0, 0, 0);
  const gun = joint(spine, 0, 0, 0);
  const weapon = buildWeapon(cls, cm);
  gun.add(weapon.group);

  buildHips(hips, cm, s, cls);
  buildTorso(spine, cm, s, cls, k);
  head.add(buildHelmet(cls, cm, s));
  head.scale.setScalar(cls === 'heavy' ? 1.2 : 1.1);

  const sides = [1, -1].map((sd) => buildSide(hips, spine, cm, s, cls, sd, k)) as [Side, Side];
  return { cls, root, hips, spine, neck, head, gun, weapon, sides, bulk: k };
}

// ---------------------------------------------------------------------------------------------

function buildHips(hips: THREE.Group, cm: ClassMats, s: SharedMats, cls: SquadClass): void {
  const p = new Part();
  p.box(cm.fabricDark, [0.4, 0.2, 0.27], [0, 0.0, 0], { c: 0.03 });
  p.box(s.webbing, [0.44, 0.075, 0.3], [0, 0.07, 0], { c: 0.02 });
  p.box(s.gun, [0.06, 0.05, 0.02], [0, 0.07, 0.155], { c: 0.008 });
  p.box(cm.armourDark, [0.17, 0.15, 0.04], [0, -0.07, 0.15], { c: 0.014, bw: 0.7 }, [0.1, 0, 0]);
  p.box(cm.armourDark, [0.3, 0.12, 0.05], [0, -0.04, -0.15], { c: 0.014, bw: 0.8 });
  // Hip pouches: utility box on one side, magazine pouches / medic satchel on the other.
  p.box(s.webbing, [0.09, 0.14, 0.16], [0.24, -0.04, 0.02], { c: 0.02 });
  p.box(cm.fabricDark, [0.095, 0.05, 0.17], [0.24, 0.04, 0.02], { c: 0.012 });
  if (cls === 'medic') {
    p.box(cm.white, [0.1, 0.15, 0.18], [-0.25, -0.05, 0.02], { c: 0.025 });
    cross(p, s, [-0.305, -0.05, 0.02], 0.085, [0, -Math.PI / 2, 0]);
  } else {
    p.box(s.webbing, [0.09, 0.13, 0.15], [-0.24, -0.04, 0.0], { c: 0.02 });
    p.box(cm.accent, [0.094, 0.025, 0.152], [-0.24, 0.03, 0.0], { c: 0.004 });
  }
  hips.add(p.build());
}

function buildTorso(
  spine: THREE.Group,
  cm: ClassMats,
  s: SharedMats,
  cls: SquadClass,
  k: number,
): void {
  const p = new Part();
  const sf = 1 + 0.55 * (k - 1);
  const w = 0.46 * sf;
  // Undershirt + chest rig body.
  p.box(cm.fabric, [0.4, 0.2, 0.27], [0, 0.06, 0], { c: 0.03 });
  p.box(cm.fabric, [w + 0.04, 0.34, 0.3], [0, 0.31, 0], { c: 0.04, bw: 0.88 });
  // Cummerbund + magazine pouches.
  p.box(s.webbing, [0.45, 0.13, 0.33], [0, 0.1, 0], { c: 0.02 });
  for (const x of [-0.13, 0, 0.13]) {
    p.box(s.webbing, [0.1, 0.12, 0.07], [x, 0.1, 0.19], { c: 0.018 });
    p.box(cm.accent, [0.1, 0.02, 0.072], [x, 0.155, 0.19], { c: 0.004 });
  }
  // Front and back plates, with a raised centre keel.
  p.box(cm.armour, [w, 0.36, 0.1], [0, 0.34, 0.17], { c: 0.03, tw: 0.92, bw: 0.82 });
  p.box(cm.armourDark, [0.13, 0.28, 0.035], [0, 0.34, 0.225], { c: 0.014, bw: 0.8 });
  // Recessed side panels on the front plate and a stepped inset on the back plate.
  for (const sx of [-1, 1])
    p.box(cm.armourDark, [0.1, 0.22, 0.012], [sx * 0.15, 0.34, 0.222], { c: 0.004 });
  p.box(cm.armourDark, [w - 0.14, 0.26, 0.012], [0, 0.32, -0.222], { c: 0.004 });
  p.box(cm.accent, [0.05, 0.03, 0.01], [-0.12, 0.43, 0.222], { c: 0.003 });
  p.box(cm.armour, [w - 0.03, 0.38, 0.09], [0, 0.32, -0.17], { c: 0.03, tw: 0.92 });
  // Shoulder yoke and collar.
  p.box(cm.armourDark, [w + 0.1, 0.08, 0.32], [0, 0.5, 0], { c: 0.03, bw: 1.05 });
  p.box(cm.armourDark, [0.22, 0.09, 0.2], [0, 0.56, 0.01], { c: 0.03, tw: 0.8, td: 0.8 });
  // Radio/comms box on the chest strap.
  p.box(s.gunDark, [0.09, 0.1, 0.06], [0.16, 0.44, 0.235], { c: 0.014 });
  p.box(s.rubber, [0.012, 0.012, 0.18], [0.18, 0.5, 0.2], { c: 0.003 });
  buildPack(p, cm, s, cls);
  buildClassTorso(p, cm, s, cls);
  // Pauldrons: two stacked plates per shoulder, tilted out over the arm.
  for (const sd of [1, -1]) {
    const pw = cls === 'heavy' ? 1.25 : cls === 'marksman' ? 0.85 : 1;
    p.box(
      cm.armour,
      [0.22 * pw, 0.08, 0.28 * pw],
      [sd * (0.33 * sf + 0.01), 0.54, 0],
      { c: 0.03, tw: 0.82, td: 0.9 },
      [0, 0, -sd * 0.28],
    );
    p.box(
      cm.armourDark,
      [0.2 * pw, 0.06, 0.25 * pw],
      [sd * (0.37 * sf + 0.015), 0.47, 0],
      { c: 0.02, tw: 0.9 },
      [0, 0, -sd * 0.4],
    );
    p.box(
      cm.armourDark,
      [0.1 * pw, 0.012, 0.18 * pw],
      [sd * (0.33 * sf + 0.03), 0.575, 0],
      { c: 0.003 },
      [0, 0, -sd * 0.28],
    );
    p.box(
      cm.accent,
      [0.05 * pw, 0.014, 0.27 * pw],
      [sd * (0.3 * sf + 0.005), 0.592, 0],
      { c: 0.003 },
      [0, 0, -sd * 0.28],
    );
  }
  spine.add(p.build());
}

function buildPack(p: Part, cm: ClassMats, s: SharedMats, cls: SquadClass): void {
  switch (cls) {
    case 'heavy': {
      // Big ammo hopper pack with a drum and side tanks.
      p.box(cm.armourDark, [0.42, 0.44, 0.2], [0, 0.3, -0.33], { c: 0.035, tw: 0.92 });
      p.box(s.gunDark, [0.3, 0.12, 0.14], [0, 0.57, -0.33], { c: 0.025 });
      for (const sd of [-1, 1]) {
        p.box(cm.armour, [0.1, 0.32, 0.12], [sd * 0.25, 0.28, -0.3], { c: 0.025 });
        p.box(cm.accent, [0.102, 0.03, 0.124], [sd * 0.25, 0.4, -0.3], { c: 0.004 });
      }
      break;
    }
    case 'medic': {
      p.box(cm.white, [0.4, 0.42, 0.2], [0, 0.31, -0.33], { c: 0.035, tw: 0.94 });
      p.box(cm.armourDark, [0.42, 0.05, 0.22], [0, 0.52, -0.33], { c: 0.012 });
      p.box(cm.accent, [0.42, 0.035, 0.22], [0, 0.12, -0.33], { c: 0.008 });
      cross(p, s, [0, 0.33, -0.437], 0.2, [0, Math.PI, 0]);
      p.box(cm.fabricDark, [0.12, 0.2, 0.1], [0.26, 0.24, -0.3], { c: 0.02 });
      break;
    }
    case 'marksman': {
      p.box(cm.fabricDark, [0.32, 0.36, 0.16], [0, 0.3, -0.3], { c: 0.03 });
      p.box(
        cm.hood,
        [0.3, 0.3, 0.04],
        [0, 0.17, -0.41],
        { c: 0.02, bw: 1.0, tw: 0.9 },
        [0.1, 0, 0],
      );
      p.box(s.gunDark, [0.06, 0.5, 0.05], [-0.2, 0.34, -0.31], { c: 0.01 }); // rifle sling stripe
      break;
    }
    default: {
      p.box(cm.fabricDark, [0.36, 0.38, 0.17], [0, 0.31, -0.32], { c: 0.03, tw: 0.94 });
      p.box(cm.fabric, [0.38, 0.1, 0.13], [0, 0.55, -0.33], { c: 0.04 }); // bedroll
      p.box(s.webbing, [0.1, 0.16, 0.08], [0.22, 0.2, -0.3], { c: 0.02 });
      p.box(s.webbing, [0.1, 0.16, 0.08], [-0.22, 0.2, -0.3], { c: 0.02 });
      p.box(cm.accent, [0.385, 0.02, 0.135], [0, 0.55, -0.33], { c: 0.004 });
    }
  }
}

function buildClassTorso(p: Part, cm: ClassMats, s: SharedMats, cls: SquadClass): void {
  switch (cls) {
    case 'heavy':
      // Extra chest armour slab and shoulder-bar.
      p.box(cm.armour, [0.5, 0.14, 0.06], [0, 0.45, 0.235], { c: 0.025, bw: 0.85 });
      p.box(cm.accent, [0.5, 0.025, 0.062], [0, 0.4, 0.236], { c: 0.004 });
      p.box(cm.armourDark, [0.46, 0.1, 0.08], [0, 0.03, 0.2], { c: 0.02 });
      break;
    case 'medic':
      cross(p, s, [-0.14, 0.4, 0.228], 0.1);
      p.box(cm.accent, [0.46, 0.02, 0.108], [0, 0.19, 0.17], { c: 0.004 });
      break;
    case 'marksman':
      // Slim chest plate only; a small utility pouch.
      p.box(s.webbing, [0.12, 0.1, 0.06], [-0.15, 0.3, 0.235], { c: 0.014 });
      break;
    default:
      p.box(s.webbing, [0.12, 0.1, 0.06], [-0.15, 0.3, 0.235], { c: 0.014 });
      p.box(cm.accent, [0.14, 0.02, 0.062], [-0.15, 0.355, 0.235], { c: 0.004 });
  }
}

// ---------------------------------------------------------------------------------------------

/** Faceted helmet shell: wider at the brow, sloped crown, cut-in neck line. Scales around (0, cy, 0). */
function shellPts(cy: number, sx = 1, sy = 1, sz = 1): V3[] {
  const raw: V3[] = [];
  const ring = (y: number, hx: number, zb: number, zf: number): void => {
    raw.push([-hx, y, zb], [hx, y, zb], [-hx, y, zf], [hx, y, zf]);
  };
  ring(-0.155, 0.115, -0.15, 0.12);
  ring(-0.075, 0.16, -0.195, 0.165);
  ring(0.06, 0.155, -0.195, 0.185);
  ring(0.12, 0.135, -0.18, 0.195);
  ring(0.155, 0.09, -0.13, 0.1);
  return raw.map(([x, y, z]) => [x * sx, cy + y * sy, z * sz]);
}

/** Wrap-around visor slab at the front of a shell (half-height hy around y0). */
function visorPts(y0: number, hy: number, front: number, sx = 1): V3[] {
  const w = 0.12 * sx;
  const side = 0.165 * sx;
  return [
    [-w, y0 + hy, front],
    [w, y0 + hy, front],
    [-w, y0 - hy, front],
    [w, y0 - hy, front],
    [-side, y0 + hy * 0.9, front - 0.1],
    [side, y0 + hy * 0.9, front - 0.1],
    [-side, y0 - hy * 0.9, front - 0.1],
    [side, y0 - hy * 0.9, front - 0.1],
  ];
}

function buildHelmet(cls: SquadClass, cm: ClassMats, s: SharedMats): THREE.Group {
  const p = new Part();
  const cy = 0.18;
  if (cls === 'heavy') {
    p.hull(cm.armour, shellPts(cy, 1.1, 1.0, 1.05));
    p.box(cm.armourDark, [0.36, 0.08, 0.09], [0, cy + 0.11, 0.17], { c: 0.025 }, [0.18, 0, 0]);
    p.hull(s.amber, visorPts(cy + 0.03, 0.02, 0.205, 1.0));
    p.box(cm.armourDark, [0.32, 0.13, 0.1], [0, cy - 0.07, 0.17], { c: 0.03, bw: 0.85 });
    p.box(cm.armourDark, [0.2, 0.09, 0.1], [0, cy - 0.15, 0.15], { c: 0.03, bw: 0.7 });
    for (const sd of [-1, 1]) {
      p.box(s.gunDark, [0.07, 0.16, 0.17], [sd * 0.19, cy - 0.01, -0.02], { c: 0.02 });
      p.box(cm.accent, [0.074, 0.025, 0.17], [sd * 0.19, cy + 0.08, -0.02], { c: 0.004 });
    }
    p.box(cm.armourDark, [0.08, 0.05, 0.34], [0, cy + 0.17, -0.02], { c: 0.02 });
    p.box(cm.armourDark, [0.3, 0.12, 0.1], [0, cy - 0.1, -0.17], { c: 0.025, bw: 1.1 });
    p.box(s.rubber, [0.012, 0.32, 0.012], [0.2, cy + 0.2, -0.1], { c: 0.003 });
  } else if (cls === 'marksman') {
    p.hull(cm.armour, shellPts(cy, 0.95, 0.95, 0.98));
    p.hull(s.smoke, visorPts(cy + 0.0, 0.052, 0.2, 0.95));
    p.box(cm.armourDark, [0.3, 0.04, 0.07], [0, cy + 0.1, 0.17], { c: 0.014 }, [0.2, 0, 0]);
    p.box(cm.armourDark, [0.2, 0.085, 0.09], [0, cy - 0.11, 0.15], { c: 0.025, bw: 0.7 });
    // Hood: cowl over the back and sides down onto the shoulders (open at the front).
    p.hull(cm.hood, [
      [-0.15, 0.37, 0.02],
      [0.15, 0.37, 0.02],
      [-0.15, 0.35, -0.18],
      [0.15, 0.35, -0.18],
      [-0.2, 0.15, 0.04],
      [0.2, 0.15, 0.04],
      [-0.21, 0.12, -0.2],
      [0.21, 0.12, -0.2],
      [-0.25, -0.02, 0.0],
      [0.25, -0.02, 0.0],
      [-0.2, -0.05, -0.2],
      [0.2, -0.05, -0.2],
    ]);
    p.box(cm.accent, [0.03, 0.02, 0.2], [0, 0.375, -0.07], { c: 0.004 });
    // Monocular optic on the right eye with a clip arm, plus a whip antenna.
    p.box(s.gunDark, [0.05, 0.05, 0.1], [-0.13, cy + 0.0, 0.2], { c: 0.01 });
    p.bar(s.gun, 0.032, 0.032, 0.11, [-0.13, cy, 0.2]);
    p.bar(s.lensCyan, 0.022, 0.022, 0.012, [-0.13, cy, 0.262]);
    p.box(s.gunDark, [0.07, 0.07, 0.08], [0.19, cy - 0.02, -0.04], { c: 0.014 });
    p.box(s.rubber, [0.012, 0.42, 0.012], [0.2, cy + 0.22, -0.12], { c: 0.003 }, [-0.12, 0, 0.0]);
  } else {
    const white = cls === 'medic';
    p.hull(cm.armour, shellPts(cy));
    for (const sx of [-1, 1])
      p.box(cm.armourDark, [0.012, 0.1, 0.16], [sx * 0.158, cy + 0.04, -0.03], { c: 0.003 });
    p.box(cm.armourDark, [0.32, 0.05, 0.07], [0, cy + 0.105, 0.175], { c: 0.014 }, [0.2, 0, 0]);
    p.hull(white ? s.smoke : s.amber, visorPts(cy + 0.005, 0.055, 0.205));
    p.box(cm.armourDark, [0.22, 0.095, 0.1], [0, cy - 0.11, 0.155], { c: 0.03, bw: 0.7 });
    p.box(s.gunDark, [0.07, 0.14, 0.15], [0.18, cy - 0.02, -0.02], { c: 0.02 });
    p.box(s.gunDark, [0.05, 0.1, 0.12], [-0.17, cy - 0.02, -0.02], { c: 0.02 });
    p.box(s.rubber, [0.012, 0.3, 0.012], [0.2, cy + 0.2, -0.1], { c: 0.003 }, [-0.12, 0, 0]);
    p.box(cm.armourDark, [0.06, 0.04, 0.3], [0, cy + 0.165, -0.02], { c: 0.014 });
    p.box(cm.armourDark, [0.26, 0.1, 0.09], [0, cy - 0.1, -0.16], { c: 0.025, bw: 1.1 });
    if (white) {
      // Green band round the shell and a cross plate on each cheek.
      p.box(cm.accent, [0.325, 0.035, 0.365], [0, cy + 0.075, -0.01], { c: 0.005 });
      cross(p, s, [0.205, cy + 0.0, -0.02], 0.1, [0, Math.PI / 2, 0]);
      cross(p, s, [0, cy + 0.2, 0.0], 0.08, [-Math.PI / 2 + 0.2, 0, 0]);
    } else {
      p.box(cm.accent, [0.03, 0.02, 0.2], [0, cy + 0.155, 0.02], { c: 0.004 });
    }
  }
  return p.build();
}

// ---------------------------------------------------------------------------------------------

function buildSide(
  hips: THREE.Group,
  spine: THREE.Group,
  cm: ClassMats,
  s: SharedMats,
  cls: SquadClass,
  sd: number,
  k: number,
): Side {
  // Legs.
  const thigh = joint(hips, sd * 0.12, -0.03, 0);
  const shin = joint(thigh, 0, -LEG.thigh, 0);
  const foot = joint(shin, 0, -LEG.shin, 0);
  {
    const p = new Part();
    p.box(cm.fabric, [0.19 * (0.9 + 0.1 * k), 0.4, 0.2], [0, -0.19, 0], {
      c: 0.035,
      bw: 0.78,
      bd: 0.85,
    });
    p.box(cm.fabricDark, [0.05, 0.16, 0.17], [sd * 0.105, -0.17, 0], { c: 0.015 });
    p.box(s.webbing, [0.2, 0.04, 0.22], [0, -0.04, 0], { c: 0.01 });
    if (cls === 'heavy') p.box(cm.armour, [0.06, 0.22, 0.2], [sd * 0.12, -0.22, 0], { c: 0.02 });
    thigh.add(p.build());
  }
  {
    const p = new Part();
    p.box(cm.fabricDark, [0.155, LEG.shin, 0.17], [0, -0.225, 0], { c: 0.03, bw: 0.9 });
    p.box(cm.armour, [0.17, 0.15, 0.1], [0, 0.0, 0.085], { c: 0.035 }, [-0.12, 0, 0]);
    p.box(cm.armourDark, [0.15, 0.08, 0.07], [0, 0.1, 0.08], { c: 0.02 });
    p.box(cm.armourDark, [0.09, 0.2, 0.012], [0, -0.22, 0.123], { c: 0.004 });
    p.box(cm.armourDark, [0.1, 0.07, 0.012], [0, 0.0, 0.14], { c: 0.004 });
    p.box(cm.armour, [0.15, 0.31, 0.06], [0, -0.22, 0.09], { c: 0.025, bw: 0.85 });
    p.box(s.mud, [0.165, 0.07, 0.18], [0, -0.38, 0], { c: 0.02 });
    shin.add(p.build());
  }
  {
    const p = new Part();
    p.box(s.boot, [0.18, 0.2, 0.2], [0, -0.0, -0.005], { c: 0.03 });
    p.box(s.boot, [0.17, 0.1, 0.2], [0, -0.07, 0.15], { c: 0.035, tw: 0.9 });
    p.box(s.rubber, [0.18, 0.05, 0.12], [0, -0.095, 0.25], { c: 0.02 });
    p.box(s.rubber, [0.19, 0.04, 0.4], [0, -0.1, 0.07], { c: 0.014 });
    p.box(s.mud, [0.185, 0.055, 0.28], [0, -0.075, 0.1], { c: 0.02 });
    p.box(s.webbing, [0.185, 0.04, 0.2], [0, 0.07, 0], { c: 0.01 });
    foot.add(p.build());
  }
  // Arms.
  const shoulder = joint(spine, sd * 0.31 * (1 + 0.55 * (k - 1)), 0.43, 0);
  const upper = joint(shoulder, 0, 0, 0);
  const af = armScale(k);
  const fore = joint(upper, 0, -ARM.upper * af, 0);
  const hand = joint(fore, 0, -ARM.fore * af, 0);
  {
    const p = new Part();
    const t = cls === 'heavy' ? 1.12 : 1;
    p.box(cm.fabric, [0.14 * t, 0.36, 0.15 * t], [0, -0.16, 0], { c: 0.035, bw: 0.85 });
    p.box(cm.armourDark, [0.1 * t, 0.07, 0.15 * t], [0, -0.02, 0], { c: 0.02 });
    const ug = p.build();
    ug.scale.y = af;
    upper.add(ug);
  }
  {
    const p = new Part();
    const t = cls === 'heavy' ? 1.1 : 1;
    p.box(cm.armour, [0.15 * t, 0.14, 0.09], [0, 0.0, 0.07], { c: 0.035 });
    p.box(cm.fabric, [0.125 * t, 0.28, 0.13 * t], [0, -0.14, 0], { c: 0.03, bw: 0.85 });
    p.box(cm.armourDark, [0.13 * t, 0.15, 0.14 * t], [0, -0.19, 0.0], { c: 0.03, bw: 0.9 });
    p.box(s.glove, [0.125 * t, 0.06, 0.135 * t], [0, -0.28, 0], { c: 0.02 });
    const fg = p.build();
    fg.scale.y = af;
    fore.add(fg);
  }
  const glove = joint(hand, 0, 0, 0);
  buildGlove(glove, s, cls === 'heavy' ? 1.12 : 1.0);
  return { shoulder, upper, fore, hand, glove, thigh, shin, foot };
}

/** Build the glove geometry once per hand, in gun space, centred on the grip point. */
export function buildGlove(hand: THREE.Group, s: SharedMats, big: number): void {
  const p = new Part();
  p.box(s.glove, [0.115 * big, 0.1 * big, 0.125 * big], [0, 0, 0], { c: 0.03 });
  p.box(s.rubber, [0.12 * big, 0.04 * big, 0.06 * big], [0, 0.04 * big, 0.04], { c: 0.014 });
  p.box(s.glove, [0.04, 0.05, 0.1 * big], [0.0, 0.065 * big, 0.0], { c: 0.014 });
  hand.add(p.build());
}
