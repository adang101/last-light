/** Where the battle screen's parts go, in CSS px (no Phaser): desktop, phone upright, phone on its side. */
import type { Rect } from '../colony/layout';

export type LayoutKind = 'desktop' | 'portrait' | 'landscape';

export interface BattleLayout {
  kind: LayoutKind;
  /** The bar of hulls, drive and clock. */
  top: Rect;
  /** Where the enemy is drawn. */
  enemy: Rect;
  /** The Ember's viewport. */
  ember: Rect;
  /** Weapons. */
  weapons: Rect;
  power: Rect;
  /** The row of orders for what is selected. */
  actions: Rect;
  /** Compact weapon slots: icon over bar instead of a row. */
  columns: boolean;
}

const r = (x: number, y: number, w: number, h: number): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.round(w),
  h: Math.round(h),
});

export function battleLayout(w: number, h: number, scale = 1): BattleLayout {
  const s = Math.min(scale, 1.4);
  if (w >= 900 && h >= 560) {
    const top = r(0, 0, w, 56 * s);
    const col = Math.min(360 * s, w * 0.32);
    const enemy = r(w * 0.45, top.h, w * 0.55, Math.max(220, h * 0.36));
    const px = w - col - 10;
    const py = enemy.y + enemy.h + 46;
    const powerH = Math.min(150 * s, h * 0.2);
    const power = r(px, h - powerH - 10, col, powerH);
    const weapons = r(px, py, col, power.y - py - 8);
    const ember = r(0, top.h + (enemy.h - 90), px - 8, h - top.h - (enemy.h - 90));
    const actions = r(12, h - 58 * s - 8, px - 32, 58 * s);
    return { kind: 'desktop', top, enemy, ember, weapons, power, actions, columns: false };
  }
  if (h >= w) {
    const top = r(0, 0, w, 76 * s);
    const power = r(0, h - 78 * s, w, 78 * s);
    const weapons = r(0, power.y - 92 * s, w, 92 * s);
    const enemy = r(0, top.h, w, Math.max(170, h * 0.25));
    const ey = enemy.y + enemy.h + 30 * s;
    const ember = r(0, ey, w, weapons.y - ey);
    const actions = r(6, weapons.y - 56 * s, w - 12, 52 * s);
    return { kind: 'portrait', top, enemy, ember, weapons, power, actions, columns: true };
  }
  const top = r(0, 0, w, 44 * s);
  const col = Math.min(250 * s, w * 0.34);
  const rest = w - col;
  const weapons = r(rest, h - 190 * s, col, 108 * s);
  const power = r(rest, weapons.y + weapons.h, col, h - weapons.y - weapons.h);
  const enemy = r(rest - col * 0.0, top.h, col, weapons.y - top.h - 22 * s);
  const ember = r(0, top.h, rest, h - top.h);
  const actions = r(6, h - 52 * s - 4, rest - 12, 50 * s);
  return { kind: 'landscape', top, enemy, ember, weapons, power, actions, columns: true };
}
