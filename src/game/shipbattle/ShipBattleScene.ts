/**
 * The battle screen (M4k part 2). The rules live in shared/shipbattle and are driven through `BattleSession`; this
 * scene draws `shipBattleView`, turns hands and keys into orders, and hands `{seed, log, result}` to its caller.
 * Four cameras keep the parts apart: space, the Ember (panned and zoomed by the ship's own hand code), the window
 * her sensors show the enemy in, and on top the shots on the Ember's side and the controls. A shot is seen in both
 * pictures, one after the other (./crossing.ts).
 */
import { gesture } from '../ui/pointer';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { announce } from '../access/announce';
import { setCursor, step, type CursorSpot } from '../access/cursor';
import { mute } from '../access/model';
import { roomName } from '../colony/colonyText';
import {
  NO_COVER,
  drive,
  flyTo,
  goTo,
  newCamera,
  stepCamera,
  zoomTo,
  clampScroll,
  type Camera,
} from '../colony/feel/camera';
import { CarryView } from '../colony/feel/CarryView';
import { CrewArt } from '../colony/feel/crewArt';
import { HoverCard } from '../colony/feel/HoverCard';
import { KeysCard } from '../colony/feel/KeysCard';
import { ShipInput, type Target } from '../colony/feel/ShipInput';
import type { Rect, View } from '../colony/layout';
import { ensureColonistArt } from '../colony/pixelArt';
import { reducedMotion } from '../motion';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, fontPx, textScale } from '../ui/theme';
import { emberDawnbreaker, emberMuzzle } from './muzzles';
import {
  battleKeys,
  enemyDeathKeys,
  iconKeys,
  jumpAt,
  jumpKeys,
  JUMP_MS,
  JUMP_STILL_MS,
  RIFT,
  shipbattleKeys,
} from '../pixel/shipbattle';
import { outfitFor } from '../pixel/ship/colonist';
import type { BattleIconId } from '../pixel/icons/battleIcons';
import {
  orderError,
  shipBattleView,
  type BattleEvent,
  type Order,
  type ShipBattleSetup,
  type ShipBattleView,
  type WeaponId,
} from '../../shared/shipbattle';
import { EMBER_WEAPONS, MAX_TICKS } from '../../data/shipbattle/balance';
import { ENEMIES } from '../../data/shipbattle/enemies';
import type { RoomTypeId } from '../../shared/colony/types';
import { dropBattleArt, ensureBattleTexture, prepareBattleArt } from './battleArt';
import { prepareCutaway, prepareYard, starField } from './art';
import {
  battleWorld,
  between,
  enemyArea,
  roomsView,
  roomsZoom,
  shotView,
  wholeView,
  wholeZoom,
} from './wholeView';
import { cue, type Cue } from './cues';
import { Effects, type Point, type ShotDraw } from './effects';
import { dawnAt, legAt, legs, type Leg, type Side, type Sight } from './crossing';
import { cameraOf, sensorWindow } from './sensorWindow';
import { FRIGATE } from '../pixel/ship/frigate';
import { LAUNCH_MS, OUT_MS, WING, launchDelay, type WingField } from '../pixel/shipbattle/wing';
import { WingView } from './wingView';
import { dropScars, prepareHull } from '../colony/HullView';
import { EmberView } from './emberView';
import { EnemyView } from './enemyView';
import { emberGeometry, emberState, spotX, type EmberGeometry, type EmberState } from './geometry';
import { roomSpot } from '../../shared/shipbattle/ship';
import { Hud, type HudButton, type HudModel } from './hud';
import { Overlay, type Trouble } from './overlay';
import { battleLayout, type BattleLayout } from './layout';
import { clock, driveAdvice, powerTakers } from './advice';
import { BattleSession, type BattleHandover } from './session';
import { Teach } from './teach';
import { flyers, type Aboard } from './bays';

export interface ShipBattleData {
  setup: ShipBattleSetup;
  seed: number;
  /** Where the unfinished battle is kept on this device. Absent: it is not kept. */
  saveKey?: string;
  /** Cast faces by person id (the setup names no one). */
  named?: Readonly<Record<string, string>>;
  /** Before the Fall: she is half built, her forward half unfinished, and the wing's sixteen stand in their four hangars. */
  half?: boolean;
  /** Nothing has hit her before this battle (the way out of the slip). */
  unhurt?: boolean;
  /** How she stands, when the caller knows better than her rooms tell. */
  her?: EmberState;
  /**
   * What stands in her Hangars, and who lies in the forward ones (`aboardOf` the colony that fights). Absent: before the Fall
   * there are none, and nothing is drawn in one. The Kindlings that fly are those ready here, as many as the setup's `wing`.
   */
  aboard?: Aboard;
  onDone(handover: BattleHandover): void;
  /**
   * Called once the screen stands, for a story to teach over it: `scene.teach` holds hints, lines, barks and cards, and
   * `scene.events.on(BATTLE_EVENTS, (events, view) => ...)` tells what happens.
   */
  onReady?(scene: ShipBattleScene): void;
  /** Scenery between the stars and the ships (the harbour at Steadfast); added to `back`. */
  backdrop?(scene: ShipBattleScene, back: Phaser.GameObjects.Container): void;
}

/** So many of the wing are drawn at the rooms: each reads as a ship. */
const FEW = 3;

/** Sent on the scene's events with what happened and the view it happened in. */
export const BATTLE_EVENTS = 'shipbattle.events';

const AUTOPAUSE_KEY = 'lastlight.shipbattle.autopause';
const SAVE_EVERY = 10;
const POWER_KEYS: Readonly<Record<string, string>> = { z: 'flak', x: 'guns', c: 'engines', v: 'dawnbreaker' }; // prettier-ignore
const HOLD_MS = 130;

export class ShipBattleScene extends Phaser.Scene {
  private opts!: ShipBattleData;
  session!: BattleSession;
  readonly teach = new Teach();
  private built = false;
  private lay!: BattleLayout;
  private view!: ShipBattleView;
  private geo!: EmberGeometry;
  private ember!: EmberView;
  private enemy!: EnemyView;
  private fx!: Effects;
  /** What is seen in the enemy's window. */
  private far!: Effects;
  private nearWing!: WingView;
  private wing!: WingView;
  private farWing!: WingView;
  private farCam!: Phaser.Cameras.Scene2D.Camera;
  /** Where the enemy's window lies. */
  private ahead!: Rect;
  private hud!: Hud;
  private emberCam!: Phaser.Cameras.Scene2D.Camera;
  private cam!: Camera;
  private steps: number[] = [];
  /** The camera on its way by itself: over the whole ship as a battle opens, and out for the Dawnbreaker. */
  private glide: { from: View; to: View; t: number; wait: number; ms: number; stay?: number } | null = null; // prettier-ignore
  /** Where to go back to when the Dawnbreaker's shot is over, and in how long. */
  private back: { view: View; after: number } | null = null;
  private shipInput!: ShipInput;
  private zoneObj!: Phaser.GameObjects.Zone;
  private crewArt!: CrewArt;
  private carry!: CarryView;
  private carried: Phaser.GameObjects.Image | null = null;
  private carriedId: string | null = null;
  private carryAt = { x: 0, y: 0 };
  private hoverCard!: HoverCard;
  private keysCard!: KeysCard;
  private aim!: Phaser.GameObjects.Graphics;
  private lesson!: Phaser.GameObjects.Graphics;
  private overlay!: Overlay;
  /** The rooms in trouble off each side of the view: left, right, above, below. */
  private readonly ways: Trouble[][] = [[], [], [], []];
  private top!: Phaser.GameObjects.Container;
  private selWeapon: string | null = null;
  private selPerson: string | null = null;
  private selRoom: string | null = null;
  private cursorAt: { side: 'ember' | 'enemy'; id: string } | null = null;
  private pointerAt: Point | null = null;
  private readonly held = new Set<string>();
  private anim = 0;
  private holdFor = 0;
  private emberShake = 0;
  private savedTick = -1;
  private savedLog = -1;
  private endAt = -1;
  private hudSig = '';
  private driveRate = -1;
  private overEnemy: number | null = null;
  private enemyWas: number[] = [];
  private party = new Set<string>();
  private lastHit = 0;
  private trend: 'faster' | 'slower' = 'faster';
  private trendFor = 0;
  /** Ms into the jump away, or -1. */
  private jumping = -1;
  private rift!: Phaser.GameObjects.Image;
  private aimedFor: ShipBattleView | null = null;
  private aimed: number[][] = [];
  private closeMenu: (() => void) | null = null;
  private readonly shotInfo = new Map<number, { weapon: string; kind: ShotDraw['kind']; side: Side; target: string; at: Point }>(); // prettier-ignore
  /** Milliseconds, smoothed and worst, for checks. */
  readonly stats = { frames: 0, rules: 0, draw: 0, total: 0, render: 0, worst: 0 };
  private renderStart = 0;

  constructor() {
    super('ShipBattle');
  }

  init(data: ShipBattleData): void {
    this.opts = data;
    this.built = false;
    this.selWeapon = this.selPerson = this.selRoom = null;
    this.cursorAt = null;
    this.endAt = -1;
    this.hudSig = '';
    this.driveRate = -1;
    this.overEnemy = null;
    this.enemyWas = [];
    this.trendFor = 0;
    this.lastHit = 0;
    this.jumping = -1;
    this.closeMenu = null;
    this.anim = 0;
    this.holdFor = 0;
    this.savedTick = this.savedLog = -1;
    this.shotInfo.clear();
    this.held.clear();
    this.carriedId = null;
    this.teach.clear();
    this.glide = this.back = null;
  }

  /** The Kindlings (1 or 2) out of her Hangars that fly. */
  private get flying(): number[] {
    return flyers(this.opts.aboard?.bays ?? [], this.session.setup.wing);
  }
  private get half(): boolean {
    return this.opts.half ?? false;
  }
  private get her(): EmberState {
    const { setup } = this.session;
    const her = this.opts.her ?? emberState(setup.rooms, this.half, this.opts.aboard?.wrecks);
    return this.opts.unhurt ? { ...her, unhurt: setup.hull } : her;
  }

  create(): void {
    setupCamera(this);
    const { w, h } = viewSize(this);
    const loading = this.add
      .text(w / 2, h / 2, t('shipbattle.ui.loading', { percent: 0 }), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(18),
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    void this.prepare(loading).then((ok) => {
      if (!ok) return;
      loading.destroy();
      this.build();
    });
  }

  private saved(): unknown {
    if (!this.opts.saveKey) return null;
    try {
      return JSON.parse(localStorage.getItem(this.opts.saveKey) ?? 'null');
    } catch {
      return null;
    }
  }

  private save(): void {
    if (!this.opts.saveKey || !this.built) return;
    this.savedTick = this.session.state.tick;
    this.savedLog = this.session.log.length;
    try {
      localStorage.setItem(this.opts.saveKey, JSON.stringify(this.session.record()));
    } catch {
      // a full or forbidden store: the battle goes on, it only cannot be resumed
    }
  }

  private async prepare(loading: Phaser.GameObjects.Text): Promise<boolean> {
    const resumed = BattleSession.resume(this.saved());
    this.session = resumed ?? new BattleSession(this.opts.setup, this.opts.seed);
    this.session.autoPause = localStorage.getItem(AUTOPAUSE_KEY) === '1';
    this.data.set('resumed', resumed !== null && resumed.state.tick + resumed.log.length > 0);
    const setup = this.session.setup;
    this.geo = emberGeometry(setup.rooms);
    const enemy = setup.enemy;
    const screens = ENEMIES[enemy].screen + 1;
    prepareCutaway(this, [...new Set(setup.rooms.map((r) => r.cells))]);
    if (this.opts.unhurt) prepareYard(this);
    let live = true;
    this.events.once('shutdown', () => (live = false));
    // her hull is painted by workers meanwhile (nothing, when the ship's own view has it already)
    const breathe = () => new Promise((r) => setTimeout(r, 0));
    const [hull, ok] = await Promise.all([
      prepareHull(this, this.her.look, breathe, () => live),
      prepareBattleArt(
        this,
        [...iconKeys(), ...battleKeys({ enemy, flak: 2, screen: screens, layerHeight: 200 })],
        {
          slice: 24,
          onProgress: (done, of) =>
            loading.setText(t('shipbattle.ui.loading', { percent: Math.round((done / of) * 100) })),
        },
      ),
    ]);
    if (!ok || !hull) return false;
    for (const p of setup.crew) {
      const room = setup.rooms.find((r) => r.id === p.roomId);
      const named = this.opts.named?.[p.id] ?? p.named;
      const outfit = room?.type === 'quarters' ? 'hardhat' : outfitFor(room?.type, p.soldier);
      ensureColonistArt(this, { id: p.id, ...(named ? { named } : {}) }, outfit);
      await new Promise((r) => setTimeout(r, 0));
      if (!live) return false;
    }
    return true;
  }

  // --- building the screen -----------------------------------------------------------------------------------------
  private build(): void {
    const { w, h } = viewSize(this);
    this.lay = battleLayout(w, h, textScale());
    this.view = shipBattleView(this.session.state);
    const back = this.add.container(0, 0);
    back.add(this.add.image(0, 0, starField(this, Math.ceil(w), Math.ceil(h))).setOrigin(0, 0));
    const seen = (this.ahead = enemyArea(this.geo.hull, this.lay, this.roomsView()));
    const { sky, frame } = sensorWindow(this, seen);
    this.opts.backdrop?.(this, back);
    const vp = this.lay.view;
    this.zoneObj = this.add.zone(vp.x, vp.y, vp.w, vp.h).setOrigin(0, 0).setInteractive();
    back.add(mute(this.zoneObj));
    this.enemy = new EnemyView(
      this,
      this.view,
      seen,
      (i) => this.tapEnemy(i),
      (i) => this.hoverEnemy(i),
    );
    this.crewArt = new CrewArt(this);
    this.party = new Set(
      this.session.setup.crew
        .filter((p) => this.session.setup.rooms.find((r) => r.id === p.roomId)?.type === 'quarters')
        .map((p) => p.id),
    );
    this.ember = new EmberView(
      this,
      this.geo,
      this.view,
      this.crewArt,
      this.faces(),
      this.party,
      this.her,
      this.opts.aboard?.bays,
      this.flying,
    );
    this.carry = new CarryView(this, this.ember.layer);
    this.carried = this.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.ember.overlay(this.carried);
    // over the ship, and under the window that shows the enemy
    this.wing = new WingView(this);
    // the two that are left come out from behind her; of the sixteen a few are seen so, near at hand
    if (this.half) this.ember.overlay(this.wing.layer);
    else this.ember.under(this.wing.layer);
    this.nearWing = new WingView(this);
    this.ember.under(this.nearWing.layer);
    this.top = this.add.container(0, 0);
    this.fx = new Effects(this);
    this.far = new Effects(this);
    this.farWing = new WingView(this);
    this.far.layer.addAt(this.farWing.layer, 0);
    const ahead = [sky, this.enemy.layer, this.far.layer, frame];
    for (const o of ahead) this.children.bringToTop(o);
    this.aim = this.add.graphics();
    this.rift = this.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.top.add([this.rift, this.fx.layer, this.aim]);
    this.hud = new Hud(
      this,
      this.lay,
      {
        press: (key) => this.press(key),
        weapon: (id) => this.pickWeapon(id),
        pips: (system, pips) => this.order({ type: 'power', system: system as 'flak', pips }),
        system: (system) => this.addPip(system, 1, true),
      },
      this.weaponIds().map((id) => ({ id })),
      ['flak', 'guns', 'engines', 'dawnbreaker'],
    );
    this.lesson = this.add.graphics();
    this.hoverCard = new HoverCard(this);
    this.keysCard = new KeysCard(this);
    this.top.add([this.hud.layer, this.lesson]);
    this.overlay = new Overlay(this, this.top, w, (id) => this.lookAt(id));

    // three cameras, each blind to the others' parts
    const main = this.cameras.main;
    this.emberCam = this.cameras.add(vp.x * DPR, vp.y * DPR, vp.w * DPR, vp.h * DPR);
    this.emberCam.setOrigin(0, 0);
    const farCam = (this.farCam = cameraOf(this, seen));
    const topCam = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    topCam.setOrigin(0, 0).setZoom(DPR);
    main.ignore([...ahead, this.ember.layer, this.top]);
    this.emberCam.ignore([...ahead, back, this.top]);
    farCam.ignore([back, this.ember.layer, this.top]);
    topCam.ignore([...ahead, back, this.ember.layer]);
    // cards made later (the hover, the keys) belong to the top camera alone
    this.events.on('addedtoscene', this.onAdded, this);
    // and so do those already standing loose (the hover card)
    const parts: Phaser.GameObjects.GameObject[] = [...ahead, back, this.ember.layer, this.top];
    for (const o of this.children.list) if (!parts.includes(o)) this.onAdded(o);

    this.setupCameraSteps();
    this.shipInput = new ShipInput(this, {
      active: () => this.built && !this.hud.cardOpen && !this.keysCard.isOpen,
      dialog: () => this.hud.cardOpen || this.keysCard.isOpen,
      camera: () => this.cam,
      world: () => this.worldAt(this.cam.view.zoom),
      viewport: () => this.lay.view,
      cover: () => NO_COVER,
      steps: () => this.steps,
      moved: () => this.applyCamera(),
      target: (x, y) => this.targetAt(x, y),
      browsing: () => true,
      canCarry: (id) => this.view.ember.crew.some((p) => p.id === id && !p.down),
      tap: (x, y) => this.tap(x, y),
      tapOff: () => {},
      rightClick: (x, y) => this.rightClick(x, y),
      carryStart: (id, x, y) => this.carryStart(id, x, y),
      carryMove: (x, y) => (this.carryAt = { x, y }),
      carryEnd: (x, y) => this.carryEnd(x, y),
      carryCancel: () => this.carryStop(),
      sweep: () => {},
      hover: (target, x, y) => this.hover(target, x, y),
      zone: () => this.zoneObj,
    });
    this.bindKeys();
    setCursor(this, {
      move: (dx, dy) => this.moveCursor(dx, dy),
      press: () => this.pressCursor(),
      spot: () => this.cursorSpot(),
      clear: () => (this.cursorAt = null),
    });
    // once the window has stopped changing: a drag of its edge does not build the screen over and over
    let settle = 0;
    const resize = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => this.restart(), 250);
    };
    this.scale.on('resize', resize);
    const hide = () => this.save();
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    const pre = () => (this.renderStart = performance.now());
    const post = () => {
      if (this.renderStart > 0) this.stats.render += (performance.now() - this.renderStart - this.stats.render) * 0.05; // prettier-ignore
    };
    this.game.events.on('prerender', pre);
    this.game.events.on('postrender', post);
    this.events.once('shutdown', () => {
      this.save();
      this.built = false;
      this.scale.off('resize', resize);
      window.clearTimeout(settle);
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
      this.game.events.off('prerender', pre);
      this.game.events.off('postrender', post);
      this.events.off('addedtoscene', this.onAdded, this);
      // whoever teaches over this screen listens again when it stands again
      this.events.off(BATTLE_EVENTS);
      this.shipInput.destroy();
      this.crewArt.destroy();
      dropBattleArt(this);
      dropScars(this);
    });
    this.built = true;
    // the enemy's end is painted behind the fight, so that it does not stall when it comes
    void prepareBattleArt(this, [...enemyDeathKeys(this.session.setup.enemy), ...jumpKeys()], { slice: 4 }); // prettier-ignore
    this.save();
    // left or turned over on the results card: the card comes back, or there would be no way on
    if (this.session.state.result !== null) this.endAt = 1;
    cue('battle.start');
    if (this.data.get('resumed')) this.hud.toast(t('shipbattle.ui.resumed'), false);
    if (import.meta.env.DEV) (window as unknown as { __battle: ShipBattleScene }).__battle = this;
    this.opts.onReady?.(this);
  }

  private onAdded(o: Phaser.GameObjects.GameObject): void {
    // anything put straight on the scene after the screen was built is a card over it
    this.cameras.main.ignore(o);
    this.emberCam.ignore(o);
    this.farCam.ignore(o);
  }

  /** Labels made after the screen was built belong to the camera of the layer they went into. */
  private adopt(layer: Phaser.GameObjects.Container): void {
    for (const o of layer.list as Phaser.GameObjects.GameObject[])
      o.cameraFilter &= ~this.emberCam.id;
  }

  /** The window changed: draw it all again from the record. */
  private restart(): void {
    if (!this.built) return;
    this.save();
    this.scene.restart(this.opts);
  }

  /** Cast faces: what the setup carries, and what the caller adds. */
  private faces(): Readonly<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const p of this.session.setup.crew) if (p.named) out[p.id] = p.named;
    return { ...out, ...this.opts.named };
  }

  private weaponIds(): string[] {
    const ids: string[] = EMBER_WEAPONS.map((w) => w.id);
    if (this.session.setup.wing > 0) ids.push('wing');
    return ids;
  }

  private setupCameraSteps(): void {
    const { hull, layers } = this.geo;
    const all = this.clamped(wholeView(hull, this.lay.view));
    const near = roomsZoom(hull, this.lay, layers);
    this.steps = [all.zoom, ...[near, 0.75, 1, 1.5, 2].filter((z) => z >= all.zoom * 1.06)].sort((a, b) => a - b); // prettier-ignore
    const rooms = this.roomsView();
    this.cam = newCamera(rooms);
    // the whole ship first, then in to her rooms; a tap or a key goes straight there
    if (!reducedMotion() && !this.data.get('resumed') && near > all.zoom * 1.06) {
      this.cam = newCamera(all);
      this.glide = { from: all, to: rooms, t: 0, wait: 1300, ms: 1100 };
      const skip = () => this.endGlide();
      this.input.on('pointerdown', skip);
      this.input.keyboard?.on('keydown', skip);
      this.events.once('shutdown', () => {
        this.input.off('pointerdown', skip);
        this.input.keyboard?.off('keydown', skip);
      });
    }
    this.applyCamera();
  }

  private worldAt(zoom: number): Rect {
    return battleWorld(this.geo.hull, this.lay, this.geo.layers, zoom);
  }

  /** A view as the camera will let it stand: no further than the ship's edges. */
  private clamped(v: View): View {
    return clampScroll(v, this.worldAt(v.zoom), this.lay.view);
  }

  private roomsView(): View {
    const { hull, layers } = this.geo;
    const bridge = this.view.ember.rooms.find((r) => r.role === 'bridge');
    const focus = bridge
      ? spotX(this.geo, roomSpot({ ...bridge, type: 'command_bunker' }).px)
      : null;
    return this.clamped(roomsView(hull, this.lay, roomsZoom(hull, this.lay, layers), focus));
  }

  /** All of her, or her rooms: whichever is not on screen. */
  private fitShip(): void {
    const all = this.clamped(wholeView(this.geo.hull, this.lay.view));
    const to = this.cam.view.zoom > all.zoom * 1.03 ? all : this.roomsView();
    flyTo(this.cam, to, this.lay.view, reducedMotion());
  }

  /** The view goes where it was going, at once. */
  private endGlide(): void {
    if (!this.glide) return;
    this.cam = newCamera(this.glide.to);
    this.glide = null;
    this.applyCamera();
  }

  private stepGlide(dt: number): void {
    const g = this.glide;
    if (g) {
      if (g.wait > 0) g.wait -= dt;
      else g.t += dt / g.ms;
      this.cam.view = between(g.from, g.to, Math.min(1, g.t));
      // held there for a while: until a hand takes the view
      if (g.t >= 1 && (g.stay ?? 0) > 0 && !this.shipInput.holding && this.held.size === 0)
        g.stay = (g.stay ?? 0) - dt;
      else if (g.t >= 1) this.endGlide();
    } else if (this.back) {
      // a hand on the view keeps it
      if (this.shipInput.holding || this.cam.zoom || this.cam.goal || this.held.size > 0)
        this.back = null;
      else if ((this.back.after -= dt) <= 0) {
        this.glide = { from: this.cam.view, to: this.back.view, t: 0, wait: 0, ms: 600 };
        this.back = null;
      }
    }
  }

  /** The Dawnbreaker fires along her: the view opens to all of her and the sky ahead of the muzzle for the shot. */
  private watchDawn(): void {
    const at = this.muzzle('dawnbreaker');
    const vp = this.lay.view;
    if (at.x > vp.x && at.x < vp.x + vp.w * 0.9) return;
    if (reducedMotion() || this.glide || this.shipInput.holding) return;
    this.back = { view: this.cam.view, after: 0 };
    this.glide = { from: this.cam.view, to: shotView(this.geo.hull, this.lay), t: 0, wait: 0, ms: 420, stay: 1900 }; // prettier-ignore
  }
  /** The wing flies: all of her is seen until the last of it is out. */
  private watchWing(): void {
    const n = Math.max(1, Math.min(this.session.setup.wing, this.half ? WING : 2));
    this.watch(
      wholeView(this.geo.hull, this.lay.view),
      launchDelay(n - 1) + LAUNCH_MS + (this.half ? -300 : OUT_MS),
    );
  }
  /** The view goes to something for a while and comes back, unless a hand is on it. */
  private watch(to: View, after: number): void {
    if (reducedMotion() || this.glide || this.shipInput.holding) return;
    this.back = { view: this.cam.view, after };
    this.glide = { from: this.cam.view, to: this.clamped(to), t: 0, wait: 0, ms: 420 };
  }

  private applyCamera(): void {
    const v = this.cam.view;
    const shake = this.emberShake > 0.3 ? this.emberShake : 0;
    this.emberCam
      .setZoom(v.zoom * DPR)
      .setScroll(
        v.scrollX + (shake ? Math.sin(this.anim / 19) * shake : 0),
        v.scrollY + (shake ? Math.cos(this.anim / 23) * shake * 0.6 : 0),
      );
  }

  /** Ember art px to the screen. */
  private project(x: number, y: number): Point {
    const v = this.cam.view;
    const vp = this.lay.view;
    return { x: vp.x + (x - v.scrollX) * v.zoom, y: vp.y + (y - v.scrollY) * v.zoom };
  }

  /** For scenery that belongs to the ship: her picture's px to the screen, her layout, and the screen's own. */
  scenery(): {
    at: (x: number, y: number) => Point;
    zoom: number;
    hull: EmberGeometry['hull'];
    lay: BattleLayout;
    window: Rect;
  } {
    return { at: (x, y) => this.project(x, y), zoom: this.cam?.view.zoom ?? 1, hull: this.geo.hull, lay: this.lay, window: this.ahead }; // prettier-ignore
  }

  private toWorld(x: number, y: number): Point {
    const v = this.cam.view;
    const vp = this.lay.view;
    return { x: (x - vp.x) / v.zoom + v.scrollX, y: (y - vp.y) / v.zoom + v.scrollY };
  }

  /** The view on screen, for whoever teaches over it. */
  shownView(): ShipBattleView {
    return this.view;
  }

  /** Bring a room to the middle of the Ember's view. */
  lookAt(roomId: string): void {
    const r = this.ember.roomRect(roomId);
    if (!r) return;
    const vp = this.lay.view;
    const own = this.lay.ember;
    const z = this.cam.view.zoom;
    this.endGlide();
    goTo(this.cam, { zoom: z, scrollX: r.x + r.w / 2 - vp.w / z / 2, scrollY: r.y + r.h / 2 - (own.y + own.h / 2 - vp.y) / z }, reducedMotion()); // prettier-ignore
  }

  /** Where a tug puts its nose, on the screen as it stands. */
  tugPoint(): Point & { zoom: number } {
    const { push } = this.geo.hull;
    return { ...this.project(push.x, push.y), zoom: this.cam.view.zoom };
  }

  // --- the frame -------------------------------------------------------------------------------------------------
  override update(_time: number, delta: number): void {
    if (!this.built) return;
    const t0 = performance.now();
    const dt = Math.min(delta, 100);
    const session = this.session;
    const over = session.state.result !== null;
    const live = !session.paused && !over && !this.hud.cardOpen && !this.teach.card;
    if (this.holdFor > 0) this.holdFor -= dt;
    else if (live && session.advance(dt, (events) => this.onTick(events))) {
      this.hud.toast(t('shipbattle.ui.auto_paused'), false);
      cue('battle.pause');
    }
    const t1 = performance.now();
    // the battle's own clock: what is drawn stands still while it does
    const moving = live || (over && this.endAt > 0);
    const adt = moving ? dt * session.speed : 0;
    this.anim += adt;
    this.teach.update(adt);
    this.crewArt.update(this.carriedId !== null);
    this.drawCameraAndInput(dt);
    this.drawWorld(adt, dt, moving);
    if (this.jumping >= 0) this.drawJump(dt);
    if (this.endAt > 0) {
      this.endAt -= dt;
      if (this.endAt <= 0) this.showResults();
    }
    if (session.state.result === null && (session.state.tick - this.savedTick >= SAVE_EVERY || session.log.length !== this.savedLog)) this.save(); // prettier-ignore
    const t2 = performance.now();
    const st = this.stats;
    st.frames++;
    const k = st.frames < 20 ? 1 / st.frames : 0.05;
    st.rules += (t1 - t0 - st.rules) * k;
    st.draw += (t2 - t1 - st.draw) * k;
    st.total += (t2 - t0 - st.total) * k;
    if (st.frames > 30) st.worst = Math.max(st.worst, t2 - t0);
  }

  private drawCameraAndInput(dt: number): void {
    const dx = (this.held.has('d') ? 1 : 0) - (this.held.has('a') ? 1 : 0);
    const dy = (this.held.has('s') ? 1 : 0) - (this.held.has('w') ? 1 : 0);
    this.stepGlide(dt);
    drive(this.cam, dx, dy, dt, reducedMotion());
    if (!this.glide) stepCamera(this.cam, dt, (z) => this.worldAt(z), this.lay.view, this.steps, { still: reducedMotion(), held: this.shipInput.holding }); // prettier-ignore
    this.emberShake = Math.max(0, this.emberShake - dt * 0.028);
    this.applyCamera();
    this.shipInput.update();
  }

  /** The view changed (a tick or an order): everything that draws it takes it in. */
  private refresh(): void {
    this.enemyWas = this.view.enemy.rooms.map((r) => r.integrity);
    this.view = shipBattleView(this.session.state);
    const { rate } = this.view.ember.jump;
    if (this.driveRate >= 0 && rate !== this.driveRate) {
      // the number is seen to answer what was done
      this.trend = rate > this.driveRate ? 'faster' : 'slower';
      this.trendFor = 3000;
    }
    this.driveRate = rate;
    this.ember.tick(this.view);
    this.enemy.tick(this.view);
  }

  private drawWorld(adt: number, dt: number, moving: boolean): void {
    const view = this.view;
    const zoom = this.cam.view.zoom;
    if (this.carriedId && this.carried) {
      const at = this.toWorld(this.carryAt.x, this.carryAt.y);
      const angle = this.carry.angle(this.carryAt.x, dt, reducedMotion());
      this.ember.hand(this.carried, this.carriedId, at.x, at.y, angle, performance.now());
      const over = this.ember.roomAt(at.x, at.y);
      this.carry.draw(over ? { id: over, rect: this.ember.roomRect(over)! } : null, zoom);
      this.adopt(this.ember.layer);
    }
    this.ember.draw({
      dt: adt,
      time: this.anim,
      frac: this.session.paused ? 1 : this.session.frac,
      zoom,
      since: this.wingSince(),
      whole: wholeZoom(this.geo.hull, this.lay.view),
      seen: { x: this.cam.view.scrollX, y: this.cam.view.scrollY, w: this.lay.view.w / zoom, h: this.lay.view.h / zoom }, // prettier-ignore
      selectedPerson: this.selPerson,
      selectedRoom: this.selRoom,
      cursorRoom: this.cursorAt?.side === 'ember' ? this.cursorAt.id : null,
      carried: this.carriedId,
      live: moving,
      underFire: view.result === null && (view.shots.some((x) => x.side === 'enemy') || this.anim - this.lastHit < 2500), // prettier-ignore
    });
    if (this.aimedFor !== view) {
      this.aimedFor = view;
      this.aimed = view.enemy.rooms.map((r) =>
        view.ember.weapons.flatMap((w, i) => (w.target === r.index ? [i + 1] : [])),
      );
    }
    const aimed = this.aimed;
    const hover = this.cursorAt?.side === 'enemy' ? Number(this.cursorAt.id) : this.selWeapon ? this.enemyAt(this.pointerAt) : null; // prettier-ignore
    this.enemy.draw({ time: this.anim, dt: adt, aimed, aiming: this.selWeapon !== null, hover });
    this.drawShots(adt);
    this.drawAim(hover);
    // the panels are drawn again only when what they say can have changed: a tick, an order or a selection
    const s = this.session;
    const sig = `${s.state.tick} ${s.log.length} ${this.teach.version} ${this.selWeapon} ${this.selPerson} ${this.selRoom} ${s.paused} ${s.speed} ${s.auto} ${this.trendFor > 0} ${this.overEnemy}`; // prettier-ignore
    if (sig !== this.hudSig) {
      this.hudSig = sig;
      this.hud.update(this.model());
    }
    this.hud.step(dt);
    this.hud.pulse(performance.now());
    if (this.trendFor > 0) this.trendFor -= dt;
    this.drawArrows();
    this.drawTeach();
  }

  private muzzle(weapon: string): Point {
    const m = weapon === 'dawnbreaker' ? emberDawnbreaker(this.geo) : emberMuzzle(this.geo, weapon);
    return this.project(m.x, m.y);
  }

  /** The Dawnbreaker's fire on the Ember's side is as thick as its muzzle, however far off she is seen. */
  private get dawnScale(): number {
    return Math.max(0.35, Math.min(1.5, (this.glide?.to ?? this.cam.view).zoom * 3.9));
  }

  /** Whether a point on the Ember's side can be seen: on phones her view ends under the enemy's window. */
  private inView(p: Point): boolean {
    const { x, y, w, h } = this.lay.view;
    return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
  }

  private get sight(): Sight {
    return { view: this.lay.view, window: this.ahead };
  }

  /** A shot's way out of one picture and into the other, on the screen as it stands. */
  private path(x: ShipBattleView['shots'][number]): { ship: Leg; window: Leg } {
    if (x.side === 'ember')
      return legs('ember', x.kind, this.muzzle(x.weapon), this.enemy.roomCentre(Number(x.target)), this.sight); // prettier-ignore
    const def = this.view.enemy.weapons.find((w) => w.id === x.weapon);
    const i = this.view.enemy.weapons.findIndex((w) => w.id === x.weapon);
    const from = this.enemy.muzzle(def?.from ?? 'bays', Math.max(0, i));
    const r = this.ember.roomRect(x.target);
    const way = legs('enemy', x.kind, from, r ? this.project(r.x + r.w / 2, r.y + 70) : from, this.sight); // prettier-ignore
    // a shell the Flak will catch is seen to stop short
    if (x.kind === 'deck' && this.view.ember.flak.layers > 0) {
      const { from: a, to: b } = way.ship;
      way.ship.to = { x: a.x + (b.x - a.x) * 0.82, y: a.y + (b.y - a.y) * 0.82 };
    }
    return way;
  }

  private drawShots(adt: number): void {
    const { w, h } = viewSize(this);
    const frac = this.session.paused ? 0 : this.session.frac;
    const near: ShotDraw[] = [];
    const far: ShotDraw[] = [];
    const big = { ship: Math.max(0.7, this.cam.view.zoom), window: Math.max(0.7, this.enemy.scale) }; // prettier-ignore
    for (const x of this.view.shots) {
      const p = Math.min(1, x.progress + frac / Math.max(1, x.flight));
      const way = this.path(x);
      const info = this.shotInfo.get(x.id);
      if (info) info.at = (x.side === 'ember' ? way.window : way.ship).to;
      const { weapon, kind } = x;
      // what is past the edge of the Ember's view is not seen on her side
      const shows = this.inView(way.ship.from) && this.inView(way.ship.to);
      if (kind === 'dawnbreaker') {
        const at = dawnAt(p);
        if (shows)
          near.push({ ...way.ship, weapon, kind, p, k: at.ship, rise: 0, scale: this.dawnScale });
        if (at.window > 0) far.push({ ...way.window, weapon, kind, p, k: at.window, rise: 0, scale: big.window }); // prettier-ignore
        continue;
      }
      const at = legAt(x.side, p);
      if (at.in === 'ship' && !shows) continue;
      // missiles and pods swing up a little on the Ember's side; shells go straight
      const rise = kind === 'deck' || at.in === 'window' ? 0 : 34;
      (at.in === 'ship' ? near : far).push({ ...way[at.in], weapon, kind, p, k: at.k, rise, scale: big[at.in] }); // prettier-ignore
    }
    this.fx.draw(adt, this.anim, near, w, h);
    this.far.draw(adt, this.anim, far, 0, 0);
    this.drawWing();
  }

  /** How long the wing has been out by the battle's own clock, ms; before that -1. */
  private wingSince(): number {
    const { launchedAt } = this.view.ember.wing;
    if (launchedAt === null) return -1;
    const frac = this.session.paused ? 1 : this.session.frac;
    return Math.max(0, (this.view.tick - launchedAt - 1 + frac) * 100);
  }

  private drawWing(): void {
    const { wing } = this.view.ember;
    const flown = this.wingSince();
    // after the Fall they run out of their Hangar first
    const since = flown < 0 || this.half || reducedMotion() ? flown : Math.max(0, flown - OUT_MS);
    // sixteen before the Fall; of all the Kindlings two came through it
    const craft = Math.min(wing.craft, this.half ? WING : 2);
    const out = wing.launched ? craft : 0;
    const { hull } = this.geo;
    const { zoom } = this.cam.view;
    const v = this.lay.view;
    const y = (at: number): number => this.project(0, at).y;
    const long = FRIGATE.long * zoom;
    const high = FRIGATE.high * zoom;
    const desktop = this.lay.kind === 'desktop';
    const over = desktop ? v : this.lay.ember;
    const e = this.enemy.area;
    // over her back, or before the plate over her rooms when there is no more sky than that: never across the rooms
    const [y0, back, rooms] = [over.y + 10, y(hull.back) - 6, y(hull.inner.y) - 14];
    const field: WingField = {
      berths: this.doors().map((d) => ({ ...this.project(d.x, d.y), low: d.low })),
      n: Math.max(1, Math.min(this.session.setup.wing, this.half ? WING : 2)),
      long,
      high,
      x0: over.x + 14,
      // the foremost may pass behind the enemy's window
      x1: desktop ? e.x + long * 0.6 : over.x + over.w - 14,
      y0,
      // sixteen need all the sky there is; one or two keep above her bridge, where they stand out
      y1: this.half
        ? Math.min(rooms, Math.max(back, y0 + high * 5.4))
        : Math.min(back, Math.max(y0 + high * 1.2, back - 210 * zoom - high * 0.4)),
      left: v.x,
      right: v.x + v.w,
      foot: Math.min(y(hull.keel) + high * 0.6, v.y + v.h - high * 0.55),
    };
    const who = this.flying;
    // a phone at the rooms has no sky for ships as large as they are: they are seen when all of her is
    const whole = wholeZoom(hull, v);
    // on a desktop at the rooms a few of them are, on her far side: the wing's whole number is on its button
    const near = this.half && desktop ? Math.max(0, Math.min(1, (zoom / whole - 1.2) / 0.3)) : 0;
    const clear = desktop ? 1 - near : Math.max(0, Math.min(1, 4 - (2 * zoom) / whole));
    this.wing.layer.setAlpha(clear);
    this.wing.draw({ craft: out, sinceLaunch: since, hidden: clear === 0, scale: zoom, who, field, into: (a, b) => this.toWorld(a, b), px: 1 / zoom }); // prettier-ignore
    const [top, foot] = [over.y + 8, back - 4];
    const few: WingField = {
      ...field,
      few: true,
      // out of sight to the right: they come up from astern
      berths: [{ x: Infinity, y: 0 }],
      n: Math.max(1, Math.min(FEW, Math.floor((foot - top) / (high * 1.05)))),
      x1: e.x - 14,
      y0: top,
      y1: foot,
    };
    this.nearWing.layer.setAlpha(near);
    this.nearWing.draw({ craft: this.half ? out : 0, sinceLaunch: since, hidden: near === 0, scale: zoom, who, field: few, into: (a, b) => this.toWorld(a, b), px: 1 / zoom }); // prettier-ignore
    // far ahead, in the enemy's window: under her rooms, not over them
    const small = Math.min(110, e.w * 0.24);
    const run = { left: this.ahead.x, right: this.ahead.x + this.ahead.w, y: e.y + e.h - 18, long: small }; // prettier-ignore
    this.farWing.draw({ craft: out, sinceLaunch: since, scale: small / FRIGATE.long, who, run });
    if (!this.half) return;
    const away = (i: number): boolean =>
      wing.launched ? reducedMotion() || since >= launchDelay(i) : this.session.setup.wing > 0 && i >= wing.aboard; // prettier-ignore
    for (let i = 0; i < WING; i++) this.ember.boat(i + 1, !away(i));
  }
  /** Where each of the wing stands before she flies, ship px: before the Fall in its four hangars, after it in the Hangars. */
  private doors(): readonly { x: number; y: number; low: boolean }[] {
    const { berths } = this.geo.hull;
    if (this.half) return berths.map((d, i) => ({ ...d, low: i >= WING / 2 }));
    return this.flying.flatMap((no) => {
      const bay = this.opts.aboard?.bays.find((b) => b.craft.some((c) => c.no === no));
      const r = bay && this.ember.roomRect(bay.roomId);
      if (!r) return [];
      const at = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      return [{ ...at, low: at.y > this.geo.hull.centre.y }];
    });
  }

  /** What hitting one of their rooms does, in a line. */
  private effectOf(i: number): string {
    const room = this.view.enemy.rooms[i]!;
    return t(`shipbattle.ui.effect.${room.kind}`);
  }

  private hoverEnemy(i: number | null): void {
    this.overEnemy = i;
    if (i === null || this.hud.cardOpen) return this.hoverCard.hide();
    const room = this.view.enemy.rooms[i]!;
    const at = this.enemy.roomBox(i);
    const state = room.wrecked
      ? t('shipbattle.ui.enemy_out')
      : t('shipbattle.ui.enemy_sound', { percent: Math.round(room.integrity * 100) });
    this.hoverCard.show(
      {
        title: t('shipbattle.ui.enemy_title', {
          room: t(`shipbattle.enemy_room.${room.kind}`),
          state,
        }),
        lines: this.effectOf(i)
          .split('. ')
          .map((x, n, all) => (n < all.length - 1 ? `${x}.` : x)),
      },
      at.x + at.w / 2,
      at.y + at.h,
      { x: 0, y: 0, w: this.lay.top.w, h: this.lay.weapons.y },
    );
  }

  private drawAim(hover: number | null): void {
    const g = this.aim.clear();
    const w = this.view.ember.weapons;
    // where each gun is laid: a faint line, and a bright one while one is being aimed
    w.forEach((weapon) => {
      const picked = weapon.id === this.selWeapon;
      if (!picked && (weapon.target === null || !this.session.paused)) return;
      const muzzle = this.muzzle(weapon.id);
      const room = picked && hover !== null ? hover : weapon.target;
      let to: Point | null = room !== null ? this.enemy.roomCentre(room) : null;
      const { area } = this.enemy;
      const at = this.pointerAt;
      if (picked && hover === null && at && at.x > area.x && at.x < area.x + area.w && at.y > area.y && at.y < area.y + area.h) to = at; // prettier-ignore
      const shift = picked && !reducedMotion() ? (performance.now() / 30) % 16 : 0;
      const kind = weapon.kind === 'missile' ? 'missile' : 'deck';
      const way = legs('ember', kind, muzzle, to ?? muzzle, this.sight);
      g.lineStyle(picked ? 3 : 1.5, COLORS.amber, picked ? 1 : 0.55);
      // as the shot goes: out ahead of her, and into the window from the left
      if (to) dashed(g, way.window.from, way.window.to, shift);
      if (this.inView(muzzle)) {
        dashed(g, way.ship.from, way.ship.to, shift);
        g.lineStyle(2, COLORS.amber, 1).strokeCircle(muzzle.x, muzzle.y, picked ? 8 : 4);
      }
      if (picked && to) g.lineStyle(2, 0xffffff, 1).strokeCircle(to.x, to.y, 12);
    });
  }

  private drawArrows(): void {
    const vp = this.lay.ember;
    const ways = this.ways;
    for (const w of ways) w.length = 0;
    for (const room of this.view.ember.rooms) {
      const trouble = room.warned !== null || room.lance ? 'incoming' : room.fire > 0 ? 'fire' : room.boarders > 0 ? 'boarders' : room.breach > 0 ? 'breach' : null; // prettier-ignore
      const r = this.ember.roomRect(room.id);
      if (!trouble || !r || this.hud.cardOpen) continue;
      const at = this.project(r.x + r.w / 2, r.y + r.h / 2);
      const cx = at.x - vp.x;
      const cy = at.y - vp.y;
      // the middle of the room is off the view
      if (cx >= 6 && cx <= vp.w - 6 && cy >= 6 && cy <= vp.h - 6) continue;
      const way = cx < 6 ? 0 : cx > vp.w - 6 ? 1 : cy < 6 ? 2 : 3;
      ways[way]!.push({ id: room.id, name: roomName({ type: room.type as RoomTypeId }), trouble, urgency: room.lance ? 0 : (room.warned ?? 1000) }); // prettier-ignore
    }
    // along the top of the view, in the space over the ship
    this.overlay.point(ways, vp, vp.y + (this.lay.kind === 'desktop' ? 90 : 2));
  }

  private drawTeach(): void {
    const g = this.lesson.clear();
    const hint = this.teach.hint;
    const vp = this.lay.ember;
    const x = this.lay.kind === 'desktop' ? vp.x + vp.w / 2 : viewSize(this).w / 2;
    if (hint && !this.hud.cardOpen) {
      this.overlay.hint(t(hint.textKey, hint.vars), x, vp.y + 6);
      const rect = hint.target ? this.targetRect(hint.target) : null;
      if (rect) this.hud.highlight(g, rect, performance.now());
    } else this.overlay.hint(null);
    const line = this.teach.line;
    if (line && !this.hud.cardOpen) {
      const said = t(line.textKey, line.vars);
      // over the fight, clear of the controls, and it takes no press
      const foot = this.lay.kind === 'desktop' ? (this.hud.ordersTop ?? vp.y + vp.h) - 4 : (this.hud.actionsRect?.y ?? vp.y + vp.h) - 4; // prettier-ignore
      this.overlay.line(
        line.speakerKey ? t('shipbattle.ui.line', { who: t(line.speakerKey), said }) : said,
        x,
        foot,
      );
    } else this.overlay.line(null);
    if (this.teach.card && !this.hud.cardOpen) {
      const card = this.teach.card;
      this.hud.openCard(t(card.titleKey), [t(card.bodyKey)], [{ labelKey: card.buttonKey, primary: true, onClick: () => { this.hud.closeCard(); this.teach.dismiss(); } }]); // prettier-ignore
    }
  }

  private targetRect(target: string): Rect | null {
    const [kind, id = ''] = target.split(':');
    if (kind === 'room') {
      const r = this.ember.roomRect(id);
      if (!r) return null;
      const a = this.project(r.x, r.y);
      return { x: a.x, y: a.y, w: r.w * this.cam.view.zoom, h: r.h * this.cam.view.zoom };
    }
    if (kind === 'enemy') {
      const i = this.view.enemy.rooms.findIndex((r) => r.kind === id);
      return i < 0 ? null : this.enemy.roomBox(i);
    }
    return this.hud.spot(target === 'wing' ? 'weapon:wing' : target);
  }

  // --- what the controls say ---------------------------------------------------------------------------------------
  private personName(id: string): string {
    const p = this.view.ember.crew.find((x) => x.id === id);
    return p ? `${t(p.givenKey)} ${t(p.familyKey)}` : '';
  }

  private roomTitle(id: string): string {
    const r = this.view.ember.rooms.find((x) => x.id === id);
    return r ? roomName({ type: r.type as RoomTypeId }) : '';
  }

  private model(): HudModel {
    const view = this.view;
    const e = view.ember;
    const s = this.session;
    const weapons: HudModel['weapons'] = e.weapons.map((w, i) => {
      const room = w.target === null ? null : view.enemy.rooms[w.target];
      const target = room ? t(`shipbattle.enemy_room.${room.kind}`) : null;
      let state: string;
      let tone: 'ready' | 'idle' | 'bad' | 'plain' = 'plain';
      if (w.ammo === 0) [state, tone] = [t('shipbattle.ui.weapon.empty'), 'bad'];
      else if (!w.powered) {
        const mount = EMBER_WEAPONS[i]!.mount;
        // a narrow slot with large words has no room to name the system twice over
        const tight = this.lay.kind !== 'desktop' && textScale() > 1.15;
        state = w.kind === 'dawnbreaker' ? t(this.lay.kind === 'desktop' ? 'shipbattle.ui.weapon.no_power' : 'shipbattle.ui.weapon.no_power_short') : t(tight ? 'shipbattle.ui.weapon.needs_power' : 'shipbattle.ui.weapon.needs_guns', { n: mount }); // prettier-ignore
        tone = 'bad';
      } else if (w.held)
        [state, tone] = [t('shipbattle.ui.weapon.held', { target: target ?? '-' }), 'idle']; // prettier-ignore
      else if (!target)
        [state, tone] = [t('shipbattle.ui.weapon.no_target'), w.charge >= 1 ? 'ready' : 'idle']; // prettier-ignore
      else state = t('shipbattle.ui.weapon.aimed', { target });
      const name = t(`shipbattle.weapon.${w.id}`);
      return {
        id: w.id,
        number: i + 1,
        name: w.ammo === null ? name : t('shipbattle.ui.weapon.ammo', { name, ammo: w.ammo }),
        short: t(`shipbattle.ui.short.${w.id}`, { ammo: w.ammo ?? 0 }),
        icon: WEAPON_ICON[w.id],
        charge: w.charge,
        state,
        tone,
        selected: this.selWeapon === w.id,
      };
    });
    if (s.setup.wing > 0) {
      const out = e.wing.launched;
      const name = t('shipbattle.ui.wing', { craft: out ? e.wing.craft : e.wing.aboard });
      weapons.push({
        id: 'wing',
        number: 5,
        name,
        short: name,
        icon: 'kindlings',
        charge: out ? e.wing.craft / s.setup.wing : 1,
        state: gesture(out ? 'shipbattle.ui.wing_out' : 'shipbattle.ui.wing_ready'),
        tone: out ? 'plain' : 'ready',
        selected: false,
      });
    }
    const driveBar = this.driveBar();
    const enemyWeapons = view.enemy.weapons.map((w) => {
      const coming = view.shots.filter((x) => x.side === 'enemy' && x.weapon === w.id);
      const first = coming.sort((a, b) => a.ticksLeft - b.ticksLeft)[0];
      const next =
        'nextTarget' in w && w.nextTarget ? this.roomTitle(w.nextTarget as string) : null;
      const kind = t(w.kind === 'missile' ? 'shipbattle.ui.enemy_missile' : 'shipbattle.ui.enemy_gun'); // prettier-ignore
      return {
        title: w.rate < 100 && w.rate > 0 ? t('shipbattle.ui.enemy_slowed', { kind, rate: w.rate }) : kind, // prettier-ignore
        detail: first
          ? t('shipbattle.ui.enemy_incoming', { room: this.roomTitle(first.target), seconds: (first.ticksLeft / 10).toFixed(1) }) // prettier-ignore
          : w.rate === 0
            ? t('shipbattle.ui.enemy_silent')
            : next
              ? t('shipbattle.ui.enemy_next', { room: next })
              : view.enemy.sensors === 0
                ? t('shipbattle.ui.enemy_unseen')
                : '',
        charge: 'charge' in w ? (w.charge as number) : null,
        urgent: !!first,
      };
    });
    const { prompt, actions } = this.orders();
    return {
      ember: {
        name: t('shipbattle.ui.ember'),
        value: `${e.hull} / ${e.hullMax}`,
        share: e.hull / e.hullMax,
        note: t('shipbattle.ui.ember_note', { layers: e.flak.layers, max: e.flak.max, percent: e.evasion }), // prettier-ignore
      },
      enemy: {
        name: t(view.enemy.nameKey),
        value: `${view.enemy.hull} / ${view.enemy.hullMax}`,
        share: view.enemy.hull / view.enemy.hullMax,
        note: t('shipbattle.ui.enemy_note', { layers: view.enemy.screen.layers, max: view.enemy.screen.max, percent: view.enemy.evasion }), // prettier-ignore
      },
      drive: driveBar,
      paused: s.paused,
      speed: s.speed,
      auto: s.auto,
      weapons,
      power: (['flak', 'guns', 'engines', 'dawnbreaker'] as const).map((id) => ({
        id,
        name: t(`shipbattle.system.${id}`),
        icon: id,
        pips: e.power.pips[id],
        max: e.power.max[id],
      })),
      powerFree: e.power.free,
      powerTakers: powerTakers(view),
      enemyWeapons,
      prompt,
      actions,
    };
  }

  /** The jump drive: how long, what slows it and what would speed it. */
  private driveBar(): HudModel['drive'] {
    const e = this.view.ember;
    const jump = e.jump;
    if (!jump.shown) return null;
    const a = driveAdvice(this.view);
    const percent = Math.floor(jump.progress * 100);
    // where the clock ends the fight first, it is the clock that is shown
    const left =
      a.timeUp !== null
        ? t('shipbattle.ui.pulls_away', { time: clock(a.timeUp) })
        : a.seconds === null
          ? t('shipbattle.ui.stopped_drive')
          : clock(a.seconds);
    const cause = a.cause ? t(`shipbattle.ui.drive_cause.${a.cause}`) : null;
    const help = a.help ? t(`shipbattle.ui.drive_help.${a.help}`) : null;
    const note =
      e.breakingOff !== null
        ? t('shipbattle.ui.breaking_off', { seconds: Math.ceil(e.breakingOff / 10) })
        : [cause, help].filter(Boolean).join(' · ') || t('shipbattle.ui.drive_full');
    const narrow = this.lay.kind !== 'desktop';
    return {
      // a narrow bar has no line for the note: what is wrong takes the name's place
      name: this.lay.kind === 'landscape' && cause ? cause : t('shipbattle.ui.drive'),
      value:
        a.timeUp !== null
          ? left
          : narrow
            ? this.lay.kind === 'portrait'
              ? left
              : t('shipbattle.ui.drive_short', { percent, left })
            : t('shipbattle.ui.drive_value', { percent, left }),
      share: jump.progress,
      note: this.lay.kind === 'portrait' && cause ? cause : note,
      // where there is room for only one, say why
      brief: e.breakingOff === null ? (cause ?? undefined) : undefined,
      trend: this.trendFor > 0 ? this.trend : null,
    };
  }

  private freeWords(): string {
    const takers = powerTakers(this.view);
    if (takers.length === 0) return '';
    return gesture('shipbattle.ui.prompt.free', {
      free: this.view.ember.power.free,
      systems: takers.map((k) => t(`shipbattle.system.${k}`)).join(', '),
    });
  }

  /** The row for what is selected. */
  private orders(): { prompt: string; actions: HudButton[] } {
    const e = this.view.ember;
    const none = { prompt: '', actions: [] as HudButton[] };
    if (this.view.result !== null) return none;
    // while a lesson is up it says what to do
    if ((this.teach.hint || this.teach.line) && !this.selWeapon && !this.selPerson && !this.selRoom) return none; // prettier-ignore
    if (this.selWeapon) {
      const w = e.weapons.find((x) => x.id === this.selWeapon)!;
      const over = this.overEnemy;
      return {
        prompt:
          over === null
            ? gesture('shipbattle.ui.prompt.aim', { weapon: t(`shipbattle.weapon.${w.id}`) })
            : `${t(`shipbattle.enemy_room.${this.view.enemy.rooms[over]!.kind}`)}. ${this.effectOf(over)}`,
        actions: [
          { key: 'hold', labelKey: w.held ? 'shipbattle.ui.fire_again' : 'shipbattle.ui.hold', hot: 'H' }, // prettier-ignore
          ...(w.target !== null ? [{ key: 'clear', labelKey: 'shipbattle.ui.no_target' }] : []),
          { key: 'cancel', labelKey: 'shipbattle.ui.cancel', hot: 'Esc' },
        ],
      };
    }
    if (this.selPerson) {
      return {
        prompt: gesture(this.party.has(this.selPerson) ? 'shipbattle.ui.prompt.party' : 'shipbattle.ui.prompt.person', { name: this.personName(this.selPerson) }), // prettier-ignore
        actions: [{ key: 'cancel', labelKey: 'shipbattle.ui.cancel', hot: 'Esc' }],
      };
    }
    const room = e.rooms.find((r) => r.id === this.selRoom);
    if (room) {
      const hazard = room.fire > 0 || room.breach > 0 || room.boarders > 0;
      return {
        prompt: t('shipbattle.ui.prompt.room', {
          room: this.roomTitle(room.id),
          role: t(`shipbattle.ui.role.${room.role}`),
          crew: room.crewIds.length,
        }),
        actions: [
          ...(hazard ? [{ key: 'answer', labelKey: 'shipbattle.ui.send_help', hot: 'R', primary: true }] : []), // prettier-ignore
          { key: 'vent', labelKey: room.venting ? 'shipbattle.ui.close_vent' : 'shipbattle.ui.vent', hot: 'B', danger: !room.venting }, // prettier-ignore
          { key: 'cancel', labelKey: 'shipbattle.ui.cancel', hot: 'Esc' },
        ],
      };
    }
    if (this.session.paused && this.session.state.tick === 0) {
      const goal = ENEMIES[this.view.enemy.id].survive ? 'shipbattle.ui.prompt.start_escape' : 'shipbattle.ui.prompt.start'; // prettier-ignore
      return { prompt: [gesture(goal), this.freeWords()].filter(Boolean).join(' '), actions: [] };
    }
    const idle = e.weapons.find((w) => w.powered && w.charge >= 1 && w.target === null && !w.held && w.ammo !== 0); // prettier-ignore
    if (idle && !this.session.auto)
      return { prompt: t('shipbattle.ui.prompt.idle', { weapon: t(`shipbattle.weapon.${idle.id}`) }), actions: [] }; // prettier-ignore
    if (e.canBreakOff && e.hull <= e.hullMax * 0.3 && e.breakingOff === null && !this.session.auto) return { prompt: t('shipbattle.ui.prompt.failing'), actions: [{ key: 'breakoff', labelKey: 'shipbattle.ui.break_off', hot: 'K', danger: true }] }; // prettier-ignore
    if (this.session.paused) return { prompt: this.freeWords() || t('shipbattle.ui.prompt.paused'), actions: [] }; // prettier-ignore
    return none;
  }

  // --- orders ----------------------------------------------------------------------------------------------------
  order(order: Order): boolean {
    if (this.session.state.result !== null) return false;
    const given = this.session.order(order);
    if ('error' in given) {
      // saying what is already so is not worth a word
      if (given.error !== 'shipbattle.error.no_change') this.refuse(t(given.error));
      return false;
    }
    cue('order.ok');
    this.refresh();
    this.play(given.events);
    this.teach.did({ type: 'order', order });
    return true;
  }

  private refuse(words: string): void {
    cue('order.refused');
    this.hud.toast(words);
    announce(words, 'assertive', Date.now(), true);
  }

  private addPip(system: string, by: 1 | -1, wrap = false): void {
    const e = this.view.ember.power;
    const id = system as keyof typeof e.pips;
    let pips = e.pips[id] + by;
    // a tap on a full system gives its pips back
    if (wrap && pips > e.max[id]) pips = 0;
    this.order({ type: 'power', system: id, pips: Math.max(0, Math.min(e.max[id], pips)) });
  }

  private select(sel: { weapon?: string; person?: string; room?: string }): void {
    this.hoverCard.hide();
    this.selWeapon = sel.weapon ?? null;
    this.selPerson = sel.person ?? null;
    this.selRoom = sel.room ?? null;
    const target = sel.weapon ? `weapon:${sel.weapon}` : sel.room ? `room:${sel.room}` : sel.person ? 'crew' : null; // prettier-ignore
    if (target) {
      cue('select');
      this.teach.did({ type: 'select', target });
    }
  }

  private pickWeapon(id: string): void {
    if (this.hud.cardOpen) return;
    if (id === 'wing') {
      if (this.order({ type: 'wing' })) this.hud.toast(t('shipbattle.ui.wing_launched'), false);
      return;
    }
    if (!this.weaponIds().includes(id)) return;
    this.select(this.selWeapon === id ? {} : { weapon: id });
  }

  private tapEnemy(i: number): void {
    if (this.hud.cardOpen) return;
    if (!this.selWeapon) {
      this.teach.did({ type: 'select', target: 'enemy' });
      const room = this.view.enemy.rooms[i]!;
      this.hud.toast(t('shipbattle.ui.pick_weapon_first', { room: t(`shipbattle.enemy_room.${room.kind}`) }), false); // prettier-ignore
      return;
    }
    const weapon = this.selWeapon as WeaponId;
    const w = this.view.ember.weapons.find((x) => x.id === weapon)!;
    if (w.target === i || this.order({ type: 'aim', weapon, room: i })) {
      this.select({});
      // said again as the order is given: a finger has no hover to read it by
      const kind = t(`shipbattle.enemy_room.${this.view.enemy.rooms[i]!.kind}`);
      this.hud.toast(`${kind}. ${this.effectOf(i)}`, false);
    }
  }

  private send(personId: string, roomId: string): void {
    if (this.order({ type: 'move', personId, roomId })) this.select({});
  }

  private tap(x: number, y: number): void {
    const at = this.targetAt(x, y);
    this.pointerAt = { x, y };
    if (at.kind === 'person') {
      const room = this.view.ember.crew.find((p) => p.id === at.id)?.roomId;
      // with somebody picked, a tap on somebody else's room sends there
      if (this.selPerson && this.selPerson !== at.id && room) {
        const wx = this.toWorld(x, y);
        const feet = this.ember.feet(at.id);
        if (feet && Math.abs(wx.x - feet.x) > 12) return this.send(this.selPerson, room);
      }
      this.select(this.selPerson === at.id ? {} : { person: at.id });
    } else if (at.kind === 'room') {
      if (this.selPerson) this.send(this.selPerson, at.id);
      else this.select(this.selRoom === at.id ? {} : { room: at.id });
    } else this.select({});
  }

  private rightClick(x: number, y: number): void {
    if (this.selWeapon) return this.select({});
    const at = this.targetAt(x, y);
    const room = at.kind === 'room' ? at.id : at.kind === 'person' ? this.view.ember.crew.find((p) => p.id === at.id)?.roomId : null; // prettier-ignore
    if (this.selPerson && room) return this.send(this.selPerson, room);
    this.select({});
  }

  private targetAt(x: number, y: number): Target {
    const vp = this.lay.view;
    if (x < vp.x || y < vp.y || x > vp.x + vp.w || y > vp.y + vp.h)
      return { kind: 'empty', id: '' };
    const p = this.toWorld(x, y);
    const touch = this.input.activePointer.wasTouch;
    const person = this.ember.personAt(p.x, p.y, touch ? 8 / this.cam.view.zoom : 0);
    if (person) return { kind: 'person', id: person };
    const room = this.ember.roomAt(p.x, p.y);
    return room ? { kind: 'room', id: room } : { kind: 'empty', id: '' };
  }

  private enemyAt(at: Point | null): number | null {
    if (!at) return null;
    for (let i = 0; i < this.view.enemy.rooms.length; i++) {
      const b = this.enemy.roomBox(i);
      if (at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h) return i;
    }
    return null;
  }

  // --- carrying -----------------------------------------------------------------------------------------------------
  private carryStart(id: string, x: number, y: number): void {
    this.select({ person: id });
    this.carriedId = id;
    this.carryAt = { x, y };
    this.carry.start(x);
    this.carry.offer(
      this.view.ember.rooms
        .filter(
          (r) =>
            orderError(this.session.state, { type: 'move', personId: id, roomId: r.id }) === null,
        ) // prettier-ignore
        .map((r) => ({
          roomId: r.id,
          rect: this.ember.roomRect(r.id)!,
          respond: r.fire > 0 || r.breach > 0 || r.boarders > 0,
          plan: null,
          words:
            r.fire > 0 || r.breach > 0 || r.boarders > 0
              ? t('shipbattle.ui.drop.hazard')
              : t(`shipbattle.ui.drop.${r.role}`),
        })),
    );
  }

  private carryEnd(x: number, y: number): void {
    const id = this.carriedId;
    const at = this.toWorld(x, y);
    const room = this.ember.roomAt(at.x, at.y);
    this.carryStop();
    if (!id) return;
    if (room && this.view.ember.crew.find((p) => p.id === id)?.roomId !== room) this.send(id, room);
    else this.select({});
  }

  private carryStop(): void {
    this.carriedId = null;
    this.carry.clear();
    this.carried?.setVisible(false);
  }

  private hover(target: Target | null, x: number, y: number): void {
    this.pointerAt = { x, y };
    // the card of an enemy room under the pointer is the enemy's to take down
    if (this.overEnemy !== null && (!target || target.kind === 'empty')) return;
    if (!target || target.kind === 'empty' || this.selWeapon) return this.hoverCard.hide();
    const area = { x: 0, y: 0, w: this.lay.top.w, h: this.lay.ember.y + this.lay.ember.h };
    if (target.kind === 'person') {
      const p = this.view.ember.crew.find((c) => c.id === target.id);
      if (!p) return this.hoverCard.hide();
      this.hoverCard.show(
        {
          title: this.personName(p.id),
          lines: [
            t('shipbattle.ui.hover.health', { percent: Math.round(p.health * 100) }),
            ...(this.party.has(p.id) ? [t('shipbattle.ui.hover.party')] : []),
            p.down ? t('shipbattle.ui.hover.down') : p.walking ? t('shipbattle.ui.hover.walking', { room: this.roomTitle(p.roomId) }) : this.roomTitle(p.roomId), // prettier-ignore
          ],
        },
        x,
        y,
        area,
      );
      return;
    }
    const r = this.view.ember.rooms.find((v) => v.id === target.id);
    if (!r) return this.hoverCard.hide();
    this.hoverCard.show(
      {
        title: this.roomTitle(r.id),
        lines: [
          t(`shipbattle.ui.role.${r.role}`),
          t('shipbattle.ui.hover.room', { percent: Math.round(r.integrity * 100), crew: r.crewIds.length, posts: r.posts }), // prettier-ignore
        ],
      },
      x,
      y,
      area,
    );
  }

  // --- buttons and keys ----------------------------------------------------------------------------------------------
  private press(key: string): void {
    const s = this.session;
    if (key === 'pause') return this.togglePause();
    if (key === 'speed') {
      s.speed = s.speed === 1 ? 2 : 1;
    } else if (key === 'auto') {
      const events = s.setAuto(!s.auto);
      this.refresh();
      this.play(events);
      this.hud.toast(t(s.auto ? 'shipbattle.ui.auto_took' : 'shipbattle.ui.auto_back'), false);
    } else if (key === 'menu') this.menu();
    else if (key === 'breakoff') this.breakOff();
    else if (key === 'cancel') this.select({});
    else if (key === 'hold' && this.selWeapon) {
      const w = this.view.ember.weapons.find((x) => x.id === this.selWeapon)!;
      this.order({ type: 'hold', weapon: w.id, held: !w.held });
    } else if (key === 'clear' && this.selWeapon) {
      this.order({ type: 'aim', weapon: this.selWeapon as WeaponId, room: null });
    } else if (key === 'answer' && this.selRoom)
      this.order({ type: 'answer', roomId: this.selRoom });
    else if (key === 'vent' && this.selRoom) {
      const r = this.view.ember.rooms.find((x) => x.id === this.selRoom)!;
      this.order({ type: 'vent', roomId: r.id, open: !r.venting });
    }
  }

  togglePause(): void {
    const s = this.session;
    if (s.state.result !== null || this.hud.cardOpen) return;
    s.paused = !s.paused;
    cue(s.paused ? 'battle.pause' : 'battle.resume');
    announce(t(s.paused ? 'shipbattle.ui.is_paused' : 'shipbattle.ui.is_running'), 'polite', Date.now()); // prettier-ignore
    this.teach.did({ type: s.paused ? 'pause' : 'resume' });
    if (s.paused) this.save();
  }

  private menu(): void {
    const s = this.session;
    const was = s.paused;
    s.paused = true;
    const close = () => {
      this.closeMenu = null;
      this.hud.closeCard();
      s.paused = was;
    };
    this.closeMenu = close;
    const can = this.view.ember.canBreakOff;
    this.hud.openCard(
      t('shipbattle.ui.menu_title'),
      [t('shipbattle.ui.menu_body')],
      [
        { labelKey: 'shipbattle.ui.back', primary: true, onClick: close },
        {
          labelKey: s.autoPause ? 'shipbattle.ui.autopause_on' : 'shipbattle.ui.autopause_off',
          onClick: () => {
            s.autoPause = !s.autoPause;
            localStorage.setItem(AUTOPAUSE_KEY, s.autoPause ? '1' : '0');
            s.paused = was;
            this.menu();
          },
        },
        { labelKey: 'shipbattle.ui.keys', onClick: () => { close(); this.keys(); } }, // prettier-ignore
        ...(can ? [{ labelKey: 'shipbattle.ui.break_off', onClick: () => { close(); this.breakOff(); } }] : []), // prettier-ignore
      ],
    );
  }

  private keys(): void {
    this.session.paused = true;
    this.keysCard.open(0, KEYS, 'shipbattle.ui.keys');
  }

  private breakOff(): void {
    const err = orderError(this.session.state, { type: 'break_off' });
    if (err) return this.refuse(t(err));
    const was = this.session.paused;
    this.session.paused = true;
    const close = () => {
      this.hud.closeCard();
      this.session.paused = was;
    };
    this.hud.openCard(t('shipbattle.ui.break_off'), [t('shipbattle.ui.break_off_body')], [
      { labelKey: 'shipbattle.ui.break_off_yes', onClick: () => { close(); this.order({ type: 'break_off' }); } }, // prettier-ignore
      { labelKey: 'shipbattle.ui.back', primary: true, onClick: close },
    ]); // prettier-ignore
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (this.keysCard.isOpen) {
        if (key === 'Escape' || key === '?') this.keysCard.close();
        return;
      }
      if (this.hud.cardOpen) {
        if (key === 'Escape' && this.view.result === null)
          (this.closeMenu ?? (() => this.hud.closeCard()))();
        return;
      }
      if (['w', 'a', 's', 'd'].includes(key)) this.held.add(key);
      if (e.repeat) return;
      if (key === ' ') {
        e.preventDefault();
        this.togglePause();
      } else if (key >= '1' && key <= '5' && key.length === 1) {
        const id = key === '5' ? 'wing' : (EMBER_WEAPONS[Number(key) - 1]?.id ?? '');
        if (id !== 'wing' || this.session.setup.wing > 0) this.pickWeapon(id);
      } else if (POWER_KEYS[key]) this.addPip(POWER_KEYS[key], e.shiftKey ? -1 : 1);
      else if (key === 'h') this.press('hold');
      else if (key === 't') this.press('speed');
      else if (key === 'o') this.press('auto');
      else if (key === 'r') this.press('answer');
      else if (key === 'b') this.press('vent');
      else if (key === 'k') this.breakOff();
      else if (key === 'm') this.menu();
      else if (key === '?') this.keys();
      else if (key === 'n') this.nextPerson(e.shiftKey ? -1 : 1);
      else if (key === 'f' || key === 'Home') this.fitShip();
      else if (key === 'q' || key === '-' || key === 'e' || key === '+' || key === '=') {
        const dir = key === 'q' || key === '-' ? -1 : 1;
        const list = dir > 0 ? this.steps.filter((z) => z > this.cam.view.zoom * 1.01) : this.steps.filter((z) => z < this.cam.view.zoom * 0.99).reverse(); // prettier-ignore
        const vp = this.lay.view;
        if (list[0]) zoomTo(this.cam, list[0], vp.x + vp.w / 2, vp.y + vp.h / 2, this.steps);
      } else if (key === 'Escape') {
        if (this.carriedId) this.shipInput.cancel();
        else if (this.selWeapon || this.selPerson || this.selRoom) this.select({});
        else this.menu();
      }
    };
    const up = (e: KeyboardEvent) => this.held.delete(e.key.toLowerCase());
    kb.on('keydown', down);
    kb.on('keyup', up);
    const blur = () => this.held.clear();
    window.addEventListener('blur', blur);
    this.events.once('shutdown', () => {
      kb.off('keydown', down);
      kb.off('keyup', up);
      window.removeEventListener('blur', blur);
    });
  }

  private nextPerson(dir: 1 | -1): void {
    const crew = this.view.ember.crew.filter((p) => !p.down);
    if (crew.length === 0) return;
    const i = crew.findIndex((p) => p.id === this.selPerson);
    const p = crew[(i + dir + crew.length) % crew.length] ?? crew[0]!;
    this.select({ person: p.id });
    this.lookAt(p.roomId);
    announce(`${this.personName(p.id)}. ${this.roomTitle(p.roomId)}`, 'polite', Date.now(), true);
  }

  // --- the arrows' cursor over rooms (the access layer) ------------------------------------------------------------------
  private cursorItems(): { side: 'ember' | 'enemy'; id: string }[] {
    return [
      ...this.view.ember.rooms.map((r) => ({ side: 'ember' as const, id: r.id })),
      ...this.view.enemy.rooms.map((r) => ({ side: 'enemy' as const, id: String(r.index) })),
    ];
  }

  private rectOfSpot(at: { side: 'ember' | 'enemy'; id: string }): Rect {
    return at.side === 'enemy' ? this.enemy.roomBox(Number(at.id)) : (this.targetRect(`room:${at.id}`) ?? { x: 0, y: 0, w: 0, h: 0 }); // prettier-ignore
  }

  private cursorSpot(): CursorSpot | null {
    const at = this.cursorAt;
    if (!at) return null;
    const label =
      at.side === 'enemy'
        ? t(`shipbattle.enemy_room.${this.view.enemy.rooms[Number(at.id)]!.kind}`)
        : this.roomTitle(at.id);
    return { label, rect: this.rectOfSpot(at) };
  }

  private moveCursor(dx: number, dy: number): CursorSpot | null {
    if (this.hud.cardOpen) return null;
    const items = this.cursorItems();
    const from = items.find((x) => x.side === this.cursorAt?.side && x.id === this.cursorAt.id) ?? null; // prettier-ignore
    const centre = (x: (typeof items)[number]) => {
      const r = this.rectOfSpot(x);
      return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    };
    const home = this.selWeapon ? this.enemy.centre() : { x: this.lay.ember.x + this.lay.ember.w / 2, y: this.lay.ember.y + this.lay.ember.h / 2 }; // prettier-ignore
    const to = step(items, from, centre, dx, dy, home);
    if (to) {
      this.cursorAt = to;
      if (to.side === 'ember') this.lookAt(to.id);
    }
    return this.cursorSpot();
  }

  private pressCursor(): boolean {
    const at = this.cursorAt;
    if (!at) return false;
    if (at.side === 'enemy') this.tapEnemy(Number(at.id));
    else if (this.selPerson) this.send(this.selPerson, at.id);
    else this.select({ room: at.id });
    return true;
  }

  // --- what happens ------------------------------------------------------------------------------------------------
  private onTick(events: BattleEvent[]): void {
    this.refresh();
    this.play(events);
    if (this.selPerson && !this.view.ember.crew.some((p) => p.id === this.selPerson && !p.down)) {
      this.selPerson = null;
    }
  }

  private roomPoint(id: string, up = 70): Point {
    const r = this.ember.roomRect(id);
    return r ? this.project(r.x + r.w / 2, r.y + up) : { x: 0, y: 0 };
  }

  /** Show and sound what happened. */
  private play(events: readonly BattleEvent[]): void {
    if (events.length > 0) this.events.emit(BATTLE_EVENTS, events, this.view);
    for (const x of this.view.shots) {
      if (!this.shotInfo.has(x.id))
        this.shotInfo.set(x.id, { weapon: x.weapon, kind: x.kind, side: x.side, target: x.target, at: this.path(x)[x.side === 'ember' ? 'window' : 'ship'].to }); // prettier-ignore
    }
    const still = reducedMotion();
    const big = Math.max(1, this.cam.view.zoom);
    for (const e of events) {
      if (e.type === 'shot_fired') {
        const info = this.shotInfo.get(e.shot);
        const weapon = info?.weapon ?? '';
        if (e.kind === 'dawnbreaker' && e.side !== 'enemy') this.watchDawn();
        if (e.side === 'enemy') {
          cue('fire.enemy');
          cue('warn.incoming');
        } else {
          cue(e.kind === 'dawnbreaker' ? 'fire.dawnbreaker' : e.kind === 'missile' ? 'fire.missile' : 'fire.deck'); // prettier-ignore
          const at = this.muzzle(weapon);
          if (e.kind === 'dawnbreaker') {
            this.fx.burst('dawn.muzzle', () => this.muzzle(weapon), this.dawnScale * 1.7, 0, 600);
            this.hud.toast(t('shipbattle.ui.dawn_fired'), false);
          } else if (this.inView(at)) this.fx.burst('shell.flash', at, big, -0.4);
        }
      } else if (e.type === 'shot_stopped') {
        const info = this.shotInfo.get(e.shot);
        const at = info?.at ?? { x: 0, y: 0 };
        const stop = `stop.${e.by}` as Cue;
        cue(stop);
        const fx = info?.side === 'ember' ? this.far : this.fx;
        if (e.by === 'flak') fx.burst('flak.catch', at, big);
        else if (e.by === 'screen') this.enemy.flare(at.y);
        else if (e.by === 'point_defense') fx.burst('pd.kill', at, big);
        this.fx.word(t(`shipbattle.ui.stopped.${e.by}`), at, '#bfe4ff');
        this.shotInfo.delete(e.shot);
      } else if (e.type === 'shot_hit') {
        const info = this.shotInfo.get(e.shot);
        this.shotInfo.delete(e.shot);
        const hit = this.fx.hitOf(info?.weapon ?? '');
        const hard = info?.kind === 'missile' ? 1.5 : info?.kind === 'dawnbreaker' ? 2.6 : 1;
        if (e.side === 'enemy') {
          cue('hit.ember');
          this.lastHit = this.anim;
          const at = this.roomPoint(e.target);
          // over their heads, and small: a hit is seen without anybody being hidden by it
          this.fx.burst(hit, { x: at.x, y: at.y - 28 }, big * (hard > 1 ? 0.95 : 0.7));
          this.fx.burst('smoke', { x: at.x, y: at.y - 44 }, big * 0.8, 0, 120);
          this.fx.debris('chip.steel', at, Math.round(6 * hard), big);
          this.ember.knock(e.target, hard);
          if (!still) this.emberShake = Math.max(this.emberShake, 7 * hard);
        } else {
          cue('hit.enemy');
          const room = Number(e.target);
          const at = this.enemy.roomCentre(room);
          // sized to the ship it lands on
          const s = Math.max(0.6, this.enemy.scale);
          this.enemy.knock(room, hard);
          if (info?.kind === 'dawnbreaker') {
            const right = this.lay.view.x + this.lay.view.w;
            const from = (): Point => {
              const m = this.muzzle('dawnbreaker');
              return { x: Math.min(right, m.x), y: m.y };
            };
            this.fx.linger(
              from,
              () => ({ x: right, y: from().y }),
              this.dawnScale * 1.6,
              'dawn.beam',
            );
            this.far.linger({ x: this.enemy.area.x, y: at.y }, at, s * 1.6, 'dawn.beam');
            this.far.burst('dawn.hit', at, s * 1.8);
            this.far.burst('dawn.after', at, s * 1.6, 0, 600);
            this.fx.flash();
            this.holdFor = still ? 0 : HOLD_MS;
            if (!still) this.emberShake = 12;
          } else this.far.burst(hit, at, s * (hard > 1 ? 1.4 : 1.1));
          this.far.debris(this.session.setup.enemy === 'pale_cutter' ? 'chip.bone' : 'chip.shell', at, Math.round(6 * hard), s); // prettier-ignore
          // what the hit did to what that room does
          const hitRoom = this.view.enemy.rooms[room]!;
          if (!hitRoom.wrecked && (this.enemyWas[room] ?? 1) > 0.5 && hitRoom.integrity <= 0.5) this.hud.toast(t(`shipbattle.ui.halved.${hitRoom.kind}`), false); // prettier-ignore
          const def = EMBER_WEAPONS.find((d) => d.id === e.weapon);
          if (def) this.fx.word(t('shipbattle.ui.hull_hit', { n: def.hull }), { x: at.x, y: at.y - 30 }, '#ffd9a0'); // prettier-ignore
        }
      } else if (e.type === 'hazard_started') {
        cue(`hazard.${e.hazard}`);
        this.fx.word(
          t(`shipbattle.ui.trouble.${e.hazard}`),
          this.roomPoint(e.roomId, 20),
          '#ffb0a0',
        );
      } else if (e.type === 'hazard_ended') {
        cue('hazard.ended');
        this.fx.word(t(`shipbattle.ui.over.${e.hazard}`), this.roomPoint(e.roomId, 20), '#9ff0b0');
      } else if (e.type === 'room_wrecked') {
        cue('room.wrecked');
        this.ember.knock(e.roomId, 1.5);
        this.fx.word(t('shipbattle.ui.room.wrecked'), this.roomPoint(e.roomId), '#ff9a8a');
      } else if (e.type === 'enemy_room_wrecked') {
        const at = this.enemy.roomCentre(e.room);
        const { kind } = this.view.enemy.rooms[e.room]!;
        this.far.burst('dawn.after', at, Math.max(0.5, this.enemy.scale * 0.8));
        this.fx.word(t('shipbattle.ui.enemy_wrecked', { room: t(`shipbattle.enemy_room.${kind}`) }), at, '#9ff0b0'); // prettier-ignore
        this.hud.toast(t(`shipbattle.ui.out.${kind}`), false);
        this.ember.cheer();
      } else if (e.type === 'enemy_room_mended') {
        const { kind } = this.view.enemy.rooms[e.room]!;
        cue('enemy.mended');
        this.hud.toast(t(`shipbattle.ui.mended.${kind}`));
      } else if (e.type === 'crew_down') {
        cue('crew.down');
        this.hud.toast(t('shipbattle.ui.down', { name: this.personName(e.personId) }));
      } else if (e.type === 'crew_up') cue('crew.up');
      else if (e.type === 'vent') {
        cue('vent');
        const room = this.roomTitle(e.roomId);
        this.hud.toast(
          t(e.open ? 'shipbattle.ui.vent_on' : 'shipbattle.ui.vent_off', { room }),
          false,
        );
      } else if (e.type === 'wing_launched') {
        cue('wing.launch');
        this.watchWing();
      } else if (e.type === 'craft_lost') {
        cue('wing.lost');
        this.hud.toast(t('shipbattle.ui.craft_lost', { craft: e.craft }));
      } else if (e.type === 'lance_warning') {
        cue('lance.warning');
        this.hud.toast(t('shipbattle.ui.lance_warning'));
        const from = this.enemy.muzzle('guns', 0);
        this.far.burst('lance.charge', from, Math.max(1, this.enemy.scale) * 1.5, Math.PI);
      } else if (e.type === 'screen_surge') this.hud.toast(t('shipbattle.ui.screen_surge'), false);
      else if (e.type === 'retarget') this.hud.toast(t('shipbattle.ui.retarget'));
      else if (e.type === 'breaking_off')
        this.hud.toast(t('shipbattle.ui.breaking_off_now'), false);
      else if (e.type === 'ended') this.ended(e.result);
    }
  }

  // --- the end ----------------------------------------------------------------------------------------------------
  private ended(result: NonNullable<ShipBattleView['result']>): void {
    cue(`end.${result}`);
    this.save();
    this.select({});
    this.carryStop();
    let wait = 1200;
    if (result === 'won') {
      cue('enemy.killed');
      wait = this.enemy.die() + 500;
    } else if (result === 'ambush') {
      const from = this.enemy.muzzle('guns', 0);
      for (const id of this.view.ember.lanceRooms) {
        const at = this.roomPoint(id);
        const way = legs('enemy', 'deck', from, at, this.sight);
        this.far.linger(way.window.from, way.window.to, 1.4, 'lance.beam');
        this.fx.linger(way.ship.from, at, 1.4, 'lance.beam');
        this.fx.burst('hit.light', at, 2);
        this.ember.knock(id, 2);
      }
      if (!reducedMotion()) this.emberShake = 14;
      wait = 1800;
    } else if (result === 'escaped' || result === 'broke_off') {
      this.jumping = 0;
      // she is seen whole as she goes
      // whatever the view was doing, that is over
      this.back = null;
      if (!reducedMotion())
        this.glide = { from: this.cam.view, to: this.clamped(wholeView(this.geo.hull, this.lay.view)), t: 0, wait: 0, ms: 420 }; // prettier-ignore
      wait = (reducedMotion() ? JUMP_STILL_MS : JUMP_MS) + 300;
    }
    this.endAt = wait;
  }

  /** The drive takes her: the bells spool, a rift opens at her bow, and she is gone. */
  private drawJump(dt: number): void {
    const before = jumpAt(this.jumping, reducedMotion());
    this.jumping += dt;
    const m = jumpAt(this.jumping, reducedMotion());
    this.ember.layer.setPosition((m.dx * this.geo.hull.w) / 1000, 0).setVisible(m.ship);
    this.ember.spool = m.spool;
    if (m.white && !before.white) this.fx.flash();
    const key = m.rift === null ? '' : shipbattleKeys.jump(m.rift);
    if (!key || !ensureBattleTexture(this, key)) {
      this.rift.setVisible(false);
      return;
    }
    const at = this.project(this.geo.hull.bow.x + 20, this.geo.hull.bow.y);
    this.rift
      .setTexture(key)
      .setOrigin(RIFT.ax / RIFT.w, RIFT.ay / RIFT.h)
      .setPosition(Math.min(at.x, this.lay.top.w - 40), at.y)
      .setScale(Math.max(1, this.cam.view.zoom * 1.5))
      .setVisible(true);
  }

  private showResults(): void {
    const s = this.session.state;
    const view = this.view;
    const secs = Math.round(s.tick / 10);
    const name = (r: { id: string }) => this.roomTitle(r.id);
    const rooms = s.rooms
      .filter((r) => r.integrity < r.startIntegrity || r.wrecked)
      .map((r) => r.wrecked ? t('shipbattle.ui.results.wrecked', { room: name(r) }) : `${name(r)} ${Math.round(r.integrity / 10)}%`); // prettier-ignore
    const hurt = s.crew.filter((p) => p.hurt || p.health < 500).map((p) => this.personName(p.id));
    const kinds = s.enemy.rooms.filter((r) => r.integrity <= 0).map((r) => t(`shipbattle.enemy_room.${r.kind}`)); // prettier-ignore
    const none = t('shipbattle.ui.results.none');
    // nobody ordered it: the fight simply ran out
    const timed = s.tick >= MAX_TICKS && s.breakOffAt === null && s.result !== 'ambush';
    const ending = timed ? 'timed_out' : s.result;
    const lines = [
      t(`shipbattle.ui.result_line.${ending}`),
      t('shipbattle.ui.results.time', { time: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` }), // prettier-ignore
      t('shipbattle.ui.results.hull', { hull: s.hull, max: s.hullMax }),
      t('shipbattle.ui.results.enemy', { name: t(view.enemy.nameKey), hull: s.enemy.hull, max: view.enemy.hullMax, rooms: kinds.join(', ') || none }), // prettier-ignore
      t('shipbattle.ui.results.rooms', { rooms: rooms.join(', ') || none }),
      t('shipbattle.ui.results.hurt', { names: hurt.join(', ') || none }),
    ];
    this.hud.openCard(t(`shipbattle.ui.result.${ending}`), lines, [
      { labelKey: 'shipbattle.ui.continue', primary: true, onClick: () => this.finish() },
    ]);
  }

  private finish(): void {
    const handover = this.session.handover();
    if (!handover) return;
    if (this.opts.saveKey) localStorage.removeItem(this.opts.saveKey);
    // nothing more is to be kept
    this.built = false;
    this.opts.onDone(handover);
    this.hud.closeCard();
    this.hud.openCard(t('shipbattle.ui.handed_title'), [t('shipbattle.ui.handed_body')], [
      { labelKey: 'shipbattle.ui.again', primary: true, onClick: () => this.scene.restart(this.opts) }, // prettier-ignore
    ]); // prettier-ignore
  }
}

const WEAPON_ICON: Readonly<Record<WeaponId, BattleIconId>> = {
  gun_port: 'deck_guns',
  gun_star: 'deck_guns',
  missiles: 'missiles',
  dawnbreaker: 'dawnbreaker',
};

const KEYS: readonly { keys: string; labelKey: string }[] = [
  { keys: 'Space', labelKey: 'shipbattle.ui.key.pause' },
  { keys: '1 - 4', labelKey: 'shipbattle.ui.key.weapon' },
  { keys: '5', labelKey: 'shipbattle.ui.key.wing' },
  { keys: 'H', labelKey: 'shipbattle.ui.key.hold' },
  { keys: 'Z X C V', labelKey: 'shipbattle.ui.key.power' },
  { keys: 'N  Arrows  Enter', labelKey: 'shipbattle.ui.key.crew' },
  { keys: 'R  B', labelKey: 'shipbattle.ui.key.room' },
  { keys: 'T  O  K', labelKey: 'shipbattle.ui.key.clock' },
  { keys: 'W A S D  Q E  F', labelKey: 'shipbattle.ui.key.view' },
  { keys: 'M  Esc', labelKey: 'shipbattle.ui.key.back' },
];

function dashed(g: Phaser.GameObjects.Graphics, a: Point, b: Point, shift: number): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1) return;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  for (let d = shift; d < len; d += 16) {
    const e = Math.min(len, d + 9);
    g.lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * e, a.y + uy * e);
  }
}
