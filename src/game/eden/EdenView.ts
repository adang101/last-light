/**
 * The war table: Eden's hex map as a view inside the colony scene (the Map tab). It shares the scene's state,
 * `ColonySession` (through `host.dispatch`), clock and top and tab bars. Static hex sprites are built once and
 * touched again only when a hex's picture changes (`planMap` signatures); panning and zooming move one
 * container; only the pulses, the shuttle marker and the rings animate. The pure parts (plans, camera, sheet
 * models, strip text) live in sibling modules and are tested without Phaser.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import { crewOf } from '../../shared/eden/rules';
import { getImprovementDef } from '../../data/eden/improvements';
import { DPR, pointerXY } from '../ui/display';
import { COLORS } from '../ui/theme';
import { getReduceMotion } from '../settings';
import { DetailPanel, TAB_H } from '../colony/ColonyHud';
import { PickList } from '../colony/PickList';
import type { PickRow } from '../colony/PickList';
import { settlementName } from '../colony/reportText';
import type { PanelAction } from '../colony/interaction';
import { FRAMES, edenKeys, edenTextures, hexToScreen } from './art';
import type { EdenFrameName } from './art';
import { ShuttleStrip } from './EdenHud';
import { modelKey, planMap, settlementTier } from './mapPlan';
import type { CrewPips, HexPlan } from './mapPlan';
import {
  clampView,
  fitView,
  keepInView,
  mapBounds,
  openView,
  panBy,
  pickHex,
  screenToTable,
  tableToScreen,
  wheelFactor,
  zoomAt,
  zoomLimits,
} from './mapView';
import type { MapView, Rect } from './mapView';
import { buildOptions, hexSheetModel } from './hexSheet';
import { recallCandidates, sendCandidates } from './settlementPanel';
import { checkMinute } from './sheetModel';
import type { SheetAction, SheetModel } from './sheetModel';
import { lastShuttleRun, stripModel } from './shuttleStrip';

const DRAG_THRESHOLD = 8;
/** The phone sheet never takes more than this share of the screen: the table stays in sight above it. */
const SHEET_FRAC = 0.42;
const PULSE_MS = 2200;
const BOB_MS = 2600;
/** Where the shuttle's shadow sits relative to the landing hex centre (beside the base model). */
/** Crew pips sit on the hex top, below its model (hex-local px). */
const PIP_Y = 22;
const SHUTTLE_OFFSET = { x: 40, y: 18 };

/** What the war table needs from the scene that hosts it. */
export interface EdenHost {
  readonly state: ColonyState;
  /** Whole server minutes now (the session clock). */
  nowMinute(): number;
  /** Server milliseconds now, for the shuttle countdown (never the device clock). */
  nowMs(): number;
  /** Run an action through the shared rules and the session; returns the error key on failure (already toasted). */
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  events(): readonly ColonyEvent[];
  /** Say something on the event line. */
  note(line: string): void;
  /** The screen: its size, the bottom of the top bar, the tab bar's height and whether it is wide. */
  frame(): { w: number; h: number; top: number; bottom: number; wide: boolean };
}

const frameOf = new Map<string, EdenFrameName>(edenTextures().map((x) => [x.key, x.frame]));

interface HexNode {
  sig: string;
  box: Phaser.GameObjects.Container;
}

export class EdenView {
  private readonly root: Phaser.GameObjects.Container;
  private readonly hexLayer: Phaser.GameObjects.Container;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly backdrop: Phaser.GameObjects.Image;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly selectRing: Phaser.GameObjects.Image;
  private readonly hoverRing: Phaser.GameObjects.Image;
  private readonly shuttle: Phaser.GameObjects.Image;
  private readonly strip: ShuttleStrip;
  private readonly panel: DetailPanel;
  private readonly picker: PickList;
  private readonly nodes = new Map<string, HexNode>();
  private pulses: { img: Phaser.GameObjects.Image; base: number; phase: number }[] = [];
  private bounds: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private shownFlag = false;
  private plans: HexPlan[] = [];
  private known = new Set<string>();
  /** Hexes with a model standing on them (their tops reach over the hex behind). */
  private tall = new Set<string>();
  private selected: string | null = null;
  private hover: string | null = null;
  private sheetSig = '';
  private sheetActions: SheetAction[] = [];
  private fitted = false;
  private dragStart: { x: number; y: number } | null = null;
  private dragging = false;
  private pinch: {
    dist: number;
    zoom: number;
    mid: { x: number; y: number };
    view: MapView;
  } | null = null;

  view: MapView = { zoom: 1, cx: 0, cy: 0 };
  /** The screen rectangle the table is shown in, between the bars and panels. */
  viewport: Rect = { x: 0, y: 0, w: 1, h: 1 };
  limits = { min: 0.1, max: 2 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: EdenHost,
  ) {
    this.backdrop = scene.add.image(0, 0, edenKeys.backdrop).setOrigin(0.5).setDepth(-4000);
    this.root = scene.add.container(0, 0).setDepth(1);
    this.hexLayer = scene.add.container(0, 0);
    this.overlay = scene.add.container(0, 0);
    this.root.add([this.hexLayer, this.overlay]);
    this.selectRing = this.makeImage(edenKeys.select).setVisible(false);
    this.hoverRing = this.makeImage(edenKeys.hover).setVisible(false);
    this.shuttle = this.makeImage(edenKeys.shuttle);
    this.overlay.add([this.hoverRing, this.selectRing, this.shuttle]);
    this.zone = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(-4500).setInteractive();
    this.strip = new ShuttleStrip(scene);
    this.panel = new DetailPanel(scene, () => this.select(null));
    this.picker = new PickList(scene);
    this.bindInput();
    this.setVisible(false);
  }

  // --- art ----------------------------------------------------------------------------------------------
  private makeImage(key: string): Phaser.GameObjects.Image {
    const f = FRAMES[frameOf.get(key) ?? 'decal'];
    return this.scene.add
      .image(0, 0, key)
      .setOrigin(f.anchor.x / f.w, f.anchor.y / f.h)
      .setDisplaySize(f.w, f.h);
  }

  /** Small crew pips under a model: one per colonist of the crew, lit when staffed, hollow when idle. */
  private makePips(pips: CrewPips): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const gap = 11;
    const x0 = -((pips.need - 1) * gap) / 2;
    for (let i = 0; i < pips.need; i++) {
      const x = x0 + i * gap;
      const y = PIP_Y;
      if (pips.crewed) {
        g.fillStyle(COLORS.holo, 1).fillCircle(x, y, 4);
        g.lineStyle(1.5, 0x0a0f18, 1).strokeCircle(x, y, 4);
      } else {
        g.fillStyle(0x0a0f18, 0.7).fillCircle(x, y, 4);
        g.lineStyle(1.5, COLORS.amber, 1).strokeCircle(x, y, 4);
      }
    }
    return g;
  }

  private buildHex(plan: HexPlan): HexNode {
    const box = this.scene.add.container(plan.x, plan.y);
    this.hexLayer.add(box);
    return { sig: '', box };
  }

  /** Rebuild the sprites of the hexes whose picture changed. */
  private syncHexes(): void {
    const s = this.host.state;
    const eden = s.eden;
    const building = new Set<string>();
    for (const home of eden.settlements) if (home.job) building.add(home.job.hex);
    // Crew pips: every improvement that needs a crew, lit while the settlement staffs it.
    const crew = new Map<string, CrewPips>();
    for (const home of eden.settlements) {
      const staffed = crewOf(s, home);
      for (const key of home.held) {
        const imp = eden.hexes.find((h) => hexKey(h.q, h.r) === key)?.improvement;
        const need = imp ? (getImprovementDef(imp).crew ?? 0) : 0;
        if (need > 0) crew.set(key, { need, crewed: staffed.has(key) });
      }
    }
    this.plans = planMap({
      hexes: eden.hexes,
      settlements: eden.settlements,
      building,
      crew,
    });
    this.known = new Set(this.plans.map((p) => p.key));
    const centres = new Map(
      eden.settlements.map((x) => [hexKey(x.q, x.r), settlementTier(x.held.length)]),
    );
    this.tall = new Set(
      eden.hexes
        .filter(
          (h) =>
            h.revealed &&
            modelKey(h, centres.get(hexKey(h.q, h.r)), building.has(hexKey(h.q, h.r))) !== null,
        )
        .map((h) => hexKey(h.q, h.r)),
    );
    let changed = false;
    for (const plan of this.plans) {
      let node = this.nodes.get(plan.key);
      if (!node) {
        node = this.buildHex(plan);
        this.nodes.set(plan.key, node);
      }
      if (node.sig === plan.sig) continue;
      node.sig = plan.sig;
      changed = true;
      node.box.removeAll(true);
      for (const layer of plan.layers) {
        const img = this.makeImage(layer.key);
        if (layer.alpha !== 1) img.setAlpha(layer.alpha);
        node.box.add(img);
      }
      if (plan.pips) node.box.add(this.makePips(plan.pips));
    }
    if (changed) {
      this.pulses = [];
      for (const plan of this.plans) {
        const node = this.nodes.get(plan.key)!;
        plan.layers.forEach((layer, i) => {
          if (!layer.pulse) return;
          const img = node.box.list[i] as Phaser.GameObjects.Image;
          this.pulses.push({ img, base: layer.alpha, phase: (plan.q * 0.9 + plan.r * 1.7) % 6.28 });
        });
      }
    }
    const box = mapBounds(eden.hexes);
    if (box.w !== this.bounds.w || box.h !== this.bounds.h) this.bounds = box;
    const landing = eden.landing.split(',').map(Number) as [number, number];
    const at = hexToScreen(landing[0], landing[1]);
    this.shuttle.setPosition(at.x + SHUTTLE_OFFSET.x, at.y + SHUTTLE_OFFSET.y);
  }

  // --- show and hide -------------------------------------------------------------------------------------
  get isShown(): boolean {
    return this.shownFlag;
  }

  get isPickerOpen(): boolean {
    return this.picker.isOpen;
  }

  private setVisible(v: boolean): void {
    this.shownFlag = v;
    this.backdrop.setVisible(v);
    this.root.setVisible(v);
    if (v) this.zone.setInteractive();
    else this.zone.disableInteractive();
    this.strip.setVisible(v);
    if (!v) {
      this.panel.hide();
      this.picker.close_();
      this.sheetSig = '';
    }
  }

  show(): void {
    this.setVisible(true);
    this.syncHexes();
    this.fitted = false;
    this.refresh();
    this.layout();
  }

  hide(): void {
    this.dragStart = null;
    this.dragging = false;
    this.pinch = null;
    this.setVisible(false);
  }

  // --- refresh ------------------------------------------------------------------------------------------
  /** The colony changed (or a second passed): redraw what differs, refresh the sheet and the strip. */
  refresh(): void {
    if (!this.shownFlag) return;
    this.syncHexes();
    this.tickSecond();
    this.refreshSheet();
    if (this.selected && !this.known.has(this.selected)) this.select(null);
    this.placeRings();
  }

  /** Once a second: the countdown. Never the device clock. */
  tickSecond(): void {
    if (!this.shownFlag) return;
    const model = stripModel(
      this.host.state,
      this.host.nowMs(),
      lastShuttleRun(this.host.events()),
    );
    if (this.strip.update(model)) this.layout();
  }

  // --- layout -------------------------------------------------------------------------------------------
  /** Geometry: the strip, the sheet and the viewport the table gets; keeps the view inside the map. */
  layout(): void {
    if (!this.shownFlag) return;
    const f = this.host.frame();
    const side = f.wide && this.panel.visible ? this.panel.rect.w : 0;
    const sheet = !f.wide && this.panel.visible ? this.panel.rect.h : 0;
    const stripH = this.strip.place(0, f.top, f.w - side);
    this.viewport = {
      x: 0,
      y: f.top + stripH,
      w: f.w - side,
      h: Math.max(40, f.h - f.top - stripH - f.bottom - sheet),
    };
    this.zone.setPosition(0, 0).setSize(f.w, f.h);
    this.zone.input?.hitArea.setTo(0, 0, f.w, f.h);
    this.limits = zoomLimits(this.bounds, this.viewport);
    if (!this.fitted) {
      this.view = openView(this.host.state.eden.hexes, this.bounds, this.viewport);
      this.fitted = true;
    }
    this.setView(this.view);
    // the backdrop covers the whole table area, behind everything
    const cover = Math.max(f.w / FRAMES.backdrop.w, f.h / FRAMES.backdrop.h);
    this.backdrop
      .setPosition(f.w / 2, f.h / 2)
      .setDisplaySize(FRAMES.backdrop.w * cover, FRAMES.backdrop.h * cover);
    this.picker.relayout();
  }

  /** Fit the whole map into the viewport. */
  fit(): void {
    this.view = fitView(this.bounds, this.viewport);
    this.setView(this.view);
  }

  private setView(v: MapView): void {
    this.view = clampView(v, this.bounds, this.viewport, this.limits);
    const vp = this.viewport;
    const z = this.view.zoom;
    this.root
      .setScale(z)
      .setPosition(vp.x + vp.w / 2 - this.view.cx * z, vp.y + vp.h / 2 - this.view.cy * z);
  }

  private placeRings(): void {
    const place = (img: Phaser.GameObjects.Image, key: string | null) => {
      if (!key || !this.known.has(key)) {
        img.setVisible(false);
        return;
      }
      const [q, r] = key.split(',').map(Number) as [number, number];
      const p = hexToScreen(q, r);
      img.setPosition(p.x, p.y).setVisible(true);
    };
    place(this.selectRing, this.selected);
    place(this.hoverRing, this.hover && this.hover !== this.selected ? this.hover : null);
  }

  // --- selection and the sheet --------------------------------------------------------------------------
  get selection(): string | null {
    return this.selected;
  }

  select(key: string | null): void {
    if (key !== null && !this.known.has(key)) key = null;
    if (key !== this.selected) this.panel.resetScroll();
    this.selected = key;
    this.sheetSig = '';
    this.refreshSheet();
    this.placeRings();
    this.layout();
    if (key) {
      const [q, r] = key.split(',').map(Number) as [number, number];
      const p = hexToScreen(q, r);
      this.setView(keepInView(this.view, this.viewport, p.x, p.y, 80));
    }
  }

  /** The sheet's model for the selected hex (dev hook and tests). */
  sheet(): SheetModel | null {
    return this.selected
      ? hexSheetModel(
          this.host.state,
          this.selected,
          checkMinute(this.host.state, this.host.nowMinute()),
        )
      : null;
  }

  private refreshSheet(): void {
    if (!this.shownFlag) return;
    const model = this.sheet();
    if (!model) {
      this.panel.hide();
      this.sheetActions = [];
      this.sheetSig = '';
      return;
    }
    const f = this.host.frame();
    const sig = JSON.stringify([
      model.rows,
      model.actions.map((a) => ({ ...a, command: 0 })),
      f.w,
      f.h,
      f.wide,
    ]);
    this.sheetActions = model.actions;
    if (sig === this.sheetSig && this.panel.visible) return;
    this.sheetSig = sig;
    this.panel.setActions(
      model.actions.map((a) => this.toPanelAction(a)),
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

  private toPanelAction(a: SheetAction): PanelAction {
    return {
      id: a.id,
      labelKey: a.labelKey,
      vars: a.vars,
      enabled: a.enabled,
      reasonKey: a.reasonKey,
      primary: a.primary,
      danger: a.danger,
      onClick: () => this.run(a),
    };
  }

  /** Run a sheet action as its button would. Returns false for a disabled or unknown one (dev hook). */
  tapAction(id: string): boolean {
    const a = this.sheetActions.find((x) => x.id === id);
    if (!a || !a.enabled) return false;
    this.run(a);
    return true;
  }

  actionIds(): { id: string; enabled: boolean; reasonKey?: string }[] {
    return this.sheetActions.map((a) => ({ id: a.id, enabled: a.enabled, reasonKey: a.reasonKey }));
  }

  actionPoint(id: string): { x: number; y: number } | null {
    const i = this.sheetActions.findIndex((x) => x.id === id);
    return i < 0 ? null : this.panel.actionPoint(i);
  }

  private run(a: SheetAction): void {
    const c = a.command;
    switch (c.kind) {
      case 'dispatch': {
        const err = this.host.dispatch(c.action);
        if (!err && c.action.type === 'found') this.select(this.selected);
        break;
      }
      case 'build':
        this.openBuild(c.hex);
        break;
      case 'send':
        this.openSend(c.settlementId);
        break;
      case 'recall':
        this.openRecall(c.settlementId);
        break;
      case 'select':
        this.select(c.hex);
        break;
    }
  }

  // --- pickers ------------------------------------------------------------------------------------------
  private pickPlace() {
    const f = this.host.frame();
    return { w: f.w, h: f.h, top: f.top, bottom: f.bottom, wide: f.wide };
  }

  /** Improvements for a hex: valid ones first, invalid ones dimmed with the rule's reason. */
  openBuild(key: string, notice?: string): void {
    const state = this.host.state;
    const minute = checkMinute(state, this.host.nowMinute());
    const [q, r] = key.split(',').map(Number) as [number, number];
    const rows = buildOptions(state, key, minute).map((o): PickRow => {
      return {
        id: o.id,
        label: t(o.nameKey),
        detail: o.enabled
          ? t('ui.eden.build.detail', { cost: o.cost, desc: t(o.descKey) })
          : t(o.reasonKey ?? 'ui.eden.reason.no_options'),
        tag: o.enabled ? t('ui.eden.build.time', { minutes: o.minutes }) : undefined,
        dim: !o.enabled,
        onPick: () => {
          if (!o.enabled) {
            this.openBuild(key, t(o.reasonKey ?? 'ui.eden.reason.no_options'));
            return;
          }
          const err = this.host.dispatch(o.action);
          if (err) return;
          this.host.note(
            t('ui.eden.build.started', {
              improvement: t(getImprovementDef(o.id).nameKey),
              settlement: settlementName(
                o.action.type === 'improve' ? o.action.settlementId : '',
                this.host.state.eden.settlements,
              ),
            }),
          );
          this.refresh();
        },
      };
    });
    this.picker.open(
      {
        title: t('ui.eden.build.title', { q, r }),
        rows,
        emptyText: t('ui.eden.reason.no_options'),
      },
      this.pickPlace(),
    );
    if (notice) this.picker.setNotice(notice);
  }

  /** Aboard colonists with their skills; a tap queues one for the shuttle. */
  openSend(settlementId: string, notice?: string): void {
    const state = this.host.state;
    const name = settlementName(settlementId, state.eden.settlements);
    const list = sendCandidates(state);
    const rows = list.map((c): PickRow => ({
      id: c.id,
      label: c.name,
      detail: c.skills,
      tag: t('ui.eden.morale_tag', { morale: c.morale }),
      onPick: () => {
        const err = this.host.dispatch({ type: 'sendDown', colonistIds: [c.id], settlementId });
        if (err) return;
        this.refresh();
        this.openSend(settlementId, t('ui.eden.send.sent', { name: c.name }));
      },
    }));
    this.picker.open(
      {
        title: t('ui.eden.send.title', { settlement: name }),
        rows,
        emptyText: t('ui.eden.send.empty'),
        action:
          list.length > 1
            ? {
                labelKey: 'ui.eden.action.send_all',
                onClick: () => {
                  const err = this.host.dispatch({
                    type: 'sendDown',
                    colonistIds: list.map((c) => c.id),
                    settlementId,
                  });
                  if (err) return;
                  this.host.note(t('ui.eden.send.sent_many', { count: list.length }));
                  this.picker.close_();
                  this.refresh();
                },
              }
            : undefined,
      },
      this.pickPlace(),
    );
    if (notice) this.picker.setNotice(notice);
  }

  /** The settlement's colonists; a tap queues one for the ride up. */
  openRecall(settlementId: string, notice?: string): void {
    const state = this.host.state;
    const name = settlementName(settlementId, state.eden.settlements);
    const rows = recallCandidates(state, settlementId).map((c): PickRow => ({
      id: c.id,
      label: c.name,
      detail: c.skills,
      tag: t('ui.eden.morale_tag', { morale: c.morale }),
      onPick: () => {
        const err = this.host.dispatch({ type: 'recall', colonistIds: [c.id] });
        if (err) return;
        this.refresh();
        this.openRecall(settlementId, t('ui.eden.recall.sent', { name: c.name }));
      },
    }));
    this.picker.open(
      {
        title: t('ui.eden.recall.title', { settlement: name }),
        rows,
        emptyText: t('ui.eden.recall.empty'),
      },
      this.pickPlace(),
    );
    if (notice) this.picker.setNotice(notice);
  }

  /** Close what is on top, one layer at a time. Returns false when nothing was open. */
  escape(): boolean {
    if (this.picker.isOpen) {
      this.picker.close_();
      return true;
    }
    if (this.selected) {
      this.select(null);
      return true;
    }
    return false;
  }

  refreshText(): void {
    this.picker.refreshText();
    this.sheetSig = '';
    this.strip.update(
      stripModel(this.host.state, this.host.nowMs(), lastShuttleRun(this.host.events())),
    );
    this.refresh();
  }

  // --- input --------------------------------------------------------------------------------------------
  private twoFingers(): boolean {
    return this.scene.input.pointer1.isDown && this.scene.input.pointer2.isDown;
  }

  private fingers() {
    const a = this.scene.input.pointer1;
    const b = this.scene.input.pointer2;
    return {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y) / DPR),
      mid: { x: (a.x + b.x) / 2 / DPR, y: (a.y + b.y) / 2 / DPR },
    };
  }

  private bindInput(): void {
    const input = this.scene.input;
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.shownFlag) return;
      if (this.twoFingers()) {
        const f = this.fingers();
        this.pinch = { dist: f.dist, zoom: this.view.zoom, mid: f.mid, view: this.view };
        this.dragStart = null;
        this.dragging = false;
        return;
      }
      const pos = pointerXY(p);
      this.dragStart = { x: pos.x, y: pos.y };
      this.dragging = false;
    });
    input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (!this.shownFlag || this.picker.isOpen) return;
      const pos = pointerXY(p);
      const vp = this.viewport;
      if (pos.x < vp.x || pos.x > vp.x + vp.w || pos.y < vp.y || pos.y > vp.y + vp.h) return;
      this.zoomBy(wheelFactor(dy), pos.x, pos.y);
    });
  }

  /** Zoom by a factor around a screen point (clamped). */
  zoomBy(factor: number, sx: number, sy: number): void {
    this.setView(zoomAt(this.view, this.viewport, this.view.zoom * factor, sx, sy));
  }

  /** Pan by a screen delta. */
  pan(dx: number, dy: number): void {
    this.setView(panBy(this.view, dx, dy));
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.shownFlag) return;
    if (this.pinch) {
      const f = this.fingers();
      const start = this.pinch;
      const zoom = Math.min(
        this.limits.max,
        Math.max(this.limits.min, start.zoom * (f.dist / start.dist)),
      );
      const anchor = screenToTable(start.view, this.viewport, start.mid.x, start.mid.y);
      const vp = this.viewport;
      this.setView({
        zoom,
        cx: anchor.x - (f.mid.x - vp.x - vp.w / 2) / zoom,
        cy: anchor.y - (f.mid.y - vp.y - vp.h / 2) / zoom,
      });
      return;
    }
    const pos = pointerXY(p);
    const start = this.dragStart;
    if (start && p.isDown) {
      if (!this.dragging && Math.hypot(pos.x - start.x, pos.y - start.y) > DRAG_THRESHOLD) {
        this.dragging = true;
      }
      if (this.dragging) {
        this.pan((p.x - p.prevPosition.x) / DPR, (p.y - p.prevPosition.y) / DPR);
      }
      return;
    }
    if (!p.isDown && !this.picker.isOpen) {
      const h = this.pick(pos.x, pos.y);
      const key = h ? hexKey(h.q, h.r) : null;
      if (key !== this.hover) {
        this.hover = key;
        this.placeRings();
      }
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.shownFlag) return;
    if (this.pinch) {
      if (!this.scene.input.pointer1.isDown && !this.scene.input.pointer2.isDown) this.pinch = null;
      this.dragStart = null;
      this.dragging = false;
      return;
    }
    const started = this.dragStart;
    const wasDrag = this.dragging;
    this.dragStart = null;
    this.dragging = false;
    if (!started || wasDrag) return;
    const pos = pointerXY(p);
    this.tap(pos.x, pos.y);
  }

  private pick(sx: number, sy: number): { q: number; r: number } | null {
    return pickHex(
      this.view,
      this.viewport,
      sx,
      sy,
      (q, r) => this.known.has(hexKey(q, r)),
      (q, r) => this.tall.has(hexKey(q, r)),
    );
  }

  /** A tap on the table: select the hex under it, or clear the selection. */
  tap(sx: number, sy: number): void {
    const h = this.pick(sx, sy);
    this.select(h ? hexKey(h.q, h.r) : null);
  }

  // --- per frame ----------------------------------------------------------------------------------------
  update(time: number): void {
    if (!this.shownFlag) return;
    if (getReduceMotion()) return;
    for (const p of this.pulses) {
      const k = 0.5 + 0.5 * Math.sin((time / PULSE_MS) * Math.PI * 2 + p.phase);
      p.img.setAlpha(p.base * (0.55 + 0.45 * k)).setScale(1 + 0.06 * k);
    }
    const bob = Math.sin((time / BOB_MS) * Math.PI * 2) * 2.5;
    const landing = this.host.state.eden.landing.split(',').map(Number) as [number, number];
    const at = hexToScreen(landing[0], landing[1]);
    this.shuttle.setPosition(at.x + SHUTTLE_OFFSET.x, at.y + SHUTTLE_OFFSET.y + bob);
  }

  // --- dev hook -----------------------------------------------------------------------------------------
  /** Screen centre of a hex (dev hook and tests). */
  hexPoint(key: string): { x: number; y: number } | null {
    if (!this.known.has(key)) return null;
    const [q, r] = key.split(',').map(Number) as [number, number];
    const p = hexToScreen(q, r);
    return tableToScreen(this.view, this.viewport, p.x, p.y);
  }

  debug() {
    return {
      view: this.view,
      viewport: this.viewport,
      limits: this.limits,
      selection: this.selected,
      strip: this.strip.snapshot(),
      sheetRect: { ...this.panel.rect },
      picker: this.picker.isOpen ? this.picker.labels() : null,
    };
  }

  pickRow(i: number): boolean {
    return this.picker.pick(i);
  }
}
