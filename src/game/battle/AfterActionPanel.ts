import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textPx } from '../ui/theme';
import { HudButton } from './HudButton';
import type { AfterActionModel, Tone } from './afterAction';
import { isModal, mute } from '../access/model';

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
  private readonly story: Phaser.GameObjects.Text[] = [];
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
    isModal(mute(this.dim));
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
      onClick: () => {
        if (this.next === null) return this.onReturn();
        this.from = this.next;
        this.layout(this.size.w, this.size.h);
      },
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

  /** A report taller than the screen is read a page at a time: the first row shown, and where the next page starts. */
  private from = 0;
  private next: number | null = null;
  private size = { w: 0, h: 0 };

  get shown(): boolean {
    return this.root.visible;
  }

  show(model: AfterActionModel, w: number, h: number): void {
    this.model = model;
    this.from = 0;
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
    const story = m.story ?? [];
    while (this.story.length < story.length) {
      const line = this.scene.add
        .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(13), color: COLORS.text })
        .setResolution(DPR);
      this.story.push(line);
      this.root.add(line);
    }
    this.summary.setText(m.summary.join('\n')).setWordWrapWidth(inner);
    this.note.setText(m.note ?? '').setWordWrapWidth(inner);

    this.size = { w, h };
    let y = pad;
    this.title.setPosition(pw / 2, y);
    y += this.title.height + 2;
    this.subtitle.setPosition(pw / 2, y);
    y += this.subtitle.height + 12;
    // the rows, the summary and the note are blocks; those that do not fit above the button wait for the next page
    const blocks: {
      texts: Phaser.GameObjects.Text[];
      height: number;
      place: (at: number) => void;
    }[] = m.rows.map((row, i) => {
      const head = this.heads[i] as Phaser.GameObjects.Text;
      const detail = this.details[i] as Phaser.GameObjects.Text;
      head.setWordWrapWidth(inner).setText(row.head).setColor(toneCss(row.tone));
      detail.setText(row.detail).setColor('#cfd8ea').setWordWrapWidth(inner);
      return {
        texts: [head, detail],
        height: head.height + detail.height + 7,
        place: (at) => {
          head.setPosition(pad, at);
          detail.setPosition(pad + 8, at + head.height);
        },
      };
    });
    story.forEach((words, i) => {
      const line = this.story[i]!.setWordWrapWidth(inner).setText(words);
      blocks.push({
        texts: [line],
        height: line.height + 8,
        place: (at) => line.setPosition(pad, at + 4),
      });
    });
    blocks.push({
      texts: [this.summary],
      height: this.summary.height + 12,
      place: (at) => this.summary.setPosition(pad, at + 4),
    });
    if (m.note) {
      blocks.push({
        texts: [this.note],
        height: this.note.height + 8,
        place: (at) => this.note.setPosition(pad, at),
      });
    }
    for (const t_ of [...this.heads, ...this.details, ...this.story, this.summary, this.note])
      t_.setVisible(false);
    const room = h - 16 - y - 6 - 52 - pad;
    const all = blocks.reduce((sum, block) => sum + block.height, 0);
    if (all <= room) this.from = 0;
    let used = 0;
    let i = this.from;
    for (; i < blocks.length; i++) {
      const block = blocks[i]!;
      if (i > this.from && used + block.height > room) break;
      for (const t_ of block.texts) t_.setVisible(true);
      block.place(y + used);
      used += block.height;
    }
    this.next = i < blocks.length ? i : null;
    y += used + 6;
    this.button.setLabel(
      this.next === null ? (m.buttonKey ?? 'battle.after.return') : 'ui.access.more_words',
    );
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
