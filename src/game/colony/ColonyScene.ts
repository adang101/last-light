import Phaser from 'phaser';
import { t } from '../../i18n';
import { onLocaleChange } from '../../i18n';
import { DIG_MINUTES_PER_LAYER, GRID_WIDTH, MAX_LAYERS } from '../../data/colony/balance';
import { type Backend, createBackend } from '../../services/backend';
import { applyAction, createColony, simulate } from '../../shared/colony';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Room,
} from '../../shared/colony';
import { trayResource } from '../../shared/colony/core';
import { getRoomDef } from '../../data/colony/rooms';
import { getReduceMotion } from '../settings';
import { BACKEND_KEY } from '../scenes/BootScene';
import { setBackdropCanvas } from '../ui/backdrop';
import { DPR, pointerXY, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY } from '../ui/theme';
import { CELL_H, CELL_W, COLONIST_H, COLONIST_W, colonistVariant, colonyKeys } from './art';
import { chooseColonyArt, loadColonyArt } from './artSource';
import { createColonyClock } from './clock';
import type { ColonyClock } from './clock';
import { planActors } from './colonyActors';
import type { ActorPlan } from './colonyActors';
import { loadColony, saveColony } from './colonySave';
import { colonistRows, constructionProgress, eventText, roomRows, topBarModel } from './colonyText';
import { DetailPanel, EventLine, SIDE_PANEL_W, TAB_H, TabBar, TopBar } from './ColonyHud';
import {
  DEFAULT_ZOOM_INDEX,
  WORLD_H,
  WORLD_W,
  ZOOM_LEVELS,
  cellRect,
  centerOn,
  clampView,
  floorY,
  layerTop,
  nearestZoomIndex,
  roomArtRect,
  roomRect,
  screenToWorld,
  slabRect,
  stepZoomIndex,
  zoomAround,
} from './layout';
import type { View, Viewport } from './layout';
import { colonistFrameNames } from './placeholderArt';

const SYNC_MS = 1000;
const SAVE_MS = 10_000;
const DRAG_THRESHOLD = 8;
const PAN_SPEED = 720;
/** Wide layout (side panel) from this width up. */
const WIDE_W = 820;
const WHEEL_STEP = 50;
const UI_POWEROFF_KEY = 'colony.ui.poweroff';
const MAX_EVENTS = 500;

type Selection = { kind: 'room' | 'colonist'; id: string } | null;

interface RoomView {
  img: Phaser.GameObjects.Image;
  scaffold: Phaser.GameObjects.Image;
  glyph: Phaser.GameObjects.Image;
  tray: Phaser.GameObjects.Image;
  trayBase: number;
  key: string;
  scaffoldKey: string;
  trayKey: string;
  dim: boolean;
}

interface Actor {
  id: string;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  plan: ActorPlan;
  phase: 'stand' | 'walk';
  working: boolean;
  timer: number;
  tx: number;
  dir: 1 | -1;
  speed: number;
  seed: number;
  frame: string;
}

const FRAMES: Record<'idle' | 'walk' | 'work', string[]> = {
  idle: colonistFrameNames().filter((n) => n.startsWith('idle')),
  walk: colonistFrameNames().filter((n) => n.startsWith('walk')),
  work: colonistFrameNames().filter((n) => n.startsWith('work')),
};

/** The colony cutaway: rooms, colonists, the top bar and the read-only detail panels (M2c). */
export class ColonyScene extends Phaser.Scene {
  private backend!: Backend;
  private clock!: ColonyClock;
  /** Above 1 (dev `?colonySpeed=N`): a throwaway run, never saved. */
  private speed = 1;
  private state!: ColonyState;
  private readonly eventLog: ColonyEvent[] = [];
  private alive = false;
  private ready = false;
  private loadingLabel?: Phaser.GameObjects.Text;

  // world
  private world!: Phaser.GameObjects.Container;
  private layerBg!: Phaser.GameObjects.Container;
  private layerRooms!: Phaser.GameObjects.Container;
  private layerActors!: Phaser.GameObjects.Container;
  private layerFx!: Phaser.GameObjects.Container;
  private cellImages: Phaser.GameObjects.Image[][] = [];
  private cellKeys: string[][] = [];
  private roomViews = new Map<string, RoomView>();
  private actors = new Map<string, Actor>();
  private fx!: Phaser.GameObjects.Graphics;
  private ring!: Phaser.GameObjects.Graphics;
  private digLabel!: Phaser.GameObjects.Text;
  private zone!: Phaser.GameObjects.Zone;

  // hud
  private topBar!: TopBar;
  private tabBar!: TabBar;
  private panel!: DetailPanel;
  private eventLine!: EventLine;

  // camera
  private view: View = { scrollX: 0, scrollY: 0, zoom: ZOOM_LEVELS[DEFAULT_ZOOM_INDEX] };
  private goal: View = { ...this.view };
  private viewport: Viewport = { x: 0, y: 0, w: 1, h: 1 };
  private zoomIndex = DEFAULT_ZOOM_INDEX;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private dragStart: { x: number; y: number; at: number } | null = null;
  private dragging = false;
  private pinching = false;
  private pinchStartDist = 1;
  private wheelAcc = 0;
  private selection: Selection = null;
  private lastSave = -SAVE_MS;
  private dirty = false;
  private hiddenHandler = () => {
    if (document.visibilityState === 'hidden') void this.persist();
    else this.tick();
  };

  constructor() {
    super('Colony');
  }

  // --- lifecycle ---------------------------------------------------------------------------------------
  create(): void {
    setupCamera(this);
    this.alive = true;
    this.ready = false;
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.paintBackdrop();
    const { w, h } = viewSize(this);
    this.loadingLabel = this.add
      .text(w / 2, h / 2, t('ui.boot.loading'), {
        fontFamily: FONT_DISPLAY,
        fontSize: '20px',
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.onShutdown());
    void this.start();
  }

  private async start(): Promise<void> {
    this.backend = (this.registry.get(BACKEND_KEY) as Backend | undefined) ?? createBackend();
    const setup = createColonyClock(location.search, import.meta.env.DEV);
    this.clock = setup.clock;
    this.speed = setup.speed;
    const saved = await loadColony(this.backend);
    const now = this.clock.nowMinute();
    this.state = saved ?? createColony(Math.floor(Math.random() * 0x7fffffff) + 1, now);
    if (!saved) this.dirty = true;
    const webgl = this.game.renderer.type === Phaser.WEBGL;
    const source = await chooseColonyArt({ webgl, search: location.search });
    await loadColonyArt(this, DPR, source);
    this.makeUiTextures();
    if (!this.alive) return;
    this.loadingLabel?.destroy();
    this.loadingLabel = undefined;
    this.buildWorld();
    this.buildHud();
    this.bindInput();
    this.ready = true;
    this.sync(true);
    this.layout();
    this.frameColony();
    this.applyView();
    this.time.addEvent({ delay: SYNC_MS, loop: true, callback: () => this.tick() });
    document.addEventListener('visibilitychange', this.hiddenHandler);
    window.addEventListener('pagehide', this.hiddenHandler);
    this.scale.on('resize', this.layout, this);
    const off = onLocaleChange(() => {
      this.topBar.refreshText();
      this.tabBar.refreshText();
      this.refreshHud();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    if (import.meta.env.DEV) this.installDebugHook();
  }

  /** First view: phones start zoomed out; both centre on the rooms the colony has built. */
  private frameColony(): void {
    this.zoomIndex = this.viewport.w < 600 ? 0 : DEFAULT_ZOOM_INDEX;
    let x0 = WORLD_W;
    let x1 = 0;
    let y0 = WORLD_H;
    let y1 = 0;
    for (const room of this.state.rooms) {
      const r = roomRect(room);
      x0 = Math.min(x0, r.x);
      x1 = Math.max(x1, r.x + r.w);
      y0 = Math.min(y0, r.y);
      y1 = Math.max(y1, r.y + r.h);
    }
    if (x1 <= x0) [x0, x1, y0, y1] = [0, WORLD_W, layerTop(1), layerTop(1) + CELL_H];
    const zoomed = { ...this.goal, zoom: ZOOM_LEVELS[this.zoomIndex]! };
    this.goal = centerOn(zoomed, this.viewport, (x0 + x1) / 2, (y0 + y1) / 2);
    this.view = { ...this.goal };
    this.applyView();
  }

  private onShutdown(): void {
    this.alive = false;
    document.removeEventListener('visibilitychange', this.hiddenHandler);
    window.removeEventListener('pagehide', this.hiddenHandler);
    this.scale.off('resize', this.layout, this);
    if (this.ready) void this.persist();
    this.ready = false;
    this.roomViews.clear();
    this.actors.clear();
    this.cellImages = [];
    this.cellKeys = [];
    if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__colony;
  }

  /** The events `simulate` has returned this session (the colony report, M2e, is built from these). */
  recentEvents(): readonly ColonyEvent[] {
    return this.eventLog;
  }

  private paintBackdrop(): void {
    const { w, h } = viewSize(this);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * DPR));
    c.height = Math.max(1, Math.round(h * DPR));
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0b0e12';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    setBackdropCanvas(c);
  }

  /** Small UI-only textures the art contract does not cover. */
  private makeUiTextures(): void {
    if (this.textures.exists(UI_POWEROFF_KEY)) return;
    const size = 28;
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(size * DPR);
    const g = c.getContext('2d');
    if (!g) return;
    g.scale(DPR, DPR);
    g.fillStyle = 'rgba(8,10,14,0.92)';
    g.beginPath();
    g.arc(14, 14, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e0a64a';
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(14, 15, 6.5, -Math.PI * 0.32, Math.PI * 1.32);
    g.stroke();
    g.beginPath();
    g.moveTo(14, 6);
    g.lineTo(14, 14);
    g.stroke();
    this.textures.addCanvas(UI_POWEROFF_KEY, c);
  }

  // --- world -------------------------------------------------------------------------------------------
  private buildWorld(): void {
    this.world = this.add.container(0, 0);
    this.layerBg = this.add.container(0, 0);
    this.layerRooms = this.add.container(0, 0);
    this.layerActors = this.add.container(0, 0);
    this.layerFx = this.add.container(0, 0);
    this.world.add([this.layerBg, this.layerRooms, this.layerActors, this.layerFx]);
    const bg = this.add
      .image(0, 0, colonyKeys.backdrop)
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, layerTop(0));
    // rock under the deepest layer
    const floorTop = layerTop(MAX_LAYERS) + CELL_H;
    const bedrock = this.add
      .rectangle(0, floorTop, WORLD_W, WORLD_H - floorTop, 0x2b2824)
      .setOrigin(0, 0);
    this.layerBg.add([bg, bedrock]);
    for (let layer = 0; layer <= MAX_LAYERS; layer++) {
      this.cellImages.push([]);
      this.cellKeys.push([]);
      for (let x = 0; x < GRID_WIDTH; x++) {
        const r = cellRect(layer, x);
        const key = this.cellKey(layer);
        const img = this.add.image(r.x, r.y, key).setOrigin(0, 0).setDisplaySize(r.w, r.h);
        this.layerBg.add(img);
        this.cellImages[layer]!.push(img);
        this.cellKeys[layer]!.push(key);
      }
      if (layer < MAX_LAYERS) {
        for (let x = 0; x < GRID_WIDTH; x++) {
          const s = slabRect(layer, x);
          this.layerBg.add(
            this.add.image(s.x, s.y, colonyKeys.slab).setOrigin(0, 0).setDisplaySize(s.w, s.h),
          );
        }
      }
    }
    this.fx = this.add.graphics();
    this.ring = this.add.graphics();
    this.digLabel = this.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: '22px',
        fontStyle: 'bold',
        color: COLORS.amberCss,
      })
      .setOrigin(0.5)
      .setResolution(DPR * 1.25);
    this.layerFx.add([this.fx, this.digLabel]);
    this.layerActors.add(this.ring);
  }

  private cellKey(layer: number): string {
    if (layer === 0) return colonyKeys.surface;
    return layer <= this.state.layersOpen ? colonyKeys.empty : colonyKeys.rock;
  }

  private syncCells(): void {
    for (let layer = 1; layer <= MAX_LAYERS; layer++) {
      const key = this.cellKey(layer);
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (this.cellKeys[layer]![x] === key) continue;
        this.cellKeys[layer]![x] = key;
        this.cellImages[layer]![x]!.setTexture(key).setDisplaySize(CELL_W, CELL_H);
      }
    }
  }

  private syncRooms(): void {
    const seen = new Set<string>();
    for (const room of this.state.rooms) {
      seen.add(room.id);
      let v = this.roomViews.get(room.id);
      const art = roomArtRect(room);
      const rect = roomRect(room);
      const key = colonyKeys.room(room.type, room.tier, room.cells);
      if (!v) {
        v = {
          img: this.add.image(0, 0, key).setOrigin(0, 0),
          scaffold: this.add.image(0, 0, colonyKeys.construction(room.cells)).setOrigin(0, 0),
          glyph: this.add.image(0, 0, UI_POWEROFF_KEY).setDisplaySize(28, 28),
          tray: this.add.image(0, 0, colonyKeys.tray('rations')).setOrigin(0.5, 1),
          trayBase: 0,
          key,
          scaffoldKey: colonyKeys.construction(room.cells),
          trayKey: colonyKeys.tray('rations'),
          dim: false,
        };
        v.tray.setScale(1 / DPR).setVisible(false);
        this.layerRooms.add([v.img, v.scaffold, v.glyph, v.tray]);
        this.roomViews.set(room.id, v);
      }
      if (v.key !== key) {
        v.key = key;
        v.img.setTexture(key);
      }
      const scaffoldKey = colonyKeys.construction(room.cells);
      if (v.scaffoldKey !== scaffoldKey) {
        v.scaffoldKey = scaffoldKey;
        v.scaffold.setTexture(scaffoldKey);
      }
      const building = room.construction?.kind === 'build';
      v.img.setPosition(art.x, art.y).setDisplaySize(art.w, art.h).setVisible(!building);
      v.scaffold
        .setPosition(art.x, art.y)
        .setDisplaySize(art.w, art.h)
        .setVisible(room.construction !== undefined);
      const dim = !room.powered && !room.construction;
      if (dim !== v.dim) {
        v.dim = dim;
        if (dim) v.img.setTint(0x5c626b);
        else v.img.clearTint();
      }
      v.glyph.setPosition(rect.x + rect.w - 22, rect.y + 24).setVisible(dim);
      const res = trayResource(getRoomDef(room.type));
      const hasTray = res !== undefined && room.tray >= 1 && !room.construction;
      if (hasTray && res) {
        const trayKey = colonyKeys.tray(res);
        if (v.trayKey !== trayKey) {
          v.trayKey = trayKey;
          v.tray.setTexture(trayKey).setScale(1 / DPR);
        }
        v.trayBase = rect.y + 6;
        v.tray.setPosition(rect.x + rect.w / 2, v.trayBase);
      }
      v.tray.setVisible(hasTray);
    }
    for (const [id, v] of this.roomViews) {
      if (seen.has(id)) continue;
      v.img.destroy();
      v.scaffold.destroy();
      v.glyph.destroy();
      v.tray.destroy();
      this.roomViews.delete(id);
    }
  }

  private syncActors(): void {
    const plans = planActors(this.state);
    const frame0 = FRAMES.idle[0]!;
    for (const c of this.state.colonists) {
      const plan = plans.get(c.id)!;
      let a = this.actors.get(c.id);
      const y = floorY(plan.layer, plan.depth);
      if (!a) {
        const img = this.add
          .image(0, y, colonyKeys.colonist(colonistVariant(c.id)), frame0)
          .setOrigin(0.5, 1)
          .setDisplaySize(COLONIST_W, COLONIST_H);
        const u = (salt: number) =>
          ((c.id.charCodeAt(c.id.length - 1) * 7919 + salt * 104729) % 1000) / 1000;
        const x = plan.x0 + (plan.x1 - plan.x0) * u(3);
        a = {
          id: c.id,
          img,
          x,
          y,
          plan,
          phase: 'stand',
          working: plan.active,
          timer: 500 + u(5) * 6000,
          tx: x,
          dir: 1,
          speed: 26 + u(7) * 16,
          seed: Math.floor(u(9) * 10_000),
          frame: frame0,
        };
        img.setPosition(x, y);
        this.layerActors.add(img);
        this.actors.set(c.id, a);
      } else {
        const moved = a.plan.layer !== plan.layer || a.plan.roomId !== plan.roomId;
        a.plan = plan;
        a.y = y;
        if (moved || a.x < plan.x0 || a.x > plan.x1) {
          a.x = Math.min(plan.x1, Math.max(plan.x0, moved ? (plan.x0 + plan.x1) / 2 : a.x));
          a.phase = 'stand';
          a.tx = a.x;
        }
        if (!plan.active) a.working = false;
        a.img.setPosition(a.x, y);
      }
    }
    for (const [id, a] of this.actors) {
      if (this.state.colonists.some((c) => c.id === id)) continue;
      a.img.destroy();
      this.actors.delete(id);
    }
  }

  private drawFx(): void {
    const g = this.fx;
    g.clear();
    for (const room of this.state.rooms) {
      if (!room.construction) continue;
      const r = roomRect(room);
      const frac = constructionProgress(room);
      g.fillStyle(0x05080d, 0.92).fillRect(r.x + 14, r.y + 6, r.w - 28, 9);
      g.fillStyle(COLORS.amber, 1).fillRect(r.x + 16, r.y + 8, (r.w - 32) * frac, 5);
    }
    const dig = this.state.dig;
    if (dig) {
      const r = cellRect(dig.layer, 0);
      const total = DIG_MINUTES_PER_LAYER * dig.layer;
      const frac = Math.min(1, Math.max(0, 1 - dig.remaining / total));
      g.fillStyle(0x05080d, 0.85).fillRect(0, r.y + CELL_H / 2 - 24, WORLD_W, 48);
      g.fillStyle(COLORS.amber, 1).fillRect(20, r.y + CELL_H / 2 + 12, (WORLD_W - 40) * frac, 6);
      this.digLabel
        .setText(t('ui.colony.digging', { layer: dig.layer, percent: Math.floor(frac * 100) }))
        .setPosition(WORLD_W / 2, r.y + CELL_H / 2 - 6)
        .setVisible(true);
    } else this.digLabel.setVisible(false);
    const sel = this.selection;
    if (sel?.kind === 'room') {
      const room = this.state.rooms.find((r) => r.id === sel.id);
      if (room) {
        const r = roomRect(room);
        g.lineStyle(4, COLORS.holo, 1).strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
      }
    }
  }

  // --- simulation --------------------------------------------------------------------------------------
  private tick(): void {
    if (!this.ready) return;
    const now = this.clock.nowMinute();
    if (now > this.state.minute) {
      const before = this.state;
      const result = simulate(before, now);
      this.state = result.state;
      for (const e of result.events) this.eventLog.push(e);
      if (this.eventLog.length > MAX_EVENTS)
        this.eventLog.splice(0, this.eventLog.length - MAX_EVENTS);
      const last = result.events[result.events.length - 1];
      if (last) this.eventLine.show(eventText(last, this.state), this.time.now);
      this.dirty = true;
    }
    this.sync(false);
    if (this.dirty && this.speed === 1 && this.time.now - this.lastSave >= SAVE_MS)
      void this.persist();
  }

  /**
   * The one way the view changes the colony: run `action` through the shared rules at the clock's minute.
   * On success the new state is kept, its events logged, the view synced and a save scheduled. On failure
   * the simulated time is still kept and the error is shown on the event line. Returns the error key, if any.
   */
  dispatch(action: ColonyAction): ColonyErrorKey | null {
    if (!this.ready) return null;
    const res = applyAction(
      this.state,
      action,
      Math.max(this.state.minute, this.clock.nowMinute()),
    );
    this.state = res.state;
    for (const e of res.events) this.eventLog.push(e);
    if (this.eventLog.length > MAX_EVENTS)
      this.eventLog.splice(0, this.eventLog.length - MAX_EVENTS);
    this.dirty = true;
    if (!res.ok) this.eventLine.show(t(res.error as string), this.time.now);
    this.sync(false);
    return res.ok ? null : (res.error as ColonyErrorKey);
  }

  private async persist(): Promise<void> {
    if (this.speed > 1 || !this.dirty || !this.state) return;
    this.dirty = false;
    this.lastSave = this.time?.now ?? 0;
    try {
      await saveColony(this.backend, this.state);
    } catch (err) {
      this.dirty = true;
      console.warn('[colony] could not save the colony', err);
    }
  }

  /** Bring every drawn thing up to date with the colony state. */
  private sync(first: boolean): void {
    this.syncCells();
    this.syncRooms();
    this.syncActors();
    this.drawFx();
    this.refreshHud();
    if (first) this.layout();
  }

  // --- hud ---------------------------------------------------------------------------------------------
  private buildHud(): void {
    this.topBar = new TopBar(this, () => this.scene.start('Title'));
    this.tabBar = new TabBar(this);
    this.panel = new DetailPanel(this, () => this.select(null));
    this.eventLine = new EventLine(this);
    this.zone = this.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(-5000).setInteractive();
    this.world.setDepth(0);
    this.cameras.main.setBackgroundColor(COLORS.background);
  }

  private refreshHud(): void {
    if (!this.topBar) return;
    this.topBar.update(topBarModel(this.state));
    this.updatePanelRows();
    this.layoutBars();
  }

  private panelMode(): 'side' | 'sheet' {
    const { w, h } = viewSize(this);
    return w >= WIDE_W && w > h ? 'side' : 'sheet';
  }

  private updatePanelRows(): void {
    const sel = this.selection;
    if (!sel) {
      this.panel.hide();
      return;
    }
    const rows =
      sel.kind === 'room' ? roomRows(this.state, sel.id) : colonistRows(this.state, sel.id);
    if (!rows) {
      this.selection = null;
      this.panel.hide();
      return;
    }
    const { w, h } = viewSize(this);
    this.panel.show(rows, {
      mode: this.panelMode(),
      screenW: w,
      screenH: h,
      top: this.topBar.height,
      bottom: TAB_H,
    });
  }

  /** Top bar, tab bar and event line geometry; then the viewport that is left for the world. */
  private layoutBars(): void {
    const { w, h } = viewSize(this);
    const top = this.topBar.layout(w);
    this.tabBar.layout(w, h);
    const p = this.panel.visible ? this.panel.rect : null;
    const side = p && this.panelMode() === 'side' ? SIDE_PANEL_W : 0;
    const sheet = p && this.panelMode() === 'sheet' ? p.h : 0;
    this.viewport = { x: 0, y: top, w: w - side, h: h - top - TAB_H - sheet };
    this.zone.setPosition(0, 0).setSize(w, h);
    this.zone.input?.hitArea.setTo(0, 0, w, h);
    this.eventLine.place(
      this.viewport.x + 8,
      this.viewport.y + 8,
      this.viewport.w - 16,
      this.time.now,
    );
    this.goal = clampView(this.goal, this.viewport);
    this.view = clampView(this.view, this.viewport);
    this.applyView();
  }

  private layout(): void {
    if (!this.ready) return;
    this.paintBackdrop();
    this.updatePanelRows();
    this.layoutBars();
  }

  // --- camera and input ---------------------------------------------------------------------------------
  private applyView(): void {
    const v = this.view;
    const vp = this.viewport;
    this.world.setScale(v.zoom).setPosition(vp.x - v.scrollX * v.zoom, vp.y - v.scrollY * v.zoom);
  }

  private bindInput(): void {
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
      kb.on('keydown', (e: KeyboardEvent) => {
        if (e.code === 'Escape') {
          if (this.selection) this.select(null);
          else this.scene.start('Title');
        }
      });
    }
    this.input.addPointer(1);
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.twoFingersDown()) {
        this.startPinch();
        return;
      }
      const pos = pointerXY(p);
      this.dragStart = { x: pos.x, y: pos.y, at: this.time.now };
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onPointerUp(p));
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const pos = pointerXY(p);
      if (!this.inViewport(pos.x, pos.y)) return;
      this.wheelAcc += dy;
      if (Math.abs(this.wheelAcc) < WHEEL_STEP) return;
      const dir = this.wheelAcc < 0 ? 1 : -1;
      this.wheelAcc = 0;
      this.stepZoom(dir, pos.x, pos.y);
    });
  }

  private inViewport(x: number, y: number): boolean {
    const vp = this.viewport;
    return x >= vp.x && x <= vp.x + vp.w && y >= vp.y && y <= vp.y + vp.h;
  }

  private stepZoom(dir: number, sx: number, sy: number): void {
    const next = stepZoomIndex(this.zoomIndex, dir);
    if (next === this.zoomIndex) return;
    this.zoomIndex = next;
    this.goal = zoomAround(this.goal, this.viewport, ZOOM_LEVELS[next]!, sx, sy);
  }

  private twoFingersDown(): boolean {
    return this.input.pointer1.isDown && this.input.pointer2.isDown;
  }

  private fingerDistance(): number {
    const a = this.input.pointer1;
    const b = this.input.pointer2;
    return Math.hypot(a.x - b.x, a.y - b.y) / DPR;
  }

  private startPinch(): void {
    this.pinching = true;
    this.dragStart = null;
    this.dragging = false;
    this.pinchStartDist = Math.max(1, this.fingerDistance());
  }

  private updatePinch(): void {
    const ratio = this.fingerDistance() / this.pinchStartDist;
    if (ratio > 1.3 || ratio < 1 / 1.3) {
      const a = this.input.pointer1;
      const b = this.input.pointer2;
      this.stepZoom(ratio > 1 ? 1 : -1, (a.x + b.x) / 2 / DPR, (a.y + b.y) / 2 / DPR);
      this.pinchStartDist = Math.max(1, this.fingerDistance());
    }
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (this.pinching) {
      this.updatePinch();
      return;
    }
    const start = this.dragStart;
    if (!start || !p.isDown) return;
    const pos = pointerXY(p);
    if (!this.dragging && Math.hypot(pos.x - start.x, pos.y - start.y) > DRAG_THRESHOLD) {
      this.dragging = true;
    }
    if (this.dragging) {
      const dx = (p.x - p.prevPosition.x) / DPR;
      const dy = (p.y - p.prevPosition.y) / DPR;
      this.panBy(-dx / this.view.zoom, -dy / this.view.zoom, true);
    }
  }

  private onPointerUp(p: Phaser.Input.Pointer): void {
    if (this.pinching) {
      if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.pinching = false;
      this.dragStart = null;
      this.dragging = false;
      return;
    }
    const started = this.dragStart;
    const wasDrag = this.dragging;
    this.dragStart = null;
    this.dragging = false;
    if (!started || wasDrag) return;
    const at = pointerXY(p);
    this.tap(at.x, at.y);
  }

  /** Pan by world pixels. `now` moves the view at once (dragging); otherwise it eases. */
  private panBy(dx: number, dy: number, now: boolean): void {
    this.goal = clampView(
      { ...this.goal, scrollX: this.goal.scrollX + dx, scrollY: this.goal.scrollY + dy },
      this.viewport,
    );
    if (now) {
      this.view = { ...this.view, scrollX: this.goal.scrollX, scrollY: this.goal.scrollY };
      this.applyView();
    }
  }

  // --- selecting ---------------------------------------------------------------------------------------
  /** What is at a screen point: a colonist first (they are small), then a room. */
  hitTest(sx: number, sy: number): Selection {
    if (!this.inViewport(sx, sy)) return null;
    const w = screenToWorld(this.view, this.viewport, sx, sy);
    const z = this.view.zoom;
    const hw = Math.max(COLONIST_W / 2, 22 / z);
    const hh = Math.max(COLONIST_H, 44 / z);
    let best: Actor | null = null;
    let bestD = Infinity;
    for (const a of this.actors.values()) {
      const dx = Math.abs(w.x - a.x);
      if (dx > hw || w.y > a.y + 6 / z || w.y < a.y - hh) continue;
      if (dx < bestD) {
        bestD = dx;
        best = a;
      }
    }
    if (best) return { kind: 'colonist', id: best.id };
    const room = this.state.rooms.find((r) => {
      const rect = roomRect(r);
      return w.x >= rect.x && w.x < rect.x + rect.w && w.y >= rect.y && w.y < rect.y + rect.h;
    });
    return room ? { kind: 'room', id: room.id } : null;
  }

  private tap(sx: number, sy: number): void {
    this.select(this.hitTest(sx, sy));
  }

  private select(sel: Selection): void {
    this.selection = sel;
    this.drawFx();
    this.updatePanelRows();
    this.layoutBars();
    if (sel) this.focusSelection(sel);
  }

  /** Scroll so the selected thing is visible in the space the panel leaves. */
  private focusSelection(sel: NonNullable<Selection>): void {
    let wx: number;
    let wy: number;
    if (sel.kind === 'room') {
      const room = this.state.rooms.find((r) => r.id === sel.id) as Room;
      const r = roomRect(room);
      wx = r.x + r.w / 2;
      wy = r.y + r.h / 2;
    } else {
      const a = this.actors.get(sel.id);
      if (!a) return;
      wx = a.x;
      wy = a.y - COLONIST_H / 2;
    }
    const target = centerOn(this.goal, this.viewport, wx, wy);
    this.goal = target;
  }

  // --- per-frame ---------------------------------------------------------------------------------------
  override update(time: number, delta: number): void {
    if (!this.ready) return;
    const dt = Math.min(delta, 100);
    this.keyboardPan(dt);
    this.easeView(dt);
    this.updateActors(dt, time);
    this.updateTrays(time);
    this.eventLine.place(this.viewport.x + 8, this.viewport.y + 8, this.viewport.w - 16, time);
  }

  private keyboardPan(dt: number): void {
    const k = this.keys;
    const down = (a?: Phaser.Input.Keyboard.Key, b?: Phaser.Input.Keyboard.Key) =>
      Boolean(a?.isDown || b?.isDown);
    const dx = (down(k.D, k.RIGHT) ? 1 : 0) - (down(k.A, k.LEFT) ? 1 : 0);
    const dy = (down(k.S, k.DOWN) ? 1 : 0) - (down(k.W, k.UP) ? 1 : 0);
    if (dx === 0 && dy === 0) return;
    const step = (PAN_SPEED * dt) / 1000 / this.view.zoom;
    this.panBy(dx * step, dy * step, true);
  }

  private easeView(dt: number): void {
    const v = this.view;
    const g = this.goal;
    const same =
      Math.abs(v.zoom - g.zoom) < 0.001 &&
      Math.abs(v.scrollX - g.scrollX) < 0.3 &&
      Math.abs(v.scrollY - g.scrollY) < 0.3;
    if (same) {
      if (v.zoom !== g.zoom || v.scrollX !== g.scrollX || v.scrollY !== g.scrollY) {
        this.view = { ...g };
        this.applyView();
      }
      return;
    }
    const k = getReduceMotion() ? 1 : 1 - Math.exp(-dt / 70);
    this.view = {
      zoom: v.zoom + (g.zoom - v.zoom) * k,
      scrollX: v.scrollX + (g.scrollX - v.scrollX) * k,
      scrollY: v.scrollY + (g.scrollY - v.scrollY) * k,
    };
    this.applyView();
  }

  private updateTrays(time: number): void {
    const still = getReduceMotion();
    for (const v of this.roomViews.values()) {
      if (!v.tray.visible) continue;
      v.tray.y = v.trayBase + (still ? 0 : Math.sin(time / 420 + v.trayBase) * 3);
    }
  }

  private updateActors(dt: number, time: number): void {
    const still = getReduceMotion();
    const ring = this.ring;
    ring.clear();
    for (const a of this.actors.values()) {
      const plan = a.plan;
      if (a.phase === 'walk') {
        const step = (a.speed * dt) / 1000;
        const dx = a.tx - a.x;
        if (Math.abs(dx) <= step) {
          a.x = a.tx;
          a.phase = 'stand';
          a.timer = 2500 + Math.random() * 6000;
          a.working = plan.active && Math.random() < 0.75;
        } else {
          a.x += Math.sign(dx) * step;
          a.dir = dx > 0 ? 1 : -1;
        }
        a.img.x = a.x;
      } else {
        a.timer -= dt;
        if (a.timer <= 0) {
          if (plan.wander && !still && plan.x1 - plan.x0 > 8) {
            a.tx = plan.x0 + Math.random() * (plan.x1 - plan.x0);
            a.phase = 'walk';
          } else {
            a.timer = 3000 + Math.random() * 5000;
            a.working = plan.active && (!plan.wander || Math.random() < 0.75);
          }
        }
      }
      let pose: 'idle' | 'walk' | 'work';
      if (a.phase === 'walk') pose = 'walk';
      else pose = a.working && plan.active ? 'work' : 'idle';
      const names = FRAMES[pose];
      const period = pose === 'walk' ? 130 : pose === 'work' ? 340 : 800;
      const i = still ? 0 : Math.floor((time + a.seed) / period) % names.length;
      const name = names[i]!;
      if (name !== a.frame) {
        a.frame = name;
        a.img.setFrame(name);
      }
      const flip = a.dir < 0;
      if (a.img.flipX !== flip) a.img.setFlipX(flip);
    }
    const sel = this.selection;
    if (sel?.kind === 'colonist') {
      const a = this.actors.get(sel.id);
      if (a) {
        ring.lineStyle(3, COLORS.holo, 1).strokeEllipse(a.x, a.y - 2, 40, 12);
      }
    }
  }

  // --- dev hook ----------------------------------------------------------------------------------------
  private installDebugHook(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the dev hook getters need the scene
    const scene = this;
    (window as unknown as Record<string, unknown>).__colony = {
      scene,
      get state() {
        return scene.state;
      },
      get view() {
        return scene.view;
      },
      get viewport() {
        return scene.viewport;
      },
      get selection() {
        return scene.selection;
      },
      get speed() {
        return scene.speed;
      },
      /** Screen (CSS px) centre of a room. */
      roomPoint(id: string) {
        const room = scene.state.rooms.find((r) => r.id === id);
        if (!room) return null;
        const r = roomRect(room);
        const v = scene.view;
        return {
          x: scene.viewport.x + (r.x + r.w / 2 - v.scrollX) * v.zoom,
          y: scene.viewport.y + (r.y + r.h * 0.4 - v.scrollY) * v.zoom,
        };
      },
      colonistPoint(id: string) {
        const a = scene.actors.get(id);
        if (!a) return null;
        const v = scene.view;
        return {
          x: scene.viewport.x + (a.x - v.scrollX) * v.zoom,
          y: scene.viewport.y + (a.y - COLONIST_H / 2 - v.scrollY) * v.zoom,
        };
      },
      /** Dev only: run a colony action through `dispatch`. */
      act(action: ColonyAction) {
        return scene.dispatch(action) ?? 'ok';
      },
      zoomIndex: () => scene.zoomIndex,
      nearestZoomIndex,
    };
  }
}
