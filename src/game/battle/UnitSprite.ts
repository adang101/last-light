import Phaser from 'phaser';
import { t } from '../../i18n';
import type { BattleUnit } from '../../shared/battle';
import type { ArtKind } from '../art/unitArt';
import { hasOwnCloakArt, statusIds, unitArtKind } from './battleFxModel';
import { fxKeys } from './fxArt';
import type { StatusId } from './fxArt';
import { getArt, type Pose, type UnitArt, type ShieldArt } from '../art/provider';
import { DPR } from '../ui/display';
import { FONT_MONO, PALETTE } from '../ui/theme';
import { depthOf, gridToScreen, type GridDims, type Rotation } from './iso';

/** Palette from the art direction: Corps olive and gunmetal, Vael pearl purple, silver and teal seams. */
export const UNIT_COLORS = {
  soldier: { main: 0x6b7d3a, dark: 0x3b4650, light: 0xd9d6c8, ring: 0xaab86a },
  vael: { main: 0x8f6fd0, dark: 0xc9cfe0, light: 0xf0ecff, ring: 0x2fe0cc },
  medicBand: PALETTE.classAccent.medic,
  teal: PALETTE.vaelTeal,
  hpGood: PALETTE.hpGood,
  hpMid: PALETTE.hpMid,
  hpLow: PALETTE.hpLow,
  /** Strip colours: squad blue (flag cap) vs Vael red (diamond cap), plus a pale-teal shield. */
  stripSquad: PALETTE.squad,
  stripVael: PALETTE.vael,
  stripShield: PALETTE.shieldPale,
} as const;

/** Height of the head above the feet in px at 1x, per art kind (bars and hit tests sit above it). A tile is 64 px wide, so a soldier (~0.95 tile) is ~38 px and a Warden (~1.2 tiles) ~47 px. */
const HEAD_TOP: Record<ArtKind, number> = {
  rifleman: 38,
  marksman: 38,
  heavy: 39,
  medic: 37,
  engineer: 38,
  scout: 37,
  mote: 23,
  skitter: 20,
  warden: 47,
  kel_vas: 60,
  sentry: 45,
  stalker: 37,
  stalker_cloak: 37,
  colossus: 50,
  colossus_enraged: 50,
  walker: 60,
  walker_crippled: 30,
  skiff: 54,
  hierarch: 56,
  turret: 19,
};

/** Strip height and caps in px at 1x. The strip is at most about 0.8 of a tile wide. */
/** Added to a unit's depth so its overlay sorts above every unit and block. */
const OVERLAY_DEPTH = 9500;
const STRIP_H = 5;
const CAP_W = 5;
const STRIP_MAX_HP_W = 38;

/** Chest height used for tracers and floating numbers. */
const CHEST: Record<ArtKind, number> = {
  rifleman: 20,
  marksman: 20,
  heavy: 19,
  medic: 20,
  engineer: 20,
  scout: 20,
  mote: 15,
  skitter: 9,
  warden: 23,
  kel_vas: 31,
  sentry: 25,
  stalker: 22,
  stalker_cloak: 22,
  colossus: 28,
  colossus_enraged: 28,
  walker: 36,
  walker_crippled: 16,
  skiff: 34,
  hierarch: 30,
  turret: 13,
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
  /** The art kind now worn: it changes with a Stalker's cloak, a Bulwark's rage and a Breaker's legs (`setLook`). */
  kind: ArtKind;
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
  private art: UnitArt;
  private shieldArt: ShieldArt | null;
  /** Set by the event player while the unit fires (overwatch also holds the aim pose). */
  aiming = false;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly figure: Phaser.GameObjects.Image;
  private bubble: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly statusGfx: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly glyph: Phaser.GameObjects.Text;
  private readonly bleedText: Phaser.GameObjects.Text;
  /**
   * Strips, class letter and bleed counter live in their own container (added to the world by the
   * renderer) that sorts above every unit, so a nearer unit never hides a strip behind its body.
   */
  readonly overlay: Phaser.GameObjects.Container;
  private bob: boolean;
  private lastRot: Rotation = 0;
  /** Overlay layout: class letter shown (selected / hovered), size factor and lift set by the declutter pass. */
  private labelled = false;
  private overlayDy = 0;
  private overlayK = 1;
  bleedTurns: number | null;

  constructor(scene: Phaser.Scene, unit: BattleUnit) {
    super(scene, 0, 0);
    this.unitId = unit.id;
    this.team = unit.team;
    this.defId = unit.defId;
    this.kind = unitArtKind(unit);
    this.gx = unit.pos.x + 0.5;
    this.gy = unit.pos.y + 0.5;
    this.hp = unit.hp;
    this.maxHp = unit.maxHp;
    this.shield = unit.shield;
    this.maxShield = unit.maxShield;
    this.status = unit.status;
    this.bleedTurns = unit.bleedTurns;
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
      .setTint(unit.team === 'enemy' ? PALETTE.vaelTeal : PALETTE.amber)
      .setScale(0.34)
      .setAlpha(0);
    this.statusGfx = scene.add.graphics();
    this.bars = scene.add.graphics();
    this.glyph = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: '10px', color: '#e8f6fa' })
      .setOrigin(0.5)
      .setResolution(Math.max(2, DPR * 1.5))
      .setStroke('#05101a', 3);
    this.bleedText = scene.add
      .text(0, -14, '', { fontFamily: FONT_MONO, fontSize: '11px', color: '#ffd6d0' })
      .setOrigin(0.5)
      .setResolution(Math.max(2, DPR * 1.5))
      .setStroke('#05101a', 3);
    this.add([this.shadow, this.figure, this.glow, this.bubble, this.statusGfx]);
    this.overlay = scene.add.container(0, 0, [this.bars, this.glyph, this.bleedText]);
    scene.add.existing(this);
    this.redraw();
  }

  override setVisible(value: boolean): this {
    super.setVisible(value);
    this.overlay?.setVisible(value);
    return this;
  }

  override destroy(fromScene?: boolean): void {
    this.overlay.destroy(fromScene);
    super.destroy(fromScene);
  }

  /** Top of the head in px above the feet (for hit tests). */
  get headTop(): number {
    return HEAD_TOP[this.kind];
  }

  /** Copy mutable fields from engine state (used on sync after an animation). */
  syncFrom(u: BattleUnit, buffs: readonly StatusId[] = []): void {
    this.setLook(unitArtKind(u));
    this.setStatuses(statusIds(u, new Map([[u.id, [...buffs]]])));
    this.hp = u.hp;
    this.maxHp = u.maxHp;
    this.shield = u.shield;
    this.maxShield = u.maxShield;
    this.status = u.status;
    this.bleedTurns = u.bleedTurns;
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
    this.overlay
      .setPosition(this.x, this.y)
      .setDepth(OVERLAY_DEPTH + this.depth)
      .setAlpha(this.alpha);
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
        this.bubble.setAlpha(0.26 + k * 0.24);
        if (!this.shieldArt) this.bubble.setAngle(Math.sin(timeMs / 1400) * 3);
      } else {
        this.bubble.setAlpha(0.36).setAngle(0);
      }
    }
    if (this.team === 'enemy' && this.status === 'active') {
      this.glow.setAlpha(anim ? 0.13 + 0.1 * Math.sin(timeMs / 360 + this.gy * 2) : 0.15);
    }
  }

  private cloaked = false;

  /** A cloaked unit that is in sight shows faint and teal (it is a shimmer, not a body). */
  setCloaked(on: boolean): void {
    if (hasOwnCloakArt(this.kind)) on = false; // a Stalker's cloak is its own atlas (setLook), not a tint
    if (this.cloaked === on) return;
    this.cloaked = on;
    this.redraw();
  }

  /** Wear another art kind (a Stalker's cloak on or off, an enraged Bulwark, a Breaker with its legs gone). */
  setLook(kind: ArtKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    const provider = getArt();
    this.art = provider.unitArt(kind);
    const shield = provider.shieldArt(kind);
    this.frame = '';
    this.figure
      .setTexture(this.art.key, this.art.frame('idle', this.facing.x, this.facing.y, this.lastRot))
      .setOrigin(this.art.originX, this.art.originY)
      .setScale(this.art.scale);
    this.shadow.setVisible(!this.art.baked);
    if (shield && this.shieldArt) {
      this.bubble
        .setTexture(shield.key)
        .setOrigin(shield.originX, shield.originY)
        .setScale(shield.scale);
      this.shieldArt = shield;
    }
    this.bob = kind === 'mote';
    this.redraw();
  }

  private statuses: StatusId[] = [];
  private readonly statusImgs: Phaser.GameObjects.Image[] = [];

  /** The status markers over the strip (suppressed, marked, enraged, ...). */
  setStatuses(ids: StatusId[]): void {
    if (ids.length === this.statuses.length && ids.every((id, i) => id === this.statuses[i]))
      return;
    this.statuses = ids;
    this.drawStatusIcons();
  }

  private drawStatusIcons(): void {
    const show = this.status === 'active' ? this.statuses : [];
    const k = this.overlayK;
    const size = 18 * k;
    const step = 15 * k;
    const y = -(HEAD_TOP[this.kind] + 8) - this.overlayDy - 4 * k - size / 2;
    const x0 = (-(show.length - 1) * step) / 2;
    show.forEach((id, i) => {
      const key = fxKeys.status(id);
      let img = this.statusImgs[i];
      if (!img) {
        img = this.scene.add.image(0, 0, key);
        this.overlay.add(img);
        this.statusImgs[i] = img;
      }
      if (!this.scene.textures.exists(key)) {
        img.setVisible(false);
        return;
      }
      img
        .setTexture(key)
        .setDisplaySize(size, size)
        .setPosition(x0 + i * step, y)
        .setVisible(true);
    });
    for (let i = show.length; i < this.statusImgs.length; i++)
      this.statusImgs[i]?.setVisible(false);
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
    if (this.cloaked) this.figure.setAlpha(0.55).setTint(PALETTE.vaelTeal);
    else this.figure.clearTint();
    this.glow.setVisible(this.team === 'enemy' && this.status === 'active');
    this.bubble.setVisible(this.maxShield > 0 && this.shield > 0 && this.status === 'active');
    this.drawStatus();
    this.drawBars();
    this.glyph.setText(this.status === 'active' ? t(`battle.glyph.${this.defId}`) : '');
    this.bleedText.setText(downed && this.bleedTurns !== null ? String(this.bleedTurns) : '');
  }

  /** Strip metrics in overlay units (before the size factor). */
  private stripMetrics(): { hpW: number; pipW: number; gap: number; shW: number; total: number } {
    const n = Math.max(1, this.maxHp);
    const gap = 1;
    const pipW = Math.min(4.5, (STRIP_MAX_HP_W - (n - 1) * gap) / n);
    const hpW = n * pipW + (n - 1) * gap;
    const shW = this.maxShield > 0 && this.shield > 0 ? 10 : 0;
    const total = CAP_W + 2 + hpW + (shW > 0 ? 3 + shW : 0);
    return { hpW, pipW, gap, shW, total };
  }

  private statusIcons(): number {
    return Number(this.overwatch) + Number(this.hunkered) + Number(this.panicked);
  }

  /** Container-local bounds of the strip, label and status glyphs for a layout (declutter pass). */
  overlayRect(
    labelled: boolean,
    k: number,
    dy: number,
  ): { l: number; r: number; t: number; b: number } {
    const m = this.stripMetrics();
    const y = -(HEAD_TOP[this.kind] + 8) * 1 - dy + this.y;
    const half = (m.total * k) / 2;
    const left = this.x - half - (labelled ? 9 * k : 0);
    const right = this.x + half + this.statusIcons() * 9 * k;
    return { l: left - 1, r: right + 1, t: y - 3 * k, b: y + (STRIP_H + 2) * k };
  }

  /** Set the strip size factor, label visibility and lift (the declutter pass decides). */
  setOverlayLayout(labelled: boolean, k: number, dy: number): void {
    if (labelled === this.labelled && k === this.overlayK && dy === this.overlayDy) return;
    this.labelled = labelled;
    this.overlayK = k;
    this.overlayDy = dy;
    this.drawBars();
  }

  private drawStatus(): void {
    const g = this.statusGfx;
    g.clear();
    if (this.status !== 'downed') return;
    g.lineStyle(2, UNIT_COLORS.hpLow, 1).strokeEllipse(0, 0, 44, 20);
    g.lineBetween(-6, -4, 6, 4).lineBetween(-6, 4, 6, -4);
  }

  private drawBars(): void {
    const g = this.bars;
    g.clear();
    this.glyph.setVisible(false);
    this.drawStatusIcons();
    // Only living, standing units carry a strip (downed units show the marker and bleed counter).
    if (this.status !== 'active') return;
    const k = this.overlayK;
    const m = this.stripMetrics();
    const h = STRIP_H * k;
    const y = -(HEAD_TOP[this.kind] + 8) - this.overlayDy;
    const x0 = (-m.total * k) / 2;
    const side = this.team === 'player' ? UNIT_COLORS.stripSquad : UNIT_COLORS.stripVael;
    const lostCol = 0x1b2530;
    // Dark outline so the strip reads over bright ground.
    g.fillStyle(PALETTE.backing, 0.9).fillRoundedRect(
      x0 - 1.5 * k,
      y - 1.5 * k,
      m.total * k + 3 * k,
      h + 3 * k,
      1.5,
    );
    // Side cap: squad = flag pointing right, Vael = diamond (shape, not only colour).
    g.fillStyle(side, 1);
    const cw = CAP_W * k;
    if (this.team === 'player') g.fillTriangle(x0, y, x0, y + h, x0 + cw, y + h / 2);
    else
      g.fillTriangle(x0, y + h / 2, x0 + cw / 2, y, x0 + cw, y + h / 2).fillTriangle(
        x0,
        y + h / 2,
        x0 + cw / 2,
        y + h,
        x0 + cw,
        y + h / 2,
      );
    // HP pips.
    const px = x0 + (CAP_W + 2) * k;
    for (let i = 0; i < this.maxHp; i++) {
      g.fillStyle(i < this.hp ? side : lostCol, i < this.hp ? 1 : 0.9);
      g.fillRect(px + i * (m.pipW + m.gap) * k, y, m.pipW * k, h);
    }
    // Shield segment after the HP pips.
    if (m.shW > 0) {
      const sx = px + (m.hpW + 3) * k;
      const f = Phaser.Math.Clamp(this.shield / this.maxShield, 0, 1);
      g.fillStyle(lostCol, 0.9).fillRect(sx, y, m.shW * k, h);
      g.fillStyle(UNIT_COLORS.stripShield, 1).fillRect(sx, y, m.shW * k * f, h);
    }
    // Status glyphs beside the strip.
    let ix = x0 + m.total * k + 5 * k;
    const cy = y + h / 2;
    const dark = (x: number) => g.fillStyle(PALETTE.backing, 0.9).fillCircle(x, cy, 4.2 * k);
    if (this.overwatch) {
      dark(ix);
      g.lineStyle(1.2 * k, PALETTE.amber, 1).strokeEllipse(ix, cy, 6.4 * k, 3.4 * k);
      g.fillStyle(PALETTE.amber, 1).fillCircle(ix, cy, 1.2 * k);
      ix += 9 * k;
    }
    if (this.hunkered) {
      dark(ix);
      g.lineStyle(1.3 * k, 0x9ecbff, 1);
      g.beginPath()
        .moveTo(ix - 2.6 * k, cy - 2.4 * k)
        .lineTo(ix + 2.6 * k, cy - 2.4 * k)
        .lineTo(ix + 2.6 * k, cy + 0.6 * k)
        .lineTo(ix, cy + 3 * k)
        .lineTo(ix - 2.6 * k, cy + 0.6 * k)
        .closePath()
        .strokePath();
      ix += 9 * k;
    }
    if (this.panicked) {
      dark(ix);
      g.lineStyle(1.4 * k, 0xff9a3c, 1);
      g.beginPath()
        .moveTo(ix - 1 * k, cy - 3 * k)
        .lineTo(ix + 1.6 * k, cy - 0.4 * k)
        .lineTo(ix - 1.6 * k, cy + 0.4 * k)
        .lineTo(ix + 1 * k, cy + 3 * k)
        .strokePath();
    }
    // Class letter: only for the selected or hovered unit, attached to the strip's left.
    if (this.labelled) {
      this.glyph
        .setFontSize(`${Math.round(9 * k)}px`)
        .setPosition(x0 - 4 * k, cy)
        .setVisible(true);
    }
  }
}
