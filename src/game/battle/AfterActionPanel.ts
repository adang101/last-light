import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textPx } from '../ui/theme';
import { HudButton } from './HudButton';
import type { AfterActionModel, Tone } from './afterAction';

const toneCss = (tone: Tone): string =>
  tone === 'ok'
    ? COLORS.goodCss
    : tone === 'warn'
      ? COLORS.amberCss
      : tone === 'bad'
        ? COLORS.dangerCss
        : COLORS.textDim;

/** The after-action report: a modal sheet over the finished battle (outcome, each soldier, loot, XP, rank-ups). */
export class AfterActionPanel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly title: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private readonly heads: Phaser.GameObjects.Text[] = [];
  private readonly details: Phaser.GameObjects.Text[] = [];
  private readonly summary: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly button: HudButton;
  private model: AfterActionModel | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onReturn: () => void,
  ) {
    const text = (size: number, color: string, display = false) =>
      scene.add
        .text(0, 0, '', {
          fontFamily: display ? FONT_DISPLAY : FONT_MONO,
          fontStyle: display ? 'bold' : 'normal',
          fontSize: fontPx(size),
          color,
        })
        .setResolution(DPR);
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.7).setOrigin(0, 0).setInteractive();
    this.box = new HoloRect(scene, 'alert', true);
    this.title = text(40, '#ffb23e', true).setOrigin(0.5, 0);
    this.subtitle = text(14, COLORS.textDim).setOrigin(0.5, 0);
    this.summary = text(13, '#cfd8ea');
    this.note = text(12, '#ffe1a6');
    this.button = new HudButton(scene, {
      labelKey: 'battle.after.return',
      width: 260,
      height: 52,
      fontSize: 18,
      primary: true,
      onClick: () => this.onReturn(),
    });
    this.root = scene.add.container(0, 0, [
      this.dim,
      this.box,
      this.title,
      this.subtitle,
      this.summary,
      this.note,
      this.button,
    ]);
    this.root.setDepth(1500).setVisible(false);
  }

  get shown(): boolean {
    return this.root.visible;
  }

  show(model: AfterActionModel, w: number, h: number): void {
    this.model = model;
    this.root.setVisible(true);
    this.layout(w, h);
  }

  hide(): void {
    this.root.setVisible(false);
  }

  /** Rows are rebuilt on each layout: their count follows the model and their wrapping follows the width. */
  layout(w: number, h: number): void {
    const m = this.model;
    if (!m || !this.root.visible) return;
    const narrow = w < 600;
    const pw = Math.min(620, w - 16);
    const pad = narrow ? 14 : 22;
    const inner = pw - pad * 2;
    this.dim.setSize(w, h);
    this.title
      .setText(m.title)
      .setColor(toneCss(m.tone))
      .setFontSize(textPx(narrow ? 32 : 40));
    this.subtitle.setText(m.subtitle.toUpperCase());
    while (this.heads.length < m.rows.length) {
      const head = this.scene.add
        .text(0, 0, '', { fontFamily: FONT_DISPLAY, fontStyle: 'bold', fontSize: fontPx(18) })
        .setResolution(DPR);
      const detail = this.scene.add
        .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(12) })
        .setResolution(DPR);
      this.heads.push(head);
      this.details.push(detail);
      this.root.add([head, detail]);
    }
    this.summary.setText(m.summary.join('\n')).setWordWrapWidth(inner);
    this.note.setText(m.note ?? '').setWordWrapWidth(inner);

    let y = pad;
    this.title.setPosition(pw / 2, y);
    y += this.title.height + 2;
    this.subtitle.setPosition(pw / 2, y);
    y += this.subtitle.height + 12;
    m.rows.forEach((row, i) => {
      const head = this.heads[i] as Phaser.GameObjects.Text;
      const detail = this.details[i] as Phaser.GameObjects.Text;
      head
        .setWordWrapWidth(inner)
        .setText(row.head)
        .setColor(toneCss(row.tone))
        .setVisible(true)
        .setPosition(pad, y);
      y += head.height;
      detail
        .setText(row.detail)
        .setColor('#cfd8ea')
        .setWordWrapWidth(inner)
        .setVisible(true)
        .setPosition(pad + 8, y);
      y += detail.height + 7;
    });
    for (let i = m.rows.length; i < this.heads.length; i++) {
      this.heads[i]?.setVisible(false);
      this.details[i]?.setVisible(false);
    }
    y += 4;
    this.summary.setPosition(pad, y);
    y += this.summary.height + 8;
    if (m.note) {
      this.note.setVisible(true).setPosition(pad, y);
      y += this.note.height + 8;
    } else this.note.setVisible(false);
    y += 6;
    this.button.resize(Math.min(260, inner), 52);
    this.button.setPosition(pw / 2 - this.button.width / 2, y);
    y += 52 + pad;
    this.box.setSize(pw, y);
    const px = Math.round((w - pw) / 2);
    const py = Math.max(8, Math.round((h - y) / 2));
    // The sheet's children are positioned relative to the box; the box and children share one origin.
    this.box.setPosition(px, py);
    for (const child of this.root.list) {
      if (child === this.dim || child === this.box) continue;
      const c = child as unknown as { x: number; y: number };
      c.x += px;
      c.y += py;
    }
  }
}
