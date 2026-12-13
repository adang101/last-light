/**
 * The colony view's screen-space UI: top bar, bottom tab bar, the room / colonist detail panel and the
 * recent-events line. Everything is drawn on the scene's UI camera in CSS pixels; all words are string keys.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP } from '../ui/theme';
import { resourceName } from './colonyText';
import type { Row, TopBarModel } from './colonyText';

export const HUD_DEPTH = 100;
const GAP = 4;
const PAD = 6;
export const CHIP_H = 40;
export const TAB_H = 56;
export const SIDE_PANEL_W = 340;

const text = (
  scene: Phaser.Scene,
  font: string,
  size: number,
  color: string,
  bold = false,
): Phaser.GameObjects.Text =>
  scene.add
    .text(0, 0, '', {
      fontFamily: font,
      fontSize: `${size}px`,
      color,
      ...(bold ? { fontStyle: 'bold' } : {}),
    })
    .setResolution(DPR);

// --- top bar -------------------------------------------------------------------------------------------
interface Chip {
  id: string;
  w: number;
  box: HoloRect;
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
  shown: boolean;
}

const CHIP_DEFS: { id: string; w: number }[] = [
  { id: 'rations', w: 94 },
  { id: 'alloys', w: 94 },
  { id: 'data', w: 94 },
  { id: 'cryo', w: 84 },
  { id: 'power', w: 92 },
  { id: 'pop', w: 112 },
  { id: 'hungry', w: 98 },
];

export class TopBar {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly back: Phaser.GameObjects.Container;
  private readonly backBox: HoloRect;
  private readonly backLabel: Phaser.GameObjects.Text;
  private readonly chips: Chip[] = [];
  height = 0;

  constructor(scene: Phaser.Scene, onBack: () => void) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH);
    this.objects.push(this.bg);
    this.backBox = new HoloRect(scene, 'button');
    this.backLabel = text(scene, FONT_DISPLAY, 17, COLORS.text, true).setOrigin(0.5);
    const hit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerup', onBack);
    this.back = scene.add
      .container(0, 0, [this.backBox, this.backLabel, hit])
      .setDepth(HUD_DEPTH + 1);
    this.back.setData('hit', hit);
    this.objects.push(this.back);
    for (const def of CHIP_DEFS) {
      const box = new HoloRect(scene, 'panel').setDepth(HUD_DEPTH + 1);
      const label = text(scene, FONT_DISPLAY, 12, COLORS.textDim).setDepth(HUD_DEPTH + 2);
      const value = text(scene, FONT_MONO, 13, COLORS.text, true).setDepth(HUD_DEPTH + 2);
      this.chips.push({ id: def.id, w: def.w, box, label, value, shown: true });
      this.objects.push(box, label, value);
    }
    this.refreshText();
  }

  private chip(id: string): Chip {
    return this.chips.find((c) => c.id === id)!;
  }

  private set(id: string, label: string, value: string, danger = false): void {
    const c = this.chip(id);
    c.label.setText(label).setColor(danger ? COLORS.dangerCss : COLORS.textDim);
    c.value.setText(value).setColor(danger ? COLORS.dangerCss : COLORS.text);
    c.box.setVariant(danger ? 'danger' : 'panel');
  }

  /** (Re)set the back label from its string key (also after a locale change). */
  refreshText(): void {
    this.backLabel.setText(t('ui.colony.back'));
  }

  update(m: TopBarModel): void {
    for (const s of m.stock) {
      this.set(s.id, resourceName(s.id), t('ui.colony.stock', { amount: s.amount, cap: s.cap }));
    }
    this.set(
      'power',
      t(m.power.short ? 'ui.colony.power_short' : 'ui.colony.power'),
      t('ui.colony.power_value', { supply: m.power.supply, demand: m.power.demand }),
      m.power.short,
    );
    this.set(
      'pop',
      t('ui.colony.pop'),
      t('ui.colony.pop_value', { count: m.colonists, beds: m.beds }),
    );
    this.set('hungry', t('ui.colony.hungry'), t('ui.colony.hungry_value'), true);
    this.chip('hungry').shown = m.hungry;
  }

  /** Flow the back button and chips over `w`; returns the bar height. */
  layout(w: number): number {
    const backW = 74;
    let x = PAD;
    let y = PAD;
    const rowH = CHIP_H;
    this.backBox.setSize(backW, rowH).setPosition(-backW / 2, -rowH / 2);
    this.backLabel.setPosition(0, 0);
    const hit = this.back.getData('hit') as Phaser.GameObjects.Rectangle;
    hit.setSize(backW, Math.max(rowH, MIN_TAP));
    hit.input?.hitArea.setTo(0, 0, backW, Math.max(rowH, MIN_TAP));
    this.back.setPosition(x + backW / 2, y + rowH / 2);
    x += backW + GAP;
    for (const c of this.chips) {
      c.box.setVisible(c.shown);
      c.label.setVisible(c.shown);
      c.value.setVisible(c.shown);
      if (!c.shown) continue;
      if (x + c.w > w - PAD) {
        x = PAD;
        y += rowH + GAP;
      }
      c.box.setSize(c.w, rowH).setPosition(x, y);
      c.label.setPosition(x + 6, y + 4);
      c.value.setPosition(x + 6, y + 19);
      x += c.w + GAP;
    }
    this.height = y + rowH + PAD;
    this.bg.setSize(w, this.height).setPosition(0, 0);
    return this.height;
  }
}

// --- tab bar -------------------------------------------------------------------------------------------
export const TABS = ['colony', 'map', 'squads', 'research', 'ship'] as const;
export type TabId = (typeof TABS)[number];

export class TabBar {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly tabs: {
    id: TabId;
    box: HoloRect;
    label: Phaser.GameObjects.Text;
    note: Phaser.GameObjects.Text;
  }[] = [];

  constructor(scene: Phaser.Scene) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH);
    this.objects.push(this.bg);
    for (const id of TABS) {
      const active = id === 'colony';
      const box = new HoloRect(scene, active ? 'active' : 'panel', true).setDepth(HUD_DEPTH + 1);
      const label = text(scene, FONT_DISPLAY, 16, active ? COLORS.text : COLORS.textDim, true)
        .setOrigin(0.5)
        .setDepth(HUD_DEPTH + 2);
      const note = text(scene, FONT_DISPLAY, 10, COLORS.textDim)
        .setOrigin(0.5)
        .setDepth(HUD_DEPTH + 2);
      this.tabs.push({ id, box, label, note });
      this.objects.push(box, label, note);
    }
    this.refreshText();
  }

  refreshText(): void {
    for (const tab of this.tabs) {
      tab.label.setText(t(`ui.colony.tab.${tab.id}`));
      tab.note.setText(tab.id === 'colony' ? '' : t('ui.colony.tab_locked'));
    }
  }

  layout(w: number, h: number): number {
    this.bg.setSize(w, TAB_H).setPosition(0, h - TAB_H);
    const tw = Math.min(170, (w - 2 * PAD - 4 * GAP) / 5);
    const total = tw * 5 + GAP * 4;
    let x = (w - total) / 2;
    const y = h - TAB_H + PAD / 2;
    for (const tab of this.tabs) {
      tab.box.setSize(tw, TAB_H - PAD).setPosition(x, y);
      const locked = tab.id !== 'colony';
      tab.label.setPosition(x + tw / 2, y + (locked ? 16 : (TAB_H - PAD) / 2));
      tab.note.setPosition(x + tw / 2, y + 36);
      x += tw + GAP;
    }
    return TAB_H;
  }
}

// --- detail panel --------------------------------------------------------------------------------------
interface Slot {
  kind: Row['kind'] | '';
  left: Phaser.GameObjects.Text;
  right: Phaser.GameObjects.Text;
}

const PANEL_PAD = 14;

export interface PanelPlace {
  /** 'side' fills a column on the right (desktop); 'sheet' rises from above the tab bar (phones). */
  mode: 'side' | 'sheet';
  screenW: number;
  screenH: number;
  top: number;
  bottom: number;
}

/** The detail panel. Action rows (build, assign, collect: M2d) mount below the rows, see `actionsY`. */
export class DetailPanel {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly solid: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly close: Button;
  private readonly slots: Slot[] = [];
  private rows: Row[] = [];
  private place: PanelPlace | null = null;
  visible = false;
  /** Screen rectangle taken by the panel (zero size when hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Where the M2d action buttons (Assign, Collect, Upgrade...) start, in panel space; set by `render`. */
  actionsY = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    onClose: () => void,
  ) {
    this.solid = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 10);
    this.box = new HoloRect(scene, 'panel', true).setDepth(HUD_DEPTH + 11);
    this.bars = scene.add.graphics().setDepth(HUD_DEPTH + 12);
    this.close = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.close',
      fontSize: 13,
      minWidth: 70,
      onClick: onClose,
    }).setDepth(HUD_DEPTH + 13);
    this.objects.push(this.solid, this.box, this.bars, this.close);
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.visible = v;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    for (const s of this.slots) {
      s.left.setVisible(v);
      s.right.setVisible(v);
    }
    if (!v) this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  hide(): void {
    this.rows = [];
    this.setVisible(false);
  }

  /** Show or refresh the panel with these rows. Returns its screen rectangle. */
  show(rows: Row[], place: PanelPlace): { x: number; y: number; w: number; h: number } {
    this.rows = rows;
    this.place = place;
    this.setVisible(true);
    this.render();
    return this.rect;
  }

  /** Re-render with the last placement (rows changed or the screen resized). */
  render(): void {
    const place = this.place;
    if (!place || !this.visible) return;
    const w = place.mode === 'side' ? SIDE_PANEL_W : place.screenW;
    const x = place.mode === 'side' ? place.screenW - w : 0;
    const maxH = place.screenH - place.top - place.bottom;
    const limit = place.mode === 'side' ? maxH : Math.min(maxH, Math.round(place.screenH * 0.6));
    const inner = w - PANEL_PAD * 2;
    this.bars.clear();
    const closeW = this.close.width;
    let y = PANEL_PAD;
    let used = 0;
    const barsToDraw: { x: number; y: number; frac: number }[] = [];
    for (const row of this.rows) {
      const slot = this.slot(used);
      this.styleSlot(slot, row.kind);
      const titleW = row.kind === 'title' ? inner - closeW - 8 : inner;
      let top = y;
      if (row.kind === 'head') top += 8;
      if (row.kind === 'bar') {
        if (top + 10 > limit - PANEL_PAD) break;
        slot.left.setText('').setVisible(false);
        slot.right.setText('').setVisible(false);
        barsToDraw.push({ x: x + PANEL_PAD, y: top + 2, frac: row.frac ?? 0 });
        y = top + 14;
        used++;
        continue;
      }
      slot.left.setVisible(true);
      slot.right.setVisible(row.kind === 'kv');
      slot.right.setText(row.kind === 'kv' ? (row.value ?? '') : '');
      const rightW = row.kind === 'kv' ? slot.right.width : 0;
      slot.left.setWordWrapWidth(row.kind === 'kv' ? Math.max(60, inner - rightW - 10) : titleW);
      slot.left.setText(row.text);
      const h = Math.max(slot.left.height, row.kind === 'kv' ? slot.right.height : 0);
      if (top + h > limit - PANEL_PAD) {
        slot.left.setVisible(false);
        slot.right.setVisible(false);
        break;
      }
      slot.left.setPosition(x + PANEL_PAD, top);
      slot.right.setPosition(x + w - PANEL_PAD, top + 2);
      y =
        top +
        h +
        (row.kind === 'title'
          ? 6
          : row.kind === 'kv'
            ? 3
            : row.kind === 'dim' || row.kind === 'sub'
              ? 5
              : 2);
      // the Close button sits beside the title: the rows below start under it
      if (row.kind === 'title') y = Math.max(y, PANEL_PAD + this.close.height + 4);
      used++;
    }
    for (let i = used; i < this.slots.length; i++) {
      this.slots[i]!.left.setVisible(false);
      this.slots[i]!.right.setVisible(false);
    }
    this.actionsY = y;
    const h = place.mode === 'side' ? maxH : Math.min(limit, y + PANEL_PAD);
    const py = place.mode === 'side' ? place.top : place.screenH - place.bottom - h;
    // slots were positioned for y = place.top; shift them for a sheet
    const dy = py;
    for (let i = 0; i < used; i++) {
      this.slots[i]!.left.y += dy;
      this.slots[i]!.right.y += dy;
    }
    for (const b of barsToDraw) {
      this.drawBar(b.x, b.y + dy, inner, b.frac);
    }
    this.solid.setPosition(x, py).setSize(w, h);
    this.box.setSize(w, h).setPosition(x, py);
    this.close.setPosition(x + w - PANEL_PAD - closeW / 2, py + PANEL_PAD + 16);
    this.rect = { x, y: py, w, h };
  }

  private drawBar(x: number, y: number, w: number, frac: number): void {
    this.bars.fillStyle(0x05080d, 1).fillRect(x, y, w, 8);
    this.bars.fillStyle(COLORS.amber, 1).fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 8);
    this.bars.lineStyle(1, 0x8a96a0, 0.6).strokeRect(x + 0.5, y + 0.5, w - 1, 7);
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) {
      const left = text(this.scene, FONT_DISPLAY, 15, COLORS.text).setDepth(HUD_DEPTH + 12);
      const right = text(this.scene, FONT_MONO, 12, COLORS.text)
        .setOrigin(1, 0)
        .setDepth(HUD_DEPTH + 12);
      this.slots.push({ kind: '', left, right });
    }
    return this.slots[i]!;
  }

  private styleSlot(slot: Slot, kind: Row['kind']): void {
    if (slot.kind === kind) return;
    slot.kind = kind;
    const L = slot.left;
    switch (kind) {
      case 'title':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: '24px',
          fontStyle: 'bold',
          color: COLORS.text,
        });
        break;
      case 'sub':
        L.setStyle({
          fontFamily: FONT_MONO,
          fontSize: '12px',
          fontStyle: 'normal',
          color: COLORS.textDim,
        });
        break;
      case 'head':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: 'bold',
          color: COLORS.amberCss,
        });
        L.setLetterSpacing(1.5);
        break;
      case 'dim':
        L.setStyle({
          fontFamily: FONT_MONO,
          fontSize: '11px',
          fontStyle: 'normal',
          color: COLORS.textDim,
        });
        break;
      case 'warn':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: 'bold',
          color: COLORS.dangerCss,
        });
        break;
      default:
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: 'normal',
          color: COLORS.text,
        });
    }
    if (kind !== 'head') L.setLetterSpacing(0);
    L.setResolution(DPR);
  }
}

// --- recent events line --------------------------------------------------------------------------------
export class EventLine {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly back: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private shownAt = -1e9;

  constructor(scene: Phaser.Scene) {
    this.back = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 0.78)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 4);
    this.label = text(scene, FONT_MONO, 12, COLORS.text).setDepth(HUD_DEPTH + 5);
    this.objects.push(this.back, this.label);
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.back.setVisible(v);
    this.label.setVisible(v);
  }

  show(line: string, now: number): void {
    this.label.setText(line);
    this.shownAt = now;
  }

  /** Place the line at the top-left of the viewport; fade out after a while. */
  place(x: number, y: number, maxW: number, now: number): void {
    const age = now - this.shownAt;
    const visible = this.label.text !== '' && age < 14_000;
    this.setVisible(visible);
    if (!visible) return;
    this.label.setWordWrapWidth(Math.max(80, maxW - 16));
    this.label.setPosition(x + 8, y + 5);
    this.back.setPosition(x, y).setSize(this.label.width + 16, this.label.height + 10);
    const alpha = age > 11_000 ? 1 - (age - 11_000) / 3000 : 1;
    this.label.setAlpha(alpha);
    this.back.setAlpha(alpha);
  }
}
