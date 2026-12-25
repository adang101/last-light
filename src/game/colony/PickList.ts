/**
 * A reusable scrollable list overlay for the colony view: the roster, "send this colonist to a room" and "add
 * a worker to this room". A modal over the world, under the top bar and above the tab bar. On phones it is a
 * bottom sheet (rows at least MIN_TAP tall, in thumb reach); in the wide layout it is a column on the left.
 * Rows are drawn from a small pool and scrolled by vertical drag or the wheel; a tap on a row runs its
 * callback and closes the list. All words arrive as already-translated strings or string keys.
 */
import { TAP_SCROLL_ROOM, TapScroll } from '../ui/TapScroll';
import Phaser from 'phaser';
import type { MessageVars } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP, lineAlpha, fontPx, textPx } from '../ui/theme';
import { HUD_DEPTH } from './ColonyHud';

const DEPTH = HUD_DEPTH + 30;
const PAD = 12;
const GAP = 6;
const TAP_SLOP = 8;
const WIDE_COLUMN_W = 380;
const ROW_H = 58;
/** A list with a detail that wraps (two lines of 11 px mono) gets taller rows. */
const ROW_H_TALL = 72;
/** The width of a mono glyph at 11 px, for deciding what wraps (a little generous). */
const DETAIL_CHAR_W = 6.8;
const DETAIL_LINES = 2;
/** Row icons are 16 px pixel art, shown at 2x. */
const ICON = 32;

export interface PickRow {
  /** Stable id, for tests and the dev hook. */
  id: string;
  label: string;
  detail: string;
  /** Right-side tag, e.g. "Trait x2". */
  tag?: string;
  /** Draw the tag in the warning colour. */
  tagWarn?: boolean;
  /** A loaded texture key drawn as a 40 px icon at the row's left edge (absent texture: no icon). */
  art?: string;
  /** Dimmed row (still tappable). */
  dim?: boolean;
  /** Tapping the row leaves the list open (a toggle, or a refusal that only sets the notice). */
  keepOpen?: boolean;
  onPick: () => void;
}

export interface PickTab {
  id: string;
  labelKey: string;
}

export interface PickOptions {
  title: string;
  rows: PickRow[];
  tabs?: PickTab[];
  activeTab?: string;
  onTab?: (id: string) => void;
  /** A button in the header (the roster's Auto-assign). */
  action?: { labelKey: string; vars?: MessageVars; onClick: () => void };
  /** Shown when there are no rows. */
  emptyText?: string;
}

export interface PickPlace {
  w: number;
  h: number;
  /** Bottom of the top bar. */
  top: number;
  /** Height of the tab bar. */
  bottom: number;
  /** Wide layout: a column on the left; otherwise a bottom sheet. */
  wide: boolean;
}

interface Slot {
  label: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  tag: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
}

/** Text cut with an ellipsis where it would not fit in `lines` lines of `width` (nothing is dropped silently). */
const ellipsize = (text: string, width: number, lines: number): string => {
  const max = Math.floor((width * lines) / DETAIL_CHAR_W) - 2;
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}\u2026`;
};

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

export class PickList {
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly solid: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly listHit: Phaser.GameObjects.Rectangle;
  private readonly rowGfx: Phaser.GameObjects.Graphics;
  private readonly headCover: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly empty: Phaser.GameObjects.Text;
  private readonly noticeText: Phaser.GameObjects.Text;
  private notice = '';
  private readonly close: Button;
  private action: Button | null = null;
  private tabButtons: { id: string; button: Button }[] = [];
  private readonly slots: Slot[] = [];
  private opts: PickOptions | null = null;
  private place: PickPlace | null = null;
  private scroll = 0;
  private rowH = ROW_H;
  private listTop = 0;
  private listH = 0;
  private sheet = { x: 0, y: 0, w: 0, h: 0 };
  private press: { y: number; scroll: number; moved: boolean; row: number } | null = null;
  private opened = false;
  private readonly tap: TapScroll;

  constructor(private readonly scene: Phaser.Scene) {
    this.scrim = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 0.55)
      .setOrigin(0, 0)
      .setDepth(DEPTH)
      .setInteractive();
    this.scrim.on('pointerup', () => this.close_());
    this.solid = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 1)
      .setInteractive();
    this.box = new HoloRect(scene, 'panel').setDepth(DEPTH + 2);
    this.listHit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 3)
      .setInteractive();
    this.rowGfx = scene.add.graphics().setDepth(DEPTH + 4);
    this.headCover = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 6)
      .setInteractive();
    this.title = makeText(scene, FONT_DISPLAY, 24, COLORS.text, true).setDepth(DEPTH + 7);
    this.empty = makeText(scene, FONT_MONO, 12, COLORS.textDim).setDepth(DEPTH + 5);
    this.noticeText = makeText(scene, FONT_MONO, 11, COLORS.amberCss).setDepth(DEPTH + 7);
    this.close = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.close',
      fontSize: 13,
      minWidth: 70,
      onClick: () => this.close_(),
    }).setDepth(DEPTH + 8);

    this.tap = new TapScroll(scene, DEPTH + 9, (v) => this.scrollTo(v));
    this.listHit.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    scene.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (!this.opened) return;
      this.scrollTo(this.scroll + dy);
      void p;
    });
    this.setShown(false);
  }

  /** How far the rows are scrolled; setting it moves them (a sheet reopened where the player was). */
  get scrolled(): number {
    return this.scroll;
  }

  set scrolled(v: number) {
    this.scrollTo(v);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  /** The labels of the current rows, in order (dev hook and tests). */
  labels(): string[] {
    return this.opts?.rows.map((r) => r.label) ?? [];
  }

  rowIds(): string[] {
    return this.opts?.rows.map((r) => r.id) ?? [];
  }

  title_(): string {
    return this.opts?.title ?? '';
  }

  /** Run row `i` as if tapped. */
  pick(i: number): boolean {
    const row = this.opts?.rows[i];
    if (!row) return false;
    if (!row.keepOpen) this.close_();
    row.onPick();
    return true;
  }

  open(opts: PickOptions, place: PickPlace): void {
    this.destroyHeader();
    this.opts = opts;
    this.place = place;
    this.scroll = 0;
    this.press = null;
    this.notice = '';
    this.title.setText(opts.title);
    if (opts.action) {
      const a = opts.action;
      this.action = new Button(this.scene, 0, 0, {
        labelKey: a.labelKey,
        vars: a.vars,
        fontSize: 13,
        minWidth: 90,
        padX: 12,
        primary: true,
        onClick: a.onClick,
      }).setDepth(DEPTH + 8);
    }
    this.tabButtons = (opts.tabs ?? []).map((tab) => ({
      id: tab.id,
      button: new Button(this.scene, 0, 0, {
        labelKey: tab.labelKey,
        fontSize: 12,
        minWidth: 40,
        padX: 4,
        onClick: () => opts.onTab?.(tab.id),
      }).setDepth(DEPTH + 8),
    }));
    this.opened = true;
    this.setActiveTab(opts.activeTab);
    this.setShown(true);
    this.layout(place);
  }

  /** Swap the rows (a sort changed, or the colony did) and keep the scroll position. */
  setRows(rows: PickRow[], activeTab?: string): void {
    if (!this.opts) return;
    this.opts = { ...this.opts, rows, activeTab: activeTab ?? this.opts.activeTab };
    this.setActiveTab(this.opts.activeTab);
    this.scrollTo(this.scroll);
    this.draw();
  }

  /** A short line under the header (the result of Auto-assign). */
  setNotice(line: string): void {
    this.notice = line;
    this.relayout();
  }

  /** Close without running anything. */
  close_(): void {
    if (!this.opened) return;
    this.opened = false;
    this.press = null;
    this.tap.hide();
    this.setShown(false);
    this.destroyHeader();
    this.opts = null;
  }

  private setActiveTab(id?: string): void {
    for (const tab of this.tabButtons) tab.button.setActive(tab.id === id);
  }

  private destroyHeader(): void {
    this.action?.destroy();
    this.action = null;
    for (const tab of this.tabButtons) tab.button.destroy();
    this.tabButtons = [];
  }

  private setShown(v: boolean): void {
    for (const o of [
      this.scrim,
      this.solid,
      this.box,
      this.listHit,
      this.rowGfx,
      this.headCover,
      this.title,
      this.empty,
      this.noticeText,
      this.close,
    ]) {
      (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    }
    // Interactive objects must stop catching taps while hidden.
    for (const o of [this.scrim, this.solid, this.listHit, this.headCover]) {
      if (v) o.setInteractive();
      else o.disableInteractive();
    }
    this.action?.setVisible(v);
    for (const tab of this.tabButtons) tab.button.setVisible(v);
    for (const s of this.slots) {
      s.label.setVisible(false);
      s.detail.setVisible(false);
      s.tag.setVisible(false);
      s.icon.setVisible(false);
    }
  }

  /** Does this row's detail need a second line at this sheet width? */
  private detailWraps(row: PickRow, sheetW: number): boolean {
    const indent = row.art ? ICON + 6 : 0;
    return row.detail.length * DETAIL_CHAR_W > sheetW - PAD * 2 - 16 - indent;
  }

  // --- layout ------------------------------------------------------------------------------------------
  layout(place: PickPlace): void {
    this.place = place;
    if (!this.opened || !this.opts) return;
    const { w, h, top, bottom, wide } = place;
    const areaH = h - top - bottom;
    const sheetW = wide ? Math.min(WIDE_COLUMN_W, w) : w;
    const hasTabs = this.tabButtons.length > 0;
    // the notice is as tall as it wraps to
    this.noticeText.setText(this.notice).setWordWrapWidth(sheetW - PAD * 2);
    const noticeH = this.notice ? Math.max(22, Math.ceil(this.noticeText.height) + 8) : 0;
    const head = PAD + MIN_TAP + (hasTabs ? GAP + MIN_TAP : 0) + noticeH + PAD / 2;
    this.rowH = this.opts.rows.some((r) => this.detailWraps(r, sheetW)) ? ROW_H_TALL : ROW_H;
    const want = head + this.opts.rows.length * this.rowH + PAD;
    const cap = wide ? areaH : Math.round(Math.min(areaH, Math.max(h * 0.74, 360)));
    const sheetH = Math.min(cap, Math.max(want, head + this.rowH * 3));
    const sx = 0;
    const sy = wide ? top : h - bottom - sheetH;
    this.sheet = { x: sx, y: sy, w: sheetW, h: sheetH };
    this.scrim.setPosition(0, top).setSize(w, areaH);
    this.scrim.input?.hitArea.setTo(0, 0, w, areaH);
    this.solid.setPosition(sx, sy).setSize(sheetW, sheetH);
    this.solid.input?.hitArea.setTo(0, 0, sheetW, sheetH);
    this.box.setSize(sheetW, sheetH).setPosition(sx, sy);
    this.listTop = sy + head;
    this.listH = sheetH - head - 4;
    this.listHit.setPosition(sx, this.listTop).setSize(sheetW, this.listH);
    this.listHit.input?.hitArea.setTo(0, 0, sheetW, this.listH);
    this.headCover.setPosition(sx, sy).setSize(sheetW, head);
    this.headCover.input?.hitArea.setTo(0, 0, sheetW, head);

    // header: title row, then tabs
    const inner = sheetW - PAD * 2;
    this.close.setPosition(sx + sheetW - PAD - this.close.width / 2, sy + PAD + MIN_TAP / 2);
    let right = sx + sheetW - PAD - this.close.width - GAP;
    if (this.action) {
      this.action.refresh();
      this.action.setPosition(right - this.action.width / 2, sy + PAD + MIN_TAP / 2);
      right -= this.action.width + GAP;
    }
    // a long title shrinks to fit its row beside the buttons instead of wrapping over the list
    this.title.setFontSize(textPx(24)).setWordWrapWidth(Math.max(60, right - (sx + PAD)));
    for (let size = 22; this.title.height > MIN_TAP && size >= 14; size -= 2) {
      this.title.setFontSize(textPx(size));
    }
    this.title.setPosition(sx + PAD, sy + PAD + (MIN_TAP - this.title.height) / 2);
    if (hasTabs) {
      const n = this.tabButtons.length;
      const bw = (inner - GAP * (n - 1)) / n;
      const ty = sy + PAD + MIN_TAP + GAP + MIN_TAP / 2;
      this.tabButtons.forEach((tab, i) => {
        tab.button.setMinWidth(bw);
        tab.button.setPosition(sx + PAD + bw / 2 + i * (bw + GAP), ty);
      });
    }
    this.noticeText
      .setPosition(sx + PAD, sy + head - PAD / 2 - noticeH + 4)
      .setVisible(this.notice !== '');
    this.empty
      .setText(this.opts.rows.length === 0 ? (this.opts.emptyText ?? '') : '')
      .setWordWrapWidth(inner)
      .setPosition(sx + PAD, this.listTop + 12);
    this.scrollTo(this.scroll);
    this.draw();
  }

  // --- scrolling and drawing ---------------------------------------------------------------------------
  private maxScroll(): number {
    const n = this.opts?.rows.length ?? 0;
    const over = n * this.rowH - this.listH;
    return over > 0 ? over + TAP_SCROLL_ROOM : 0;
  }

  private scrollTo(y: number): void {
    this.scroll = Math.min(this.maxScroll(), Math.max(0, y));
    this.draw();
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) {
      this.slots.push({
        label: makeText(this.scene, FONT_DISPLAY, 19, COLORS.text, true).setDepth(DEPTH + 5),
        detail: makeText(this.scene, FONT_MONO, 11, COLORS.textDim).setDepth(DEPTH + 5),
        tag: makeText(this.scene, FONT_MONO, 11, COLORS.holoCss)
          .setOrigin(1, 0)
          .setDepth(DEPTH + 5),
        icon: this.scene.add
          .image(0, 0, '__DEFAULT')
          .setOrigin(0, 0)
          .setDepth(DEPTH + 5)
          .setVisible(false),
      });
    }
    return this.slots[i]!;
  }

  private draw(): void {
    const opts = this.opts;
    const g = this.rowGfx;
    g.clear();
    for (const s of this.slots) {
      s.label.setVisible(false);
      s.detail.setVisible(false);
      s.tag.setVisible(false);
      s.icon.setVisible(false);
    }
    if (!opts || !this.opened) return this.tap.hide();
    const { x, w } = this.sheet;
    this.tap.place(
      { x, y: this.listTop, w, h: this.listH },
      this.scroll,
      this.maxScroll(),
      this.listH - this.rowH,
    );
    const first = Math.floor(this.scroll / this.rowH);
    const count = Math.ceil(this.listH / this.rowH) + 1;
    let used = 0;
    for (let i = first; i < Math.min(opts.rows.length, first + count); i++) {
      const row = opts.rows[i]!;
      const y = this.listTop + i * this.rowH - this.scroll;
      // Rows under the header are covered by it; rows that would pass the bottom edge are not drawn.
      if (y + this.rowH > this.listTop + this.listH + 0.5) continue;
      if (y + this.rowH <= this.listTop) continue;
      const pressed = this.press?.row === i && !this.press.moved;
      g.fillStyle(pressed ? COLORS.panelActive : COLORS.panel, 1).fillRect(
        x + PAD,
        y + 2,
        w - PAD * 2,
        this.rowH - 4,
      );
      g.lineStyle(1, COLORS.steel, lineAlpha(0.35)).strokeRect(
        x + PAD + 0.5,
        y + 2.5,
        w - PAD * 2 - 1,
        this.rowH - 5,
      );
      const s = this.slot(used++);
      const tagW = row.tag ? 96 : 0;
      s.tag
        .setText(row.tag ?? '')
        .setColor(row.tagWarn ? COLORS.dangerCss : COLORS.holoCss)
        .setPosition(x + w - PAD - 8, y + 10)
        .setVisible(Boolean(row.tag));
      const art = row.art && this.scene.textures.exists(row.art) ? row.art : null;
      const indent = art ? ICON + 6 : 0;
      if (art) {
        s.icon
          .setTexture(art)
          .setDisplaySize(ICON, ICON)
          .setAlpha(row.dim ? 0.5 : 1)
          .setPosition(x + PAD + 6, y + (this.rowH - ICON) / 2)
          .setVisible(true);
      }
      s.label
        .setText(row.label)
        .setColor(row.dim ? COLORS.textDim : COLORS.text)
        .setWordWrapWidth(w - PAD * 2 - 16 - tagW - indent)
        .setPosition(x + PAD + 8 + indent, y + 7)
        .setVisible(true);
      s.detail
        .setText(ellipsize(row.detail, w - PAD * 2 - 16 - indent, DETAIL_LINES))
        .setWordWrapWidth(w - PAD * 2 - 16 - indent)
        .setPosition(x + PAD + 8 + indent, y + 32)
        .setVisible(true);
      s.label.setMaxLines(1);
      s.detail.setMaxLines(DETAIL_LINES);
    }
  }

  // --- pointer -----------------------------------------------------------------------------------------
  private rowAt(sy: number): number {
    const n = this.opts?.rows.length ?? 0;
    const i = Math.floor((sy - this.listTop + this.scroll) / this.rowH);
    return i >= 0 && i < n ? i : -1;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.opened) return;
    const y = p.y / DPR;
    this.press = { y, scroll: this.scroll, moved: false, row: this.rowAt(y) };
    this.draw();
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const pr = this.press;
    if (!pr || !this.opened || !p.isDown) return;
    const dy = p.y / DPR - pr.y;
    if (!pr.moved && Math.abs(dy) > TAP_SLOP) pr.moved = true;
    if (pr.moved) this.scrollTo(pr.scroll - dy);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const pr = this.press;
    if (!pr) return;
    this.press = null;
    if (!this.opened) return;
    if (pr.moved) {
      this.draw();
      return;
    }
    const y = p.y / DPR;
    const i = this.rowAt(y);
    if (i >= 0 && i === pr.row && y >= this.listTop && y <= this.listTop + this.listH) {
      this.pick(i);
    } else this.draw();
  }

  /** Lay out again with the last placement (the list changed size). */
  relayout(): void {
    if (this.place) this.layout(this.place);
  }

  /** Re-render the header strings after a locale change. */
  refreshText(): void {
    for (const tab of this.tabButtons) tab.button.refresh();
    this.action?.refresh();
    this.close.refresh();
  }
}
