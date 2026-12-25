import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ShotPreview } from '../../shared/battle';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, THEME, fontPx, textScale } from '../ui/theme';
import type { IsoRenderer } from './IsoRenderer';

const W = 196;
const H = 66;

/**
 * The big hit-chance readout shown beside the target while aiming (XCOM-style). It follows the
 * target sprite every frame and is clamped to the board area. All text is string keys.
 */
export class TargetReadout {
  private readonly root: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly pct: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private targetId: string | null = null;
  private bounds = { x: 0, y: 0, w: 400, h: 400 };
  private avoid: () => { x: number; y: number; w: number; h: number }[] = () => [];

  constructor(scene: Phaser.Scene) {
    const res = Math.max(2, DPR * 1.5);
    this.bg = scene.add.graphics();
    this.label = scene.add
      .text(14, 6, '', { fontFamily: FONT_MONO, fontSize: fontPx(11), color: COLORS.textDim })
      .setResolution(res);
    this.pct = scene.add
      .text(14, 12, '', {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: fontPx(40),
        color: COLORS.text,
      })
      .setResolution(res);
    this.sub = scene.add
      .text(14, 50, '', { fontFamily: FONT_MONO, fontSize: fontPx(11), color: COLORS.textDim })
      .setResolution(res);
    this.root = scene.add
      .container(0, 0, [this.bg, this.label, this.pct, this.sub])
      .setDepth(950)
      .setVisible(false);
    this.drawBg();
  }

  private cardW = W;
  private cardH = H;

  private drawBg(): void {
    const g = this.bg;
    g.clear();
    g.fillStyle(COLORS.panel, THEME.highContrast ? 1 : 0.92).fillRect(0, 0, this.cardW, this.cardH);
    g.lineStyle(1, COLORS.steel, THEME.highContrast ? 1 : 0.7).strokeRect(
      0.5,
      0.5,
      this.cardW - 1,
      this.cardH - 1,
    );
    // Red accent strip on the left edge (shape cue as well as colour).
    g.fillStyle(COLORS.danger, 1).fillRect(0, 0, 5, this.cardH);
  }

  setBounds(x: number, y: number, w: number, h: number): void {
    this.bounds = { x, y, w, h };
  }

  /** Provide HUD panels the readout must not sit on. */
  setAvoid(fn: () => { x: number; y: number; w: number; h: number }[]): void {
    this.avoid = fn;
  }

  show(targetId: string, p: ShotPreview): void {
    this.targetId = targetId;
    this.label.setText(t('battle.readout.hit'));
    this.pct.setText(t('battle.readout.pct', { n: p.hit }));
    this.sub.setText(
      t('battle.readout.sub', { graze: p.graze, crit: p.crit, min: p.damageMin, max: p.damageMax }),
    );
    this.fitCard();
    this.root.setVisible(true);
  }

  /** The card is as large as its lines: the designed size, or more for a long line or large text. */
  private fitCard(): void {
    const large = textScale() > 1;
    if (large) {
      this.pct.setY(6 + this.label.height);
      this.sub.setY(this.pct.y + this.pct.height);
    }
    this.cardW = Math.max(W, this.label.width + 28, this.pct.width + 28, this.sub.width + 28);
    this.cardH = large ? Math.max(H, this.sub.y + this.sub.height + 6) : H;
    this.drawBg();
  }

  hide(): void {
    this.targetId = null;
    this.root.setVisible(false);
  }

  /** Follow the target's sprite (called every frame). */
  update(iso: IsoRenderer): void {
    if (!this.targetId) return;
    const s = iso.sprites.get(this.targetId);
    if (!s || !s.visible) {
      this.root.setVisible(false);
      return;
    }
    this.root.setVisible(true);
    const c = iso.toCanvas(s.gx, s.gy, s.gz);
    const k = iso.scale;
    // Centred above the target's health bar; below the feet when there is no room above.
    const small = this.bounds.w < 500 ? 0.82 : 1;
    this.root.setScale(small);
    const w = this.cardW * small;
    const h = this.cardH * small;
    const x = Phaser.Math.Clamp(
      c.x - w / 2,
      this.bounds.x + 4,
      Math.max(this.bounds.x + 4, this.bounds.x + this.bounds.w - w - 4),
    );
    let y = c.y - (s.headTop + 24) * k - h;
    if (y < this.bounds.y + 4) y = c.y + 14 * k;
    y = Phaser.Math.Clamp(
      y,
      this.bounds.y + 4,
      Math.max(this.bounds.y + 4, this.bounds.y + this.bounds.h - h - 4),
    );
    // Slide clear of HUD panels (try above, then below, the panel; stay inside the board area).
    let px = x;
    for (const r of this.avoid()) {
      if (px + w <= r.x || px >= r.x + r.w || y + h <= r.y || y >= r.y + r.h) continue;
      const above = r.y - h - 4;
      const below = r.y + r.h + 4;
      if (above >= this.bounds.y + 4) y = above;
      else if (below + h <= this.bounds.y + this.bounds.h) y = below;
      else px = Math.max(this.bounds.x + 4, r.x - w - 4);
    }
    this.root.setPosition(Math.round(px), Math.round(y));
  }
}
