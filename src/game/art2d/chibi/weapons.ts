/**
 * Soldier weapons as 3D primitives in a gun frame: x runs along the barrel (forward), y up, z to the gun's
 * right. The frame origin is the pistol grip; `fore` is where the support hand holds the gun. Every class
 * has its own silhouette so the squad reads at a glance: a bullpup assault rifle, a long scoped rifle, a
 * belt-fed heavy gun, a compact SMG, a pump shotgun and a slim carbine.
 */
import type { Frame, Prim } from './parts/prims';
import { box, rod } from './parts/prims';

export type WeaponKind = 'rifle' | 'longrifle' | 'heavygun' | 'smg' | 'shotgun' | 'carbine';

export interface WeaponDef {
  /** Support hand position along the barrel (x) and its height (y). */
  fore: readonly [number, number];
  /** Where the stock meets the shoulder (x behind the grip). */
  stock: number;
  /** Muzzle x. */
  muzzle: number;
}

export const WEAPONS: Readonly<Record<WeaponKind, WeaponDef>> = {
  rifle: { fore: [11, 0.4], stock: -10, muzzle: 24 },
  longrifle: { fore: [12, 0.2], stock: -11, muzzle: 34 },
  heavygun: { fore: [12, -1], stock: -9, muzzle: 28 },
  smg: { fore: [8, -3.5], stock: -7, muzzle: 16 },
  shotgun: { fore: [12, -1.6], stock: -11, muzzle: 25 },
  carbine: { fore: [10, 0.2], stock: -9, muzzle: 21 },
};

const GUN = 0x31353a;
const DARK = 0x202326;
const FURN = 0x4c523e;
const STEEL = 0x7e868e;

const O = { k: 0.7, h: 0.6, lw: 0.9 };

/** Primitives of a weapon in frame `fr`; `accent` tints a small light or stripe. */
export function weaponPrims(kind: WeaponKind, fr: Frame, accent: number): Prim[] {
  const p: Prim[] = [];
  const light = (x: number, y: number): void => {
    p.push(box(fr, x, y, 1.6, 0.8, 0.5, 0.3, accent, { flat: true, lw: 0.5 }, 0.2));
  };
  switch (kind) {
    case 'rifle': {
      // bullpup: magazine behind the grip, a chunky shroud, a carry rail with a sight
      p.push(box(fr, -3, 1, 0, 7.5, 2.6, 1.7, GUN, O));
      p.push(box(fr, 8, 1.4, 0, 6, 2.2, 1.8, FURN, O));
      p.push(rod(fr, [14, 1.6, 0], [24, 1.6, 0], 0.9, 0.9, DARK, O));
      p.push(box(fr, 23, 1.6, 0, 1.4, 1.2, 1.2, DARK, O));
      p.push(box(fr, -5, -2.4, 0, 2, 3.2, 1.2, DARK, O));
      p.push(box(fr, 0.5, -2.2, 0, 1.2, 2.4, 1, DARK, O));
      p.push(box(fr, 3, 4.4, 0, 3.2, 1, 0.9, DARK, O));
      p.push(box(fr, -11, 0.4, 0, 1.4, 2.6, 1.4, DARK, O));
      light(8, 2.8);
      break;
    }
    case 'longrifle': {
      p.push(box(fr, -2, 0.6, 0, 6, 2.2, 1.5, GUN, O));
      p.push(rod(fr, [4, 1.2, 0], [34, 1.2, 0], 1, 0.8, DARK, O));
      p.push(box(fr, 33, 1.2, 0, 1.8, 1.4, 1.4, DARK, O));
      p.push(box(fr, 10, 0.6, 0, 6, 1.6, 1.5, FURN, O));
      // scope
      p.push(rod(fr, [-1, 4.8, 0], [10, 4.8, 0], 1.6, 1.8, DARK, O));
      p.push(box(fr, 4, 3.2, 0, 1, 1.2, 0.8, DARK, O));
      p.push({
        k: 'dot',
        c: toL(fr, 10.6, 4.8, 0),
        r: 1.2,
        col: accent,
        o: { flat: true, lw: 0.4 },
      });
      // stock with a cheek rest
      p.push(box(fr, -10, -0.2, 0, 3.6, 2.6, 1.3, FURN, O));
      p.push(box(fr, 0.4, -2.4, 0, 1.1, 2.4, 1, DARK, O));
      p.push(box(fr, -2.6, -2.2, 0, 1.4, 2.4, 1, DARK, O));
      break;
    }
    case 'heavygun': {
      p.push(box(fr, 0, 1, 0, 8, 3.6, 2.6, GUN, O));
      // a cooling shroud with holes and a thick barrel
      p.push(rod(fr, [8, 1.6, 0], [22, 1.6, 0], 2.6, 2.4, DARK, O));
      for (let x = 10; x <= 20; x += 3.5)
        p.push({
          k: 'dot',
          c: toL(fr, x, 1.6, 2.3),
          r: 0.7,
          col: STEEL,
          o: { flat: true, outline: false },
          bias: 1,
        });
      p.push(rod(fr, [21, 1.6, 0], [28, 1.6, 0], 1.3, 1.3, DARK, O));
      p.push(box(fr, 27.5, 1.6, 0, 1.2, 1.8, 1.8, DARK, O));
      // carry handle, ammo box on the side, foregrip
      p.push(box(fr, 3, 5.6, 0, 4, 0.8, 0.8, DARK, O));
      p.push(box(fr, 1, -3.4, -3.4, 4, 3.4, 2.6, FURN, O));
      p.push(box(fr, 12, -1.6, 0, 1.4, 2.8, 1.2, DARK, O));
      p.push(box(fr, 0.6, -2.4, 0, 1.2, 2.6, 1, DARK, O));
      p.push(box(fr, -9, 0.4, 0, 2, 3.2, 2, DARK, O));
      light(-2, 3.2);
      break;
    }
    case 'smg': {
      // compact, but with a clear top sight, a long side-mounted magazine and a vertical foregrip
      p.push(box(fr, 3, 1, 0, 6.5, 2.4, 1.6, GUN, O));
      p.push(rod(fr, [9, 1.4, 0], [16, 1.4, 0], 1.1, 1.1, DARK, O));
      p.push(box(fr, 15.5, 1.4, 0, 1.2, 1.5, 1.5, DARK, O));
      p.push(box(fr, 4, 1.4, -2.6, 1.2, 1, 3.4, DARK, O));
      p.push(box(fr, 4, 1.4, -6.2, 1.1, 0.9, 1, STEEL, O));
      p.push(box(fr, 2, 4.4, 0, 2.6, 1.3, 1, DARK, O));
      p.push(box(fr, 8, -2.6, 0, 1.1, 2.4, 1, DARK, O));
      p.push(box(fr, 0.5, -2.2, 0, 1.2, 2.4, 1, DARK, O));
      p.push(rod(fr, [-3, 0.8, 0], [-7, 0.4, 0], 0.8, 0.8, DARK, O));
      p.push(box(fr, -7.4, 0, 0, 0.8, 2.4, 1.2, DARK, O));
      light(3, 3.4);
      break;
    }
    case 'shotgun': {
      p.push(box(fr, -1, 0.8, 0, 6, 2.4, 1.6, GUN, O));
      p.push(rod(fr, [4, 1.6, 0], [25, 1.6, 0], 1.3, 1.3, DARK, O));
      p.push(rod(fr, [5, -0.6, 0], [22, -0.6, 0], 1.1, 1.1, GUN, O));
      // the pump
      p.push(box(fr, 12, -0.6, 0, 3.6, 1.8, 1.8, FURN, O));
      p.push(box(fr, -10, -0.2, 0, 4, 2.6, 1.4, FURN, O));
      p.push(box(fr, 0.4, -2.2, 0, 1.2, 2.4, 1, DARK, O));
      p.push(box(fr, 2, 3.4, 0, 2.4, 0.7, 0.7, DARK, O));
      light(-1, 2.8);
      break;
    }
    case 'carbine': {
      p.push(box(fr, 1, 1, 0, 6, 2.1, 1.4, GUN, O));
      p.push(box(fr, 10, 1.2, 0, 4, 1.7, 1.4, FURN, O));
      p.push(rod(fr, [13, 1.4, 0], [21, 1.4, 0], 0.8, 0.8, DARK, O));
      p.push(box(fr, 3, -2.6, 0, 1.4, 3, 1, DARK, O));
      p.push(box(fr, 0.4, -2.2, 0, 1.1, 2.3, 1, DARK, O));
      p.push(box(fr, 3, 3.8, 0, 2.2, 1, 0.8, DARK, O));
      p.push(rod(fr, [-4, 1, 0], [-9, 0.4, 0], 0.9, 0.9, DARK, O));
      p.push(box(fr, -9.4, -0.2, 0, 0.9, 2.4, 1.2, DARK, O));
      light(9, 2.6);
      break;
    }
  }
  return p;
}

function toL(fr: Frame, x: number, y: number, z: number): { f: number; u: number; l: number } {
  return {
    f: fr.o.f + x * fr.ex.f + y * fr.ey.f + z * fr.ez.f,
    u: fr.o.u + x * fr.ex.u + y * fr.ey.u + z * fr.ez.u,
    l: fr.o.l + x * fr.ex.l + y * fr.ey.l + z * fr.ez.l,
  };
}
