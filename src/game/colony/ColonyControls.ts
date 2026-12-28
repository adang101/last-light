/**
 * Screen-space controls of the M2d build half: the action cluster (Build, Collect all, Dig) near the player's
 * thumb and the mode banner ("tap a glowing spot", with Cancel). Words are string keys; numbers and rules come
 * from the pure models in `buildPlan.ts`.
 */
import { gesture } from '../ui/pointer';
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { MessageVars } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_MONO, fontPx } from '../ui/theme';
import { HUD_DEPTH } from './ColonyHud';
import { collectAllModel, digModel, sectionModel, type SectionModel } from './buildPlan';
import { resourceName } from './colonyText';
import type { ColonyState } from '../../shared/colony';
import type { Rect } from './layout';

const GAP = 6;
const EDGE = 8;

export interface ClusterHandlers {
  onBuild: () => void;
  onCollectAll: () => void;
  onDig: () => void;
  onSection: () => void;
}

/** Build, Collect all, Dig and the forward half's Open section. Bottom-right of the viewport on phones, bottom-left in the wide layout. */
export class ActionCluster {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  readonly build: Button;
  readonly collectAll: Button;
  readonly dig: Button;
  readonly section: Button;
  private collectEnabled = false;
  private digEnabled = false;
  private sectionEnabled = false;
  /** Which of the two ways to open more of the ship has something to say. */
  private digShown = true;
  private sectionShown = false;
  private shown = true;
  /** Screen rectangle of the cluster (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, handlers: ClusterHandlers) {
    const mk = (key: string, vars: MessageVars, onClick: () => void, primary = false): Button =>
      new Button(scene, 0, 0, {
        labelKey: key,
        vars,
        fontSize: 15,
        onClick,
        primary,
        solid: true, // they stand over the ship's rooms
      }).setDepth(HUD_DEPTH + 3);
    this.build = mk('ui.colony.build.button', {}, handlers.onBuild, true);
    this.collectAll = mk('ui.colony.action.collect_all', { count: 0 }, () =>
      handlers.onCollectAll(),
    );
    this.dig = mk('ui.colony.action.dig', { layer: 3, amount: 0, resource: '', minutes: 0 }, () =>
      handlers.onDig(),
    );
    this.section = mk(
      'ui.colony.action.section',
      { section: '', cells: 0, amount: 0, resource: '', hours: 0 },
      () => handlers.onSection(),
    );
    this.objects.push(this.build, this.collectAll, this.dig, this.section);
  }

  /** Refresh labels and enabled states from the colony. */
  update(state: ColonyState, store = false): void {
    const c = collectAllModel(state);
    this.collectEnabled = c.enabled;
    this.collectAll
      .setLabel('ui.colony.action.collect_all', { count: c.count })
      .setEnabled(c.enabled);
    const d = digModel(state);
    this.digEnabled = d.enabled;
    if (d.progress !== undefined) {
      this.dig.setLabel('ui.colony.action.digging', {
        layer: d.layer,
        percent: Math.floor(d.progress * 100),
      });
    } else if (d.reasonKey === 'colony.error.max_layers') {
      this.dig.setLabel('ui.colony.action.dig_max');
    } else if (d.reasonKey === 'colony.error.deck_needs_research') {
      this.dig.setLabel('ui.colony.action.dig_needs_research', { layer: d.layer });
    } else {
      this.dig.setLabel('ui.colony.action.dig', {
        layer: d.layer,
        amount: d.cost,
        resource: resourceName('alloys'),
        minutes: d.minutes,
      });
    }
    // with a store, the button of a running dig opens the dig's speed-up
    if (store && d.progress !== undefined) this.digEnabled = true;
    this.dig.setEnabled(this.digEnabled);
    const open = sectionModel(state);
    this.updateSection(open, store);
    // with every aft deck restored the deck button has nothing left to say: the section's takes its place
    const aftDone = d.reasonKey === 'colony.error.max_layers' && d.progress === undefined;
    const digShown = !(aftDone && open !== null) && state.dig?.section === undefined;
    const sectionShown = open !== null && state.dig?.layer === undefined;
    if (digShown !== this.digShown || sectionShown !== this.sectionShown) {
      this.digShown = digShown;
      this.sectionShown = sectionShown;
      this.setVisible(this.shown);
    }
  }

  private updateSection(m: SectionModel | null, store: boolean): void {
    this.sectionEnabled = m !== null && (m.enabled || (store && m.progress !== undefined));
    if (!m) return;
    const section = t(`ship.section.${m.id}`);
    if (m.progress !== undefined) {
      this.section.setLabel('ui.colony.opening_section', {
        section,
        percent: Math.floor(m.progress * 100),
      });
    } else {
      this.section.setLabel('ui.colony.action.section', {
        section,
        cells: m.cells,
        amount: m.cost,
        resource: resourceName('alloys'),
        hours: m.minutes / 60,
      });
    }
    this.section.setEnabled(this.sectionEnabled);
  }

  /** Build alone (the opening): nothing to collect or restore yet. */
  lone = false;

  setVisible(v: boolean): void {
    this.shown = v;
    for (const o of this.objects) {
      const wanted = (o !== this.dig || this.digShown) && (o !== this.section || this.sectionShown);
      (o as unknown as Phaser.GameObjects.Image).setVisible(
        v && wanted && (!this.lone || o === this.build),
      );
    }
    if (!v) this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  isEnabled(id: 'collectAll' | 'dig' | 'section'): boolean {
    if (id === 'section') return this.sectionShown && this.sectionEnabled;
    return id === 'collectAll' ? this.collectEnabled : this.digEnabled;
  }

  /**
   * Place the buttons in the viewport's bottom corner (`right` on phones, left in the wide layout). `under` is the foot
   * of the banners over the viewport, which the buttons must not cover.
   */
  layout(vp: Rect, right: boolean, under = vp.y): void {
    if (!this.shown) return;
    // large text: a button wider than the screen wraps, and two that cannot share a row stand one over the other
    const widest = vp.w - EDGE * 2;
    if (this.lone) {
      const x = right ? vp.x + vp.w - EDGE - this.build.width / 2 : vp.x + EDGE + this.build.width / 2; // prettier-ignore
      const y = vp.y + vp.h - EDGE - this.build.height / 2;
      this.build.setPosition(x, y);
      this.rect = { x: x - this.build.width / 2, y: y - this.build.height / 2, w: this.build.width, h: this.build.height }; // prettier-ignore
      return;
    }
    for (const b of [this.build, this.collectAll, this.dig, this.section]) {
      b.setWrap(undefined);
      if (b.width > widest) b.setWrap(widest);
    }
    // the third button is the deck's, or once the decks are done the section's; with both, the section sits on top
    const third = this.digShown || !this.sectionShown ? this.dig : this.section;
    const extra = this.digShown && this.sectionShown ? this.section : null;
    this.layoutThree(vp, right, third);
    if (!extra) return;
    const y = this.rect.y - GAP - extra.height;
    // no room under the banners (large text on a short screen): the section waits for them to go
    extra.setVisible(y >= under);
    if (y < under) return;
    const x = right ? vp.x + vp.w - EDGE - extra.width : vp.x + EDGE;
    extra.setPosition(x + extra.width / 2, y + extra.height / 2);
    const left = Math.min(this.rect.x, x);
    this.rect = {
      x: left,
      y,
      w: Math.max(this.rect.x + this.rect.w, x + extra.width) - left,
      h: this.rect.y + this.rect.h - y,
    };
  }

  private layoutThree(vp: Rect, right: boolean, third: Button): void {
    const widest = vp.w - EDGE * 2;
    const bw = this.build.width;
    const cw = this.collectAll.width;
    const dw = third.width;
    const bh = this.build.height;
    const dh = third.height;
    const oneRow = bw + cw + dw + GAP * 2 <= vp.w - EDGE * 2 && !right;
    const rowH = Math.max(bh, this.collectAll.height, oneRow ? dh : 0);
    const totalW = oneRow ? bw + cw + dw + GAP * 2 : Math.max(bw + cw + GAP, dw);
    const totalH = oneRow ? rowH : rowH + GAP + dh;
    const x0 = right ? vp.x + vp.w - EDGE - totalW : vp.x + EDGE;
    const y0 = vp.y + vp.h - EDGE - totalH;
    const put = (b: Button, x: number, y: number, rowHeight: number) =>
      b.setPosition(x + b.width / 2, y + rowHeight / 2);
    if (!oneRow && bw + cw + GAP > widest) {
      let y = vp.y + vp.h - EDGE;
      for (const b of [third, this.collectAll, this.build]) {
        y -= b.height;
        put(b, right ? vp.x + vp.w - EDGE - b.width : vp.x + EDGE, y, b.height);
        y -= GAP;
      }
      const span = Math.max(bw, cw, dw);
      this.rect = {
        x: right ? vp.x + vp.w - EDGE - span : vp.x + EDGE,
        y: y + GAP,
        w: span,
        h: vp.y + vp.h - EDGE - y - GAP,
      };
      return;
    }
    if (oneRow) {
      put(this.build, x0, y0, rowH);
      put(this.collectAll, x0 + bw + GAP, y0, rowH);
      put(third, x0 + bw + cw + GAP * 2, y0, rowH);
    } else {
      // two rows, each right-aligned to the cluster's edge on phones
      const row1W = bw + cw + GAP;
      const r1 = right ? x0 + totalW - row1W : x0;
      put(this.build, r1, y0, rowH);
      put(this.collectAll, r1 + bw + GAP, y0, rowH);
      put(third, right ? x0 + totalW - dw : x0, y0 + rowH + GAP, dh);
    }
    this.rect = { x: x0, y: y0, w: totalW, h: totalH };
  }
}

/** The line under the top bar that says what a tap will do in the current mode, with a Cancel button. */
export class ModeBanner {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly box: HoloRect;
  /** The ship shows through the holo box: the words need something solid behind them. */
  private readonly back: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private readonly cancel: Button;
  private shown = false;
  /** Screen rectangle (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, onCancel: () => void) {
    this.back = scene.add.rectangle(0, 0, 1, 1, 0x0d1426, 0.94).setOrigin(0, 0).setDepth(HUD_DEPTH + 5.9); // prettier-ignore
    this.box = new HoloRect(scene, 'alert', true).setDepth(HUD_DEPTH + 6);
    this.label = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(13), color: COLORS.text })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 7);
    this.cancel = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.action.cancel',
      fontSize: 14,
      minWidth: 80,
      onClick: onCancel,
    }).setDepth(HUD_DEPTH + 8);
    this.objects.push(this.back, this.box, this.label, this.cancel);
    this.hide();
  }

  hide(): void {
    this.shown = false;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(false);
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  get visible(): boolean {
    return this.shown;
  }

  /** Stand the banner with its top at `y` (under whatever warnings are up). */
  moveTo(y: number): void {
    if (!this.shown) return;
    const by = y - this.rect.y;
    for (const o of this.objects) (o as unknown as { y: number }).y += by;
    this.rect = { ...this.rect, y };
  }

  /** Show the banner with a message key (and its variables) placed at the top of the viewport. */
  show(key: string, vars: Record<string, string | number> | undefined, vp: Rect): void {
    this.shown = true;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(true);
    const w = Math.min(vp.w - EDGE * 2, 560);
    const cw = this.cancel.width;
    this.label.setWordWrapWidth(Math.max(80, w - cw - 28)).setText(gesture(key, vars));
    const h = Math.max(this.cancel.height + 12, this.label.height + 20);
    const x = vp.x + EDGE;
    const y = vp.y + EDGE;
    this.back.setSize(w, h).setPosition(x, y);
    this.box.setSize(w, h).setPosition(x, y);
    this.label.setPosition(x + 14, y + (h - this.label.height) / 2);
    this.cancel.setPosition(x + w - cw / 2 - 8, y + h / 2);
    this.rect = { x, y, w, h };
  }
}
