/** Where the battle screen's parts go, in CSS px (no Phaser): desktop, phone upright, phone on its side. */
import type { Rect } from '../colony/layout';

export type LayoutKind = 'desktop' | 'portrait' | 'landscape';

export interface BattleLayout {
  kind: LayoutKind;
  /** The bar of hulls, drive and clock. */
  top: Rect;
  /** Where the enemy is drawn. */
  enemy: Rect;
  /** The room the Ember's own deck has to itself: nothing of the enemy's reaches into it. */
  ember: Rect;
  /** The Ember's viewport: `ember`, and on a desktop the open sky over it too, where her citadel stands. */
  view: Rect;
  /** Weapons. */
  weapons: Rect;
  power: Rect;
  /** The row of orders for what is selected. */
  actions: Rect;
}

const r = (x: number, y: number, w: number, h: number): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.round(w),
  h: Math.round(h),
});

export function battleLayout(w: number, h: number, scale = 1): BattleLayout {
  const s = Math.min(scale, 1.4);
  // large text needs more room before the wide layout works
  if (w >= 900 * s && h >= 560 * s) {
    // weapons and Power along the foot, so the Ember has the whole width and her people can be read
    const top = r(0, 0, w, 56 * s);
    const short = h < 820 * s;
    const low = Math.min((short ? 124 : 150) * s, h * 0.24);
    const powerW = Math.min(380 * s, w * 0.3);
    const weapons = r(0, h - low, w - powerW, low);
    const power = r(w - powerW, h - low, powerW, low);
    // the enemy hangs over the Ember's bow, clear of her citadel; her weapons are listed beside her
    const enemy = r(w * 0.46, top.h, w * 0.54 - 176 * s, Math.max(200, h * (short ? 0.29 : 0.31)));
    const ey = top.h + (short ? enemy.h - 70 : h * 0.34 - 60);
    const ember = r(0, ey, w, h - low - ey);
    // along the foot of the view, over her keel: the rooms and the citadel stay in sight
    const actions = r(12, h - low - 86 * s, w * 0.62, 82 * s);
    const view = r(0, top.h, w, h - low - top.h);
    return { kind: 'desktop', top, enemy, ember, view, weapons, power, actions };
  }
  if (h >= w) {
    if (s > 1.15 && h < 900) {
      // large text on a short phone: the bars give up height so that the Ember keeps some
      const top = r(0, 0, w, 128);
      const power = r(0, h - 80, w, 80);
      const weapons = r(0, power.y - 100, w, 100);
      const enemy = r(0, top.h, w, Math.round(h * 0.18));
      const ey = enemy.y + enemy.h + 36;
      const ember = r(0, ey, w, weapons.y - ey);
      const actions = r(6, weapons.y - 64, w - 12, 60);
      return { kind: 'portrait', top, enemy, ember, view: ember, weapons, power, actions };
    }
    const top = r(0, 0, w, (scale > 1.15 ? 112 : 108) * s);
    const power = r(0, h - 78 * s, w, 78 * s);
    const weapons = r(0, power.y - 92 * s, w, 92 * s);
    const enemy = r(0, top.h, w, Math.max(170, h * 0.25));
    const ey = enemy.y + enemy.h + 30 * s;
    const ember = r(0, ey, w, weapons.y - ey);
    const actions = r(6, weapons.y - 56 * s, w - 12, 52 * s);
    return { kind: 'portrait', top, enemy, ember, view: ember, weapons, power, actions };
  }
  const top = r(0, 0, w, 44 * s);
  const col = Math.min(300 * s, w * 0.36);
  const rest = w - col;
  // large text does not grow the bars here: the enemy would have no room left to be aimed at
  const b = Math.min(s, 1.1);
  const power = r(rest, h - 72 * b, col, 72 * b);
  const weapons = r(rest, power.y - 88 * b, col, 88 * b);
  const enemy = r(rest, top.h, col, weapons.y - top.h - 30 * b);
  const ember = r(0, top.h, rest, h - top.h);
  const actions = r(6, h - 52 * s - 4, rest - 12, 50 * s);
  return { kind: 'landscape', top, enemy, ember, view: ember, weapons, power, actions };
}
