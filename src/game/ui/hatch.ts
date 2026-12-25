/**
 * The red band's hatch (M4h): dark diagonal stripes over a filled bar, so its band is told by a pattern as well as by
 * its colour. The stripes are clipped to the filled part and a multiple of the bar's height apart.
 */
import type Phaser from 'phaser';
import { PALETTE } from './theme';

export interface Stripe {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The stripes of a `w` by `h` bar at (0, 0), rising to the right (pure). */
export function hatchStripes(w: number, h: number): Stripe[] {
  const out: Stripe[] = [];
  const step = Math.max(5, h * 0.8);
  for (let s = step / 2 - h; s < w; s += step) {
    const x1 = Math.max(0, s);
    const x2 = Math.min(w, s + h);
    if (x2 - x1 < 0.5) continue;
    out.push({ x1, y1: h - (x1 - s), x2, y2: h - (x2 - s) });
  }
  return out;
}

export function hatch(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  g.lineStyle(Math.max(1.2, h / 4), PALETTE.backing, 0.75);
  for (const l of hatchStripes(w, h)) g.lineBetween(x + l.x1, y + l.y1, x + l.x2, y + l.y2);
}
