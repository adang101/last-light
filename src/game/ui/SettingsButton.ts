/** The Settings button in the colony's top bar (M4h): a small gear, a full tap target, with its name for a label. */
import type Phaser from 'phaser';
import { t } from '../../i18n';
import { objectRect, speaks } from '../access/model';
import { HoloRect } from './holo';
import { MIN_TAP } from './theme';

export const SETTINGS_W = 44;
const INK = 0xc4cacf;

export class SettingsButton {
  /** The action's label key (a screen reader mirror reads it later). */
  readonly labelKey = 'ui.settings.open';
  private readonly box: HoloRect;
  private readonly gear: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Rectangle;
  centre = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, depth: number, onClick: () => void) {
    this.box = new HoloRect(scene, 'button').setDepth(depth);
    this.gear = scene.add.graphics().setDepth(depth + 1);
    this.hit = scene.add
      .rectangle(0, 0, SETTINGS_W, MIN_TAP, 0xffffff, 0.01)
      .setOrigin(0, 0)
      .setDepth(depth + 2)
      .setInteractive({ useHandCursor: true });
    this.hit.on('pointerup', onClick);
    speaks(this.hit, () => ({
      id: this,
      label: t(this.labelKey),
      enabled: true,
      press: onClick,
      rect: () => objectRect(this.hit),
    }));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      this.gear.lineStyle(4, INK, 1);
      this.gear.lineBetween(Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(a) * 11, Math.sin(a) * 11);
    }
    this.gear.lineStyle(3, INK, 1).strokeCircle(0, 0, 6);
  }

  get objects(): Phaser.GameObjects.GameObject[] {
    return [this.gear, this.hit];
  }

  place(x: number, y: number, h: number): void {
    this.box.setSize(SETTINGS_W, h).setPosition(x, y);
    this.centre = { x: x + SETTINGS_W / 2, y: y + h / 2 };
    this.gear.setPosition(this.centre.x, this.centre.y);
    this.hit.setPosition(x, y).setSize(SETTINGS_W, Math.max(h, MIN_TAP));
    this.hit.input?.hitArea.setTo(0, 0, SETTINGS_W, Math.max(h, MIN_TAP));
  }
}
