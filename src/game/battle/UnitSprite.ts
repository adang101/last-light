import Phaser from 'phaser';
import { t } from '../../i18n';
import type { BattleUnit } from '../../shared/battle';
import { FONT_FAMILY } from '../ui/theme';
import { depthOf, gridToScreen, type GridDims, type Rotation } from './iso';

/** Palette from the art direction: Corps olive and gunmetal, Vael pearl purple, silver and teal seams. */
export const UNIT_COLORS = {
  soldier: { main: 0x6b7d3a, dark: 0x3b4650, light: 0xd9d6c8, ring: 0xaab86a },
  vael: { main: 0x8f6fd0, dark: 0xc9cfe0, light: 0xf0ecff, ring: 0x2fe0cc },
  medicBand: 0x3cc46a,
  teal: 0x2fe0cc,
  hpGood: 0x6fd36f,
  hpMid: 0xf2b84b,
  hpLow: 0xe5564b,
} as const;

/**
 * One unit on the board. Class silhouettes differ by SHAPE (wide Heavy, cloaked long-rifle Marksman,
 * pack and band Medic; floating orb Mote, low triangle Skitter, tall hex-and-shield Warden) and by a
 * letter, so nothing relies on colour alone.
 */
export class UnitSprite extends Phaser.GameObjects.Container {
  readonly unitId: string;
  readonly team: BattleUnit['team'];
  readonly defId: string;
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
  private readonly figure: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly glyph: Phaser.GameObjects.Text;
  private readonly bob: boolean;

  constructor(scene: Phaser.Scene, unit: BattleUnit) {
    super(scene, 0, 0);
    this.unitId = unit.id;
    this.team = unit.team;
    this.defId = unit.defId;
    this.gx = unit.pos.x + 0.5;
    this.gy = unit.pos.y + 0.5;
    this.hp = unit.hp;
    this.maxHp = unit.maxHp;
    this.shield = unit.shield;
    this.maxShield = unit.maxShield;
    this.status = unit.status;
    this.bob = unit.defId === 'mote';
    this.figure = scene.add.graphics();
    this.bars = scene.add.graphics();
    this.glyph = scene.add
      .text(0, -16, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: unit.team === 'player' ? '#f4f1e4' : '#1c1030',
      })
      .setOrigin(0.5)
      .setResolution(Math.max(2, window.devicePixelRatio * 1.5));
    this.add([this.figure, this.glyph, this.bars]);
    scene.add.existing(this);
    this.redraw();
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

  /** Position and depth from the current grid position and camera rotation. */
  place(rot: Rotation, dims: GridDims): void {
    const p = gridToScreen(this.gx, this.gy, this.gz, rot, dims);
    this.setPosition(p.x + this.fxX, p.y);
    // Slightly above blocks on the same tile so a unit never hides behind its own tile's object.
    this.setDepth(depthOf(this.gx, this.gy, rot, dims) + 0.02);
  }

  /** Screen point of the unit's chest, in container-local px (for tracers and floating text). */
  get chestY(): number {
    return this.defId === 'mote' ? -22 : -20;
  }

  tick(timeMs: number, reduceMotion: boolean): void {
    if (this.bob && !reduceMotion) this.figure.y = Math.sin(timeMs / 300 + this.gx * 3) * 2;
    else this.figure.y = 0;
  }

  redraw(): void {
    this.drawBody();
    this.drawBars();
    this.glyph.setText(this.status === 'active' ? t(`battle.glyph.${this.defId}`) : '');
    this.glyph.setPosition(0, this.glyphY());
  }

  private glyphY(): number {
    switch (this.defId) {
      case 'mote':
        return -22;
      case 'skitter':
        return -10;
      case 'heavy':
      case 'rifleman':
      case 'medic':
        return -16;
      default:
        return -17;
    }
  }

  private drawBody(): void {
    const g = this.figure;
    g.clear();
    const c = this.team === 'player' ? UNIT_COLORS.soldier : UNIT_COLORS.vael;
    const downed = this.status === 'downed';
    // Shadow
    g.fillStyle(0x000000, 0.35).fillEllipse(0, 0, 34, 14);
    // Team base marker: circle ring for soldiers, diamond ring for Vael.
    g.lineStyle(2, c.ring, 0.95);
    if (this.team === 'player') g.strokeEllipse(0, 0, 30, 13);
    else {
      g.beginPath();
      g.moveTo(0, -7).lineTo(16, 0).lineTo(0, 7).lineTo(-16, 0).closePath();
      g.strokePath();
    }
    if (downed) {
      // Lying figure.
      g.fillStyle(c.main, 0.75).fillRoundedRect(-14, -9, 28, 9, 3);
      g.fillStyle(c.dark, 0.9).fillRect(-14, -9, 8, 9);
      g.fillStyle(c.light, 0.9).fillCircle(17, -5, 5);
      g.lineStyle(2, UNIT_COLORS.hpLow, 1).strokeEllipse(0, 0, 40, 18);
      return;
    }
    switch (this.defId) {
      case 'rifleman':
        g.fillStyle(c.dark).fillRect(-6, -8, 5, 8).fillRect(1, -8, 5, 8);
        g.fillStyle(c.main).fillRoundedRect(-8, -27, 16, 21, 3);
        g.fillStyle(c.dark).fillRect(-8, -18, 16, 4);
        g.fillStyle(c.light).fillCircle(0, -33, 6);
        g.lineStyle(3, c.dark).lineBetween(4, -17, 17, -23);
        break;
      case 'marksman':
        g.fillStyle(c.dark, 0.9).fillTriangle(-6, -28, -13, -4, 6, -4); // cloak
        g.fillStyle(c.main).fillRoundedRect(-6, -29, 12, 23, 3);
        g.fillStyle(c.light).fillCircle(0, -35, 5);
        g.fillStyle(c.dark).fillRect(-5, -37, 10, 3); // visor/hood line
        g.lineStyle(2, c.dark).lineBetween(1, -22, 24, -35); // long rifle
        break;
      case 'heavy':
        g.fillStyle(c.dark).fillRect(-9, -8, 8, 8).fillRect(1, -8, 8, 8);
        g.fillStyle(c.main).fillRoundedRect(-14, -28, 28, 22, 4);
        g.fillStyle(c.dark).fillRect(-14, -28, 28, 6);
        g.fillStyle(c.light).fillCircle(0, -34, 8);
        g.fillStyle(c.dark).fillRect(8, -23, 18, 8); // big weapon
        break;
      case 'medic':
        g.fillStyle(c.dark).fillRect(-5, -8, 4, 8).fillRect(1, -8, 4, 8);
        g.fillStyle(c.main).fillRoundedRect(-7, -27, 14, 21, 3);
        g.fillStyle(UNIT_COLORS.medicBand).fillRect(-7, -27, 14, 5); // green-banded shoulder
        g.fillStyle(c.dark).fillRoundedRect(-17, -25, 9, 14, 2); // medic pack
        g.fillStyle(UNIT_COLORS.medicBand).fillRect(-14, -22, 3, 8).fillRect(-16, -19, 7, 3);
        g.fillStyle(c.light).fillCircle(0, -33, 5.5);
        break;
      case 'mote':
        g.fillStyle(c.main).fillCircle(0, -22, 10);
        g.lineStyle(2, UNIT_COLORS.teal).strokeCircle(0, -22, 10);
        g.fillStyle(c.dark, 0.6).fillCircle(-3, -25, 3);
        break;
      case 'skitter':
        g.fillStyle(c.main).fillTriangle(-14, -3, 14, -3, 0, -22);
        g.lineStyle(2, UNIT_COLORS.teal).lineBetween(-14, -3, 0, -22).lineBetween(14, -3, 0, -22);
        g.lineStyle(2, c.dark).lineBetween(-12, -3, -17, 2).lineBetween(12, -3, 17, 2);
        break;
      case 'warden': {
        g.fillStyle(c.main);
        g.beginPath();
        g.moveTo(0, -42)
          .lineTo(12, -34)
          .lineTo(12, -12)
          .lineTo(0, -4)
          .lineTo(-12, -12)
          .lineTo(-12, -34)
          .closePath();
        g.fillPath();
        g.lineStyle(2, UNIT_COLORS.teal);
        g.beginPath();
        g.moveTo(0, -42)
          .lineTo(12, -34)
          .lineTo(12, -12)
          .lineTo(0, -4)
          .lineTo(-12, -12)
          .lineTo(-12, -34)
          .closePath();
        g.strokePath();
        g.lineStyle(3, UNIT_COLORS.teal).beginPath().arc(0, -24, 17, -0.9, 0.9).strokePath();
        break;
      }
      default:
        g.fillStyle(c.main).fillCircle(0, -16, 12);
    }
    // Status icons beside the head: overwatch eye, hunker brackets, panic zigzag.
    const ix = this.defId === 'heavy' ? 16 : 11;
    const iy = this.defId === 'warden' ? -44 : -40;
    if (this.overwatch) {
      g.lineStyle(2, 0xf2b84b).strokeEllipse(ix + 5, iy, 11, 6);
      g.fillStyle(0xf2b84b).fillCircle(ix + 5, iy, 2);
    }
    if (this.hunkered) {
      g.lineStyle(3, 0x9ecbff);
      g.beginPath().moveTo(-17, -8).lineTo(-20, -8).lineTo(-20, -30).lineTo(-17, -30).strokePath();
      g.beginPath().moveTo(17, -8).lineTo(20, -8).lineTo(20, -30).lineTo(17, -30).strokePath();
    }
    if (this.panicked) {
      g.lineStyle(2, 0xff9a3c);
      g.beginPath().moveTo(-12, -46).lineTo(-8, -40).lineTo(-12, -40).lineTo(-8, -34).strokePath();
    }
  }

  private drawBars(): void {
    const g = this.bars;
    g.clear();
    if (this.status === 'dead') return;
    const w = 32;
    const x = -w / 2;
    const y = this.defId === 'warden' ? -52 : this.defId === 'mote' ? -40 : -47;
    g.fillStyle(0x05070c, 0.85).fillRect(x - 1, y - 1, w + 2, 6);
    const frac = this.maxHp > 0 ? Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1) : 0;
    const color =
      frac > 0.6 ? UNIT_COLORS.hpGood : frac > 0.3 ? UNIT_COLORS.hpMid : UNIT_COLORS.hpLow;
    g.fillStyle(color).fillRect(x, y, w * frac, 4);
    // One notch per 2 HP so the number of hits left is countable without colour.
    g.fillStyle(0x05070c, 0.9);
    for (let hp = 2; hp < this.maxHp; hp += 2) g.fillRect(x + (w * hp) / this.maxHp - 0.5, y, 1, 4);
    if (this.maxShield > 0) {
      g.fillStyle(0x05070c, 0.85).fillRect(x - 1, y - 5, w + 2, 5);
      g.fillStyle(UNIT_COLORS.teal).fillRect(
        x,
        y - 4,
        w * Phaser.Math.Clamp(this.shield / this.maxShield, 0, 1),
        3,
      );
    }
  }
}
