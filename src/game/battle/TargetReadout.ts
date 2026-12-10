import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ShotPreview } from '../../shared/battle';
import { DPR } from '../ui/display';
import { COLORS, FONT_MONO, FONT_STENCIL } from '../ui/theme';
import type { IsoRenderer } from './IsoRenderer';

const W = 132;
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
      .text(10, 6, '', { fontFamily: FONT_MONO, fontSize: '11px', color: COLORS.dangerCss })
      .setResolution(res);
    this.pct = scene.add
      .text(10, 14, '', { fontFamily: FONT_STENCIL, fontSize: '34px', color: '#ffffff' })
      .setResolution(res);
    this.sub = scene.add
      .text(10, 50, '', { fontFamily: FONT_MONO, fontSize: '11px', color: '#c9dde6' })
      .setResolution(res);
    this.root = scene.add
      .container(0, 0, [this.bg, this.label, this.pct, this.sub])
      .setDepth(950)
      .setVisible(false);
    this.drawBg();
  }

  private drawBg(): void {
    const g = this.bg;
    g.clear();
    g.fillStyle(0x12060a, 0.82).fillRect(0, 0, W, H);
    g.fillStyle(0xff4a3d, 0.14).fillRect(0, 0, W, 3);
    g.lineStyle(1, 0xff4a3d, 0.9).strokeRect(0.5, 0.5, W - 1, H - 1);
    g.lineStyle(2.5, 0xff4a3d, 1);
    const l = 9;
    for (const [x, y, sx, sy] of [
      [0, 0, 1, 1],
      [W, 0, -1, 1],
      [W, H, -1, -1],
      [0, H, 1, -1],
    ] as const) {
      g.beginPath()
        .moveTo(x, y + sy * l)
        .lineTo(x, y)
        .lineTo(x + sx * l, y)
        .strokePath();
    }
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
    this.sub.setText(t('battle.readout.sub', { crit: p.crit, min: p.damageMin, max: p.damageMax }));
    this.root.setVisible(true);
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
    const w = W * small;
    const h = H * small;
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
