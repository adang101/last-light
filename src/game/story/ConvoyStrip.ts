/**
 * The Long Convoy's strip (M4g): how far the column is, about how long it has to go and what it is doing, over the
 * Colony and Map tabs under the banners. A tap opens the convoy's sheet. The words come from `convoyStrip`.
 */
import Phaser from 'phaser';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP, fontPx } from '../ui/theme';
import type { ConvoyStripModel } from './actTwoModel';
import { objectRect, speaks, spokenText } from '../access/model';

const PAD = 10;
const BAR_H = 5;

export class ConvoyStrip {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly line: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private sig = '';
  /** Screen rectangle taken (zero height while hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, onTap: () => void) {
    this.bg = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLORS.amber, 0.8)
      .setDepth(HUD_DEPTH + 4)
      .setInteractive({ useHandCursor: true });
    this.bg.on('pointerup', onTap);
    speaks(this.bg, () => ({
      label: spokenText(`${this.title.text}. ${this.line.text}`),
      enabled: true,
      press: onTap,
      rect: () => objectRect(this.bg),
    }));
    const text = (font: string, size: number, color: string): Phaser.GameObjects.Text =>
      scene.add
        .text(0, 0, '', { fontFamily: font, fontSize: fontPx(size), color })
        .setResolution(DPR)
        .setDepth(HUD_DEPTH + 5);
    this.title = text(FONT_DISPLAY, 14, COLORS.amberCss).setFontStyle('bold');
    this.line = text(FONT_MONO, 11, COLORS.text);
    this.bar = scene.add.graphics().setDepth(HUD_DEPTH + 5);
    this.hide();
  }

  private hide(): void {
    this.bg.setVisible(false).disableInteractive();
    this.title.setVisible(false);
    this.line.setVisible(false);
    this.bar.setVisible(false);
    this.sig = '';
  }

  /** Put the strip at a top-left corner, `w` wide; returns the height it takes (0 when hidden). */
  place(model: ConvoyStripModel | null, x: number, y: number, w: number): number {
    if (!model) {
      this.hide();
      this.rect = { x, y, w, h: 0 };
      return 0;
    }
    const sig = `${model.title}|${model.line}|${model.tone}|${model.frac}|${x},${y},${w}`;
    if (sig !== this.sig) {
      this.sig = sig;
      const wrap = w - PAD * 2;
      this.title
        .setWordWrapWidth(wrap)
        .setText(model.title)
        .setPosition(x + PAD, y + 6);
      this.line
        .setWordWrapWidth(wrap)
        .setText(model.line)
        .setColor(model.tone === 'warn' ? COLORS.dangerCss : COLORS.text)
        .setPosition(x + PAD, y + 8 + this.title.height);
      const barY = y + 12 + this.title.height + this.line.height;
      const h = Math.max(MIN_TAP, barY + BAR_H + 6 - y);
      this.bar.clear();
      this.bar.fillStyle(0xffffff, 0.14).fillRect(x + PAD, barY, wrap, BAR_H);
      this.bar.fillStyle(COLORS.amber, 1).fillRect(x + PAD, barY, wrap * model.frac, BAR_H);
      this.bg.setPosition(x, y).setSize(w, h);
      this.rect = { x, y, w, h };
    }
    this.bg.setVisible(true).setInteractive({ useHandCursor: true });
    this.bg.input?.hitArea.setTo(0, 0, w, this.rect.h);
    this.title.setVisible(true);
    this.line.setVisible(true);
    this.bar.setVisible(true);
    return this.rect.h;
  }
}
