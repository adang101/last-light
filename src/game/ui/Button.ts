import Phaser from 'phaser';
import { t, type MessageVars } from '../../i18n';
import { speaks, spokenText } from '../access/model';
import { DPR } from './display';
import { HoloRect } from './holo';
import { COLORS, FONT_DISPLAY, MIN_TAP, fontPx } from './theme';

export interface ButtonOptions {
  labelKey: string;
  vars?: MessageVars;
  onClick: () => void;
  fontSize?: number;
  minWidth?: number;
  minHeight?: number;
  /** Horizontal padding each side of the label (default 24). */
  padX?: number;
  /** Fixed width: the label wraps inside it instead of widening the button. */
  width?: number;
  primary?: boolean;
  danger?: boolean;
  /** What a screen reader calls it, when the words on it are a symbol. */
  spoken?: () => string;
  /** Stands over a picture: when disabled it keeps a solid backing and dims its words, instead of fading through. */
  solid?: boolean;
}

const HOVER_ALPHA = 0.1;

/** Tappable button with a hit area of at least MIN_TAP x MIN_TAP. Text comes from a string key. */
export class Button extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private backing: Phaser.GameObjects.Rectangle | null = null;
  private readonly label: Phaser.GameObjects.Text;
  private labelKey: string;
  private vars?: MessageVars;
  private selected = false;
  private enabled = true;
  private hint: Phaser.GameObjects.Text | null = null;
  private readonly opts: ButtonOptions;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOptions) {
    super(scene, x, y);
    this.opts = opts;
    this.labelKey = opts.labelKey;
    this.vars = opts.vars;
    this.box = new HoloRect(scene, 'button');
    this.bg = scene.add.rectangle(0, 0, MIN_TAP, MIN_TAP, 0xffffff, 0.01);
    this.label = scene.add
      .text(0, 0, t(this.labelKey, this.vars), {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: fontPx(Math.round((opts.fontSize ?? 20) * 1.12)),
        letterSpacing: 1.5,
        color: opts.primary ? COLORS.textOnAccent : COLORS.text,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    this.add([this.box, this.label, this.bg]);
    if (opts.solid) {
      this.backing = scene.add.rectangle(0, 0, MIN_TAP, MIN_TAP, COLORS.panel, 1);
      this.addAt(this.backing, 0);
    }
    this.bg.setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => this.box.setAlpha(0.7));
    // a mouse over it lights it (a finger has no hover)
    this.bg.on('pointerover', (p: Phaser.Input.Pointer) => {
      if (this.enabled && !p.wasTouch) this.bg.setFillStyle(0xffffff, HOVER_ALPHA);
    });
    this.bg.on('pointerout', () => {
      this.box.setAlpha(1);
      this.bg.setFillStyle(0xffffff, 0.01);
    });
    this.bg.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.box.setAlpha(1);
      // the right and middle buttons close and pan: they press nothing
      if (this.enabled && !(p.button > 0)) opts.onClick();
    });
    scene.add.existing(this);
    this.refresh();
    speaks(this, () => ({
      id: this,
      label: opts.spoken?.() ?? spokenText(this.label.text),
      enabled: this.enabled,
      press: () => {
        if (this.enabled) opts.onClick();
      },
      rect: () => {
        const m = this.getWorldTransformMatrix?.();
        const x = m ? m.tx : this.x;
        const y = m ? m.ty : this.y;
        return { x: x - this.width / 2, y: y - this.height / 2, w: this.width, h: this.height };
      },
    }));
  }

  /** Show the key that does this, in the corner (only asked for on devices with a mouse). */
  setHotkey(key: string): this {
    this.hint ??= this.scene.add
      .text(0, 0, '', { fontFamily: FONT_DISPLAY, fontSize: fontPx(11), color: COLORS.textDim })
      .setOrigin(1, 0)
      .setResolution(DPR);
    this.hint.setText(key);
    this.addAt(this.hint, this.getIndex(this.label) + 1);
    return this.refresh();
  }

  setLabel(key: string, vars?: MessageVars): this {
    this.labelKey = key;
    this.vars = vars;
    return this.refresh();
  }

  /** Disabled buttons are dimmed and do nothing when tapped. */
  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!this.opts.solid) return this.setAlpha(enabled ? 1 : 0.45);
    return this.refresh();
  }

  /** Change the look (primary amber, danger red, or plain) and the fixed width. */
  setStyle(style: { primary?: boolean; danger?: boolean; width?: number }): this {
    this.opts.primary = style.primary ?? false;
    this.opts.danger = style.danger ?? false;
    this.opts.width = style.width;
    return this.refresh();
  }

  /** Fix the width, wrapping the label inside it (undefined: as wide as the words again). */
  setWrap(width: number | undefined): this {
    if (width === this.opts.width) return this;
    this.opts.width = width;
    return this.refresh();
  }

  /** Change the minimum width (for buttons that share a row) and re-fit. */
  setMinWidth(w: number): this {
    this.opts.minWidth = w;
    return this.refresh();
  }

  /** Change the minimum height (for buttons that share a row and should match the tallest) and re-fit. */
  setMinHeight(h: number): this {
    this.opts.minHeight = h;
    return this.refresh();
  }

  setActive(active: boolean): this {
    this.selected = active;
    return this.refresh();
  }

  /** Re-render text (after a locale change) and resize the hit area to fit. */
  refresh(): this {
    const pad = 24;
    const fixed = this.opts.width;
    this.label.setAlign('center').setWordWrapWidth(fixed ? Math.max(20, fixed - pad) : null);
    this.label.setText(t(this.labelKey, this.vars));
    const w = fixed
      ? Math.max(MIN_TAP, fixed)
      : Math.max(
          this.opts.minWidth ?? MIN_TAP,
          MIN_TAP,
          this.label.width + (this.opts.padX ?? pad) * 2,
        );
    const h = Math.max(this.opts.minHeight ?? MIN_TAP, MIN_TAP, this.label.height + pad);
    this.bg.setSize(w, h);
    this.bg.input?.hitArea.setTo(0, 0, w, h);
    // a solid button that is off takes the plain box on its backing, and dim words
    const off = this.backing !== null && !this.enabled;
    const onAccent = this.opts.primary && !off;
    this.label.setColor(off ? COLORS.textDim : onAccent ? COLORS.textOnAccent : COLORS.text);
    this.hint?.setColor(onAccent ? COLORS.textOnAccent : COLORS.textDim);
    this.backing?.setSize(w, h).setVisible(off);
    this.box
      .setVariant(
        off
          ? 'button'
          : this.opts.primary
            ? 'primary'
            : this.opts.danger
              ? 'danger'
              : this.selected
                ? 'active'
                : 'button',
      )
      .setSize(w, h);
    this.box.setPosition(-w / 2, -h / 2);
    this.hint?.setPosition(w / 2 - 4, -h / 2 + 2);
    this.setSize(w, h);
    return this;
  }
}
