/**
 * The Research tab (M4a): two pages in one scrolling column. Trees: the research queue, the four trees' tabs, the
 * selected tree's officer and its nodes as framed glyph tiles by tier; a node opens in the detail sheet (cost, time,
 * lock reason, Queue / Remove). Officers: the trust strip of all five officers and the four briefing cards.
 * The pure parts (tiles, sheets, meters, cards, layout) are in ./researchModel; this class only draws them and routes
 * taps. Content scrolls under the header and the sheet, which are opaque covers drawn above it.
 */
import { gesture } from '../ui/pointer';
import { TapScroll } from '../ui/TapScroll';
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { TreeId } from '../../data/research';
import { TREE_IDS } from '../../data/research';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { researchView } from '../../shared/research';
import type { NodeView, ResearchView as ResearchViewModel } from '../../shared/research';
import { DetailPanel, HUD_DEPTH, TAB_H } from '../colony/ColonyHud';
import type { SheetSubject } from '../store/model';
import type { PanelAction } from '../colony/interaction';
import { Button } from '../ui/Button';
import { fitText } from '../ui/fit';
import { ensureStoryArt } from '../story/artSource';
import { DPR, pointerXY } from '../ui/display';
import {
  COLORS,
  FONT_DISPLAY,
  FONT_MONO,
  MIN_TAP,
  PALETTE,
  lineAlpha,
  fontPx,
  textPx,
  textScale,
} from '../ui/theme';
import {
  BADGE_SLOT,
  LINE_SLOT,
  NAME_SLOT,
  NODE_FRAME,
  NODE_SLOT,
  PORTRAIT_SLOT,
  PROGRESS_BAR,
  QUEUE_PLATE,
  TRUST_NEEDLE,
  TRUST_SLOT,
  TREE_COLOR,
  ICON_SLOT,
  researchKeys,
} from './art';
import {
  actNumeral,
  briefingCards,
  columnWidth,
  needsConfirm,
  nodeSheet,
  officerRows,
  officerNote,
  officersLayout,
  progressFillWidth,
  queueModel,
  tileModel,
  treeActNote,
  treesLayout,
} from './researchModel';
import type { Box, MeterModel, NodeSheet } from './researchModel';
import { mute, speaksSheet } from '../access/model';

const DEPTH = HUD_DEPTH - 40;
const TAP_SLOP = 8;
/** Room the event line keeps at the bottom of the tab. */
export const RESEARCH_EVENT_H = 40;
const SHEET_FRAC = 0.42;

/** What the tab needs from the scene that hosts it. */
export interface ResearchHost {
  /** The speed-up buttons of a sheet's running timers (M4i); none with no store to show. */
  storeButtons?(subject: SheetSubject): PanelAction[];
  readonly state: ColonyState;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  note(line: string): void;
  frame(): { w: number; h: number; top: number; bottom: number; wide: boolean };
}

type Page = 'trees' | 'officers';
/** A thing on the tab that takes a tap: where it is, what it does, and what a screen reader calls it. */
type Hit = { box: Box; run: () => void; label: string };

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

interface TextStyle {
  font?: string;
  size: number;
  color?: string;
  bold?: boolean;
  wrap?: number;
  lines?: number;
  originX?: number;
  align?: 'left' | 'center' | 'right';
  /** Drawn on the pixel art, and said elsewhere: it keeps its designed size. */
  art?: boolean;
}

export class ResearchView {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly zone: Phaser.GameObjects.Rectangle;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly topCover: Phaser.GameObjects.Rectangle;
  private readonly botCover: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private readonly pageBtns: Record<Page, Button>;
  private readonly panel: DetailPanel;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private imgUsed = 0;
  private textUsed = 0;
  private hits: Hit[] = [];
  private shownFlag = false;
  private page: Page = 'trees';
  private tree: TreeId = 'doctrine';
  private selected: string | null = null;
  private armed: string | null = null;
  private scroll = 0;
  private contentH = 0;
  private press: { y: number; scroll: number; moved: boolean; x: number; sy: number } | null = null;
  private sig = '';
  private sheetSig = '';
  private sheetRows = 0;
  private sheet: NodeSheet | null = null;
  private view: ResearchViewModel | null = null;

  /** The screen rectangle the tab is shown in (the event line sits at its bottom). */
  viewport = { x: 0, y: 0, w: 1, h: 1 };
  /** The scrolling area, under the header. */
  private area = { x: 0, y: 0, w: 1, h: 1 };
  private col = { x: 0, w: 1 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: ResearchHost,
  ) {
    this.bg = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH - 1);
    this.g = scene.add.graphics().setDepth(DEPTH);
    this.zone = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 5)
      .setInteractive();
    mute(this.zone);
    // the tab's own tap targets, as buttons (those in view: the page button brings the rest)
    speaksSheet(this.zone, () => ({
      heading: t('ui.colony.tab.research'),
      rows: [],
      actions: this.hits.map((h) => ({
        label: h.label,
        enabled: true,
        press: h.run,
        rect: () => h.box,
      })),
      owns: [],
    }));
    this.topCover = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 10);
    this.botCover = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 10);
    this.title = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(28),
        fontStyle: 'bold',
        color: COLORS.text,
      })
      .setResolution(DPR)
      .setDepth(DEPTH + 11);
    this.sub = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(12), color: COLORS.textDim })
      .setResolution(DPR)
      .setDepth(DEPTH + 11);
    this.pageBtns = {
      trees: new Button(scene, 0, 0, {
        labelKey: 'ui.research.page.trees',
        fontSize: 14,
        minWidth: 84,
        padX: 10,
        onClick: () => this.setPage('trees'),
      }).setDepth(DEPTH + 12),
      officers: new Button(scene, 0, 0, {
        labelKey: 'ui.research.page.officers',
        fontSize: 14,
        minWidth: 84,
        padX: 10,
        onClick: () => this.setPage('officers'),
      }).setDepth(DEPTH + 12),
    };
    this.panel = new DetailPanel(scene, () => this.closeSheet());
    this.objects.push(
      this.bg,
      this.g,
      this.zone,
      this.topCover,
      this.botCover,
      this.title,
      this.sub,
      this.pageBtns.trees,
      this.pageBtns.officers,
    );
    this.bindInput();
    this.setVisible(false);
  }

  // --- visibility -----------------------------------------------------------------------------------------
  get isShown(): boolean {
    return this.shownFlag;
  }

  get currentPage(): Page {
    return this.page;
  }

  get currentTree(): TreeId {
    return this.tree;
  }

  get selectedNode(): string | null {
    return this.selected;
  }

  private setVisible(v: boolean): void {
    this.shownFlag = v;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    if (v) this.zone.setInteractive();
    else this.zone.disableInteractive();
    if (!v) {
      this.hideAll();
      this.panel.hide();
      this.sheetSig = '';
      this.sheet = null;
    } else {
      this.title.setText(t('ui.research.title'));
    }
  }

  show(): void {
    this.setVisible(true);
    this.scroll = 0;
    this.sig = '';
    this.refresh();
    this.layout();
  }

  hide(): void {
    this.press = null;
    this.setVisible(false);
    this.tap?.hide();
  }

  /** Dev hook and Lab: open the tab on a node (its tree, scrolled into view, its sheet open). */
  openNode(id: string): void {
    const tree = researchView(this.host.state).trees.find((tr) =>
      tr.nodes.some((n) => n.id === id),
    );
    if (!tree) return;
    this.page = 'trees';
    this.tree = tree.tree;
    this.select(id);
  }

  /** A locale changed: words are read again on the next draw. */
  refreshText(): void {
    if (!this.shownFlag) return;
    this.title.setText(t('ui.research.title'));
    this.pageBtns.trees.setLabel('ui.research.page.trees');
    this.pageBtns.officers.setLabel('ui.research.page.officers');
    this.sheetSig = '';
    this.sig = '';
    this.refresh();
    this.layout();
  }

  /** Escape: close the sheet, then go back to Trees from Officers. Returns true when it did something. */
  escape(): boolean {
    if (this.selected !== null) {
      this.closeSheet();
      return true;
    }
    if (this.page !== 'trees') {
      this.setPage('trees');
      return true;
    }
    return false;
  }

  // --- model ----------------------------------------------------------------------------------------------
  /** The colony changed or a second passed. */
  refresh(): void {
    if (!this.shownFlag) return;
    this.view = researchView(this.host.state);
    this.refreshSheet();
    const model = this.contentModelSig();
    if (model !== this.sig) {
      this.sig = model;
      this.draw();
    }
  }

  private contentModelSig(): string {
    const s = this.host.state;
    return JSON.stringify([
      this.page,
      this.tree,
      this.selected,
      Math.round(this.scroll),
      this.view,
      s.campaign.trust,
      s.campaign.act,
      this.area.w,
      this.area.h,
      this.panel.visible,
    ]);
  }

  private refreshSheet(): void {
    if (!this.shownFlag) return;
    const id = this.selected;
    const model = id === null ? null : nodeSheet(this.host.state, id, this.armed === id);
    if (!model || id === null) {
      if (this.selected !== null) this.selected = null;
      if (this.panel.visible) {
        this.panel.hide();
        this.layout();
      }
      this.sheet = null;
      this.sheetSig = '';
      return;
    }
    const f = this.host.frame();
    const timers = this.selected
      ? (this.host.storeButtons?.({ kind: 'research', nodeId: this.selected }) ?? [])
      : [];
    const sig = JSON.stringify([
      model.rows,
      model.actions,
      timers.map((a) => a.id),
      f.w,
      f.h,
      f.wide,
    ]);
    this.sheet = model;
    if (sig === this.sheetSig && this.panel.visible) return;
    this.sheetSig = sig;
    // a sheet that grows or shrinks (a node started, a bar added) reads from its top again
    if (model.rows.length !== this.sheetRows) this.panel.resetScroll();
    this.sheetRows = model.rows.length;
    this.panel.setActions(
      [
        ...model.actions.map((a): PanelAction => ({
          id: a.id,
          labelKey: a.labelKey,
          vars: a.vars,
          enabled: a.enabled,
          reasonKey: a.reasonKey,
          reasonVars: a.reasonVars,
          primary: a.primary,
          danger: a.danger,
          onClick: () => this.runSheet(),
        })),
        ...timers,
      ],
      false,
    );
    this.panel.show(model.rows, {
      mode: f.wide ? 'side' : 'sheet',
      screenW: f.w,
      screenH: f.h,
      top: f.top,
      bottom: TAB_H,
      sheetFrac: SHEET_FRAC,
      actionsFirst: true,
    });
    this.layout();
  }

  /** The sheet's one button: queue (after the confirm of an exclusive choice), or take the node out. */
  private runSheet(): void {
    const id = this.selected;
    const sheet = this.sheet;
    const node = this.nodeOf(id);
    if (!id || !sheet || !node) return;
    if (sheet.command === 'unqueue') {
      this.host.dispatch({ type: 'unqueueResearch', nodeId: id });
    } else if (sheet.command === 'queue') {
      if (needsConfirm(node) && this.armed !== id) {
        this.armed = id; // the second tap names what it shuts
        this.sheetSig = '';
        this.refresh();
        return;
      }
      this.armed = null;
      const err = this.host.dispatch({ type: 'queueResearch', nodeId: id });
      if (err) return;
    }
    this.sheetSig = '';
    this.sig = '';
    this.refresh();
  }

  private nodeOf(id: string | null): NodeView | undefined {
    if (!id || !this.view) return undefined;
    for (const tr of this.view.trees) {
      const n = tr.nodes.find((x) => x.id === id);
      if (n) return n;
    }
    return undefined;
  }

  // --- navigation -------------------------------------------------------------------------------------------
  private setPage(p: Page): void {
    if (p === this.page) return;
    this.page = p;
    this.scroll = 0;
    this.closeSheet(false);
    this.sig = '';
    this.refresh();
    this.layout();
  }

  private selectTree(tree: TreeId): void {
    if (tree === this.tree) return;
    this.tree = tree;
    this.closeSheet(false);
    this.scroll = this.treeScroll(tree);
    this.sig = '';
    this.refresh();
    this.layout();
  }

  private treeScroll(tree: TreeId): number {
    if (!this.view) return 0;
    const lay = treesLayout(this.view, tree, this.col.w);
    return Math.min(lay.tabs[0]?.box.y ?? 0, Math.max(0, lay.contentH - this.area.h));
  }

  private select(id: string | null): void {
    this.selected = id;
    this.armed = null;
    this.sheetSig = '';
    this.panel.resetScroll();
    this.sig = '';
    this.refresh();
    this.layout();
    if (id) this.scrollTo(id);
  }

  /** Bring a tile into the part of the column the sheet leaves free. */
  private scrollTo(id: string): void {
    if (!this.view || this.page !== 'trees') return;
    const lay = treesLayout(this.view, this.tree, this.col.w);
    const tile = lay.tiles.find((x) => x.id === id);
    if (!tile) return;
    const top = tile.cell.y;
    const bottom = tile.cell.y + tile.cell.h;
    if (top < this.scroll) this.scroll = top - 8;
    else if (bottom > this.scroll + this.area.h) this.scroll = bottom - this.area.h + 8;
    this.clampScroll();
    this.sig = '';
    this.refresh();
  }

  private closeSheet(redraw = true): void {
    this.selected = null;
    this.armed = null;
    this.sheetSig = '';
    this.sheet = null;
    this.panel.hide();
    if (redraw) {
      this.sig = '';
      this.layout();
      this.refresh();
    }
  }

  // --- layout -----------------------------------------------------------------------------------------------
  layout(): void {
    if (!this.shownFlag) return;
    const f = this.host.frame();
    const side = f.wide && this.panel.visible ? this.panel.rect.w : 0;
    const sheet = !f.wide && this.panel.visible ? this.panel.rect.h : 0;
    this.viewport = {
      x: 0,
      y: f.top,
      w: f.w - side,
      h: Math.max(80, f.h - f.top - f.bottom - sheet),
    };
    const vp = this.viewport;
    const cw = columnWidth(vp.w);
    this.col = { x: vp.x + (vp.w - cw) / 2, w: cw };
    this.bg.setPosition(0, vp.y).setSize(f.w, f.h - vp.y - f.bottom);
    // the header: the title at the left, the two page buttons at the right, the queue line under them
    this.title.setPosition(this.col.x, vp.y + 8);
    const btnH = Math.max(MIN_TAP, this.pageBtns.trees.height);
    for (const b of Object.values(this.pageBtns)) b.refresh();
    const bw = this.pageBtns.officers.width;
    const tw = this.pageBtns.trees.width;
    // beside the title, or under it when the three do not fit (large text)
    const stacked = this.title.width + bw + tw + 18 > cw;
    const btnY = stacked ? vp.y + 10 + this.title.height : vp.y + 6;
    this.pageBtns.officers.setPosition(this.col.x + cw - bw / 2, btnY + btnH / 2);
    this.pageBtns.trees.setPosition(this.col.x + cw - bw - 6 - tw / 2, btnY + btnH / 2);
    const headH = btnY - vp.y + btnH + 2;
    this.sub.setPosition(this.col.x, vp.y + headH);
    this.sub.setWordWrapWidth(cw);
    const areaTop = vp.y + headH + this.sub.height + 6;
    this.area = {
      x: vp.x,
      y: areaTop,
      w: vp.w,
      h: Math.max(60, vp.y + vp.h - areaTop - RESEARCH_EVENT_H - this.pager().room),
    };
    this.topCover.setPosition(0, 0).setSize(f.w, areaTop);
    // below the scrolling area: the event line's strip and, on a phone, the sheet
    const botY = this.area.y + this.area.h;
    this.botCover.setPosition(0, botY).setSize(f.w, f.h - botY);
    this.zone.setPosition(this.area.x, this.area.y).setSize(this.area.w, this.area.h);
    this.zone.input?.hitArea.setTo(0, 0, this.area.w, this.area.h);
    this.sig = '';
    this.refresh();
  }

  private clampScroll(): void {
    this.scroll = Math.min(this.maxScroll(), Math.max(0, this.scroll));
  }

  private maxScroll(): number {
    const over = this.contentH - this.area.h;
    return over > 0 ? over : 0;
  }

  private tap: TapScroll | null = null;

  private pager(): TapScroll {
    return (this.tap ??= new TapScroll(this.scene, DEPTH + 11, (v) => {
      this.scroll = v;
      this.draw();
    }));
  }

  /** The tap path for the drag that scrolls (M4h). */
  private placeTap(): void {
    const tap = this.pager();
    const shown = this.isShown && this.selected === null;
    tap.place(shown ? this.area : null, this.scroll, this.maxScroll());
  }

  // --- drawing ----------------------------------------------------------------------------------------------
  private hideAll(): void {
    for (const i of this.imgs) i.setVisible(false);
    for (const x of this.texts) x.setVisible(false);
    this.imgUsed = 0;
    this.textUsed = 0;
    this.g.clear();
    this.hits = [];
  }

  private img(
    key: string,
    x: number,
    y: number,
    w: number,
    h: number,
    depth = 1,
  ): Phaser.GameObjects.Image {
    if (this.imgUsed >= this.imgs.length) {
      this.imgs.push(this.scene.add.image(0, 0, '__MISSING').setOrigin(0, 0));
    }
    const im = this.imgs[this.imgUsed++]!;
    if (!this.scene.textures.exists(key)) return im.setVisible(false);
    im.setTexture(key)
      .setCrop()
      .clearTint()
      .setAlpha(1)
      .setOrigin(0, 0)
      .setPosition(x, y)
      .setDisplaySize(w, h)
      .setDepth(DEPTH + depth)
      .setVisible(true);
    return im;
  }

  private text(s: string, x: number, y: number, st: TextStyle): Phaser.GameObjects.Text {
    if (this.textUsed >= this.texts.length) {
      this.texts.push(this.scene.add.text(0, 0, '').setResolution(DPR));
    }
    const tx = this.texts[this.textUsed++]!;
    tx.setFontFamily(st.font ?? FONT_MONO)
      .setFontSize(st.art ? st.size : textPx(st.size))
      .setFontStyle(st.bold ? 'bold' : '')
      .setColor(st.color ?? COLORS.text)
      .setAlign(st.align ?? 'left')
      .setScale(1)
      .setWordWrapWidth(st.wrap ?? 10000)
      .setMaxLines(st.lines ?? 0)
      .setOrigin(st.originX ?? 0, 0)
      .setText(s)
      .setPosition(x, y)
      .setDepth(DEPTH + 2)
      .setVisible(true);
    return tx;
  }

  /** Is a box (content space) inside the scrolling area, even partly? */
  private onScreen(b: Box): boolean {
    return b.y + b.h > this.scroll - 2 && b.y < this.scroll + this.area.h + 2;
  }

  private draw(): void {
    this.hideAll();
    const view = this.view;
    if (!this.shownFlag || !view) return;
    const q = queueModel(view);
    this.sub.setText(
      view.open
        ? `${t('ui.research.sub', { running: q.running, queued: q.queued, max: q.max })} · ${t('ui.research.queue.places', { n: q.slots })}`
        : this.page === 'trees'
          ? '' // the page itself says it
          : t('research.lock.closed'),
    );
    this.pageBtns.trees.setStyle({ primary: this.page === 'trees' });
    this.pageBtns.officers.setStyle({ primary: this.page === 'officers' });
    const ox = this.col.x;
    const oy = this.area.y - this.scroll;
    if (!view.open && this.page === 'trees') {
      this.contentH = 0;
      this.text(t('research.lock.closed'), ox, this.area.y + 8, {
        size: 14,
        wrap: this.col.w,
        color: COLORS.textDim,
      });
      return;
    }
    if (this.page === 'trees') this.drawTrees(view, ox, oy);
    else this.drawOfficers(ox, oy);
    this.clampScroll();
    this.placeTap();
    // a thin scroll cue at the right edge
    if (this.contentH > this.area.h) {
      const frac = this.area.h / this.contentH;
      const top = this.area.y + (this.scroll / this.contentH) * this.area.h;
      this.g
        .fillStyle(COLORS.holo, 0.5)
        .fillRect(this.area.x + this.area.w - 5, top, 3, this.area.h * frac);
    }
  }

  private drawTrees(view: ResearchViewModel, ox: number, oy: number): void {
    const g = this.g;
    const k_ = textScale();
    const lay = treesLayout(view, this.tree, this.col.w, k_);
    this.contentH = lay.contentH;
    const q = queueModel(view);
    const shift = (b: Box): Box => ({ x: b.x + ox, y: b.y + oy, w: b.w, h: b.h });
    // --- the queue
    if (this.onScreen(lay.queueHead)) {
      const b = shift(lay.queueHead);
      this.text(t('ui.research.queue.head'), b.x, b.y + 2, {
        font: FONT_DISPLAY,
        size: 18,
        bold: true,
      });
    }
    lay.queueRows.forEach((row, i) => {
      if (!this.onScreen(row.box)) return;
      const m = q.rows[i]!;
      const b = shift(row.box);
      g.fillStyle(COLORS.panel, 1).fillRect(b.x, b.y, b.w, b.h);
      g.lineStyle(1, m.kind === 'active' ? PALETTE.squad : 0xd89a3c, 0.6).strokeRect(
        b.x + 0.5,
        b.y + 0.5,
        b.w - 1,
        b.h - 1,
      );
      this.drawTile(
        m.frameKey,
        m.glyphKey,
        b.x + 4,
        b.y + 4,
        48,
        m.kind === 'queued' ? 'queued' : 'running',
      );
      if (m.kind === 'queued' && m.position !== null) {
        this.text(String(m.position), b.x + 4 + 48 - 12, b.y + 3, {
          font: FONT_DISPLAY,
          size: 13,
          bold: true,
          color: '#ffdca0',
          originX: 0.5,
        });
      }
      const wrapW = b.w - 60 - (row.remove ? 52 : 8) - (row.later ? 48 : 0);
      this.text(t(m.nameKey), b.x + 58, b.y + 6 * k_, {
        font: FONT_DISPLAY,
        size: 17,
        bold: true,
        wrap: wrapW,
        lines: k_ > 1 ? 0 : 1,
      });
      this.text(t(m.detailKey, m.detailVars), b.x + 58, b.y + 29 * k_, {
        size: 11,
        color: COLORS.textDim,
        wrap: wrapW,
        lines: m.holds || k_ > 1 ? 0 : 2,
      });
      if (m.kind === 'active') {
        g.fillStyle(0x05080d, 1).fillRect(b.x + 58, b.y + b.h - 8, wrapW, 4);
        g.fillStyle(PALETTE.squad, 1).fillRect(b.x + 58, b.y + b.h - 8, wrapW * m.progress, 4);
      }
      this.hits.push({
        box: b,
        run: () => this.openFromQueue(m.id),
        label: t('ui.access.named', { name: t(m.nameKey), label: t(m.detailKey, m.detailVars) }),
      });
      if (row.later) {
        const lb = shift(row.later);
        g.lineStyle(1, 0xd89a3c, lineAlpha(0.9)).strokeRect(
          lb.x + 0.5,
          lb.y + 0.5,
          lb.w - 1,
          lb.h - 1,
        );
        this.text(t('ui.research.queue.later'), lb.x + lb.w / 2, lb.y + lb.h / 2 - 7 * k_, {
          font: FONT_DISPLAY,
          size: 12,
          originX: 0.5,
          bold: true,
        });
        this.hits.unshift({
          box: lb,
          label: t('ui.access.done_to', {
            label: t('ui.research.queue.later_long'),
            name: t(m.nameKey),
          }),
          run: () => {
            this.host.dispatch({ type: 'deferResearch', nodeId: m.id });
            this.sig = '';
            this.refresh();
          },
        });
      }
      if (row.remove) {
        const rb = shift(row.remove);
        g.lineStyle(1, COLORS.steel, lineAlpha(0.6)).strokeRect(
          rb.x + 0.5,
          rb.y + 0.5,
          rb.w - 1,
          rb.h - 1,
        );
        this.text(t('ui.research.queue.remove'), rb.x + rb.w / 2, rb.y + rb.h / 2 - 7 * k_, {
          font: FONT_DISPLAY,
          size: 12,
          originX: 0.5,
          bold: true,
        });
        this.hits.unshift({
          box: rb,
          label: t('ui.access.done_to', {
            label: t('ui.research.queue.remove'),
            name: t(m.nameKey),
          }),
          run: () => {
            this.host.dispatch({ type: 'unqueueResearch', nodeId: m.id });
            this.sig = '';
            this.refresh();
          },
        });
      }
    });
    if (lay.queueIdle && this.onScreen(lay.queueIdle)) {
      const b = shift(lay.queueIdle);
      this.text(gesture('ui.research.queue.idle'), b.x, b.y + 6 * k_, {
        size: 12,
        color: COLORS.textDim,
        wrap: b.w,
      });
    }
    // --- the tree tabs
    for (const tab of lay.tabs) {
      if (!this.onScreen(tab.box)) continue;
      const b = shift(tab.box);
      const on = tab.tree === this.tree;
      const tv = view.trees.find((x) => x.tree === tab.tree)!;
      g.fillStyle(on ? COLORS.panelActive : COLORS.panel, 1).fillRect(b.x, b.y, b.w, b.h);
      g.lineStyle(
        on ? 2 : 1,
        on ? TREE_COLOR[tab.tree] : COLORS.steel,
        on ? 1 : lineAlpha(0.4),
      ).strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      this.img(researchKeys.mark(tab.tree), b.x + (b.w - 32) / 2, b.y + 3, 32, 32);
      this.text(
        t('ui.research.tree_count', { done: tv.done, total: tv.total }),
        b.x + b.w / 2,
        b.y + 36 * (k_ > 1 ? 1.1 : 1),
        {
          size: 11,
          color: on ? COLORS.text : COLORS.textDim,
          originX: 0.5,
        },
      );
      this.hits.push({
        box: b,
        run: () => this.selectTree(tab.tree),
        label: t(on ? 'ui.access.selected' : 'ui.access.tree', {
          label: t(`research.tree.${tab.tree}.name`),
          done: tv.done,
          total: tv.total,
        }),
      });
    }
    // --- the tree's header: emblem, name, officer, meter
    const tv = view.trees.find((x) => x.tree === this.tree)!;
    if (this.onScreen(lay.treeHead)) {
      const b = shift(lay.treeHead);
      const color = TREE_COLOR[this.tree];
      g.fillStyle(COLORS.panel, 0.7).fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle(color, 1).fillRect(b.x, b.y, 3, b.h);
      this.img(researchKeys.emblem(this.tree), b.x + 8, b.y + 6, 48, 48);
      this.text(t(`research.tree.${this.tree}.name`), b.x + 64, b.y + 4 * k_, {
        font: FONT_DISPLAY,
        size: 20,
        bold: true,
        color: hex(color),
        wrap: b.w - 72,
        lines: k_ > 1 ? 0 : 1,
      });
      const row = officerRows(this.host.state).find((r) => r.officer === tv.officer)!;
      const officerLine = this.text(
        t('ui.research.officer_line', { officer: t(row.nameKey), value: row.value }),
        b.x + 64,
        b.y + (k_ > 1 ? 30 : 28) * k_,
        { size: 11, color: COLORS.textDim, lines: 1 },
      );
      // one line, shrunk to the head when large text makes it long
      fitText(officerLine, b.w - 72);
      this.drawMeter(row.meter, b.x + 64, b.y + (k_ > 1 ? 46 : 44) * k_, 1);
      this.img(row.badgeKey, b.x + 64 + 96 + 10, b.y + (k_ > 1 ? 44 : 42) * k_, 16, 16);
      this.text(t(row.levelKey), b.x + 64 + 96 + 32, b.y + (k_ > 1 ? 46 : 44) * k_, {
        size: 11,
        color: hex(row.meter.color),
      });
      const note = row.noteKey
        ? t(row.noteKey)
        : row.badge === 'low'
          ? t('ui.research.trust.slow')
          : '';
      if (note) {
        this.text(note, b.x + 8, b.y + 62 * k_, {
          size: 10,
          color: COLORS.textDim,
          wrap: b.w - 16,
          lines: 2,
        });
      }
    }
    // --- the tiers and their tiles
    for (const th of lay.tiers) {
      if (!this.onScreen(th.head)) continue;
      const b = shift(th.head);
      const need = treeActNote(th.tier, this.host.state.campaign.act, this.tree);
      this.text(
        need === null
          ? t('ui.research.tier_head', { tier: th.tier })
          : t('ui.research.tier_head_act', { tier: th.tier, n: actNumeral(need) }),
        b.x,
        b.y + 3,
        { font: FONT_DISPLAY, size: 16, bold: true, color: COLORS.textDim },
      );
      g.lineStyle(1, COLORS.steel, lineAlpha(0.25)).lineBetween(
        b.x,
        b.y + b.h - 1,
        b.x + b.w,
        b.y + b.h - 1,
      );
    }
    for (const pl of lay.tiles) {
      if (!this.onScreen(pl.cell)) continue;
      const node = tv.nodes.find((n) => n.id === pl.id)!;
      const m = tileModel(node, view);
      const tb = shift(pl.tile);
      const cell = shift(pl.cell);
      if (this.selected === pl.id) {
        g.lineStyle(2, PALETTE.squad, 1).strokeRect(tb.x - 3, tb.y - 3, tb.w + 6, tb.h + 6);
      }
      this.drawTile(m.frameKey, m.glyphKey, tb.x, tb.y, tb.w, m.state, m.look);
      if (m.breakthrough) this.img(researchKeys.breakthrough, tb.x, tb.y, tb.w, tb.h, 1.6);
      const k = tb.w / NODE_FRAME.w;
      if (m.queuePos !== null) {
        this.text(
          String(m.queuePos),
          tb.x + (QUEUE_PLATE.x + QUEUE_PLATE.w / 2) * k,
          tb.y + QUEUE_PLATE.y * k,
          {
            font: FONT_DISPLAY,
            size: 13,
            bold: true,
            color: '#ffdca0',
            originX: 0.5,
          },
        );
      }
      if (m.progress !== null) {
        const w = progressFillWidth(m.progress) * k;
        g.fillStyle(PALETTE.squad, 1).fillRect(
          tb.x + PROGRESS_BAR.x * k,
          tb.y + PROGRESS_BAR.y * k,
          w,
          PROGRESS_BAR.h * k,
        );
      }
      this.text(t(m.nameKey), cell.x + cell.w / 2, tb.y + tb.h + 3, {
        font: FONT_DISPLAY,
        size: 12,
        wrap: cell.w - 2,
        lines: k_ > 1 ? 0 : 2,
        originX: 0.5,
        align: 'center',
        color: m.state === 'locked' || m.state === 'excluded' ? COLORS.textDim : COLORS.text,
      });
      this.hits.push({
        box: cell,
        run: () => this.select(this.selected === pl.id ? null : pl.id),
        label: t('ui.access.named', { name: t(m.nameKey), label: t(`ui.access.node_${m.state}`) }),
      });
    }
  }

  /** A node tile: its frame, then the glyph in the icon slot (dimmed and tinted by its state). */
  private drawTile(
    frameKey: string,
    glyphKey: string,
    x: number,
    y: number,
    size: number,
    _state: string,
    look?: { alpha: number; tint: number },
  ): void {
    const k = size / NODE_FRAME.w;
    this.img(frameKey, x, y, size, size);
    // the glyph is 16 px pixel art: show it at the largest whole-number scale that fits the icon slot, centred
    const slot = ICON_SLOT.w * k;
    const gs = slot >= 16 ? Math.floor(slot / 16) * 16 : slot;
    const gl = this.img(
      glyphKey,
      Math.round(x + ICON_SLOT.x * k + (slot - gs) / 2),
      Math.round(y + ICON_SLOT.y * k + (slot - gs) / 2),
      gs,
      gs,
      1.2,
    );
    if (look) {
      gl.setAlpha(look.alpha);
      if (look.tint !== 0xffffff) gl.setTint(look.tint);
    }
  }

  /** A trust meter at (x, y): the trough, the fill cropped to the value and the needle; `scale` multiplies its size. */
  private drawMeter(m: MeterModel, x: number, y: number, scale: number): void {
    this.img(m.trackKey, x, y, m.w * scale, m.h * scale);
    const f = this.img(
      m.fillKey,
      x + m.fill.x * scale,
      y + m.fill.y * scale,
      (m.fill.w / Math.max(0.0001, m.crop)) * scale,
      m.fill.h * scale,
      1.1,
    );
    if (m.crop <= 0) f.setVisible(false);
    else f.setCrop(0, 0, f.width * m.crop, f.height);
    this.img(
      researchKeys.trustNeedle,
      x + (m.needle.x - TRUST_NEEDLE.w / 2) * scale,
      y + (m.needle.y - TRUST_NEEDLE.h / 2) * scale,
      TRUST_NEEDLE.w * scale,
      TRUST_NEEDLE.h * scale,
      1.2,
    );
  }

  private drawOfficers(ox: number, oy: number): void {
    const g = this.g;
    const rows = officerRows(this.host.state);
    const lay = officersLayout(
      this.col.w,
      rows.map((r) => officerNote(r) !== ''),
      textScale(),
    );
    const k_ = textScale();
    this.contentH = lay.contentH;
    const shift = (b: Box): Box => ({ x: b.x + ox, y: b.y + oy, w: b.w, h: b.h });
    if (this.onScreen(lay.head)) {
      const b = shift(lay.head);
      this.text(t('ui.research.officers.head'), b.x, b.y, {
        font: FONT_DISPLAY,
        size: 20,
        bold: true,
      });
    }
    if (this.onScreen(lay.hint)) {
      const b = shift(lay.hint);
      this.text(t('ui.research.officers.hint'), b.x, b.y, {
        size: 11,
        color: COLORS.textDim,
        wrap: b.w,
        lines: 3,
      });
    }
    for (const lr of lay.rows) {
      if (!this.onScreen(lr.box)) continue;
      const r = rows.find((x) => x.officer === lr.officer)!;
      const b = shift(lr.box);
      g.fillStyle(COLORS.panel, 1).fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle(r.treeColor ?? PALETTE.hpMid, 1).fillRect(b.x, b.y, 3, b.h);
      this.img(r.badgeKey, b.x + 8, b.y + 8, 32, 32);
      this.text(t(r.nameKey), b.x + 48, b.y + 6 * k_, {
        font: FONT_DISPLAY,
        size: 18,
        bold: true,
        wrap: b.w - 56 - 70,
        lines: k_ > 1 ? 0 : 1,
      });
      this.text(
        `${t(r.levelKey)} · ${t('ui.research.trust.value', { value: r.value })}`,
        b.x + 48,
        b.y + (k_ > 1 ? 30 : 28) * k_,
        {
          size: 11,
          color: hex(r.meter.color),
        },
      );
      this.drawMeter(r.meter, b.x + b.w - 96 * 1.2 - 8, b.y + 8, 1.2);
      const note = officerNote(r);
      if (note) {
        this.text(note, b.x + 8, b.y + 50 * k_, {
          size: 10,
          color: COLORS.textDim,
          wrap: b.w - 16,
          lines: 2,
        });
      }
    }
    if (this.onScreen(lay.briefHead)) {
      const b = shift(lay.briefHead);
      this.text(t('ui.research.briefings.head'), b.x, b.y, {
        font: FONT_DISPLAY,
        size: 20,
        bold: true,
      });
    }
    const cards = briefingCards(this.host.state);
    for (const lc of lay.cards) {
      if (!this.onScreen(lc.box)) continue;
      const c = cards.find((x) => x.officer === lc.officer)!;
      const b = shift(lc.box);
      const k = lc.scale;
      const at = (s: { x: number; y: number; w: number; h: number }) => ({
        x: b.x + s.x * k,
        y: b.y + s.y * k,
        w: s.w * k,
        h: s.h * k,
      });
      this.img(c.cardKey, b.x, b.y, b.w, b.h);
      const p = at(PORTRAIT_SLOT);
      ensureStoryArt(this.scene, c.portraitKey, DPR);
      this.img(c.portraitKey, p.x, p.y, p.w, p.h, 1.1);
      const bd = at(BADGE_SLOT);
      this.img(c.badgeKey, bd.x, bd.y, 24 * k, 24 * k, 1.1);
      this.text(`${t(c.levelKey)} · ${c.value}`, bd.x + 30 * k, bd.y + 5 * k, {
        size: 12,
        art: true,
        color: hex(c.meter.color),
        bold: true,
      });
      const nm = at(NAME_SLOT);
      this.text(t(c.nameKey), nm.x, nm.y + 2, {
        font: FONT_DISPLAY,
        size: 17,
        art: true,
        bold: true,
        color: hex(c.color),
        wrap: nm.w,
        lines: 1,
      });
      const ln = at(LINE_SLOT);
      this.text(t(c.textKey, { node: c.nodeNameKey ? t(c.nodeNameKey) : '' }), ln.x, ln.y, {
        size: 11,
        wrap: ln.w,
        lines: 4,
        color: COLORS.text,
      });
      const nd = at(NODE_SLOT);
      if (c.node) {
        const fs = Math.min(52 * k, nd.h);
        this.drawTile(
          c.node.frameKey,
          c.node.glyphKey,
          nd.x,
          nd.y + (nd.h - fs) / 2,
          fs,
          c.node.state,
        );
        this.text(t(c.nodeNameKey ?? ''), nd.x + fs + 6, nd.y + 8, {
          font: FONT_DISPLAY,
          size: 14,
          bold: true,
          wrap: nd.w - fs - 8,
          lines: 3,
        });
      }
      const tr = at(TRUST_SLOT);
      this.drawMeter(c.meter, tr.x, tr.y, k);
      if (c.nodeId) {
        const nodeId = c.nodeId;
        this.hits.push({
          box: b,
          run: () => this.openNode(nodeId),
          label: t(c.nodeNameKey ?? ''),
        });
      }
    }
  }

  private openFromQueue(id: string): void {
    this.openNode(id);
  }

  // --- input ------------------------------------------------------------------------------------------------
  private bindInput(): void {
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const q = pointerXY(p);
      this.press = { y: q.y, x: q.x, sy: q.y, scroll: this.scroll, moved: false };
    });
    this.scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const pr = this.press;
      if (!pr || !p.isDown || !this.shownFlag) return;
      const q = pointerXY(p);
      const dy = q.y - pr.y;
      if (!pr.moved && Math.abs(dy) > TAP_SLOP) pr.moved = true;
      if (pr.moved) {
        this.scroll = pr.scroll - dy;
        this.clampScroll();
        this.sig = '';
        this.refresh();
      }
    });
    this.zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      const pr = this.press;
      this.press = null;
      if (!pr || pr.moved) return;
      const q = pointerXY(p);
      this.tapAt(q.x, q.y);
    });
    this.zone.on('pointerupoutside', () => {
      this.press = null;
    });
    this.scene.input.on(
      'wheel',
      (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        if (!this.shownFlag) return;
        const q = pointerXY(p);
        const a = this.area;
        if (q.x < a.x || q.x > a.x + a.w || q.y < a.y || q.y > a.y + a.h) return;
        this.scroll += dy;
        this.clampScroll();
        this.sig = '';
        this.refresh();
      },
    );
  }

  /** A tap at a screen point: the first hit box under it runs (the queue's Remove buttons come first). */
  tapAt(x: number, y: number): boolean {
    for (const h of this.hits) {
      const b = h.box;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        h.run();
        return true;
      }
    }
    return false;
  }

  // --- dev hook and tests -------------------------------------------------------------------------------------
  /** What the tab shows now (dev hook). */
  debug(): {
    page: Page;
    tree: TreeId;
    selected: string | null;
    scroll: number;
    contentH: number;
    area: { x: number; y: number; w: number; h: number };
    sheet: { rows: number; actions: string[] } | null;
  } {
    return {
      page: this.page,
      tree: this.tree,
      selected: this.selected,
      scroll: this.scroll,
      contentH: this.contentH,
      area: { ...this.area },
      sheet: this.sheet
        ? { rows: this.sheet.rows.length, actions: this.sheet.actions.map((a) => a.id) }
        : null,
    };
  }

  /** Dev hook: show a page, tree or node. */
  go(to: { page?: Page; tree?: TreeId; node?: string | null; scroll?: number }): void {
    if (to.page) this.page = to.page;
    if (to.tree && TREE_IDS.includes(to.tree)) this.tree = to.tree;
    if (to.scroll !== undefined) this.scroll = to.scroll;
    if (to.node !== undefined) this.select(to.node);
    else {
      this.sig = '';
      this.layout();
    }
  }

  /** Screen centre of the sheet's action button i (dev hook). */
  sheetActionPoint(i: number): { x: number; y: number } | null {
    return this.panel.actionPoint(i);
  }

  /** The sheet's screen box, or null (the toast keeps clear of it). */
  sheetBox(): { x: number; y: number; w: number; h: number } | null {
    return this.shownFlag && this.panel.visible ? { ...this.panel.rect } : null;
  }

  /** Screen centre of a node's tile when it is on screen (dev hook). */
  tilePoint(id: string): { x: number; y: number } | null {
    if (!this.view) return null;
    const lay = treesLayout(this.view, this.tree, this.col.w);
    const tile = lay.tiles.find((x) => x.id === id);
    if (!tile) return null;
    const x = tile.tile.x + this.col.x + tile.tile.w / 2;
    const y = tile.tile.y + this.area.y - this.scroll + tile.tile.h / 2;
    return y < this.area.y || y > this.area.y + this.area.h ? null : { x, y };
  }

  /** Dev hook: reveal an escape hatch to the first page. */
  get areaBox(): { x: number; y: number; w: number; h: number } {
    return { ...this.area };
  }
}
