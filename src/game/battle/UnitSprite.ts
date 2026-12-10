import Phaser from 'phaser';
import { t } from '../../i18n';
import type { BattleUnit } from '../../shared/battle';
import { artKindFor, type ArtKind } from '../art/unitArt';
import { getArt, type Pose, type UnitArt, type ShieldArt } from '../art/provider';
import { DPR } from '../ui/display';
import { FONT_MONO } from '../ui/theme';
import { depthOf, gridToScreen, type GridDims, type Rotation } from './iso';

/** Palette from the art direction: Corps olive and gunmetal, Vael pearl purple, silver and teal seams. */
export const UNIT_COLORS = {
  soldier: { main: 0x6b7d3a, dark: 0x3b4650, light: 0xd9d6c8, ring: 0xaab86a },
  vael: { main: 0x8f6fd0, dark: 0xc9cfe0, light: 0xf0ecff, ring: 0x2fe0cc },
  medicBand: 0x3cc46a,
  teal: 0x2fe0cc,
  hpGood: 0x7bd36b,
  hpMid: 0xffb23e,
  hpLow: 0xff4a3d,
} as const;

/** Height of the head above the feet in px, per art kind (bars and hit tests sit above it). */
const HEAD_TOP: Record<ArtKind, number> = {
  rifleman: 57,
  marksman: 61,
  heavy: 59,
  medic: 57,
  engineer: 59,
  scout: 60,
  mote: 38,
  skitter: 30,
  warden: 68,
};

/** Chest height used for tracers and floating numbers. */
const CHEST: Record<ArtKind, number> = {
  rifleman: 33,
  marksman: 33,
  heavy: 32,
  medic: 33,
  engineer: 33,
  scout: 33,
  mote: 26,
  skitter: 15,
  warden: 36,
};

/**
 * One unit on the board, drawn as a pre-rendered sprite (four screen facings) with a soft shadow, an
 * energy-shield bubble for shielded units and a small status / health readout. Class silhouettes differ
 * by SHAPE (wide Heavy, cloaked long-rifle Marksman, packed and banded Medic; floating orb Mote, hunched
 * Skitter, tall shield-bearing Warden) and by a class letter, so nothing relies on colour alone.
 */
export class UnitSprite extends Phaser.GameObjects.Container {
  readonly unitId: string;
  readonly team: BattleUnit['team'];
  readonly defId: string;
  readonly kind: ArtKind;
  /** Continuous grid position (tweened while moving) and height in levels. */
  gx: number;
  gy: number;
  gz = 0;
  /** Temporary horizontal offset (hit shake), in px. */
  fxX = 0;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  status: BattleUnit['status'];
  overwatch = false;
  hunkered = false;
  panicked = false;
  /** Facing as a grid direction (a step of the engine grid). */
  facing = { x: 0, y: -1 };
  /** Shimmer on shield bubbles and Vael glow. Turned off by reduce motion. */
  animate = true;
  private frame = '';
  private readonly art: UnitArt;
  private readonly shieldArt: ShieldArt | null;
  /** Set by the event player while the unit fires (overwatch also holds the aim pose). */
  aiming = false;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly figure: Phaser.GameObjects.Image;
  private readonly bubble: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly statusGfx: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly glyph: Phaser.GameObjects.Text;
  private readonly bob: boolean;
  private lastRot: Rotation = 0;
  private compact = false;
  private overlayDy = 0;

  constructor(scene: Phaser.Scene, unit: BattleUnit) {
    super(scene, 0, 0);
    this.unitId = unit.id;
    this.team = unit.team;
    this.defId = unit.defId;
    this.kind = artKindFor(unit.defId, unit.team);
    this.gx = unit.pos.x + 0.5;
    this.gy = unit.pos.y + 0.5;
    this.hp = unit.hp;
    this.maxHp = unit.maxHp;
    this.shield = unit.shield;
    this.maxShield = unit.maxShield;
    this.status = unit.status;
    this.bob = this.kind === 'mote';
    this.facing = unit.team === 'player' ? { x: 0, y: -1 } : { x: 0, y: 1 };

    const provider = getArt();
    this.art = provider.unitArt(this.kind);
    this.shieldArt = provider.shieldArt(this.kind);
    this.shadow = scene.add
      .image(0, 0, 'fx_shadow')
      .setScale(this.kind === 'warden' ? 0.62 : 0.5)
      .setVisible(!this.art.baked); // 3D frames carry their own cast and contact shadow
    this.figure = scene.add
      .image(0, 0, this.art.key, this.art.frame('idle', this.facing.x, this.facing.y, 0))
      .setOrigin(this.art.originX, this.art.originY)
      .setScale(this.art.scale);
    this.bubble = this.shieldArt
      ? scene.add
          .image(0, 0, this.shieldArt.key)
          .setOrigin(this.shieldArt.originX, this.shieldArt.originY)
          .setScale(this.shieldArt.scale)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false)
      : scene.add
          .image(0, -CHEST[this.kind] + 2, 'fx_bubble')
          .setScale((this.kind === 'warden' ? 58 : this.kind === 'skitter' ? 40 : 46) / 192)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false);
    this.glow = scene.add
      .image(0, -CHEST[this.kind], 'fx_glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(unit.team === 'enemy' ? 0x2fe0cc : 0xffb23e)
      .setScale(0.34)
      .setAlpha(0);
    this.statusGfx = scene.add.graphics();
    this.bars = scene.add.graphics();
    this.glyph = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: '10px', color: '#e8f6fa' })
      .setOrigin(0.5)
      .setResolution(Math.max(2, DPR * 1.5));
    this.add([
      this.shadow,
      this.figure,
      this.glow,
      this.bubble,
      this.statusGfx,
      this.bars,
      this.glyph,
    ]);
    scene.add.existing(this);
    this.redraw();
  }

  /** Top of the head in px above the feet (for hit tests). */
  get headTop(): number {
    return HEAD_TOP[this.kind];
  }

  /** Copy mutable fields from engine state (used on sync after an animation). */
  syncFrom(u: BattleUnit): void {
    this.hp = u.hp;
    this.maxHp = u.maxHp;
    this.shield = u.shield;
    this.maxShield = u.maxShield;
    this.status = u.status;
    this.overwatch = u.overwatch;
    this.hunkered = u.hunkered;
    this.panicked = u.panicked;
    this.redraw();
  }

  /** Turn toward a grid point (continuous coordinates). */
  faceToward(gx: number, gy: number): void {
    const dx = gx - this.gx;
    const dy = gy - this.gy;
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
    this.facing = { x: dx, y: dy };
  }

  /** Position and depth from the current grid position and camera rotation. */
  place(rot: Rotation, dims: GridDims): void {
    const p = gridToScreen(this.gx, this.gy, this.gz, rot, dims);
    this.setPosition(p.x + this.fxX, p.y);
    // Slightly above blocks on the same tile so a unit never hides behind its own tile's object.
    this.setDepth(depthOf(this.gx, this.gy, rot, dims) + 0.02);
    this.lastRot = rot;
    this.updateFrame();
  }

  /** Current pose: downed units lie down, units that are shooting or on overwatch hold their weapon up. */
  get pose(): Pose {
    if (this.status === 'downed') return 'downed';
    return this.aiming || this.overwatch ? 'aim' : 'idle';
  }

  private updateFrame(): void {
    const f = this.art.frame(this.pose, this.facing.x, this.facing.y, this.lastRot);
    if (f !== this.frame) {
      this.frame = f;
      this.figure.setFrame(f);
    }
  }

  /** Screen point of the unit's chest, in container-local px (for tracers and floating text). */
  get chestY(): number {
    return -CHEST[this.kind];
  }

  tick(timeMs: number, reduceMotion: boolean): void {
    const anim = this.animate && !reduceMotion;
    if (this.bob && anim) {
      const b = Math.sin(timeMs / 300 + this.gx * 3) * 2.2;
      this.figure.y = b;
      this.glow.y = -CHEST[this.kind] + b;
      if (this.shieldArt) this.bubble.y = b;
    } else {
      this.figure.y = 0;
      this.glow.y = -CHEST[this.kind];
    }
    if (this.bubble.visible) {
      if (anim) {
        const k = 0.5 + 0.5 * Math.sin(timeMs / 420 + this.gx * 2);
        this.bubble.setAlpha(0.3 + k * 0.3);
        if (!this.shieldArt) this.bubble.setAngle(Math.sin(timeMs / 1400) * 3);
      } else {
        this.bubble.setAlpha(0.42).setAngle(0);
      }
    }
    if (this.team === 'enemy' && this.status === 'active') {
      this.glow.setAlpha(anim ? 0.13 + 0.1 * Math.sin(timeMs / 360 + this.gy * 2) : 0.15);
    }
  }

  redraw(): void {
    const downed = this.status === 'downed';
    if (this.art.baked) {
      this.figure.setAngle(0).setAlpha(downed ? 0.92 : 1);
      this.figure.x = 0;
      this.updateFrame();
    } else {
      this.figure.setAngle(downed ? 84 : 0).setAlpha(downed ? 0.88 : 1);
      // A downed body lies on its side: centre it on the tile marker instead of pivoting about the feet.
      this.figure.x = downed ? -HEAD_TOP[this.kind] * 0.45 : 0;
    }
    this.glow.setVisible(this.team === 'enemy' && this.status === 'active');
    this.bubble.setVisible(this.maxShield > 0 && this.shield > 0 && this.status === 'active');
    this.drawStatus();
    this.drawBars();
    this.glyph.setText(this.status === 'active' ? t(`battle.glyph.${this.defId}`) : '');
  }

  private barY(): number {
    return -(HEAD_TOP[this.kind] + 9) - this.overlayDy;
  }

  /** Container-local bounds of the badge and bars for a layout (used by the declutter pass). */
  overlayRect(compact: boolean, dy: number): { l: number; r: number; t: number; b: number } {
    const y = -(HEAD_TOP[this.kind] + 9) - dy + this.y;
    const x = this.x;
    return compact
      ? { l: x - 18, r: x + 12, t: y - 2, b: y + 7 }
      : { l: x - 27, r: x + 23, t: y - (this.maxShield > 0 ? 6 : 3), b: y + 9 };
  }

  /** Switch between the full overlay and compact pips, and lift it clear of neighbours. */
  setOverlayLayout(compact: boolean, dy: number): void {
    if (compact === this.compact && dy === this.overlayDy) return;
    this.compact = compact;
    this.overlayDy = dy;
    this.drawBars();
    this.glyph.setFontSize(compact ? '8px' : '10px');
  }

  private drawStatus(): void {
    const g = this.statusGfx;
    g.clear();
    if (this.status === 'dead') return;
    const top = -HEAD_TOP[this.kind];
    if (this.status === 'downed') {
      g.lineStyle(2, UNIT_COLORS.hpLow, 1).strokeEllipse(0, 0, 44, 20);
      g.lineBetween(-6, -4, 6, 4).lineBetween(-6, 4, 6, -4);
      return;
    }
    const ix = this.kind === 'heavy' ? 24 : 18;
    if (this.overwatch) {
      // Eye icon: amber almond with a pupil.
      g.fillStyle(0x05070c, 0.8).fillRoundedRect(ix - 9, top + 2 - 7, 22, 14, 3);
      g.lineStyle(1.5, 0xffb23e, 1).strokeEllipse(ix + 2, top + 2, 14, 7);
      g.fillStyle(0xffb23e, 1).fillCircle(ix + 2, top + 2, 2.4);
    }
    if (this.hunkered) {
      g.lineStyle(3, 0x9ecbff);
      g.beginPath().moveTo(-17, -6).lineTo(-21, -6).lineTo(-21, -34).lineTo(-17, -34).strokePath();
      g.beginPath().moveTo(17, -6).lineTo(21, -6).lineTo(21, -34).lineTo(17, -34).strokePath();
    }
    if (this.panicked) {
      g.lineStyle(2, 0xff9a3c);
      g.beginPath()
        .moveTo(-16, top - 2)
        .lineTo(-12, top + 5)
        .lineTo(-16, top + 5)
        .lineTo(-12, top + 12)
        .strokePath();
    }
  }

  private drawBars(): void {
    const g = this.bars;
    g.clear();
    // Only living, standing units carry a badge and bar (downed units show the marker instead).
    if (this.status !== 'active') return;
    const frac = this.maxHp > 0 ? Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1) : 0;
    const color =
      frac > 0.6 ? UNIT_COLORS.hpGood : frac > 0.3 ? UNIT_COLORS.hpMid : UNIT_COLORS.hpLow;
    const y = this.barY();
    const edge = this.team === 'player' ? 0x6fe9ff : 0x2fe0cc;
    if (this.compact) {
      const x = -8;
      g.fillStyle(0x05101a, 0.92).fillRect(x - 10, y - 1, 9, 9);
      g.lineStyle(1, edge, 0.9).strokeRect(x - 10, y - 1, 9, 9);
      g.fillStyle(0x05101a, 0.88).fillRect(x, y + 1, 22, 4);
      g.fillStyle(color).fillRect(x + 0.5, y + 1.5, 21 * frac, 3);
      if (this.maxShield > 0 && this.shield > 0)
        g.fillStyle(UNIT_COLORS.teal).fillRect(
          x,
          y - 1,
          22 * Phaser.Math.Clamp(this.shield / this.maxShield, 0, 1),
          1.5,
        );
      this.glyph.setPosition(x - 5.5, y + 3.5);
      return;
    }
    const w = 32;
    const x = -w / 2 + 6;
    // Class-letter badge.
    g.fillStyle(0x05101a, 0.92).fillRect(x - 17, y - 3, 12, 12);
    g.lineStyle(1, edge, 0.9).strokeRect(x - 17, y - 3, 12, 12);
    g.fillStyle(0x05101a, 0.88).fillRect(x - 1, y - 1, w + 2, 7);
    g.fillStyle(color).fillRect(x, y, w * frac, 5);
    // One notch per 2 HP so the number of hits left is countable without colour.
    g.fillStyle(0x05101a, 0.95);
    for (let hp = 2; hp < this.maxHp; hp += 2) g.fillRect(x + (w * hp) / this.maxHp - 0.5, y, 1, 5);
    if (this.maxShield > 0) {
      g.fillStyle(0x05101a, 0.88).fillRect(x - 1, y - 5, w + 2, 5);
      g.fillStyle(UNIT_COLORS.teal).fillRect(
        x,
        y - 4,
        w * Phaser.Math.Clamp(this.shield / this.maxShield, 0, 1),
        3,
      );
    }
    this.glyph.setPosition(x - 11, y + 3);
  }
}
