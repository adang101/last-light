/**
 * The window the enemy is seen in: what the Ember's sensors show of a ship far ahead of her, not something that hangs over
 * her bridge. A plain dark sky, a thin frame, a small word in its corner. A camera of its own keeps everything in it
 * inside the frame (`cameraOf`).
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { mute } from '../access/model';
import type { Rect } from '../colony/layout';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, fontPx } from '../ui/theme';

const SKY = 0x070b16;
const LINE = 0x4d6078;
const STARS = 26;

/** What lies behind the enemy, and what lies over everything in the window. */
export function sensorWindow(
  scene: Phaser.Scene,
  r: Rect,
): { sky: Phaser.GameObjects.Graphics; frame: Phaser.GameObjects.Container } {
  const sky = scene.add.graphics();
  sky.fillStyle(SKY, 1).fillRect(r.x, r.y, r.w, r.h);
  for (let i = 0; i < STARS; i++) {
    const x = r.x + 6 + ((i * 7919) % 997) * 0.001 * (r.w - 12);
    const y = r.y + 6 + ((i * 6113) % 983) * 0.001 * (r.h - 12);
    sky.fillStyle(0xb8c6de, i % 5 ? 0.35 : 0.7).fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  const g = scene.add.graphics();
  g.lineStyle(1, LINE, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  // its corners a little heavier, as on her other screens
  g.fillStyle(0x8fa6c4, 1);
  for (const [x, sx] of [
    [r.x, 1],
    [r.x + r.w, -1],
  ] as const)
    // prettier-ignore
    for (const [y, sy] of [[r.y, 1], [r.y + r.h, -1]] as const) {
      g.fillRect(Math.min(x, x + sx * 12), Math.min(y, y + sy * 2), 12, 2);
      g.fillRect(Math.min(x, x + sx * 2), Math.min(y, y + sy * 12), 2, 12);
    }
  const word = mute(
    scene.add
      .text(r.x + 8, r.y + 5, t('shipbattle.ui.ahead'), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(12),
        color: COLORS.textDim,
      })
      .setResolution(DPR),
  );
  return { sky, frame: scene.add.container(0, 0, [g, word]) };
}

/** A camera that shows the screen's own px, and only those inside `r`. */
export const cameraOf = (scene: Phaser.Scene, r: Rect): Phaser.Cameras.Scene2D.Camera =>
  scene.cameras
    .add(r.x * DPR, r.y * DPR, r.w * DPR, r.h * DPR)
    .setOrigin(0, 0)
    .setZoom(DPR)
    .setScroll(r.x, r.y);
