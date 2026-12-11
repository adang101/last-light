/**
 * Chunky, oversized (~1.2x) squad weapons. Gun-local frame: origin at the pistol grip, barrel along +z,
 * up is +y. Locators say where each hand grips so the arm IK can wrap the gloves around real geometry.
 */
import * as THREE from 'three';
import { Part } from './geo';
import { sharedMats, type ClassMats, type SquadClass } from './mats';

export interface Weapon {
  group: THREE.Group;
  /** Right hand (trigger hand) centre, gun space. */
  rightGrip: THREE.Vector3;
  /** Left hand (support hand) centre, gun space. */
  leftGrip: THREE.Vector3;
  /** Stock butt centre, gun space. */
  butt: THREE.Vector3;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export function buildWeapon(cls: SquadClass, cm: ClassMats): Weapon {
  switch (cls) {
    case 'marksman':
      return marksmanRifle(cm);
    case 'heavy':
      return machineGun(cm);
    case 'medic':
      return carbine(cm);
    default:
      return assaultRifle(cm);
  }
}

function assaultRifle(cm: ClassMats): Weapon {
  const s = sharedMats();
  const p = new Part();
  p.box(s.gun, [0.078, 0.118, 0.4], [0, 0.1, 0.1], { c: 0.014 });
  p.box(s.gunDark, [0.05, 0.022, 0.36], [0, 0.17, 0.12], { c: 0.006 });
  p.box(s.poly, [0.092, 0.1, 0.34], [0, 0.085, 0.46], { c: 0.02, tw: 0.9, td: 0.96 });
  p.box(cm.accent, [0.096, 0.02, 0.1], [0, 0.113, 0.42], { c: 0.004 });
  p.bar(s.gunDark, 0.017, 0.017, 0.24, [0, 0.095, 0.75]);
  p.box(s.gun, [0.045, 0.045, 0.08], [0, 0.095, 0.89], { c: 0.01 });
  p.box(s.poly, [0.062, 0.135, 0.3], [0, 0.075, -0.26], { c: 0.018, tw: 0.9, td: 0.8, sz: 0.01 });
  p.box(s.poly, [0.052, 0.04, 0.14], [0, 0.155, -0.26], { c: 0.01 });
  p.box(s.rubber, [0.07, 0.15, 0.035], [0, 0.07, -0.42], { c: 0.01 });
  p.box(s.poly, [0.05, 0.13, 0.065], [0, -0.01, -0.01], { c: 0.014, bw: 0.85 }, [0.28, 0, 0]);
  p.box(s.gunDark, [0.056, 0.18, 0.085], [0, -0.05, 0.16], { c: 0.014, bw: 0.9 }, [0.16, 0, 0]);
  // Optic: housing, lens caps, rail mount.
  p.box(s.gunDark, [0.06, 0.07, 0.17], [0, 0.245, 0.11], { c: 0.012 });
  p.box(s.smoke, [0.046, 0.05, 0.012], [0, 0.245, 0.2], { c: 0.004 });
  p.box(s.gunDark, [0.05, 0.03, 0.1], [0, 0.205, 0.11], { c: 0.006 });
  return wrap(p, v(0, 0, 0), v(0, 0.04, 0.24), v(0, 0.07, -0.44));
}

function marksmanRifle(cm: ClassMats): Weapon {
  const s = sharedMats();
  const p = new Part();
  p.box(s.gun, [0.074, 0.116, 0.4], [0, 0.1, 0.1], { c: 0.014 });
  p.box(s.gunDark, [0.05, 0.022, 0.5], [0, 0.17, 0.2], { c: 0.006 });
  p.box(s.poly, [0.07, 0.085, 0.4], [0, 0.08, 0.5], { c: 0.018, tw: 0.9 });
  p.box(cm.accent, [0.074, 0.016, 0.07], [0, 0.11, 0.38], { c: 0.004 });
  p.bar(s.gunDark, 0.016, 0.018, 0.3, [0, 0.09, 0.85]);
  // Suppressor.
  p.bar(s.gunDark, 0.034, 0.034, 0.28, [0, 0.09, 1.1], 8);
  p.box(s.gun, [0.05, 0.05, 0.02], [0, 0.09, 1.25], { c: 0.008 });
  // Stock with cheek rest and a beavertail.
  p.box(s.poly, [0.066, 0.14, 0.34], [0, 0.07, -0.29], { c: 0.02, tw: 0.9, td: 0.85 });
  p.box(cm.fabricDark, [0.058, 0.05, 0.2], [0, 0.17, -0.27], { c: 0.014 });
  p.box(s.rubber, [0.072, 0.17, 0.04], [0, 0.06, -0.47], { c: 0.01 });
  p.box(s.poly, [0.05, 0.13, 0.065], [0, -0.01, -0.01], { c: 0.014, bw: 0.85 }, [0.28, 0, 0]);
  p.box(s.gunDark, [0.05, 0.1, 0.07], [0, -0.01, 0.17], { c: 0.012 });
  // Scope: tube, objective bell, eyepiece, two mounts, turret box.
  p.bar(s.gunDark, 0.034, 0.034, 0.34, [0, 0.265, 0.12]);
  p.bar(s.gun, 0.047, 0.04, 0.1, [0, 0.265, 0.34]);
  p.box(s.smoke, [0.06, 0.06, 0.012], [0, 0.265, 0.395], { c: 0.004 });
  p.bar(s.gun, 0.04, 0.034, 0.07, [0, 0.265, -0.08]);
  p.box(s.gunDark, [0.04, 0.05, 0.05], [0, 0.205, 0.0], { c: 0.008 });
  p.box(s.gunDark, [0.04, 0.05, 0.05], [0, 0.205, 0.24], { c: 0.008 });
  p.box(s.gun, [0.05, 0.03, 0.04], [0, 0.31, 0.12], { c: 0.008 });
  // Folded bipod.
  for (const sx of [-1, 1])
    p.box(s.gunDark, [0.014, 0.014, 0.2], [sx * 0.03, 0.02, 0.62], { c: 0.004 }, [
      0.0,
      sx * 0.1,
      0,
    ]);
  return wrap(p, v(0, 0, 0), v(0, 0.035, 0.2), v(0, 0.06, -0.49));
}

function machineGun(cm: ClassMats): Weapon {
  const s = sharedMats();
  const p = new Part();
  // Big boxy receiver and feed tray.
  p.box(s.gun, [0.12, 0.17, 0.52], [0, 0.13, 0.16], { c: 0.02 });
  p.box(s.gunDark, [0.09, 0.03, 0.46], [0, 0.23, 0.16], { c: 0.008 });
  p.box(cm.accent, [0.124, 0.03, 0.12], [0, 0.17, 0.0], { c: 0.006 });
  // Barrel shroud with vents.
  p.box(s.poly, [0.11, 0.11, 0.4], [0, 0.13, 0.66], { c: 0.025, tw: 0.9, td: 0.9 });
  for (let i = 0; i < 4; i++) p.box(s.gunDark, [0.114, 0.03, 0.04], [0, 0.13, 0.52 + i * 0.09], {});
  p.bar(s.gunDark, 0.022, 0.022, 0.2, [0, 0.13, 0.98]);
  p.box(s.gun, [0.06, 0.06, 0.08], [0, 0.13, 1.1], { c: 0.014 });
  // Carry handle arch.
  p.box(s.gunDark, [0.04, 0.12, 0.03], [0, 0.31, 0.02], { c: 0.008 });
  p.box(s.gunDark, [0.04, 0.12, 0.03], [0, 0.31, 0.36], { c: 0.008 });
  p.box(s.gun, [0.05, 0.035, 0.4], [0, 0.375, 0.19], { c: 0.01 });
  // Ammo box with belt.
  p.box(cm.armourDark, [0.13, 0.2, 0.24], [-0.01, -0.04, 0.26], { c: 0.02 });
  p.box(s.brass, [0.04, 0.05, 0.16], [0.05, 0.1, 0.24], { c: 0.008 }, [0, 0, -0.2]);
  // Stock and grip.
  p.box(s.poly, [0.075, 0.18, 0.34], [0, 0.12, -0.3], { c: 0.022, tw: 0.9, td: 0.85 });
  p.box(s.rubber, [0.08, 0.2, 0.04], [0, 0.11, -0.49], { c: 0.01 });
  p.box(s.poly, [0.055, 0.14, 0.07], [0, -0.01, -0.01], { c: 0.014, bw: 0.85 }, [0.28, 0, 0]);
  p.box(s.poly, [0.05, 0.13, 0.055], [0, -0.01, 0.24], { c: 0.014 }, [-0.1, 0, 0]);
  // Bipod legs folded under the shroud.
  for (const sx of [-1, 1])
    p.box(s.gunDark, [0.02, 0.02, 0.26], [sx * 0.05, 0.05, 0.74], { c: 0.005 }, [0, sx * 0.08, 0]);
  return wrap(p, v(0, 0, 0), v(0, 0.01, 0.24), v(0, 0.1, -0.5));
}

function carbine(cm: ClassMats): Weapon {
  const s = sharedMats();
  const p = new Part();
  p.box(s.gun, [0.078, 0.118, 0.34], [0, 0.1, 0.08], { c: 0.014 });
  p.box(s.gunDark, [0.05, 0.02, 0.3], [0, 0.168, 0.09], { c: 0.006 });
  p.box(s.poly, [0.09, 0.1, 0.24], [0, 0.085, 0.37], { c: 0.02, tw: 0.9 });
  p.box(cm.accent, [0.094, 0.02, 0.08], [0, 0.113, 0.34], { c: 0.004 });
  p.bar(s.gunDark, 0.016, 0.016, 0.16, [0, 0.095, 0.57]);
  p.box(s.gun, [0.04, 0.04, 0.06], [0, 0.095, 0.67], { c: 0.01 });
  p.box(s.poly, [0.06, 0.12, 0.2], [0, 0.07, -0.2], { c: 0.018, tw: 0.9 });
  p.box(s.rubber, [0.068, 0.14, 0.035], [0, 0.07, -0.32], { c: 0.01 });
  p.box(s.poly, [0.05, 0.13, 0.065], [0, -0.01, -0.01], { c: 0.014, bw: 0.85 }, [0.28, 0, 0]);
  p.box(s.gunDark, [0.056, 0.18, 0.085], [0, -0.05, 0.14], { c: 0.014, bw: 0.9 }, [0.16, 0, 0]);
  // Red-dot housing, and a white med-gel canister clipped under the handguard.
  p.box(s.gunDark, [0.056, 0.06, 0.1], [0, 0.222, 0.1], { c: 0.012 });
  p.box(s.smoke, [0.044, 0.04, 0.01], [0, 0.226, 0.152], { c: 0.003 });
  p.box(cm.white, [0.07, 0.07, 0.14], [0, 0.0, 0.4], { c: 0.014 });
  p.box(cm.accent, [0.072, 0.02, 0.05], [0, 0.0, 0.4], { c: 0.004 });
  return wrap(p, v(0, 0, 0), v(0, 0.0, 0.3), v(0, 0.07, -0.3));
}

function wrap(p: Part, right: THREE.Vector3, left: THREE.Vector3, butt: THREE.Vector3): Weapon {
  return { group: p.build(), rightGrip: right, leftGrip: left, butt };
}
