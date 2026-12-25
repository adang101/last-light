/** A room's status light on its sign: a green disc, an amber triangle or a red square, so its shape says it too (M4h). */
import type Phaser from 'phaser';
import { COLORS, PALETTE } from '../ui/theme';
import type { Light } from './roomStatus';

export function drawStatusLight(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  light: Light,
): void {
  const r = 4.5;
  g.lineStyle(1, PALETTE.backing, 0.8);
  if (light === 'green') {
    g.fillStyle(PALETTE.hpGood, 1).fillCircle(x, y, r).strokeCircle(x, y, r);
  } else if (light === 'amber') {
    const p = [x, y - r - 0.5, x + r + 0.5, y + r, x - r - 0.5, y + r] as const;
    g.fillStyle(COLORS.amber, 1)
      .fillTriangle(...p)
      .strokeTriangle(...p);
  } else {
    g.fillStyle(COLORS.danger, 1)
      .fillRect(x - r, y - r, r * 2, r * 2)
      .strokeRect(x - r, y - r, r * 2, r * 2);
  }
}
