/**
 * Weapons with real-world silhouettes and a light sci-fi touch (a compact energy cell, a small optic):
 * an assault rifle, a bolt-action marksman rifle, a belt-fed light machine gun and a compact carbine.
 * Parkerized metal, black polymer and wood furniture, all matte. Local frame: barrel along +z, up is
 * +y, origin at the pistol grip. `userData.grip` is where the firing hand goes, `userData.fore` the
 * support hand, `userData.muzzle` the muzzle position.
 */
import { Group, Vector3, type Material } from 'three';
import type { MaterialLib } from '../materials';
import { at, box, cyl, tbox } from './prims';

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

/** A barrel / tube along +z. */
function tube(r: number, len: number, z: number, mat: Material, y = 0.04, sides = 8, x = 0) {
  const c = cyl(r, r, len, mat, sides);
  c.rotation.x = Math.PI / 2;
  return at(c, x, y, z);
}

export function buildWeapon(id: WeaponId, m: MaterialLib): Group {
  const g = new Group();
  const metal = m.parkerized();
  const poly = m.polymer();
  const steel = m.steel();
  const wood = m.wood(0x7a5634, 5);
  const rub = m.rubber();
  const olive = m.paint(0x58603f, { seed: 4, wear: 0.9 });
  const cell = m.glow('cell', 0x2fe0cc, 1.4);
  const add = (...o: import('three').Object3D[]) => o.forEach((x) => g.add(x));
  switch (id) {
    case 'cr7': {
      // Assault rifle: forged receiver, optic on a short rail, polymer handguard, curved box magazine,
      // fixed stock. The energy cell clips on the left of the receiver.
      add(at(box(0.05, 0.078, 0.3, 0.008, metal), 0, 0.045, 0.1)); // receiver
      add(at(box(0.034, 0.016, 0.26, 0.004, metal), 0, 0.093, 0.12)); // top rail
      add(at(box(0.04, 0.044, 0.07, 0.006, poly), 0, 0.125, 0.09)); // optic body
      add(at(box(0.03, 0.03, 0.006, 0.002, m.lens('amber')), 0, 0.125, 0.128)); // optic lens
      add(at(box(0.052, 0.062, 0.22, 0.01, poly), 0, 0.034, 0.37)); // handguard
      add(at(box(0.054, 0.012, 0.2, 0.003, metal), 0, 0.072, 0.37)); // handguard rail
      add(tube(0.011, 0.18, 0.63, metal, 0.046)); // barrel
      add(at(box(0.028, 0.026, 0.05, 0.004, metal), 0, 0.046, 0.76)); // muzzle device
      add(at(box(0.008, 0.03, 0.008, 0.001, metal), 0, 0.072, 0.62)); // front sight post
      add(at(box(0.012, 0.024, 0.012, 0.002, steel), 0.03, 0.062, 0.05)); // charging handle
      const upper = at(box(0.036, 0.1, 0.05, 0.006, poly), 0, -0.08, 0.075);
      upper.rotation.x = 0.1;
      const lower = at(box(0.036, 0.09, 0.05, 0.006, poly), 0, -0.165, 0.098);
      lower.rotation.x = 0.28;
      add(upper, lower);
      const grip = at(box(0.034, 0.1, 0.04, 0.006, poly), 0, -0.04, -0.01);
      grip.rotation.x = -0.3;
      add(grip);
      add(at(box(0.028, 0.03, 0.05, 0.004, poly), 0, -0.02, 0.07)); // trigger guard block
      add(at(tbox(0.04, 0.08, 0.045, 0.1, 0.2, poly), 0, 0.015, -0.2).rotateX(Math.PI / 2)); // stock
      add(at(box(0.046, 0.1, 0.022, 0.006, rub), 0, 0.0, -0.315)); // butt pad
      // Compact energy cell.
      add(at(box(0.018, 0.06, 0.12, 0.004, poly), 0.034, 0.05, 0.14));
      add(at(box(0.006, 0.044, 0.09, 0.001, cell), 0.045, 0.05, 0.14));
      return finish(g, [0, -0.045, -0.01], [0, -0.03, 0.4], [0, 0.046, 0.8]);
    }
    case 'marksman': {
      // Bolt-action designated marksman rifle: full wood stock, long barrel, scope, bipod.
      add(at(tbox(0.045, 0.085, 0.05, 0.1, 0.34, wood), 0, 0.012, -0.17).rotateX(Math.PI / 2)); // buttstock
      add(at(box(0.044, 0.03, 0.12, 0.006, wood), 0, 0.07, -0.2)); // cheek riser
      add(at(box(0.05, 0.1, 0.02, 0.005, rub), 0, 0.0, -0.345)); // butt pad
      add(at(box(0.04, 0.07, 0.24, 0.006, steel), 0, 0.05, 0.1)); // action
      add(at(box(0.048, 0.06, 0.38, 0.008, wood), 0, 0.02, 0.3)); // forend
      add(at(box(0.034, 0.04, 0.09, 0.005, poly), 0, -0.035, 0.1)); // magazine
      const grip = at(box(0.034, 0.095, 0.042, 0.006, wood), 0, -0.04, -0.02);
      grip.rotation.x = -0.3;
      add(grip);
      add(tube(0.0125, 0.55, 0.74, metal, 0.05)); // barrel
      add(at(box(0.03, 0.03, 0.06, 0.004, metal), 0, 0.05, 1.04)); // muzzle brake
      // Bolt and handle.
      add(tube(0.008, 0.07, 0.06, steel, 0.075, 6));
      add(at(cyl(0.006, 0.006, 0.06, steel, 6), 0.05, 0.07, 0.03).rotateZ(Math.PI / 2));
      add(at(box(0.016, 0.016, 0.016, 0.003, steel), 0.085, 0.065, 0.03));
      // Scope: tube with end bells, rings and a dark lens.
      add(tube(0.02, 0.22, 0.1, metal, 0.125));
      add(tube(0.03, 0.06, 0.225, metal, 0.125));
      add(tube(0.027, 0.05, -0.02, metal, 0.125));
      add(at(box(0.04, 0.034, 0.012, 0.002, m.lens('blue')), 0, 0.125, 0.258));
      for (const z of [0.03, 0.17]) add(at(box(0.026, 0.032, 0.02, 0.003, metal), 0, 0.09, z));
      // Folded bipod under the forend.
      for (const s of [-1, 1])
        add(at(box(0.008, 0.012, 0.18, 0.002, metal), s * 0.022, -0.016, 0.34));
      // Small cell on the scope turret.
      add(at(box(0.012, 0.03, 0.05, 0.002, cell), 0.032, 0.14, 0.1));
      return finish(g, [0, -0.045, -0.02], [0, -0.01, 0.4], [0, 0.05, 1.08]);
    }
    case 'hmg': {
      // Belt-fed light machine gun: boxy receiver, vented heat shroud, carry handle, bipod, ammo box.
      add(at(box(0.07, 0.1, 0.4, 0.01, metal), 0, 0.045, 0.1)); // receiver
      add(at(box(0.064, 0.03, 0.3, 0.006, olive), 0, 0.11, 0.12)); // top cover / feed tray
      add(at(box(0.06, 0.07, 0.3, 0.008, poly), 0, 0.04, 0.46)); // heat shroud
      for (let i = 0; i < 5; i++)
        add(at(box(0.064, 0.02, 0.026, 0.002, rub), 0, 0.045, 0.37 + i * 0.055)); // vents
      add(tube(0.013, 0.2, 0.74, metal, 0.04, 8)); // barrel
      add(at(box(0.034, 0.034, 0.06, 0.004, metal), 0, 0.04, 0.86)); // flash hider
      add(tube(0.011, 0.34, 0.5, metal, 0.095, 6)); // gas tube
      // Carry handle.
      add(at(box(0.012, 0.07, 0.014, 0.002, metal), 0, 0.125, 0.4));
      add(at(box(0.012, 0.07, 0.014, 0.002, metal), 0, 0.125, 0.58));
      add(at(box(0.016, 0.014, 0.2, 0.003, metal), 0, 0.165, 0.49));
      // Ammo box on the left with a short brass belt feeding the tray.
      add(at(box(0.09, 0.13, 0.17, 0.008, olive), 0.095, -0.07, 0.1));
      add(at(box(0.094, 0.02, 0.1, 0.003, m.paint(0xcfc9b0, { seed: 8 })), 0.095, -0.0, 0.1));
      const brass = m.solid(0xa88434, { rough: 0.4, metal: 0.8, env: 0.9, dust: false });
      for (let i = 0; i < 6; i++)
        add(
          at(
            box(0.014, 0.012, 0.02, 0.002, brass),
            0.085 - i * 0.013,
            -0.0 + 0.04 * Math.sin((i / 5) * 1.4),
            0.09,
          ),
        );
      const grip = at(box(0.038, 0.1, 0.046, 0.007, poly), 0, -0.05, -0.02);
      grip.rotation.x = -0.25;
      add(grip);
      add(at(box(0.034, 0.03, 0.05, 0.004, poly), 0, -0.02, 0.06));
      add(at(tbox(0.06, 0.1, 0.07, 0.12, 0.24, wood), 0, 0.02, -0.26).rotateX(Math.PI / 2)); // stock
      add(at(box(0.07, 0.13, 0.024, 0.006, rub), 0, 0.01, -0.395));
      // Bipod: two splayed legs.
      for (const s of [-1, 1]) {
        const leg = at(box(0.01, 0.01, 0.24, 0.002, metal), s * 0.045, -0.06, 0.66);
        leg.rotation.set(0.9, 0, s * 0.35);
        add(leg);
      }
      add(at(box(0.07, 0.02, 0.03, 0.004, metal), 0, -0.012, 0.64));
      add(at(box(0.012, 0.03, 0.05, 0.002, cell), 0.037, 0.075, 0.02));
      return finish(g, [0, -0.05, -0.02], [0, -0.03, 0.46], [0, 0.04, 0.9]);
    }
    case 'smg': {
      // Compact carbine / SMG: short receiver, vented shroud, vertical foregrip, folding wire stock.
      add(at(box(0.048, 0.07, 0.22, 0.007, poly), 0, 0.045, 0.06)); // receiver
      add(at(box(0.032, 0.014, 0.17, 0.003, metal), 0, 0.087, 0.07)); // rail
      add(at(box(0.034, 0.036, 0.05, 0.005, poly), 0, 0.11, 0.06)); // small optic
      add(at(box(0.024, 0.024, 0.005, 0.001, m.lens('red')), 0, 0.11, 0.087));
      add(at(box(0.046, 0.05, 0.16, 0.007, metal), 0, 0.04, 0.24)); // shroud
      for (let i = 0; i < 3; i++)
        add(at(box(0.05, 0.016, 0.02, 0.002, rub), 0, 0.045, 0.2 + i * 0.045));
      add(tube(0.01, 0.1, 0.38, metal, 0.04, 6)); // barrel
      add(at(box(0.024, 0.024, 0.04, 0.003, metal), 0, 0.04, 0.45));
      add(at(box(0.034, 0.15, 0.044, 0.006, poly), 0, -0.08, 0.07)); // straight magazine
      const grip = at(box(0.032, 0.09, 0.04, 0.006, poly), 0, -0.04, -0.01);
      grip.rotation.x = -0.25;
      add(grip);
      add(at(box(0.026, 0.07, 0.03, 0.004, poly), 0, -0.02, 0.27)); // vertical foregrip
      for (const s of [-1, 1]) {
        add(at(box(0.01, 0.012, 0.19, 0.002, metal), s * 0.02, 0.05, -0.14)); // wire stock
      }
      add(at(box(0.05, 0.075, 0.018, 0.004, rub), 0, 0.045, -0.24));
      add(at(box(0.012, 0.026, 0.05, 0.002, cell), 0.028, 0.05, 0.06));
      return finish(g, [0, -0.04, -0.01], [0, -0.03, 0.27], [0, 0.04, 0.47]);
    }
    default:
      return finish(g, [0, 0, 0], [0, 0, 0], [0, 0, 0.2]);
  }
}
