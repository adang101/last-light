/**
 * The first-time tip card (M2f): a compact amber-edged card at the top of the colony viewport with the tip
 * text, "Got it" and a small "Skip tips". It sits under the top bar, clear of the tab bar and the build and
 * collect buttons. All words are string keys.
 */
import { gestureKey } from '../ui/pointer';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_MONO, fontPx } from '../ui/theme';
import { HUD_DEPTH } from './ColonyHud';
import type { Rect } from './layout';
import { mute } from '../access/model';

const EDGE = 8;
const PAD = 12;
const MAX_W = 420;

export class TipCard {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly box: HoloRect;
  private readonly catcher: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private readonly gotIt: Button;
  private readonly skip: Button;
  private key: string | null = null;
  private shown = false;
  /** Screen rectangle (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, onGotIt: () => void, onSkip: () => void) {
    this.box = new HoloRect(scene, 'alert', true).setDepth(HUD_DEPTH + 6);
    // swallows taps so they do not reach the colony underneath
    this.catcher = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 6)
      .setInteractive();
    mute(this.catcher);
    this.label = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(13), color: COLORS.text })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 7);
    this.gotIt = new Button(scene, 0, 0, {
      labelKey: 'colony.tip.got_it',
      fontSize: 14,
      minWidth: 96,
      primary: true,
      onClick: onGotIt,
    }).setDepth(HUD_DEPTH + 8);
    this.skip = new Button(scene, 0, 0, {
      labelKey: 'colony.tip.skip',
      fontSize: 12,
      minWidth: 88,
      onClick: onSkip,
    }).setDepth(HUD_DEPTH + 8);
    this.objects.push(this.box, this.catcher, this.label, this.gotIt, this.skip);
    this.hide();
  }

  get visible(): boolean {
    return this.shown;
  }

  hide(): void {
    this.shown = false;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(false);
    this.catcher.disableInteractive();
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Show the tip with this text key at the top-left of the viewport `vp`. */
  show(key: string, vp: Rect): void {
    if (!this.shown) {
      for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(true);
      this.catcher.setInteractive();
    }
    this.shown = true;
    const w = Math.min(vp.w - EDGE * 2, MAX_W);
    const worded = gestureKey(key);
    if (worded !== this.key) {
      this.key = worded;
      this.label.setText(t(worded));
    }
    this.label.setWordWrapWidth(Math.max(80, w - PAD * 2));
    const btnH = Math.max(this.gotIt.height, this.skip.height);
    const h = PAD + this.label.height + 4 + btnH + 6;
    const x = vp.x + EDGE;
    const y = vp.y + EDGE;
    this.box.setSize(w, h).setPosition(x, y);
    this.catcher.setPosition(x, y).setSize(w, h);
    this.catcher.input?.hitArea.setTo(0, 0, w, h);
    this.label.setPosition(x + PAD + 2, y + PAD - 2);
    const by = y + h - 6 - btnH / 2;
    this.gotIt.setPosition(x + w - 8 - this.gotIt.width / 2, by);
    this.skip.setPosition(x + 8 + PAD + this.skip.width / 2 - 8, by);
    this.rect = { x, y, w, h };
  }
}
