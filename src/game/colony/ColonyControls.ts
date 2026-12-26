/**
 * Screen-space controls of the M2d build half: the action cluster (Build, Collect all, Dig) near the player's
 * thumb and the mode banner ("tap a glowing spot", with Cancel). Words are string keys; numbers and rules come
 * from the pure models in `buildPlan.ts`.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { MessageVars } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_MONO, fontPx } from '../ui/theme';
import { HUD_DEPTH } from './ColonyHud';
import { collectAllModel, digModel } from './buildPlan';
import { resourceName } from './colonyText';
import type { ColonyState } from '../../shared/colony';
import type { Rect } from './layout';

const GAP = 6;
const EDGE = 8;

export interface ClusterHandlers {
  onBuild: () => void;
  onCollectAll: () => void;
  onDig: () => void;
}

/** Build, Collect all and Dig. Bottom-right of the viewport on phones, bottom-left in the wide layout. */
export class ActionCluster {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  readonly build: Button;
  readonly collectAll: Button;
  readonly dig: Button;
  private collectEnabled = false;
  private digEnabled = false;
  private shown = true;
  /** Screen rectangle of the cluster (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, handlers: ClusterHandlers) {
    const mk = (key: string, vars: MessageVars, onClick: () => void, primary = false): Button =>
      new Button(scene, 0, 0, { labelKey: key, vars, fontSize: 15, onClick, primary }).setDepth(
        HUD_DEPTH + 3,
      );
    this.build = mk('ui.colony.build.button', {}, handlers.onBuild, true);
    this.collectAll = mk('ui.colony.action.collect_all', { count: 0 }, () =>
      handlers.onCollectAll(),
    );
    this.dig = mk('ui.colony.action.dig', { layer: 3, amount: 0, resource: '', minutes: 0 }, () =>
      handlers.onDig(),
    );
    this.objects.push(this.build, this.collectAll, this.dig);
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
  }

  /** Build alone (the opening): nothing to collect or restore yet. */
  lone = false;

  setVisible(v: boolean): void {
    this.shown = v;
    for (const o of this.objects) {
      (o as unknown as Phaser.GameObjects.Image).setVisible(v && (!this.lone || o === this.build));
    }
    if (!v) this.rect = { x: 0, y: 0, w: 0, h: 0 };
  }

  isEnabled(id: 'collectAll' | 'dig'): boolean {
    return id === 'collectAll' ? this.collectEnabled : this.digEnabled;
  }

  /** Place the buttons in the viewport's bottom corner (`right` on phones, left in the wide layout). */
  layout(vp: Rect, right: boolean): void {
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
    for (const b of [this.build, this.collectAll, this.dig]) {
      b.setWrap(undefined);
      if (b.width > widest) b.setWrap(widest);
    }
    const bw = this.build.width;
    const cw = this.collectAll.width;
    const dw = this.dig.width;
    const bh = this.build.height;
    const dh = this.dig.height;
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
      for (const b of [this.dig, this.collectAll, this.build]) {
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
      put(this.dig, x0 + bw + cw + GAP * 2, y0, rowH);
    } else {
      // two rows, each right-aligned to the cluster's edge on phones
      const row1W = bw + cw + GAP;
      const r1 = right ? x0 + totalW - row1W : x0;
      put(this.build, r1, y0, rowH);
      put(this.collectAll, r1 + bw + GAP, y0, rowH);
      put(this.dig, right ? x0 + totalW - dw : x0, y0 + rowH + GAP, dh);
    }
    this.rect = { x: x0, y: y0, w: totalW, h: totalH };
  }
}

/** The line under the top bar that says what a tap will do in the current mode, with a Cancel button. */
export class ModeBanner {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly box: HoloRect;
  private readonly label: Phaser.GameObjects.Text;
  private readonly cancel: Button;
  private shown = false;
  /** Screen rectangle (zero size while hidden). */
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(scene: Phaser.Scene, onCancel: () => void) {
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
    this.objects.push(this.box, this.label, this.cancel);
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

  /** Show the banner with a message key (and its variables) placed at the top of the viewport. */
  show(key: string, vars: Record<string, string | number> | undefined, vp: Rect): void {
    this.shown = true;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(true);
    const w = Math.min(vp.w - EDGE * 2, 560);
    const cw = this.cancel.width;
    this.label.setWordWrapWidth(Math.max(80, w - cw - 28)).setText(t(key, vars));
    const h = Math.max(this.cancel.height + 12, this.label.height + 20);
    const x = vp.x + EDGE;
    const y = vp.y + EDGE;
    this.box.setSize(w, h).setPosition(x, y);
    this.label.setPosition(x + 14, y + (h - this.label.height) / 2);
    this.cancel.setPosition(x + w - cw / 2 - 8, y + h / 2);
    this.rect = { x, y, w, h };
  }
}
