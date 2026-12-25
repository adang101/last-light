import Phaser from 'phaser';
import { t } from '../../i18n';
import type { BattleUnit } from '../../shared/battle';
import type { ArtKind } from '../art/unitArt';
import { hasOwnCloakArt, statusIds, unitArtKind, unitPixelKind } from './battleFxModel';
import { fxKeys } from './fxArt';
import type { StatusId } from './fxArt';
import { facingIndex, getArt, type ShieldArt } from '../art/provider';
import { frameName, type PixelUnitKind } from '../pixel/atlas';
import { HULL_BOX, PLOUGH_CORE, PLOUGH_IDLE_PACE, PLOUGH_PACE, isPlough } from './ploughRig';
import {
  MOVE_HOLD_MS,
  flashStart,
  idlePhase,
  isHitFlash,
  selectPose,
  type PoseInput,
} from './pixelPose';
import { ensurePixelNow, pixelUnitArt, type PixelUnitArt } from './pixelUnits';
import { DPR } from '../ui/display';
import { FONT_MONO, PALETTE } from '../ui/theme';
import { depthOf, gridToScreen, type GridDims, type Rotation } from './iso';
import { wave } from '../motion';

/** Palette from the art direction: Corps olive and gunmetal, Vael pearl purple, silver and teal seams. */
export const UNIT_COLORS = {
  soldier: { main: 0x6b7d3a, dark: 0x3b4650, light: 0xd9d6c8, ring: 0xaab86a },
  vael: { main: 0x8f6fd0, dark: 0xc9cfe0, light: 0xf0ecff, ring: 0x2fe0cc },
  medicBand: PALETTE.classAccent.medic,
  teal: PALETTE.vaelTeal,
  get hpGood() {
    return PALETTE.hpGood;
  },
  get hpMid() {
    return PALETTE.hpMid;
  },
  get hpLow() {
    return PALETTE.hpLow;
  },
  /** Strip colours: squad blue (flag cap) vs Vael red (diamond cap), plus a pale-teal shield. */
  get stripSquad() {
    return PALETTE.squad;
  },
  get stripVael() {
    return PALETTE.vael;
  },
  stripShield: PALETTE.shieldPale,
} as const;

/** Strip height and caps in px at 1x. The strip is at most about 0.8 of a tile wide. */
/** Added to a unit's depth so its overlay sorts above every unit and block. */
const OVERLAY_DEPTH = 9500;
const STRIP_H = 5;
const CAP_W = 5;
const STRIP_MAX_HP_W = 38;
/** The face of a figure, which other units' strips keep off: half its width, and how far below the head top. */
const FACE_HALF_W = 13;
const FACE_H = 18;
/** How far under the feet a strip sits when over the head it would cover a face. */
const UNDER_Y = 10;
/** More hit points than this are one bar of STRIP_BOSS_W px, not pips. */
const STRIP_MAX_PIPS = 19;
const STRIP_BOSS_W = 72;

/**
 * One unit on the board, drawn as a pre-rendered sprite (four screen facings) with a soft shadow, an
 * energy-shield bubble for shielded units and a small status / health readout. Class silhouettes differ
 * by SHAPE (wide Heavy, cloaked long-rifle Marksman, packed and banded Medic; floating orb Mote, hunched
 * Skitter, tall shield-bearing Warden) and by a class letter, so nothing relies on colour alone.
 */
/**
 * The known-but-unseen machine: a dim teal ghost of itself, its plates still readable, over a teal ring. It reads
 * over unexplored black and over ground, and cannot be taken for a part that is seen.
 */
const SILHOUETTE_SHADE = 0x4fb8c0;
const SILHOUETTE_TINT = 0x3e8f96;
const SILHOUETTE_ALPHA = 0.8;

export class UnitSprite extends Phaser.GameObjects.Container {
  readonly unitId: string;
  readonly team: BattleUnit['team'];
  readonly defId: string;
  /** The art kind now worn (sizes the shield bubble): it changes with a Stalker's cloak, a Bulwark's rage and a Breaker's legs (`setLook`). */
  kind: ArtKind;
  /** The pixel kind drawn now (same state looks). */
  pixelKind: PixelUnitKind;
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
  private art: PixelUnitArt;
  private shieldArt: ShieldArt | null;
  /** Set by the event player while the unit fires (overwatch also holds the aim pose). */
  aiming = false;
  /** Laying the mortar (the Plough's wind-up): the aim pose, no shot yet. */
  laying = false;
  /** Extra px down the screen (the Plough's hull coming down). */
  fall = 0;
  /** Part of the Plough: its wreck stays on the board, and a leg always turns to its core. */
  readonly machine: boolean;
  private veil = 1;
  private wasAiming = false;
  private shotAt: number | null = null;
  private hitAt: number | null = null;
  private lastGx = 0;
  private lastGy = 0;
  private movedAt = -1e9;
  private readonly phaseMs: number;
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
  private overlayDx = 0;
  private overlayK = 1;
  bleedTurns: number | null;
  /** Shown as a shape only: known, not seen. */
  silhouette = false;
  private shift = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, unit: BattleUnit) {
    super(scene, 0, 0);
    this.unitId = unit.id;
    this.team = unit.team;
    this.defId = unit.defId;
    this.machine = isPlough(unit);
    this.kind = unitArtKind(unit);
    this.pixelKind = unitPixelKind(unit);
    this.phaseMs = idlePhase(unit.id);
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
    this.art = this.loadArt(this.pixelKind);
    this.shieldArt = provider.shieldArt(this.kind);
    this.shadow = scene.add.image(0, 0, this.art.key, 'shadow').setOrigin(0, 0);
    this.placeShadow();
    this.figure = scene.add
      .image(0, 0, this.art.key, this.frameNow(0))
      .setOrigin(this.art.originX, this.art.originY)
      .setScale(this.art.scale);
    this.bubble = this.shieldArt
      ? scene.add
          .image(0, 0, this.shieldArt.key)
          .setOrigin(this.shieldArt.originX, this.shieldArt.originY)
          .setScale(this.shieldArt.scale)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false)
      : scene.add.image(0, 0, 'fx_bubble').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.fitBubble();
    this.glow = scene.add
      .image(0, -this.chestPx, 'fx_glow')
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
    this.overlay?.setVisible(value && !this.silhouette);
    return this;
  }

  /**
   * Known but not seen (M4g: the Plough): a flat shape with no strip, over a ring on the ground it stands on. It
   * cannot be tapped.
   */
  setSilhouette(on: boolean): void {
    if (on === this.silhouette) return;
    this.silhouette = on;
    this.overlay.setVisible(this.visible && !on);
    this.shadow.setVisible(!on);
    this.figure.setAlpha(on ? SILHOUETTE_ALPHA : this.cloaked ? 0.55 : this.veil);
    this.updateFrame();
    this.redraw();
  }

  /** Screen-clear offset for the strip, in container-local px (a control is where it would be). */
  setOverlayShift(x: number, y: number): void {
    this.shift = { x, y };
    this.overlay.setPosition(this.x + x, this.y + y);
  }

  override destroy(fromScene?: boolean): void {
    this.overlay.destroy(fromScene);
    super.destroy(fromScene);
  }

  /** Top of the head in px above the feet (for hit tests). */
  get headTop(): number {
    return this.headTopPx;
  }

  /** Copy mutable fields from engine state (used on sync after an animation). */
  syncFrom(u: BattleUnit, buffs: readonly StatusId[] = [], exposed = false): void {
    this.setLook(unitArtKind(u), unitPixelKind(u, exposed));
    this.laying = false;
    this.fall = 0;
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
    // Whole world px = whole screen px at the integer zooms, so the pixels never shimmer.
    this.setPosition(Math.round(p.x + this.fxX), Math.round(p.y + this.fall));
    // Slightly above blocks on the same tile so a unit never hides behind its own tile's object.
    // A wreck of the Plough lies flat: whoever stands on its tile is drawn over it.
    this.setDepth(depthOf(this.gx, this.gy, rot, dims) + (this.wrecked ? -0.3 : 0.02));
    this.overlay
      .setPosition(this.x + this.shift.x, this.y + this.shift.y)
      .setDepth(OVERLAY_DEPTH + this.depth)
      .setAlpha(this.alpha);
    this.lastRot = rot;
    this.updateFrame();
  }

  /** A fallen part of the Plough, still on the board. */
  get wrecked(): boolean {
    return this.machine && this.status === 'dead';
  }

  /** The box a finger hits, px from the feet: half width, top and bottom (up is positive). */
  get hitBox(): { half: number; top: number; bottom: number } {
    if (this.defId === PLOUGH_CORE) return { ...HULL_BOX };
    if (this.machine) return { half: 17, top: 84, bottom: -10 };
    // Units are small (about half a tile wide), so the box is generous: a finger lands on the figure or just above it.
    return { half: 19, top: this.headTop + 6, bottom: -9 };
  }

  /** See-through (0..1) while a soldier stands behind the hull. */
  setVeil(alpha: number): void {
    if (alpha === this.veil) return;
    this.veil = alpha;
    if (!this.silhouette) this.figure.setAlpha(this.cloaked ? 0.55 : alpha);
  }

  /** Current pose: downed units lie down, units that are shooting or on overwatch hold their weapon up. */
  get pose(): string {
    return selectPose(this.poseInput(this.scene.time.now)).pose;
  }

  /** The art for a pixel kind; one that was never prepared (a unit joining mid-battle) is baked on the spot. */
  private loadArt(kind: PixelUnitKind): PixelUnitArt {
    ensurePixelNow(this.scene, kind);
    return pixelUnitArt(kind);
  }

  private placeShadow(): void {
    const f = this.art.file;
    const [, , w, h] = f.frames.shadow as [number, number, number, number];
    this.shadow.setOrigin(f.shadowAnchor.x / w, f.shadowAnchor.y / h);
  }

  /**
   * The 2D shield bubble (192 x 228 px) sized to the pixel figure: a little taller than the head, from just
   * under the feet, so it reads the same around a Skitter, a Marine and a Warden.
   */
  private fitBubble(): void {
    if (this.shieldArt) return;
    if (this.defId === PLOUGH_CORE) {
      this.bubble.setScale(0.5).setPosition(0, -88); // round the open hull only
      return;
    }
    const h = this.headTopPx + 12;
    this.bubble.setScale(h / 228).setPosition(0, Math.round(-this.headTopPx / 2));
  }

  /** Head top above the feet in px (bars and hit tests sit above it), from the atlas. */
  private get headTopPx(): number {
    return this.art.file.headTop;
  }

  private get chestPx(): number {
    return this.art.file.chest;
  }

  /** The unit was hit: show the hit frame and a white flash (the event player calls this). */
  playHit(): void {
    const now = this.scene.time.now;
    this.hitAt = now;
    // hits in quick succession pose again, but the white flash keeps to the flash limit (M4h)
    this.flashAt = flashStart(this.flashAt, now);
  }

  private flashAt: number | null = null;

  private poseInput(now: number): PoseInput {
    return {
      status: this.wrecked ? 'downed' : this.status,
      laying: this.laying,
      ...(this.machine ? { pace: PLOUGH_PACE, idlePace: PLOUGH_IDLE_PACE } : {}),
      aiming: this.aiming,
      overwatch: this.overwatch,
      moving: now - this.movedAt < MOVE_HOLD_MS,
      shotAgeMs: this.shotAt === null ? null : now - this.shotAt,
      hitAgeMs: this.hitAt === null ? null : now - this.hitAt,
      timeMs: now,
      phaseMs: this.phaseMs,
      animate: this.animate,
    };
  }

  private frameNow(now: number): string {
    const p = selectPose(this.poseInput(now));
    return frameName(p.pose, facingIndex(this.facing.x, this.facing.y, this.lastRot), p.frame);
  }

  private updateFrame(): void {
    const now = this.scene.time.now;
    if (this.aiming && !this.wasAiming) this.shotAt = now;
    this.wasAiming = this.aiming;
    if (Math.abs(this.gx - this.lastGx) + Math.abs(this.gy - this.lastGy) > 1e-4) {
      this.movedAt = now;
      this.lastGx = this.gx;
      this.lastGy = this.gy;
    }
    const f = this.frameNow(now);
    if (f !== this.frame) {
      this.frame = f;
      this.figure.setFrame(f);
    }
    if (this.silhouette)
      this.figure.setTint(SILHOUETTE_SHADE).setTintMode(Phaser.TintModes.MULTIPLY);
    else if (isHitFlash(this.flashAt === null ? null : now - this.flashAt))
      this.figure.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (this.cloaked)
      this.figure.setTint(PALETTE.vaelTeal).setTintMode(Phaser.TintModes.MULTIPLY);
    else this.figure.clearTint();
  }

  /** Screen point of the unit's chest, in container-local px (for tracers and floating text). */
  get chestY(): number {
    return -this.chestPx;
  }

  tick(timeMs: number, reduceMotion: boolean): void {
    const anim = this.animate && !reduceMotion;
    if (this.bob && anim) {
      const b = wave(timeMs, 300, this.gx * 3) * 2.2;
      this.figure.y = Math.round(b);
      this.glow.y = -this.chestPx + b;
      if (this.shieldArt) this.bubble.y = b;
    } else {
      this.figure.y = 0;
      this.glow.y = -this.chestPx;
    }
    if (this.bubble.visible) {
      if (anim) {
        const k = 0.5 + 0.5 * wave(timeMs, 420, this.gx * 2);
        this.bubble.setAlpha(0.26 + k * 0.24);
        if (!this.shieldArt) this.bubble.setAngle(wave(timeMs, 1400) * 3);
      } else {
        this.bubble.setAlpha(0.36).setAngle(0);
      }
    }
    if (this.team === 'enemy' && this.status === 'active') {
      this.glow.setAlpha(anim ? 0.13 + 0.1 * wave(timeMs, 360, this.gy * 2) : 0.15);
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

  /** Wear another look (a Stalker's cloak on or off, an enraged Bulwark, a Breaker with its legs gone). */
  setLook(kind: ArtKind, pixelKind: PixelUnitKind): void {
    if (kind === this.kind && pixelKind === this.pixelKind) return;
    const provider = getArt();
    const shield = provider.shieldArt(kind);
    this.kind = kind;
    this.pixelKind = pixelKind;
    this.art = this.loadArt(pixelKind);
    this.frame = '';
    this.figure
      .setTexture(this.art.key, this.frameNow(this.scene.time.now))
      .setOrigin(this.art.originX, this.art.originY)
      .setScale(this.art.scale);
    this.shadow.setTexture(this.art.key, 'shadow');
    this.placeShadow();
    this.fitBubble();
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
    const bar = -(this.headTopPx + 8) - this.overlayDy;
    // over the strip; under it when the strip is under the feet
    const y = bar > 0 ? bar + (STRIP_H + 3) * k + size / 2 : bar - 4 * k - size / 2;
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
        .setPosition(this.overlayDx + x0 + i * step, y)
        .setVisible(true);
    });
    for (let i = show.length; i < this.statusImgs.length; i++)
      this.statusImgs[i]?.setVisible(false);
  }

  redraw(): void {
    const downed = this.status === 'downed';
    this.figure
      .setAngle(0)
      .setAlpha(this.silhouette ? SILHOUETTE_ALPHA : this.cloaked ? 0.55 : this.veil);
    this.figure.x = 0;
    this.updateFrame();
    this.glow.setVisible(this.team === 'enemy' && this.status === 'active' && !this.silhouette);
    this.bubble.setVisible(
      this.maxShield > 0 &&
        this.shield > 0 &&
        this.status === 'active' &&
        // the Plough's shut carapace is its own shield
        this.pixelKind !== 'plough_core',
    );
    this.drawStatus();
    this.drawBars();
    this.glyph.setText(this.status === 'active' ? t(`battle.glyph.${this.defId}`) : '');
    this.bleedText.setText(downed && this.bleedTurns !== null ? String(this.bleedTurns) : '');
  }

  /** Where the face is, in the same coordinates as `overlayRect`. */
  faceBox(): { l: number; r: number; t: number; b: number } {
    const t = this.y - this.headTopPx;
    return { l: this.x - FACE_HALF_W, r: this.x + FACE_HALF_W, t, b: t + FACE_H };
  }

  /** The `dy` that puts the strip under the feet. */
  get underDy(): number {
    return -(this.headTopPx + 8) - UNDER_Y;
  }

  /** Strip metrics in overlay units (before the size factor). */
  private stripMetrics(): { hpW: number; pipW: number; gap: number; shW: number; total: number } {
    const n = Math.max(1, this.maxHp);
    if (n > STRIP_MAX_PIPS) {
      // a boss of many hits: one long bar, quarter marks instead of pips
      const shield = this.maxShield > 0 && this.shield > 0 ? 14 : 0;
      const total = CAP_W + 2 + STRIP_BOSS_W + (shield > 0 ? 3 + shield : 0);
      return { hpW: STRIP_BOSS_W, pipW: 0, gap: 0, shW: shield, total };
    }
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
    dx = 0,
  ): { l: number; r: number; t: number; b: number } {
    const m = this.stripMetrics();
    const y = -(this.headTopPx + 8) * 1 - dy + this.y;
    const half = (m.total * k) / 2;
    const left = this.x + dx - half - (labelled ? 9 * k : 0);
    const right = this.x + dx + half + this.statusIcons() * 9 * k;
    return { l: left - 1, r: right + 1, t: y - 3 * k, b: y + (STRIP_H + 2) * k };
  }

  /** Hide the strip while a control is over it (it would show through, or peep out between buttons). */
  setOverlayCovered(covered: boolean): void {
    this.overlay.setAlpha(covered ? 0 : this.alpha);
  }

  /** Set the strip size factor, label visibility, lift and step aside (the declutter pass decides). */
  setOverlayLayout(labelled: boolean, k: number, dy: number, dx = 0): void {
    if (
      labelled === this.labelled &&
      k === this.overlayK &&
      dy === this.overlayDy &&
      dx === this.overlayDx
    )
      return;
    this.overlayDx = dx;
    this.labelled = labelled;
    this.overlayK = k;
    this.overlayDy = dy;
    this.drawBars();
  }

  private drawStatus(): void {
    const g = this.statusGfx;
    g.clear();
    if (this.silhouette) {
      g.lineStyle(2, SILHOUETTE_TINT, 0.9).strokeEllipse(0, 0, 56, 28);
      g.strokeEllipse(0, 0, 24, 12);
    }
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
    const y = -(this.headTopPx + 8) - this.overlayDy;
    const x0 = this.overlayDx + (-m.total * k) / 2;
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
    if (m.pipW === 0) {
      g.fillStyle(lostCol, 0.9).fillRect(px, y, m.hpW * k, h);
      g.fillStyle(side, 1).fillRect(px, y, (m.hpW * k * this.hp) / this.maxHp, h);
      g.fillStyle(PALETTE.backing, 1);
      for (const q of [0.25, 0.5, 0.75]) g.fillRect(px + m.hpW * k * q - 0.5, y, 1, h);
    }
    for (let i = 0; m.pipW > 0 && i < this.maxHp; i++) {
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
