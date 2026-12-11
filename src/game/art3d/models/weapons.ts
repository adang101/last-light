/**
 * Weapons. Local frame: barrel along +z, up is +y, origin at the pistol grip. `userData.grip` is where
 * the firing hand goes, `userData.fore` the support hand, `userData.muzzle` the muzzle position.
 */
import { Group, Vector3 } from 'three';
import type { MaterialLib } from '../materials';
import { at, box, cyl, edged, tbox, wedge } from './prims';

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

/** A barrel / shroud prism along +z. */
function barrel(
  r: number,
  len: number,
  z: number,
  mat: import('three').Material,
  y = 0.03,
  sides = 6,
) {
  const c = cyl(r, r, len, mat, sides);
  c.rotation.x = Math.PI / 2;
  return at(c, 0, y, z);
}

export function buildWeapon(id: WeaponId, m: MaterialLib): Group {
  const g = new Group();
  const dark = m.gunDark();
  const gun = m.gunmetal();
  const oliveD = m.oliveDark();
  const rub = m.rubber();
  const rust = m.paint('rust');
  switch (id) {
    case 'cr7': {
      // Angular carbine: slab receiver, wedge top cover, prism shroud, box mags, wedge stock.
      g.add(edged(at(box(0.062, 0.088, 0.44, 0.012, dark), 0, 0.03, 0.0)));
      g.add(edged(at(box(0.056, 0.058, 0.2, 0.01, oliveD), 0, 0.016, 0.3)));
      g.add(at(wedge(0.04, 0.03, 0.2, gun), 0, 0.092, 0.02));
      g.add(edged(at(box(0.044, 0.04, 0.09, 0.008, dark), 0, 0.125, 0.04)));
      g.add(at(box(0.026, 0.026, 0.012, 0.002, m.glow('optic', 0xff8a3a, 1.2)), 0, 0.125, 0.092));
      g.add(barrel(0.015, 0.3, 0.52, gun));
      g.add(at(box(0.04, 0.045, 0.05, 0.006, dark), 0, 0.03, 0.69));
      g.add(at(box(0.07, 0.014, 0.1, 0.004, rust), 0, 0.078, 0.31)); // taped primer patch
      const mag = edged(at(box(0.04, 0.17, 0.07, 0.008, dark), 0, -0.075, -0.1));
      mag.rotation.x = 0.16;
      g.add(mag);
      const gr = at(box(0.034, 0.1, 0.044, 0.008, rub), 0, -0.05, 0.0);
      gr.rotation.x = -0.25;
      g.add(gr);
      g.add(at(tbox(0.05, 0.07, 0.056, 0.13, 0.17, dark, 0), 0, 0.01, -0.32).rotateX(Math.PI / 2));
      g.add(at(box(0.056, 0.11, 0.03, 0.008, rub), 0, 0.01, -0.41));
      g.add(at(box(0.028, 0.08, 0.03, 0.006, rub), 0, -0.04, 0.3));
      g.add(at(box(0.066, 0.012, 0.05, 0.002, m.hazard()), 0, 0.06, -0.14));
      return finish(g, [0, -0.04, 0], [0, -0.05, 0.3], [0, 0.03, 0.72]);
    }
    case 'marksman': {
      g.add(edged(at(box(0.054, 0.08, 0.5, 0.01, dark), 0, 0.03, 0.05)));
      g.add(edged(at(box(0.05, 0.05, 0.26, 0.008, oliveD), 0, 0.018, 0.42)));
      g.add(barrel(0.013, 0.44, 0.78, gun));
      g.add(at(box(0.04, 0.04, 0.12, 0.006, dark), 0, 0.03, 1.02)); // brake block
      // Boxy scope: hex tube, big end blocks.
      g.add(barrel(0.026, 0.26, 0.08, dark, 0.118));
      g.add(edged(at(box(0.064, 0.064, 0.05, 0.008, gun), 0, 0.118, 0.22)));
      g.add(at(box(0.04, 0.04, 0.01, 0.002, m.glow('scope', 0x7ad8ff, 1.6)), 0, 0.118, -0.056));
      g.add(at(box(0.02, 0.03, 0.03, 0.005, gun), 0, 0.075, 0.0));
      g.add(at(box(0.02, 0.03, 0.03, 0.005, gun), 0, 0.075, 0.16));
      g.add(at(box(0.036, 0.1, 0.06, 0.006, dark), 0, -0.06, 0.1));
      const gr = at(box(0.034, 0.095, 0.042, 0.008, rub), 0, -0.05, -0.04);
      gr.rotation.x = -0.25;
      g.add(gr);
      g.add(edged(at(box(0.05, 0.1, 0.22, 0.01, oliveD), 0, 0.0, -0.3)));
      g.add(at(wedge(0.04, 0.04, 0.14, rub), 0, 0.075, -0.28));
      g.add(at(box(0.052, 0.11, 0.03, 0.008, rub), 0, -0.005, -0.42));
      for (const s of [-1, 1]) {
        const leg = at(cyl(0.006, 0.006, 0.18, gun, 4), s * 0.03, -0.05, 0.46);
        leg.rotation.x = Math.PI / 2;
        g.add(leg);
      }
      return finish(g, [0, -0.04, -0.04], [0, -0.04, 0.42], [0, 0.03, 1.08]);
    }
    case 'hmg': {
      g.add(edged(at(box(0.11, 0.13, 0.5, 0.016, dark), 0, 0.03, 0.04)));
      g.add(edged(at(box(0.1, 0.1, 0.16, 0.012, oliveD), 0, 0.03, 0.38)));
      g.add(edged(at(cyl(0.046, 0.046, 0.34, gun, 6), 0, 0.03, 0.6).rotateX(Math.PI / 2)));
      for (let i = 0; i < 3; i++)
        g.add(at(box(0.1, 0.1, 0.018, 0.004, dark), 0, 0.03, 0.5 + i * 0.09));
      g.add(barrel(0.014, 0.2, 0.86, gun));
      g.add(at(box(0.06, 0.06, 0.08, 0.008, dark), 0, 0.03, 0.98));
      // Ammo box with a feed belt.
      g.add(edged(at(box(0.1, 0.14, 0.17, 0.01, rust), 0.12, -0.04, -0.02)));
      g.add(at(box(0.104, 0.03, 0.17, 0.003, m.hazard()), 0.12, 0.0, -0.02));
      for (let i = 0; i < 5; i++)
        g.add(
          at(
            box(0.02, 0.014, 0.024, 0.004, m.glow('brass', 0xd9a24a, 0.5)),
            0.095 - i * 0.012,
            0.04 + 0.03 * Math.sin((i / 4) * Math.PI),
            -0.02,
          ),
        );
      g.add(at(box(0.012, 0.05, 0.16, 0.003, gun), 0, 0.11, 0.2)); // carry handle
      g.add(at(box(0.012, 0.02, 0.16, 0.003, gun), 0, 0.14, 0.2));
      const gr = at(box(0.038, 0.1, 0.048, 0.008, rub), 0, -0.06, 0.0);
      gr.rotation.x = -0.2;
      g.add(gr);
      g.add(edged(at(box(0.075, 0.13, 0.2, 0.012, dark), 0, 0.0, -0.33)));
      g.add(at(box(0.085, 0.14, 0.03, 0.008, rub), 0, 0.0, -0.44));
      for (const s of [-1, 1]) {
        const leg = at(cyl(0.007, 0.007, 0.22, gun, 4), s * 0.04, -0.07, 0.62);
        leg.rotation.set(Math.PI / 2 - 0.5, 0, s * 0.3);
        g.add(leg);
      }
      return finish(g, [0, -0.05, 0.0], [0, -0.07, 0.38], [0, 0.03, 1.02]);
    }
    case 'smg': {
      g.add(edged(at(box(0.054, 0.08, 0.26, 0.01, dark), 0, 0.03, 0.04)));
      g.add(edged(at(box(0.048, 0.044, 0.12, 0.008, oliveD), 0, 0.02, 0.21)));
      g.add(barrel(0.011, 0.12, 0.33, gun, 0.035));
      g.add(at(box(0.032, 0.032, 0.05, 0.005, dark), 0, 0.035, 0.4));
      g.add(at(box(0.034, 0.17, 0.046, 0.006, dark), 0, -0.09, 0.07));
      const gr = at(box(0.032, 0.09, 0.04, 0.008, rub), 0, -0.05, -0.02);
      gr.rotation.x = -0.2;
      g.add(gr);
      for (const s of [-1, 1]) g.add(at(box(0.01, 0.012, 0.17, 0.002, gun), s * 0.02, 0.04, -0.17));
      g.add(at(box(0.052, 0.07, 0.02, 0.005, rub), 0, 0.04, -0.265));
      g.add(at(box(0.032, 0.028, 0.05, 0.004, dark), 0, 0.085, 0.06));
      g.add(at(box(0.016, 0.016, 0.01, 0.002, m.glow('optic', 0xff8a3a, 1.2)), 0, 0.085, 0.088));
      return finish(g, [0, -0.04, 0], [0, -0.06, 0.1], [0, 0.035, 0.42]);
    }
    default:
      return finish(g, [0, 0, 0], [0, 0, 0], [0, 0, 0.2]);
  }
}
