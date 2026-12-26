/**
 * The Build menu: a card list of the seven buildable room types with the cost for the chosen width, what the
 * room gives per hour per cell, and a width stepper. Choosing a card hands the type and width to the scene,
 * which enters 'place' mode. Unaffordable or builder-less cards are dimmed with the reason.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ColonyState, RoomDef, RoomTypeId } from '../../shared/colony';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale, MIN_TAP } from '../ui/theme';
import { HUD_DEPTH } from './ColonyHud';
import { buildMenuItems, BUILDABLE } from './buildPlan';
import type { BuildMenuItem } from './buildPlan';
import { resourceName } from './colonyText';
import { ScrollDrag } from './scrollDrag';
import type { Rect } from './layout';
import { objectRect, speaks, spokenText } from '../access/model';

const PAD = 10;
const CARD_H = 100;
const CARD_GAP = 6;
const STEP_W = 44;
const COUNT_W = 64;
const HEADER_H = 56;

/** What a room gives, as one short line: output, beds, storage or morale (tier 1, per cell). */
export function buildInfoLine(def: RoomDef): string {
  if (def.produces) {
    const res = def.produces.resource;
    return t('ui.colony.build.info_output', {
      amount: def.produces.perCellPerHour[0],
      resource: res === 'power' ? t('resource.power.name') : resourceName(res),
    });
  }
  if (def.bedsPerCell) return t('ui.colony.build.info_beds', { amount: def.bedsPerCell[0] });
  if (def.storagePerCell) {
    return t('ui.colony.build.info_storage', { amount: def.storagePerCell[0] });
  }
  if (def.moraleBonus) return t('ui.colony.build.info_morale', { amount: def.moraleBonus[0] });
  return '';
}

export interface BuildMenuPlace {
  mode: 'side' | 'sheet';
  screenW: number;
  screenH: number;
  top: number;
  bottom: number;
}

interface Card {
  type: RoomTypeId;
  hit: Phaser.GameObjects.Rectangle;
  box: HoloRect;
  name: Phaser.GameObjects.Text;
  cost: Phaser.GameObjects.Text;
  info: Phaser.GameObjects.Text;
  reason: Phaser.GameObjects.Text;
  less: Button;
  more: Button;
  count: Phaser.GameObjects.Text;
}

export class BuildMenu {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly solid: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly title: Phaser.GameObjects.Text;
  private readonly close: Button;
  private readonly cards: Card[] = [];
  private readonly scroll: ScrollDrag;
  private readonly cells: Partial<Record<RoomTypeId, number>> = {};
  private items: BuildMenuItem[] = [];
  private itemsFor: ColonyState | null = null;
  private itemsSig = '';
  private state: ColonyState | null = null;
  private place: BuildMenuPlace | null = null;
  open = false;
  /** Screen rectangle of the menu (zero size while closed). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onPick: (type: RoomTypeId, cells: number) => void,
    private readonly onClose: () => void,
  ) {
    const d = HUD_DEPTH + 20;
    this.solid = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(d);
    this.box = new HoloRect(scene, 'panel', true).setDepth(d + 1);
    this.title = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(24),
        fontStyle: 'bold',
        color: COLORS.text,
      })
      .setResolution(DPR)
      .setDepth(d + 2);
    this.close = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.close',
      fontSize: 13,
      minWidth: 70,
      onClick: () => this.onClose(),
    }).setDepth(d + 3);
    this.objects.push(this.solid, this.box, this.title, this.close);
    for (const def of BUILDABLE) this.cards.push(this.makeCard(def, d + 2));
    this.scroll = new ScrollDrag(
      scene,
      (x, y) => {
        const r = this.rect;
        return this.open && x >= r.x && x <= r.x + r.w && y >= r.y + this.head && y <= r.y + r.h;
      },
      () => this.applyScroll(),
      { area: () => this.rect, depth: HUD_DEPTH + 40 },
    );
    this.setVisible(false);
  }

  private head = HEADER_H;
  /** Each card's top under the header, and the end of the last. */
  private tops: number[] = [0];

  private makeCard(def: RoomDef, depth: number): Card {
    const scene = this.scene;
    const txt = (font: string, size: number, color: string, bold = false) =>
      scene.add
        .text(0, 0, '', {
          fontFamily: font,
          fontSize: fontPx(size),
          color,
          ...(bold ? { fontStyle: 'bold' } : {}),
        })
        .setResolution(DPR)
        .setDepth(depth + 1);
    const hit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
      .setOrigin(0, 0)
      .setDepth(depth + 3)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (!this.scroll.moved) this.pick(def.id);
    });
    speaks(hit, () => {
      const card = this.cards.find((c) => c.hit === hit);
      const item = this.items.find((i) => i.type === def.id);
      if (!card || !item) return null;
      return {
        id: hit,
        label: spokenText([card.name.text, card.cost.text, card.info.text].join(', ')),
        enabled: item.enabled,
        press: () => this.pick(def.id),
        rect: () => objectRect(hit),
      };
    });
    const step = (dir: number) => () => {
      if (this.scroll.moved) return;
      const item = this.items.find((i) => i.type === def.id);
      if (!item) return;
      this.cells[def.id] = Math.min(item.maxCells, Math.max(item.minCells, item.cells + dir));
      this.refreshItems();
    };
    const card: Card = {
      type: def.id,
      hit,
      box: new HoloRect(scene, 'button').setDepth(depth),
      name: txt(FONT_DISPLAY, 19, COLORS.text, true),
      cost: txt(FONT_MONO, 13, COLORS.amberCss, true),
      info: txt(FONT_MONO, 11, COLORS.textDim),
      reason: txt(FONT_MONO, 11, COLORS.dangerCss),
      less: new Button(scene, 0, 0, {
        labelKey: 'ui.colony.build.less',
        fontSize: 18,
        minWidth: STEP_W,
        onClick: step(-1),
      }).setDepth(depth + 4),
      more: new Button(scene, 0, 0, {
        labelKey: 'ui.colony.build.more',
        fontSize: 18,
        minWidth: STEP_W,
        onClick: step(1),
      }).setDepth(depth + 4),
      count: txt(FONT_DISPLAY, 16, COLORS.text, true),
    };
    card.count.setOrigin(0.5, 0.5);
    return card;
  }

  private cardObjects(c: Card): Phaser.GameObjects.GameObject[] {
    return [c.hit, c.box, c.name, c.cost, c.info, c.reason, c.less, c.more, c.count];
  }

  private setVisible(v: boolean): void {
    this.open = v;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    for (const c of this.cards) {
      for (const o of this.cardObjects(c)) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    }
    if (!v) {
      this.rect = { x: 0, y: 0, w: 0, h: 0 };
      this.scroll.hidePager();
    }
  }

  private pick(type: RoomTypeId): void {
    const item = this.items.find((i) => i.type === type);
    if (item?.enabled) this.onPick(item.type, item.cells);
  }

  hide(): void {
    this.setVisible(false);
  }

  /** Open (or refresh) the menu for this colony and screen placement. */
  show(state: ColonyState, place: BuildMenuPlace): void {
    if (!this.open) this.scroll.reset();
    this.state = state;
    this.place = place;
    this.setVisible(true);
    this.refreshItems();
  }

  /** The colony changed: refresh the cards (cheap while the state object is the same). */
  update(state: ColonyState): void {
    if (!this.open) return;
    this.state = state;
    this.refreshItems();
  }

  /** The current cards, for the dev hook and tests. */
  get current(): readonly BuildMenuItem[] {
    return this.items;
  }

  /** Dev and tests: pick a card as a tap on it would. */
  choose(type: RoomTypeId, cells?: number): void {
    if (cells !== undefined) {
      this.cells[type] = cells;
      this.refreshItems();
    }
    this.pick(type);
  }

  private refreshItems(): void {
    const state = this.state;
    if (!state || !this.open) return;
    const sig = JSON.stringify(this.cells);
    if (this.itemsFor !== state || this.itemsSig !== sig) {
      this.items = buildMenuItems(state, this.cells);
      this.itemsFor = state;
      this.itemsSig = sig;
    }
    this.render();
  }

  private render(): void {
    const place = this.place;
    if (!place || !this.open) return;
    const wide = place.mode === 'side';
    const w = wide ? 420 : place.screenW;
    const x = 0;
    const maxH = place.screenH - place.top - place.bottom;
    const cw = w - PAD * 2;
    const large = textScale() > 1;
    // the words first: with large text a card is as tall as they are, and its stepper stands under them
    this.title.setText(t('ui.colony.build.title')).setWordWrapWidth(w - this.close.width - PAD * 3);
    const heads = large
      ? Math.max(HEADER_H, this.close.height + 8, this.title.height + 24)
      : HEADER_H;
    this.head = heads;
    this.tops = [0];
    this.items.forEach((item, i) => {
      const c = this.cards[i]!;
      const stepper = item.maxCells > item.minCells;
      // as wide as the stepper really stands (its buttons are never under a finger's size)
      const stepW = stepper ? Math.max(STEP_W, c.less.width) * 2 + COUNT_W : COUNT_W;
      const textW = large ? cw - PAD * 2 : cw - stepW - PAD * 3;
      c.name.setWordWrapWidth(large ? textW : null).setText(t(item.def.nameKey));
      c.info.setWordWrapWidth(textW).setText(buildInfoLine(item.def));
      c.reason.setWordWrapWidth(textW).setText(item.reasonKey ? t(item.reasonKey) : '');
      c.cost
        .setWordWrapWidth(large ? textW : null)
        .setText(
          t('ui.colony.build.cost', { amount: item.cost, resource: resourceName('alloys') }),
        );
      c.count.setText(t('ui.colony.build.cells', { cells: item.cells }));
      const words =
        8 +
        c.name.height +
        2 +
        c.cost.height +
        3 +
        c.info.height +
        2 +
        (item.reasonKey ? c.reason.height : 0) +
        8;
      const cardH = large
        ? Math.max(CARD_H, words + Math.max(MIN_TAP, c.less.height) + 6)
        : Math.max(CARD_H, words);
      this.tops.push(this.tops[i]! + cardH + CARD_GAP);
    });
    const contentH = heads + this.tops[this.items.length]! + PAD;
    const h = Math.min(contentH, wide ? maxH : Math.round(place.screenH * 0.72), maxH);
    const py = place.screenH - place.bottom - h;
    this.rect = { x, y: py, w, h };
    this.scroll.setMax(contentH - h);
    this.solid.setPosition(x, py).setSize(w, h);
    this.box.setSize(w, h).setPosition(x, py);
    this.title.setPosition(x + PAD + 4, py + 12);
    this.close.setPosition(x + w - PAD - this.close.width / 2, py + heads / 2);
    this.rect = { x, y: py, w, h };
    this.items.forEach((item, i) => {
      const c = this.cards[i]!;
      const stepper = item.maxCells > item.minCells;
      const cardH = this.tops[i + 1]! - this.tops[i]! - CARD_GAP;
      c.hit.setSize(cw, cardH);
      c.hit.input?.hitArea.setTo(0, 0, cw, cardH);
      c.box.setVariant(item.enabled ? 'button' : 'panel').setSize(cw, cardH);
      c.less.setVisible(stepper).setEnabled(item.cells > item.minCells);
      c.more.setVisible(stepper).setEnabled(item.cells < item.maxCells);
      const dim = item.enabled ? 1 : 0.5;
      for (const o of [c.name, c.cost, c.info, c.box]) {
        (o as unknown as Phaser.GameObjects.Image).setAlpha(dim);
      }
    });
    // a room the campaign has not opened has no card: its parts do not stay behind
    for (const c of this.cards.slice(this.items.length)) {
      for (const o of this.cardObjects(c))
        (o as unknown as Phaser.GameObjects.Image).setVisible(false);
    }
    this.applyScroll();
  }

  private applyScroll(): void {
    if (!this.open) return;
    const { x, y: py, w, h } = this.rect;
    const cw = w - PAD * 2;
    const off = this.scroll.offset;
    this.items.forEach((item, i) => {
      const c = this.cards[i]!;
      const top = this.head + this.tops[i]! - off;
      const cardH = this.tops[i + 1]! - this.tops[i]! - CARD_GAP;
      const show = top >= this.head - 2 && top + cardH <= h - 2 - this.scroll.reserve;
      for (const o of this.cardObjects(c))
        (o as unknown as Phaser.GameObjects.Image).setVisible(show);
      const stepper = item.maxCells > item.minCells;
      c.less.setVisible(show && stepper);
      c.more.setVisible(show && stepper);
      c.reason.setVisible(show && c.reason.text !== '');
      if (!show) return;
      const cx = x + PAD;
      const cy = py + top;
      c.hit.setPosition(cx, cy);
      c.box.setPosition(cx, cy);
      c.name.setPosition(cx + 12, cy + 8);
      c.cost.setPosition(cx + 12, cy + 8 + c.name.height + 2);
      c.info.setPosition(cx + 12, cy + 8 + c.name.height + 2 + c.cost.height + 3);
      c.reason.setPosition(cx + 12, c.info.y + c.info.height + 2);
      const stepW_ = Math.max(STEP_W, c.less.width);
      const countW = Math.max(COUNT_W, c.count.width + 8);
      const stepW = stepper ? stepW_ * 2 + countW : countW;
      const sx = cx + cw - PAD - stepW;
      // large text: the stepper sits at the card's foot, under the words
      const sy =
        textScale() > 1 ? cy + cardH - Math.max(MIN_TAP, c.less.height) / 2 - 4 : cy + cardH / 2;
      if (stepper) {
        c.less.setPosition(sx + stepW_ / 2, sy);
        c.count.setPosition(sx + stepW_ + countW / 2, sy);
        c.more.setPosition(sx + stepW_ + countW + stepW_ / 2, sy);
      } else {
        c.count.setPosition(sx + countW / 2, sy);
      }
    });
  }
}
