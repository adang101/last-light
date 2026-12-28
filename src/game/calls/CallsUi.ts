/**
 * The calls outside the war table (M4k): a small chip on Colony and Map with their count and the shortest time, and the
 * list it opens. A pair is shown together, side by side where there is room and one above the other where there is not,
 * saying that one squad cannot do both. A block's tap opens that call's card on the war table. Words and order come from
 * `./model`; this only places them.
 */
import { gesture } from '../ui/pointer';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { ensurePixelTexture } from '../pixel/icons/textures';
import { releaseStoryArt, ensureStoryArt } from '../story/artSource';
import { pixelCardScale } from '../story/art';
import { colonyKeys } from '../colony/art';
import { Button } from '../ui/Button';
import { TapScroll } from '../ui/TapScroll';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP, fontPx, textScale } from '../ui/theme';
import { CALL_CARD } from './art';
import { callListModel } from './model';
import type { CallBlock, CallChipModel, CallGroup } from './model';
import type { ColonyState } from '../../shared/colony';
import { isModal, mute, objectRect, speaks, spokenText } from '../access/model';

/** Two blocks of a pair stand side by side from this width. */
export const PAIR_SIDE_WIDTH = 600;
const PAD = 10;
const ICON = 18;
const DEPTH = HUD_DEPTH + 14;
/** A list area shorter than this is laid out tighter. */
const SHORT_LIST = 500;

export interface CallsUiHost {
  state(): ColonyState;
  minute(): number;
  /** The screen under the top bar and above the tabs. */
  area(): { x: number; y: number; w: number; h: number };
  /** Open a call's card. */
  open(callId: string): void;
  /** The list is about to open: other sheets give way. */
  closeOthers(): void;
  /** The list opened or closed. */
  changed(): void;
}

export class CallsUi {
  private readonly chipBox: Phaser.GameObjects.Rectangle;
  private readonly chipIcon: Phaser.GameObjects.Image | null = null;
  private readonly chipText: Phaser.GameObjects.Text;
  private chipSig = '';
  /** The chip's screen rectangle (zero size while hidden). */
  chipRect = { x: 0, y: 0, w: 0, h: 0 };
  private listObjects: Phaser.GameObjects.GameObject[] = [];
  private art: string[] = [];
  private listSig = '';
  private shown = false;
  private readonly times = new Map<string, Phaser.GameObjects.Text>();
  /** Each block's screen rectangle, for the dev hook and tests. */
  blockRects: { id: string; x: number; y: number; w: number; h: number }[] = [];
  private scroll = 0;
  private maxScroll = 0;
  private drag: { y: number; from: number; moved: boolean } | null = null;
  /** The tap path for the drag that scrolls the list. */
  private tap: TapScroll | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: CallsUiHost,
  ) {
    this.chipBox = scene.add
      .rectangle(0, 0, 10, MIN_TAP, COLORS.background, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLORS.amber, 0.8)
      .setDepth(HUD_DEPTH + 4)
      .setInteractive({ useHandCursor: true });
    this.chipBox.on('pointerup', () => this.openList());
    speaks(this.chipBox, () => ({
      label: spokenText(this.chipText.text),
      enabled: true,
      press: () => this.openList(),
      rect: () => objectRect(this.chipBox),
    }));
    speaks(this.chipBox, () => ({
      label: spokenText(this.chipText.text),
      enabled: true,
      press: () => this.openList(),
      rect: () => objectRect(this.chipBox),
    }));
    const key = colonyKeys.regionIcon('calls');
    if (ensurePixelTexture(scene, key, 32, DPR)) {
      this.chipIcon = scene.add.image(0, 0, key).setDepth(HUD_DEPTH + 5);
    }
    this.chipText = scene.add
      .text(0, 0, '', { fontFamily: FONT_DISPLAY, fontSize: fontPx(14), color: COLORS.amberCss })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 5);
    this.hideChip();
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.shown) this.drag = { y: p.y / DPR, from: this.scroll, moved: false };
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown || this.maxScroll <= 0) return;
      const dy = p.y / DPR - d.y;
      if (Math.abs(dy) < 8 && !d.moved) return;
      d.moved = true;
      this.scroll = Math.min(this.maxScroll, Math.max(0, d.from - dy));
      this.listSig = '';
      this.refresh();
    });
  }

  private hideChip(): void {
    this.chipBox.setVisible(false).disableInteractive();
    this.chipText.setVisible(false);
    this.chipIcon?.setVisible(false);
    this.chipRect = { x: 0, y: 0, w: 0, h: 0 };
    this.chipSig = '';
  }

  /** Put the chip at a top-left corner; returns the height it takes (0 when hidden). Cheap when nothing changed. */
  placeChip(model: CallChipModel | null, x: number, y: number): number {
    if (!model || this.shown) {
      this.hideChip();
      return 0;
    }
    const sig = `${model.text}|${model.urgent}|${x},${y}`;
    if (sig !== this.chipSig) {
      this.chipSig = sig;
      const color = model.urgent ? COLORS.dangerCss : COLORS.amberCss;
      this.chipText.setText(model.text).setColor(color);
      const icon = this.chipIcon ? ICON + 6 : 0;
      const w = Math.ceil(this.chipText.width + icon + PAD * 2);
      this.chipRect = { x, y, w, h: MIN_TAP };
      this.chipBox
        .setPosition(x, y)
        .setSize(w, MIN_TAP)
        .setStrokeStyle(model.urgent ? 2 : 1, model.urgent ? COLORS.danger : COLORS.amber, 0.9);
      this.chipIcon?.setDisplaySize(ICON, ICON).setPosition(x + PAD + ICON / 2, y + MIN_TAP / 2);
      this.chipText.setPosition(x + PAD + icon, y + (MIN_TAP - this.chipText.height) / 2);
    }
    this.chipBox.setVisible(true).setInteractive({ useHandCursor: true });
    this.chipBox.input?.hitArea.setTo(0, 0, this.chipRect.w, MIN_TAP);
    this.chipText.setVisible(true);
    this.chipIcon?.setVisible(true);
    return MIN_TAP;
  }

  // --- the list -------------------------------------------------------------------------------------------
  get isOpen(): boolean {
    return this.shown;
  }

  openList(): void {
    if (this.shown) return;
    this.host.closeOthers();
    this.shown = true;
    this.scroll = 0;
    this.listSig = '';
    this.hideChip();
    this.refresh();
    this.host.changed();
  }

  close(): void {
    if (!this.shown) return;
    this.shown = false;
    this.clearList();
    this.host.changed();
  }

  private clearList(): void {
    this.tap?.hide();
    for (const o of this.listObjects) o.destroy();
    this.listObjects = [];
    this.times.clear();
    for (const key of this.art) releaseStoryArt(this.scene, key);
    this.art = [];
    this.blockRects = [];
    this.listSig = '';
  }

  /**
   * Per second (and on a resize): redrawn only when the calls or the place changed. The countdowns are written into
   * the text already there, so a tap is never lost to a redraw.
   */
  refresh(): void {
    if (!this.shown) return;
    const groups = callListModel(this.host.state(), this.host.minute());
    if (groups.length === 0) {
      this.close();
      return;
    }
    const area = this.host.area();
    const sig = JSON.stringify([
      groups.map((g) => ({ ...g, blocks: g.blocks.map((b) => ({ ...b, time: '' })) })),
      area,
      this.scroll,
    ]);
    if (sig === this.listSig) {
      for (const b of groups.flatMap((g) => g.blocks)) this.times.get(b.id)?.setText(b.time);
      return;
    }
    for (const o of this.listObjects) o.destroy();
    this.listObjects = [];
    this.times.clear();
    this.blockRects = [];
    this.listSig = sig;
    this.build(groups, area);
  }

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.listObjects.push(o);
    return o;
  }

  private text(
    x: number,
    y: number,
    words: string,
    color: string,
    wrap: number,
    size = 12,
    display = false,
  ): Phaser.GameObjects.Text {
    return this.add(
      this.scene.add
        .text(x, y, words, {
          fontFamily: display ? FONT_DISPLAY : FONT_MONO,
          fontSize: fontPx(size),
          fontStyle: display ? 'bold' : 'normal',
          color,
          wordWrap: { width: wrap },
        })
        .setResolution(DPR)
        .setDepth(DEPTH + 2),
    );
  }

  private icon(key: string, x: number, y: number): void {
    if (!ensurePixelTexture(this.scene, key, 32, DPR)) return;
    this.add(
      this.scene.add
        .image(x, y, key)
        .setOrigin(0, 0)
        .setDisplaySize(ICON, ICON)
        .setDepth(DEPTH + 2),
    );
  }

  private build(groups: CallGroup[], area: { x: number; y: number; w: number; h: number }): void {
    const { x, y, w, h } = area;
    const cover = this.add(
      this.scene.add
        .rectangle(x, y, w, h, COLORS.background, 1)
        .setOrigin(0, 0)
        .setDepth(DEPTH)
        .setInteractive(),
    );
    isModal(mute(cover));
    const top = y + PAD - this.scroll;
    const width = Math.min(w - PAD * 2, 900);
    const left = x + (w - width) / 2;
    const title = this.text(
      left,
      top + 12,
      t('ui.calls.title'),
      COLORS.text,
      width - 100,
      17,
      true,
    );
    const close = new Button(this.scene, left + width - 40, top + MIN_TAP / 2, {
      labelKey: 'ui.colony.close',
      fontSize: 13,
      minWidth: 80,
      onClick: () => this.close(),
    }).setDepth(DEPTH + 3);
    this.add(close);
    // large text: the button stays whole at the column's edge, and the title wraps short of it
    if (textScale() > 1) {
      close.setPosition(left + width - close.width / 2, top + Math.max(MIN_TAP, close.height) / 2);
      title.setWordWrapWidth(width - close.width - 8);
    }
    let cy = top + Math.max(MIN_TAP, close.height, title.height + 12) + PAD;
    for (const group of groups) {
      const side = group.paired && width >= PAIR_SIDE_WIDTH;
      if (group.paired) {
        this.icon(colonyKeys.regionIcon('call.pair'), left, cy);
        const say = this.text(
          left + ICON + 6,
          cy,
          t('ui.calls.pair_note'),
          COLORS.amberCss,
          width - ICON - 6,
        );
        cy += Math.max(ICON, say.height) + 8;
      }
      const bw = side ? (width - PAD) / 2 : width;
      let row = 0;
      group.blocks.forEach((b, i) => {
        const bx = side ? left + i * (bw + PAD) : left;
        const bh = this.block(b, bx, cy, bw);
        if (side) row = Math.max(row, bh);
        else cy += bh + 8;
      });
      if (side) cy += row + 8;
    }
    const over = cy + this.scroll - (y + h);
    this.tap ??= new TapScroll(this.scene, DEPTH + 4, (v) => {
      this.scroll = v;
      this.listSig = '';
      this.refresh();
    });
    // with more than fits, the foot of the area is the page button's
    const shown = over > 0 ? { ...area, h: h - this.tap.room } : area;
    this.maxScroll = over > 0 ? over + this.tap.room : 0;
    this.clip(shown);
    this.tap.place(shown, this.scroll, this.maxScroll);
  }

  /** Scrolled or too long: nothing is drawn over the tabs or the bars above. */
  private clip(area: { y: number; h: number }): void {
    const bottom = area.y + area.h;
    for (const o of this.listObjects.slice(1)) {
      if (o instanceof Phaser.GameObjects.Rectangle) {
        const h = Math.min(o.y + o.height, bottom) - Math.max(o.y, area.y);
        const top = Math.max(o.y, area.y);
        if (h <= 0) o.setVisible(false).disableInteractive();
        else {
          o.setPosition(o.x, top).setSize(o.width, h);
          o.input?.hitArea.setTo(0, 0, o.width, h);
        }
        continue;
      }
      const b = o as Phaser.GameObjects.Text;
      const r = b.getBounds();
      if (r.bottom > bottom || r.top < area.y) b.setVisible(false);
    }
  }

  private block(b: CallBlock, x: number, y: number, w: number): number {
    const inner = w - PAD * 2;
    let cy = y + PAD;
    const name = this.text(x + PAD, cy, b.name, COLORS.text, inner, 15, true);
    cy += name.height + 4;
    this.icon(colonyKeys.regionIcon('call.time'), x + PAD, cy);
    const time = this.text(
      x + PAD + ICON + 6,
      cy + 1,
      b.time,
      b.urgent ? COLORS.dangerCss : COLORS.amberCss,
      inner - ICON - 6,
    );
    this.times.set(b.id, time);
    cy += Math.max(ICON, time.height) + 6;
    // The picture, only where the screen has the height for both of a pair without scrolling far.
    if (this.host.area().h >= 640 && ensureStoryArt(this.scene, b.art, DPR)) {
      if (!this.art.includes(b.art)) this.art.push(b.art);
      const k = pixelCardScale(Math.min(0.75, inner / CALL_CARD.w), DPR);
      const img = this.add(
        this.scene.add
          .image(x + w / 2, cy, b.art)
          .setOrigin(0.5, 0)
          .setDisplaySize(CALL_CARD.w * k, CALL_CARD.h * k)
          .setDepth(DEPTH + 2),
      );
      cy += img.displayHeight + 6;
    }
    // A short screen keeps what tells two calls apart; the cost of letting go is on the card.
    const lines = this.host.area().h >= SHORT_LIST ? b.lines : b.lines.slice(0, 2);
    for (const line of lines) {
      if (line.icon) this.icon(line.icon, x + PAD, cy);
      const body = this.text(x + PAD + ICON + 6, cy + 1, line.text, COLORS.text, inner - ICON - 6);
      cy += Math.max(ICON, body.height) + 3;
    }
    if (this.host.area().h >= SHORT_LIST) {
      cy += 4;
      const hint = this.text(
        x + PAD,
        cy,
        gesture('ui.calls.block_open'),
        COLORS.textDim,
        inner,
        12,
      );
      cy += hint.height;
    }
    cy += PAD;
    const bh = cy - y;
    const box = this.add(
      this.scene.add
        .rectangle(x, y, w, bh, COLORS.panel, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(b.urgent ? 2 : 1, b.urgent ? COLORS.danger : COLORS.amber, 0.8)
        .setDepth(DEPTH + 1)
        .setInteractive({ useHandCursor: true }),
    );
    const answer = (): void => {
      this.close();
      this.host.open(b.id);
    };
    box.on('pointerup', () => {
      if (!this.drag?.moved) answer();
    });
    speaks(box, () => ({
      id: b.id,
      label: spokenText([b.name, b.time, ...b.lines.map((l) => l.text)].join('. ')),
      enabled: true,
      press: answer,
      rect: () => objectRect(box),
    }));
    this.blockRects.push({ id: b.id, x, y, w, h: bh });
    return bh;
  }
}
