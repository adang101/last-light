import Phaser from 'phaser';
import { t, type MessageVars } from '../../i18n';
import { speaks, spokenText } from '../access/model';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { fitText } from '../ui/fit';
import { COLORS, FONT_MONO, FONT_DISPLAY, MIN_TAP, fontPx, textScale } from '../ui/theme';

export interface HudButtonOptions {
  labelKey: string;
  vars?: MessageVars;
  /** Small second line (already translated / formatted), e.g. hotkey and AP cost. */
  sub?: string;
  width: number;
  height: number;
  fontSize?: number;
  primary?: boolean;
  onClick?: () => void;
  onHoldStart?: () => void;
  onHoldEnd?: () => void;
}

/** HUD button: a >=44px target, a slash across it when disabled (not colour alone), optional hold fill. */
export class HudButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private readonly subLabel: Phaser.GameObjects.Text;
  private readonly slash: Phaser.GameObjects.Graphics;
  private labelKey: string;
  private vars?: MessageVars;
  private enabled = true;
  private toggled = false;
  private pressed = false;
  private readonly opts: HudButtonOptions;
  /** Reason shown (by the scene) when a disabled button is tapped. */
  disabledClick?: () => void;
  /** Why it is disabled, in words (for a screen reader). */
  reason?: () => string | undefined;

  constructor(scene: Phaser.Scene, opts: HudButtonOptions) {
    super(scene, 0, 0);
    this.opts = opts;
    this.labelKey = opts.labelKey;
    this.vars = opts.vars;
    const dpr = DPR;
    this.box = new HoloRect(scene, 'button');
    this.bg = scene.add.rectangle(0, 0, 10, 10, 0xffffff, 0.01).setOrigin(0, 0);
    this.fill = scene.add.rectangle(0, 0, 0, 10, COLORS.holo, 0.35).setOrigin(0, 0);
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: fontPx(Math.round((opts.fontSize ?? 15) * 1.05)),
        letterSpacing: 0.5,
        color: opts.primary ? COLORS.textOnAccent : COLORS.text,
        align: 'center',
      })
      .setOrigin(0.5)
      .setResolution(dpr);
    this.subLabel = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_MONO,
        fontSize: fontPx(11),
        color: opts.primary ? COLORS.textOnAccent : COLORS.textDim,
        align: 'center',
      })
      .setOrigin(0.5)
      .setResolution(dpr);
    this.slash = scene.add.graphics();
    this.add([this.box, this.fill, this.slash, this.label, this.subLabel, this.bg]);
    this.bg.setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => {
      this.pressed = true;
      if (this.enabled) {
        this.box.setAlpha(0.7);
        opts.onHoldStart?.();
      }
    });
    const release = (fire: boolean) => {
      const was = this.pressed;
      this.pressed = false;
      this.box.setAlpha(1);
      if (!was) return;
      if (this.enabled) {
        opts.onHoldEnd?.();
        if (fire) opts.onClick?.();
      } else if (fire) this.disabledClick?.();
    };
    this.bg.on('pointerup', () => release(true));
    this.bg.on('pointerout', () => release(false));
    scene.add.existing(this);
    this.resize(opts.width, opts.height);
    this.refresh();
    speaks(this, () => ({
      id: this,
      label: spokenText([this.label.text, this.subLabel.text].filter(Boolean).join(', ')),
      enabled: this.enabled,
      ...(this.enabled ? {} : { reason: this.reason?.() }),
      press: () => {
        if (this.enabled) opts.onClick?.();
        else this.disabledClick?.();
      },
      rect: () => {
        const m = this.getWorldTransformMatrix?.();
        const x = m ? m.tx : this.x;
        const y = m ? m.ty : this.y;
        return { x, y, w: this.width, h: this.height };
      },
    }));
  }

  resize(w: number, h: number): this {
    const width = Math.max(MIN_TAP, w);
    const height = Math.max(MIN_TAP, h);
    this.bg.setSize(width, height);
    this.box.setSize(width, height);
    this.bg.input?.hitArea.setTo(0, 0, width, height);
    this.setSize(width, height);
    this.label.setPosition(width / 2, this.opts.sub !== undefined ? height * 0.38 : height / 2);
    this.subLabel.setPosition(width / 2, height * 0.74);
    this.fitWords();
    this.fill.setSize(0, height);
    this.redrawSlash();
    return this;
  }

  /** The width the label needs at the smallest it may be drawn: what a row of buttons is planned by. */
  get labelNeeds(): number {
    return this.label.width * Math.min(1, 1 / textScale());
  }

  /** A long word shrinks to fit (never below its size at 100% text), and only then wraps. */
  private fitWords(): void {
    const room = this.bg.width - 6;
    this.label.setWordWrapWidth(null);
    fitText(this.label, room);
    if (this.label.displayWidth > room + 0.5) {
      this.label.setWordWrapWidth(room / this.label.scaleX);
    }
    fitText(this.subLabel, room);
  }

  private redrawSlash(): void {
    this.slash.clear();
    if (this.enabled) return;
    const w = this.bg.width;
    const h = this.bg.height;
    this.slash.lineStyle(2, 0xaab4bc, 0.9).lineBetween(w - 10, 4, 10, h - 4);
  }

  setLabel(key: string, vars?: MessageVars): this {
    this.labelKey = key;
    this.vars = vars;
    return this.refresh();
  }

  setSub(text: string): this {
    this.opts.sub = text;
    return this.refresh();
  }

  setEnabled(on: boolean): this {
    if (on === this.enabled) return this;
    this.enabled = on;
    this.redrawSlash();
    return this.refresh();
  }

  setOn(on: boolean): this {
    this.toggled = on;
    return this.refresh();
  }

  /** Hold progress 0..1 (fills the button from the left). */
  setProgress(p: number): this {
    this.fill.setSize(this.bg.width * Phaser.Math.Clamp(p, 0, 1), this.bg.height);
    return this;
  }

  refresh(): this {
    this.label.setText(t(this.labelKey, this.vars));
    this.subLabel.setText(this.opts.sub ?? '');
    this.fitWords();
    // An active button gets a bright thick outline (shape cue), a normal one a thin outline.
    this.box.setVariant(this.opts.primary ? 'primary' : this.toggled ? 'active' : 'button');
    this.setAlpha(this.enabled ? 1 : 0.5);
    return this;
  }

  isPressed(): boolean {
    return this.pressed;
  }
}
