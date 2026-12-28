import Phaser from 'phaser';
import { gesture, lastPointerTouch } from '../ui/pointer';
import { t } from '../../i18n';
import type { Backend } from '../../services/backend';
import {
  applyAction,
  createBattle,
  describeEvent,
  getAvailableActions,
  getKnownCoverEdges,
  isExplored,
  knownEnemyCount,
  allPodsRevealed,
  getReachableTiles,
  getUnit,
  getVisibleEnemies,
  getVisibleTiles,
  interactPoi,
  evacZone,
  isOnBoard,
  isTurret,
  objectivePhase,
  previewShot,
  findPath,
  type Action,
  type ActionOption,
  type ActionType,
  type BattleState,
  type BattleUnit,
  type Pos,
  type ReachableTile,
  type ShotPreview,
} from '../../shared/battle';
import { createColonySync } from '../../services/colonySync';
import { BACKEND_KEY } from '../scenes/BootScene';
import { getBattleSpeed, setBattleSpeed, setQuality } from '../settings';
import {
  DPR,
  DPR_FORCED,
  DPR_STEPS,
  applyDpr,
  pointerXY,
  setupCamera,
  viewSize,
} from '../ui/display';
import { FONT_MONO, fontPx } from '../ui/theme';
import { NightFx } from '../story/NightFx';
import { Ambience } from './Ambience';
import { TargetReadout } from './TargetReadout';
import {
  BattleHud,
  ABILITY_ORDER,
  INTERACT_ABILITY,
  type HudModel,
  type SpeedMode,
} from './BattleHud';
import { getBattleMap } from './battleMap';
import { saveBattle, type MissionBattleContext, type SavedReport } from './battleSave';
import { AfterActionPanel } from './AfterActionPanel';
import { afterActionModel, hangarAfterModel } from './afterAction';
import {
  buildHangarBattle,
  hangarEnd,
  hangarLesson,
  hangarBark,
  HANGAR_BARKS,
  keepHangar,
  resumeHangar,
  type HangarBattleStart,
} from './hangarBattle';
import { forHand } from '../opening/director';
import { HANGAR_DECK, HANGAR_SITES } from '../../data/maps/hangar_deck';
import {
  battleResultFrom,
  buildMissionBattle,
  holdNight,
  buildMissionMap,
  debriefOf,
  enemyNameKey,
  intelMarksOf,
  killsFromLog,
  liveMarks,
  type IntelMarks,
} from './missionBattle';
import { groundWarSprites } from './groundWar';
import {
  callAfterLines,
  callMarks,
  callNotes,
  leftByLeaving,
  peopleOut,
  callOpening,
  courierNow,
  callPieces,
  revealLine,
} from './callBattle';
import { LeaveAsk } from './leaveAsk';
import { callOf } from '../../shared/calls';
import type { Call } from '../../shared/colony/types';
import { queueReport } from './missionHandoff';
import type { ColonyState } from '../../shared/colony';
import { EventPlayer } from './EventPlayer';
import {
  EMPTY_OVERLAY,
  IsoRenderer,
  standHeight,
  type BoardRoom,
  type OverlayModel,
  type PoiMarker,
  type SiteSprite,
  type ZoomLevel,
} from './IsoRenderer';
import { Minimap } from './Minimap';
import { FirstSighting, openingFrame, type FramePoint } from './openingFrame';
import { HULL_BOX, PLOUGH_CORE, isPlough } from './ploughRig';
import { LandmarkIntro, edgeMarker, ploughBearing } from './landmark';
import { knownLandmarks } from '../../shared/battle/plough';
import { getAbility } from '../../data/abilities';
import { soldierArt } from '../soldiers/artSource';
import { battleFxArt } from './fxArtSource';
import { AbilityFx } from './AbilityFx';
import { abilityBarModel, abilityTiles, aimOf, reasonOf, slotForKey } from './abilityBar';
import type { BarSlot } from './abilityBar';
import { areaTiles, previewDecal } from './battleFxModel';
import type { Decal } from './battleFxModel';
import { defenseMinMinutes } from '../../shared/aegis';
import { MIN_BATTLE_MINUTES } from '../../data/missions/balance';
import { stepRotation, zoomScale, type Rotation } from './iso';
import { motionCounter, reducedMotion } from '../motion';
import { mute } from '../access/model';
import { setCursor, type BoardCursor, type CursorSpot } from '../access/cursor';
import { announce } from '../access/announce';

/** How often a mission battle tells the server the player is here (well inside the 30-minute online window). */
const HEARTBEAT_MS = 4 * 60_000;

/** A battle fought for a colony mission (M3c): what it was built from, and the colony as it was at the start. */
export interface MissionBattleStart {
  context: MissionBattleContext;
  /** The colony when the battle started: the after-action report is worked out against it. */
  colony: ColonyState;
  /** The battle in progress, when it is being resumed. */
  saved?: BattleState;
  /** The colony clock's minute now (the server's, read when the battle ends and not when it started). */
  now: () => number;
}

export interface BattleSceneData {
  seed?: number;
  saved?: BattleState;
  mission?: MissionBattleStart;
  /** M4k: the hangar deck of the opening. */
  hangar?: HangarBattleStart;
  /** What stands round its deck. */
  room?: BoardRoom;
}

type AbilityType = Exclude<ActionType, 'endTurn'>;
type Mode = 'move' | 'dash' | 'shoot' | 'useItem' | 'revive' | 'ability' | null;

type Pending =
  | { kind: 'move' | 'dash'; to: Pos; path: Pos[]; ap: number }
  | { kind: 'shoot' | 'useItem' | 'revive'; targetId: string }
  | { kind: 'ability'; abilityId: string; targetId?: string; to?: Pos }
  | { kind: 'overwatch' | 'hunker' | 'reload' | 'interact' | 'evac'; poiId?: string };

/** Two-finger pinch: finger distance ratio past which the zoom level flips (once per gesture). */
const PINCH_IN = 1.25;
const PINCH_OUT = 0.8;
const DRAG_THRESHOLD = 10;

const samePos = (a: Pos | null | undefined, b: Pos | null | undefined) =>
  !!a && !!b && a.x === b.x && a.y === b.y;

/** The playable M1 battle: isometric board, HUD, input state machine and event playback. */
export class BattleScene extends Phaser.Scene {
  private state!: BattleState;
  private visible: boolean[][] = [];
  private minimap!: Minimap;
  private mapShown = true;
  private iso!: IsoRenderer;
  private hud!: BattleHud;
  private player!: EventPlayer;
  private backend: Backend | null = null;
  private zone!: Phaser.GameObjects.Zone;
  private ambience!: Ambience;
  private readout!: TargetReadout;

  private selectedId: string | null = null;
  private inspectId: string | null = null;
  private hoverUnitId: string | null = null;
  private hoverTile: Pos | null = null;
  private mode: Mode = null;
  private pending: Pending | null = null;
  /** The ability whose slot is lit while the player aims it. */
  private activeAbility: string | null = null;
  private fx: AbilityFx | null = null;
  private tilesCache: { state: BattleState; key: string; tiles: Pos[] } | null = null;
  private busy = false;
  private enemyPhase = false;
  private rotation: Rotation = 0;
  private logLines: string[] = [];
  private logOpen = false;
  private alive = true;
  private startData: BattleSceneData = {};
  /** Mission battles: the intel marks, the first state (kills are counted by replaying from it) and the report. */
  private mission: MissionBattleStart | null = null;
  private hangar: HangarBattleStart | null = null;
  private lesson = '';
  private said = '';
  private saidFor?: Phaser.Time.TimerEvent;
  /** Where the survivors' camp stands (where the first waited at the start): a Kindling recovery. */
  private camp: Pos | null = null;
  /**
   * The time (ms) a Cinder drop's pods began to fall (M4e): `Infinity` from the opening of a drop battle until its
   * first frame, whose time it takes (the scene's clock is not running yet in `create`).
   */
  private dropIntroAt: number | null = null;
  private night: NightFx | null = null;
  private marks: IntelMarks | null = null;
  private initial: BattleState | null = null;
  private debriefPanel!: AfterActionPanel;
  private reported = false;
  /** M4g: the opening look at a landmark, its marker at the screen's edge, and the one framing of a first sighting. */
  private intro: LandmarkIntro | null = null;
  private edge: { g: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text } | null = null;
  private sighting = new FirstSighting();

  private dragStart: { x: number; y: number } | null = null;
  private dragging = false;
  private pinchStartDist = 0;
  private pinching = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('Battle');
  }

  init(data: BattleSceneData): void {
    this.night = null;
    this.startData = data ?? {};
    this.mission = this.startData.mission ?? null;
    this.hangar = this.startData.hangar ?? null;
    this.lesson = '';
    this.said = '';
    this.marks = null;
    this.initial = null;
    this.reported = false;
    this.intro = null;
    this.edge = null;
    this.sighting = new FirstSighting();
    this.hexAfter = null;
    this.reportToKeep = null;
    this.leaveAsk = null;
    this.saving = Promise.resolve();
    this.selectedId = null;
    this.inspectId = null;
    this.hoverUnitId = null;
    this.hoverTile = null;
    this.mode = null;
    this.pending = null;
    this.activeAbility = null;
    this.fx = null;
    this.tilesCache = null;
    this.busy = false;
    this.enemyPhase = false;
    this.rotation = 0;
    this.logLines = [];
    this.alive = true;
    this.dragStart = null;
    this.dragging = false;
    this.pinchStartDist = 0;
    this.pinching = false;
  }

  // ------------------------------------------------------------------ setup

  create(): void {
    setupCamera(this);
    this.backend = (this.registry.get(BACKEND_KEY) as Backend | undefined) ?? null;
    this.logOpen = viewSize(this).w >= 900;

    const seedParam = Number(new URLSearchParams(location.search).get('seed'));
    const seed =
      this.startData.seed ??
      (Number.isFinite(seedParam) && seedParam > 0 ? seedParam : this.randomSeed());
    const mission = this.mission;
    const night = !!mission && holdNight(mission.colony, mission.context.spec);
    const map = this.hangar
      ? HANGAR_DECK
      : mission
        ? buildMissionMap(mission.context.spec, night)
        : getBattleMap();
    // A save from another map (the default skirmish vs a generated one) cannot be resumed here.
    const savedState = mission ? mission.saved : this.startData.saved;
    const saved = savedState?.mapId === map.id ? savedState : undefined;
    this.startData = { ...this.startData, saved };
    if (mission) {
      this.initial = buildMissionBattle(mission.context.spec, mission.context.names);
      this.marks = intelMarksOf(mission.context.spec, this.initial);
    }
    if (this.hangar) this.initial = buildHangarBattle(this.hangar, HANGAR_DECK);
    this.camp = (this.initial ?? saved)?.survivors?.[0]?.pos ?? null;
    this.dropIntroAt =
      mission?.context.spec.drop === true && !saved && !reducedMotion() ? Infinity : null;
    this.state = saved ?? this.initial ?? createBattle({ seed, map });
    if (this.hangar) {
      this.state = resumeHangar(localStorage, this.hangar.slot, this.state, this.hangar.seed);
    }
    this.visible = getVisibleTiles(this.state);

    this.iso = new IsoRenderer(this);
    this.iso.buildings = map.buildings ?? [];
    this.iso.room = this.startData.room ?? null;
    this.ambience = new Ambience(this);
    this.readout = new TargetReadout(this);
    this.zone = this.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(-5000).setInteractive();
    mute(this.zone);
    this.hud = new BattleHud(this, {
      onBack: () => this.goBack(),
      onRotate: () => this.rotate(1),
      onZoom: () => this.toggleZoom(),
      onMap: () => this.toggleMap(),
      onLog: () => this.toggleLog(),
      onSpeed: () => this.cycleSpeed(),
      onNext: () => this.selectNext(),
      onAction: (type) => this.pressAction(type),
      onDisabledAction: (key) => this.hud.toast(t(key)),
      onAbility: (i) => this.pressAbility(i),
      onConfirm: () => void this.confirm(),
      onCancel: () => this.cancel(),
      onEndTurn: () => void this.endTurn(),
      onPlayAgain: () => this.scene.restart({ seed: this.randomSeed() }),
      onResultBack: () => this.scene.start('Title'),
    });
    this.debriefPanel = new AfterActionPanel(this, () => this.leaveToColony());
    this.player = new EventPlayer(this, this.iso, {
      speed: () => this.speed,
      reduceMotion: () => reducedMotion(),
      log: (line) => this.pushLog(line),
      banner: (text) => this.hud.banner(text, reducedMotion()),
      contact: (podId) => this.callContact(podId),
      notice: (text) => this.hud.toast(text, 3200),
      alive: () => this.alive,
      fx: () => this.fx,
    });

    this.minimap = new Minimap(this, {
      onJump: (gx, gy) => {
        this.iso.panTo(this.iso.worldOfTile(gx, gy));
        this.refresh();
      },
    });
    if (this.startData.room) this.minimap.colours = this.startData.room.map;
    this.readout.setAvoid(() => {
      const m = this.minimap.rect();
      return m ? [...this.hud.avoidRects(), m] : this.hud.avoidRects();
    });
    this.hud.setLogOpen(this.logOpen);
    this.hud.setInteractEnabled(!!interactPoi(this.state) || !!this.state.hardLight);
    this.hud.setBarEnabled(
      this.state.units.some((u) => u.team === 'player' && (u.abilities?.length ?? 0) > 0),
    );
    if (night && NightFx.available(this)) this.night = new NightFx(this);
    const call = mission?.context.spec.call;
    if (call) this.iso.unitMarks = callMarks(this.state, call);
    this.iso.build(this.state, this.visible);
    soldierArt.load(this, DPR);
    battleFxArt.load(this, DPR);
    this.fx = new AbilityFx(this, this.iso, {
      speed: () => this.speed,
      reduceMotion: () => reducedMotion(),
    });
    this.layout();
    this.bindInput();
    this.scale.on('resize', this.layout, this);
    // Leaving the page mid-battle keeps the battle exactly where it is (no re-playing a turn for a better roll).
    const keep = (): void => {
      if (document.visibilityState !== 'hidden') return;
      void this.autosave();
    };
    document.addEventListener('visibilitychange', keep);
    window.addEventListener('pagehide', this.saveNow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.alive = false;
      this.startData.room?.close(this);
      document.removeEventListener('visibilitychange', keep);
      window.removeEventListener('pagehide', this.saveNow);
      this.scale.off('resize', this.layout, this);
      if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__battle;
    });

    this.startHeartbeat();
    this.pushLog(t('battle.log.turn_player', { turn: this.state.turn }));
    this.logIntel();
    if (!this.startData.saved) void this.autosave();
    // Phones start zoomed in on the squad: a tile is only ~35 px wide when the whole board fits.
    // Big boards always start close, centred on the landing zone; so do phones.
    const big = Math.max(this.state.grid.width, this.state.grid.height) > 14;
    if (big || viewSize(this).w < 600) this.iso.setZoom(2);
    this.mapShown = true;
    this.selectFirst();
    this.hud.banner(t('battle.log.turn_player', { turn: this.state.turn }), reducedMotion());
    this.refresh();
    this.frameFirstSighting();
    this.startCall();
    this.startIntro();
    if (import.meta.env.DEV) this.installDebugHook();
  }

  /** The guest's name in a call's battle, or null. */
  private guestName(): string | null {
    const spec = this.mission?.context.spec;
    const id = spec?.call?.guest;
    return id === undefined ? null : (this.mission!.context.names[id] ?? null);
  }

  private callOf(): Call | undefined {
    const m = this.mission;
    if (!m?.context.spec.call) return undefined;
    const sent = m.colony.missions.find((x) => x.id === m.context.missionId);
    return sent ? callOf(m.colony, sent) : undefined;
  }

  /** M4k: what a pod's appearance says in a call's battle: a second wave, or what a false call was. */
  private callContact(podId: string): string | null {
    const call = this.mission?.context.spec.call;
    if (!call) return null;
    let line: string | null = null;
    if (podId === 'wave') line = t('battle.call.wave_here');
    else if (!this.state.pods.some((p) => p.active)) line = revealLine(this.callOf());
    if (line) this.pushLog(line);
    return line;
  }

  /** M4k: the twist said once at the start, and two groups of a scattered squad in one view if they fit. */
  private startCall(): void {
    const call = this.mission?.context.spec.call;
    if (!call) return;
    const line = callOpening(call, {
      guestName: this.guestName(),
      odds: this.callOf()?.trapOdds ?? null,
      wave: this.state.wave?.turn ?? null,
    });
    this.pushLog(line);
    if (this.state.actionLog.length > 0) return;
    this.hud.toast(line, 5200);
    if (call.twist === 'scattered') this.frameGroups();
  }

  /**
   * M4k: both groups of a scattered squad in one view, at the closest zoom that holds them. Too far apart for the
   * widest: the camera stays put and the arrow at the edge points to the others.
   */
  private frameGroups(): void {
    const at = this.state.units
      .filter((u) => u.team === 'player' && u.status === 'active')
      .map((u) => this.iso.worldOfTile(u.pos.x + 0.5, u.pos.y + 0.5));
    if (at.length === 0) return;
    const xs = at.map((p) => p.x);
    const ys = at.map((p) => p.y);
    const span = { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    const perLevel = this.iso.scale / this.iso.zoomLevel;
    const area = this.hud.boardArea;
    // a figure and its health bar take room round the point it stands on
    const level = ([2, 1] as const).find(
      (k) => span.w * perLevel * k <= area.w - 56 && span.h * perLevel * k <= area.h - 100,
    );
    if (level === undefined) return;
    this.iso.setZoom(level, {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    });
    this.refresh();
  }

  /**
   * M4k: what the arrow at the screen's edge points to in a call's battle: the way out with no dropship, or the other
   * group of a squad that came down scattered.
   */
  private callBearing(): { pos: Pos; key: string; dist: number } | null {
    const call = this.mission?.context.spec.call;
    const from = this.selected()?.pos;
    if (!call || !from || this.state.phase !== 'player') return null;
    const gap = (p: Pos): number => Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y));
    // The courier is tracked: the arrow gives it something to chase.
    const courier = courierNow(this.state);
    if (courier && !(call.twist === 'scattered' && this.state.turn <= 2)) {
      return { pos: courier.pos, key: 'battle.call.edge_courier', dist: gap(courier.pos) };
    }
    if (call.twist === 'no_dropship') {
      const way = this.state.pois?.find((p) => p.tag === 'extraction');
      return way ? { pos: way.pos, key: 'battle.call.edge_out', dist: gap(way.pos) } : null;
    }
    if (call.twist !== 'scattered' || this.state.turn > 3) return null;
    const far = this.state.units
      .filter((u) => u.team === 'player' && u.status === 'active')
      .sort((a, b) => gap(b.pos) - gap(a.pos))[0];
    return far && gap(far.pos) >= 8
      ? { pos: far.pos, key: 'battle.call.edge_group', dist: gap(far.pos) }
      : null;
  }

  /**
   * The Plough (M4g), the first time the squad really sees it: one view with both, at the zoom the player chose (or
   * the closest that fits), never turning the board. Too far apart: the camera stays put. Never again after that.
   */
  private frameFirstSighting(): void {
    const parts = this.state.units.filter((u) => isPlough(u) && u.status !== 'dead');
    const squad = this.state.units.filter((u) => u.team === 'player' && u.status === 'active');
    const seen = (p: Pos): boolean => this.visible[p.y]?.[p.x] ?? false;
    const point = (p: Pos, half: number, up: number): FramePoint => ({
      gx: p.x + 0.5,
      gy: p.y + 0.5,
      half,
      up,
      down: 16,
    });
    const sighted = squad.length > 0 && parts.some((u) => seen(u.pos));
    const frame = this.sighting.take(sighted, (levels) => {
      const boss = parts
        .filter((u) => u.defId === PLOUGH_CORE || seen(u.pos))
        .map((u) =>
          u.defId === PLOUGH_CORE
            ? point(u.pos, HULL_BOX.half + 16, HULL_BOX.top + 30)
            : point(u.pos, 28, 90),
        );
      return openingFrame(
        [...squad.map((u) => point(u.pos, 24, 90)), ...boss],
        this.hud.boardArea,
        this.hudCorner(),
        { w: this.state.grid.width, h: this.state.grid.height },
        (level) => zoomScale(level, DPR),
        this.rotation,
        levels,
      );
    });
    if (!frame) return;
    this.iso.setZoom(frame.level, frame.view);
    this.refresh();
  }

  /** A battle that has not begun yet, against a landmark: over to it and back, so the squad knows what is coming. */
  private startIntro(): void {
    if (this.state.actionLog.length > 0 || this.iso.wholeBoard) return;
    const target = this.introTarget();
    if (!target) return;
    this.intro = new LandmarkIntro({
      home: this.iso.getView(),
      target,
      reduceMotion: reducedMotion(),
      panTo: (p) => {
        this.iso.panTo(p);
        this.updateMinimap();
      },
      animate: (ms, step, done) => motionCounter(this, ms, step, done, 'Sine.easeInOut'),
      wait: (ms, done) => {
        const timer = this.time.delayedCall(ms, done);
        return () => timer.remove();
      },
    });
    this.intro.start();
  }

  /**
   * What the camera goes to look at before the first turn: a landmark, or in the opening the hole being cut in the
   * hangar's door where the screen does not already show it.
   */
  private introTarget(): { x: number; y: number } | null {
    if (this.hangar) {
      const { x0, x1, y } = HANGAR_SITES.hole;
      const door = this.iso.toWorld((x0 + x1 + 1) / 2, y + 0.5, 0);
      return this.iso.isInView(door, 24) ? null : door;
    }
    const mark = knownLandmarks(this.state)[0];
    if (!mark) return null;
    const at = this.iso.toWorld(mark.pos.x + 0.5, mark.pos.y + 0.5, 0);
    return { x: at.x, y: at.y - HULL_BOX.bottom };
  }

  /** The marker at the screen's edge while a landmark is out of view: which way, and how far. */
  private drawEdgeMarker(): void {
    const plough = ploughBearing(this.state);
    const bearing = plough
      ? { pos: plough.pos, dist: plough.dist, key: 'battle.plough.edge' }
      : this.callBearing();
    let mark: ReturnType<typeof edgeMarker> = null;
    if (bearing && !this.hud.resultShown && !this.debriefPanel.shown) {
      const z = standHeight(this.state.grid.tiles[bearing.pos.y]?.[bearing.pos.x] ?? 'open');
      const at = this.iso.toCanvas(bearing.pos.x + 0.5, bearing.pos.y + 0.5, z);
      mark = edgeMarker(
        this.hud.boardArea,
        // the hull, not the ground under it
        { x: at.x, y: at.y - (plough ? 90 : 20) * this.iso.scale },
        34,
        [...this.hudCorner(), ...this.hud.avoidRects()],
      );
    }
    if (!mark || !bearing) {
      this.edge?.g.setVisible(false);
      this.edge?.text.setVisible(false);
      return;
    }
    this.edge ??= {
      g: this.add.graphics().setDepth(890),
      text: this.add
        .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(11), color: '#bdf4ee' })
        .setOrigin(0.5)
        .setResolution(Math.max(2, DPR * 1.5))
        .setStroke('#05101a', 4)
        .setDepth(891),
    };
    const { g, text } = this.edge;
    const { x, y, angle } = mark;
    const tip = (a: number, r: number): [number, number] => [
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
    ];
    g.clear().setVisible(true);
    g.fillStyle(0x07181b, 0.92).fillCircle(x, y, 13);
    g.lineStyle(2, 0x7ff0e2, 1).strokeCircle(x, y, 13);
    g.fillStyle(0x7ff0e2, 1).fillTriangle(
      ...tip(angle, 21),
      ...tip(angle + 2.5, 9),
      ...tip(angle - 2.5, 9),
    );
    text.setText(t(bearing.key, { count: bearing.dist })).setVisible(true);
    const area = this.hud.boardArea;
    const half = text.width / 2 + 2;
    text.setPosition(
      Phaser.Math.Clamp(x, area.x + half, area.x + area.w - half),
      y + (y > area.y + area.h - 46 ? -24 : 24),
    );
  }

  /** The HUD's line naming the landmark: how far, which way, and what is left of its legs. */
  private landmarkLine(): string | null {
    // M4k: what a call's twist asks for, on the line under the header (the header is one line and cuts off).
    const call = this.mission?.context.spec.call;
    if (call) {
      const notes = callNotes(this.state, call, this.guestName());
      return notes.length > 0 ? notes.join('\n') : null;
    }
    const b = ploughBearing(this.state);
    if (!b) return null;
    return t(b.shielded ? 'battle.plough.line_shielded' : 'battle.plough.line_exposed', {
      count: b.dist,
      dir: t(`battle.dir.${b.dir}`),
      down: b.down,
      need: b.need,
    });
  }

  /** The camera buttons and the minimap, over the board's top-left corner. */
  private hudCorner(): { x: number; y: number; w: number; h: number }[] {
    const map = this.minimap.rect();
    return map ? [...this.hud.cameraRects(), map] : this.hud.cameraRects();
  }

  private readonly saveNow = (): void => void this.autosave();

  private randomSeed(): number {
    return (Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0;
  }

  private get speed(): SpeedMode {
    return getBattleSpeed();
  }

  private layout(): void {
    const { w, h } = viewSize(this);
    const area = this.hud.layout(w, h);
    this.iso.setBackdrop(w, h);
    this.ambience.resize(w, h);
    this.night?.layout(w, h);
    this.zone.setPosition(0, 0).setSize(w, h);
    this.zone.input?.hitArea.setTo(0, 0, w, h);
    this.iso.setArea(area.x, area.y, area.w, area.h);
    this.readout.setBounds(area.x, area.y, area.w, area.h);
    this.debriefPanel.layout(w, h);
    this.refresh();
  }

  /**
   * The arrow keys (M4h): a cursor over the tiles, one grid step at a time (up is up and to the right on screen, and so
   * on round). Enter does what a tap on that tile would, and a second Enter confirms.
   */
  private keyCursor(): BoardCursor {
    let at: Pos | null = null;
    /** Enter has been used on this spot: the next one confirms what it set up. */
    let used = false;
    const live = (): boolean =>
      !this.busy &&
      !this.hud.resultShown &&
      !this.debriefPanel.shown &&
      !this.leaveAsk?.shown &&
      this.state.phase === 'player';
    const unitOn = (p: Pos): BattleUnit | undefined => {
      const seen = new Set(getVisibleEnemies(this.state).map((e) => e.id));
      return this.state.units.find(
        (u) => u.status !== 'dead' && samePos(u.pos, p) && (u.team === 'player' || seen.has(u.id)),
      );
    };
    const screen = (x: number, y: number) =>
      this.iso.toCanvas(x + 0.5, y + 0.5, standHeight(this.state.grid.tiles[y]?.[x] ?? 'open'));
    const describe = (p: Pos): string => {
      const u = unitOn(p);
      const where = { x: p.x + 1, y: p.y + 1 };
      if (u) {
        const name = u.team === 'player' ? (u.callsign ?? t(u.nameKey)) : t(u.nameKey);
        const vars = { ...where, name, hp: u.hp, max: u.maxHp };
        return t(u.team === 'player' ? 'ui.access.tile_ally' : 'ui.access.tile_enemy', vars);
      }
      const reach = this.reachable().some((r) => r.x === p.x && r.y === p.y);
      return t(reach ? 'ui.access.tile_reach' : 'ui.access.tile', where);
    };
    const spot = (): CursorSpot | null => {
      if (!at) return null;
      const p = screen(at.x, at.y);
      const s = 22 * this.iso.scale;
      return { label: describe(at), rect: { x: p.x - s, y: p.y - s / 2, w: s * 2, h: s } };
    };
    return {
      move: (dx, dy) => {
        if (!live()) return null;
        this.intro?.skip();
        this.hud.closeTrays();
        const from = at ?? this.selected()?.pos;
        if (!from) return null;
        if (at) {
          // the neighbour whose place on screen is that quarter round from the arrow (whatever the board's turn)
          const here = screen(from.x, from.y);
          const want = { x: dx !== 0 ? dx : -dy, y: dy !== 0 ? dy : dx };
          const next = [
            { x: from.x + 1, y: from.y },
            { x: from.x - 1, y: from.y },
            { x: from.x, y: from.y + 1 },
            { x: from.x, y: from.y - 1 },
          ].find((n) => {
            const p = screen(n.x, n.y);
            return Math.sign(p.x - here.x) === want.x && Math.sign(p.y - here.y) === want.y;
          });
          if (next && this.state.grid.tiles[next.y]?.[next.x] !== undefined) at = next;
        } else at = { x: from.x, y: from.y };
        used = false;
        const p = screen(at.x, at.y);
        const area = this.hud.boardArea;
        const inside =
          p.x > area.x + 30 &&
          p.x < area.x + area.w - 30 &&
          p.y > area.y + 30 &&
          p.y < area.y + area.h - 30;
        if (!inside && !this.iso.wholeBoard) {
          this.iso.panTo(this.iso.worldOfTile(at.x + 0.5, at.y + 0.5));
          this.refresh();
        }
        this.setHover(at, unitOn(at)?.id ?? null);
        return spot();
      },
      press: () => {
        if (!at || !live()) return false;
        if (used && this.pending) void this.confirm();
        else {
          this.hud.disarmEndTurn();
          const u = unitOn(at);
          if (u) this.tapUnit(u);
          else this.tapTile(at);
          used = true;
        }
        return true;
      },
      spot,
      clear: () => {
        if (at) this.setHover(null, null);
        at = null;
        used = false;
      },
    };
  }

  private bindInput(): void {
    setCursor(this, this.keyCursor());
    const kb = this.input.keyboard;
    if (kb) {
      kb.addCapture('SPACE'); // Tab is the browser's: it moves the focus (M4h)
      this.keys = kb.addKeys('W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;
      kb.on('keydown', (e: KeyboardEvent) => this.onKey(e));
      kb.on('keyup', (e: KeyboardEvent) => {
        if (e.code !== 'Space') return;
        this.hud.holdCancel();
        this.hud.tapEndTurn();
      });
    }
    this.input.addPointer(1); // second touch pointer for pinch-to-zoom
    // A tap ends the opening look and is spent on that (this runs after the board's own pointerdown).
    this.input.on('pointerdown', () => {
      if (this.intro?.skip()) this.dragStart = null;
    });
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.twoFingersDown()) {
        this.startPinch();
        return;
      }
      // a tap on the board shuts an open tray and is spent on that
      if (this.hud.closeTrays()) {
        this.dragStart = null;
        return;
      }
      this.dragStart = pointerXY(p);
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onPointerUp(p));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.intro?.skip();
      if (this.hud.resultShown || this.debriefPanel.shown) return;
      if (dy < 0 && this.iso.zoomLevel < 3) this.setZoom((this.iso.zoomLevel + 1) as ZoomLevel);
      else if (dy > 0 && this.iso.zoomLevel > 1)
        this.setZoom((this.iso.zoomLevel - 1) as ZoomLevel);
    });
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat && e.code !== 'KeyN') return;
    if (this.intro?.skip() && e.code === 'Escape') return;
    if (this.debriefPanel.shown) {
      if (e.code === 'Escape' || e.code === 'Enter') this.leaveToColony();
      return;
    }
    if (this.leaveAsk?.shown) {
      if (e.code === 'Escape') this.leaveAsk.keep();
      return;
    }
    if (this.hud.resultShown) {
      if (e.code === 'Escape') this.scene.start('Title');
      return;
    }
    switch (e.code) {
      case 'Escape':
        if (this.hud.closeTrays()) return;
        if (
          this.pending ||
          this.mode === 'shoot' ||
          this.mode === 'useItem' ||
          this.mode === 'revive' ||
          this.mode === 'ability'
        )
          this.cancel();
        else this.goBack();
        return;
      case 'KeyQ':
        this.rotate(-1);
        return;
      case 'KeyE':
        this.rotate(1);
        return;
      case 'KeyZ':
        this.toggleZoom();
        return;
      case 'KeyL':
        this.toggleLog();
        return;
      case 'KeyN':
        this.selectNext();
        return;
      case 'Space':
        if (!e.repeat) this.hud.holdStart();
        return;
      case 'Enter':
      case 'NumpadEnter':
        void this.confirm();
        return;
      default:
        break;
    }
    if (e.shiftKey && slotForKey(e.code) >= 0) {
      this.pressAbility(slotForKey(e.code));
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) {
      const n = Number(digit[1]);
      const type = ABILITY_ORDER[n - 1];
      if (type) this.pressAction(type);
    }
    // 9 is Evac and 0 is the mission's own action (hack), as printed on the buttons.
    if (e.code === 'Digit0' || e.code === 'Numpad0') this.pressAction(INTERACT_ABILITY);
  }

  // Automatic quality fallback: sample FPS for ~3 s; under 28 fps step the backing-store scale down
  // (2 -> 1.5 -> 1), drop ambience, remember the choice, and sample again at the new level.
  private qSince = 0;
  private qFrames = 0;
  private qDone = DPR_FORCED || new URLSearchParams(location.search).get('autoquality') === '0';

  private sampleQuality(time: number): void {
    if (this.qDone) return;
    if (document.hidden) {
      this.qSince = 0;
      return;
    }
    if (this.qSince === 0) {
      this.qSince = time;
      this.qFrames = 0;
      return;
    }
    this.qFrames++;
    const dt = time - this.qSince;
    if (dt < 3000) return;
    const fps = (this.qFrames * 1000) / dt;
    this.qSince = 0;
    if (fps >= 28) {
      this.qDone = true;
      return;
    }
    const lower = DPR_STEPS.find((s) => s < DPR - 0.01);
    this.ambience.disable();
    if (lower === undefined) {
      setQuality({ dpr: DPR, ambience: false });
      this.qDone = true;
      return;
    }
    applyDpr(this.game, lower);
    setQuality({ dpr: lower, ambience: false });
  }

  update(time: number): void {
    if (this.dropIntroAt === Infinity) {
      this.dropIntroAt = time;
      this.iso.setSite(this.siteSprites());
    }
    this.iso.update(time);
    this.ambience.update(time);
    this.night?.update(time);
    this.sampleQuality(time);
    this.readout.update(this.iso);
    this.hud.tick(this.time.now);
    this.updateMinimap(false);
    this.drawEdgeMarker();
    if (!this.iso.wholeBoard && this.keys) {
      const k = this.keys;
      const dx = (k.A?.isDown ? 1 : 0) - (k.D?.isDown ? 1 : 0);
      const dy = (k.W?.isDown ? 1 : 0) - (k.S?.isDown ? 1 : 0);
      if (dx || dy) this.iso.panBy(dx * 8, dy * 8);
    }
  }

  // ------------------------------------------------------------------ pointer

  private twoFingersDown(): boolean {
    return this.input.pointer1.isDown && this.input.pointer2.isDown;
  }

  private fingerDistance(): number {
    const { pointer1: a, pointer2: b } = this.input;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** A second finger landed: cancel any one-finger drag/tap and start tracking the pinch. */
  private startPinch(): void {
    this.pinching = true;
    this.dragStart = null;
    this.dragging = false;
    this.pinchStartDist = Math.max(1, this.fingerDistance());
  }

  /** Threshold-based pinch: spreading zooms in, pinching zooms out, once per gesture. */
  private updatePinch(): void {
    if (!this.pinching || this.pinchStartDist <= 0 || this.hud.resultShown) return;
    const ratio = this.fingerDistance() / this.pinchStartDist;
    if (ratio > PINCH_IN || ratio < PINCH_OUT) {
      const level = Phaser.Math.Clamp(
        this.iso.zoomLevel + (ratio > PINCH_IN ? 1 : -1),
        1,
        3,
      ) as ZoomLevel;
      if (this.iso.zoomLevel !== level) this.setZoom(level);
      this.pinchStartDist = 0; // done until the fingers lift and land again
    }
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (this.pinching) {
      this.updatePinch();
      return;
    }
    const pos = pointerXY(p);
    if (this.dragStart && p.isDown) {
      const dx = pos.x - this.dragStart.x;
      const dy = pos.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD) this.dragging = true;
      if (this.dragging) {
        this.iso.panBy((p.x - p.prevPosition.x) / DPR, (p.y - p.prevPosition.y) / DPR);
      }
      return;
    }
    // Hover (mouse only): same detail as tap-select.
    if (p.wasTouch || this.busy || this.hud.resultShown) return;
    const over = this.input.hitTestPointer(p);
    const onMap = over.includes(this.zone) || over.length === 0;
    if (!onMap) {
      this.setHover(null, null);
      return;
    }
    const unit = this.iso.unitAtCanvas(pos.x, pos.y);
    this.setHover(this.iso.tileAtCanvas(pos.x, pos.y), unit?.unitId ?? null);
  }

  private setHover(tile: Pos | null, unitId: string | null): void {
    if (samePos(tile, this.hoverTile) && unitId === this.hoverUnitId) return;
    this.hoverTile = tile;
    this.hoverUnitId = unitId;
    this.refresh();
  }

  private onPointerUp(p: Phaser.Input.Pointer): void {
    if (this.pinching) {
      // The gesture ends only when all fingers are up; a leftover finger must not pan or tap.
      if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.pinching = false;
      this.dragStart = null;
      this.dragging = false;
      return;
    }
    const started = this.dragStart;
    const wasDrag = this.dragging;
    this.dragStart = null;
    this.dragging = false;
    if (!started || wasDrag || this.busy || this.hud.resultShown) return;
    const at = pointerXY(p);
    this.tap(at.x, at.y);
  }

  /** A tap or click on the board at canvas coordinates. */
  private tap(x: number, y: number): void {
    this.hud.disarmEndTurn();
    // Placing a tile-aimed ability: the tile under the finger counts, not the soldier standing near it.
    if (
      this.mode === 'ability' &&
      this.activeAbility &&
      this.abilitySlot(this.activeAbility)?.aim === 'tile'
    ) {
      const at = this.iso.tileAtCanvas(x, y);
      if (at) {
        this.tapTile(at);
        return;
      }
    }
    const unitSprite = this.iso.unitAtCanvas(x, y);
    if (unitSprite) {
      const u = getUnit(this.state, unitSprite.unitId);
      if (u) {
        this.tapUnit(u);
        return;
      }
    }
    const tile = this.iso.tileAtCanvas(x, y);
    if (tile) this.tapTile(tile);
    else this.clearPending();
  }

  private tapUnit(u: BattleUnit): void {
    const sel = this.selected();
    if (this.mode === 'ability' && this.activeAbility && sel) {
      const slot = this.abilitySlot(this.activeAbility);
      if (slot?.aim === 'tile') {
        this.tapTile(u.pos);
        return;
      }
      if (slot?.aim === 'unit' && slot.targets.includes(u.id)) {
        const p = this.pending;
        if (p && p.kind === 'ability' && p.targetId === u.id) {
          void this.confirm();
          return;
        }
        this.pending = { kind: 'ability', abilityId: slot.abilityId, targetId: u.id };
        this.refresh();
        return;
      }
    }
    if (u.team === 'player') {
      const opts = this.selectedOptions();
      const targeting = (this.mode === 'useItem' || this.mode === 'revive') && opts;
      if (targeting && opts.find((o) => o.type === this.mode)?.targets.includes(u.id)) {
        this.setPendingTarget(this.mode as 'useItem' | 'revive', u.id);
        return;
      }
      if (u.status === 'active' && u.id !== this.selectedId) this.select(u.id);
      else this.inspectId = u.id;
      this.refresh();
      return;
    }
    // Enemy: shoot it if the selected soldier can, else just inspect it.
    this.inspectId = u.id;
    const shoot = this.selectedOptions()?.find((o) => o.type === 'shoot');
    if (sel && shoot?.available && shoot.targets.includes(u.id)) {
      this.mode = 'shoot';
      this.setPendingTarget('shoot', u.id);
      return;
    }
    this.pending = null;
    this.refresh();
  }

  private tapTile(tile: Pos): void {
    const sel = this.selected();
    if (sel && this.mode === 'ability' && this.activeAbility) {
      const slot = this.abilitySlot(this.activeAbility);
      if (
        slot?.aim === 'tile' &&
        this.aimTiles(sel.id, slot.abilityId).some((p) => samePos(p, tile))
      ) {
        const p = this.pending;
        if (p && p.kind === 'ability' && samePos(p.to, tile)) {
          void this.confirm();
          return;
        }
        this.pending = { kind: 'ability', abilityId: slot.abilityId, to: tile };
        this.refresh();
        return;
      }
      this.clearPending();
      return;
    }
    if (!sel || (this.mode !== 'move' && this.mode !== 'dash')) {
      this.inspectId = null;
      this.clearPending();
      return;
    }
    const reach = this.reachable().find((r) => r.x === tile.x && r.y === tile.y);
    if (!reach) {
      this.clearPending();
      return;
    }
    const pend = this.pending;
    if (pend && (pend.kind === 'move' || pend.kind === 'dash') && samePos(pend.to, tile)) {
      void this.confirm();
      return;
    }
    const ap = reach.apCost;
    const path = findPath(this.state, sel.id, tile, ap);
    if (!path) return;
    this.pending = { kind: ap === 2 ? 'dash' : 'move', to: tile, path, ap };
    this.refresh();
  }

  // ------------------------------------------------------------------ selection

  private selected(): BattleUnit | null {
    const u = this.selectedId ? getUnit(this.state, this.selectedId) : undefined;
    return u && u.team === 'player' && u.status === 'active' && !isTurret(u) ? u : null;
  }

  private selectedOptions(): ActionOption[] | null {
    const u = this.selected();
    return u ? getAvailableActions(this.state, u.id) : null;
  }

  private select(id: string): void {
    this.selectedId = id;
    this.inspectId = null;
    this.pending = null;
    this.activeAbility = null;
    const opts = this.selectedOptions();
    const move = opts?.find((o) => o.type === 'move');
    this.mode = move?.available ? 'move' : null;
    if (!this.iso.wholeBoard) this.focusSelected();
  }

  private selectFirst(): void {
    const soldiers = this.state.units.filter(
      (u) => u.team === 'player' && u.status === 'active' && !isTurret(u),
    );
    const first = soldiers.find((u) => u.ap > 0) ?? soldiers[0];
    if (first) this.select(first.id);
  }

  private selectNext(): void {
    if (this.busy || this.state.phase !== 'player') return;
    const soldiers = this.state.units.filter(
      (u) => u.team === 'player' && u.status === 'active' && !isTurret(u),
    );
    if (soldiers.length === 0) return;
    const withAp = soldiers.filter((u) => u.ap > 0);
    const pool = withAp.length > 0 ? withAp : soldiers;
    const idx = pool.findIndex((u) => u.id === this.selectedId);
    const next = pool[(idx + 1) % pool.length] as BattleUnit;
    this.select(next.id);
    this.refresh();
  }

  private clearPending(): void {
    this.pending = null;
    this.refresh();
  }

  private cancel(): void {
    if (this.pending) this.pending = null;
    else if (
      this.mode === 'shoot' ||
      this.mode === 'useItem' ||
      this.mode === 'revive' ||
      this.mode === 'ability'
    ) {
      this.activeAbility = null;
      this.mode = this.selectedOptions()?.find((o) => o.type === 'move')?.available ? 'move' : null;
    }
    this.refresh();
  }

  // ------------------------------------------------------------------ actions

  /** The bar slot of one of the selected soldier's abilities. */
  private abilitySlot(abilityId: string): BarSlot | undefined {
    const sel = this.selected();
    return sel
      ? abilityBarModel(this.state, sel.id, this.activeAbility).find(
          (s) => s.abilityId === abilityId,
        )
      : undefined;
  }

  /** Where a tile-aimed ability can go (the engine's own answer, kept until the state changes). */
  private aimTiles(unitId: string, abilityId: string): Pos[] {
    const key = `${unitId}:${abilityId}`;
    const c = this.tilesCache;
    if (c && c.state === this.state && c.key === key) return c.tiles;
    const tiles = abilityTiles(this.state, unitId, abilityId);
    this.tilesCache = { state: this.state, key, tiles };
    return tiles;
  }

  /** A tap on slot `i` of the ability bar: aim it (or confirm it when it needs no aim). */
  private pressAbility(i: number): void {
    if (this.busy || this.state.phase !== 'player') return;
    const sel = this.selected();
    if (!sel) {
      this.hud.toast(gesture('battle.hint.select'));
      return;
    }
    const slot = abilityBarModel(this.state, sel.id, this.activeAbility)[i];
    if (!slot) return;
    // A second press of the aimed slot confirms it when a target is set, else it puts the aim down.
    if (this.activeAbility === slot.abilityId) {
      if (this.pending) void this.confirm();
      else this.cancel();
      return;
    }
    if (!slot.available) {
      this.hud.toast(t(reasonOf(slot)));
      return;
    }
    this.pending = null;
    this.activeAbility = slot.abilityId;
    this.mode = 'ability';
    if (slot.aim === 'none') this.pending = { kind: 'ability', abilityId: slot.abilityId };
    else if (slot.aim === 'unit' && slot.targets.length === 1)
      this.pending = {
        kind: 'ability',
        abilityId: slot.abilityId,
        targetId: slot.targets[0] as string,
      };
    this.refresh();
  }

  private pressAction(type: AbilityType): void {
    if (this.busy || this.state.phase !== 'player') return;
    const opts = this.selectedOptions();
    const opt = opts?.find((o) => o.type === type);
    if (!opts || !opt) {
      this.hud.toast(gesture('battle.hint.select'));
      return;
    }
    // Pressing the hotkey of the pending action again confirms it.
    if (this.pending && this.pending.kind === type && type !== 'move' && type !== 'dash') {
      void this.confirm();
      return;
    }
    if (!opt.available) {
      this.hud.toast(t(opt.reasonKey ?? 'battle.error.no_targets'));
      return;
    }
    this.pending = null;
    this.activeAbility = null;
    switch (type) {
      case 'move':
      case 'dash':
        this.mode = type;
        break;
      case 'overwatch':
      case 'hunker':
      case 'reload':
      case 'evac':
        this.mode = null;
        this.pending = { kind: type };
        break;
      case 'interact':
        this.mode = null;
        this.pending = { kind: 'interact', poiId: opt.targets[0] as string };
        break;
      case 'shoot':
      case 'useItem':
      case 'revive':
        this.mode = type;
        if (opt.targets.length === 1)
          this.pending = { kind: type, targetId: opt.targets[0] as string };
        break;
    }
    this.refresh();
  }

  private setPendingTarget(kind: 'shoot' | 'useItem' | 'revive', targetId: string): void {
    this.pending = { kind, targetId };
    this.refresh();
  }

  private pendingToAction(): Action | null {
    const sel = this.selected();
    const p = this.pending;
    if (!sel || !p) return null;
    switch (p.kind) {
      case 'move':
        return { type: 'move', unitId: sel.id, to: p.to };
      case 'dash':
        return { type: 'dash', unitId: sel.id, to: p.to };
      case 'shoot':
        return { type: 'shoot', unitId: sel.id, targetId: p.targetId };
      case 'useItem':
        return { type: 'useItem', unitId: sel.id, item: 'medkit', targetId: p.targetId };
      case 'revive':
        return { type: 'revive', unitId: sel.id, targetId: p.targetId };
      case 'interact':
        return { type: 'interact', unitId: sel.id, poiId: p.poiId as string };
      case 'ability':
        return {
          type: 'ability',
          unitId: sel.id,
          abilityId: p.abilityId,
          ...(p.targetId ? { targetId: p.targetId } : {}),
          ...(p.to ? { to: p.to } : {}),
        };
      case 'overwatch':
      case 'hunker':
      case 'reload':
      case 'evac':
        return { type: p.kind, unitId: sel.id };
    }
  }

  private async confirm(): Promise<void> {
    if (this.busy || this.hud.resultShown) return;
    const action = this.pendingToAction();
    if (!action) return;
    this.pending = null;
    if (this.askLeave(action)) return;
    await this.perform(action);
  }

  /** M4k: the last soldier out of a call's battle leaves people behind: asked first. */
  private askLeave(action: Action): boolean {
    const call = this.mission?.context.spec.call;
    const left = call ? leftByLeaving(this.state, call, action) : 0;
    if (!call || left === 0) return false;
    const people = peopleOut(this.state, call)!;
    this.leaveAsk ??= new LeaveAsk(this);
    this.leaveAsk.show({
      text: t(left === people.of ? 'battle.call.leave.all' : 'battle.call.leave.some', {
        count: left,
      }),
      size: () => viewSize(this),
      leave: () => void this.perform(action),
      keep: () => this.refresh(),
    });
    this.refresh();
    return true;
  }

  private async endTurn(): Promise<void> {
    if (this.busy || this.state.phase !== 'player') return;
    this.pending = null;
    await this.perform({ type: 'endTurn' });
  }

  /** Apply an action through the engine, play its events, then snap the view to the new state. */
  private async perform(action: Action): Promise<void> {
    const before = this.state;
    const res = applyAction(before, action);
    if (!res.ok) {
      this.hud.toast(res.error ? t(res.error.key, res.error.vars) : '');
      this.refresh();
      return;
    }
    this.busy = true;
    this.enemyPhase = action.type === 'endTurn';
    this.hoverTile = null;
    this.hoverUnitId = null;
    this.refresh();
    await this.player.play(before, res.state, res.events);
    if (!this.alive) return;
    this.state = res.state;
    this.visible = getVisibleTiles(this.state);
    this.iso.setVisibility(this.state, this.visible);
    this.iso.syncUnits(this.state, this.visible);
    this.busy = false;
    this.enemyPhase = false;
    if (this.hangar) {
      keepHangar(localStorage, this.hangar.slot, this.hangar.seed, this.state);
      const bark = hangarBark(res.events, this.state);
      if (bark) {
        const n = this.state.actionLog.length % HANGAR_BARKS[bark];
        this.hangarSays(t(`ui.opening.hangar.bark.${bark}.${n}`));
      }
    }
    // A mission battle is kept after every action, so leaving mid-turn resumes exactly here.
    if (this.mission) void this.autosave();

    if (this.state.outcome !== 'ongoing') {
      void this.autosave();
      this.selectedId = null;
      this.mode = null;
      this.refresh();
      this.showEnd();
      return;
    }
    if (action.type === 'endTurn') {
      void this.autosave();
      this.hud.banner(t('battle.log.turn_player', { turn: this.state.turn }), reducedMotion());
      this.fx?.newTurn();
      this.selectFirst();
    } else {
      this.afterAction();
    }
    this.refresh();
    this.frameFirstSighting();
  }

  /** Keep the selection useful: if the soldier is spent, hop to the next one with AP. */
  private afterAction(): void {
    const sel = this.selected();
    this.activeAbility = null;
    if (sel && sel.ap > 0) {
      const opts = this.selectedOptions();
      this.mode = opts?.find((o) => o.type === 'move')?.available ? 'move' : null;
      this.pending = null;
      return;
    }
    const next = this.state.units.find(
      (u) => u.team === 'player' && u.status === 'active' && u.ap > 0,
    );
    if (next) this.select(next.id);
    else {
      this.mode = null;
      this.pending = null;
    }
  }

  /** The battle is over: a skirmish shows its result panel, a mission battle files its result and shows the report. */
  private showEnd(): void {
    if (this.hangar) this.finishHangar(this.hangar);
    else if (this.mission) this.finishMission(this.mission);
    else this.showResult();
  }

  /** The hangar is over: the log is on this device for the colony to file. Nobody dies. */
  private finishHangar(hangar: HangarBattleStart): void {
    keepHangar(localStorage, hangar.slot, hangar.seed, this.state);
    const enemies = this.state.units.filter((u) => u.team === 'enemy');
    const { w, h } = viewSize(this);
    this.hud.showResult(null);
    this.debriefPanel.show(
      hangarAfterModel({
        end: hangarEnd(this.state),
        turns: this.state.turn,
        enemiesDown: enemies.filter((u) => u.status === 'dead').length,
        enemies: enemies.length,
        soldiers: this.state.units
          .filter((u) => u.team === 'player')
          .map((u) => ({
            name: hangar.names[u.id] ?? u.callsign,
            classId: u.classId ?? 'rifleman',
            hurt: u.status !== 'active',
          })),
      }),
      w,
      h,
    );
  }

  /**
   * Build the colony's result from the finished battle and queue it for the colony to file, once: a second call
   * (the scene ending twice, a late event) finds the report already made and only repaints the panel.
   */
  private finishMission(mission: MissionBattleStart): void {
    const { context } = mission;
    const initial = this.initial as BattleState;
    const kills = killsFromLog(
      initial,
      this.state.actionLog.map((l) => l.action),
    );
    const result = battleResultFrom(this.state, context.spec, kills);
    // Worked out now, from the server clock, so the note says what is true at the moment the battle ended.
    const now = mission.now();
    const debrief = debriefOf(mission.colony, context.spec, result, this.state, context.names, now);
    const defense = context.spec.kind === 'defense';
    const attack = defense
      ? mission.colony.aegis.attacks.find((a) => a.id === context.missionId)
      : undefined;
    const openedAt = (attack ?? mission.colony.missions.find((m) => m.id === context.missionId))
      ?.openedAt;
    const floorMinutes = attack ? defenseMinMinutes(attack.garrisonSize) : MIN_BATTLE_MINUTES;
    const wait = openedAt == null ? 0 : Math.max(0, openedAt + floorMinutes - now);
    if (!this.reported) {
      this.reported = true;
      // A battle that ran past the cap has been fought for the squad already: its result would not apply.
      if (!debrief?.expired) {
        this.reportToKeep = {
          missionId: context.missionId,
          result,
          ...(defense ? { defense } : {}),
        };
        try {
          queueReport(localStorage, context.slot, {
            missionId: context.missionId,
            result,
            ...(defense ? { defense } : {}),
          });
        } catch (err) {
          console.warn('[battle] could not queue the result', err);
        }
      }
      void this.autosave(); // the result stays in the battle save until the colony has it (another device can file it)
    }
    const { w, h } = viewSize(this);
    this.hud.showResult(null);
    if (!debrief) {
      this.leaveToColony();
      return;
    }
    const model = afterActionModel(debrief, wait);
    model.summary.unshift(
      ...callAfterLines(mission.colony, context.missionId, {
        outcome: result.outcome,
        auto: false,
        dead: result.soldiers.filter((s) => s.dead).map((s) => s.id),
        kills: Object.fromEntries(result.soldiers.map((s) => [s.id, s.kills])),
        ...(result.survivors !== undefined ? { survivors: result.survivors } : {}),
      }),
    );
    this.debriefPanel.show(model, w, h);
    this.hexAfter = debrief.hex;
  }

  private hexAfter: string | null = null;
  private leaveAsk: LeaveAsk | null = null;
  /** The finished battle's result, kept in the save until the colony has filed it. */
  private reportToKeep: SavedReport | null = null;

  /** Back to the colony on the Map tab, with the mission's hex selected (the colony files the queued result). */
  private leaveToColony(): void {
    if (this.hangar) {
      this.scene.start('Colony', { slot: this.hangar.slot });
      return;
    }
    const mission = this.mission;
    if (!mission) {
      this.scene.start('Title');
      return;
    }
    void this.autosave(); // leaving mid-turn: the battle is kept exactly as it is
    const id = mission.context.missionId;
    const hex =
      this.hexAfter ??
      mission.colony.missions.find((m) => m.id === id)?.hex ??
      mission.colony.aegis.attacks.find((a) => a.id === id)?.hex ??
      null;
    this.scene.start('Colony', { slot: mission.context.slot, openMapHex: hex });
  }

  /** Intel on the log's first lines: how many pods, and (full intel) what is in them. */
  private logIntel(): void {
    const marks = this.marks;
    if (!marks || marks.podCount === null) return;
    this.pushLog(t('mission.intel.pods', { count: marks.podCount }));
    for (const pod of marks.pods) {
      const counts = new Map<string, number>();
      for (const id of pod.units ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
      const list = [...counts].map(([id, n]) => `${n} ${t(enemyNameKey(id))}`).join(', ');
      this.pushLog(t('mission.intel.pod', { id: pod.id.replace(/\D+/g, ''), list }));
    }
  }

  private showResult(): void {
    const s = this.state;
    const soldiers = s.units.filter((u) => u.team === 'player' && !isTurret(u));
    const enemies = s.units.filter((u) => u.team === 'enemy');
    // Standing or evacuated; a downed soldier left behind is lost.
    const survivors = soldiers.filter(
      (u) => u.status === 'active' || u.status === 'evacuated',
    ).length;
    this.hud.showResult({
      outcome: s.outcome === 'victory' || s.outcome === 'aborted' ? s.outcome : 'defeat',
      stats:
        s.outcome === 'victory' || allPodsRevealed(s)
          ? t('battle.result.stats', {
              turns: s.turn,
              alive: survivors,
              total: soldiers.length,
              killed: enemies.filter((u) => u.status === 'dead').length,
              enemies: enemies.length,
            })
          : t('battle.result.stats_unknown', {
              turns: s.turn,
              alive: survivors,
              total: soldiers.length,
              killed: enemies.filter((u) => u.status === 'dead').length,
            }),
    });
  }

  /** Saves go out one at a time, in the order they were made (a slow older write must not land after a newer one). */
  private saving: Promise<void> = Promise.resolve();

  private autosave(): Promise<void> {
    const backend = this.backend;
    if (!backend || this.hangar) return Promise.resolve(); // the hangar keeps its own log on this device
    const { state } = this;
    const context = this.mission?.context;
    const report = this.reportToKeep ?? undefined;
    this.saving = this.saving.then(async () => {
      try {
        await saveBattle(backend, state, context, report);
      } catch (err) {
        console.warn('[battle] autosave failed', err);
      }
    });
    return this.saving;
  }

  /**
   * A mission battle has no colony tick, yet the player is here: the Aegis counts only the minutes of a player who is
   * (offline protection), so a sync request now and then keeps the colony marked as seen (the server marks any sync).
   * Failures are not the battle's business.
   */
  private startHeartbeat(): void {
    const mission = this.mission;
    const backend = this.backend;
    if (!mission || !backend || new URLSearchParams(location.search).has('colonySpeed')) return;
    const sync = createColonySync(backend);
    this.time.addEvent({
      delay: HEARTBEAT_MS,
      loop: true,
      callback: () => {
        if (this.alive) sync.request({ slot: mission.context.slot, op: 'load' }).catch(() => {});
      },
    });
  }

  private goBack(): void {
    if (this.mission || this.hangar) this.leaveToColony();
    else this.scene.start('Title');
  }

  // ------------------------------------------------------------------ camera / ui toggles

  private rotate(dir: 1 | -1): void {
    this.rotation = stepRotation(this.rotation, dir);
    this.iso.setRotation(this.rotation, this.state, this.visible);
    this.refresh();
  }

  /** Zoom button cycles standard, close, overview. */
  private toggleZoom(): void {
    const next: Record<ZoomLevel, ZoomLevel> = { 1: 2, 2: 3, 3: 1 };
    this.setZoom(next[this.iso.zoomLevel]);
  }

  private toggleMap(): void {
    this.mapShown = !this.mapShown;
    this.minimap.setShown(this.mapShown);
    this.refresh();
  }

  private setZoom(level: ZoomLevel): void {
    this.sighting.choose(level);
    this.iso.setZoom(level);
    if (!this.iso.wholeBoard) this.focusSelected();
    this.refresh();
  }

  private focusSelected(): void {
    const sel = this.selected();
    if (!sel) return;
    this.iso.setZoom(
      this.iso.zoomLevel,
      this.iso.toWorld(
        sel.pos.x + 0.5,
        sel.pos.y + 0.5,
        standHeight(this.state.grid.tiles[sel.pos.y]?.[sel.pos.x] ?? 'open'),
      ),
    );
  }

  private toggleLog(): void {
    this.logOpen = !this.logOpen;
    this.hud.setLogOpen(this.logOpen);
    this.layout();
  }

  private cycleSpeed(): void {
    const order: SpeedMode[] = ['x1', 'x2', 'skip'];
    const next = order[(order.indexOf(this.speed) + 1) % order.length] as SpeedMode;
    setBattleSpeed(next);
    this.refresh();
  }

  private pushLog(line: string): void {
    announce(line);
    this.logLines.push(line);
    this.hud?.appendLog(line);
  }

  // ------------------------------------------------------------------ derived view state

  private reachable(): ReachableTile[] {
    const sel = this.selected();
    if (!sel || this.busy || this.state.phase !== 'player' || sel.ap < 1) return [];
    if (this.mode !== 'move' && this.mode !== 'dash') return [];
    const tiles = getReachableTiles(this.state, sel.id, sel.ap >= 2 ? 2 : 1);
    return this.mode === 'dash' ? tiles.filter((r) => r.apCost === 2) : tiles;
  }

  /** What the current hover would do, shown like a tap-select preview but without a Confirm. */
  private hoverPending(): Pending | null {
    const sel = this.selected();
    if (!sel || this.busy) return null;
    if (this.hoverUnitId) {
      const target = getUnit(this.state, this.hoverUnitId);
      const shoot = this.selectedOptions()?.find((o) => o.type === 'shoot');
      if (target?.team === 'enemy' && shoot?.available && shoot.targets.includes(target.id)) {
        return { kind: 'shoot', targetId: target.id };
      }
    }
    const tile = this.hoverTile;
    if (tile && (this.mode === 'move' || this.mode === 'dash')) {
      const reach = this.reachable().find((r) => r.x === tile.x && r.y === tile.y);
      if (reach) {
        const path = findPath(this.state, sel.id, tile, reach.apCost);
        if (path)
          return { kind: reach.apCost === 2 ? 'dash' : 'move', to: tile, path, ap: reach.apCost };
      }
    }
    return null;
  }

  private coverCounts(pos: Pos): { full: number; half: number } {
    const edges = getKnownCoverEdges(this.state, pos);
    const vals = Object.values(edges);
    return {
      full: vals.filter((v) => v === 'full').length,
      half: vals.filter((v) => v === 'half').length,
    };
  }

  private describePending(p: Pending): string {
    const sel = this.selected();
    const lines: string[] = [];
    switch (p.kind) {
      case 'move':
      case 'dash': {
        lines.push(
          t(p.kind === 'move' ? 'battle.confirm.move' : 'battle.confirm.dash', {
            tiles: p.path.length,
            ap: p.ap,
          }),
        );
        if (!isExplored(this.state, p.to.x, p.to.y)) {
          lines.push(t('battle.preview.cover_unknown'));
          break;
        }
        const c = this.coverCounts(p.to);
        if (c.full + c.half === 0) lines.push(t('battle.preview.cover_none'));
        if (c.full > 0) lines.push(t('battle.preview.cover_full', { n: c.full }));
        if (c.half > 0) lines.push(t('battle.preview.cover_half', { n: c.half }));
        break;
      }
      case 'shoot': {
        const target = getUnit(this.state, p.targetId);
        if (!sel || !target) break;
        const prev = previewShot(this.state, sel.id, target.id);
        lines.push(
          t('battle.preview.title', { unit: sel.callsign ?? '', target: t(target.nameKey) }),
        );
        if (prev) lines.push(...this.shotLines(prev));
        lines.push(t('battle.confirm.ends_turn'));
        break;
      }
      case 'ability': {
        const def = getAbility(p.abilityId);
        lines.push(
          t('battle.confirm.ability', {
            name: t(`ability.${p.abilityId}.name`),
            ap: def?.ap ?? 1,
          }),
        );
        lines.push(t(`ability.${p.abilityId}.desc`));
        const tu = p.targetId ? getUnit(this.state, p.targetId) : undefined;
        if (tu)
          lines.push(t('battle.confirm.ability_on', { target: tu.callsign ?? t(tu.nameKey) }));
        break;
      }
      case 'overwatch':
      case 'hunker':
        lines.push(t(`battle.confirm.${p.kind}`));
        break;
      case 'reload':
        lines.push(t('battle.confirm.reload'));
        break;
      case 'evac':
        lines.push(t('battle.confirm.evac'));
        break;
      case 'interact':
        lines.push(t('battle.confirm.interact'));
        break;
      case 'useItem':
      case 'revive': {
        const target = getUnit(this.state, p.targetId);
        lines.push(t(`battle.confirm.${p.kind}`, { target: target?.callsign ?? '' }));
        break;
      }
    }
    return lines.join('\n');
  }

  private shotLines(p: ShotPreview): string[] {
    const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
    const lines = [
      t('battle.preview.chances', {
        hit: p.hit,
        graze: p.graze,
        crit: p.crit,
        min: p.damageMin,
        max: p.damageMax,
      }),
    ];
    for (const m of p.breakdown)
      lines.push(t('battle.preview.mod', { name: t(m.key), value: sign(m.value) }));
    lines.push(
      t('battle.preview.crit_mods', {
        list: p.critBreakdown
          .map((m) => t('battle.preview.mod', { name: t(m.key), value: sign(m.value) }))
          .join(', '),
      }),
    );
    return lines;
  }

  private hint(): string | null {
    if (this.busy || this.state.phase !== 'player') return null;
    if (!this.selected()) return gesture('battle.hint.select');
    switch (this.mode) {
      case 'move':
      case 'dash':
        return gesture('battle.hint.move');
      case 'shoot':
        return gesture('battle.hint.shoot');
      case 'useItem':
        return gesture('battle.hint.heal');
      case 'revive':
        return gesture('battle.hint.revive');
      case 'ability': {
        const aim = this.activeAbility ? aimOf(getAbility(this.activeAbility) ?? {}) : 'none';
        return gesture(aim === 'tile' ? 'battle.hint.ability_tile' : 'battle.hint.ability_unit');
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------ refresh

  private refresh(): void {
    if (!this.hud || !this.iso) return;
    const state = this.state;
    const sel = this.selected();
    const options = this.busy ? null : this.selectedOptions();
    const hoverP = this.pending ? null : this.hoverPending();
    const shown = this.pending ?? hoverP;

    const overlay: OverlayModel = { ...EMPTY_OVERLAY, coverTiles: [], targets: [], reachable: [] };
    if (sel && !this.busy) {
      overlay.selected = sel.pos;
      overlay.coverTiles.push(sel.pos);
      overlay.reachable = this.reachable();
      if (this.mode === 'shoot' || this.mode === 'useItem' || this.mode === 'revive') {
        const opt = options?.find((o) => o.type === this.mode);
        const pickedId =
          this.pending && 'targetId' in this.pending
            ? this.pending.targetId
            : hoverP && 'targetId' in hoverP
              ? hoverP.targetId
              : null;
        for (const id of opt?.targets ?? []) {
          const u = getUnit(state, id);
          if (u) {
            overlay.targets.push({
              pos: u.pos,
              kind: this.mode === 'shoot' ? 'attack' : this.mode === 'useItem' ? 'heal' : 'revive',
              picked: id === pickedId,
            });
          }
        }
      }
      if (this.mode === 'ability' && this.activeAbility) {
        const slot = this.abilitySlot(this.activeAbility);
        const ally = getAbility(this.activeAbility)?.target === 'ally';
        const p = this.pending && this.pending.kind === 'ability' ? this.pending : null;
        if (slot?.aim === 'unit') {
          for (const id of slot.targets) {
            const u = getUnit(state, id);
            if (u)
              overlay.targets.push({
                pos: u.pos,
                kind: ally ? 'heal' : 'attack',
                picked: p?.targetId === id,
              });
          }
        } else if (slot?.aim === 'tile') {
          overlay.abilityTiles = this.aimTiles(sel.id, slot.abilityId);
          overlay.abilityPicked = p?.to ?? null;
        }
      }
      if (shown && (shown.kind === 'move' || shown.kind === 'dash')) {
        overlay.path = [sel.pos, ...shown.path];
        overlay.dest = shown.to;
        overlay.coverTiles.push(shown.to);
      }
      if (shown && 'targetId' in shown && shown.targetId) {
        const tu = getUnit(state, shown.targetId);
        if (tu && !overlay.targets.some((x) => samePos(x.pos, tu.pos))) {
          overlay.targets.push({
            pos: tu.pos,
            kind: shown.kind === 'shoot' ? 'attack' : 'heal',
            picked: true,
          });
        }
      }
      if (
        this.hoverTile &&
        !this.pending &&
        overlay.reachable.some((r) => samePos(r, this.hoverTile))
      ) {
        overlay.hover = this.hoverTile;
      }
    }
    this.iso.drawOverlay(overlay);
    this.fx?.setPreview(this.previewDecals(sel));
    this.fx?.sync(state, this.selectedId);
    this.iso.setRoofFocus([
      this.hoverTile,
      this.selected()?.pos ?? null,
      // A tapped (previewed) move destination counts as selected: tap-to-preview is how phones look inside.
      this.pending && 'to' in this.pending ? (this.pending.to ?? null) : null,
    ]);
    this.iso.setEmphasis([
      this.selectedId,
      this.hoverUnitId,
      ...overlay.targets
        .filter((x) => x.picked)
        .map((x) => state.units.find((u) => isOnBoard(u) && samePos(u.pos, x.pos))?.id ?? null),
    ]);
    const shootShown = sel && shown && shown.kind === 'shoot' ? shown : null;
    const prevShot = sel && shootShown ? previewShot(state, sel.id, shootShown.targetId) : null;
    if (shootShown && prevShot) this.readout.show(shootShown.targetId, prevShot);
    else this.readout.hide();
    this.iso.setPulse(
      sel && !this.busy
        ? {
            pos: sel.pos,
            z: standHeight(state.grid.tiles[sel.pos.y]?.[sel.pos.x] ?? 'open'),
            color: 0xf2b84b,
          }
        : null,
    );

    const inspect =
      (this.hoverUnitId && getUnit(state, this.hoverUnitId)) ||
      (this.inspectId && getUnit(state, this.inspectId)) ||
      sel;
    const visibleEnemy = (u: BattleUnit) =>
      u.team === 'player' || getVisibleEnemies(state).some((e) => e.id === u.id);
    const shownUnit = inspect && visibleEnemy(inspect) ? inspect : sel;
    const model: HudModel = {
      turn: state.turn,
      phase: this.enemyPhase ? 'enemy' : state.phase,
      enemiesLeft: knownEnemyCount(state),
      mapShown: this.mapShown,
      unit: shownUnit ?? null,
      unitIsSelected: !!shownUnit && shownUnit.id === this.selectedId,
      options,
      activeAction:
        this.pending &&
        'kind' in this.pending &&
        this.pending.kind !== 'move' &&
        this.pending.kind !== 'dash'
          ? (this.pending.kind as ActionType)
          : this.mode,
      detail: shown ? this.describePending(shown) : this.hint(),
      hasPending: !!this.pending && !this.busy,
      busy: this.busy,
      speed: this.speed,
      zoom: this.iso.zoomLevel,
      logOpen: this.logOpen,
      objective: this.objectiveLine(),
      landmark: this.landmarkLine(),
      bar: sel && !this.busy ? abilityBarModel(state, sel.id, this.activeAbility) : [],
    };
    this.iso.setPois(this.poiMarkers());
    this.iso.setSite(this.siteSprites());
    this.hud.update(model);
    this.updateMinimap();
  }

  /** The area the picked ability target would affect, and the spot a placed thing would stand on. */
  private previewDecals(sel: BattleUnit | null): Decal[] {
    const p = this.pending;
    if (!sel || this.busy || !p || p.kind !== 'ability') return [];
    const at = p.to ?? (p.targetId ? getUnit(this.state, p.targetId)?.pos : undefined);
    if (!at) return [];
    const area = areaTiles(this.state, p.abilityId, at);
    if (area) return area.tiles.map((pos) => ({ id: area.id, pos }));
    const id = previewDecal(p.abilityId);
    return id && p.to ? [{ id, pos: p.to }] : [];
  }

  /** Objective line; null keeps the default eliminate line. Intel adds how many pods the map holds. */
  private objectiveLine(): string | null {
    if (knownLandmarks(this.state).length > 0) return t('battle.plough.objective');
    const line = this.missionLine();
    const bonus = this.mission?.context.spec.bonusTurns;
    if (bonus === undefined) return line;
    // A Timed mission: how long the bonus clock has left. It leads, as a phone's header cuts a line's end off.
    const left = Math.max(0, bonus - this.state.turn + 1);
    const clock = t(left > 0 ? 'battle.bonus_clock' : 'battle.bonus_clock_over', { count: left });
    const count = knownEnemyCount(this.state);
    const mission = this.state.mission;
    // Clearing the map is all there is to say: the enemies left fit beside the clock on a phone.
    if (!mission || mission.objective.kind === 'eliminate') {
      const rest = count === null ? t('battle.bonus_clear') : t('battle.bonus_left', { count });
      return `${clock}, ${rest}`;
    }
    return `${clock}  |  ${line}`;
  }

  private hangarSays(line: string): void {
    this.said = line;
    announce(line, 'polite');
    this.saidFor?.remove();
    this.saidFor = this.time.delayedCall(Math.max(2500, line.length * 55), () => {
      this.said = '';
      this.refresh();
    });
    this.refresh();
  }

  private missionLine(): string | null {
    const state = this.state;
    const mission = state.mission;
    if (this.hangar) {
      const lesson = hangarLesson(state);
      if (lesson !== this.lesson) {
        this.lesson = lesson;
        if (lesson !== 'flank') {
          const line = t(`ui.opening.hangar.radio.${lesson}`);
          this.time.delayedCall(0, () => this.hangarSays(line));
        }
      }
      // the Marine's words stand where the hint does, for as long as they take to read
      if (this.said) return this.said;
      const touch = lastPointerTouch();
      return t(forHand(`ui.opening.hangar.hint.${lesson}`, touch));
    }
    const short = viewSize(this).w < 600;
    const podCount = this.marks?.podCount ?? null;
    const intel =
      podCount !== null && !short ? `  |  ${t('mission.intel.short', { count: podCount })}` : '';
    // M4k: a call that names its own objective keeps it (the courier's battle is an eliminate).
    const own = this.mission?.context.spec.call?.objectiveKey;
    if (own && mission?.objective.kind === 'eliminate') {
      return t(short ? `${own}_short` : own) + intel;
    }
    if (!mission || mission.objective.kind === 'eliminate') {
      if (!intel) return null;
      const left = knownEnemyCount(state);
      const key = left === null ? 'battle.objective_unknown' : 'battle.objective';
      return t(key, { count: left ?? 0 }) + intel;
    }
    const phase = objectivePhase(state);
    if (phase === 'interact')
      return t(short ? `${mission.objectiveKey}_short` : mission.objectiveKey) + intel;
    return t(short ? 'battle.objective_extract_short' : 'battle.objective_extract') + intel;
  }

  /** The crash site's objective sprites (M4j): the cockpit on its socket, the survivors' camp, each survivor waiting or following. */
  private siteSprites(): SiteSprite[] {
    const state = this.state;
    // M4e: a Sabotage's core, a Rescue's pen and captives, and a Cinder drop's pods (the `war` set)
    const ground = this.mission
      ? groundWarSprites(state, this.mission.colony, this.mission.context.spec, this.dropIntroAt)
      : [];
    // M4k: a call's own pieces stand with them, and take the ground war's core or the cockpit's place.
    const call = this.mission?.context.spec.call;
    const pieces: SiteSprite[] = call
      ? callPieces(state, call).map((p) => ({
          id: p.id,
          sprite: 'cockpit',
          pos: p.pos,
          call: { s: p.s, spent: p.spent },
        }))
      : [];
    if (ground.length > 0) {
      const own =
        call?.archetype === 'listening_post' ? ground.filter((g) => g.id !== 'core') : ground;
      return [
        ...pieces,
        ...own.map((g): SiteSprite => ({ id: g.id, sprite: 'survivor', pos: g.pos, war: g.war })),
      ];
    }
    if (state.mission?.type !== 'kindling_recovery') return pieces;
    const out: SiteSprite[] = [...pieces];
    const wreck = state.pois?.find((p) => p.tag === 'wreck');
    if (wreck && !call) out.push({ id: 'cockpit', sprite: 'cockpit', pos: wreck.pos });
    if (this.camp) out.push({ id: 'camp', sprite: 'camp', pos: this.camp });
    for (const sv of state.survivors ?? []) {
      if (sv.status === 'out') continue;
      out.push({
        id: sv.id,
        sprite: sv.status === 'waiting' ? 'survivor_wave' : 'survivor',
        pos: sv.pos,
      });
    }
    return out;
  }

  /** Board markers for the POIs the squad has seen (the landing zone is explored from the start). */
  private poiMarkers(): PoiMarker[] {
    const state = this.state;
    const phase = objectivePhase(state);
    const out: PoiMarker[] = [];
    const objective = interactPoi(state);
    const extraction = evacZone(state);
    const intel = this.marks?.objective ?? null;
    for (const poi of state.pois ?? []) {
      // M4k: with no dropship the way out is known from the start: it is across the map.
      const walk =
        poi.id === extraction?.id && this.mission?.context.spec.call?.twist === 'no_dropship';
      const marked = walk || (!!intel && samePos(poi.pos, intel));
      if (!marked && !isExplored(state, poi.pos.x, poi.pos.y)) continue;
      const light = poi.id === state.hardLight?.poiId && !state.hardLight.broken;
      if (light) {
        out.push({ id: poi.id, kind: 'light', pos: poi.pos, area: poi.area, state: 'active' });
      } else if (poi === objective || poi.id === objective?.id)
        out.push({
          id: poi.id,
          kind: 'objective',
          pos: poi.pos,
          area: poi.area,
          state: state.objectiveDone ? 'done' : 'active',
        });
      else if (extraction && poi.id === extraction.id)
        out.push({
          id: poi.id,
          kind: 'extraction',
          pos: poi.pos,
          area: poi.area,
          state: phase === 'extract' ? 'active' : 'idle',
        });
    }
    // M4k: the courier's tracked position, marked while nobody sees it.
    const courier = this.mission?.context.spec.call ? courierNow(state) : null;
    if (courier && !courier.seen) {
      const { pos } = courier;
      out.push({ id: 'courier', kind: 'pod', pos, area: [pos], state: 'active' });
    }
    if (this.marks) {
      for (const { pos } of liveMarks(this.marks, state, (p) => this.visible[p.y]?.[p.x] ?? false))
        out.push({ id: `intel_${pos.x}_${pos.y}`, kind: 'pod', pos, area: [pos], state: 'active' });
    }
    return out;
  }

  private camSig = '';

  private updateMinimap(force = true): void {
    const iso = this.iso;
    iso.setCovered([...this.hudCorner(), ...this.hud.avoidRects()]);
    const v = iso.getView();
    const sig = `${v.x | 0},${v.y | 0},${iso.scale.toFixed(3)},${iso.zoomLevel}`;
    if (!force && sig === this.camSig) return;
    this.camSig = sig;
    const a = this.hud.minimapAnchor();
    this.minimap.layout(a.x, a.y, viewSize(this).w < 600 ? 96 : 136);
    this.minimap.setIntel(
      this.marks?.objective ?? null,
      this.marks
        ? liveMarks(this.marks, this.state, (p) => this.visible[p.y]?.[p.x] ?? false).map(
            (m) => m.pos,
          )
        : [],
    );
    this.minimap.update(
      this.state,
      this.rotation,
      iso.viewCornersGrid(),
      this.visible,
      this.selectedId,
    );
  }

  // ------------------------------------------------------------------ dev hook

  private installDebugHook(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the dev hook getters need the scene
    const scene = this;
    (window as unknown as Record<string, unknown>).__battle = {
      scene,
      get state() {
        return scene.state;
      },
      get busy() {
        return scene.busy;
      },
      get mode() {
        return scene.mode;
      },
      get pending() {
        return scene.pending;
      },
      get selectedId() {
        return scene.selectedId;
      },
      /** Canvas (page) coordinates of a tile's centre. */
      tilePoint(x: number, y: number) {
        const z = standHeight(scene.state.grid.tiles[y]?.[x] ?? 'open');
        return scene.iso.toCanvas(x + 0.5, y + 0.5, z);
      },
      unitPoint(id: string) {
        const s = scene.iso.sprites.get(id);
        if (!s) return null;
        const p = scene.iso.toCanvas(s.gx, s.gy, s.gz);
        return { x: p.x, y: p.y - 18 * scene.iso.scale };
      },
      hud: () => scene.hud.debugRects(),
      /** Dev: centre of ability bar slot `i`, and a press of it. */
      barPoint: (i: number) => scene.hud.barPoint(i),
      pressAbility: (i: number) => scene.pressAbility(i),
      get activeAbility() {
        return scene.activeAbility;
      },
      setSpeed(mode: SpeedMode) {
        setBattleSpeed(mode);
        scene.refresh();
      },
      /** Visual check of the result panel: mark one side as wiped out. */
      finish(outcome: 'victory' | 'defeat') {
        const st = structuredClone(scene.state);
        for (const u of st.units)
          if (u.team === (outcome === 'victory' ? 'enemy' : 'player')) u.status = 'dead';
        st.outcome = outcome;
        st.phase = 'ended';
        scene.state = st;
        scene.visible = getVisibleTiles(st);
        scene.iso.setVisibility(st, scene.visible);
        scene.iso.syncUnits(st, scene.visible);
        scene.refresh();
        scene.showEnd();
      },
      /** Dev: file the result as if the battle ended now (a mission battle's after-action report). */
      mission: () => scene.mission?.context ?? null,
      visibleEnemies: () => getVisibleEnemies(scene.state).map((u) => u.id),
      describe: (events: Parameters<typeof describeEvent>[1][]) =>
        events.map((e) => describeEvent(scene.state, e, t)),
    };
  }
}
