/** The small card beside the pointer (M4k). It takes no input and is never read by the mirror. */
import Phaser from 'phaser';
import { mute } from '../../access/model';
import { DPR } from '../../ui/display';
import { HoloRect } from '../../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../../ui/theme';
import { HUD_DEPTH } from '../ColonyHud';
import type { Rect } from '../layout';
import type { HoverModel } from './hoverModel';

const PAD = 10;
const OFFSET = 18;
const DEPTH = HUD_DEPTH + 30;

export class HoverCard {
  private readonly box: HoloRect;
  private readonly title: Phaser.GameObjects.Text;
  private readonly body: Phaser.GameObjects.Text;
  private sig = '';
  /** Screen rectangle (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene) {
    // (not the box that keeps a press for itself: the next person along may stand under this card)
    this.box = mute(new HoloRect(scene, 'panel')).setDepth(DEPTH);
    const text = (font: string, size: number, color: string, bold: boolean) =>
      mute(
        scene.add
          .text(0, 0, '', {
            fontFamily: font,
            fontSize: fontPx(size),
            color,
            ...(bold ? { fontStyle: 'bold' } : {}),
          })
          .setResolution(DPR)
          .setDepth(DEPTH + 1),
      );
    this.title = text(FONT_DISPLAY, 16, COLORS.text, true);
    this.body = text(FONT_MONO, 12, COLORS.textDim, false);
    this.hide();
  }

  get title_(): string {
    return this.rect.w > 0 ? this.title.text : '';
  }

  hide(): void {
    this.box.setVisible(false);
    this.title.setVisible(false);
    this.body.setVisible(false);
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  /** Show beside the pointer (x, y), kept inside `area`. */
  show(model: HoverModel, x: number, y: number, area: Rect): void {
    const sig = `${model.title}|${model.lines.join('|')}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.title.setText(model.title);
      this.body.setText(model.lines.join('\n'));
    }
    const w = Math.ceil(Math.max(this.title.width, this.body.width)) + PAD * 2;
    const h = Math.ceil(this.title.height + this.body.height) + PAD * 2 + 4;
    let px = x + OFFSET;
    let py = y + OFFSET;
    if (px + w > area.x + area.w) px = x - OFFSET - w;
    if (py + h > area.y + area.h) py = y - OFFSET - h;
    px = Math.round(Math.max(area.x + 2, px));
    py = Math.round(Math.max(area.y + 2, py));
    this.rect = { x: px, y: py, w, h };
    this.box.setSize(w, h).setPosition(px, py).setVisible(true);
    this.title.setPosition(px + PAD, py + PAD).setVisible(true);
    this.body.setPosition(px + PAD, py + PAD + this.title.height + 4).setVisible(true);
  }
}
