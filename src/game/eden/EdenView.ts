/**
 * The war table: Eden's hex map as a view inside the colony scene (the Map tab). It shares the scene's state,
 * `ColonySession` (through `host.dispatch`), clock and top and tab bars. Static hex sprites are built once and
 * touched again only when a hex's picture changes (`planMap` signatures); panning and zooming move one
 * container; only the pulses, the shuttle marker and the rings animate. The pure parts (plans, camera, sheet
 * models, strip text) live in sibling modules and are tested without Phaser.
 */
import { gesture } from '../ui/pointer';
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import { crewOf } from '../../shared/eden/rules';
import { getImprovementDef } from '../../data/eden/improvements';
import { DPR, pointerXY } from '../ui/display';
import {
  GLIDE_STOP,
  GLIDE_TAU_MS,
  ZOOM_IDLE_MS,
  flickVelocity,
  settleStep,
  type Sample,
} from '../colony/feel/camera';
import { WheelReader } from '../colony/feel/pointer';
import { timeOf } from '../colony/feel/ShipInput';
import { COLORS, textScale } from '../ui/theme';
import {
  getBoardNoticeSeen,
  getSignalOverlay,
  setBoardNoticeSeen,
  setSignalOverlay,
} from '../settings';
import { colonyKeys } from '../colony/art';
import { RegionLayer } from './RegionLayer';
import {
  continentView,
  continentZoom,
  grownSheetModel,
  hasRegions,
  homeRegion,
  isContinent,
  tapGoesToRegion,
  labelPoint,
  nearestRegion,
  regionLabels,
  regionMapView,
} from './regionMap';
import type { RegionId } from '../../shared/colony';
import { DetailPanel, HUD_DEPTH, TAB_H } from '../colony/ColonyHud';
import { Button } from '../ui/Button';
import { signalOverlayPlan, sweepPlan, sweepWindow } from '../signal/overlayPlan';
import type { SignalOverlayPlan, SweepWindow } from '../signal/overlayPlan';
import { PickList } from '../colony/PickList';
import type { PickRow } from '../colony/PickList';
import { settlementName } from '../colony/reportText';
import type { SheetSubject } from '../store/model';
import type { PanelAction } from '../colony/interaction';
import { LANDFALL_NIGHT, storyKeys } from '../story/art';
import {
  COVERING_FRAMES,
  FIELD_FRAMES,
  FRAMES,
  PULSE_FRAMES,
  RECON_FRAMES,
  SWEEP_FRAMES,
  edenKeys,
  edenTextures,
  hexToScreen,
} from './art';
import { coveringReady } from '../../shared/vault';
import { isPixelEden } from './artSource';
import { EDEN_ART_PX, pixelZoomStep } from './pixelArt';
import type { EdenFrameName } from './art';
import { CINDER_DROP_FRAMES, ORBITAL_FRAMES } from './art';
import { ShuttleStrip } from './EdenHud';
import { shuttleBayModel } from './shuttleBay';
import { stationCandidates } from '../aegis/garrisonText';
import { strikeLanes, strikeMarkers } from '../aegis/strikeMarkers';
import { kindlingMarks, modelKey, planMap, restorableHexes, settlementTier } from './mapPlan';
import { salvageSites } from './salvageSites';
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
  snapLimits,
  snapZoom,
  cycleZoom,
  stepZoom,
  tableToScreen,
  zoomAt,
  zoomLimits,
} from './mapView';
import type { MapView, Rect } from './mapView';
import { buildOptions, hexOfKey, hexSheetModel, missionKindsFor } from './hexSheet';
import {
  actionsSecond,
  briefingFirst,
  briefingModel,
  openingDraft,
  nextDoctrine,
  switchMode,
  squadCandidates,
  toggleSoldier,
  callCandidates,
  openingCallDraft,
} from '../squads/briefingModel';
import type { Draft } from '../squads/briefingModel';
import { DEFENSE_DROP_MAX } from '../../data/ground/balance';
import {
  defenseCrew,
  dropDefenseSheet,
  nextUnit,
  previewModifiers,
  supportCalls,
  supportChoices,
} from '../ground/groundModel';
import type { SupportChoices } from '../ground/groundModel';
import { groundWarOn } from '../../shared/ground/effects';
import {
  markerAt,
  missionMarkers,
  missionOverlays,
  storyMarkers,
  storySiteModels,
} from '../squads/missionLayers';
import { actTwoModels, convoyLanes, convoyMarkers } from '../squads/convoyLayers';
import type { MarkerSprite } from '../squads/missionLayers';
import { missionSheetModel } from '../squads/missionSheet';
import { callById, callCard } from '../../shared/calls';
import type { Call } from '../../shared/colony/types';
import { callMarkers, type SpentCall } from '../calls/markers';
import { callCardModel } from '../calls/model';
import { ensureStoryArt, releaseStoryArt } from '../story/artSource';
import { MAX_SQUAD } from '../../data/missions/balance';
import { placeLabel, kindName } from '../squads/squadText';
import type { MissionKind } from '../../shared/colony';
import { recallCandidates, sendCandidates, sendWarning } from './settlementPanel';
import { checkMinute } from './sheetModel';
import type { SheetAction, SheetModel } from './sheetModel';
import { lastShuttleRun, stripModel } from './shuttleStrip';
import { easeShare, loopFrame, motionTween, reducedMotion, wave } from '../motion';
import { mute } from '../access/model';
import { step, type CursorSpot } from '../access/cursor';

/** What the sheet on the table shows: the selected hex, a mission in the field, or a mission briefing in the making. */
type SheetMode =
  | { kind: 'hex' }
  | { kind: 'mission'; id: string }
  | { kind: 'bay' }
  /** A call's card (M4k); `armed`: letting it go was tapped once and awaits its confirm. */
  | { kind: 'call'; id: string; armed: boolean }
  /** The one-time notice that Act II has grown the board (M4f). */
  | { kind: 'grown' }
  | { kind: 'briefing'; hex: string; missionKind: MissionKind; draft: Draft }
  /** A Cinder drop to answer a counterattack's warning (M4e). */
  | { kind: 'dropdef'; attackId: string; soldierIds: string[] };

const DRAG_THRESHOLD = 8;
/** A screen shorter than this puts a call's picture under its buttons. */
const SHORT_SCREEN = 700;
/** The phone sheet never takes more than this share of the screen: the table stays in sight above it. */
const SHEET_FRAC = 0.42;
const PULSE_MS = 2200;
/** Covering fire alternates its two frames at this rate (art contract: ~120 ms). */
const COVERING_MS = 120;
const BOB_MS = 2600;
/** The Signal's frame rates (art contract): pulse rings ~260 ms, the Pylon's field ~400 ms, the sweep ~160 ms, the recon lens ~300 ms. */
const PULSE_MS_FRAME = 260;
const FIELD_MS = 400;
const SWEEP_MS = 160;
const RECON_MS = 300;
/** Crew pips sit on the hex top, below its model (hex-local px). */
const PIP_Y = 22;
/** Where the shuttle's shadow sits relative to the landing hex centre (beside the base model). */
const SHUTTLE_OFFSET = { x: 40, y: 18 };
/** The second shuttle (M4f) hovers off the landing base's far shoulder, clear of its roofs. */
const SECOND_OFFSET = { x: -56, y: -36 };
/** The zoom between a region and the continent takes this long (at once under reduced motion). */
const ZOOM_MS = 320;
/** Room kept at the viewport's foot for the zoom button and the Signal's toggle. */
const FOOT_H = 56;
const ZOOM_ICON = 20;

/** What the war table needs from the scene that hosts it. */
export interface EdenHost {
  /** The speed-up buttons of a sheet's running timers (M4i); none with no store to show. */
  storeButtons?(subject: SheetSubject): PanelAction[];
  /** The y under the banners, the chips and the colony's Zoom button: the foot's buttons stay below it (M4h). */
  clearTop?(): number;
  readonly state: ColonyState;
  /** Whole server minutes now (the session clock). */
  nowMinute(): number;
  /** Server milliseconds now, for the shuttle countdown (never the device clock). */
  nowMs(): number;
  /** Run an action through the shared rules and the session; returns the error key on failure (already toasted). */
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  events(): readonly ColonyEvent[];
  /** Start (or resume) the hand-played battle of a mission; the scene hands over to the Battle scene. */
  fight(missionId: string): void;
  /** A finished battle's result is waiting to be filed: no battle can be started until it is. */
  battleResultPending(): boolean;
  /** Open a mission's mid-mission decision card (M4e). */
  openEvent(missionId: string): void;
  /** The after-action sheet is up: a notice waits for it, as two sheets never share the bottom. */
  afterOpen(): boolean;
  /** Say something on the event line. */
  note(line: string): void;
  /** The screen: its size, the bottom of the top bar, the tab bar's height and whether it is wide. */
  frame(): {
    w: number;
    h: number;
    top: number;
    bottom: number;
    wide: boolean;
    /** A strike banner is up or a sheet is open somewhere: the shuttle strip folds to one line. */
    crowded?: boolean;
  };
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
  /** The Signature overlay (M4d): pulses, quiet washes and edges, the Pylons' field; above the hexes, below the markers. */
  private readonly signalLayer: Phaser.GameObjects.Container;
  /** The Pale's recon sweep and craft over the sky of the table (M4d). */
  private readonly skyLayer: Phaser.GameObjects.Container;
  private readonly sweepImg: Phaser.GameObjects.Image;
  private readonly reconImg: Phaser.GameObjects.Image;
  private readonly signalToggle: Button;
  /** Region names and the region/continent zoom (M4f), from Act II. */
  private readonly regions: RegionLayer;
  private readonly zoomButton: Button;
  private readonly zoomIcon: Phaser.GameObjects.Image;
  private zoomTween: Phaser.Tweens.Tween | null = null;
  private continent = false;
  private signalPlan: SignalOverlayPlan | null = null;
  private signalSig = '\u0000';
  private sweepSpan: SweepWindow | null = null;
  private signalShown = getSignalOverlay();
  private signalPulses: { img: Phaser.GameObjects.Image; level: number }[] = [];
  private signalFields: Phaser.GameObjects.Image[] = [];
  private readonly backdrop: Phaser.GameObjects.Image;
  /** The Landfall night grade laid over the backdrop while the Hold runs. */
  private grade: Phaser.GameObjects.Image | null = null;
  private night = false;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly selectRing: Phaser.GameObjects.Image;
  private readonly hoverRing: Phaser.GameObjects.Image;
  private readonly shuttle: Phaser.GameObjects.Image;
  /** The second shuttle (M4f), once bought. */
  private readonly second: Phaser.GameObjects.Image;
  /** Covering fire over the shuttle (M4c): tracers and flak while the next run will fly with it. */
  private readonly covering: Phaser.GameObjects.Image;
  private readonly callLayer: Phaser.GameObjects.Container;
  /** Calls that closed while this view was up: their hexes show them struck out. */
  private spentCalls: SpentCall[] = [];
  private openCalls: Call[] = [];
  private readonly beaconLayer: Phaser.GameObjects.Container;
  private readonly squadLayer: Phaser.GameObjects.Container;
  private readonly shipLayer: Phaser.GameObjects.Container;
  private readonly markerImgs = new Map<string, Phaser.GameObjects.Image>();
  private markers: MarkerSprite[] = [];
  private mode: SheetMode = { kind: 'hex' };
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
  /** M4k: the ship's wheel, trackpad and glide, on the war table too. */
  private readonly wheel = new WheelReader();
  private samples: Sample[] = [];
  private glide = { vx: 0, vy: 0 };
  private wheelZoom: {
    target: number;
    start: number;
    sx: number;
    sy: number;
    idle: number;
  } | null = null;
  private lastFrame = 0;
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
  /** Pixel art (P4): zoom on whole device px per art px, sprites on whole art px. */
  private readonly pixel: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: EdenHost,
  ) {
    this.pixel = isPixelEden(scene);
    this.backdrop = scene.add.image(0, 0, edenKeys.backdrop).setOrigin(0.5).setDepth(-4000);
    this.root = scene.add.container(0, 0).setDepth(1);
    this.hexLayer = scene.add.container(0, 0);
    this.overlay = scene.add.container(0, 0);
    this.signalLayer = scene.add.container(0, 0);
    this.skyLayer = scene.add.container(0, 0);
    this.root.add([this.hexLayer, this.signalLayer, this.overlay, this.skyLayer]);
    this.selectRing = this.makeImage(edenKeys.select).setVisible(false);
    this.hoverRing = this.makeImage(edenKeys.hover).setVisible(false);
    this.shuttle = this.makeImage(edenKeys.shuttle);
    this.second = this.makeImage(edenKeys.shuttleSecond).setVisible(false);
    this.covering = this.makeImage(edenKeys.covering(0)).setVisible(false);
    this.callLayer = scene.add.container(0, 0);
    this.beaconLayer = scene.add.container(0, 0);
    this.squadLayer = scene.add.container(0, 0);
    this.shipLayer = scene.add.container(0, 0);
    this.overlay.add([
      this.hoverRing,
      this.selectRing,
      this.shuttle,
      this.second,
      this.covering,
      this.callLayer,
      this.beaconLayer,
      this.squadLayer,
      this.shipLayer,
    ]);
    this.sweepImg = this.makeImage(edenKeys.sweep(0)).setVisible(false);
    this.reconImg = this.makeImage(edenKeys.recon(0)).setVisible(false);
    this.skyLayer.add([this.sweepImg, this.reconImg]);
    this.signalToggle = new Button(scene, 0, 0, {
      labelKey: this.signalShown ? 'ui.signal.overlay.on' : 'ui.signal.overlay.off',
      fontSize: 12,
      minWidth: 96,
      padX: 12,
      onClick: () => this.toggleSignal(),
    })
      .setDepth(HUD_DEPTH + 1)
      .setVisible(false);
    this.regions = new RegionLayer(scene);
    this.zoomButton = new Button(scene, 0, 0, {
      labelKey: 'ui.eden.zoom.continent',
      fontSize: 12,
      minWidth: 132,
      padX: ZOOM_ICON + 12,
      onClick: () => this.toggleZoom(),
    })
      .setDepth(HUD_DEPTH + 1)
      .setVisible(false);
    this.zoomIcon = scene.add
      .image(0, 0, '__MISSING')
      .setDepth(HUD_DEPTH + 2)
      .setVisible(false);
    this.zone = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(-4500).setInteractive();
    mute(this.zone);
    this.strip = new ShuttleStrip(scene, {
      order: (order) => void this.host.dispatch({ type: 'runOrder', order }),
      bay: () => this.openBay(),
    });
    this.panel = new DetailPanel(scene, () => this.select(null));
    this.picker = new PickList(scene);
    this.bindInput();
    this.setVisible(false);
  }

  // --- art ----------------------------------------------------------------------------------------------
  /** A table coordinate on the art pixel grid (pixel art), unchanged otherwise. */
  private snap(v: number): number {
    return this.pixel ? Math.round(v / EDEN_ART_PX) * EDEN_ART_PX : v;
  }

  /** One zoom step (pixel art only). */
  private get zoomStep(): number {
    return pixelZoomStep(DPR);
  }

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
      if (this.pixel) {
        // pixel art: a 4 x 4 art px pip on the art grid (dark rim, lit or hollow core)
        const px = this.snap(x) - 4;
        g.fillStyle(0x0b0d16, 1).fillRect(px, y - 4, 8, 8);
        g.fillStyle(pips.crewed ? COLORS.holo : COLORS.amber, 1).fillRect(px + 2, y - 2, 4, 4);
        if (!pips.crewed) g.fillStyle(0x0b0d16, 1).fillRect(px + 3, y - 1, 2, 2);
        continue;
      }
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
    const box = this.scene.add.container(this.snap(plan.x), this.snap(plan.y));
    this.hexLayer.add(box);
    return { sig: '', box };
  }

  /** Tint the backdrop and lay the grade over it while the night is on. */
  private applyNight(night: boolean): void {
    if (night) this.backdrop.setTint(LANDFALL_NIGHT.tableTint);
    else this.backdrop.clearTint();
    if (night && !this.grade && this.scene.textures.exists(storyKeys.nightGrade)) {
      this.grade = this.scene.add
        .image(0, 0, storyKeys.nightGrade)
        .setOrigin(0.5)
        .setDepth(-3999)
        .setVisible(this.shownFlag);
    }
    if (this.grade) {
      this.grade.setAlpha(LANDFALL_NIGHT.tableGradeAlpha).setVisible(night && this.shownFlag);
      const f = this.host.frame();
      this.grade.setPosition(f.w / 2, f.h / 2).setDisplaySize(f.w, f.h);
    }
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
    const overlays = missionOverlays(s, checkMinute(s, this.host.nowMinute()));
    this.plans = planMap({
      hexes: eden.hexes,
      settlements: eden.settlements,
      building,
      crew,
      intel: overlays.intel,
      routes: overlays.routes,
      targets: overlays.targets,
      lanes: strikeLanes(s),
      story: storySiteModels(s),
      actTwo: actTwoModels(s),
      convoy: convoyLanes(s),
      restorable: restorableHexes(s),
      kindlings: kindlingMarks(s),
      salvage: salvageSites(
        eden.hexes,
        new Set(eden.settlements.flatMap((x) => [...x.held])),
        crew,
      ),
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
    // The Hold is a night on the war table: every Eden texture takes the night tint, the base stays lit.
    const night = s.campaign.hold?.status === 'running';
    const nightChanged = night !== this.night;
    this.night = night;
    this.applyNight(night);
    const baseKeys = new Set(eden.settlements.slice(0, 1).map((x) => hexKey(x.q, x.r)));
    let changed = false;
    for (const plan of this.plans) {
      let node = this.nodes.get(plan.key);
      if (!node) {
        node = this.buildHex(plan);
        this.nodes.set(plan.key, node);
      }
      if (node.sig === plan.sig && !nightChanged) continue;
      node.sig = plan.sig;
      changed = true;
      node.box.removeAll(true);
      for (const layer of plan.layers) {
        const img = this.makeImage(layer.key);
        if (layer.alpha !== 1) img.setAlpha(layer.alpha);
        if (layer.tint !== undefined) img.setTint(layer.tint);
        else if (night && !baseKeys.has(plan.key)) img.setTint(LANDFALL_NIGHT.tableTint);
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
    this.shuttle.setPosition(
      this.snap(at.x + SHUTTLE_OFFSET.x),
      this.snap(at.y + SHUTTLE_OFFSET.y),
    );
    // the second shuttle (M4f): there once bought, gone while it waits to be rebuilt
    const second = eden.shuttle.second;
    this.second
      .setVisible(second !== undefined && !second.destroyed)
      .setPosition(this.snap(at.x + SECOND_OFFSET.x), this.snap(at.y + SECOND_OFFSET.y));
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
    this.grade?.setVisible(v && this.night);
    this.root.setVisible(v);
    if (v) this.zone.setInteractive();
    else this.zone.disableInteractive();
    this.strip.setVisible(v);
    if (!v) {
      this.signalToggle.setVisible(false);
      this.zoomButton.setVisible(false);
      this.zoomIcon.setVisible(false);
      this.regions.hide();
      this.zoomTween?.stop();
      this.zoomTween = null;
    }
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
    this.holdCardArt(null);
    this.sheetSig = '';
    this.setVisible(false);
  }

  // --- refresh ------------------------------------------------------------------------------------------
  /** The colony changed (or a second passed): redraw what differs, refresh the sheet and the strip. */
  refresh(): void {
    if (!this.shownFlag) return;
    this.syncHexes();
    this.regions.update(regionLabels(this.host.state));
    this.syncSignal();
    this.tickSecond();
    this.offerNotice();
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
    this.strip.setCompact(!f.wide && (f.crowded === true || this.panel.visible));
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
    const state = this.host.state;
    const regions = hasRegions(state);
    // on a grown board the closest zoom is still a region's, not three times the whole continent's
    if (regions) {
      const home = mapBounds(state.eden.hexes.filter((h) => h.region === homeRegion(state)));
      this.limits = { ...this.limits, max: zoomLimits(home, this.viewport).max };
    }
    if (this.pixel) this.limits = snapLimits(this.limits, this.zoomStep);
    if (!this.fitted) {
      this.view = regions
        ? this.viewOfRegion(homeRegion(state))
        : openView(state.eden.hexes, this.bounds, this.viewport);
      this.fitted = true;
    }
    this.setView(this.view);
    // the backdrop covers the whole table area, behind everything (pixel art: a whole device px per art px)
    let cover = Math.max(f.w / FRAMES.backdrop.w, f.h / FRAMES.backdrop.h);
    if (this.pixel) cover = Math.ceil(cover / this.zoomStep - 1e-6) * this.zoomStep;
    this.backdrop
      .setPosition(f.w / 2, f.h / 2)
      .setDisplaySize(FRAMES.backdrop.w * cover, FRAMES.backdrop.h * cover);
    this.picker.relayout();
    this.placeSignalToggle();
  }

  /** Fit the whole map into the viewport. */
  fit(): void {
    this.view = fitView(this.bounds, this.viewport);
    this.setView(this.view);
  }

  private setView(v: MapView): void {
    this.view = clampView(v, this.bounds, this.viewport, this.limits);
    if (this.pixel) {
      const zoom = snapZoom(this.view.zoom, this.zoomStep, this.limits);
      this.view = clampView({ ...this.view, zoom }, this.bounds, this.viewport, this.limits);
    }
    const vp = this.viewport;
    const z = this.view.zoom;
    let x = vp.x + vp.w / 2 - this.view.cx * z;
    let y = vp.y + vp.h / 2 - this.view.cy * z;
    if (this.pixel) {
      // the root on a whole device pixel, so every art pixel lands on whole device pixels
      x = Math.round(x * DPR) / DPR;
      y = Math.round(y * DPR) / DPR;
    }
    this.root.setScale(z).setPosition(x, y);
    this.placeRegions();
  }

  // --- regions (M4f) ------------------------------------------------------------------------------------
  private viewOfRegion(region: RegionId): MapView {
    const { hexes } = this.host.state.eden;
    const held = new Set(this.host.state.eden.settlements.flatMap((x) => x.held));
    const step = this.pixel ? this.zoomStep : 0;
    return regionMapView(hexes, region, this.bounds, this.viewport, this.limits, step, held);
  }

  /** The names over the table, and the zoom button's words; nothing of either in Act I. */
  private placeRegions(): void {
    const state = this.host.state;
    const on = this.shownFlag && hasRegions(state);
    // a phone's sheet leaves little table: the names and the button give the hex its room (pinch still zooms)
    const clear = on && !(this.panel.visible && !this.host.frame().wide);
    this.zoomButton.setVisible(clear);
    this.zoomIcon.setVisible(clear);
    if (!on) {
      this.continent = false;
      this.regions.hide();
      return;
    }
    this.regions.update(regionLabels(state));
    const step = this.pixel ? this.zoomStep : 0;
    this.continent = isContinent(
      this.view.zoom,
      continentZoom(this.bounds, this.viewport, step),
      this.viewOfRegion(homeRegion(state)).zoom,
    );
    const vp = this.viewport;
    this.zoomButton.setLabel(this.continent ? 'ui.eden.zoom.region' : 'ui.eden.zoom.continent');
    // at the foot's right, over the Signal's toggle (the Goals button has the left)
    const foot = vp.y + vp.h - 8 - (this.signalPlan ? this.signalToggle.height + 6 : 0);
    const bx = vp.x + vp.w - this.zoomButton.width / 2 - 8;
    const by = foot - this.zoomButton.height / 2;
    this.zoomButton.setPosition(bx, by);
    const room = clear && this.footFits(foot - this.zoomButton.height);
    this.zoomButton.setVisible(room);
    const icon = colonyKeys.regionIcon(this.continent ? 'zoom.region' : 'zoom.continent');
    if (room && this.scene.textures.exists(icon)) {
      this.zoomIcon
        .setTexture(icon)
        .setDisplaySize(ZOOM_ICON, ZOOM_ICON)
        .setPosition(bx - this.zoomButton.width / 2 + ZOOM_ICON / 2 + 6, by);
    } else this.zoomIcon.setVisible(false);
    if (!clear || vp.h < 3 * FOOT_H) {
      this.regions.hide();
      return;
    }
    if (this.continent) {
      const room = { x: vp.x + 4, y: vp.y + 4, w: vp.w - 8, h: vp.h - 2 * FOOT_H - 8 };
      this.regions.showAll(room, (id) => {
        const c = labelPoint(state, id, this.bounds);
        return tableToScreen(this.view, vp, c.x, c.y);
      });
    } else {
      const inSight = nearestRegion(state.eden.hexes, { x: this.view.cx, y: this.view.cy });
      this.regions.showOne(inSight, vp.x + 8, vp.y + vp.h - FOOT_H - 4);
    }
  }

  /** Move the camera to another zoom: eased, or at once under reduced motion. */
  private zoomTo(target: MapView): void {
    this.zoomTween?.stop();
    this.zoomTween = null;
    if (reducedMotion()) {
      this.setView(target);
      return;
    }
    const from = { ...this.view };
    const at = { k: 0 };
    this.regions.hide(); // the names come back where the camera lands
    this.zoomTween = motionTween(this.scene, {
      targets: at,
      k: 1,
      duration: ZOOM_MS,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const mix = (a: number, b: number) => a + (b - a) * at.k;
        // between the two zooms nothing is snapped, so the move is smooth
        this.view = {
          zoom: mix(from.zoom, target.zoom),
          cx: mix(from.cx, target.cx),
          cy: mix(from.cy, target.cy),
        };
        const vp = this.viewport;
        const z = this.view.zoom;
        this.root
          .setScale(z)
          .setPosition(vp.x + vp.w / 2 - this.view.cx * z, vp.y + vp.h / 2 - this.view.cy * z);
      },
      onComplete: () => {
        this.zoomTween = null;
        this.setView(target);
      },
    });
  }

  /** The zoom button: out to the continent, or back in to the player's own region. */
  toggleZoom(): void {
    if (!hasRegions(this.host.state)) return;
    if (this.continent) this.zoomTo(this.viewOfRegion(homeRegion(this.host.state)));
    else {
      const step = this.pixel ? this.zoomStep : 0;
      if (this.selected !== null) this.select(null);
      this.zoomTo(continentView(this.bounds, this.viewport, step));
    }
  }

  /** Once per colony: say that the board has grown, the first time the table is looked at in Act II. */
  private offerNotice(): void {
    if (this.mode.kind !== 'hex' || this.selected !== null || this.host.afterOpen()) return;
    const state = this.host.state;
    if (!hasRegions(state) || getBoardNoticeSeen(state.seed)) return;
    this.panel.resetScroll();
    this.mode = { kind: 'grown' };
    this.sheetSig = '';
    this.refreshSheet();
  }

  private placeRings(): void {
    const place = (img: Phaser.GameObjects.Image, key: string | null) => {
      if (!key || !this.known.has(key)) {
        img.setVisible(false);
        return;
      }
      const [q, r] = key.split(',').map(Number) as [number, number];
      const p = hexToScreen(q, r);
      img.setPosition(this.snap(p.x), this.snap(p.y)).setVisible(true);
    };
    place(this.selectRing, this.selected);
    place(this.hoverRing, this.hover && this.hover !== this.selected ? this.hover : null);
  }

  // --- the Signal (M4d) ----------------------------------------------------------------------------------
  /** Show or hide the Signature overlay (remembered on this device). */
  toggleSignal(): void {
    setSignalOverlay(!this.signalShown);
    this.applySignalOverlay();
  }

  /** The overlay follows its setting, whether this button or the Settings sheet changed it. */
  private applySignalOverlay(): void {
    if (getSignalOverlay() === this.signalShown) return;
    this.signalShown = !this.signalShown;
    this.signalToggle.setLabel(this.signalShown ? 'ui.signal.overlay.on' : 'ui.signal.overlay.off');
    this.placeSignalToggle();
    this.signalSig = '\u0000'; // not any plan's signature: the sprites are rebuilt (or cleared) now
    this.syncSignal();
  }

  /** The foot's buttons again, once what hangs from the header has been placed. */
  refreshFoot(): void {
    if (!this.shownFlag) return;
    this.placeRegions();
    this.placeSignalToggle();
  }

  /** Whether a button at the table's foot with its top at `top` stands clear of what hangs from the header. */
  private footFits(top: number): boolean {
    return top >= (this.host.clearTop?.() ?? 0);
  }

  /** The toggle sits at the viewport's bottom right, in Act II and later only. */
  private placeSignalToggle(): void {
    const vp = this.viewport;
    // (with a sheet up and large text there may be no room for it: Settings has the same switch)
    const on =
      this.shownFlag &&
      this.signalPlan !== null &&
      this.footFits(vp.y + vp.h - 8 - this.signalToggle.height);
    this.signalToggle.setVisible(on);
    if (!on) return;
    this.signalToggle.setPosition(
      vp.x + vp.w - this.signalToggle.width / 2 - 8,
      vp.y + vp.h - this.signalToggle.height / 2 - 8,
    );
  }

  /** Rebuild the overlay's sprites when what they show changed; nothing at all in Act I, or while hidden. */
  private syncSignal(): void {
    const plan = signalOverlayPlan(this.host.state);
    const hadPlan = this.signalPlan !== null;
    this.signalPlan = plan;
    this.sweepSpan = plan ? sweepWindow(this.host.state) : null;
    if (hadPlan !== (plan !== null)) this.placeSignalToggle();
    const shown = plan !== null && this.signalShown;
    const sig = shown
      ? JSON.stringify([plan.pulses, plan.quiet, plan.fields, plan.ship]) + `|${this.pixel}`
      : '';
    if (sig === this.signalSig) return;
    this.signalSig = sig;
    this.signalLayer.removeAll(true);
    this.signalPulses = [];
    this.signalFields = [];
    if (!shown) return;
    const tex = this.scene.textures;
    const add = (
      key: string,
      q: number,
      r: number,
      dx = 0,
      dy = 0,
    ): Phaser.GameObjects.Image | null => {
      if (!tex.exists(key)) return null;
      const at = hexToScreen(q, r);
      const img = this.makeImage(key).setPosition(this.snap(at.x + dx), this.snap(at.y + dy));
      this.signalLayer.add(img);
      return img;
    };
    // quiet washes first, their edges on top, then the Pylons' fields, then the pulses
    for (const c of plan.quiet) {
      if (!this.known.has(c.key)) continue;
      add(edenKeys.signalQuiet(c.level), c.q, c.r);
      for (const d of c.edges) add(edenKeys.signalEdge(d), c.q, c.r);
    }
    for (const f of plan.fields) {
      if (!this.known.has(f.key)) continue;
      const img = add(edenKeys.pylonField(0), f.q, f.r);
      if (img) this.signalFields.push(img);
    }
    for (const p of plan.pulses) {
      if (!this.known.has(p.key)) continue;
      const img = add(edenKeys.signalPulse(p.level, 0), p.q, p.r);
      if (img) this.signalPulses.push({ img, level: p.level });
    }
    // the ship's own noise is at the Ember: the shuttle's berth at the landing hex
    if (plan.ship > 0) {
      const [q, r] = this.host.state.eden.landing.split(',').map(Number) as [number, number];
      const img = add(edenKeys.signalPulse(plan.ship, 0), q, r, SHUTTLE_OFFSET.x, SHUTTLE_OFFSET.y);
      if (img) this.signalPulses.push({ img, level: plan.ship });
    }
  }

  /** Per frame: the pulse rings widen, the Pylons' field closes in (frame 0 under reduced motion). */
  private updateSignal(time: number): void {
    const pulse = loopFrame(time, PULSE_MS_FRAME, PULSE_FRAMES);
    for (const p of this.signalPulses) {
      const key = edenKeys.signalPulse(p.level, pulse);
      if (p.img.texture.key !== key && this.scene.textures.exists(key)) p.img.setTexture(key);
    }
    const field = loopFrame(time, FIELD_MS, FIELD_FRAMES);
    for (const img of this.signalFields) {
      const key = edenKeys.pylonField(field);
      if (img.texture.key !== key && this.scene.textures.exists(key)) img.setTexture(key);
    }
    this.syncSweep(time);
  }

  /**
   * The Pale's recon sweep: while one passes, its curtain crosses the table from west to east over the sweep's two hours
   * (placed from the server clock, so it moves whether or not motion is reduced; only its frames are motion). During
   * Wren's warning the recon craft closes in from the west edge.
   */
  private syncSweep(time: number): void {
    const plan = this.signalShown ? sweepPlan(this.sweepSpan, this.host.nowMs() / 60_000) : null;
    this.sweepImg.setVisible(plan?.kind === 'sweep');
    this.reconImg.setVisible(plan?.kind === 'warning');
    if (!plan) return;
    const b = this.bounds;
    if (plan.kind === 'sweep') {
      const key = edenKeys.sweep(loopFrame(time, SWEEP_MS, SWEEP_FRAMES));
      if (this.sweepImg.texture.key !== key && this.scene.textures.exists(key)) {
        this.sweepImg.setTexture(key);
      }
      this.sweepImg.setPosition(this.snap(b.x + plan.progress * b.w), this.snap(b.y + b.h * 0.3));
    } else {
      const key = edenKeys.recon(loopFrame(time, RECON_MS, RECON_FRAMES));
      if (this.reconImg.texture.key !== key && this.scene.textures.exists(key)) {
        this.reconImg.setTexture(key);
      }
      this.reconImg
        .setPosition(this.snap(b.x + plan.progress * b.w * 0.12), this.snap(b.y + b.h * 0.3 - 40))
        .setAlpha(0.35 + 0.65 * plan.progress);
    }
  }

  /** What the overlay shows (dev hook and tests). */
  signalDebug() {
    return {
      shown: this.signalShown,
      available: this.signalPlan !== null,
      pulses: this.signalPulses.length,
      fields: this.signalFields.length,
      sprites: this.signalLayer.length,
      sweep: this.sweepImg.visible,
      recon: this.reconImg.visible,
      toggle: this.signalToggle.visible ? { x: this.signalToggle.x, y: this.signalToggle.y } : null,
    };
  }

  // --- selection and the sheet --------------------------------------------------------------------------
  get selection(): string | null {
    return this.selected;
  }

  select(key: string | null): void {
    // the grown-board notice is read once it is put away
    if (this.mode.kind === 'grown') setBoardNoticeSeen(this.host.state.seed);
    if (key !== null && !this.known.has(key)) key = null;
    if (key !== this.selected || this.mode.kind !== 'hex') this.panel.resetScroll();
    this.mode = { kind: 'hex' };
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

  /** The sheet's model: the briefing or mission being looked at, else the selected hex's (dev hook and tests). */
  sheet(): SheetModel | null {
    const state = this.host.state;
    const minute = checkMinute(state, this.host.nowMinute());
    const m = this.mode;
    if (m.kind === 'mission') {
      const model = missionSheetModel(
        state,
        m.id,
        {
          nowMs: this.host.nowMs(),
          resultPending: this.host.battleResultPending(),
          extractArmed: this.extractArmed === m.id,
        },
        minute,
      );
      if (model) return model;
      this.mode = { kind: 'hex' }; // the squad is home: back to the hex it flew to
    } else if (m.kind === 'dropdef') {
      const model = dropDefenseSheet(state, m, minute);
      if (model) return model;
      this.mode = { kind: 'hex' }; // the warning is over
    } else if (m.kind === 'call') {
      const card = callCardModel(state, m.id, minute, {
        letGoArmed: m.armed,
        compact: this.host.frame().h < SHORT_SCREEN,
      });
      if (card) return this.largeText() ? actionsSecond(card) : card;
      this.mode = { kind: 'hex' }; // the call has closed
    } else if (m.kind === 'briefing') {
      const brief = briefingModel(state, m.missionKind, m.hex, m.draft, minute);
      if (brief) {
        return this.largeText() ? briefingFirst(brief.sheet) : brief.sheet;
      }
      this.mode = { kind: 'hex' };
    }
    if (m.kind === 'bay') return shuttleBayModel(state, minute);
    if (m.kind === 'grown') return grownSheetModel(state);
    return this.selected ? hexSheetModel(state, this.selected, minute, this.host.nowMs()) : null;
  }

  /** Large text on a phone: sheets put their buttons nearer the top (M4h). */
  private largeText(): boolean {
    return textScale() > 1 && !this.host.frame().wide;
  }

  /** Open the sheet of a mission in the field (a tap on its squad or beacon, or its banner). */
  openMission(missionId: string): boolean {
    const m = this.host.state.missions.find((x) => x.id === missionId);
    if (!m || !this.known.has(m.hex)) return false;
    this.panel.resetScroll();
    this.extractArmed = null;
    this.mode = { kind: 'mission', id: missionId };
    this.selected = m.hex;
    this.afterModeChange();
    return true;
  }

  /** The Shuttle Bay sheet: the shuttle's state and the five upgrades. */
  openBay(): void {
    this.panel.resetScroll();
    this.mode = { kind: 'bay' };
    this.afterModeChange();
  }

  /** Open the briefing for a mission kind against a hex, with the strongest ready soldiers chosen. */
  openBriefing(hex: string, kind: MissionKind, drop = false): boolean {
    if (!this.known.has(hex)) return false;
    const minute = checkMinute(this.host.state, this.host.nowMinute());
    this.panel.resetScroll();
    this.mode = {
      kind: 'briefing',
      hex,
      missionKind: kind,
      draft: openingDraft(this.host.state, kind, hex, minute, drop),
    };
    this.selected = hex;
    this.afterModeChange();
    return true;
  }

  /** The mission whose Extraction awaits its confirm tap. */
  private extractArmed: string | null = null;

  private afterModeChange(): void {
    this.sheetSig = '';
    this.refreshSheet();
    this.placeRings();
    this.layout();
    if (this.selected) {
      const [q, r] = this.selected.split(',').map(Number) as [number, number];
      const p = hexToScreen(q, r);
      this.setView(keepInView(this.view, this.viewport, p.x, p.y, 80));
    }
  }

  /** The screen box of the open sheet, or null (the mission toast keeps clear of it). */
  sheetBox(): { x: number; y: number; w: number; h: number } | null {
    return this.shownFlag && this.panel.visible ? { ...this.panel.rect } : null;
  }

  /** Open the drop sheet for a counterattack's warning, with the strongest ready Cinders named (M4e). */
  openDropDefense(attackId: string): boolean {
    const state = this.host.state;
    const atk = state.aegis.attacks.find((a) => a.id === attackId);
    if (!atk || atk.hex === null || !this.known.has(atk.hex)) return false;
    const minute = checkMinute(state, this.host.nowMinute());
    this.panel.resetScroll();
    this.mode = { kind: 'dropdef', attackId, soldierIds: defenseCrew(state, minute) };
    this.selected = atk.hex;
    this.afterModeChange();
    return true;
  }

  /** What the sheet is showing: 'hex', 'mission' or 'briefing' (dev hook and tests). */
  get sheetKind(): SheetMode['kind'] {
    return this.mode.kind;
  }

  private refreshSheet(): void {
    if (!this.shownFlag) return;
    const model = this.sheet();
    if (!model) {
      this.holdCardArt(null);
      this.panel.hide();
      this.sheetActions = [];
      this.sheetSig = '';
      return;
    }
    const f = this.host.frame();
    const subject = this.timerSubject();
    const timers = subject ? (this.host.storeButtons?.(subject) ?? []) : [];
    // a call's picture is made when its card shows it, and let go with the card
    this.holdCardArt(model.rows.find((r) => r.kind === 'card')?.art?.key ?? null);
    const sig = JSON.stringify([
      model.rows,
      model.actions.map((a) => ({ ...a, command: 0 })),
      timers.map((a) => [a.id, a.vars]),
      f.w,
      f.h,
      f.wide,
    ]);
    this.sheetActions = model.actions;
    if (sig === this.sheetSig && this.panel.visible) return;
    this.sheetSig = sig;
    this.panel.setActions([...model.actions.map((a) => this.toPanelAction(a)), ...timers], false);
    this.panel.show(model.rows, {
      mode: f.wide ? 'side' : 'sheet',
      screenW: f.w,
      screenH: f.h,
      top: f.top,
      bottom: TAB_H,
      sheetFrac: model.sheetFrac ?? SHEET_FRAC,
      actionsFirst: true,
    });
    this.layout();
  }

  /** What the sheet on the table is about, as far as running timers go. */
  private timerSubject(): SheetSubject | null {
    const m = this.mode;
    if (m.kind === 'mission') return { kind: 'mission', missionId: m.id };
    if (m.kind === 'bay') return { kind: 'shuttleBay' };
    if (m.kind !== 'hex') return null;
    const home = this.host.state.eden.settlements.find(
      (st) => st.job?.hex === this.selected || hexKey(st.q, st.r) === this.selected,
    );
    return home ? { kind: 'settlement', settlementId: home.id } : null;
  }

  private cardArt: string | null = null;

  private holdCardArt(key: string | null): void {
    if (key !== null && key.startsWith('story.call.')) {
      if (key === this.cardArt) return;
      this.holdCardArt(null);
      ensureStoryArt(this.scene, key, DPR);
      this.cardArt = key;
    } else if (this.cardArt !== null) {
      releaseStoryArt(this.scene, this.cardArt);
      this.cardArt = null;
    }
  }

  /** Open a call's card (M4k), with its hex selected and in sight. False when the call has gone. */
  openCall(id: string): boolean {
    const call = callById(this.host.state, id);
    if (!call) return false;
    this.picker.close_();
    this.panel.resetScroll();
    this.mode = { kind: 'call', id, armed: false };
    this.selected = call.hex;
    this.afterModeChange();
    return this.sheetKind === 'call';
  }

  /** The ordinary briefing, told which call the squad answers (M4k). */
  private briefCall(id: string): void {
    const minute = checkMinute(this.host.state, this.host.nowMinute());
    const card = callCard(this.host.state, id, minute);
    const draft = openingCallDraft(this.host.state, id, minute);
    if (!card || !draft) return;
    this.panel.resetScroll();
    this.mode = { kind: 'briefing', hex: card.hex, missionKind: card.kind, draft };
    this.selected = card.hex;
    this.afterModeChange();
  }

  private toPanelAction(a: SheetAction): PanelAction {
    return {
      id: a.id,
      labelKey: a.labelKey,
      vars: a.vars,
      enabled: a.enabled,
      reasonKey: a.reasonKey,
      reasonVars: a.reasonVars,
      noteKey: a.noteKey,
      primary: a.primary,
      danger: a.danger,
      small: a.small,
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
        // the support ticked on a briefing is worked out before the launch (the squad is still aboard)
        const planned =
          c.action.type === 'launchMission' ? this.plannedSupport(c.action.hex) : null;
        const before = new Set(this.host.state.missions.map((x) => x.id));
        const err = this.host.dispatch(c.action);
        const sent = this.host.state.missions.find((x) => !before.has(x.id));
        if (!err && planned && sent) {
          for (const call of supportCalls(planned, sent.id)) this.host.dispatch(call);
        }
        if (!err && c.action.type === 'found') this.select(this.selected);
        if (!err && c.action.type === 'letGoCall') this.select(null);
        if (!err && c.action.type === 'launchMission') this.launched(c.action.hex, sent?.id);
        if (!err && c.action.type === 'dropToDefend') {
          this.host.note(t('ui.ground.drop.done'));
          this.select(this.selected);
        }
        break;
      }
      case 'brief':
        this.openBriefing(c.hex, c.missionKind, c.drop === true);
        break;
      case 'mission':
        this.openMission(c.missionId);
        break;
      case 'fight':
        this.host.fight(c.missionId);
        break;
      case 'ui':
        this.runUi(c.id, c.arg);
        break;
      case 'build':
        this.openBuild(c.hex);
        break;
      case 'send':
        this.openSend(c.settlementId);
        break;
      case 'garrison':
        this.openGarrison(c.settlementId);
        break;
      case 'bay':
        this.openBay();
        break;
      case 'recall':
        this.openRecall(c.settlementId);
        break;
      case 'select':
        this.select(c.hex);
        break;
    }
  }

  /** A squad was launched: say so and show its mission. */
  private launched(hex: string, missionId?: string): void {
    const m = this.host.state.missions.find((x) =>
      missionId ? x.id === missionId : x.hex === hex,
    );
    this.host.note(
      t('ui.squads.launched', {
        kind: m ? kindName(m) : '',
        place: placeLabel(this.host.state, hex),
      }),
    );
    if (m) this.openMission(m.id);
    else this.select(hex);
  }

  /** The support the open briefing has ticked for this hex, or null (Act I, hand play, no briefing). */
  private plannedSupport(hex: string): SupportChoices | null {
    const m = this.mode;
    const state = this.host.state;
    if (m.kind !== 'briefing' || m.hex !== hex || m.draft.mode !== 'auto') return null;
    if (!groundWarOn(state)) return null;
    const minute = checkMinute(state, this.host.nowMinute());
    const mods = previewModifiers(state, m.missionKind, hex);
    return supportChoices(state, m.draft, hex, mods, minute);
  }

  /** The briefing's own buttons: the squad picker, the doctrine and the mode, and the way back to the hex. */
  private runUi(id: string, arg?: string): void {
    const m = this.mode;
    if (id === 'grown_see') {
      this.select(null);
      this.toggleZoom();
      return;
    }
    // M4k: the calls' own steps (from the hex sheet and the card)
    if (id === 'open_call' && arg) {
      this.openCall(arg);
      return;
    }
    if (m.kind === 'call') {
      if (id === 'call_send') this.briefCall(m.id);
      else if (id === 'call_letgo' || id === 'call_keep') {
        this.mode = { ...m, armed: id === 'call_letgo' };
        this.panel.resetScroll();
        this.afterModeChange();
      }
      return;
    }
    // the ground war's steps on a mission in the field: its decision card, and Extraction's confirm
    if (id === 'mission_event' && arg) {
      this.host.openEvent(arg);
      return;
    }
    if (id === 'extract_arm' && arg) {
      this.extractArmed = arg;
      this.afterModeChange();
      return;
    }
    if (m.kind === 'dropdef') {
      if (id === 'dd_back') this.select(this.selected);
      else if (id === 'dd_pick') this.openDropTeamPicker();
      return;
    }
    if (m.kind !== 'briefing') return;
    if (id === 'brief_kind') {
      const h = hexOfKey(this.host.state, m.hex);
      const kinds = h ? missionKindsFor(this.host.state, h, m.hex) : [];
      const at = kinds.indexOf(m.missionKind);
      const next = kinds[(at + 1) % Math.max(1, kinds.length)] ?? m.missionKind;
      this.mode = { ...m, missionKind: next };
      this.afterModeChange();
    } else if (id === 'brief_back') {
      if (!m.draft.callId || !this.openCall(m.draft.callId)) this.select(m.hex);
    } else if (id === 'brief_doctrine') {
      this.mode = {
        ...m,
        draft: {
          ...m.draft,
          doctrine: nextDoctrine(m.draft.doctrine, this.host.state, m.missionKind, m.draft.mode),
        },
      };
      this.afterModeChange();
    } else if (id.startsWith('brief_plan_')) {
      const key = id.slice('brief_plan_'.length) as 'orbital' | 'reinforce' | 'medevac';
      this.mode = { ...m, draft: { ...m.draft, [key]: !m.draft[key] } };
      this.afterModeChange();
    } else if (id === 'brief_support') {
      this.mode = {
        ...m,
        draft: { ...m.draft, supportId: nextUnit(this.host.state, m.draft.supportId) },
      };
      this.afterModeChange();
    } else if (id === 'brief_mode') {
      const silentOnly =
        m.draft.callId !== undefined &&
        callCard(this.host.state, m.draft.callId)?.silentOnly === true;
      this.mode = { ...m, draft: switchMode(m.draft, m.missionKind, silentOnly) };
      this.afterModeChange();
    } else if (id === 'brief_squad') {
      this.openSquadPicker();
    }
  }

  // --- pickers ------------------------------------------------------------------------------------------
  /** The soldiers who could go; a tap puts one in or out of the squad (the list stays open). */
  openSquadPicker(notice?: string): void {
    const m = this.mode;
    if (m.kind !== 'briefing') return;
    const state = this.host.state;
    const minute = checkMinute(state, this.host.nowMinute());
    const rows = (): PickRow[] => {
      const cur = this.mode.kind === 'briefing' ? this.mode.draft : m.draft;
      const pool = cur.callId
        ? callCandidates(state, minute, cur.callId)
        : squadCandidates(state, minute, cur.drop === true);
      return pool.map((c): PickRow => {
        const on = cur.soldierIds.includes(c.id);
        return {
          id: c.id,
          label: c.name,
          detail: t('ui.squads.pick.detail', {
            class: t(`class.${c.classId}.name`),
            rank: t(`rank.${c.rank}.name`),
            strength: Math.round(c.strength),
          }),
          tag: on
            ? t('ui.squads.pick.in')
            : c.wounded
              ? t('ui.squads.pick.wounded')
              : c.classId === 'engineer' && m.missionKind === 'capture'
                ? t('ui.squads.pick.engineer')
                : undefined,
          tagWarn: c.wounded && !on,
          dim: !on,
          keepOpen: true,
          onPick: () => {
            if (this.mode.kind !== 'briefing') return;
            const next = toggleSoldier(this.mode.draft, c.id);
            this.mode = { ...this.mode, draft: next.draft };
            this.picker.setRows(rows());
            this.picker.setNotice(
              next.changed
                ? gesture('ui.squads.pick.count', {
                    count: next.draft.soldierIds.length,
                    max: MAX_SQUAD,
                  })
                : t('ui.squads.pick.full', { max: MAX_SQUAD }),
            );
            this.sheetSig = '';
            this.refreshSheet();
          },
        };
      });
    };
    this.picker.open(
      {
        title: t('ui.squads.pick.title', {
          kind: kindName({
            kind: m.missionKind,
            callKind: callById(this.host.state, m.draft.callId ?? '')?.archetype,
          }),
        }),
        rows: rows(),
        emptyText: t('ui.squads.reason.too_few'),
        action: { labelKey: 'ui.squads.action.done', onClick: () => this.picker.close_() },
      },
      this.pickPlace(),
    );
    this.picker.setNotice(
      notice ??
        (m.missionKind === 'capture'
          ? t('ui.squads.pick.capture_note', { count: m.draft.soldierIds.length, max: MAX_SQUAD })
          : gesture('ui.squads.pick.count', { count: m.draft.soldierIds.length, max: MAX_SQUAD })),
    );
  }

  /** The ready Cinders who could drop on a warning; a tap puts one in or out of the team (the list stays open). */
  openDropTeamPicker(): void {
    const m = this.mode;
    if (m.kind !== 'dropdef') return;
    const state = this.host.state;
    const minute = checkMinute(state, this.host.nowMinute());
    const rows = (): PickRow[] => {
      const cur = this.mode.kind === 'dropdef' ? this.mode.soldierIds : m.soldierIds;
      return squadCandidates(state, minute, true)
        .filter((c) => !c.wounded)
        .map((c): PickRow => {
          const on = cur.includes(c.id);
          return {
            id: c.id,
            label: c.name,
            detail: t('ui.ground.pick.detail', {
              class: t(`class.${c.classId}.name`),
              rank: t(`rank.${c.rank}.name`),
              strength: Math.round(c.strength),
            }),
            tag: on ? t('ui.squads.pick.in') : undefined,
            dim: !on,
            keepOpen: true,
            onPick: () => {
              if (this.mode.kind !== 'dropdef') return;
              const have = this.mode.soldierIds;
              const next = have.includes(c.id)
                ? have.filter((x) => x !== c.id)
                : have.length < DEFENSE_DROP_MAX
                  ? [...have, c.id]
                  : have;
              this.mode = { ...this.mode, soldierIds: next };
              this.picker.setRows(rows());
              this.picker.setNotice(
                gesture('ui.squads.pick.count', { count: next.length, max: DEFENSE_DROP_MAX }),
              );
              this.sheetSig = '';
              this.refreshSheet();
            },
          };
        });
    };
    this.picker.open(
      {
        title: t('ui.ground.pick.title'),
        rows: rows(),
        emptyText: t('ui.ground.drop.no_team'),
        action: { labelKey: 'ui.squads.action.done', onClick: () => this.picker.close_() },
      },
      this.pickPlace(),
    );
    this.picker.setNotice(
      gesture('ui.squads.pick.count', { count: m.soldierIds.length, max: DEFENSE_DROP_MAX }),
    );
  }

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

  /** The enlisted soldiers: a tap stations one at this settlement, or relieves one already posted here. */
  openGarrison(settlementId: string, notice?: string): void {
    const state = this.host.state;
    const name = settlementName(settlementId, state.eden.settlements);
    const minute = checkMinute(state, this.host.nowMinute());
    const list = stationCandidates(state, { id: settlementId }, minute);
    const rows = list.map((c): PickRow => {
      const tag = c.here
        ? t('ui.aegis.pick.here')
        : c.busy
          ? t(c.convoy ? 'ui.act2.job_convoy' : 'ui.aegis.pick.busy')
          : c.woundMinutes > 0
            ? t('ui.squads.pick.wounded')
            : c.elsewhere
              ? t('ui.aegis.pick.elsewhere', { settlement: c.elsewhere })
              : undefined;
      return {
        id: c.id,
        label: c.name,
        detail: t('ui.squads.pick.detail', {
          class: t(`class.${c.classId}.name`),
          rank: t(`rank.${c.rank}.name`),
          strength: c.strength,
        }),
        tag,
        tagWarn: c.busy || (c.woundMinutes > 0 && !c.here),
        dim: !c.here,
        keepOpen: true,
        onPick: () => {
          const action: ColonyAction = c.here
            ? { type: 'relieve', soldierIds: [c.id] }
            : { type: 'station', settlementId, soldierIds: [c.id] };
          const err = this.host.dispatch(action);
          if (err) {
            this.openGarrison(settlementId, t(err));
            return;
          }
          this.refresh();
          this.openGarrison(
            settlementId,
            t(c.here ? 'ui.aegis.pick.relieved' : 'ui.aegis.pick.stationed', { name: c.name }),
          );
        },
      };
    });
    const posted = list.filter((c) => c.here).map((c) => c.id);
    this.picker.open(
      {
        title: t('ui.aegis.pick.title', { settlement: name }),
        rows,
        emptyText: t('ui.aegis.pick.empty'),
        action:
          posted.length > 0
            ? {
                labelKey: 'ui.aegis.pick.relieve_all',
                onClick: () => {
                  const err = this.host.dispatch({ type: 'relieve', soldierIds: posted });
                  if (err) return;
                  this.refresh();
                  this.openGarrison(settlementId, t('ui.aegis.pick.relieved_all'));
                },
              }
            : undefined,
      },
      this.pickPlace(),
    );
    this.picker.setNotice(notice ?? gesture('ui.aegis.pick.note'));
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
    const line = [notice, sendWarning(state, settlementId)].filter(Boolean).join(' ');
    if (line) this.picker.setNotice(line);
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
    if (this.mode.kind === 'briefing') {
      this.select(this.mode.hex);
      return true;
    }
    if (this.mode.kind === 'bay' || this.mode.kind === 'grown') {
      this.select(this.selected);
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
      this.halt();
      this.samples = [{ t: timeOf(p), x: pos.x, y: pos.y }];
    });
    input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    input.on('wheel', (p: Phaser.Input.Pointer) => {
      if (!this.shownFlag || this.picker.isOpen) return;
      const pos = pointerXY(p);
      const vp = this.viewport;
      if (pos.x < vp.x || pos.x > vp.x + vp.w || pos.y < vp.y || pos.y > vp.y + vp.h) return;
      const e = p.event as WheelEvent;
      const meaning = this.wheel.read({
        dx: e.deltaX,
        dy: e.deltaY,
        mode: e.deltaMode,
        ctrl: e.ctrlKey,
        shift: e.shiftKey,
        t: performance.now(),
      });
      if (meaning.kind === 'pan') return this.pan(-meaning.dx, -meaning.dy);
      // continuous towards the pointer; it settles on a crisp step when the wheel rests
      const start = this.wheelZoom?.start ?? this.view.zoom;
      const from = this.wheelZoom?.target ?? this.view.zoom;
      const target = Math.min(this.limits.max, Math.max(this.limits.min, from * meaning.factor));
      this.stopZoom();
      this.wheelZoom = { target, start, sx: pos.x, sy: pos.y, idle: 0 };
    });
  }

  private halt(): void {
    this.glide = { vx: 0, vy: 0 };
    this.wheelZoom = null;
  }

  /** The crisp zooms between the limits (none without pixel art: any zoom is crisp enough). */
  private crispSteps(): number[] {
    const step = this.zoomStep;
    const out: number[] = [];
    for (
      let z = Math.ceil(this.limits.min / step - 1e-6) * step;
      z <= this.limits.max + 1e-6;
      z += step
    )
      out.push(z);
    return out;
  }

  /** A frame of the glide and of the wheel's zoom. */
  private moveCamera(time: number): void {
    const dt = Math.min(100, Math.max(0, time - this.lastFrame));
    this.lastFrame = time;
    const z = this.wheelZoom;
    if (z) {
      z.idle += dt;
      let settled = false;
      if (z.idle >= ZOOM_IDLE_MS) {
        if (this.pixel) {
          const steps = this.crispSteps();
          if (steps.length > 0) z.target = settleStep(z.target, z.start, steps);
        }
        settled = true;
      }
      const k = easeShare(dt, 60);
      let zoom = this.view.zoom * Math.pow(z.target / this.view.zoom, k);
      if (Math.abs(zoom - z.target) < z.target * 0.002) zoom = z.target;
      this.setView(zoomAt(this.view, this.viewport, zoom, z.sx, z.sy));
      if (settled && zoom === z.target) this.wheelZoom = null;
    }
    const g = this.glide;
    if (g.vx === 0 && g.vy === 0) return;
    const decay = Math.exp(-dt / GLIDE_TAU_MS);
    const share = ((1 - decay) * GLIDE_TAU_MS) / 1000;
    this.setView(panBy(this.view, g.vx * share, g.vy * share));
    g.vx *= decay;
    g.vy *= decay;
    if (Math.hypot(g.vx, g.vy) < GLIDE_STOP) this.glide = { vx: 0, vy: 0 };
  }

  /** The Q, E and F keys (M4k). */
  stepZoom(dir: 1 | -1): void {
    const vp = this.viewport;
    this.zoomBy(dir > 0 ? 1.25 : 0.8, vp.x + vp.w / 2, vp.y + vp.h / 2);
  }

  frameAll(): void {
    this.halt();
    this.zoomTo(this.viewOfRegion(homeRegion(this.host.state)));
  }

  /** Zoom by a factor around a screen point (clamped). */
  /** The tap path for pinch and wheel (M4k): the next of three zooms about the table's middle. */
  cycleZoom(): void {
    const step = this.pixel ? this.zoomStep : 0;
    this.zoomTo({ ...this.view, zoom: cycleZoom(this.view.zoom, step, this.limits) });
  }

  zoomBy(factor: number, sx: number, sy: number): void {
    this.stopZoom();
    const zoom =
      this.pixel && factor !== 1
        ? stepZoom(this.view.zoom, this.zoomStep, factor > 1 ? 1 : -1, this.limits)
        : this.view.zoom * factor;
    this.setView(zoomAt(this.view, this.viewport, zoom, sx, sy));
  }

  /** Pan by a screen delta. */
  private stopZoom(): void {
    this.zoomTween?.stop();
    this.zoomTween = null;
  }

  pan(dx: number, dy: number): void {
    this.stopZoom();
    this.setView(panBy(this.view, dx, dy));
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.shownFlag) return;
    if (!p.wasTouch) {
      const canvas = this.scene.game.canvas;
      const over = this.scene.input.hitTestPointer(p)[0];
      if (over === this.zone)
        canvas.style.cursor = this.dragging ? 'grabbing' : p.isDown ? '' : 'grab';
    }
    if (this.pinch) {
      this.stopZoom();
      const f = this.fingers();
      const start = this.pinch;
      let zoom = Math.min(
        this.limits.max,
        Math.max(this.limits.min, start.zoom * (f.dist / start.dist)),
      );
      if (this.pixel) zoom = snapZoom(zoom, this.zoomStep, this.limits);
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
        this.samples.push({ t: timeOf(p), x: pos.x, y: pos.y });
        if (this.samples.length > 12) this.samples.shift();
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
    if (started && wasDrag && !reducedMotion()) {
      this.glide = flickVelocity(this.samples, timeOf(p));
    }
    if (!started || wasDrag) return;
    // the right button closes; the middle one only drags
    if (p.button === 2) return void this.escape();
    if (p.button > 0) return;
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
    const hit = markerAt(
      this.markers,
      (x, y) => tableToScreen(this.view, this.viewport, x, y),
      sx,
      sy,
      Math.min(52, Math.max(26, 34 * this.view.zoom)),
    );
    if (hit?.callId !== undefined && this.openCall(hit.callId)) return;
    if (hit?.hex !== undefined) {
      this.select(hit.hex); // a strike marker belongs to no mission: its hex's sheet says what is coming
      return;
    }
    if (hit && this.openMission(hit.missionId)) return;
    // on the continent a tap on a region's name goes to it; so does a tap on its ground while the hexes are too small
    if (this.continent) {
      let region = this.regions.at(sx, sy);
      if (!region && tapGoesToRegion(this.continent, this.view.zoom)) {
        const under = this.pick(sx, sy);
        region = under
          ? (this.host.state.eden.hexes.find((h) => h.q === under.q && h.r === under.r)?.region ??
            null)
          : null;
      }
      if (region) {
        if (this.selected !== null) this.select(null);
        this.zoomTo(this.viewOfRegion(region));
        return;
      }
    }
    if (this.shuttleHit(sx, sy)) {
      this.openBay();
      return;
    }
    const h = this.pick(sx, sy);
    this.select(h ? hexKey(h.q, h.r) : null);
  }

  /** Is a screen point on a shuttle's shadow beside the landing base? */
  private shuttleHit(sx: number, sy: number): boolean {
    const r = Math.max(22, 26 * this.view.zoom);
    return [this.shuttle, this.second].some((craft) => {
      if (!craft.visible) return false;
      const p = tableToScreen(this.view, this.viewport, craft.x, craft.y);
      return Math.hypot(sx - p.x, sy - p.y) <= r;
    });
  }

  // --- per frame ----------------------------------------------------------------------------------------
  /**
   * Squads, dropships and beacons: placed from the server clock every frame (a squad's walk is the mission's own
   * minutes), so they move whether or not motion is reduced; only the beacon's pulse and the dropship's bob are motion.
   */
  /** The hex a marker stands on (markers are placed on hex centres, or a little off them). */
  private hexUnder(x: number, y: number): string {
    let best = '';
    let d = Infinity;
    for (const c of this.host.state.calls?.open ?? []) {
      const [q, r] = c.hex.split(',').map(Number) as [number, number];
      const p = hexToScreen(q, r);
      const k = Math.hypot(p.x - x, p.y - y);
      if (k < d && k < 30) {
        d = k;
        best = c.hex;
      }
    }
    return best;
  }

  /** A call that was on the board a moment ago and is gone leaves its struck-out place behind. */
  private noteSpentCalls(): void {
    const open = this.host.state.calls?.open ?? [];
    for (const was of this.openCalls) {
      if (!open.some((c) => c.id === was.id)) {
        this.spentCalls.push({ hex: was.hex, archetype: was.archetype });
      }
    }
    this.openCalls = [...open];
  }

  private syncMarkers(time: number): void {
    const still = reducedMotion();
    const minute = this.host.nowMs() / 60_000;
    this.noteSpentCalls();
    this.markers = [
      ...storyMarkers(this.host.state),
      ...convoyMarkers(this.host.state, time, still),
      ...(this.host.state.missions.length ? missionMarkers(this.host.state, minute) : []),
      ...(this.host.state.aegis.attacks.length ? strikeMarkers(this.host.state, minute) : []),
    ];
    // Calls (M4k) lie under everything else, and step aside on a hex something else is on.
    if (this.host.state.calls?.open.length || this.spentCalls.length) {
      const taken = new Set<string>();
      for (const s of this.markers) taken.add(s.hex ?? this.hexUnder(s.x, s.y));
      this.markers.push(
        ...callMarkers(this.host.state, minute, time, still, taken, this.spentCalls),
      );
    }
    const live = new Set<string>();
    for (const m of this.markers) {
      live.add(m.id);
      let img = this.markerImgs.get(m.id);
      if (!img) {
        img = this.makeImage(m.key);
        this.markerImgs.set(m.id, img);
        (m.kind === 'call' || m.kind === 'call_ring' || m.kind === 'call_mark'
          ? this.callLayer
          : m.kind === 'beacon' || m.kind === 'warn' || m.kind === 'story'
            ? this.beaconLayer
            : m.kind === 'squad' || m.kind === 'force' || m.kind === 'convoy'
              ? this.squadLayer
              : this.shipLayer
        ).add(img);
      } else if (img.texture.key !== m.key) img.setTexture(m.key);
      const bob =
        m.kind === 'dropship' || m.kind === 'pods' ? wave(time, BOB_MS / (2 * Math.PI)) * 2 : 0;
      const pulse =
        m.kind === 'beacon' || m.kind === 'warn' || m.kind === 'launch'
          ? 0.8 + 0.2 * wave(time, 700 / (2 * Math.PI), 0, 1)
          : m.kind === 'story'
            ? 0.8 + 0.2 * wave(time, 900 / (2 * Math.PI), 0, 1)
            : 1;
      img.setPosition(this.snap(m.x), this.snap(m.y + bob)).setAlpha(m.alpha * pulse);
    }
    for (const [id, img] of this.markerImgs) {
      if (live.has(id)) continue;
      img.destroy();
      this.markerImgs.delete(id);
    }
  }

  /**
   * Salvage found on a hex (`salvage_found` with a hex, M4a): the pickup pops over it for about 2.5 s, rising 12 px and
   * fading out (it only fades under reduced motion).
   */
  popSalvage(key: string): void {
    const [q, r] = key.split(',').map(Number) as [number, number];
    if (
      !Number.isFinite(q) ||
      !Number.isFinite(r) ||
      !this.scene.textures.exists(edenKeys.salvagePickup)
    )
      return;
    const at = hexToScreen(q, r);
    const off = this.tall.has(key) ? { x: 22, y: -6 } : { x: 0, y: 0 };
    const img = this.makeImage(edenKeys.salvagePickup).setPosition(
      this.snap(at.x + off.x),
      this.snap(at.y + off.y),
    );
    this.beaconLayer.add(img);
    motionTween(this.scene, {
      targets: img,
      alpha: 0,
      y: img.y - (reducedMotion() ? 0 : 12),
      duration: 2500,
      ease: 'Sine.easeIn',
      onComplete: () => img.destroy(),
    });
  }

  /**
   * The ground war's one-shot markers over a hex (M4e): an orbital strike or Cinder landing plays its frames once on the
   * marker layer, and a destroyed Foundry's ruin stands in its place for a while. Under reduced motion one still frame
   * (the last) stays up briefly instead of the animation.
   */
  playGround(hexKey: string, what: 'strike' | 'drop' | 'ruin'): void {
    const [q, r] = hexKey.split(',').map(Number) as [number, number];
    if (!Number.isFinite(q) || !Number.isFinite(r)) return;
    const at = hexToScreen(q, r);
    const frames = what === 'strike' ? ORBITAL_FRAMES : what === 'drop' ? CINDER_DROP_FRAMES : 1;
    const keyOf = (f: number): string =>
      what === 'strike'
        ? edenKeys.orbitalStrike(f)
        : what === 'drop'
          ? edenKeys.cinderDrop(f)
          : edenKeys.foundryRuin;
    if (!this.scene.textures.exists(keyOf(0))) return;
    const still = reducedMotion();
    const img = this.makeImage(keyOf(still ? frames - 1 : 0)).setPosition(
      this.snap(at.x),
      this.snap(at.y),
    );
    this.beaconLayer.add(img);
    if (!still && frames > 1) {
      let f = 0;
      this.scene.time.addEvent({
        delay: 220,
        repeat: frames - 2,
        callback: () => {
          f++;
          if (img.active && this.scene.textures.exists(keyOf(f))) img.setTexture(keyOf(f));
        },
      });
    }
    motionTween(this.scene, {
      targets: img,
      alpha: 0,
      delay: what === 'ruin' ? 5000 : 220 * frames + 600,
      duration: 900,
      onComplete: () => img.destroy(),
    });
  }

  update(time: number): void {
    this.moveCamera(time);
    if (!this.shownFlag) return;
    this.syncMarkers(time);
    this.syncCovering(time);
    this.applySignalOverlay();
    this.updateSignal(time);
    if (reducedMotion()) return;
    for (const p of this.pulses) {
      const k = 0.5 + 0.5 * wave(time, PULSE_MS / (2 * Math.PI), p.phase);
      p.img.setAlpha(p.base * (0.55 + 0.45 * k));
      if (!this.pixel) p.img.setScale(1 + 0.06 * k);
    }
    const bob = wave(time, BOB_MS / (2 * Math.PI)) * 2.5;
    const landing = this.host.state.eden.landing.split(',').map(Number) as [number, number];
    const at = hexToScreen(landing[0], landing[1]);
    this.shuttle.setPosition(
      this.snap(at.x + SHUTTLE_OFFSET.x),
      this.snap(at.y + SHUTTLE_OFFSET.y + bob),
    );
    // out of step with the first
    this.second.y = this.snap(at.y + SECOND_OFFSET.y - bob);
  }

  /** Covering fire frames over the shuttle while the next run will fly it (chosen, and a staffed Point Defense is ready). */
  private syncCovering(time: number): void {
    const state = this.host.state;
    const on = state.eden.shuttle.order === 'covering' && coveringReady(state, state.minute);
    this.covering.setVisible(on);
    if (!on) return;
    const frame = loopFrame(time, COVERING_MS, COVERING_FRAMES);
    const key = edenKeys.covering(frame);
    if (this.covering.texture.key !== key) this.covering.setTexture(key);
    this.covering.setPosition(this.shuttle.x, this.shuttle.y);
  }

  // --- the keyboard (M4h) -------------------------------------------------------------------------------
  /** Step the selection to the next hex that way, and keep it in view. */
  cursorMove(dx: number, dy: number): CursorSpot | null {
    const at = (key: string) => {
      const [q, r] = key.split(',').map(Number) as [number, number];
      return hexToScreen(q, r);
    };
    const next =
      step([...this.known], this.selected, at, dx, dy, hexToScreen(0, 0)) ?? this.selected;
    if (next === null) return null;
    this.select(next);
    return this.cursorSpot();
  }

  cursorSpot(): CursorSpot | null {
    const key = this.selected;
    const p = key === null ? null : this.hexPoint(key);
    if (key === null || !p) return null;
    const title = hexSheetModel(
      this.host.state,
      key,
      checkMinute(this.host.state, this.host.nowMinute()),
      this.host.nowMs(),
    )?.rows.find((r) => r.kind === 'title');
    const s = 24 * this.view.zoom;
    return { label: title?.text ?? key, rect: { x: p.x - s, y: p.y - s, w: s * 2, h: s * 2 } };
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
      sheetKind: this.mode.kind,
      markers: this.markers.map((m) => ({
        id: m.id,
        kind: m.kind,
        x: m.x,
        y: m.y,
        alpha: m.alpha,
      })),
    };
  }

  /** Screen position of a mission's marker body (dev hook and tests). */
  markerPoint(missionId: string): { x: number; y: number } | null {
    const m =
      this.markers.find((k) => k.missionId === missionId && k.kind === 'beacon') ??
      this.markers.find((k) => k.missionId === missionId && k.kind === 'squad');
    return m ? tableToScreen(this.view, this.viewport, m.x, m.y - 26) : null;
  }

  /** The region names on the table, the zoom button's centre and whether the continent is in view (dev hook). */
  regionDebug() {
    return {
      continent: this.continent,
      labels: this.regions.snapshot(),
      zoomButton: this.zoomButton.visible ? { x: this.zoomButton.x, y: this.zoomButton.y } : null,
    };
  }

  /** Screen centre of a shuttle-strip button: a run order or the Bay (dev hook and tests). */
  stripPoint(which: 'standard' | 'burn' | 'chaff' | 'bay'): { x: number; y: number } | null {
    return this.strip.buttonPoint(which);
  }

  /** Screen centre of the shuttle's shadow on the table (dev hook and tests). */
  shuttlePoint(): { x: number; y: number } {
    return tableToScreen(this.view, this.viewport, this.shuttle.x, this.shuttle.y);
  }

  /** Screen centre of a strike marker by kind (dev hook and tests). */
  strikePoint(kind: 'warn' | 'pods' | 'force' | 'launch'): { x: number; y: number } | null {
    const m = this.markers.find((k) => k.kind === kind);
    return m ? tableToScreen(this.view, this.viewport, m.x, m.y) : null;
  }

  pickRow(i: number): boolean {
    return this.picker.pick(i);
  }
}
