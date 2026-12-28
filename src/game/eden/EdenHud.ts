/**
 * The shuttle strip at the top of the war table: the countdown to the next run, what the run carries and the
 * last run's deliveries. Text comes from `shuttleStrip.ts`; this only places it.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textPx } from '../ui/theme';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { t } from '../../i18n';
import { MIN_TAP } from '../ui/theme';
import { stripNeedsLayout } from './shuttleStrip';
import type { StripModel } from './shuttleStrip';
import type { RunOrder } from '../../shared/colony';
import { objectRect, speaks, spokenText } from '../access/model';

const PAD = 8;
const GAP = 2;
const ORDER_H = 44;
const BAY_W = 52;
const ICON = 18;

export interface StripHost {
  /** An order button was tapped. */
  order(id: RunOrder): void;
  /** The Bay button was tapped. */
  bay(): void;
}

interface OrderButton {
  box: HoloRect;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
  id: RunOrder | null;
}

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
      fontSize: fontPx(size),
      color,
      ...(bold ? { fontStyle: 'bold' } : {}),
    })
    .setResolution(DPR);

const stripUnchanged = (a: StripModel | null, b: StripModel): boolean =>
  a !== null &&
  a.countdown === b.countdown &&
  a.line === b.line &&
  !stripNeedsLayout(a, b) &&
  a.due === b.due;

export class ShuttleStrip {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly countdown: Phaser.GameObjects.Text;
  private readonly manifest: Phaser.GameObjects.Text;
  private readonly cargo: Phaser.GameObjects.Text;
  private readonly last: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly odds: Phaser.GameObjects.Text;
  private readonly short: Phaser.GameObjects.Text;
  private readonly buttons: OrderButton[] = [];
  private readonly bay: OrderButton;
  private model: StripModel | null = null;
  /** One line only (a strike banner or a sheet is open): the countdown and the Bay button, nothing else. */
  private compact = false;
  private box = { x: 0, y: 0, w: 0 };
  /** Screen rectangle taken by the strip (zero height while hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: StripHost,
  ) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH + 2);
    this.countdown = makeText(scene, FONT_DISPLAY, 22, COLORS.text, true).setDepth(HUD_DEPTH + 3);
    this.manifest = makeText(scene, FONT_MONO, 12, COLORS.holoCss, true)
      .setOrigin(1, 0)
      .setDepth(HUD_DEPTH + 3);
    this.cargo = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 3);
    this.last = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 3);
    this.status = makeText(scene, FONT_MONO, 11, COLORS.amberCss, true).setDepth(HUD_DEPTH + 3);
    this.odds = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 3);
    this.short = makeText(scene, FONT_MONO, 11, COLORS.dangerCss).setDepth(HUD_DEPTH + 3);
    this.objects.push(
      this.bg,
      this.countdown,
      this.manifest,
      this.cargo,
      this.last,
      this.status,
      this.odds,
      this.short,
    );
    for (let i = 0; i < 4; i++) this.buttons.push(this.makeButton(() => this.tapOrder(i)));
    this.bay = this.makeButton(() => this.host.bay());
    this.bay.name.setText(t('ui.eden.shuttle.bay'));
    this.setVisible(false);
  }

  private makeButton(onTap: () => void): OrderButton {
    const scene = this.scene;
    const box = new HoloRect(scene, 'button').setDepth(HUD_DEPTH + 3);
    const icon = scene.add
      .image(0, 0, '__MISSING')
      .setDepth(HUD_DEPTH + 4)
      .setVisible(false);
    const name = makeText(scene, FONT_DISPLAY, 12, COLORS.text, true).setDepth(HUD_DEPTH + 4);
    const detail = makeText(scene, FONT_MONO, 10, COLORS.textDim).setDepth(HUD_DEPTH + 4);
    const hit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 5)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerup', onTap);
    speaks(hit, () => ({
      id: hit,
      label: spokenText([name.text, detail.text].filter(Boolean).join(', ')),
      enabled: this.spokenEnabled(hit),
      press: onTap,
      rect: () => objectRect(hit),
    }));
    this.objects.push(box, icon, name, detail, hit);
    return { box, icon, name, detail, hit, id: null };
  }

  private spokenEnabled(hit: Phaser.GameObjects.Rectangle): boolean {
    const i = this.buttons.findIndex((b) => b.hit === hit);
    return i < 0 || (this.model?.orders[i]?.enabled ?? false);
  }

  private tapOrder(i: number): void {
    const o = this.model?.orders[i];
    if (o?.enabled) this.host.order(o.id);
  }

  /** Screen centre of an order button, or the Bay button for 'bay' (dev hook and tests). */
  buttonPoint(which: RunOrder | 'bay'): { x: number; y: number } | null {
    const b =
      which === 'bay' ? this.bay : this.buttons.find((k) => k.id === which && k.hit.visible);
    if (!b || !b.hit.visible) return null;
    return { x: b.hit.x + b.hit.width / 2, y: b.hit.y + b.hit.height / 2 };
  }

  setVisible(v: boolean): void {
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    for (const b of [...this.buttons, this.bay]) {
      if (v) b.hit.setInteractive();
      else b.hit.disableInteractive();
    }
    if (!v) this.rect = { x: this.box.x, y: this.box.y, w: this.box.w, h: 0 };
  }

  /** Collapse to one line (or open out again). Returns true when that changed; the caller lays out again. */
  setCompact(compact: boolean): boolean {
    if (compact === this.compact) return false;
    this.compact = compact;
    this.paintCountdown();
    return true;
  }

  private paintCountdown(): void {
    const m = this.model;
    if (!m) return;
    this.countdown
      .setFontSize(textPx(this.compact ? 15 : 22))
      .setText(this.compact ? m.line : m.countdown)
      .setColor(m.due ? COLORS.amberCss : COLORS.text);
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
    this.paintCountdown();
    // only the countdown ticked: its line keeps its height, so nothing needs placing again
    if (old && !stripNeedsLayout(old, model)) return false;
    this.manifest.setText(model.manifest);
    this.cargo.setText(model.cargo);
    this.last.setText(model.last ?? '').setVisible(this.bg.visible && model.last !== null);
    this.status.setText(model.brief === null ? (model.status ?? '') : '');
    this.odds.setText(model.brief ?? model.odds);
    this.short.setText(model.orderShort ?? '');
    this.setOrders(model);
    if (this.bg.visible) this.place(this.box.x, this.box.y, this.box.w);
    return true;
  }

  private setOrders(model: StripModel): void {
    this.bay.name.setText(
      t(model.grounded ? 'ui.eden.shuttle.bay_rebuild' : 'ui.eden.shuttle.bay'),
    );
    model.orders.forEach((o, i) => {
      const b = this.buttons[i]!;
      b.id = o.id;
      b.name.setText(o.name).setColor(o.enabled ? COLORS.text : COLORS.textDim);
      b.detail.setText(o.detail);
      b.box.setVariant(o.selected ? 'active' : 'button');
      const alpha = o.enabled || o.selected ? 1 : 0.55;
      b.box.setAlpha(alpha);
      b.name.setAlpha(alpha);
      b.detail.setAlpha(alpha);
      b.icon.setAlpha(alpha);
      if (this.scene.textures.exists(o.icon)) {
        b.icon.setTexture(o.icon).setDisplaySize(ICON, ICON);
      }
    });
  }

  /** Put the strip at the top of a viewport width; returns its height. */
  place(x: number, y: number, w: number): number {
    this.box = { x, y, w };
    this.setVisible(true);
    const inner = Math.max(80, w - PAD * 2);
    if (this.compact) return this.placeCompact(x, y, w);
    this.countdown.setWordWrapWidth(inner).setPosition(x + PAD, y + 5);
    // beside the countdown, or on its own line when the two do not fit (large text)
    const under = this.countdown.width + this.manifest.width + 8 > inner;
    this.manifest.setPosition(
      x + w - PAD,
      under
        ? y + 5 + this.countdown.height
        : y + 5 + (this.countdown.height - this.manifest.height) / 2,
    );
    let cy = y + 5 + this.countdown.height + (under ? this.manifest.height : 0) + GAP;
    this.cargo.setWordWrapWidth(inner).setPosition(x + PAD, cy);
    cy += this.cargo.height + GAP;
    const hasStatus = this.model?.brief === null && (this.model.status ?? '') !== '';
    this.status
      .setWordWrapWidth(inner)
      .setPosition(x + PAD, cy)
      .setVisible(hasStatus);
    if (hasStatus) cy += this.status.height + GAP;
    this.odds.setWordWrapWidth(inner).setPosition(x + PAD, cy);
    cy += this.odds.height + GAP;
    const hasShort = (this.model?.orderShort ?? '') !== '';
    this.short
      .setWordWrapWidth(inner)
      .setPosition(x + PAD, cy)
      .setVisible(hasShort);
    if (hasShort) cy += this.short.height + GAP;
    cy += this.placeButtons(x + PAD, cy, inner);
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

  /** The one-line strip: the countdown and manifest, and the Bay button (which holds the run orders) at its end. */
  private placeCompact(x: number, y: number, w: number): number {
    // large text: the button is as wide as its word, and the strip as tall as the countdown wraps to
    const bayW = Math.max(BAY_W, this.bay.name.width + 12);
    this.countdown.setWordWrapWidth(w - PAD * 2 - bayW - 8);
    const h = Math.max(38, this.countdown.height + 8, this.bay.name.height + 12);
    this.countdown.setPosition(x + PAD, y + (h - this.countdown.height) / 2);
    for (const o of [this.manifest, this.cargo, this.last, this.status, this.odds, this.short])
      o.setVisible(false);
    for (const b of this.buttons) {
      for (const o of [b.box, b.icon, b.name, b.detail, b.hit]) {
        (o as unknown as Phaser.GameObjects.Image).setVisible(false);
      }
      b.hit.disableInteractive();
    }
    const b = this.bay;
    for (const o of [b.box, b.name, b.detail, b.hit]) {
      (o as unknown as Phaser.GameObjects.Image).setVisible(true);
    }
    b.icon.setVisible(false);
    b.hit.setInteractive();
    const bx = x + w - PAD - bayW;
    b.box.setSize(bayW, h - 6).setPosition(bx, y + 3);
    b.name.setPosition(bx + 6, y + (h - b.name.height) / 2);
    b.hit.setPosition(bx - 8, y).setSize(bayW + 16, Math.max(h, MIN_TAP));
    b.hit.input?.hitArea.setTo(0, 0, bayW + 16, Math.max(h, MIN_TAP));
    this.bg.setSize(w, h).setPosition(x, y);
    this.rect = { x, y, w, h };
    return h;
  }

  /**
   * The three order buttons and the Bay button in one row; returns the row's height with its gap. Covering fire (M4c),
   * when the ship has a Point Defense, takes a row of its own under them with its note.
   */
  private placeButtons(x: number, y: number, inner: number): number {
    const gap = 4;
    const orders = this.model?.orders ?? [];
    const row = Math.min(3, orders.length);
    const n = Math.max(1, row);
    const w = Math.floor((inner - BAY_W - gap * n) / n);
    let bx = x;
    // the buttons are narrow: their words wrap, and the row is as tall as the longest needs
    const first = this.buttons.slice(0, row);
    let top = ICON;
    for (const b of first) {
      b.name.setWordWrapWidth(w - ICON - 12).setText(b.name.text);
      b.detail.setWordWrapWidth(w - 10).setText(b.detail.text);
      top = Math.max(top, b.name.height);
    }
    const tall = Math.max(ORDER_H, ...first.map((b) => top + 8 + b.detail.height + 4));
    const place = (
      b: OrderButton,
      bw: number,
      withIcon: boolean,
      shown: boolean,
      at = y,
      h = tall,
      under = top,
    ): void => {
      for (const o of [b.box, b.name, b.detail, b.hit])
        (o as unknown as Phaser.GameObjects.Image).setVisible(shown);
      b.icon.setVisible(shown && withIcon && this.scene.textures.exists(b.icon.texture.key));
      if (!shown) return;
      b.box.setSize(bw, h).setPosition(bx, at);
      b.icon.setPosition(bx + 4 + ICON / 2, at + 5 + ICON / 2);
      b.name.setPosition(bx + (withIcon ? ICON + 8 : 6), at + 5);
      b.detail.setPosition(bx + 6, at + 5 + under + 3);
      b.hit.setPosition(bx, at).setSize(bw, Math.max(h, MIN_TAP));
      b.hit.input?.hitArea.setTo(0, 0, bw, Math.max(h, MIN_TAP));
      bx += bw + gap;
    };
    this.buttons.forEach((b, i) => {
      if (i < 3) place(b, w, true, i < orders.length);
    });
    this.bay.detail.setText('');
    place(this.bay, BAY_W, false, true);
    let height = tall + GAP + 2;
    const wide = this.buttons[3]!;
    const cover = orders[3];
    if (cover) {
      bx = x;
      wide.detail
        .setText(t('ui.eden.covering.detail', { detail: cover.detail, note: cover.note ?? '' }))
        .setWordWrapWidth(inner - 12);
      const h = Math.max(ORDER_H, ICON + 8 + wide.detail.height + 4);
      place(wide, inner, true, true, y + height, h, ICON);
      height += h + GAP + 2;
    } else {
      place(wide, 0, false, false);
    }
    return height;
  }
}
