import Phaser from 'phaser';
import { t, type MessageVars } from '../../i18n';
import { COLORS, FONT_FAMILY, MIN_TAP } from './theme';

export interface ButtonOptions {
  labelKey: string;
  vars?: MessageVars;
  onClick: () => void;
  fontSize?: number;
  minWidth?: number;
  minHeight?: number;
  primary?: boolean;
}

/** Tappable button with a hit area of at least MIN_TAP x MIN_TAP. Text comes from a string key. */
export class Button extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private labelKey: string;
  private vars?: MessageVars;
  private selected = false;
  private readonly opts: ButtonOptions;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOptions) {
    super(scene, x, y);
    this.opts = opts;
    this.labelKey = opts.labelKey;
    this.vars = opts.vars;
    this.bg = scene.add.rectangle(0, 0, MIN_TAP, MIN_TAP, COLORS.panel);
    this.label = scene.add
      .text(0, 0, t(this.labelKey, this.vars), {
        fontFamily: FONT_FAMILY,
        fontSize: `${opts.fontSize ?? 20}px`,
        color: opts.primary ? COLORS.textOnAccent : COLORS.text,
      })
      .setOrigin(0.5)
      .setResolution(Math.max(1, window.devicePixelRatio));
    this.add([this.bg, this.label]);
    this.bg.setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => this.bg.setAlpha(0.7));
    this.bg.on('pointerout', () => this.bg.setAlpha(1));
    this.bg.on('pointerup', () => {
      this.bg.setAlpha(1);
      opts.onClick();
    });
    scene.add.existing(this);
    this.refresh();
  }

  setLabel(key: string, vars?: MessageVars): this {
    this.labelKey = key;
    this.vars = vars;
    return this.refresh();
  }

  setActive(active: boolean): this {
    this.selected = active;
    return this.refresh();
  }

  /** Re-render text (after a locale change) and resize the hit area to fit. */
  refresh(): this {
    this.label.setText(t(this.labelKey, this.vars));
    const pad = 24;
    const w = Math.max(this.opts.minWidth ?? MIN_TAP, MIN_TAP, this.label.width + pad * 2);
    const h = Math.max(this.opts.minHeight ?? MIN_TAP, MIN_TAP, this.label.height + pad);
    this.bg.setSize(w, h);
    this.bg.input?.hitArea.setTo(0, 0, w, h);
    this.bg.setFillStyle(
      this.opts.primary ? COLORS.accent : this.selected ? COLORS.panelActive : COLORS.panel,
    );
    this.setSize(w, h);
    return this;
  }
}
