/**
 * The shuttle strip at the top of the war table: the countdown to the next run, what the run carries and the
 * last run's deliveries. Text comes from `shuttleStrip.ts`; this only places it.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO } from '../ui/theme';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { stripNeedsLayout } from './shuttleStrip';
import type { StripModel } from './shuttleStrip';

const PAD = 8;
const GAP = 2;

const makeText = (
  scene: Phaser.Scene,
  font: string,
  size: number,
  color: string,
  bold = false,
): Phaser.GameObjects.Text =>
  scene.add
    .text(0, 0, '', {
      fontFamily: font,
      fontSize: `${size}px`,
      color,
      ...(bold ? { fontStyle: 'bold' } : {}),
    })
    .setResolution(DPR);

const stripUnchanged = (a: StripModel | null, b: StripModel): boolean =>
  a !== null && a.countdown === b.countdown && !stripNeedsLayout(a, b) && a.due === b.due;

export class ShuttleStrip {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly countdown: Phaser.GameObjects.Text;
  private readonly manifest: Phaser.GameObjects.Text;
  private readonly cargo: Phaser.GameObjects.Text;
  private readonly last: Phaser.GameObjects.Text;
  private model: StripModel | null = null;
  private box = { x: 0, y: 0, w: 0 };
  /** Screen rectangle taken by the strip (zero height while hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH + 2);
    this.countdown = makeText(scene, FONT_DISPLAY, 22, COLORS.text, true).setDepth(HUD_DEPTH + 3);
    this.manifest = makeText(scene, FONT_MONO, 12, COLORS.holoCss, true)
      .setOrigin(1, 0)
      .setDepth(HUD_DEPTH + 3);
    this.cargo = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 3);
    this.last = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 3);
    this.objects.push(this.bg, this.countdown, this.manifest, this.cargo, this.last);
    this.setVisible(false);
  }

  setVisible(v: boolean): void {
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    if (!v) this.rect = { x: this.box.x, y: this.box.y, w: this.box.w, h: 0 };
  }

  /** The strip's current words (dev hook and tests). */
  snapshot(): StripModel | null {
    return this.model;
  }

  /** Set the words; lays out again only when something changed. Returns true when the height may have changed. */
  update(model: StripModel): boolean {
    const old = this.model;
    this.model = model;
    if (stripUnchanged(old, model)) return false;
    this.countdown.setText(model.countdown).setColor(model.due ? COLORS.amberCss : COLORS.text);
    // only the countdown ticked: its line keeps its height, so nothing needs placing again
    if (old && !stripNeedsLayout(old, model)) return false;
    this.manifest.setText(model.manifest);
    this.cargo.setText(model.cargo);
    this.last.setText(model.last ?? '').setVisible(this.bg.visible && model.last !== null);
    if (this.bg.visible) this.place(this.box.x, this.box.y, this.box.w);
    return true;
  }

  /** Put the strip at the top of a viewport width; returns its height. */
  place(x: number, y: number, w: number): number {
    this.box = { x, y, w };
    this.setVisible(true);
    const inner = Math.max(80, w - PAD * 2);
    this.countdown.setPosition(x + PAD, y + 5);
    this.manifest.setPosition(
      x + w - PAD,
      y + 5 + (this.countdown.height - this.manifest.height) / 2,
    );
    let cy = y + 5 + this.countdown.height + GAP;
    this.cargo.setWordWrapWidth(inner).setPosition(x + PAD, cy);
    cy += this.cargo.height + GAP;
    const hasLast = this.model?.last != null;
    this.last
      .setWordWrapWidth(inner)
      .setPosition(x + PAD, cy)
      .setVisible(hasLast);
    if (hasLast) cy += this.last.height + GAP;
    const h = Math.ceil(cy - y + 3);
    this.bg.setSize(w, h).setPosition(x, y);
    this.rect = { x, y, w, h };
    return h;
  }
}
