/**
 * Weapons. Local frame: barrel along +z, up is +y, origin at the pistol grip. `userData.grip` is where
 * the firing hand goes, `userData.fore` the support hand, `userData.muzzle` the muzzle position.
 */
import { Group, Vector3 } from 'three';
import type { MaterialLib } from '../materials';
import { at, box, cyl, torus } from './prims';

export type WeaponId = 'cr7' | 'marksman' | 'hmg' | 'smg' | 'needle' | 'lance';

function finish(
  g: Group,
  grip: [number, number, number],
  fore: [number, number, number],
  muzzle: [number, number, number],
): Group {
  g.userData.grip = new Vector3(...grip);
  g.userData.fore = new Vector3(...fore);
  g.userData.muzzle = new Vector3(...muzzle);
  return g;
}

export function buildWeapon(id: WeaponId, m: MaterialLib): Group {
  const g = new Group();
  const dark = m.gunDark();
  const gun = m.gunmetal();
  const oliveD = m.oliveDark();
  const rub = m.rubber();
  switch (id) {
    case 'cr7': {
      g.add(at(box(0.06, 0.085, 0.46, 0.014, dark), 0, 0.03, 0.0));
      g.add(at(box(0.052, 0.05, 0.17, 0.012, oliveD), 0, 0.012, 0.25));
      g.add(at(box(0.034, 0.018, 0.24, 0.005, gun), 0, 0.082, 0.02));
      g.add(at(box(0.04, 0.042, 0.1, 0.01, dark), 0, 0.116, 0.03));
      g
        .add(at(cyl(0.014, 0.014, 0.012, m.glow('optic', 0xff8a3a, 1.2), 12), 0, 0.116, 0.085))
        .children.at(-1)!.rotation.x = Math.PI / 2;
      g.add(at(cyl(0.011, 0.011, 0.24, gun, 10), 0, 0.03, 0.46)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g.add(at(cyl(0.02, 0.018, 0.06, dark, 10), 0, 0.03, 0.59)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      const mag = at(box(0.04, 0.15, 0.07, 0.01, dark), 0, -0.07, -0.11);
      mag.rotation.x = 0.12;
      g.add(mag);
      const gr = at(box(0.032, 0.095, 0.042, 0.01, rub), 0, -0.05, 0.0);
      gr.rotation.x = -0.22;
      g.add(gr);
      g.add(at(box(0.052, 0.1, 0.03, 0.01, rub), 0, 0.02, -0.245));
      g.add(at(box(0.026, 0.07, 0.03, 0.008, rub), 0, -0.035, 0.27));
      g.add(at(box(0.062, 0.012, 0.1, 0.004, m.whitePlate()), 0, 0.074, -0.1));
      return finish(g, [0, -0.04, 0], [0, -0.05, 0.27], [0, 0.03, 0.62]);
    }
    case 'marksman': {
      g.add(at(box(0.052, 0.08, 0.5, 0.012, dark), 0, 0.03, 0.05));
      g.add(at(box(0.048, 0.046, 0.26, 0.01, oliveD), 0, 0.018, 0.4));
      g.add(at(cyl(0.011, 0.011, 0.42, gun, 10), 0, 0.03, 0.76)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g.add(at(cyl(0.02, 0.016, 0.1, dark, 10), 0, 0.03, 1.0)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      // Scope.
      const scope = at(cyl(0.024, 0.024, 0.26, dark, 14), 0, 0.115, 0.08);
      scope.rotation.x = Math.PI / 2;
      g.add(scope);
      g.add(at(cyl(0.034, 0.028, 0.05, gun, 14), 0, 0.115, 0.22)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g
        .add(at(cyl(0.02, 0.02, 0.01, m.glow('scope', 0x7ad8ff, 1.6), 12), 0, 0.115, -0.05))
        .children.at(-1)!.rotation.x = Math.PI / 2;
      g.add(at(box(0.02, 0.03, 0.03, 0.005, gun), 0, 0.075, 0.0));
      g.add(at(box(0.02, 0.03, 0.03, 0.005, gun), 0, 0.075, 0.16));
      const mag = at(box(0.036, 0.1, 0.06, 0.008, dark), 0, -0.06, 0.1);
      g.add(mag);
      const gr = at(box(0.032, 0.095, 0.042, 0.01, rub), 0, -0.05, -0.04);
      gr.rotation.x = -0.25;
      g.add(gr);
      // Stock with cheek rest.
      g.add(at(box(0.048, 0.1, 0.2, 0.012, oliveD), 0, 0.0, -0.3));
      g.add(at(box(0.04, 0.03, 0.12, 0.008, rub), 0, 0.07, -0.28));
      g.add(at(box(0.05, 0.11, 0.03, 0.01, rub), 0, -0.005, -0.41));
      // Folded bipod.
      for (const s of [-1, 1]) {
        const leg = at(cyl(0.005, 0.005, 0.18, gun, 6), s * 0.025, -0.045, 0.45);
        leg.rotation.x = Math.PI / 2;
        g.add(leg);
      }
      return finish(g, [0, -0.04, -0.04], [0, -0.04, 0.42], [0, 0.03, 1.05]);
    }
    case 'hmg': {
      g.add(at(box(0.1, 0.12, 0.5, 0.02, dark), 0, 0.03, 0.04));
      g.add(at(box(0.09, 0.09, 0.14, 0.015, oliveD), 0, 0.03, 0.36));
      // Perforated barrel shroud.
      g.add(at(cyl(0.04, 0.04, 0.34, gun, 14), 0, 0.03, 0.58)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      for (let i = 0; i < 4; i++)
        g.add(at(torus(0.042, 0.007, dark), 0, 0.03, 0.46 + i * 0.07)).children.at(-1)!.rotation.y =
          Math.PI / 2;
      g.add(at(cyl(0.013, 0.013, 0.2, gun, 8), 0, 0.03, 0.84)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g.add(at(cyl(0.028, 0.022, 0.07, dark, 10), 0, 0.03, 0.97)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      // Ammo box with feed belt.
      g.add(at(box(0.1, 0.13, 0.16, 0.014, oliveD), 0.115, -0.04, -0.02));
      g.add(at(box(0.103, 0.03, 0.16, 0.004, m.hazard()), 0.115, 0.0, -0.02));
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const b = at(
          box(0.02, 0.014, 0.024, 0.004, m.glow('brass', 0xd9a24a, 0.5)),
          0.1 - t * 0.065,
          0.03 - t * 0.0 + Math.sin(t * Math.PI) * 0.05 + 0.025,
          -0.02,
        );
        g.add(b);
      }
      // Carry handle, grip, stock, bipod.
      g.add(at(torus(0.05, 0.008, gun, Math.PI), 0, 0.09, 0.22))
        .children.at(-1)!
        .rotation.set(0, Math.PI / 2, 0);
      const gr = at(box(0.036, 0.1, 0.046, 0.01, rub), 0, -0.06, 0.0);
      gr.rotation.x = -0.2;
      g.add(gr);
      g.add(at(box(0.07, 0.12, 0.2, 0.015, dark), 0, 0.0, -0.33));
      g.add(at(box(0.08, 0.13, 0.03, 0.01, rub), 0, 0.0, -0.44));
      for (const s of [-1, 1]) {
        const leg = at(cyl(0.006, 0.006, 0.22, gun, 6), s * 0.04, -0.07, 0.62);
        leg.rotation.set(Math.PI / 2 - 0.5, 0, s * 0.3);
        g.add(leg);
      }
      return finish(g, [0, -0.05, 0.0], [0, -0.07, 0.36], [0, 0.03, 1.0]);
    }
    case 'smg': {
      g.add(at(box(0.05, 0.075, 0.26, 0.012, dark), 0, 0.03, 0.04));
      g.add(at(box(0.046, 0.04, 0.1, 0.01, oliveD), 0, 0.02, 0.2));
      g.add(at(cyl(0.01, 0.01, 0.1, gun, 8), 0, 0.035, 0.3)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g.add(at(cyl(0.016, 0.014, 0.05, dark, 8), 0, 0.035, 0.37)).children.at(-1)!.rotation.x =
        Math.PI / 2;
      g.add(at(box(0.032, 0.16, 0.045, 0.008, dark), 0, -0.085, 0.07));
      const gr = at(box(0.03, 0.09, 0.04, 0.01, rub), 0, -0.05, -0.02);
      gr.rotation.x = -0.2;
      g.add(gr);
      for (const s of [-1, 1]) g.add(at(box(0.01, 0.01, 0.17, 0.003, gun), s * 0.018, 0.04, -0.17));
      g.add(at(box(0.05, 0.07, 0.02, 0.006, rub), 0, 0.04, -0.265));
      g.add(at(box(0.03, 0.026, 0.05, 0.006, dark), 0, 0.085, 0.06));
      g
        .add(at(cyl(0.01, 0.01, 0.01, m.glow('optic', 0xff8a3a, 1.2), 10), 0, 0.085, 0.087))
        .children.at(-1)!.rotation.x = Math.PI / 2;
      return finish(g, [0, -0.04, 0], [0, -0.06, 0.1], [0, 0.035, 0.4]);
    }
    default:
      return finish(g, [0, 0, 0], [0, 0, 0], [0, 0, 0.2]);
  }
}
