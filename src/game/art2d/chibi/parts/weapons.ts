/**
 * Soldier weapons as 3D primitive lists in a weapon frame: x forward along the barrel, y up, z toward the
 * shooter's right (side A). The origin is the middle of the receiver; the grip hand sits below it and the
 * support hand under the fore-end. Real-world silhouettes (polymer stock, box magazine, rails, optic),
 * dark and desaturated; a little of the class accent shows on the optic or tape.
 */
import { mix } from '../geom';
import type { Frame, Prim } from './prims';
import { ball, at, box, rod } from './prims';

export type WeaponKind = 'rifle' | 'longrifle' | 'mg' | 'carbine' | 'compact' | 'breacher';

export interface WeaponDef {
  /** Grip hand and support hand, in weapon coordinates. */
  grip: readonly [number, number, number];
  fore: readonly [number, number, number];
  /** Muzzle x (for effects) and the stock end x. */
  muzzle: number;
  stock: number;
}

export const WEAPONS: Readonly<Record<WeaponKind, WeaponDef>> = {
  rifle: { grip: [-1.5, -3.6, 0], fore: [14, -2.8, -0.6], muzzle: 36, stock: -17 },
  longrifle: { grip: [-1.5, -3.6, 0], fore: [17, -2.8, -0.6], muzzle: 56, stock: -20 },
  mg: { grip: [-3, -4.4, 0], fore: [16, -3.4, -0.6], muzzle: 43, stock: -19 },
  carbine: { grip: [-1.5, -3.4, 0], fore: [11, -2.6, -0.6], muzzle: 31, stock: -12 },
  compact: { grip: [-1.5, -3.4, 0], fore: [10, -2.6, -0.6], muzzle: 22, stock: -13 },
  breacher: { grip: [-1.5, -3.6, 0], fore: [11, -3, -0.6], muzzle: 27, stock: -16 },
};

const STEEL_D = 0x2c3033;
const STEEL = 0x3b4044;
const BLACK = 0x1f2224;
const POLY = 0x3b3c36;
const OLIVE_POLY = 0x4a4d38;
const WOOD = 0x6a4e34;
const BRASS = 0x9a8650;

/** Primitives of a weapon in frame `fr`. `accent` tints optics and tape. */
export function weaponPrims(kind: WeaponKind, fr: Frame, accent: number): Prim[] {
  const P: Prim[] = [];
  const lens = mix(accent, 0xffffff, 0.35);
  switch (kind) {
    case 'rifle': {
      P.push(box(fr, -11.5, -0.6, 0, 5.6, 2.5, 1.6, OLIVE_POLY)); // stock
      P.push(box(fr, -16.4, -1.4, 0, 1.0, 3.0, 1.8, STEEL_D)); // butt pad
      P.push(box(fr, 1.5, 0, 0, 6.6, 2.6, 2.1, STEEL)); // receiver
      P.push(box(fr, -2.6, -4.4, 0, 1.4, 2.4, 1.4, POLY)); // pistol grip
      P.push(box(fr, 15.6, -0.2, 0, 7.4, 2.3, 2.0, WOOD)); // handguard
      P.push(rod(fr, [22, 0.4, 0], [33.5, 0.4, 0], 0.9, 0.8, BLACK)); // barrel
      P.push(box(fr, 35.2, 0.4, 0, 1.8, 1.4, 1.4, STEEL_D)); // muzzle brake
      P.push(box(fr, 3.4, -5.4, 0, 1.6, 3.6, 1.5, BLACK)); // magazine
      P.push(box(fr, 5.2, -8.4, 0, 1.6, 1.4, 1.5, BLACK));
      P.push(box(fr, 1.5, 3.9, 0, 4.4, 1.5, 1.4, BLACK)); // optic
      P.push({
        ...ball(at(fr, 6.0, 3.9, 0), 1.2, lens, { flat: true, outline: false }),
        bias: 0.5,
      });
      P.push(box(fr, 29, 2, 0, 0.6, 1.5, 0.6, STEEL_D)); // front sight
      break;
    }
    case 'longrifle': {
      P.push(box(fr, -13.5, -0.4, 0, 7.4, 2.5, 1.6, OLIVE_POLY));
      P.push(box(fr, -11, 2.1, 0, 5, 1.0, 1.4, mix(OLIVE_POLY, 0x000000, 0.2))); // cheek riser
      P.push(box(fr, -19.4, -1.6, 0, 0.9, 3.0, 1.9, STEEL_D));
      P.push(box(fr, 2, 0, 0, 7, 2.5, 2.0, STEEL));
      P.push(box(fr, -3, -4.4, 0, 1.4, 2.4, 1.4, POLY));
      P.push(box(fr, 17, -0.2, 0, 9.5, 2.1, 1.9, mix(WOOD, 0x000000, 0.18)));
      P.push(rod(fr, [26, 0.3, 0], [52, 0.3, 0], 1.05, 0.9, BLACK));
      P.push(rod(fr, [52, 0.3, 0], [56, 0.3, 0], 1.7, 1.7, STEEL_D)); // brake
      P.push(rod(fr, [-4, 4.6, 0], [15, 4.6, 0], 2.1, 2.1, BLACK)); // scope tube
      P.push(rod(fr, [13, 4.6, 0], [17, 4.6, 0], 2.7, 2.7, STEEL_D)); // objective bell
      P.push({
        ...ball(at(fr, 17.6, 4.6, 0), 2.0, lens, { flat: true, outline: false }),
        bias: 0.5,
      });
      P.push(box(fr, 1, 2.6, 0, 0.9, 1.0, 1.0, STEEL_D)); // scope mounts
      P.push(box(fr, 9, 2.6, 0, 0.9, 1.0, 1.0, STEEL_D));
      P.push(box(fr, 3, -4.8, 0, 1.7, 2.6, 1.4, BLACK)); // magazine
      P.push(rod(fr, [28, -1.4, 1.2], [33, -6.6, 3.2], 0.5, 0.5, STEEL_D)); // folded bipod
      P.push(rod(fr, [28, -1.4, -1.2], [33, -6.6, -3.2], 0.5, 0.5, STEEL_D));
      break;
    }
    case 'mg': {
      P.push(box(fr, -13.5, -0.4, 0, 5.6, 3.0, 2.3, mix(STEEL_D, 0x4a4d38, 0.4))); // stock
      P.push(box(fr, -19, -1.2, 0, 0.9, 3.8, 2.6, BLACK));
      P.push(box(fr, 2, 0, 0, 10, 3.6, 3.2, STEEL)); // big receiver
      P.push(box(fr, -3, -5.8, 0, 1.6, 3.0, 1.6, POLY));
      P.push(rod(fr, [11, 0.4, 0], [30, 0.4, 0], 2.7, 2.7, STEEL_D)); // barrel shroud
      for (const x of [15, 19, 23, 27])
        P.push({
          k: 'line',
          pts: [at(fr, x, 2.2, 2.1), at(fr, x, -1.4, 2.1)],
          col: 0x0c0d0e,
          w: 1.3,
          bias: 0.4,
        });
      P.push(rod(fr, [30, 0.4, 0], [43, 0.4, 0], 1.3, 1.2, BLACK));
      P.push(rod(fr, [41, 0.4, 0], [44, 0.4, 0], 2.0, 2.0, STEEL_D)); // flash hider
      P.push(box(fr, 2, 5.4, 0, 6.6, 1.1, 1.5, STEEL_D)); // carry handle
      P.push(rod(fr, [-3, 3.6, 0], [-3, 5.4, 0], 0.8, 0.8, STEEL_D));
      P.push(rod(fr, [8, 3.6, 0], [8, 5.4, 0], 0.8, 0.8, STEEL_D));
      P.push(box(fr, 4, -9, 0, 4.2, 3.6, 3.6, mix(OLIVE_POLY, 0x000000, 0.1))); // ammo box
      P.push({
        k: 'line',
        pts: [at(fr, 3, -5.6, 3.4), at(fr, 2, -3.4, 3.5), at(fr, 1, -1, 3.4)],
        col: BRASS,
        w: 1.5,
        outline: true,
        smooth: true,
        bias: 0.5,
      }); // belt
      P.push(rod(fr, [30, -1, 1.6], [37, -8, 5], 0.8, 0.8, STEEL_D)); // bipod
      P.push(rod(fr, [30, -1, -1.6], [37, -8, -5], 0.8, 0.8, STEEL_D));
      break;
    }
    case 'carbine': {
      P.push(rod(fr, [-11.5, 0.6, 0], [-4, 0.6, 0], 0.8, 0.8, STEEL_D)); // wire stock
      P.push(box(fr, -11.6, 0, 0, 0.8, 2.4, 1.4, BLACK));
      P.push(box(fr, 0, 0, 0, 5.6, 2.4, 1.9, STEEL));
      P.push(box(fr, -2, -4.2, 0, 1.3, 2.2, 1.3, POLY));
      P.push(box(fr, 9, -0.2, 0, 4.6, 2.1, 1.8, mix(POLY, 0x2a2c26, 0.5)));
      P.push(rod(fr, [13, 0.3, 0], [31, 0.3, 0], 1.7, 1.7, BLACK)); // suppressor
      P.push(box(fr, 2.4, -5.0, 0, 1.4, 3.0, 1.3, BLACK));
      P.push(box(fr, 1.5, 3.2, 0, 2.2, 1.0, 1.2, BLACK)); // red dot
      P.push({
        ...ball(at(fr, 3.8, 3.4, 0), 0.9, lens, { flat: true, outline: false }),
        bias: 0.5,
      });
      break;
    }
    case 'compact': {
      P.push(rod(fr, [-12, 0.2, 0], [-4, 0.2, 0], 1.1, 1.1, mix(accent, 0x2a2c26, 0.55))); // taped stock
      P.push(box(fr, 0, 0, 0, 5.2, 2.4, 1.9, STEEL));
      P.push(box(fr, -2, -4.1, 0, 1.3, 2.1, 1.3, POLY));
      P.push(box(fr, 8, -0.2, 0, 4.2, 2.0, 1.7, POLY));
      P.push(rod(fr, [12, 0.3, 0], [21, 0.3, 0], 0.9, 0.8, BLACK));
      P.push(box(fr, 2.4, -5.2, 0, 1.4, 3.2, 1.3, BLACK));
      P.push(box(fr, 1, 3.0, 0, 3, 0.9, 1.1, BLACK)); // rail sight
      P.push(box(fr, 12, -2.5, 0, 1.3, 0.9, 1.2, mix(accent, 0x2a2c26, 0.4))); // tape on the light
      break;
    }
    case 'breacher': {
      P.push(box(fr, -10.5, -0.6, 0, 5.4, 2.6, 1.7, WOOD));
      P.push(box(fr, -15.4, -1.4, 0, 0.9, 3.1, 1.9, BLACK));
      P.push(box(fr, 1, 0, 0, 5.4, 2.5, 2.0, STEEL));
      P.push(box(fr, -3, -4.3, 0, 1.3, 2.3, 1.3, WOOD));
      P.push(rod(fr, [5, 0.4, 0], [26, 0.4, 0], 1.3, 1.2, BLACK)); // barrel
      P.push(rod(fr, [5, -2.2, 0], [22, -2.2, 0], 1.2, 1.2, STEEL_D)); // tube magazine
      P.push(box(fr, 13.6, -1.2, 0, 4.4, 1.7, 2.0, WOOD)); // pump
      P.push(box(fr, 18, 3.6, 0, 2.2, 1.0, 1.2, STEEL_D)); // flashlight
      P.push({
        ...ball(at(fr, 20.4, 3.6, 0), 0.9, lens, { flat: true, outline: false }),
        bias: 0.5,
      });
      break;
    }
  }
  return P;
}
