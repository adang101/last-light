import Phaser from 'phaser';
import { ColonistMore } from './ColonistMore';
import type { StrikeLine } from '../aegis/strikeText';
import { dropDeadFx, salvageFxBatch } from './salvageFx';
import { t } from '../../i18n';
import { onLocaleChange } from '../../i18n';
import { devColonyStart, stageBossBattle } from './devStory';
import { OpeningUi } from '../opening/OpeningUi';
import type { OpeningHost } from '../opening/OpeningUi';
import type { OpeningSky } from '../opening/OpeningSky';
import { openingSky } from '../opening/skyState';
import { startHangarBattle } from '../battle/missionFlow';
import { dropHangar, hangarStart, readHangar } from '../battle/hangarBattle';
import { StoryUi } from '../story/StoryUi';
import { ConvoyStrip } from '../story/ConvoyStrip';
import { CallsUi } from '../calls/CallsUi';
import { Button } from '../ui/Button';
import { callChipModel, callNews } from '../calls/model';
import { convoyStrip } from '../story/actTwoModel';
import type { StoryHost } from '../story/StoryUi';
import { loadStoryArt } from '../story/artSource';
import { researchArt } from '../research/artSource';
import { soldierArt } from '../soldiers/artSource';
import { SoldierPickers } from '../soldiers/SoldierPickers';
import { preferSoldier } from '../soldiers/soldierNews';
import type { CraftRoom } from '../soldiers/armoryModel';
import { ResearchView } from '../research/ResearchView';
import type { ResearchHost } from '../research/ResearchView';
import { RESEARCH_EVENT_H } from '../research/ResearchView';
import { labAtWork, newsFor } from '../research/researchModel';
import { storyMemory } from '../story/storyMemory';
import { topStoryNews } from '../story/storyNews';
import { DIG_MINUTES_PER_LAYER, MAX_LAYERS } from '../../data/colony/balance';
import {
  FORWARD_SECTIONS,
  GUN_BARREL,
  SHIP_COLUMNS,
  forwardSectionOf,
  isShipCell,
} from '../../data/colony/shipGrid';
import { cellOpen, decksOf, sectionLock, sectionOpen } from '../../shared/colony/grid';
import { LADDER_X } from './commute';
import { hash2 } from '../art/draw';
import { isWrecked } from '../../shared/vault/rooms';
import { type Backend, createBackend } from '../../services/backend';
import { ColonySession, FLUSH_MS } from '../../services/colonySession';
import { createColonySync, NewerGameError } from '../../services/colonySync';
import { showSetAsideNotice, showUpdateNotice } from '../ui/pageNotice';
import { SupabaseBackend } from '../../services/backend';
import type { StoreServer } from '../../services/colonySync';
import { applyAction, isCrew, markSeen, simulate } from '../../shared/colony';
import { campaignView } from '../../shared/colony';
import type { Tier } from '../../shared/colony';
import { buildColonyReport, shouldReport } from '../../shared/colony/report';
import type { ColonyReport } from '../../shared/colony/report';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  OpeningStep,
  Room,
  RoomTypeId,
} from '../../shared/colony';
import { trayResource } from '../../shared/colony/core';
import { getRoomDef } from '../../data/colony/rooms';
import { loopFrame, motionStep, motionTween, reducedMotion, wave } from '../motion';
import { relaxedTimersAction, rememberRelaxedTimers } from './relaxedPreference';
import { BACKEND_KEY } from '../scenes/BootScene';
import {
  clearSavedBattle,
  loadMissionBattle,
  missionBattleKey,
  type SavedBattle,
} from '../battle/battleSave';
import { EVENT_H, SquadsView } from '../squads/SquadsView';
import type { SquadsHost } from '../squads/SquadsView';
import { alertSheetRows } from '../aegis/alertText';
import { hasFlag } from '../../shared/campaign/state';
import { WREN_SIGNAL_FLAG } from '../../shared/signal/actions';
import { signalOn } from '../../shared/signal/state';
import { signalRoomFx, signalSheetButtons, signalSheetRows } from '../signal/signalText';
import type { SignalRoomFx } from '../signal/signalText';
import { topNews } from '../aegis/aegisNews';
import { strikeLines } from '../aegis/strikeText';
import type { StrikeActionId } from '../aegis/strikeText';
import { StrikeUi } from '../aegis/StrikeUi';
import { MissionUi } from '../squads/MissionUi';
import { GroundRoomFxLayer } from '../ground/GroundRoomFx';
import { groundWarOn } from '../../shared/ground/effects';
import {
  eventCardActions,
  eventCardRows,
  nextTimersMode,
  razedFoundry,
  timersMode,
} from '../ground/groundModel';
import { afterAction } from '../squads/afterAction';
import type { ResolvedEvent } from '../squads/afterAction';
import { missionStripLine } from '../squads/missionSheet';
import { startMissionBattle } from '../battle/missionFlow';
import {
  fileDueReport,
  queueReport,
  readPending,
  type MissionHost,
} from '../battle/missionHandoff';
import { setBackdropCanvas } from '../ui/backdrop';
import { HoloRect } from '../ui/holo';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP, fontPx, textScale } from '../ui/theme';
import {
  BAY_INSET,
  CELL_H,
  CELL_W,
  ROOM_PAD_TOP,
  COLONIST_H,
  COLONIST_W,
  GRID_X0,
  LIFT_CAR_H,
  LIFT_CAR_W,
  LIFT_HEAD_H,
  LIFT_W,
  SLAB_H,
  colonistVariant,
  colonyKeys,
  rockVariant,
  roomArtTiers,
  LAB_ACTIVE_FRAMES,
  CORE_FRAMES,
  COMMS_FRAMES,
  DEFENSE_ICON,
  DEFENSE_ICONS,
  ICON_INC,
  INCIDENT_ICONS,
  stockTextures,
} from './art';
import { replaceWithPixel } from '../pixel/icons/textures';
import { RESOURCE_IDS } from '../../shared/colony/types';
import type { Colonist } from '../../shared/colony/types';
import type { Outfit } from '../pixel/ship/colonist';
import { chooseColonyArt, loadColonyArt } from './artSource';
import {
  RING_KEY,
  SPACE_KEY,
  SPACE_TILE_SIZE,
  ensureColonistArt,
  ensureRoomArt,
  isPixelColony,
  outfitFor,
  prepareColonists,
  roomFgKey,
  roomOffKey,
  roomWindows,
} from './pixelArt';
import { ColonySky } from './ColonySky';
import { HullView, prepareHull } from './HullView';
import {
  boundsAt,
  HULL_Y,
  hullLook,
  roomsBounds,
  seesWhole,
  shipBox,
  shipShape,
  wholeView,
  wingHangarAt,
} from './shipHull';
import { createColonyClock } from './clock';
import type { ColonyClock } from './clock';
import { planActors } from './colonyActors';
import { IncidentFx } from './IncidentFx';
import { crewCandidates, sendCrewBlock } from './incidentModel';
import { linkChanges } from '../../shared/eden/roads';
import { settlementName } from './reportText';
import { hullBayAt, hullBayRect } from './hullBays';
import type { HullBayId } from './hullBays';
import { baySheetModel } from './baySheet';
import { actTwoOn } from '../eden/actTwoSheet';
import type { SheetModel } from '../eden/sheetModel';
import { roomSheetRows } from './roomSheet';
import type { ActorPlan } from './colonyActors';
import { LiftCar, commuteMode, planCommute } from './commute';
import type { Spot, Step } from './commute';
import { COLONY_SLOT } from './colonySave';
import { setLastSlot } from './colonySlots';
import { roomStatuses, signText } from './roomStatus';
import type { RoomStatus } from './roomStatus';
import { drawStatusLight } from './statusLight';
import {
  colonistRows,
  constructionProgress,
  eventText,
  fullName,
  roomName,
  topBarModel,
} from './colonyText';
import { DetailPanel, EventLine, HUD_DEPTH, OPEN_TABS, TAB_H, TabBar, TopBar } from './ColonyHud';
import type { TabId } from './ColonyHud';
// --- M2d build half: imports
import { BuildMenu } from './BuildMenu';
import { ActionCluster, ModeBanner } from './ColonyControls';
import { pickBuilder, pickSpot, validBuildSpots, validMoveSpots } from './buildPlan';
import { tapHitsControl } from './interaction';
import type { ColonyUiHost, Mode, PanelAction } from './interaction';
import { colonistPanelActions } from './peopleActions';
import { roomPanelActions } from './roomActions';
// --- end M2d build half: imports
import { PeopleUi } from './PeopleUi';
import { ShipUi } from './ShipUi';
import { CodexFlow, type FlowHost } from '../codex/flow';
import { setStoreClient } from '../store/client';
import { devStoreMode } from '../store/devStore';
import { StoreUi, type StoreHost } from '../store/StoreUi';
import { goTo, type Places } from '../notices/go';
import { wallHit } from './shipModel';
import { armedIds, hasChapel } from '../../shared/vault';
import { EdenView } from '../eden/EdenView';
import type { EdenHost } from '../eden/EdenView';
import { chooseEdenArt, loadEdenArt } from '../eden/artSource';
import { pickPerson } from './feel/pick';
import { TipCard } from './TipCard';
import { applyFontChoice } from '../ui/fonts';
import { TipEngine } from './tips';
import type { TipId } from './tips';
import { ReportPanel } from './ReportPanel';
import type { ReportPlace } from './ReportPanel';
import { demoReport } from './demoReport';
import { lookupFrom, reportModel } from './reportText';
import {
  DEFAULT_ZOOM_INDEX,
  LAYER_PITCH,
  LIFT_BOARD_X,
  cellAt,
  WORLD_W,
  ZOOM_LEVELS,
  pixelZoomLevels,
  useZoomLevels,
  zoomLevels,
  AFT_W,
  BULKHEAD_W,
  BULKHEAD_X,
  LIFT_X,
  columnX,
  floorDeck,
  footCover,
  hasSlab,
  inRoom,
  liftCarX,
  cellRect,
  colonistBounds,
  centerOn,
  clampView,
  floorY,
  layerTop,
  liftStopY,
  worldToScreen,
  nearestZoomIndex,
  roomArtRect,
  useBounds,
  roomRect,
  screenToWorld,
  slabRect,
} from './layout';
import type { Rect, View, Viewport } from './layout';
import { TRAY_SIZE, colonistFrameNames } from './placeholderArt';
import {
  clampScroll,
  drive,
  flyTo,
  goTo as camGoTo,
  newCamera,
  zoomToShow,
  spotView,
  openingZoom,
  rectShows,
  stepCamera,
  zoomTo,
  type Camera,
  type Cover,
} from './feel/camera';
import { ShipInput, type ShipInputHost, type Target } from './feel/ShipInput';
import { CarryView, type Offer } from './feel/CarryView';
import { dropPlan, type DropPlan } from './feel/assign';
import { HoverCard } from './feel/HoverCard';
import { personHover, roomHover, type HoverModel } from './feel/hoverModel';
import { KeysCard } from './feel/KeysCard';
import { nextUrgent, shortcutFor, type Shortcut, type Urgent } from './feel/shortcuts';
import {
  CHEER_MS,
  CLIMB_MS,
  RUN_SPEED,
  TURN_MS,
  WALK_FRAME_MS,
  WALK_SPEED,
  cheerLift,
  climbLift,
  fallDone,
  landSquash,
  startFall,
  stepFall,
  turnWidth,
  turnedOver,
  pickMotion,
  secondSpell,
  type Fall,
} from './feel/crewMotion';
import { CrewArt } from './feel/crewArt';
import {
  DANGLE_GRIP,
  FOAM,
  FOAM_AT,
  MOTION_FOOT,
  MOTION_H,
  MOTION_W,
  CREW_MOTIONS,
  motionFrame,
  secondWork,
} from '../pixel/ship/crewMotions';
import { colonistLook, type ColonistLook } from '../pixel/ship/colonist';
import { collectAllModel } from './buildPlan';
import { modalUp, mute } from '../access/model';
import { setCursor, step, type BoardCursor, type CursorSpot } from '../access/cursor';
import { HULL_BAYS } from './art';
import { announceWarnings } from '../access/announce';

const SYNC_MS = 1000;
/** The Eden art starts baking this long after the colony opens, so the Map tab is ready when tapped. */
const EDEN_PRELOAD_MS = 2500;
/** Wide layout (side panel) from this width up. */
const WIDE_W = 820;
const UI_POWEROFF_KEY = 'colony.ui.poweroff';
const MAX_EVENTS = 500;
/** Two taps this close in time and place are a double-tap. */
const DOUBLE_TAP_MS = 380;
const DOUBLE_TAP_PX = 40;
/** Collect feedback: the "+N" rise and the tray icon's flight to its chip. */
const COLLECT_FX_MS = 600;
/** Below this zoom the sign plates drop their staffing pips. */
const PIPS_MIN_ZOOM = 0.65;
/** A tray at least this full makes a collect worth a cheer. */
const GOOD_TRAY = 0.75;
/** A tapped room's bounce of light. */
const TAP_FX_MS = 260;
const AMBIENT_MS = 90;
const RESOURCE_COLOR: Record<string, number> = {
  rations: 0x9bb35c,
  alloys: 0xb7c0c8,
  data: 0x6fc4d8,
  cryo: 0xa8dcff,
};
const SIGN_W = 140;
const SIGN_H = 22;

type Selection =
  | { kind: 'room'; id: string }
  | { kind: 'colonist'; id: string }
  /** A bay on the outer hull (M4f): the Cryo Bay or the Shuttle Bay. */
  | { kind: 'bay'; id: HullBayId }
  | null;

interface RoomView {
  img: Phaser.GameObjects.Image;
  scaffolds: Phaser.GameObjects.Image[];
  /** In the viewport: its pictures are made and worked on only then. */
  shown: boolean;
  glyph: Phaser.GameObjects.Image;
  tray: Phaser.GameObjects.Image;
  trayBase: number;
  key: string;
  scaffoldKey: string;
  trayKey: string;
  dim: boolean;
  /** P6 pixel art: the room's foreground (over the crew, shifted against the camera) and its windows' starfield. */
  fg: Phaser.GameObjects.Image | null;
  wins: Phaser.GameObjects.TileSprite[];
  /** The room art key the foreground and windows belong to. */
  artKey: string;
  /** The stencilled code and number on the sign plate; the plate itself is drawn in `drawSigns`. */
  sign: Phaser.GameObjects.Text;
  signText: string;
}

/** A colonist's trip to a new room (the rules already moved them; this is only what is shown). */
interface Route {
  steps: Step[];
  i: number;
  stage: 'walk' | 'wait' | 'ride' | 'fade';
  /** Seat in the car while riding (0..3). */
  slot: number;
  /** Fade: ms into the fade out and in. */
  t: number;
  /** Where a faded colonist reappears, and whether they already have. */
  to: { x: number; layer: number };
  swapped: boolean;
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
  /** The layer the colonist is on now (the plan's layer except on a trip). */
  layer: number;
  route: Route | null;
  /** The sprite's own scale: squashes and turns are shares of it. */
  sx: number;
  sy: number;
  /** The way the sprite faces on screen, and how far into turning round it is (ms; -1: not turning). */
  face: 1 | -1;
  turn: number;
  /** Dropped from the hand, falling to the floor. */
  fall: Fall | null;
  /** Ms into a hop of joy, or -1. */
  cheer: number;
  /** Stepping up into the lift car. */
  climb: { t: number; x: number; y: number } | null;
  /** Their own sheet, what the motions' textures are kept under. */
  sheet: string;
  /** Place among those in the same room, and how long they have worked (which way of working is due). */
  slot: number;
  worked: number;
  /** Ms into the stagger of a fresh hit, or -1. */
  stagger: number;
  hurt: boolean;
  /** Carrying this hurt colleague; `own` is the bearer's own plan, to go back to. */
  bearing: string | null;
  own: ActorPlan | null;
}

const FRAMES: Record<'idle' | 'walk' | 'work', string[]> = {
  idle: colonistFrameNames().filter((n) => n.startsWith('idle')),
  walk: colonistFrameNames().filter((n) => n.startsWith('walk')),
  work: colonistFrameNames().filter((n) => n.startsWith('work')),
};

/** Events the Aegis news turns into a toast of their own (aegisNews.ts). */
const AEGIS_TOASTED: ReadonlySet<ColonyEvent['type']> = new Set([
  'counterattack_resolved',
  'hex_contest_ended',
  'settlement_lost',
  'shuttle_intercepted',
  'shuttle_grounded',
  'shuttle_rebuilt',
  'alert_changed',
]);

/** The last event worth a line: an auto-resolved or extracted mission has its own toast and a contact has its banner, so their lines would only say it again. */
function lastNews(events: readonly ColonyEvent[]): ColonyEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type === 'mission_contact') continue; // the banner says it
    if (e.type === 'counterattack_warning') continue; // so does the strike banner
    if (AEGIS_TOASTED.has(e.type)) continue; // the Aegis news has its toast
    if (e.type === 'story' && topStoryNews([e])) continue; // so does the story's news: one toast, not two
    if (!(e.type === 'mission_resolved' && (e.auto || e.extracted))) return e;
  }
  return undefined;
}

/** M4c: while boarders are aboard, the crew the Armory arms (and soldiers) carry rifles. */
const armedNow = (state: ColonyState, id: string): boolean =>
  state.vault.incidents.some((i) => i.kind === 'boarding') && armedIds(state).has(id);

/** A mouse or trackpad is at hand: buttons show their keys. */
const hasMouse = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

const typingNow = (): boolean => {
  const el = document.activeElement;
  return !!el?.closest?.('input, textarea, select, [contenteditable="true"]');
};

/** The room round a story chip (StoryUi's own edge). */
const CHIP_GAP = 8;

/** The colony cutaway: rooms, colonists, the top bar and the read-only detail panels (M2c). */
export class ColonyScene extends Phaser.Scene implements ColonyUiHost {
  private backend!: Backend;
  private clock!: ColonyClock;
  /** Above 1 (dev `?colonySpeed=N`): a throwaway run, never saved. */
  private speed = 1;
  /** The colony as last simulated (read-only for the UI: changes go through `dispatch`). */
  state!: ColonyState;
  private readonly eventLog: ColonyEvent[] = [];
  private alive = false;
  private ready = false;
  /** Bumped by every `create()`: an await that began in an earlier run must not touch this one. */
  private run = 0;
  private loadingLabel?: Phaser.GameObjects.Text;

  // world
  private world!: Phaser.GameObjects.Container;
  private layerBg!: Phaser.GameObjects.Container;
  private layerRooms!: Phaser.GameObjects.Container;
  /** P6: the starfield behind room windows (under the rooms) and the rooms' foregrounds (over the crew). */
  private layerWin!: Phaser.GameObjects.Container;
  private layerFore!: Phaser.GameObjects.Container;
  private layerAmbient!: Phaser.GameObjects.Container;
  private layerActors!: Phaser.GameObjects.Container;
  private layerFx!: Phaser.GameObjects.Container;
  private layerNotes!: Phaser.GameObjects.Container;
  /** The ship round the rooms, and the sky behind her. */
  private hull!: HullView;
  private space!: ColonySky;
  /** The words over the rooms show, and the view rests on all of her. */
  private words = true;
  private atWhole = false;
  /** M3e: incident fx under the colonists (fire, Wrecked) and over them (markers, badges, the lance); the Vigil in the sky. */
  private layerIncUnder!: Phaser.GameObjects.Container;
  private layerIncOver!: Phaser.GameObjects.Container;
  private layerSky!: Phaser.GameObjects.Container;
  private incidentFx!: IncidentFx;
  private story!: StoryUi;
  private opening!: OpeningUi;
  /** The opening's own sky (slip nine, then the dark), until the ship is over Eden. */
  private sky: OpeningSky | null = null;
  private cellImages: (Phaser.GameObjects.Image | null)[][] = [];
  private ladderG!: Phaser.GameObjects.Graphics;
  private cellKeys: string[][] = [];
  private roomViews = new Map<string, RoomView>();
  private actors = new Map<string, Actor>();
  private fx!: Phaser.GameObjects.Graphics;
  private signG!: Phaser.GameObjects.Graphics;
  private ambientG!: Phaser.GameObjects.Graphics;
  private ambientAt = -1000;
  private signsMini = false;
  private statuses = new Map<string, RoomStatus>();
  private lift = new LiftCar(0);
  private carImg!: Phaser.GameObjects.Image;
  private liftShaft: Phaser.GameObjects.Image[] = [];
  private liftRock: Phaser.GameObjects.Image[] = [];
  private liftSlab: Phaser.GameObjects.Image[] = [];
  private liftPit!: Phaser.GameObjects.Image;
  private idleHomes = new Map<string, string>();
  private lastTap: { at: number; x: number; y: number; roomId: string } | null = null;
  private ring!: Phaser.GameObjects.Graphics;
  private digLabel!: Phaser.GameObjects.Text;
  private zone!: Phaser.GameObjects.Zone;

  // hud
  private topBar!: TopBar;
  private tabBar!: TabBar;
  private panel!: DetailPanel;
  private eventLine!: EventLine;
  /** M2d people: roster, room list and worker list overlays. */
  private people!: PeopleUi;
  /** M4b: the craft, trainee and armory lists a room sheet opens. */
  private soldierUi!: SoldierPickers;
  private shipUi!: ShipUi;
  /** The bell and the Codex (M4h). */
  private codex!: CodexFlow;
  private storeUi!: StoreUi;
  private colonistMore!: ColonistMore;
  /** M2e: the "While you were away" sheet. */
  private report!: ReportPanel;
  /** M2f: first-time tips (engine remembers what was shown on this device; the card draws one). */
  private tips = new TipEngine();
  private tipCard!: TipCard;
  private tipSelected = false;
  private signalTold = false;

  // camera and the hand (M4k)
  private cam: Camera = newCamera({
    scrollX: 0,
    scrollY: 0,
    zoom: ZOOM_LEVELS[DEFAULT_ZOOM_INDEX],
  });
  private viewport: Viewport = { x: 0, y: 0, w: 1, h: 1 };
  /** The zoom the ship opens at (F goes back to it). */
  private openZoom: number = ZOOM_LEVELS[DEFAULT_ZOOM_INDEX];
  /** P6: the colony is drawn by the pixel source (integer zoom, parallax windows, per-colonist sheets). */
  private pixel = false;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private shipInput: ShipInput | null = null;
  /** The person in the hand: who, and where the pointer is. */
  private carry: { id: string; x: number; y: number; offered: boolean } | null = null;
  private carryView!: CarryView;
  /** M4k: the crew's motion strips, the foam of each dousing hand, and the incidents already seen. */
  private crewArt!: CrewArt;
  private foams = new Map<string, Phaser.GameObjects.Image>();
  private struckSeen = new Set<string>();
  private layerCarry!: Phaser.GameObjects.Container;
  private hoverG!: Phaser.GameObjects.Graphics;
  private hoverCard!: HoverCard;
  private hovered: (Target & { x: number; y: number }) | null = null;
  private keysCard!: KeysCard;
  private keysBtn!: Button;
  /** Rooms answering a tap with a bounce of light: the room and how long ago. */
  private taps: { roomId: string; t: number }[] = [];
  private urgent: Urgent | null = null;
  private selection: Selection = null;
  // --- M2d build half: fields
  /** What a tap means right now. Change it with `setMode`. */
  mode: Mode = { kind: 'browse' };
  private cluster!: ActionCluster;
  private banner!: ModeBanner;
  private buildMenu!: BuildMenu;
  private spotCache: {
    state: ColonyState;
    mode: Mode;
    spots: { layer: number; x: number; merges: boolean }[];
    width: number;
    decks: number;
  } | null = null;
  private spotNotes: Phaser.GameObjects.Text[] = [];
  // --- end M2d build half: fields
  private session!: ColonySession;
  /** M3b2: which view the tab bar shows. The war table lives in `eden` once its art is loaded. */
  private tab: TabId = 'colony';
  private eden?: EdenView;
  private edenLoading = false;
  private edenLoadingLabel?: Phaser.GameObjects.Text;
  /** The colony cutaway was not redrawn while the Map tab was open; `setTab('colony')` catches it up. */
  private colonyStale = false;
  /** What the map layout was last computed for, so the per-second refresh lays out only on a change. */
  private sheetKey = '';
  private mapSig = '';
  private hiddenHandler = () => {
    if (document.visibilityState === 'hidden') void this.flush();
    else {
      this.tick();
      void this.flush(true);
    }
  };

  /** The colony slot to play (0..2), passed by the title screen. */
  private slot = COLONY_SLOT;

  constructor() {
    super('Colony');
  }

  /** Mission battles (M3c): the hex to select on the Map tab on arrival, and a mission to fight at once (dev demo). */
  private openMapHex: string | null = null;
  private autoBattle: string | null = null;
  private squads!: SquadsView;
  private research!: ResearchView;
  /** The Lab's research overlay per room id (M4a): shown while a node runs. */
  private labFx = new Map<string, Phaser.GameObjects.Image>();
  /** The Signal's working frames over a Dampener Core and a Comms Array (M4d), by room id. */
  private signalFx = new Map<string, { img: Phaser.GameObjects.Image; fx: SignalRoomFx }>();
  private groundFx!: GroundRoomFxLayer;
  private missionUi!: MissionUi;
  private strikeUi!: StrikeUi;
  private convoyStrip!: ConvoyStrip;
  private callsUi!: CallsUi;
  /** The tap path for pinch and wheel, over the cutaway and the war table. */
  private zoomBtn!: Button;
  /** Which calls' notices have been said this session. */
  private readonly callsSaid = new Set<string>();
  /** A mission to open on the Map tab once the war table has loaded (the banner, or a soldier's sheet). */
  private mapMissionPending: string | null = null;
  /** The unfinished battles found for this colony's missions that are in battle, by mission. */
  private savedBattles = new Map<string, SavedBattle>();
  private starting = false;

  /** Came from Act I's ending or the title to open Act II (M4g). */
  private beginActTwo = false;
  /** A colony of this account is past the opening (asked of the saves before a new one starts). */
  private flownAccount = false;

  /** Dev link: the opening step to begin at. */
  private openingAt: OpeningStep | null = null;

  /** Set by a restart out of Settings (M4h): the tab and the list's place to come back to. */
  private reopenSettings: { tab: TabId; at: number } | null = null;

  init(data?: {
    slot?: number;
    openMapHex?: string | null;
    autoBattle?: string | null;
    beginActTwo?: boolean;
    settings?: { tab: TabId; at: number };
    openingAt?: OpeningStep;
  }): void {
    this.openingAt = data?.openingAt ?? null;
    this.reopenSettings = data?.settings ?? null;
    this.beginActTwo = data?.beginActTwo === true;
    this.openMapHex = data?.openMapHex ?? null;
    this.autoBattle = data?.autoBattle ?? null;
    this.savedBattles = new Map();
    this.starting = false;
    const slot = data?.slot;
    this.slot =
      typeof slot === 'number' && Number.isInteger(slot) && slot >= 0 && slot < 3
        ? slot
        : COLONY_SLOT;
  }

  // --- lifecycle ---------------------------------------------------------------------------------------
  /**
   * Phaser reuses one scene object across `scene.start`, so field initialisers run once: everything a run
   * keeps (as opposed to what `buildWorld` and `buildHud` create) is put back here, at the start of every run.
   */
  private resetRun(): void {
    this.run++;
    this.eventLog.length = 0;
    this.loadingLabel = undefined;
    this.cellImages = [];
    this.cellKeys = [];
    this.roomViews = new Map();
    this.actors = new Map();
    this.ambientAt = -1000;
    this.signsMini = false;
    this.statuses = new Map();
    this.lift = new LiftCar(0);
    this.liftShaft = [];
    this.liftRock = [];
    this.liftSlab = [];
    this.words = true;
    this.atWhole = false;
    this.idleHomes = new Map();
    this.lastTap = null;
    this.tips = new TipEngine();
    this.tipSelected = false;
    this.signalTold = false;
    this.cam = newCamera({ scrollX: 0, scrollY: 0, zoom: zoomLevels()[DEFAULT_ZOOM_INDEX]! });
    this.viewport = { x: 0, y: 0, w: 1, h: 1 };
    this.openZoom = zoomLevels()[DEFAULT_ZOOM_INDEX]!;
    this.keys = {};
    this.shipInput = null;
    this.carry = null;
    this.hovered = null;
    this.foams = new Map();
    this.struckSeen = new Set();
    this.taps = [];
    this.urgent = null;
    this.selection = null;
    this.linkBoard = null;
    this.mode = { kind: 'browse' };
    this.spotCache = null;
    this.spotNotes = [];
    this.speed = 1;
    this.tab = 'colony';
    this.eden = undefined;
    this.edenLoading = false;
    this.edenLoadingLabel = undefined;
    this.colonyStale = false;
    this.mapSig = '';
    this.mapMissionPending = null;
    this.mapHexPending = null;
    this.mapBayPending = false;
    this.mapBriefPending = null;
    this.mapAssaultPending = null;
    this.savedBattles = new Map();
    this.labFx = new Map();
    this.signalFx = new Map();
    this.starting = false;
  }

  create(): void {
    this.resetRun();
    setupCamera(this);
    this.alive = true;
    this.ready = false;
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.paintBackdrop();
    const { w, h } = viewSize(this);
    this.loadingLabel = this.add
      .text(w / 2, h / 2, t('ui.boot.loading'), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(20),
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.onShutdown());
    void this.start();
  }

  private async start(): Promise<void> {
    const run = this.run;
    this.backend = (this.registry.get(BACKEND_KEY) as Backend | undefined) ?? createBackend();
    const setup = createColonyClock(location.search, import.meta.env.DEV);
    this.speed = setup.speed;
    // The dev switch for the store's screens (local backend only). The test keeps the fake provider out of builds.
    let server: StoreServer | undefined;
    setStoreClient(null);
    if (import.meta.env.DEV) {
      const mode = devStoreMode(location.search, true, !(this.backend instanceof SupabaseBackend));
      if (mode) {
        const { fakeStore } = await import('../store/fakeStore');
        const fake = fakeStore(mode);
        setStoreClient(fake.client);
        server = fake;
      }
    }
    if (!this.alive || run !== this.run) return;
    const sync = createColonySync(
      this.backend,
      devColonyStart(location.search, import.meta.env.DEV),
      server,
    );
    this.session = new ColonySession({
      sync,
      slot: this.slot,
      storage: localStorage,
      signIn: () => this.backend.signInGuest(),
    });
    // The first load needs the server (or a cached colony from an earlier visit); retry until it answers.
    for (;;) {
      try {
        this.state = await this.session.open();
        if (this.session.setAside) showSetAsideNotice();
        setLastSlot(this.slot);
        break;
      } catch (err) {
        if (err instanceof NewerGameError) {
          // trying again cannot help: only the newer page can read this colony
          this.loadingLabel?.setText('');
          showUpdateNotice();
          return;
        }
        console.warn('[colony] could not reach the server', err);
        this.loadingLabel?.setText(t('ui.colony.sync.need_connection'));
        await new Promise((r) => setTimeout(r, 3000));
        if (!this.alive || run !== this.run) return;
      }
    }
    // the ship round the rooms is painted by a worker while the rooms are painted here
    const hull = prepareHull(
      this,
      hullLook(this.state),
      () => new Promise((done) => setTimeout(done, 0)),
      () => this.alive && run === this.run,
    );
    const boss = import.meta.env.DEV ? new URLSearchParams(location.search).get('storyBoss') : null;
    if (boss === '1' || boss === 'plough') {
      this.state = stageBossBattle(this.state, boss === 'plough' ? 'plough' : 'kel_vas');
    }
    // ?colonySpeed (dev) is a throwaway run on its own clock; otherwise the server clock rules.
    this.clock = this.speed > 1 ? setup.clock : this.session.clock;
    const webgl = this.game.renderer.type === Phaser.WEBGL;
    const source = await chooseColonyArt({ webgl, search: location.search });
    await loadColonyArt(this, DPR, source);
    this.pixel = isPixelColony(this);
    useZoomLevels(this.pixel ? pixelZoomLevels(DPR) : ZOOM_LEVELS);
    useBounds((zoom) => this.worldAt(zoom));
    if (this.pixel)
      await prepareColonists(
        this,
        this.state.colonists.map((c) => this.crewLook(c)),
      );
    await loadStoryArt(this, DPR);
    await researchArt.load(this, DPR);
    await soldierArt.load(this, DPR);
    // P3: the stock, tray and incident icons are pixel art, whichever source made the rooms
    replaceWithPixel(
      this,
      [
        ...stockTextures(),
        ...RESOURCE_IDS.map((r) => ({ key: colonyKeys.tray(r), w: TRAY_SIZE })),
        ...INCIDENT_ICONS.map((k) => ({ key: colonyKeys.incident(k), w: ICON_INC })),
        ...DEFENSE_ICONS.map((k) => ({ key: colonyKeys.defenseIcon(k), w: DEFENSE_ICON })),
      ],
      DPR,
    );
    this.makeUiTextures();
    const outside = this.pixel ? openingSky(this.state.campaign) : null;
    if (!(await hull) || !this.alive || run !== this.run) return;
    this.sky = null;
    if (outside) {
      const { OpeningSky } = await import('../opening/OpeningSky');
      this.sky = await OpeningSky.open(this, outside);
    }
    if (!this.alive || run !== this.run) return;
    this.loadingLabel?.destroy();
    this.loadingLabel = undefined;
    if (this.state.campaign.mode === 'unstarted') {
      try {
        this.flownAccount = (await sync.list()).slots.some((x) => x?.flown === true);
      } catch {
        this.flownAccount = false; // offline: what this device remembers still counts
      }
      if (!this.alive || run !== this.run) return;
    }
    this.buildWorld();
    this.buildHud();
    this.bindInput();
    this.ready = true;
    this.sync(true);
    if (this.openingAt && this.state.campaign.mode === 'unstarted') {
      this.dispatch({ type: 'beginPrologue' });
      if (this.openingAt !== 'slip') this.dispatch({ type: 'skipOpening', to: this.openingAt });
    }
    this.openingAt = null;
    // a new colony tells its story when the player taps Begin on the opening card (the clock does not run before);
    // an existing one is a sandbox and never sees it
    this.layout();
    this.frameColony();
    this.applyView();
    const relaxed = relaxedTimersAction(this.state); // chosen on this device, perhaps from the title (M4h)
    if (relaxed) this.dispatch(relaxed);
    this.time.addEvent({ delay: SYNC_MS, loop: true, callback: () => this.tick() });
    this.time.addEvent({ delay: FLUSH_MS, loop: true, callback: () => void this.flush() });
    document.addEventListener('visibilitychange', this.hiddenHandler);
    window.addEventListener('pagehide', this.hiddenHandler);
    this.scale.on('resize', this.layout, this);
    const woke = () => {
      this.layout();
      this.opening.relayout();
    };
    this.events.on(Phaser.Scenes.Events.WAKE, woke);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.WAKE, woke),
    );
    const off = onLocaleChange(() => {
      this.topBar.refreshText();
      this.tabBar.refreshText();
      this.people.list.refreshText();
      this.shipUi?.list.refreshText();
      this.report.refreshText();
      this.eden?.refreshText();
      this.squads.refreshText();
      this.research.refreshText();
      this.story.refreshText();
      this.opening.relayout();
      this.sync(false);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    if (import.meta.env.DEV) this.installDebugHook();
    this.time.delayedCall(EDEN_PRELOAD_MS, () => void this.loadEden());
    this.showAwayReport();
    if (this.reopenSettings) {
      this.setTab(this.reopenSettings.tab);
      this.openSettings();
      this.shipUi.list.scrolled = this.reopenSettings.at;
    }
    if (this.beginActTwo && campaignView(this.state).canBeginActTwo) {
      this.dispatch({ type: 'beginActTwo' });
    }
    this.beginActTwo = false;
    void this.afterStart();
  }

  // --- M3c: mission battles ------------------------------------------------------------------------------------
  /** What the battle handoff needs of this scene. */
  private missionHost(): MissionHost {
    const run = this.run;
    return {
      slot: this.slot,
      state: () => this.state,
      dispatch: (action) => this.dispatch(action),
      minute: () => Math.max(this.state.minute, this.clock.nowMinute()),
      seq: () => this.session.lastSeq,
      acked: () => this.session.acked,
      current: () => this.alive && run === this.run && this.sys.isActive(),
    };
  }

  /** Back from a battle (or a fresh start): file the result it left, find unfinished battles, open the Map tab. */
  private async afterStart(): Promise<void> {
    const run = this.run;
    this.fileReport();
    this.fileHangarReport();
    try {
      const open = [...this.state.missions, ...this.state.aegis.attacks]; // a defense battle is saved the same way
      for (const m of open) {
        if (m.status !== 'in_battle') continue;
        const saved = await loadMissionBattle(this.backend, this.slot, m.id);
        if (!this.alive || run !== this.run) return;
        if (!saved) continue;
        // A battle that ended on another device (or before a crash) left its result in the save: file it from here.
        if (saved.report && !readPending(localStorage, this.slot)) {
          queueReport(localStorage, this.slot, saved.report);
          this.fileReport();
        }
        if (saved.state.outcome === 'ongoing') this.savedBattles.set(m.id, saved);
      }
    } catch (err) {
      console.warn('[battle] could not look for a saved battle', err);
    }
    if (this.openMapHex) {
      this.setTab('map');
      this.mapHexPending = this.openMapHex;
      this.selectPendingHex();
      this.openMapHex = null;
    }
    if (this.autoBattle) void this.fightMission(this.autoBattle);
    this.autoBattle = null;
  }

  private mapHexPending: string | null = null;

  private selectPendingHex(): void {
    if (!this.mapHexPending || !this.eden) return;
    this.eden.select(this.mapHexPending);
    this.mapHexPending = null;
    this.layoutBars();
  }

  /**
   * File a finished battle's result into the colony. It is dispatched at once (the rules hold it until the floor)
   * and stays queued until the server has acknowledged it; then the battle's save goes too.
   */
  private fileReport(): void {
    if (!this.ready || this.speed > 1) return;
    try {
      const id = readPending(localStorage, this.slot)?.missionId;
      const out = fileDueReport(this.missionHost(), localStorage);
      if (id && (out === 'filed' || out === 'dropped')) {
        this.savedBattles.delete(id);
        void clearSavedBattle(this.backend, missionBattleKey(this.slot, id));
      }
    } catch (err) {
      console.warn('[battle] could not file the result', err);
    }
  }

  /** M4k: a finished hangar fight left its log on this device: the colony files it. */
  private fileHangarReport(): void {
    const record = readHangar(localStorage, this.slot);
    if (!record?.done || !this.ready) return;
    const waiting = this.state.campaign.opening?.step === 'hangar';
    const refusal = waiting
      ? this.dispatch({
          type: 'reportOpeningBattle',
          battle: 'hangar',
          seed: record.seed,
          log: record.log,
        })
      : null;
    // a log the colony would not take must not be resumed: it would only be refused again
    dropHangar(localStorage, this.slot);
    if (waiting && (refusal !== null || this.state.campaign.opening?.step === 'hangar'))
      this.opening.refused();
  }

  /** Leave the ship for the hangar deck (the opening's ground battle). */
  private async startHangar(): Promise<void> {
    if (this.starting || !this.ready) return;
    this.starting = true;
    const run = this.run;
    const names = Object.fromEntries(this.state.colonists.map((c) => [c.id, fullName(c)]));
    try {
      await this.flush(true); // the server must hold the step the result belongs to
      const res = await startHangarBattle(
        this,
        hangarStart(this.state, this.slot, names),
        () => this.alive && run === this.run && this.sys.isActive(),
      );
      if ('cancelled' in res) return;
      if (!res.ok) {
        this.eventLine.show(t(res.error), this.time.now);
        this.starting = false;
        this.opening.again();
      }
    } catch (err) {
      console.warn('[battle] could not start the hangar', err);
      this.eventLine.show(t('ui.colony.sync.rejected'), this.time.now);
      this.starting = false;
      this.opening.again();
    }
  }

  /** What the opening's screens need from this scene. */
  private openingHost(): OpeningHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      get state() {
        return scene.state;
      },
      dispatch: (action) => scene.dispatch(action),
      get slot() {
        return scene.slot;
      },
      flown: () => scene.flownAccount,
      top: () => scene.topBar.height,
      card: (card, after) => {
        if (scene.story.cardOpen) return false;
        // a panel or a crew list left open would stand over the page and take its presses
        scene.closeColonyUi();
        scene.story.replay(card, after);
        return true;
      },
      cardOpen: () => scene.story.cardOpen,
      startHangar: () => void scene.startHangar(),
      roomRect: (id) => {
        const room = scene.state.rooms.find((r) => r.id === id);
        if (!room || scene.tab !== 'colony') return null;
        const r = roomRect(room);
        const a = worldToScreen(scene.view, scene.viewport, r.x, r.y);
        const k = scene.view.zoom;
        const out = { x: a.x, y: a.y, w: r.w * k, h: r.h * k };
        const vp = scene.viewport;
        return out.x + out.w < vp.x ||
          out.x > vp.x + vp.w ||
          out.y + out.h < vp.y ||
          out.y > vp.y + vp.h
          ? null
          : out;
      },
      buildRect: () => {
        const b = scene.cluster?.build;
        if (!b?.visible) return null;
        return { x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height };
      },
      focusRoom: (id) => {
        const room = scene.state.rooms.find((r) => r.id === id);
        if (!room) return;
        const r = roomRect(room);
        let cx = r.x + r.w / 2;
        // the crew to drag in stand next door or a deck away: centre between the room and its busiest neighbour
        const next = scene.state.rooms
          .filter((o) => o.id !== id && Math.abs(o.layer - room.layer) <= 1)
          .map((o) => ({
            rect: roomRect(o),
            crew: scene.state.colonists.filter((c) => c.roomId === o.id).length,
          }))
          .filter(
            (o) => Math.abs(o.rect.x + o.rect.w / 2 - cx) <= (r.w + o.rect.w) / 2 + 4 && o.crew > 0,
          )
          .sort((a, b) => b.crew - a.crew)[0];
        if (next) cx = (cx + next.rect.x + next.rect.w / 2) / 2;
        camGoTo(
          scene.cam,
          centerOn(scene.view, scene.clearRect(), cx, r.y + r.h / 2),
          reducedMotion(),
        );
      },
      showRooms: (ids) => {
        const boxes = scene.state.rooms.filter((o) => ids.includes(o.id)).map(roomRect);
        if (boxes.length === 0) return;
        const x = Math.min(...boxes.map((r) => r.x));
        const y = Math.min(...boxes.map((r) => r.y));
        const w = Math.max(...boxes.map((r) => r.x + r.w)) - x;
        const h = Math.max(...boxes.map((r) => r.y + r.h)) - y;
        const vp = scene.clearRect();
        const zoom = zoomToShow({ w, h }, vp, scene.view.zoom, zoomLevels());
        flyTo(
          scene.cam,
          centerOn({ ...scene.view, zoom }, vp, x + w / 2, y + h / 2),
          scene.viewport,
          reducedMotion(),
        );
      },
      changed: () => scene.layoutBars(),
      busy: () => scene.starting || !scene.ready,
      sheetOpen: () => scene.otherSheetKey() !== '',
    };
  }

  /** A finished battle's result is waiting to be filed: no battle can be started until it is. */
  private battleResultPending(): boolean {
    return readPending(localStorage, this.slot) !== null;
  }

  private async fightMission(missionId: string): Promise<void> {
    if (this.starting || !this.ready || this.battleResultPending()) return;
    this.starting = true;
    try {
      const resume = this.savedBattles.get(missionId) ?? null;
      const res = await startMissionBattle(this, this.missionHost(), missionId, resume);
      if ('cancelled' in res) return; // the scene went away while the battle was being built
      if (!res.ok) {
        this.eventLine.show(t(res.error), this.time.now);
        this.starting = false;
      }
    } catch (err) {
      console.warn('[battle] could not start the battle', err);
      this.eventLine.show(t('ui.colony.sync.rejected'), this.time.now);
      this.starting = false;
    }
  }

  /**
   * M2e: what happened since the player last saw the colony. The same `simulate` the first tick would run, so
   * the numbers match the colony; its events go to the log (the tick that follows finds nothing left to do).
   */
  private showAwayReport(): void {
    if (this.speed > 1) return;
    if (
      import.meta.env.DEV &&
      new URLSearchParams(location.search).get('colonyReport') === 'demo'
    ) {
      this.showReport(demoReport(this.state), this.state);
      return;
    }
    const seen = this.session.lastSeen;
    if (!seen) return;
    const r = simulate(seen, this.state.minute);
    for (const e of r.events) this.eventLog.push(e);
    if (this.eventLog.length > MAX_EVENTS)
      this.eventLog.splice(0, this.eventLog.length - MAX_EVENTS);
    const report = buildColonyReport(seen, r.state, r.events);
    if (shouldReport(report)) {
      this.codex.report(reportModel(report, lookupFrom(this.state, seen, r.state)));
      this.showReport(report, seen, r.state);
    }
  }

  /** Open the report sheet over the colony. `states` are what room and colonist names are looked up in. */
  private showReport(report: ColonyReport, ...states: ColonyState[]): void {
    this.closeOverlays();
    this.report.open(reportModel(report, lookupFrom(this.state, ...states)), this.reportPlace());
  }

  private reportPlace(): ReportPlace {
    const { w, h } = viewSize(this);
    return { w, h, top: this.topBar.height, bottom: TAB_H, wide: this.panelMode() === 'side' };
  }

  /** Close the sheets and menus a report opens over. */
  private closeOverlays(): void {
    this.people.close();
    this.soldierUi.close();
    this.shipUi?.close();
    this.select(null);
    if (this.mode.kind !== 'browse') this.cancelMode();
    if (this.buildMenu.open) this.closeBuildMenu();
  }

  /** First view: phones start zoomed out; both centre on the rooms the colony has built. */
  /**
   * The opening view (and F): the open decks across the screen where that stays readable, centred on the rooms.
   */
  private framedView(): View {
    let x0 = WORLD_W;
    let x1 = 0;
    let y0 = Infinity;
    let y1 = 0;
    for (const room of this.state.rooms) {
      const r = roomRect(room);
      x0 = Math.min(x0, r.x);
      x1 = Math.max(x1, r.x + r.w);
      y0 = Math.min(y0, r.y);
      y1 = Math.max(y1, r.y + r.h);
    }
    if (x1 <= x0) [x0, x1, y0, y1] = [0, AFT_W, layerTop(1), layerTop(1) + CELL_H];
    // one screen is framed to the aft half: she is too long to work in whole
    const deck = GRID_X0 + AFT_W;
    const vp = this.viewport;
    const zoom = openingZoom(deck, vp.w, zoomLevels(), zoomLevels()[DEFAULT_ZOOM_INDEX]!);
    this.openZoom = zoom;
    // the whole deck when it fits, otherwise the middle of what is built
    const bridge = this.state.rooms.find((r) => r.type === 'command_bunker');
    const fits = (x1 - x0) * zoom <= vp.w;
    const cx =
      deck * zoom <= vp.w && x1 <= deck
        ? deck / 2
        : fits || !bridge
          ? (x0 + x1) / 2
          : roomRect(bridge).x + roomRect(bridge).w / 2;
    return centerOn({ zoom, scrollX: 0, scrollY: 0 }, vp, cx, (y0 + y1) / 2);
  }

  private frameColony(): void {
    this.cam = newCamera(this.framedView());
    this.applyView();
  }

  private onShutdown(): void {
    this.alive = false;
    this.shipInput?.destroy();
    this.shipInput = null;
    this.crewArt?.destroy();
    this.people?.destroy();
    this.story?.destroy();
    this.opening?.destroy();
    document.removeEventListener('visibilitychange', this.hiddenHandler);
    window.removeEventListener('pagehide', this.hiddenHandler);
    this.scale.off('resize', this.layout, this);
    useBounds(null);
    if (this.ready) void this.flush();
    this.ready = false;
    this.roomViews.clear();
    this.actors.clear();
    this.cellImages = [];
    this.cellKeys = [];
    this.labFx.clear(); // its images die with the display list
    this.signalFx.clear();
    this.groundFx?.reset();
    // the war table dies with the scene's display list: drop it (a loadEden still awaiting finds `run` moved on)
    this.eden = undefined;
    this.edenLoading = false;
    this.edenLoadingLabel = undefined;
    this.tab = 'colony';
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
  /** A rock (or other cell) tile at a world rect, showing only the top-left `w` x `h` of the texture. */
  private tile(key: string, x: number, y: number, w: number, h: number, cw = CELL_W, ch = CELL_H) {
    const img = this.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(cw, ch);
    this.cropTile(img, w, h, cw, ch);
    return img;
  }

  private cropTile(img: Phaser.GameObjects.Image, w: number, h: number, cw = CELL_W, ch = CELL_H) {
    if (w >= cw && h >= ch) img.setCrop();
    else img.setCrop(0, 0, (w * img.width) / cw, (h * img.height) / ch);
  }

  private buildWorld(): void {
    this.world = this.add.container(0, 0);
    this.layerBg = this.add.container(0, 0);
    this.layerWin = this.add.container(0, 0);
    this.layerRooms = this.add.container(0, 0);
    this.groundFx = new GroundRoomFxLayer(this, () => this.layerRooms);
    this.layerFore = this.add.container(0, 0);
    this.layerAmbient = this.add.container(0, 0);
    this.layerActors = this.add.container(0, 0);
    this.layerFx = this.add.container(0, 0);
    this.layerIncUnder = this.add.container(0, 0);
    this.layerIncOver = this.add.container(0, 0);
    this.layerSky = this.add.container(0, 0);
    this.world.add([
      this.layerBg,
      this.layerWin,
      this.layerRooms,
      this.layerIncUnder,
      this.layerAmbient,
      this.layerActors,
      this.layerFore,
      this.layerFx,
      this.layerIncOver,
    ]);
    this.hoverG = this.add.graphics();
    this.layerFx.add(this.hoverG);
    this.layerCarry = this.add.container(0, 0);
    this.world.add(this.layerCarry);
    this.carryView = new CarryView(this, this.layerCarry);
    this.crewArt = new CrewArt(this);
    // what was already burning when the ship opened struck nobody just now
    this.struckSeen = new Set(this.state.vault.incidents.map((i) => i.id));
    // behind everything the sky, then the ship round the rooms, then what stands on her
    this.space = new ColonySky(this);
    this.children.sendToBack(this.space.layer);
    this.hull = new HullView(this, hullLook(this.state));
    this.layerBg.add([this.hull.layer, this.layerSky]);
    // the gun and what covers her sealed half stand before the rooms and behind the crew
    this.world.addAt(this.hull.front, this.world.getIndex(this.layerRooms) + 1);
    const ring = this.ringWall();
    this.layerBg.add(ring);
    this.sky?.attach({
      ring: ring[0]!,
      panes: this.layerWin,
      sky: this.space,
      behind: this.layerBg,
      hull: this.hull.layer,
      cells: () => this.syncCellArt(),
    });
    for (let layer = 0; layer <= MAX_LAYERS; layer++) {
      this.cellImages.push([]);
      this.cellKeys.push([]);
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        // nothing is drawn where the gun runs or the bow is cut away: the hull is painted there
        if (!isShipCell(layer, x)) {
          this.cellImages[layer]!.push(null);
          this.cellKeys[layer]!.push('');
          continue;
        }
        const r = cellRect(layer, x);
        const key = this.cellKey(layer, x);
        const img = this.add.image(r.x, r.y, key).setOrigin(0, 0).setDisplaySize(r.w, r.h);
        this.layerBg.add(img);
        this.cellImages[layer]!.push(img);
        this.cellKeys[layer]!.push(key);
      }
      // the lift column: shaft as far as the ship is open, solid plate beyond
      const top = layerTop(layer);
      const shaft = this.tile(
        colonyKeys.liftShaft,
        LIFT_X,
        top - SLAB_H,
        LIFT_W,
        LAYER_PITCH,
        LIFT_W,
        LAYER_PITCH,
      );
      const rock = this.tile(colonyKeys.rock(rockVariant(layer, -1)), LIFT_X, top, LIFT_W, CELL_H);
      this.liftShaft.push(shaft);
      this.liftRock.push(rock);
      this.layerBg.add([rock, shaft]);
      if (layer < MAX_LAYERS) {
        for (let x = 0; x < SHIP_COLUMNS; x++) {
          if (!hasSlab(layer, x)) continue;
          const sr = slabRect(layer, x);
          this.layerBg.add(
            this.add.image(sr.x, sr.y, colonyKeys.slab).setOrigin(0, 0).setDisplaySize(sr.w, sr.h),
          );
        }
        const slab = this.tile(
          colonyKeys.slab,
          LIFT_X,
          top + CELL_H,
          LIFT_W,
          SLAB_H,
          CELL_W,
          SLAB_H,
        );
        this.liftSlab.push(slab);
        this.layerBg.add(slab);
      }
    }
    this.layerBg.add(this.bulkhead());
    this.liftPit = this.add
      .image(LIFT_X, 0, colonyKeys.liftPit)
      .setOrigin(0, 0)
      .setDisplaySize(LIFT_W, SLAB_H);
    this.layerBg.add(this.liftPit);
    this.carImg = this.add
      .image(liftCarX(LIFT_CAR_W), liftStopY(0), colonyKeys.liftCar)
      .setOrigin(0, 0)
      .setDisplaySize(LIFT_CAR_W, LIFT_CAR_H);
    this.layerRooms.add(this.carImg);
    this.layerRooms.add(this.ladders());
    this.fx = this.add.graphics();
    this.signG = this.add.graphics();
    this.ambientG = this.add.graphics();
    this.ring = this.add.graphics();
    this.digLabel = this.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(22),
        fontStyle: 'bold',
        color: COLORS.amberCss,
      })
      .setOrigin(0.5)
      .setResolution(DPR * 1.25);
    // every word and sign over the rooms: put away when all of the ship is seen
    this.layerNotes = this.add.container(0, 0, [this.signG, this.digLabel]);
    this.layerFx.add([this.fx, this.layerNotes]);
    this.layerAmbient.add(this.ambientG);
    this.layerActors.add(this.ring);
    this.incidentFx = new IncidentFx(this, this.layerIncUnder, this.layerIncOver, this.layerSky, {
      actorAt: (id) => {
        const a = this.actors.get(id);
        // somebody being carried is not where they last stood: no badge hangs there
        return a?.img.visible ? { x: a.x, y: a.y } : null;
      },
    });
  }

  /** The armored bulkhead's two faces beside the lift shaft, deck by deck. */
  private bulkhead(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const side = (BULKHEAD_W - LIFT_W) / 2;
    const h = MAX_LAYERS * LAYER_PITCH + CELL_H;
    for (const x of [BULKHEAD_X, LIFT_X + LIFT_W]) {
      g.fillStyle(0x23282f, 1).fillRect(x, layerTop(0), side, h);
      g.fillStyle(0x3c434d, 1).fillRect(x + 4, layerTop(0), side - 8, h);
      g.fillStyle(0x0b0e12, 1).fillRect(x, layerTop(0), 2, h).fillRect(x + side - 2, layerTop(0), 2, h); // prettier-ignore
      for (let layer = 0; layer <= MAX_LAYERS; layer++) {
        // a door at every deck
        g.fillStyle(0x15191f, 1).fillRect(x + 6, layerTop(layer) + CELL_H - 76, side - 12, 76);
        g.fillStyle(0xc79a3a, 0.9).fillRect(x + 6, layerTop(layer) + CELL_H - 80, side - 12, 3);
      }
    }
    return g;
  }

  /** The ladders beside the breech's forward end, from the decks that lead round it. */
  private ladders(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.ladderG = g;
    return g;
  }

  /** A ladder shows where the decks beside the breech are open. */
  private drawLadders(): void {
    const g = this.ladderG.clear();
    for (const [from, to] of [
      [1, 2],
      [5, 4],
    ] as const) {
      const x = LADDER_X;
      if (!cellOpen(this.state, from, GUN_BARREL.x) || !cellOpen(this.state, to, GUN_BARREL.x))
        continue;
      const y0 = Math.min(floorY(from), floorY(to)) - 60;
      const y1 = Math.max(floorY(from), floorY(to));
      g.fillStyle(0x0b0e12, 0.8)
        .fillRect(x - 11, y0, 4, y1 - y0)
        .fillRect(x + 7, y0, 4, y1 - y0);
      g.fillStyle(0x8a929a, 1)
        .fillRect(x - 10, y0, 2, y1 - y0)
        .fillRect(x + 8, y0, 2, y1 - y0);
      for (let y = y0 + 8; y < y1; y += 14) g.fillRect(x - 8, y, 16, 3);
    }
  }

  /** The hull ring's wall with its windows and the lift's landing. */
  private ringWall(): Phaser.GameObjects.Image[] {
    const y = layerTop(0);
    // the bow's cut corner has no wall
    const end = columnX(SHIP_COLUMNS - 2);
    if (this.pixel) {
      const img = this.add.image(0, y, RING_KEY).setOrigin(0, 0);
      return [img.setCrop(0, 0, end, img.height)];
    }
    // the other sources draw it at the foot of a taller picture, sky and all
    const band = (key: string, w: number, h: number) => {
      const img = this.add
        .image(0, y + CELL_H - h, key)
        .setOrigin(0, 0)
        .setDisplaySize(w, h);
      const top = (h - CELL_H) / h;
      return img.setCrop(0, img.height * top, img.width, img.height * (1 - top));
    };
    return [
      band(colonyKeys.backdrop, end, layerTop(0) + CELL_H),
      band(colonyKeys.liftHead, LIFT_W, LIFT_HEAD_H).setX(LIFT_X),
    ];
  }

  /** Cell texture: the surface strip, an open (excavated) cell, or one of the rock variants (sealed). */
  private cellKey(layer: number, x: number): string {
    // in the slip her closed decks are only unfinished; they burn when she is hit
    if (!cellOpen(this.state, layer, x))
      return this.sky?.deck(layer, x, cellRect(layer, x).x) ?? colonyKeys.rock(rockVariant(layer, x)); // prettier-ignore
    return layer === 0 ? colonyKeys.surface : colonyKeys.empty;
  }

  /** The deepest deck the lift serves: the aft decks open, and the decks of the forward sections open. */
  private liftReach(): number {
    let reach = this.state.layersOpen;
    for (const f of FORWARD_SECTIONS)
      if (sectionOpen(this.state, f.id)) reach = Math.max(reach, f.deck + f.decks - 1);
    return reach;
  }

  private syncCellArt(): void {
    for (let layer = 0; layer <= MAX_LAYERS; layer++) {
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        const img = this.cellImages[layer]![x];
        if (!img) continue;
        const key = this.cellKey(layer, x);
        if (this.cellKeys[layer]![x] === key) continue;
        this.cellKeys[layer]![x] = key;
        img.setTexture(key).setDisplaySize(CELL_W, CELL_H);
      }
      const shaft = this.liftRock[layer];
      const yard = this.sky?.shaft(LIFT_X);
      const key = yard ?? colonyKeys.rock(rockVariant(layer, -1));
      if (!shaft || shaft.texture.key === key) continue;
      shaft.setTexture(key).setDisplaySize(yard ? LIFT_W : CELL_W, CELL_H);
      this.cropTile(shaft, LIFT_W, CELL_H, yard ? LIFT_W : CELL_W);
    }
  }

  private syncCells(): void {
    this.syncCellArt();
    // the lift shaft reaches the deepest open deck; its pit sits under that deck
    const reach = this.liftReach();
    for (let layer = 0; layer <= MAX_LAYERS; layer++) {
      const isOpen = layer <= reach;
      // storeys are inside only (the surface row's lift column is open air under the tower)
      this.liftShaft[layer]!.setVisible(isOpen && layer >= 1);
      this.liftRock[layer]!.setVisible(!isOpen);
      this.liftSlab[layer]?.setVisible(layer > reach);
    }
    this.liftPit.setPosition(LIFT_X, layerTop(reach) + CELL_H).setVisible(reach < MAX_LAYERS);
    this.drawLadders();
    this.hull.sync(hullLook(this.state));
  }

  /** Does a room show in the viewport (with a cell to spare)? Rooms that do not are not drawn or worked on. */
  private inView(room: Room): boolean {
    const v = this.view;
    const vp = this.viewport;
    const r = roomArtRect(room);
    return (
      r.x < v.scrollX + vp.w / v.zoom + CELL_W &&
      r.x + r.w > v.scrollX - CELL_W &&
      r.y < v.scrollY + vp.h / v.zoom + CELL_H &&
      r.y + r.h > v.scrollY - CELL_H
    );
  }

  /** The camera moved: draw the rooms that came into view and put away those that left. */
  private cullRooms(): void {
    const changed = this.state.rooms.some(
      (r) => this.inView(r) !== (this.roomViews.get(r.id)?.shown ?? false),
    );
    if (!changed) return;
    this.syncRooms();
    this.drawFx();
  }

  private syncRooms(): void {
    const seen = new Set<string>();
    for (const room of this.state.rooms) {
      seen.add(room.id);
      let v = this.roomViews.get(room.id);
      if (!this.inView(room)) {
        // nothing is made for a room never seen; one that left the screen is hidden
        if (v) this.showRoom(v, false);
        continue;
      }
      const art = roomArtRect(room);
      const rect = roomRect(room);
      const tiers = roomArtTiers(getRoomDef(room.type));
      const artKey = colonyKeys.room(
        room.type,
        Math.min(room.tier, tiers[tiers.length - 1]!) as Tier,
        room.cells,
      );
      const decks = decksOf(room.type);
      if (this.pixel) ensureRoomArt(this, artKey);
      const dim = !room.powered && !room.construction;
      // pixel art has a lights-out variant; the 3D bake is tinted
      const key = this.pixel && dim ? roomOffKey(artKey) : artKey;
      if (!v) {
        v = {
          img: this.add.image(0, 0, key).setOrigin(0, 0),
          // one scaffold a deck: a tall room's is as many as it has decks
          scaffolds: Array.from({ length: decks }, () =>
            this.add.image(0, 0, colonyKeys.construction(room.cells)).setOrigin(0, 0),
          ),
          shown: true,
          glyph: this.add.image(0, 0, UI_POWEROFF_KEY).setDisplaySize(28, 28),
          tray: this.add.image(0, 0, colonyKeys.tray('rations')).setOrigin(0.5, 1),
          trayBase: 0,
          key,
          scaffoldKey: colonyKeys.construction(room.cells),
          trayKey: colonyKeys.tray('rations'),
          dim: false,
          fg: null,
          wins: [],
          artKey: '',
          sign: this.add
            .text(0, 0, '', {
              fontFamily: FONT_MONO,
              fontSize: fontPx(13),
              fontStyle: 'bold',
              color: '#e8e2c8',
            })
            .setOrigin(0, 0.5)
            .setResolution(DPR * 1.5),
          signText: '',
        };
        v.tray.setScale(1 / DPR).setVisible(false);
        this.layerRooms.add([v.img, ...v.scaffolds, v.glyph, v.tray]);
        this.layerNotes.add(v.sign);
        this.roomViews.set(room.id, v);
      }
      if (v.key !== key) {
        v.key = key;
        v.img.setTexture(key);
      }
      const scaffoldKey = colonyKeys.construction(room.cells);
      if (v.scaffoldKey !== scaffoldKey) {
        v.scaffoldKey = scaffoldKey;
        for (const sc of v.scaffolds) sc.setTexture(scaffoldKey);
      }
      const building = room.construction?.kind === 'build';
      v.img.setPosition(art.x, art.y).setDisplaySize(art.w, art.h).setVisible(!building);
      v.scaffolds.forEach((sc, i) =>
        sc
          .setPosition(art.x, art.y + i * LAYER_PITCH)
          .setDisplaySize(art.w, CELL_H + ROOM_PAD_TOP)
          .setVisible(room.construction !== undefined),
      );
      v.shown = true;
      if (this.pixel)
        this.syncRoomDepth(v, artKey, art, !building, !building && !isWrecked(room), dim);
      if (dim !== v.dim) {
        v.dim = dim;
        if (!this.pixel) {
          if (dim) v.img.setTint(0x5c626b);
          else v.img.clearTint();
        }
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
      // sign plate text (the plate and pips are drawn by `drawSigns`)
      const status = this.statuses.get(room.id);
      const rectTop = rect.y + 3 + SIGN_H / 2;
      v.sign.setVisible(status !== undefined);
      if (status) {
        const label = signText(t(`ui.colony.sign.${room.type}`), status.number);
        if (label !== v.signText) {
          v.signText = label;
          v.sign.setText(label);
        }
        v.sign.setPosition(rect.x + rect.w / 2 - SIGN_W / 2 + 21, rectTop);
      }
    }
    for (const [id, v] of this.roomViews) {
      if (seen.has(id)) continue;
      v.img.destroy();
      v.fg?.destroy();
      for (const w of v.wins) w.destroy();
      for (const sc of v.scaffolds) sc.destroy();
      v.glyph.destroy();
      v.tray.destroy();
      v.sign.destroy();
      this.roomViews.delete(id);
    }
  }

  private showRoom(v: RoomView, shown: boolean): void {
    if (v.shown === shown) return;
    v.shown = shown;
    if (shown) return;
    for (const o of [v.img, v.glyph, v.tray, v.sign, ...v.scaffolds, ...v.wins])
      o.setVisible(false);
    v.fg?.setVisible(false);
  }

  /** P6: a pixel room's window starfield and foreground layer (made when its art key changes). */
  private syncRoomDepth(
    v: RoomView,
    artKey: string,
    art: { x: number; y: number; w: number; h: number },
    shown: boolean,
    fgShown: boolean,
    dim: boolean,
  ): void {
    if (v.artKey !== artKey) {
      v.artKey = artKey;
      for (const w of v.wins) w.destroy();
      v.wins = roomWindows(artKey).map((r) => {
        const ts = this.add
          .tileSprite(art.x + r.x, art.y + r.y, r.w, r.h, SPACE_KEY)
          .setOrigin(0, 0);
        this.layerWin.add(ts);
        return ts;
      });
      if (!v.fg) {
        v.fg = this.add.image(art.x, art.y, roomFgKey(artKey)).setOrigin(0, 0);
        this.layerFore.add(v.fg);
      } else v.fg.setTexture(roomFgKey(artKey));
      v.fg.setData('room', art);
    }
    const wins = roomWindows(artKey);
    v.wins.forEach((ts, i) => {
      const r = wins[i]!;
      ts.setPosition(art.x + r.x, art.y + r.y).setVisible(shown);
    });
    v.fg?.setData('room', art).setVisible(fgShown);
    if (dim) v.fg?.setTint(0x6a7078);
    else v.fg?.clearTint();
    this.parallaxRoom(v);
  }

  /**
   * P6 depth: the stars behind a room's windows drift with the camera (far away, they almost hold still on the
   * screen) and its foreground slides a few px against it (near the viewer). Whole art px, so it stays crisp.
   */
  private parallaxRoom(v: RoomView): void {
    const view = this.view;
    const cx = view.scrollX + this.viewport.w / 2 / view.zoom;
    const cy = view.scrollY + this.viewport.h / 2 / view.zoom;
    for (const ts of v.wins) {
      if (!ts.visible) continue;
      ts.tilePositionX = Math.round(ts.x - cx * 0.8);
      const dy = Math.max(-14, Math.min(14, Math.round((ts.y - cy) * 0.04)));
      ts.tilePositionY = Math.max(0, SPACE_TILE_SIZE.horizon - Math.round(ts.height * 0.7)) + dy;
    }
    const fg = v.fg;
    const art = fg?.getData('room') as { x: number; y: number; w: number } | undefined;
    if (fg && art && fg.visible) {
      const dx = Math.max(-4, Math.min(4, Math.round((art.x + art.w / 2 - cx) * 0.02)));
      fg.setPosition(art.x + dx, art.y);
    }
  }

  /** The Lab at work (M4a): the research overlay over each working Lab while a node runs. */
  private syncLabFx(): void {
    if (!this.ready || !this.layerRooms) return;
    const working = labAtWork(this.state);
    const seen = new Set<string>();
    dropDeadFx(this.labFx);
    for (const room of this.state.rooms) {
      if (room.type !== 'lab') continue;
      const on = working && !room.construction && room.powered && !isWrecked(room);
      let img = this.labFx.get(room.id);
      if (!on) {
        img?.setVisible(false);
        continue;
      }
      seen.add(room.id);
      const key = colonyKeys.labActive(room.cells, 0);
      if (!this.textures.exists(key)) continue;
      const art = roomArtRect(room);
      if (!img) {
        img = this.add.image(0, 0, key).setOrigin(0, 0);
        this.layerRooms.add(img);
        this.labFx.set(room.id, img);
      }
      img.setPosition(art.x, art.y).setDisplaySize(art.w, art.h).setVisible(true);
      this.layerRooms.bringToTop(img);
    }
    for (const [id, img] of this.labFx) {
      if (this.state.rooms.some((r) => r.id === id)) continue;
      img.destroy();
      this.labFx.delete(id);
    }
  }

  /** Alternate the overlay's two frames about twice a second (still under reduced motion). */
  private updateLabFx(time: number): void {
    if (this.labFx.size === 0) return;
    const frame = loopFrame(time, 500, LAB_ACTIVE_FRAMES);
    for (const [id, img] of this.labFx) {
      if (!img.visible) continue;
      const room = this.state.rooms.find((r) => r.id === id);
      if (!room) continue;
      const key = colonyKeys.labActive(room.cells, frame);
      if (img.texture.key !== key && this.textures.exists(key)) img.setTexture(key);
    }
  }

  /** The colony minute the ground war's rooms are drawn at. */
  private groundNow(): number {
    return Math.max(this.state.minute, this.clock.nowMinute());
  }

  /** The key of a Signal room's working frame. */
  private signalFxKey(fx: SignalRoomFx, frame: number): string {
    return fx.kind === 'core'
      ? colonyKeys.coreActive(frame)
      : colonyKeys.commsActive(fx.mode, frame);
  }

  /**
   * The Signal's rooms at work (M4d): the Dampener Core's working frames while it is dampening and the Comms Array's
   * while it is on the air (a different set on tight-beam), drawn over their rooms. Nothing in Act I.
   */
  private syncSignalFx(): void {
    if (!this.ready || !this.layerRooms) return;
    const want = new Map(signalRoomFx(this.state).map((f) => [f.roomId, f]));
    for (const [id, entry] of this.signalFx) {
      if (entry.img.scene && want.has(id)) continue;
      entry.img.destroy();
      this.signalFx.delete(id);
    }
    for (const [id, fx] of want) {
      const room = this.state.rooms.find((r) => r.id === id);
      const key = this.signalFxKey(fx, 0);
      if (!room || !this.textures.exists(key)) continue;
      const art = roomArtRect(room);
      let entry = this.signalFx.get(id);
      if (!entry) {
        const img = this.add.image(0, 0, key).setOrigin(0, 0);
        this.layerRooms.add(img);
        entry = { img, fx };
        this.signalFx.set(id, entry);
      }
      entry.fx = fx;
      entry.img.setPosition(art.x, art.y).setDisplaySize(art.w, art.h).setVisible(true);
      this.layerRooms.bringToTop(entry.img);
    }
  }

  /** Loop the working frames (the Core about every 180 ms, the Array every 220 ms); frame 0 under reduced motion. */
  private updateSignalFx(time: number): void {
    if (this.signalFx.size === 0) return;
    for (const { img, fx } of this.signalFx.values()) {
      if (!img.visible) continue;
      const frame =
        fx.kind === 'core' ? loopFrame(time, 180, CORE_FRAMES) : loopFrame(time, 220, COMMS_FRAMES);
      const key = this.signalFxKey(fx, frame);
      if (img.texture.key !== key && this.textures.exists(key)) img.setTexture(key);
    }
  }

  /** P6: a colonist's pixel sheet in what they wear for their post, or the legacy variant sheet. */
  private crewLook(c: Colonist): { id: string; named?: string; outfit: Outfit } {
    const room = c.roomId ? this.state.rooms.find((r) => r.id === c.roomId) : undefined;
    const soldier = c.soldier?.active === true;
    return {
      id: c.id,
      named: c.named,
      outfit: outfitFor(c.building ? 'foundry' : room?.type, soldier),
    };
  }

  private colonistKey(c: Colonist): string {
    if (!this.pixel) return colonyKeys.colonist(colonistVariant(c.id));
    const look = this.crewLook(c);
    return ensureColonistArt(this, look, look.outfit, armedNow(this.state, c.id));
  }

  private syncActors(): void {
    const plans = planActors(this.state, this.idleHomes);
    this.idleHomes = new Map();
    for (const c of this.state.colonists) {
      const home = plans.get(c.id)?.roomId;
      if (c.roomId === null && home) this.idleHomes.set(c.id, home);
    }
    const frame0 = FRAMES.idle[0]!;
    const before = new Map([...this.actors].map(([id, a]) => [id, a.plan.roomId]));
    for (const c of this.state.colonists) {
      const plan = plans.get(c.id);
      if (!plan) continue; // not aboard: nothing to draw
      let a = this.actors.get(c.id);
      const y = floorY(plan.layer, plan.depth);
      if (!a) {
        const img = this.add
          .image(0, y, this.colonistKey(c), frame0)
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
          speed: WALK_SPEED.min + u(7) * WALK_SPEED.spread,
          seed: Math.floor(u(9) * 10_000),
          frame: frame0,
          layer: plan.layer,
          route: null,
          sx: img.scaleX,
          sy: img.scaleY,
          face: 1,
          turn: -1,
          fall: null,
          cheer: -1,
          climb: null,
          sheet: img.texture.key,
          slot: 0,
          worked: Math.floor(u(11) * 3000),
          stagger: -1,
          hurt: false,
          bearing: null,
          own: null,
        };
        img.setPosition(x, y);
        this.layerActors.add(img);
        this.actors.set(c.id, a);
      } else {
        if (this.pixel) {
          const key = this.colonistKey(c);
          if (a.sheet !== key) {
            a.sheet = key;
            this.showSheet(a);
          }
        }
        // carrying somebody: the trip goes to their place; the bearer's own comes after
        if (a.bearing) {
          a.own = plan;
          continue;
        }
        const moved = a.plan.layer !== plan.layer || a.plan.roomId !== plan.roomId;
        a.plan = plan;
        // in the air: they land first, then run to the new post
        if (a.fall) continue;
        if (a.route) {
          // on a trip already: a new destination re-plans from where they are (unless in the car)
          const climbing = a.route.steps[a.route.i]?.kind === 'climb';
          if (moved && a.route.stage !== 'ride' && !climbing) this.startCommute(a, true);
          continue;
        }
        if (moved && !reducedMotion() && this.ready && this.commuteOk(a)) {
          this.startCommute(a, true);
          if (a.route) continue;
        }
        a.layer = plan.layer;
        a.y = y;
        if (moved || a.x < plan.x0 || a.x > plan.x1) {
          a.x = Math.min(plan.x1, Math.max(plan.x0, moved ? (plan.x0 + plan.x1) / 2 : a.x));
          a.phase = 'stand';
          a.tx = a.x;
        }
        if (!plan.active) a.working = false;
        a.img.setPosition(this.pixel ? Math.round(a.x) : a.x, y);
      }
    }
    for (const [id, a] of this.actors) {
      if (plans.has(id)) continue;
      // nobody stays hidden because their bearer left the ship
      if (a.bearing) this.actors.get(a.bearing)?.img.setVisible(true);
      this.lift.cancel(id);
      a.img.destroy();
      this.foams.get(id)?.destroy();
      this.foams.delete(id);
      this.actors.delete(id);
    }
    this.syncCrewNews(before);
  }

  /**
   * After a sync: who is newly hurt (a colleague from the room carries them off), who stands where a fresh incident
   * struck (they stagger) and each worker's place in their room.
   */
  private syncCrewNews(before: ReadonlyMap<string, string | null>): void {
    const places = new Map<string | null, number>();
    const still = reducedMotion() || !this.ready;
    for (const c of this.state.colonists) {
      const a = this.actors.get(c.id);
      if (!a) continue;
      const n = places.get(a.plan.roomId) ?? 0;
      a.slot = n;
      places.set(a.plan.roomId, n + 1);
      const hurt = (c.injuredUntil ?? 0) > this.state.minute;
      const from = before.get(c.id);
      if (hurt && !a.hurt && !still && from && from !== a.plan.roomId) this.carryOff(a, from);
      a.hurt = hurt;
    }
    const struck = new Set(this.state.vault.incidents.map((i) => i.id));
    for (const i of this.state.vault.incidents) {
      if (still || this.struckSeen.has(i.id)) continue;
      for (const a of this.actors.values()) {
        if (a.plan.roomId === i.roomId && !a.route && !a.fall) a.stagger = 0;
      }
    }
    this.struckSeen = struck;
  }

  /** A colleague who was beside them takes them over their shoulder to where they will rest. */
  private carryOff(hurt: Actor, roomId: string): void {
    if (!this.pixel || this.carry?.id === hurt.id) return;
    const bearer = [...this.actors.values()].find(
      (b) =>
        b !== hurt &&
        !b.hurt &&
        !b.route &&
        !b.fall &&
        !b.bearing &&
        this.carry?.id !== b.id &&
        this.roomAtWorld(b.layer, b.x)?.id === roomId,
    );
    if (!bearer) return;
    // they set off from the hurt one's side
    this.lift.cancel(hurt.id);
    bearer.x = hurt.route ? bearer.x : hurt.x;
    bearer.own = bearer.plan;
    bearer.plan = hurt.plan;
    bearer.bearing = hurt.id;
    hurt.route = null;
    hurt.img.setVisible(false);
    this.startCommute(bearer, false);
    if (!bearer.route) this.setDown(bearer);
  }

  /** The bearer arrives: the hurt one is there, and the bearer goes back. */
  private setDown(a: Actor): void {
    const hurt = this.actors.get(a.bearing!);
    if (hurt) {
      hurt.layer = a.plan.layer;
      hurt.y = floorY(hurt.layer, hurt.plan.depth);
      hurt.x = Math.min(hurt.plan.x1, Math.max(hurt.plan.x0, a.x));
      hurt.tx = hurt.x;
      hurt.phase = 'stand';
      hurt.timer = 60_000;
      hurt.img.setVisible(true).setPosition(hurt.x, hurt.y);
    }
    a.bearing = null;
    a.layer = a.plan.layer;
    a.plan = a.own ?? a.plan;
    a.own = null;
    this.startCommute(a, false);
  }

  /** Trips are only shown for a colonist who is standing in the colony (not being dragged). */
  private commuteOk(a: Actor): boolean {
    return this.carry?.id !== a.id;
  }

  private roomAtWorld(layer: number, x: number): Room | undefined {
    return this.state.rooms.find((r) => {
      if (layer < r.layer || layer > floorDeck(r)) return false;
      const rr = roomRect(r);
      return x >= rr.x && x < rr.x + rr.w;
    });
  }

  /**
   * Start (or re-plan) a colonist's trip from where they stand to their plan's room: walking to the door,
   * along to the lift, riding, walking in. Past CROWD_LIMIT trips at once the extras just fade into place.
   */
  private startCommute(a: Actor, allowFade: boolean): void {
    const plan = a.plan;
    this.lift.cancel(a.id);
    const target = this.state.rooms.find((r) => r.id === plan.roomId) ?? null;
    const tx = plan.x0 + (plan.x1 - plan.x0) * (0.25 + 0.5 * Math.random());
    const to: Spot = { layer: plan.layer, x: tx, room: target };
    const from: Spot = {
      layer: a.layer,
      x: a.x,
      room: this.roomAtWorld(a.layer, a.x) ?? null,
    };
    a.route = null;
    a.phase = 'stand';
    const steps = planCommute(from, to);
    if (steps.length === 0) {
      a.x = tx;
      a.layer = plan.layer;
      a.y = floorY(plan.layer, plan.depth);
      a.img.setPosition(a.x, a.y);
      return;
    }
    let travelling = 0;
    for (const o of this.actors.values())
      if (o !== a && o.route && o.route.stage !== 'fade') travelling++;
    const fade = allowFade && commuteMode(travelling) === 'fade';
    a.route = {
      steps,
      i: 0,
      stage: fade ? 'fade' : 'walk',
      slot: 0,
      t: 0,
      to: { x: tx, layer: plan.layer },
      swapped: false,
    };
    a.img.setAlpha(1);
  }

  private endRoute(a: Actor): void {
    a.route = null;
    if (a.bearing) return this.setDown(a);
    a.layer = a.plan.layer;
    a.y = floorY(a.layer, a.plan.depth);
    a.x = Math.min(a.plan.x1, Math.max(a.plan.x0, a.x));
    a.phase = 'stand';
    a.tx = a.x;
    a.timer = 1500 + Math.random() * 3000;
    a.working = false;
    a.img.setAlpha(1).setPosition(a.x, a.y);
  }

  /** One frame of a trip: walk, wait for the car, ride, or fade. */
  private stepRoute(a: Actor, dt: number): void {
    const r = a.route!;
    if (r.stage === 'fade') {
      const FADE = 180;
      r.t += dt;
      if (r.t >= FADE && !r.swapped) {
        r.swapped = true;
        a.layer = r.to.layer;
        a.x = r.to.x;
        a.y = floorY(a.layer, a.plan.depth);
        a.img.setPosition(a.x, a.y);
      }
      if (r.t >= 2 * FADE) {
        this.endRoute(a);
        return;
      }
      a.img.setAlpha(r.t < FADE ? 1 - r.t / FADE : (r.t - FADE) / FADE);
      return;
    }
    if (r.stage === 'walk') {
      const step = r.steps[r.i];
      if (!step) {
        this.endRoute(a);
        return;
      }
      if (step.kind === 'ride') {
        r.stage = 'wait';
        this.lift.request(a.id, step.from, step.to);
        return;
      }
      if (step.kind === 'climb') {
        const goal = floorY(step.to, a.plan.depth);
        const up = (RUN_SPEED * dt) / 1000;
        if (Math.abs(goal - a.y) <= up) {
          a.y = goal;
          a.layer = step.to;
          r.i++;
          if (r.i >= r.steps.length) this.endRoute(a);
        } else a.y += Math.sign(goal - a.y) * up;
        if (a.route) a.img.setPosition(a.x, a.y);
        return;
      }
      const dx = step.x - a.x;
      const mv = (RUN_SPEED * dt) / 1000;
      if (Math.abs(dx) <= mv) {
        a.x = step.x;
        r.i++;
        if (r.i >= r.steps.length) {
          this.endRoute(a);
          return;
        }
      } else {
        a.x += Math.sign(dx) * mv;
        a.dir = dx > 0 ? 1 : -1;
      }
      a.y = floorY(a.layer, a.plan.depth);
    }
    if (r.stage === 'ride') this.seatRider(a);
    a.img.setPosition(a.x, a.y);
  }

  /** Put a rider in the car at its current height. */
  private seatRider(a: Actor): void {
    const k = Math.max(0, this.lift.riders().indexOf(a.id));
    const top = liftStopY(0) + this.lift.pos * LAYER_PITCH;
    a.x = LIFT_BOARD_X + (k - 1.5) * 14;
    a.y = top + LIFT_CAR_H - 7 - (k % 2) * 4;
  }

  /** The car: move it and hand riders over at stops. */
  private updateLift(dt: number): void {
    for (const e of this.lift.update(dt)) {
      const a = this.actors.get(e.id);
      if (!a?.route) {
        this.lift.cancel(e.id);
        continue;
      }
      if (e.type === 'board') {
        if (!reducedMotion()) a.climb = { t: 0, x: a.x, y: a.y };
        a.route.stage = 'ride';
        a.layer = e.layer;
      } else {
        a.layer = e.layer;
        a.x = LIFT_BOARD_X;
        a.y = floorY(e.layer, a.plan.depth);
        a.route = null;
        this.startCommute(a, false);
        if (!a.route) this.endRoute(a);
      }
    }
    this.carImg.setY(liftStopY(0) + this.lift.pos * LAYER_PITCH);
  }

  private drawFx(): void {
    const g = this.fx;
    g.clear();
    for (const room of this.state.rooms) {
      if (!room.construction) continue;
      const r = roomRect(room);
      const frac = constructionProgress(room, this.state);
      g.fillStyle(0x05080d, 0.92).fillRect(r.x + 14, r.y + 6, r.w - 28, 9);
      g.fillStyle(COLORS.amber, 1).fillRect(r.x + 16, r.y + 8, (r.w - 32) * frac, 5);
    }
    this.drawJob(g);
    this.drawProduction(g);
    this.drawSigns();
    const sel = this.selection;
    if (sel?.kind === 'room') {
      const room = this.state.rooms.find((r) => r.id === sel.id);
      if (room) {
        const r = roomRect(room);
        g.lineStyle(4, COLORS.holo, 1).strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
      }
    }
    if (sel?.kind === 'bay') {
      const r = hullBayRect(sel.id);
      g.lineStyle(4, COLORS.holo, 1).strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    }
    this.drawModeGlow(g); // M2d build half
  }

  /** The band over what is being opened: an aft deck's cells, or a forward section's. */
  private drawJob(g: Phaser.GameObjects.Graphics): void {
    const dig = this.state.dig;
    if (!dig) return void this.digLabel.setVisible(false);
    const section = FORWARD_SECTIONS.find((f) => f.id === dig.section);
    const total = section ? section.minutes : DIG_MINUTES_PER_LAYER * dig.layer!;
    const frac = Math.min(1, Math.max(0, 1 - dig.remaining / total));
    const x = section ? columnX(section.x) : GRID_X0;
    const w = section ? section.cols * CELL_W : AFT_W;
    const deck = section ? section.deck + 1 : dig.layer!;
    const mid = layerTop(deck) + CELL_H / 2;
    g.fillStyle(0x05080d, 0.85).fillRect(x, mid - 24, w, 48);
    g.fillStyle(COLORS.amber, 1).fillRect(x + 20, mid + 12, (w - 40) * frac, 6);
    const percent = Math.floor(frac * 100);
    this.digLabel
      .setText(
        section
          ? t('ui.colony.opening_section', { section: t(`ship.section.${section.id}`), percent })
          : t('ui.colony.digging', { layer: dig.layer!, percent }),
      )
      .setPosition(x + w / 2, mid - 6)
      .setVisible(true);
  }

  /** A slim bar along the floor edge of each producing room, filling toward a full tray. */
  private drawProduction(g: Phaser.GameObjects.Graphics): void {
    for (const room of this.state.rooms) {
      const st = this.statuses.get(room.id);
      if (!st || st.fill === null || !st.resource || !this.inView(room)) continue;
      const r = roomRect(room);
      const x = r.x + BAY_INSET + 6;
      const w = r.w - 2 * BAY_INSET - 12;
      const y = r.y + CELL_H - 5;
      g.fillStyle(0x05080d, 0.8).fillRect(x, y, w, 5);
      if (st.fill > 0) {
        g.fillStyle(
          st.trayFull ? COLORS.amber : (RESOURCE_COLOR[st.resource] ?? COLORS.amber),
          1,
        ).fillRect(x + 1, y + 1, (w - 2) * st.fill, 3);
      }
    }
  }

  /** The sign plates: a dark plate, a status light and one pip per workstation (the code is a Text). */
  private drawSigns(): void {
    const g = this.signG;
    g.clear();
    for (const room of this.state.rooms) {
      const st = this.statuses.get(room.id);
      if (!st || !this.inView(room)) continue;
      const r = roomRect(room);
      const px = r.x + r.w / 2 - SIGN_W / 2;
      const py = r.y + 3;
      g.fillStyle(0x0b0e12, 0.92).fillRect(px, py, SIGN_W, SIGN_H);
      g.lineStyle(1, 0x8a929a, 0.7).strokeRect(px + 0.5, py + 0.5, SIGN_W - 1, SIGN_H - 1);
      // stencil bars at the corners
      g.fillStyle(0xc79a3a, 0.8)
        .fillRect(px + 2, py + 2, 3, 3)
        .fillRect(px + SIGN_W - 5, py + 2, 3, 3);
      drawStatusLight(g, px + 11, py + SIGN_H / 2, st.light);
      if (this.signsMini) continue;
      const shown = Math.min(6, st.pips.total);
      for (let i = 0; i < shown; i++) {
        const x = px + SIGN_W - 9 - (shown - i) * 8;
        if (i < st.pips.staffed) g.fillStyle(0xf0e6c8, 1).fillRect(x, py + 6, 6, 10);
        else g.lineStyle(1, 0x6b7078, 1).strokeRect(x + 0.5, py + 6.5, 5, 9);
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
      this.state = markSeen(result.state, now); // the game is open: the Aegis may answer, and tell the player
      for (const e of result.events) this.eventLog.push(e);
      if (this.eventLog.length > MAX_EVENTS)
        this.eventLog.splice(0, this.eventLog.length - MAX_EVENTS);
      announceWarnings(result.events, (e) => eventText(e, this.state));
      // an auto-resolved or extracted mission has its own toast: its line would only say the same again
      const last = preferSoldier(result.events, newsFor(lastNews(result.events), result.events));
      if (last) this.eventLine.show(eventText(last, this.state), this.time.now);
      this.onResearchEvents(result.events, before);
      this.groundFx?.onEvents(result.events, this.state, this.groundNow(), this.time.now);
      this.onMissionEvents(result.events, before);
      this.onAegisEvents(result.events, before);
      this.onStoryEvents(result.events);
      this.incidentFx.onEvents(result.events, this.state, this.time.now);
    }
    this.missionUi.refreshLive();
    this.shipUi?.refresh();
    this.fileReport();
    this.sync(false);
  }

  /**
   * The one way the view changes the colony: run `action` through the shared rules at the clock's minute.
   * On success the new state is kept, its events logged, the view synced and a save scheduled. On failure
   * the simulated time is still kept and the error is shown on the event line. Returns the error key, if any.
   */
  dispatch(action: ColonyAction): ColonyErrorKey | null {
    if (!this.ready) return null;
    const minute = Math.max(this.state.minute, this.clock.nowMinute());
    const before = this.state;
    const res = applyAction(this.state, action, minute);
    if (res.ok && this.speed === 1) this.session.record(action, minute);
    if (res.ok && (action.type === 'collect' || action.type === 'collectAll')) {
      this.collectFx(res.events); // before the sync hides the tray icons
      this.cheer(res.events);
    }
    this.state = res.state;
    if (res.ok) rememberRelaxedTimers(action);
    for (const e of res.events) this.eventLog.push(e);
    if (this.eventLog.length > MAX_EVENTS)
      this.eventLog.splice(0, this.eventLog.length - MAX_EVENTS);
    if (!res.ok) this.eventLine.show(t(res.error as string), this.time.now);
    else {
      const last = preferSoldier(res.events, newsFor(lastNews(res.events), res.events));
      if (last) this.eventLine.show(eventText(last, this.state), this.time.now);
      this.onResearchEvents(res.events, before);
    }
    this.sync(false);
    this.onMissionEvents(res.events, before);
    this.onAegisEvents(res.events, before);
    this.onStoryEvents(res.events);
    this.incidentFx.onEvents(res.events, this.state, this.time.now);
    return res.ok ? null : (res.error as ColonyErrorKey);
  }

  /** A good collect (a tray that was nearly full): the crew there hop. */
  private cheer(events: readonly ColonyEvent[]): void {
    if (reducedMotion()) return;
    for (const e of events) {
      if (e.type !== 'collected' || (this.statuses.get(e.roomId)?.fill ?? 0) < GOOD_TRAY) continue;
      let n = 0;
      for (const a of this.actors.values()) {
        if (a.plan.roomId === e.roomId && !a.route && !a.fall) a.cheer = -90 * n++;
        if (a.cheer < -1) a.cheer = Math.min(a.cheer, -1);
      }
    }
  }

  /** "+N" pops above the room and the tray icon flies to its chip, which pulses (about 600 ms). */
  private collectFx(events: readonly ColonyEvent[]): void {
    if (reducedMotion()) return;
    let n = 0;
    for (const e of events) {
      if (e.type !== 'collected') continue;
      const v = this.roomViews.get(e.roomId);
      if (!v) continue;
      const delay = Math.min(n++, 5) * 70;
      const wx = v.tray.x;
      const wy = v.tray.y;
      const pop = this.add
        .text(wx, wy - 6, t('ui.colony.view.collect_pop', { amount: e.amount }), {
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(26),
          fontStyle: 'bold',
          color: COLORS.amberCss,
          stroke: '#05080d',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1)
        .setResolution(DPR * 1.5);
      this.layerFx.add(pop);
      motionTween(this, {
        targets: pop,
        y: wy - 56,
        alpha: 0,
        delay,
        duration: COLLECT_FX_MS,
        ease: 'Quad.easeIn',
        onComplete: () => pop.destroy(),
      });
      const chip = this.topBar.chipPoint(e.resource);
      if (!chip) continue;
      const from = worldToScreen(this.view, this.viewport, wx, wy - 14);
      const icon = this.add
        .image(from.x, from.y, colonyKeys.tray(e.resource))
        .setScale(this.view.zoom / DPR)
        .setDepth(HUD_DEPTH + 10);
      motionTween(this, {
        targets: icon,
        x: chip.x,
        y: chip.y,
        scale: 0.55 / DPR,
        delay,
        duration: COLLECT_FX_MS,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          icon.destroy();
          this.topBar.pulse(e.resource);
        },
      });
    }
  }

  /**
   * Send the pending actions to the server (also the heartbeat). A different server state replaces ours
   * (with anything still unacknowledged re-applied on top); refused actions show their error; a failed
   * call keeps the outbox and shows Offline.
   */
  private async flush(force = false): Promise<boolean> {
    if (this.speed > 1 || !this.session) return true;
    const result = await this.session.flush(() => this.state, force);
    if (!this.alive || !this.ready) return true;
    if (result.newer) showUpdateNotice();
    if (!result.attempted) return !!result.newer; // one is already on its way
    if (result.adopted) {
      this.state = result.adopted;
      this.sync(false);
    }
    const refused = result.rejected[result.rejected.length - 1];
    if (refused) {
      const key = refused.error.startsWith('colony.error.')
        ? refused.error
        : 'ui.colony.sync.rejected';
      this.eventLine.show(t(key), this.time.now);
    }
    if (this.topBar.setOffline(result.offline)) this.layout();
    this.fileReport(); // an acknowledged battle report leaves the queue; one the server did not take is sent again
    return true;
  }

  /** A sync of its own: after the one on its way, if there is one (a store grant arrives with it). */
  private async syncNow(): Promise<void> {
    for (let i = 0; i < 50 && !(await this.flush(true)); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /** Bring every drawn thing up to date with the colony state. */
  private sync(first: boolean): void {
    // While another tab is open nobody sees the cutaway: it is caught up when the Colony tab returns.
    if (this.tab !== 'colony' && !first) this.colonyStale = true;
    else this.syncColony();
    this.refreshHud();
    if (first) this.layout();
  }

  /** Redraw the colony cutaway from the state. */
  private syncColony(): void {
    this.colonyStale = false;
    this.statuses = roomStatuses(this.state);
    this.syncCells();
    this.syncRooms();
    this.syncActors();
    this.incidentFx.sync(this.state, this.state.minute);
    this.drawFx();
  }

  // --- hud ---------------------------------------------------------------------------------------------
  private buildHud(): void {
    this.topBar = new TopBar(
      this,
      () => {
        if (!this.starting) this.scene.start('Title'); // not while a battle is being built
      },
      () => {
        if (this.tab === 'colony') this.people.openRoster(); // colony-only: nothing opens over the map
      },
      () => this.openAlert(),
      () => this.openSignal(),
      () => this.openSettings(),
      () => this.layout(),
      () => this.codex.openNotices(),
    );
    this.storeUi = new StoreUi(this.storeHost());
    this.colonistMore = new ColonistMore(this, () => this.moveSelectedColonist());
    this.tabBar = new TabBar(this, (id) => this.setTab(id));
    this.panel = new DetailPanel(this, () => this.select(null));
    this.eventLine = new EventLine(this);
    // --- M2d build half: hud
    this.cluster = new ActionCluster(this, {
      onBuild: () => this.toggleBuildMenu(),
      onCollectAll: () => void this.dispatch({ type: 'collectAll' }),
      // while a deck is being dug the button is the dig's own: it opens its speed-up (with a store to show)
      onDig: () =>
        this.state.dig ? this.storeUi.openSpeed('dig') : void this.dispatch({ type: 'dig' }),
      onSection: () =>
        this.state.dig
          ? this.storeUi.openSpeed('dig')
          : void this.dispatch({ type: 'dig', forward: true }),
    });
    this.banner = new ModeBanner(this, () => this.cancelMode());
    this.buildMenu = new BuildMenu(
      this,
      (roomType, cells) => {
        this.buildMenu.hide();
        this.setMode({ kind: 'place', roomType, cells });
      },
      () => this.closeBuildMenu(),
    );
    // --- end M2d build half: hud
    this.people = new PeopleUi(
      this,
      this,
      () => {
        const { w, h } = viewSize(this);
        return { w, h, top: this.topBar.height, bottom: TAB_H, wide: this.panelMode() === 'side' };
      },
      (line) => this.eventLine.show(line, this.time.now),
    );
    const state = (): ColonyState => this.state;
    this.soldierUi = new SoldierPickers(
      this,
      {
        get state() {
          return state();
        },
        nowMinute: () => this.clock.nowMinute(),
        dispatch: (action) => this.dispatch(action),
      },
      () => {
        const { w, h } = viewSize(this);
        return { w, h, top: this.topBar.height, bottom: TAB_H, wide: this.panelMode() === 'side' };
      },
    );
    this.shipUi = new ShipUi(
      this,
      this,
      () => {
        const { w, h } = viewSize(this);
        return { w, h, top: this.topBar.height, bottom: TAB_H, wide: this.panelMode() === 'side' };
      },
      (line) => this.eventLine.show(line, this.time.now),
    );
    this.report = new ReportPanel(this);
    this.codex = new CodexFlow(this.codexHost());
    this.missionUi = new MissionUi(this, {
      frame: () => this.edenHost().frame(),
      openMission: (id) => this.openMission(id),
      fight: (id) => void this.fightMission(id),
      openEvent: (id) => this.openMissionEvent(id),
      avoid: () => this.sheetSpace(),
      closeOthers: () => this.closeOtherSheets(),
      openAlert: () => this.openAlert(),
    });
    this.missionUi.onAnnounce = (after) => this.codex.toast(after);
    this.strikeUi = new StrikeUi(this, {
      respond: (id, response) => this.respondStrike(id, response),
      fight: (id) => void this.fightMission(id),
      show: (hex) => this.showHex(hex),
      dropDefend: (id) => this.openDropDefense(id),
      expand: () => {
        this.closeOtherSheets();
        // the answers need the room the prompt is using
        if (this.mode.kind !== 'browse') this.setMode({ kind: 'browse' });
        // large text keeps only the chip over these two tabs: the card and its answers are on the Colony tab
        if (this.shortTab()) this.setTab('colony');
      },
      confirmLeave: (line) => this.confirmLeave(line),
    });
    this.convoyStrip = new ConvoyStrip(this, () => this.story.openConvoy());
    this.callsUi = new CallsUi(this, {
      state: () => this.state,
      minute: () => Math.max(this.state.minute, this.clock.nowMinute()),
      area: () => {
        const { w, h } = viewSize(this);
        // under the strike and mission banners: a strike must never expire unseen
        const banner = this.missionUi.bannerRect.h;
        const above = this.missionUi.extraTop + (banner > 0 ? banner + 6 : 0);
        const y = this.topBar.height + (above > 0 ? above + 10 : 0);
        return { x: 0, y, w, h: h - y - TAB_H };
      },
      open: (id) => this.openCall(id),
      closeOthers: () => this.closeOtherSheets(),
      changed: () => this.layoutBars(),
    });
    this.zoomBtn = new Button(this, 0, 0, {
      labelKey: 'ui.access.zoom',
      fontSize: 12,
      minWidth: MIN_TAP,
      minHeight: MIN_TAP,
      padX: 6,
      onClick: () => this.cycleZoom(),
    })
      .setDepth(HUD_DEPTH + 3)
      .setVisible(false);
    this.hoverCard = new HoverCard(this);
    this.keysCard = new KeysCard(this);
    this.keysBtn = new Button(this, 0, 0, {
      labelKey: 'ui.keys.button',
      fontSize: 14,
      minWidth: MIN_TAP,
      minHeight: MIN_TAP,
      padX: 6,
      spoken: () => t('ui.keys.button_spoken'),
      onClick: () => this.keysCard.open(),
    })
      .setDepth(HUD_DEPTH + 3)
      .setVisible(false);
    if (hasMouse()) {
      this.cluster.build.setHotkey('B');
      this.cluster.collectAll.setHotkey('C');
      this.tabBar.showHotkeys(this);
      this.zoomBtn.setHotkey('Q E');
    }
    this.squads = new SquadsView(this, this.squadsHost());
    this.research = new ResearchView(this, this.researchHost());
    this.story = new StoryUi(
      this,
      this.storyHost(),
      storyMemory(this.slot, this.speed > 1 ? null : localStorage),
    );
    this.opening = new OpeningUi(this, this.openingHost());
    this.tipCard = new TipCard(
      this,
      () => this.tips.dismiss(this.time.now),
      () => this.tips.skipAll(),
    );
    this.zone = this.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(-5000).setInteractive();
    mute(this.zone);
    this.world.setDepth(0);
    this.cameras.main.setBackgroundColor(COLORS.background);
  }

  /** The road links as last seen (M4f): a change is said on the event line. */
  private linkBoard: ColonyState['eden'] | null = null;

  private noteLinks(): void {
    const eden = this.state.eden;
    const before = this.linkBoard;
    this.linkBoard = eden;
    if (!before || before === eden || !actTwoOn(this.state)) return;
    const change = linkChanges(before, eden).at(-1);
    if (!change) return;
    this.eventLine.show(
      t(change.formed ? 'colony.report.linked' : 'colony.report.unlinked', {
        a: settlementName(change.a, eden.settlements),
        b: settlementName(change.b, eden.settlements),
      }),
      this.time.now,
    );
  }

  private refreshHud(): void {
    if (!this.topBar) return;
    this.noteLinks();
    this.topBar.update(topBarModel(this.state));
    this.topBar.setStore(this.storeUi.shown(), () => this.storeUi.openStore());
    this.topBar.bell.setCount(this.codex.count());
    const stripChanged = this.refreshMissionStrip();
    this.callsUi?.refresh();
    this.sayCallNews();
    this.syncLabFx();
    this.syncSignalFx();
    this.groundFx?.sync(this.state, this.groundNow());
    if (this.tab === 'map' || this.tab === 'squads' || this.tab === 'research') {
      if (this.tab === 'map') this.eden?.refresh();
      else if (this.tab === 'research') this.research.refresh();
      else this.squads.refresh();
      // The per-second tick only lays the screen out again when the frame it is laid out in has changed.
      const { w, h } = viewSize(this);
      const sig = `${w}|${h}|${this.topBar.layout(w, h)}|${this.panelMode()}`;
      if (sig !== this.mapSig || stripChanged) this.layoutBars();
      return;
    }
    this.cluster.update(this.state, this.storeUi.shown()); // M2d build half
    this.buildMenu.update(this.state); // M2d build half
    this.updatePanelRows();
    this.layoutBars();
  }

  /** M2f tips: show, hide or (with `evaluate`) pick the next tip. Never over a sheet, menu or placement mode. */
  private refreshTips(evaluate: boolean): void {
    if (!this.ready || !this.tipCard) return;
    const busy =
      this.story.isOpen ||
      this.story.cardOpen ||
      this.opening.cardOpen ||
      this.state.campaign.opening !== undefined || // the prologue guides itself
      this.state.campaign.phase === 'prologue' || // the prologue is a clock: no tips over the struck rooms
      this.report.isOpen ||
      this.people.isOpen ||
      this.soldierUi?.isOpen ||
      this.shipUi?.isOpen ||
      this.buildMenu.open ||
      this.mode.kind !== 'browse' ||
      this.strikeUi.current.length > 0; // a strike is up: the tip waits, and nothing stacks over the buttons
    if (evaluate) {
      this.tips.update(
        this.state,
        {
          busy,
          elapsedMs: this.time.now,
          hasSelected: this.tipSelected,
          builtSomething: this.eventLog.some((e) => e.type === 'build_done'),
        },
        this.time.now,
      );
    }
    const tip = this.tips.active;
    // Wren's Signal prompt is the colony's: once it is up, the campaign remembers it (the tip's card stays until dismissed).
    // Asked once a visit: a refusal redraws the screen, and asking again from there would never end.
    if (
      tip?.id === 'signal' &&
      !this.signalTold &&
      !hasFlag(this.state.campaign, WREN_SIGNAL_FLAG)
    ) {
      this.signalTold = true;
      void this.dispatch({ type: 'tellSignal' });
    }
    if (!tip || busy) {
      if (this.tipCard.visible) this.tipCard.hide();
    } else if (evaluate || !this.tipCard.visible) {
      // under the strike cards and the mission banner, never behind them
      const off = this.bannerOffset();
      const vp = this.viewport;
      this.tipCard.show(tip.key, { ...vp, y: vp.y + off, h: Math.max(0, vp.h - off) });
      // large text on a phone: a tip that would lie on the action buttons waits for the banners to go
      const cluster = this.cluster?.rect;
      const card = this.tipCard.rect;
      if (
        textScale() > 1 &&
        this.panelMode() === 'sheet' &&
        cluster &&
        cluster.h > 0 &&
        card.y + card.h > cluster.y
      )
        this.tipCard.hide();
    }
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
      sel.kind === 'room'
        ? roomSheetRows(this.state, sel.id, this.state.minute)
        : sel.kind === 'colonist'
          ? colonistRows(this.state, sel.id)
          : (this.baySheet(sel.id)?.rows ?? null);
    if (!rows) {
      this.selection = null;
      this.panel.hide();
      return;
    }
    const { w, h } = viewSize(this);
    this.panel.setActions(this.panelActions(), false); // M2d build half
    this.panel.show(rows, {
      mode: this.panelMode(),
      screenW: w,
      screenH: h,
      top: this.topBar.height,
      bottom: TAB_H,
      // a bay's button stands above its long sheet, as on the war table
      ...(sel.kind === 'bay' ? { actionsFirst: true } : {}),
    });
  }

  /** The sheet of a bay on the hull (M4f). */
  private baySheet(id: HullBayId): SheetModel | null {
    const minute = Math.max(this.state.minute, this.clock.nowMinute());
    return baySheetModel(this.state, id, minute);
  }

  private bayActions(id: HullBayId): PanelAction[] {
    return (this.baySheet(id)?.actions ?? []).map((a) => ({
      id: a.id,
      labelKey: a.labelKey,
      vars: a.vars,
      enabled: a.enabled,
      reasonKey: a.reasonKey,
      reasonVars: a.reasonVars,
      primary: a.primary,
      danger: a.danger,
      onClick: () => {
        if (a.command.kind === 'dispatch') void this.dispatch(a.command.action);
      },
    }));
  }

  /** Top bar, tab bar and event line geometry; then the viewport that is left for the world. */
  private layoutBars(): void {
    const { w, h } = viewSize(this);
    const top = this.topBar.layout(w, h);
    this.tabBar.layout(w, h);
    if (this.tab === 'map' || this.tab === 'squads' || this.tab === 'research') {
      this.mapSig = `${w}|${h}|${top}|${this.panelMode()}`;
      if (this.tab === 'map') this.layoutMap(w, h, top);
      else {
        this.placeMissionStrip();
        if (this.tab === 'research') this.research.layout();
        else this.squads.layout();
        this.placeEventLine(this.time.now);
      }
      this.missionUi.relayout();
      return;
    }
    const reserve = this.opening?.reserve() ?? 0; // M4k: the opening's goal and hint sit under the top bar
    // a panel lies over the ship: it never squeezes or shifts it (M4k)
    this.viewport = {
      x: 0,
      y: top + reserve,
      w,
      h: Math.max(60, h - top - reserve - TAB_H),
    };
    this.zone.setPosition(0, 0).setSize(w, h);
    this.zone.input?.hitArea.setTo(0, 0, w, h);
    this.layoutModeUi(); // M2d build half
    this.placeMissionStrip();
    this.refreshTips(true);
    this.eventLine.place(
      this.viewport.x + 8,
      this.eventLineY(),
      this.clearRect().w - 16,
      this.time.now,
      this.actionButtons(),
    );
    this.applyView();
    this.people?.relayout();
    this.soldierUi?.relayout();
    this.shipUi?.relayout();
    this.missionUi?.relayout();
    if (this.report?.isOpen) this.report.layout(this.reportPlace());
  }

  /** How much of the view the open panel lies over. */
  private cover(): Cover {
    const p = this.tab === 'colony' && this.panel.visible ? this.panel.rect : null;
    if (!p) return { right: 0, bottom: 0 };
    const vp = this.viewport;
    return this.panelMode() === 'side'
      ? { right: Math.max(0, vp.x + vp.w - p.x), bottom: 0 }
      : { right: 0, bottom: Math.max(0, vp.y + vp.h - p.y) };
  }

  /** How far the camera may pull past the ship's foot: what a panel covers, and what the buttons still need. */
  private scrollCover(): Cover {
    const c = this.cover();
    if (this.tab !== 'colony' || this.whole) return c;
    const under = this.worldAt(this.view.zoom);
    const bottom = footCover(
      this.viewport,
      this.cluster.rect,
      (under.y ?? 0) + under.h,
      this.view.zoom,
    );
    return { right: c.right, bottom: Math.max(c.bottom, bottom) };
  }

  /** The part of the view no panel lies over: where buttons stand and taps reach the ship. */
  private clearRect(): Viewport {
    const vp = this.viewport;
    const c = this.cover();
    return { x: vp.x, y: vp.y, w: vp.w - c.right, h: Math.max(0, vp.h - c.bottom) };
  }

  private layout(): void {
    if (!this.ready) return;
    this.shipInput?.cancel();
    this.keysCard.close();
    this.paintBackdrop();
    if (this.tab === 'colony') this.updatePanelRows();
    this.layoutBars();
    if (this.tab === 'colony') {
      if (this.atWhole) this.cam.view = this.wholeNow();
      this.cam.view = clampScroll(
        this.cam.view,
        this.worldAt(this.view.zoom),
        this.viewport,
        this.cover(),
      );
      this.applyView();
    }
    this.layoutBars();
    this.callsUi?.refresh();
    this.story.relayout();
    this.opening.relayout();
  }

  // --- M3c: the mission banner, the result toast and the Squads tab -----------------------------------------
  /** Server milliseconds now (the shuttle strip's clock): a throwaway ?colonySpeed run counts its own minutes. */
  private serverMs(): number {
    return this.speed === 1 && this.session.clock
      ? this.session.clock.nowMs()
      : this.clock.nowMinute() * 60_000;
  }

  /** Set the banner for a squad that needs the player. Returns true when its words changed. */
  private refreshMissionStrip(): boolean {
    if (!this.missionUi) return false;
    const strikes = this.strikeUi.setLines(
      strikeLines(this.state, this.serverMs(), this.battleResultPending()),
    );
    const mission = this.missionUi.setLine(
      missionStripLine(this.state, this.serverMs(), this.battleResultPending()),
    );
    return strikes || mission;
  }

  /** Put the banner where the current tab keeps it (Colony and Map only: Squads shows the status on its rows). */
  private placeMissionStrip(): void {
    if (!this.missionUi) return;
    const { w } = viewSize(this);
    // Both banners stack: the strike cards first (the nearer danger), the mission banner under them.
    let x = 8;
    let y = this.viewport.y + 8;
    let bw = w - 16;
    const shown = true;
    const narrow = this.panelMode() === 'sheet';
    // a prompt to place, move or send somebody shares the top of the screen with the warnings
    const prompting = this.tab === 'colony' && this.mode.kind !== 'browse';
    // While a sheet is open the cards shrink to a chip, so the sheet never covers a live button. On a phone so do
    // they while a prompt is up, to leave the ship in reach under it.
    const chip = narrow && (this.anySheetOpen() || this.shortTab() || prompting);
    if (this.tab === 'map') {
      const vp = this.eden?.viewport ?? { x: 0, y: this.topBar.height, w };
      x = vp.x + 8;
      y = vp.y + 6;
      bw = vp.w - 16;
    } else if (this.tab === 'squads' || this.tab === 'research') {
      // only the mission banner stays off this tab (its rows show the status); a strike must never expire unseen
      y = this.topBar.height + 4;
    }
    // on a wide screen an open side sheet takes the right edge: the banners stop short of it
    const side = narrow ? null : this.sheetSpace().sheet;
    if (side && side.x > x) bw = Math.min(bw, side.x - x - 8);
    let h = this.strikeUi.place(x, y, bw, shown, { narrow, chip });
    // on a wide screen the cards stay whole over a prompt, unless the two would take half the view
    if (prompting && !chip && h + this.banner.rect.h > this.viewport.h / 2)
      h = this.strikeUi.place(x, y, bw, shown, { narrow, chip: true });
    this.missionUi.extraTop = h > 0 ? h + 6 : 0;
    this.missionUi.place(
      x,
      y + this.missionUi.extraTop,
      bw,
      shown && this.tab !== 'squads' && this.tab !== 'research',
    );
    // the convoy's strip goes under the banners; it gives way to any open sheet
    const banner = this.missionUi.bannerRect.h;
    let under = y + this.missionUi.extraTop + (banner > 0 ? banner + 6 : 0);
    // the prompt stacks under the warnings, and the rest under the prompt
    if (prompting && this.banner.visible) {
      this.banner.moveTo(under);
      under += this.banner.rect.h + 6;
    }
    const quiet =
      (this.tab === 'colony' || this.tab === 'map') &&
      !(narrow && this.anySheetOpen()) &&
      !this.story.cardOpen;
    this.convoyStrip.place(
      quiet ? convoyStrip(this.state, this.state.minute) : null,
      x,
      under,
      Math.min(bw, 420),
    );
    // The zoom button stands at the right, under the banners.
    this.zoomBtn.setVisible(quiet);
    if (quiet) {
      this.zoomBtn.setPosition(x + bw - this.zoomBtn.width / 2, under + this.zoomBtn.height / 2);
      // large text under a tall banner: no room above the action buttons, so it waits (pinch still zooms)
      const c = this.cluster.rect;
      if (textScale() > 1 && this.tab === 'colony' && c.h > 0 && under + this.zoomBtn.height > c.y)
        this.zoomBtn.setVisible(false);
    }
    this.keysBtn.setVisible(hasMouse() && this.zoomBtn.visible && this.tab === 'colony');
    this.keysBtn.setPosition(this.zoomBtn.x - this.zoomBtn.width / 2 - 26, this.zoomBtn.y);
    // M4k: the calls' chip, under the rest, a strike banner included: a call can run out during a warning.
    const strip = this.convoyStrip.rect.h;
    this.callsUi.placeChip(
      quiet && !this.crowded()
        ? callChipModel(this.state, Math.max(this.state.minute, this.clock.nowMinute()))
        : null,
      x,
      under + (strip > 0 ? strip + 6 : 0),
    );
  }

  /** M4k: a call's card, on the war table. */
  openCall(id: string): void {
    if (!this.ready) return;
    this.mapCallPending = id;
    this.setTab('map');
    this.selectPendingCall();
  }

  private mapCallPending: string | null = null;

  private selectPendingCall(): void {
    if (!this.mapCallPending || !this.eden || this.tab !== 'map') return;
    const id = this.mapCallPending;
    this.mapCallPending = null;
    this.eden.openCall(id);
    this.layoutBars();
  }

  /** M4k: the quiet word that a call has opened or is closing. Never over a sheet, a card or a tip. */
  private sayCallNews(): void {
    if (this.tab !== 'colony' && this.tab !== 'map') return;
    if (this.anySheetOpen() || this.story.cardOpen || this.opening.cardOpen) return;
    if (this.report.isOpen || this.buildMenu.open || this.tipCard.visible) return;
    const line = callNews(
      this.state,
      Math.max(this.state.minute, this.clock.nowMinute()),
      this.callsSaid,
    );
    if (line) this.eventLine.show(line, this.time.now);
  }

  /** Answer a strike inbound (Defend, Auto or Leave). Defend needs soldiers on the hex: the rules say so. */
  private respondStrike(attackId: string, response: 'defend' | 'auto' | 'leave'): void {
    this.dispatch({ type: 'respond', attackId, response });
    this.layoutBars();
  }

  /** Go to a hex on the Map tab, with its sheet open. */
  showHex(hex: string): void {
    if (!this.ready) return;
    this.mapHexPending = hex;
    this.setTab('map');
    this.selectPendingHex();
  }

  /** Go to the Map tab with the Shuttle Bay sheet open. */
  openShuttleBay(): void {
    if (!this.ready) return;
    this.mapBayPending = true;
    this.setTab('map');
    this.selectPendingBay();
  }

  private mapBayPending = false;

  private selectPendingBay(): void {
    if (!this.mapBayPending || !this.eden || this.tab !== 'map') return;
    this.mapBayPending = false;
    this.eden.openBay();
    this.layoutBars();
  }

  /** Go to the Map tab with the drop sheet of a counterattack's warning open (M4e). */
  openDropDefense(attackId: string): void {
    if (!this.ready) return;
    this.mapDropPending = attackId;
    this.setTab('map');
    this.selectPendingDrop();
  }

  private mapDropPending: string | null = null;

  private selectPendingDrop(): void {
    if (!this.mapDropPending || !this.eden || this.tab !== 'map') return;
    const id = this.mapDropPending;
    this.mapDropPending = null;
    this.eden.openDropDefense(id);
    this.layoutBars();
  }

  /** Go to a Located wreck on the Map tab with its recovery briefing open. */
  launchRecovery(hex: string): void {
    if (!this.ready) return;
    this.mapBriefPending = hex;
    this.setTab('map');
    this.selectPendingBrief();
  }

  private mapBriefPending: string | null = null;

  private selectPendingBrief(): void {
    if (!this.mapBriefPending || !this.eden || this.tab !== 'map') return;
    const hex = this.mapBriefPending;
    this.mapBriefPending = null;
    if (!this.eden.openBriefing(hex, 'recovery')) this.eden.select(hex);
    this.layoutBars();
  }

  /**
   * A mid-mission decision (M4e): the card of what the squad met, its countdown and each choice with what it does,
   * with Take Command (the hand-played battle at once). Live like the Alert sheet: it counts down while open and
   * closes itself when the decision is settled.
   */
  openMissionEvent(missionId: string): void {
    if (!this.ready) return;
    const mission = () => this.state.missions.find((m) => m.id === missionId);
    const now = () => Math.max(this.state.minute, this.clock.nowMinute());
    const rows = () => {
      const m = mission();
      return m ? eventCardRows(this.state, m, this.serverMs()) : [];
    };
    const answer = (choice: number | 'command') => {
      const err = this.dispatch({ type: 'answerMissionEvent', missionId, choice });
      if (err) return;
      this.missionUi.closeAfter();
      if (choice === 'command') void this.fightMission(missionId);
      this.layoutBars();
    };
    const cycle = () => {
      this.dispatch({ type: 'setRelaxedTimers', mode: nextTimersMode(timersMode(this.state)) });
    };
    const actions = (): PanelAction[] => {
      const m = mission();
      return m ? eventCardActions(this.state, m, now(), answer, cycle) : [];
    };
    const first = rows();
    if (first.length === 0) return;
    this.missionUi.openInfo({
      missionId,
      toast: '',
      tone: 'dim',
      rows: first,
      opens: 'event',
      live: rows,
      actions,
    });
    this.layoutBars();
  }

  /** The Alert sheet: footprint, cap, Pressure and the strike cadence, counting down while it is open. */
  private openAlert(): void {
    if (!this.ready) return;
    const rows = () => alertSheetRows(this.state);
    this.missionUi.openInfo({
      missionId: 'alert',
      toast: '',
      tone: 'dim',
      rows: rows(),
      opens: 'alert',
      live: rows,
    });
    this.layoutBars();
  }

  /**
   * The Signal sheet (M4d, Act II): where the noise comes from, the floor, Detection's rate a day, the cap and the next
   * sweep, with the tight-beam switch, the production priorities and Go quiet under it. Live like the Alert sheet.
   */
  openSignal(): void {
    if (!this.ready || !signalOn(this.state)) return;
    const now = () => Math.max(this.state.minute, this.clock.nowMinute());
    const rows = () => signalSheetRows(this.state, now()) ?? [];
    const actions = (): PanelAction[] => this.signalActions();
    this.missionUi.openInfo({
      missionId: 'signal',
      toast: '',
      tone: 'dim',
      rows: rows(),
      opens: 'signal',
      live: rows,
      actions,
    });
    this.layoutBars();
  }

  /** The Signal sheet's buttons as panel actions: each runs its colony action through `dispatch`. */
  private signalActions(): PanelAction[] {
    return signalSheetButtons(this.state).map((b) => ({
      id: b.id,
      labelKey: b.labelKey,
      ...(b.vars ? { vars: b.vars } : {}),
      enabled: b.enabled,
      ...(b.reasonKey ? { reasonKey: b.reasonKey } : {}),
      ...(b.primary ? { primary: true } : {}),
      onClick: () => void this.dispatch(b.action),
    }));
  }

  /** News of the Aegis (a strike resolved, a hex lost, an interception, the Alert moving): a toast and, for the weighty, its sheet. */
  /** Research, salvage and trust news (M4a): the salvage chip pulses, and the war table pops a pickup over the hex. */
  private onResearchEvents(events: readonly ColonyEvent[], before: ColonyState): void {
    const fx = salvageFxBatch(events);
    if (fx.pulse) this.topBar.pulse('salvage');
    for (const hex of fx.hexes) this.eden?.popSalvage(hex);
    this.playGroundWar(events, before);
  }

  /** The ground war's markers on the war table (M4e): a strike or a landing plays once, a destroyed Foundry leaves its ruin. */
  private playGroundWar(events: readonly ColonyEvent[], before: ColonyState): void {
    if (!this.eden || !groundWarOn(this.state)) return;
    for (const e of events) {
      if (e.type === 'support_called') {
        const hex = this.state.missions.find((m) => m.id === e.missionId)?.hex;
        if (!hex) continue;
        if (e.option === 'orbital') this.eden.playGround(hex, 'strike');
        else if (e.option === 'reinforce') this.eden.playGround(hex, 'drop');
      } else if (e.type === 'cinder_defense') this.eden.playGround(e.hex, 'drop');
      else if (e.type === 'mission_resolved' && razedFoundry(before, this.state, e)) {
        this.eden.playGround(e.hex, 'ruin');
      }
    }
  }

  private onAegisEvents(events: readonly ColonyEvent[], before: ColonyState): void {
    const news = topNews(events, this.state, before);
    if (!news) return;
    this.missionUi.announce(news.after, this.time.now);
    if (news.open && !this.anySheetOpen()) this.missionUi.openAfter();
  }

  /** The story's news (an objective met, a story mission won, a wave, the night) as a toast. */
  private onStoryEvents(events: readonly ColonyEvent[]): void {
    const news = topStoryNews(events);
    if (news) this.missionUi.announce(news, this.time.now);
  }

  /** Where the story chips sit: the viewport, above the action buttons where those take its left corner (wide). */
  /**
   * Large text on a phone with a strike card up: the cutaway has room for the card and its action buttons only, so the
   * calls and story chips wait until the strike is answered (the Map tab still has them).
   */
  private crowded(): boolean {
    return (
      this.tab === 'colony' &&
      textScale() > 1 &&
      this.panelMode() === 'sheet' &&
      (this.strikeUi?.rect.h ?? 0) > 0
    );
  }

  /** Squads or Research with large text on a phone: no room there for a strike card under the header. */
  private shortTab(): boolean {
    return (
      (this.tab === 'squads' || this.tab === 'research') &&
      textScale() > 1 &&
      this.panelMode() === 'sheet'
    );
  }

  private mapChipFrame(): Rect | null {
    const vp = this.eden?.viewport;
    if (!vp || textScale() <= 1) return vp ?? null;
    const top = Math.min(vp.y + vp.h, Math.max(vp.y, this.clearTop()));
    return { ...vp, y: top, h: vp.y + vp.h - top };
  }

  private chipFrame(): Rect {
    const vp = this.viewport;
    const c = this.cluster.rect;
    if (c.h === 0) return vp;
    const need = this.story.chipSpan();
    // a wide screen, a large phone on its side included: the buttons are at the left. The chips stand above them,
    // and where there is no room for that (a short screen), to their right
    if (this.panelMode() === 'side') {
      const over = { ...vp, h: Math.max(0, c.y - vp.y) };
      if (over.h >= need.h + CHIP_GAP) return over;
      const x = c.x + c.w;
      return { ...vp, x, w: Math.max(0, vp.x + vp.w - x) };
    }
    // a phone, upright or small and on its side: the buttons are at the right. The chips stand beside them where their column
    // is clear, else above them and under the banners; large text, whose buttons span the screen, tries above first
    const top = Math.min(c.y, vp.y + this.bannerOffset());
    const above = { ...vp, y: top, h: Math.max(0, c.y - top) };
    const beside = { ...vp, w: Math.max(0, c.x - vp.x) };
    const fitsAbove = above.h >= need.h + CHIP_GAP;
    const fitsBeside = beside.w >= need.w + 2 * CHIP_GAP;
    if (textScale() > 1) return fitsAbove || !fitsBeside ? above : beside;
    return fitsBeside ? beside : above;
  }

  /** What the story screens need from this scene. */
  private storyHost(): StoryHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      get state() {
        return scene.state;
      },
      minute: () => Math.max(scene.state.minute, scene.clock.nowMinute()),
      dispatch: (action) => scene.dispatch(action),
      frame: () =>
        scene.tab === 'colony'
          ? scene.chipFrame()
          : scene.tab === 'map'
            ? scene.mapChipFrame()
            : null,
      place: () => {
        const { w, h } = viewSize(scene);
        return {
          mode: scene.panelMode(),
          screenW: w,
          screenH: h,
          top: scene.topBar.height,
          bottom: TAB_H,
        };
      },
      closeOthers: () => {
        scene.closeOtherSheets();
        if (scene.missionUi.afterOpen) scene.missionUi.closeAfter(); // two sheets never share the bottom
      },
      busy: () => scene.starting || !scene.ready,
      handOn: () => !!scene.shipInput?.inHand,
      sheetOpen: () => scene.otherSheetKey() !== '' || scene.missionUi.afterOpen || scene.crowded(),
      openEnding: (act) => {
        const view = campaignView(scene.state);
        const data = {
          from: 'Colony',
          slot: scene.slot,
          act: act ?? (view.actTwoComplete ? 2 : 1),
          canBegin: view.canBeginActTwo,
        };
        void scene.flush().finally(() => scene.scene.start('Ending', data));
      },
      resultOpen: () => scene.missionUi.openResultFor,
      showResult: (missionId) => {
        const after = afterAction(scene.state, scene.state, { missionId });
        if (after) scene.missionUi.openInfo(after);
      },
      showHex: (hex) => scene.showHex(hex),
      openBrief: (hex) => scene.openAssault(hex),
      openResearch: () => scene.setTab('research'),
      openSquads: () => scene.setTab('squads'),
      openBuild: () => {
        scene.setTab('colony');
        if (!scene.buildMenu.open) scene.toggleBuildMenu();
      },
      showRoom: (roomId) => {
        scene.setTab('colony');
        scene.select({ kind: 'room', id: roomId });
      },
      openMap: () => scene.setTab('map'),
      changed: () => scene.layoutBars(),
    };
  }

  /** The Map tab with the assault briefing of a story hex open (M4g). */
  openAssault(hex: string): void {
    if (!this.ready) return;
    this.mapAssaultPending = hex;
    this.setTab('map');
    this.selectPendingAssault();
  }

  private mapAssaultPending: string | null = null;

  private selectPendingAssault(): void {
    if (!this.mapAssaultPending || !this.eden || this.tab !== 'map') return;
    const hex = this.mapAssaultPending;
    this.mapAssaultPending = null;
    if (!this.eden.openBriefing(hex, 'assault')) this.eden.select(hex);
    this.layoutBars();
  }

  /** Go to a mission: the Map tab, with its sheet open. */
  openMission(missionId: string): void {
    if (!this.ready) return;
    this.mapMissionPending = missionId;
    this.setTab('map');
    this.selectPendingMission();
  }

  private selectPendingMission(): void {
    if (!this.mapMissionPending || !this.eden || this.tab !== 'map') return;
    const id = this.mapMissionPending;
    this.mapMissionPending = null;
    this.eden.openMission(id);
    this.layoutBars();
  }

  /** A mission resolved (auto, or pulled out): a toast, and the after-action sheet too when nothing else is open. */
  private onMissionEvents(events: readonly ColonyEvent[], before: ColonyState): void {
    for (const e of events) {
      if (e.type !== 'mission_resolved' || !(e.auto || e.extracted)) continue;
      const after = afterAction(this.state, before, e as ResolvedEvent);
      if (!after) continue;
      this.missionUi.announce(after, this.time.now);
      if (!this.anySheetOpen()) this.missionUi.openAfter();
    }
  }

  /** Any sheet, list or mode the after-action sheet would cover (or be covered by). */
  private anySheetOpen(): boolean {
    return this.missionUi.afterOpen || this.otherSheetKey() !== '' || this.story.isOpen;
  }

  /**
   * What is open besides the after-action sheet, as a key that changes when anything opens, closes or changes:
   * empty when nothing is. Sheets show one at a time, and the newest wins.
   */
  private otherSheetKey(): string {
    const parts: string[] = [];
    if (this.report.isOpen) parts.push('report');
    if (this.people.isOpen) parts.push('people');
    if (this.soldierUi?.isOpen) parts.push('soldiers');
    if (this.shipUi?.isOpen) parts.push('ship');
    if (this.selection !== null) parts.push(`sel:${this.selection.kind}:${this.selection.id}`);
    if (this.mode.kind !== 'browse') parts.push(`mode:${this.mode.kind}`);
    if (this.buildMenu.open) parts.push('build');
    if (this.callsUi?.isOpen) parts.push('calls');
    if (this.tab === 'map' && this.eden) {
      if (this.eden.selection !== null)
        parts.push(`hex:${this.eden.selection}:${this.eden.sheetKind}`);
      if (this.eden.isPickerOpen) parts.push('edenpick');
      if (this.eden.sheetKind === 'bay') parts.push('bay');
      // (the grown-board notice opens with no hex chosen: banners must still make room for it)
      if (this.eden.sheetKind === 'grown') parts.push('grown');
    }
    if (this.tab === 'research' && this.research.isShown && this.research.selectedNode !== null) {
      parts.push(`node:${this.research.selectedNode}`);
    }
    if (this.tab === 'squads' && this.squads.isShown) {
      const flow = this.squads.flowKey();
      if (flow !== '') parts.push(`soldier:${flow}`);
      if (this.squads.isPickerOpen) parts.push('squadpick');
    }
    return parts.join('|');
  }

  /** Where the toast may not go: the box of the open sheet, and whether a full-screen list covers the screen. */
  private sheetSpace(): {
    sheet: { x: number; y: number; w: number; h: number } | null;
    overlay: boolean;
  } {
    const sheet = this.story.sheetRect
      ? this.story.sheetRect
      : this.tab === 'colony'
        ? this.panel.visible
          ? { ...this.panel.rect }
          : null
        : this.tab === 'map'
          ? (this.eden?.sheetBox() ?? null)
          : this.tab === 'research'
            ? this.research.sheetBox()
            : this.squads.sheetBox();
    const overlay =
      this.callsUi?.isOpen ||
      this.story.cardOpen ||
      this.opening.cardOpen ||
      this.report.isOpen ||
      this.people.isOpen ||
      this.soldierUi?.isOpen ||
      this.shipUi?.isOpen ||
      this.buildMenu.open ||
      (this.tab === 'map' && !!this.eden?.isPickerOpen) ||
      (this.tab === 'squads' && this.squads.isPickerOpen);
    return { sheet, overlay };
  }

  /** Close every sheet, list and mode but the after-action sheet (the toast is about to open it). */
  private closeOtherSheets(): void {
    this.callsUi?.close();
    this.closeColonyUi();
    if (this.selection !== null) this.select(null);
    while (this.eden?.escape());
    while (this.squads.isShown && this.squads.escape());
    while (this.research.isShown && this.research.escape());
    this.layoutBars();
    this.sheetKey = '';
  }

  /** Per frame: when another sheet opens (or changes) while the after-action sheet is up, the after-action gives way. */
  private watchSheets(): void {
    const key = this.otherSheetKey();
    if (key === this.sheetKey) return;
    this.sheetKey = key;
    if (key !== '' && this.story.isOpen) this.story.close();
    if (key !== '' && this.missionUi.afterOpen) {
      this.missionUi.closeAfter();
      this.layoutBars();
    }
  }

  private squadsHost(): SquadsHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      storeButtons: (subject) => scene.storeUi.buttons(subject),
      get state() {
        return scene.state;
      },
      nowMinute: () => scene.clock.nowMinute(),
      dispatch: (action) => scene.dispatch(action),
      note: (line) => scene.eventLine.show(line, scene.time.now),
      // the strike cards take the top of the Squads tab, and the roster starts under them
      frame: () => {
        const f = scene.edenHost().frame();
        const h = scene.strikeUi.rect.h;
        return { ...f, top: f.top + (scene.tab === 'squads' && h > 0 ? h + 8 : 0) };
      },
      openMission: (id) => scene.openMission(id),
    };
  }

  private researchHost(): ResearchHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      storeButtons: (subject) => scene.storeUi.buttons(subject),
      get state() {
        return scene.state;
      },
      dispatch: (action) => scene.dispatch(action),
      note: (line) => scene.eventLine.show(line, scene.time.now),
      // the strike cards take the top of the tab, as on Squads
      frame: () => {
        const f = scene.edenHost().frame();
        const h = scene.strikeUi.rect.h;
        return { ...f, top: f.top + (scene.tab === 'research' && h > 0 ? h + 8 : 0) };
      },
    };
  }

  // --- M3b2: the Map tab (Eden's war table) ----------------------------------------------------------------
  /** What the war table needs from this scene. */
  private edenHost(): EdenHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      storeButtons: (subject) => scene.storeUi.buttons(subject),
      clearTop: () => scene.clearTop(),
      get state() {
        return scene.state;
      },
      nowMinute: () => scene.clock.nowMinute(),
      nowMs: () =>
        scene.speed === 1 && scene.session.clock
          ? scene.session.clock.nowMs()
          : scene.clock.nowMinute() * 60_000,
      dispatch: (action) => scene.dispatch(action),
      openEvent: (id) => scene.openMissionEvent(id),
      events: () => scene.eventLog,
      fight: (id) => void scene.fightMission(id),
      battleResultPending: () => scene.battleResultPending(),
      afterOpen: () => scene.missionUi.afterOpen,
      note: (line) => scene.eventLine.show(line, scene.time.now),
      frame: () => {
        const { w, h } = viewSize(scene);
        return {
          w,
          h,
          top: scene.topBar.height,
          bottom: TAB_H,
          wide: scene.panelMode() === 'side',
          crowded: scene.strikeUi.current.length > 0 || scene.anySheetOpen(),
        };
      },
    };
  }

  /** Bake or load Eden's art and build the table. Safe to call twice. */
  private async loadEden(): Promise<void> {
    if (this.eden || this.edenLoading || !this.alive) return;
    const run = this.run;
    this.edenLoading = true;
    try {
      const webgl = this.game.renderer.type === Phaser.WEBGL;
      const source = await chooseEdenArt({ webgl, search: location.search });
      await loadEdenArt(this, DPR, source);
      if (!this.alive || run !== this.run) return; // the scene shut down (or restarted) while loading
      this.eden = new EdenView(this, this.edenHost());
      if (this.tab === 'map') this.enterMap();
      this.selectPendingHex();
      this.selectPendingBrief();
      this.selectPendingAssault();
      this.selectPendingDrop();
      this.selectPendingCall();
      this.selectPendingMission();
      this.selectPendingBay();
    } catch (err) {
      console.warn('[eden] the war table could not start', err);
    } finally {
      if (run === this.run) this.edenLoading = false;
    }
  }

  /** A room sheet's soldier buttons: the craft list of a crafting room, the Training Range's trainees. */
  openSoldierUi(id: string, arg?: string): void {
    if (id === 'craft' && (arg === 'fabricator' || arg === 'foundry'))
      this.soldierUi.openCraft(arg as CraftRoom);
    else if (id === 'trainees') this.soldierUi.openTrainees();
    else if (id === 'armory') this.soldierUi.openArmory();
  }

  /** The Ship status sheet (the Bridge's button), at a tab. */
  openShip(tab?: string): void {
    if (!this.ready) return;
    this.closeColonyUi();
    this.shipUi.openStatus(tab);
    this.layoutBars();
  }

  /** Leaving a hex cedes it, so it is asked on a sheet of its own (M4h). */
  private confirmLeave(line: StrikeLine): void {
    this.closeOtherSheets();
    this.shipUi.openLeave(
      line.text,
      () =>
        this.strikeUi.current.some(
          (l) => l.attackId === line.attackId && l.actions.some((a) => a.id === 'leave'),
        ),
      () => this.respondStrike(line.attackId, 'leave'),
    );
    this.layoutBars();
  }

  /** The Settings sheet (M4h), over whichever tab is open. */
  openSettings(): void {
    if (!this.ready) return;
    this.closeOtherSheets();
    this.shipUi.openSettings();
    this.layoutBars();
  }

  /** A choice that changes how things are drawn: save, then start again with Settings where it was. */
  restartForSettings(): void {
    const settings = { tab: this.tab, at: this.shipUi.list.scrolled };
    void this.flush(true)
      .then(applyFontChoice)
      .then(() => {
        if (this.alive) this.scene.start('Colony', { slot: this.slot, settings });
      });
  }

  /** What the store's screens need from this scene (M4i). */
  private storeHost(): StoreHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    return {
      scene,
      slot: scene.slot,
      state: () => scene.state,
      nowMinute: () => Math.max(scene.state.minute, scene.clock.nowMinute()),
      openInfo: (after) => {
        scene.topBar.fold();
        scene.layoutBars(); // the sheet is measured under the bar as it now stands
        scene.missionUi.openInfo(after);
        scene.layoutBars();
      },
      refreshSheet: () => scene.missionUi.refreshLive(),
      dispatch: (action) => scene.dispatch(action),
      sync: () => scene.syncNow(),
      say: (line) => scene.eventLine.show(line, scene.time.now),
    };
  }

  /** What the bell and the Codex need from this scene (M4h). */
  private codexHost(): FlowHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host object reads the live scene
    const scene = this;
    const places: Places = {
      showHex: (hex) => scene.showHex(hex),
      showStrikes: () => {
        // the cards stand over the cutaway and the war table while nothing else is open
        scene.closeOtherSheets();
        if (scene.tab !== 'colony' && scene.tab !== 'map') scene.setTab('colony');
      },
      openMission: (id) => scene.openMission(id),
      openMissionEvent: (id) => scene.openMissionEvent(id),
      openCall: (id) => scene.openCall(id),
      showRoom: (roomId) => scene.storyHost().showRoom(roomId),
      openStory: (view) => scene.story.openView(view),
      openResearch: () => scene.setTab('research'),
      openCraft: (room) => scene.openSoldierUi('craft', room),
      openBuild: () => scene.storyHost().openBuild(),
      openShuttleBay: () => scene.openShuttleBay(),
    };
    return {
      scene,
      state: () => scene.state,
      nowMs: () => scene.serverMs(),
      slot: scene.slot,
      store: scene.speed > 1 ? null : localStorage,
      ship: () => scene.shipUi,
      closeOthers: () => scene.storyHost().closeOthers(),
      go: (target) => {
        goTo(places, target);
        scene.layoutBars();
      },
      openSheet: (after) => scene.missionUi.openInfo(after),
      openReport: (model) => {
        scene.closeOtherSheets();
        scene.report.open(model, scene.reportPlace());
      },
      replay: (card, after) => scene.story.replay(card, after),
      changed: () => scene.layoutBars(),
    };
  }

  /** The Memorial Wall's list of the fallen (a standing Chapel's button, or a tap on the wall). */
  openMemorial(): void {
    if (!this.ready || !hasChapel(this.state)) return;
    this.closeColonyUi();
    this.shipUi.openMemorial();
    this.layoutBars();
  }

  /** The list of crew to arm first (a boarded room's or the Armory's button). */
  openArmList(): void {
    if (!this.ready) return;
    this.closeColonyUi();
    this.shipUi.openArm();
    this.layoutBars();
  }

  /** The Lab's button: open the Research tab. */
  openResearch(): void {
    this.setTab('research');
  }

  /** Switch the bottom tab: Colony, Map (the war table) and Squads open a view today. */
  setTab(tab: TabId): void {
    if (!this.ready) return;
    if (!OPEN_TABS.includes(tab)) return;
    if (tab !== 'colony' && this.state.campaign.opening) return; // the trials are all on the ship
    if (tab === 'ship') {
      // The Ship tab is the Ship status sheet, over the cutaway: the Colony tab shows behind it.
      if (this.tab !== 'colony') this.setTab('colony');
      if (this.tab === 'colony') this.openShip();
      return;
    }
    this.callsUi?.close();
    if (tab === this.tab) return;
    if (this.missionUi.afterOpen) this.missionUi.closeAfter(); // one sheet at a time: it does not follow the tab
    const from = this.tab;
    this.tab = tab;
    this.tabBar.setActive(tab);
    if (from === 'map') {
      this.eden?.hide();
      this.edenLoadingLabel?.setVisible(false);
    }
    if (from === 'squads') this.squads.hide();
    if (from === 'research') this.research.hide();
    if (tab === 'colony') {
      this.world.setVisible(true);
      this.zone.setInteractive();
      if (this.colonyStale) this.syncColony(); // the cutaway was not redrawn while another tab was open
      this.updatePanelRows();
    } else {
      if (from === 'colony') {
        this.closeColonyUi();
        this.world.setVisible(false);
        this.zone.disableInteractive();
        this.cluster.setVisible(false);
        this.banner.hide();
        this.tipCard.hide();
        this.shipInput?.cancel();
        this.hover(null, 0, 0);
        this.zoomBtn.setVisible(false);
      }
      if (tab === 'squads') this.squads.show();
      else if (tab === 'research') this.research.show();
      else if (this.eden) this.enterMap();
      else {
        const { w, h } = viewSize(this);
        this.edenLoadingLabel ??= this.add
          .text(w / 2, h / 2, t('ui.eden.loading'), {
            fontFamily: FONT_DISPLAY,
            fontSize: fontPx(20),
            color: COLORS.textDim,
          })
          .setOrigin(0.5)
          .setResolution(DPR)
          .setDepth(HUD_DEPTH - 1);
        this.edenLoadingLabel.setPosition(w / 2, h / 2).setVisible(true);
        void this.loadEden();
      }
    }
    this.mapSig = '';
    this.layoutBars();
  }

  /**
   * Close every colony sheet and mode: report, roster and lists, selection and its panel, assign and place
   * modes, the build menu. Returns true when something was open.
   */
  private closeColonyUi(): boolean {
    const open =
      this.story.isOpen ||
      this.report.isOpen ||
      this.people.isOpen ||
      this.soldierUi?.isOpen ||
      this.shipUi?.isOpen ||
      this.selection !== null ||
      this.mode.kind !== 'browse' ||
      this.buildMenu.open;
    if (this.story.isOpen) this.story.close();
    if (this.report.isOpen) this.report.close();
    this.closeOverlays();
    return open;
  }

  private enterMap(): void {
    this.edenLoadingLabel?.setVisible(false);
    this.eden?.show();
    this.layoutBars();
  }

  /** Bars, strip, sheet and the event line while the war table is open. */
  private layoutMap(w: number, h: number, top: number): void {
    if (this.edenLoadingLabel?.visible)
      this.edenLoadingLabel.setPosition(w / 2, (top + h - TAB_H) / 2);
    this.eden?.layout();
    this.placeMissionStrip();
    this.eden?.refreshFoot();
    this.placeEventLine(this.time.now);
  }

  /** The y under the war table's banners, chips and Zoom button (M4h): what stands at its foot stays below. */
  private clearTop(): number {
    const zoom = this.zoomBtn?.visible ? this.zoomBtn.y + this.zoomBtn.height / 2 + 4 : 0;
    return Math.max(zoom, (this.eden?.viewport.y ?? 0) + this.bannerOffset());
  }

  /** Room the mission banner takes at the top of the screen (zero when it is hidden). */
  private bannerOffset(): number {
    const r = this.missionUi?.bannerRect;
    const c = this.convoyStrip?.rect;
    const k = this.callsUi?.chipRect;
    return (
      (this.missionUi?.extraTop ?? 0) +
      (r && r.h > 0 ? r.h + 6 : 0) +
      (c && c.h > 0 ? c.h + 6 : 0) +
      (k && k.h > 0 ? k.h + 6 : 0)
    );
  }

  /** The buttons on screen the recent-events line must not cover. */
  private actionButtons(): Rect[] {
    const { w, h } = viewSize(this);
    const sheet = this.sheetSpace().sheet;
    return [
      { x: 0, y: h - TAB_H, w, h: TAB_H },
      ...(this.tab === 'colony' ? [this.cluster.rect] : []),
      ...(sheet ? [sheet] : []),
      ...(this.zoomBtn?.visible ? [this.zoomRect()] : []),
      ...(this.keysBtn?.visible
        ? [{ x: this.keysBtn.x - 22, y: this.keysBtn.y - 22, w: 44, h: 44 }]
        : []),
      ...(this.story?.chipRects() ?? []),
    ];
  }

  private zoomRect(): Rect {
    const b = this.zoomBtn;
    return { x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height };
  }

  private placeEventLine(now: number): void {
    const buttons = this.actionButtons();
    if (this.tab === 'research') {
      const vp = this.research.viewport;
      this.eventLine.place(vp.x + 8, vp.y + vp.h - RESEARCH_EVENT_H + 4, vp.w - 16, now, buttons);
      return;
    }
    if (this.tab === 'squads') {
      const vp = this.squads.viewport;
      this.eventLine.place(vp.x + 8, vp.y + vp.h - EVENT_H + 4, vp.w - 16, now, buttons);
      return;
    }
    const vp = this.eden?.viewport ?? { x: 0, y: this.topBar.height, w: 100 };
    this.eventLine.place(vp.x + 8, vp.y + 8 + this.bannerOffset(), vp.w - 16, now, buttons);
  }

  // --- camera and input ---------------------------------------------------------------------------------
  private get view(): View {
    return this.cam.view;
  }

  private applyView(): void {
    const v = this.view;
    const vp = this.viewport;
    let wx = vp.x - v.scrollX * v.zoom;
    let wy = vp.y - v.scrollY * v.zoom;
    if (this.pixel) {
      // whole device px, so every art px lands on the device grid at the snapped zooms
      wx = Math.round(wx * DPR) / DPR;
      wy = Math.round(wy * DPR) / DPR;
      for (const rv of this.roomViews.values()) this.parallaxRoom(rv);
    }
    this.world.setScale(v.zoom).setPosition(wx, wy);
    if (this.ready && this.state) this.cullRooms();
    this.incidentFx?.setZoom(v.zoom);
    if (this.space) this.lookOut(v, vp);
    const mini = v.zoom < PIPS_MIN_ZOOM;
    if (mini !== this.signsMini) {
      this.signsMini = mini;
      if (this.signG && this.state) this.drawSigns();
    }
  }

  /** What changes as the view steps out to all of her: the sky, her far picture, and the words over the rooms. */
  private lookOut(v: View, vp: Viewport): void {
    const all = this.wholeNow().zoom;
    const near = zoomLevels()[0]!;
    const k = Math.min(1, Math.max(0, (1 / v.zoom - 1 / near) / (1 / all - 1 / near)));
    // near by, with her box of rooms across the whole screen, there is no sky under the top of it
    const ship = shipShape();
    const shut = k === 0 && v.scrollY + vp.h / v.zoom < HULL_Y + ship.Y(1) && !this.sky?.up;
    const foot = vp.y + (HULL_Y + ship.Y(0) + 8 - v.scrollY) * v.zoom;
    this.space.place(v, vp, k, shut ? Math.min(vp.y + vp.h, foot) : undefined);
    this.hull.setView(v.zoom, all, DPR, { x: v.scrollX, y: v.scrollY, w: vp.w / v.zoom, h: vp.h / v.zoom }); // prettier-ignore
    const words = !seesWhole(v.zoom, all, near);
    if (words === this.words) return;
    this.words = words;
    this.signG.setVisible(words);
    this.layerNotes.setVisible(words);
    this.incidentFx.setWords(words);
  }

  /** The arrow keys (M4h): from room to room on the cutaway, from hex to hex on the war table. WASD still pans. */
  private keyCursor(): BoardCursor {
    let at: string | null = null;
    /** The build or move spot under the cursor, while one of those is being placed. */
    let cell: { layer: number; x: number } | null = null;
    const boxSpot = (box: Rect, label: string): CursorSpot => {
      const from = worldToScreen(this.view, this.viewport, box.x, box.y);
      const z = this.view.zoom;
      return { label, rect: { ...from, w: box.w * z, h: box.h * z } };
    };
    const placing = (): boolean => this.mode.kind === 'place' || this.mode.kind === 'move';
    /** The whole rectangle a spot would give the room being placed. */
    const spotRect = (s: { layer: number; x: number }): Rect => {
      const { width, decks } = this.modeSpots();
      const first = cellRect(s.layer, s.x);
      return { ...first, w: first.w * width, h: (decks - 1) * LAYER_PITCH + first.h };
    };
    const cellSpot = (): CursorSpot | null => {
      if (!cell || !placing()) return null;
      return boxSpot(
        spotRect(cell),
        t('ui.access.spot', { deck: cell.layer + 1, column: cell.x + 1 }),
      );
    };
    const rooms = (): { id: string; kind: 'room' | 'bay'; box: Rect; name: string }[] => [
      ...this.state.rooms.map((r) => ({
        id: r.id,
        kind: 'room' as const,
        box: roomRect(r),
        name: roomName(r),
      })),
      ...(Object.keys(HULL_BAYS) as HullBayId[]).map((id) => ({
        id,
        kind: 'bay' as const,
        box: hullBayRect(id),
        name: t(`ui.access.bay_${id}`),
      })),
    ];
    const roomSpot = (): CursorSpot | null => {
      const item = rooms().find((r) => r.id === at);
      if (!item) return null;
      return boxSpot(item.box, item.name);
    };
    return {
      move: (dx, dy) => {
        // a list or a card over the view takes the keys; a room's or a hex's own sheet does not
        const covered =
          this.report.isOpen ||
          this.people.isOpen ||
          this.soldierUi?.isOpen ||
          this.shipUi?.isOpen ||
          this.buildMenu.open ||
          this.callsUi?.isOpen ||
          this.eden?.isPickerOpen;
        if (this.starting || covered || this.story.isOpen) return null;
        if (this.tab === 'map') return this.eden?.cursorMove(dx, dy) ?? null;
        if (this.tab !== 'colony') return null;
        if (placing()) {
          const spots = this.modeSpots().spots;
          const centre = (s: { layer: number; x: number }) => {
            const r = spotRect(s);
            return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
          };
          const from = spots.find((s) => s.layer === cell?.layer && s.x === cell.x) ?? null;
          const first = spots[0] ? centre(spots[0]) : { x: 0, y: 0 };
          cell = step(spots, from, centre, dx, dy, first) ?? from;
          const here = cellSpot();
          if (cell) this.reveal(spotRect(cell));
          return here;
        }
        const list = rooms();
        const centre = (r: (typeof list)[number]) => ({
          x: r.box.x + r.box.w / 2,
          y: r.box.y + r.box.h / 2,
        });
        const from = list.find((r) => r.id === (this.selection?.id ?? at)) ?? null;
        const vp = this.viewport;
        const home = screenToWorld(this.view, vp, vp.x + vp.w / 2, vp.y + vp.h / 2);
        const next = step(list, from, centre, dx, dy, home) ?? from;
        if (!next) return null;
        at = next.id;
        // choosing who goes where: the cursor only points, and Enter drops them there
        if (this.mode.kind === 'assign') {
          this.reveal(next.box);
          return roomSpot();
        }
        this.select({ kind: next.kind, id: next.id } as Selection);
        return roomSpot();
      },
      press: () => {
        if (placing() && cell) {
          this.placeAt(cell);
          cell = null;
          return true;
        }
        const m = this.mode;
        const room = this.state.rooms.find((r) => r.id === at);
        if (m.kind !== 'assign' || !room) return false;
        this.setMode({ kind: 'browse' });
        this.dropCrew(m.colonistId, room);
        this.select({ kind: 'colonist', id: m.colonistId });
        return true;
      },
      spot: () => {
        if (this.tab === 'map') return this.eden?.cursorSpot() ?? null;
        return placing() ? cellSpot() : roomSpot();
      },
      clear: () => {
        at = null;
        cell = null;
      },
    };
  }

  private bindInput(): void {
    setCursor(this, this.keyCursor());
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
      kb.on('keydown', (e: KeyboardEvent) => {
        if (this.starting) return; // a battle is being built: nothing may leave the colony under it
        if (e.code === 'Escape') {
          if (this.keysCard.isOpen) this.keysCard.close();
          else this.escape();
          return;
        }
        if (this.keysCard.isOpen) {
          if (e.key === '?') this.keysCard.close();
          return;
        }
        const key = shortcutFor(
          { key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, repeat: e.repeat },
          { dialog: this.dialogUp(), typing: typingNow(), menu: this.buildMenu.open },
        );
        if (!key) return;
        e.preventDefault();
        this.shortcut(key);
      });
    }
    this.shipInput = new ShipInput(this, this.inputHost());
  }

  private escape(): void {
    // a sheet opened above the story card closes first; the card itself closes last
    const sheetAbove = this.otherSheetKey() !== '' && !this.story.isOpen;
    if (this.callsUi.isOpen) {
      this.callsUi.close();
      return;
    }
    if (!sheetAbove && this.story.escape()) return;
    if (this.missionUi.afterOpen) {
      this.missionUi.closeAfter();
      return;
    }
    if (this.tab === 'research') {
      if (!this.research.escape()) this.setTab('colony');
      return;
    }
    if (this.tab === 'squads') {
      if (!this.squads.escape()) this.setTab('colony');
      return;
    }
    if (this.tab === 'map') {
      if (this.closeColonyUi()) return;
      if (!this.eden?.escape()) this.setTab('colony');
      return;
    }
    if (this.report.isOpen) {
      this.report.close();
      return;
    }
    if (this.people.isOpen) {
      this.people.close();
      return;
    }
    if (this.shipUi?.isOpen) {
      this.shipUi.close();
      return;
    }
    // --- M2d build half: escape
    if (this.mode.kind !== 'browse') {
      this.cancelMode();
      return;
    }
    if (this.buildMenu.open) {
      this.closeBuildMenu();
      return;
    }
    // --- end M2d build half: escape
    if (this.selection) this.select(null);
    else this.scene.start('Title');
  }

  /** A card, a list or a full-screen sheet is up, here or on the page: keys, wheel and hover leave the ship alone. */
  private dialogUp(): boolean {
    return (
      this.story.cardOpen ||
      this.opening.cardOpen ||
      this.report.isOpen ||
      this.people.isOpen ||
      !!this.soldierUi?.isOpen ||
      !!this.shipUi?.isOpen ||
      !!this.callsUi?.isOpen ||
      modalUp(this.children.list) ||
      !!document.querySelector('[role="alertdialog"]')
    );
  }

  private shortcut(key: Shortcut): void {
    switch (key.kind) {
      case 'zoom':
        this.stepZoom(key.dir);
        break;
      case 'frame':
        if (this.tab === 'map') this.eden?.frameAll();
        else if (this.tab === 'colony') {
          // back to the rooms from wherever the view has gone; from there out to all of her
          const home = this.framedView();
          const v = this.view;
          const there =
            v.zoom === home.zoom &&
            Math.hypot(v.scrollX - home.scrollX, v.scrollY - home.scrollY) * v.zoom < 4;
          flyTo(this.cam, there ? this.wholeNow() : home, this.viewport, reducedMotion());
        }
        break;
      case 'tab': {
        const tab = OPEN_TABS[key.index];
        if (tab) this.setTab(tab);
        break;
      }
      case 'build':
        if (this.tab !== 'colony') this.setTab('colony');
        if (this.tab !== 'colony') break;
        if (this.mode.kind !== 'browse') this.setMode({ kind: 'browse' });
        this.toggleBuildMenu();
        break;
      case 'collect':
        if (collectAllModel(this.state).enabled) void this.dispatch({ type: 'collectAll' });
        break;
      case 'urgent':
        this.jumpToUrgent();
        break;
      case 'help':
        this.keysCard.open();
        break;
    }
  }

  /** Space: an incident, then a full tray, then an idle person; again for the next one. */
  private jumpToUrgent(): void {
    if (this.tab !== 'colony') this.setTab('colony');
    if (this.tab !== 'colony') return;
    if (this.mode.kind !== 'browse') this.setMode({ kind: 'browse' });
    const trays = this.state.rooms
      .filter((r) => this.statuses.get(r.id)?.trayFull)
      .map((r) => r.id);
    // someone who could take a post: not a soldier, not hurt, not on the way down
    const idle = this.state.colonists
      .filter(
        (c) =>
          c.roomId === null &&
          !c.building &&
          isCrew(this.state, c) &&
          (c.injuredUntil ?? 0) <= this.state.minute &&
          this.actors.has(c.id),
      )
      .map((c) => c.id);
    const next = nextUrgent(this.state, trays, idle, this.urgent);
    this.urgent = next;
    if (!next) return;
    if (next.kind === 'incident') this.select({ kind: 'room', id: next.roomId });
    else if (next.kind === 'idle') this.select({ kind: 'colonist', id: next.colonistId });
    else {
      // a full tray is shown, not opened: one tap on the room collects it
      this.select(null);
      const room = this.state.rooms.find((r) => r.id === next.roomId);
      if (room) this.reveal(roomRect(room), true);
      this.bounce(next.roomId);
    }
  }

  private inputHost(): ShipInputHost {
    return {
      active: () => this.ready && this.tab === 'colony' && !this.starting,
      dialog: () => this.dialogUp(),
      camera: () => this.cam,
      world: () => this.worldAt(this.view.zoom),
      viewport: () => this.viewport,
      cover: () => this.scrollCover(),
      steps: () => this.steps(),
      moved: () => this.applyView(),
      target: (x, y) => this.targetAt(x, y),
      browsing: () => this.mode.kind === 'browse' && !this.buildMenu.open,
      canCarry: (id) => {
        const c = this.state.colonists.find((x) => x.id === id);
        return !!c && !c.building;
      },
      tap: (x, y) => this.tap(x, y),
      tapOff: (p) => this.tapOff(p),
      rightClick: (x, y, overShip) => this.rightClick(x, y, overShip),
      carryStart: (id, x, y) => this.carryStart(id, x, y),
      carryMove: (x, y) => {
        if (this.carry) Object.assign(this.carry, { x, y });
      },
      carryEnd: (x, y) => this.carryEnd(x, y),
      carryCancel: () => this.cancelCarry(),
      sweep: (x, y, taken) => this.sweepAt(x, y, taken),
      hover: (target, x, y) => this.hover(target, x, y),
      zone: () => this.zone,
    };
  }

  private targetAt(x: number, y: number): Target {
    if (this.whole) {
      // nobody is picked up from out here: a press is the ship's
      const room = this.mode.kind === 'browse' ? this.roomAtScreen(x, y) : null;
      return room ? { kind: 'room', id: room.id } : { kind: 'empty', id: '' };
    }
    if (this.mode.kind === 'browse' && !this.buildMenu.open) {
      const tray = this.trayAt(x, y);
      if (tray) return { kind: 'tray', id: tray };
    }
    const hit = this.hitTest(x, y);
    if (hit?.kind === 'colonist') return { kind: 'person', id: hit.id };
    if (hit) return { kind: 'room', id: hit.id };
    if (!this.inViewport(x, y)) return { kind: 'empty', id: '' };
    const w = screenToWorld(this.view, this.viewport, x, y);
    const bay = hullBayAt(this.state, w.x, w.y, this.view.zoom);
    return bay ? { kind: 'room', id: bay } : { kind: 'empty', id: '' };
  }

  private inViewport(x: number, y: number): boolean {
    const vp = this.clearRect();
    return x >= vp.x && x <= vp.x + vp.w && y >= vp.y && y <= vp.y + vp.h;
  }

  /** The Zoom button: out from the rooms to all of her, and back to where the ship opens. */
  private cycleZoom(): void {
    if (this.tab === 'map') return void this.eden?.cycleZoom();
    const out = !this.whole && this.zoomTarget() <= this.openZoom * 1.01;
    flyTo(this.cam, out ? this.wholeNow() : this.framedView(), this.viewport, reducedMotion());
  }

  // --- the whole ship (docs/design-bible.md, "The Ember (redesign, M4j)", "Every day") ----------------------------------
  /** The steps the zoom rests on: all of her, then the rooms' own. */
  private steps(): number[] {
    return [this.wholeNow().zoom, ...zoomLevels()];
  }

  /** The view of all of her: clear of the bars, the banners and the buttons over them. */
  private wholeNow(): View {
    const all = this.viewport;
    const clear = this.panel?.visible ? this.clearRect() : all;
    const vp = clear.w > 220 && clear.h > 160 ? clear : all;
    const mid = vp.y + vp.h / 2;
    let top = vp.y + this.bannerOffset();
    let foot = vp.y + vp.h;
    for (const r of [this.cluster.rect, ...(this.story?.chipRects() ?? [])]) {
      if (r.h <= 0 || r.w <= 0) continue;
      if (r.y > mid) foot = Math.min(foot, r.y);
      else top = Math.max(top, r.y + r.h);
    }
    if (this.tipCard?.visible) top = Math.max(top, this.tipCard.rect.y + this.tipCard.rect.h);
    if (this.zoomBtn?.visible && vp.w < 700) top = Math.max(top, this.zoomBtn.y + this.zoomBtn.height / 2); // prettier-ignore
    if (foot - top < 90) [top, foot] = [vp.y, vp.y + vp.h];
    const free = { x: vp.x + 8, y: top + 8, w: vp.w - 16, h: foot - top - 16 };
    return wholeView(all, free, zoomLevels()[0]!);
  }

  /** What the camera keeps to at a zoom: the rooms, and further out more and more of the ship. */
  private worldAt(zoom: number): Rect {
    const near = zoomLevels()[0]!;
    return boundsAt(zoom, roomsBounds(), near, this.wholeNow(), this.viewport);
  }

  /** Is all of her in view, or nearly? */
  private get whole(): boolean {
    return seesWhole(this.zoomTarget(), this.wholeNow().zoom, zoomLevels()[0]!);
  }

  /** A world box on the screen. */
  private onScreen(r: Rect): Rect {
    const a = worldToScreen(this.view, this.viewport, r.x, r.y);
    return { x: a.x, y: a.y, w: r.w * this.view.zoom, h: r.h * this.view.zoom };
  }

  /** Close in on the rooms at a point of the ship. */
  private closeIn(x: number, y: number): void {
    const zoom = this.openZoom;
    const to = centerOn({ ...this.view, zoom }, this.clearRect(), x, y);
    flyTo(this.cam, to, this.viewport, reducedMotion());
  }

  private zoomTarget(): number {
    return this.cam.zoom?.target ?? this.view.zoom;
  }

  /** One crisp step closer or further, about the middle of what shows. */
  private stepZoom(dir: 1 | -1): void {
    if (this.tab === 'map') return void this.eden?.stepZoom(dir);
    if (this.tab !== 'colony') return;
    const steps = this.steps();
    const at = steps.reduce((b, z, i) => (Math.abs(Math.log(z / this.zoomTarget())) < Math.abs(Math.log(steps[b]! / this.zoomTarget())) ? i : b), 0); // prettier-ignore
    this.zoomStepTo(Math.min(steps.length - 1, Math.max(0, at + dir)));
  }

  private zoomStepTo(index: number): void {
    const vp = this.clearRect();
    const steps = this.steps();
    if (index === 0) return flyTo(this.cam, this.wholeNow(), this.viewport, reducedMotion());
    zoomTo(this.cam, steps[index]!, vp.x + vp.w / 2, vp.y + vp.h / 2, steps);
  }

  /** A second tap on a sheet or bar: the first opened it over the room, and the two together zoom. */
  private tapOff(p: Phaser.Input.Pointer): void {
    if (
      this.mode.kind !== 'browse' ||
      !this.lastTap ||
      tapHitsControl(this.input.hitTestPointer(p), (o) => o === this.zone || o instanceof HoloRect)
    )
      return;
    const last = this.lastTap;
    const room = this.state.rooms.find((r) => r.id === last.roomId);
    if (room && this.time.now - last.at <= DOUBLE_TAP_MS) {
      this.lastTap = null;
      this.toggleRoomZoom(room);
    }
  }

  /**
   * The right button: send the selected person to the room under it; otherwise leave the mode or close what is
   * open. It never leaves for the title.
   */
  private rightClick(x: number, y: number, overShip: boolean): void {
    if (this.keysCard.isOpen) return this.keysCard.close();
    if (this.tab !== 'colony' || this.story.cardOpen || this.opening.cardOpen) return;
    if (this.mode.kind !== 'browse') return this.cancelMode();
    const sel = this.selection;
    const room = overShip && !this.dialogUp() ? this.roomAtScreen(x, y) : null;
    if (sel?.kind === 'colonist' && room) {
      this.dropCrew(sel.id, room);
      this.bounce(room.id);
      return;
    }
    this.callsUi.close();
    this.closeColonyUi();
    this.select(null);
  }

  // --- M4k: the person in the hand -------------------------------------------------------------------------
  private carryStart(id: string, x: number, y: number): void {
    this.cancelCarry();
    const a = this.actors.get(id);
    if (!a) return;
    // picked up while carrying somebody: they are set down where the bearer stood
    if (a.bearing) this.setDown(a);
    a.route = null;
    a.fall = null;
    a.climb = null;
    a.cheer = -1;
    this.lift.cancel(id);
    this.layerCarry.addAt(a.img, 1);
    a.stagger = -1;
    a.img.setOrigin(0.5, 0.18).setAlpha(1);
    this.dropFoam(id);
    // the drop's pictures, asked for while the hand is still moving
    if (this.pixel) {
      for (const m of ['dangle', 'fall', 'land', 'run'] as const) {
        this.crewArt.motion(a.sheet, () => this.lookOf(a), m, true);
      }
    }
    this.carry = { id, x, y, offered: false };
    this.carryView.start(x);
    this.drawCarry(16); // under the finger at once; the rooms light on the next frame
  }

  /** Which rooms would take the person in the hand, and what they would add. */
  private offers(colonistId: string): Offer[] {
    const out: Offer[] = [];
    const minute = this.state.minute;
    for (const room of this.state.rooms) {
      const rect = roomRect(room);
      if (this.state.vault.incidents.some((i) => i.roomId === room.id)) {
        const ok =
          sendCrewBlock(this.state, room.id, minute) === undefined &&
          crewCandidates(this.state, room.id, minute).some((c) => c.id === colonistId);
        if (ok) out.push({ roomId: room.id, rect, respond: true, plan: null });
        continue;
      }
      const plan = dropPlan(this.state, colonistId, room);
      if (plan) out.push({ roomId: room.id, rect, respond: false, plan });
    }
    return out;
  }

  private drawCarry(dt: number): void {
    const cur = this.carry;
    const a = cur && this.actors.get(cur.id);
    if (!cur || !a) return;
    const still = reducedMotion();
    const w = screenToWorld(this.view, this.viewport, cur.x, cur.y);
    // held by the collar: the feet swing and dangle
    const angle = this.carryView.angle(cur.x, dt, still);
    a.x = w.x;
    a.y = w.y + COLONIST_H * 0.82;
    const key = this.pixel
      ? this.crewArt.motion(a.sheet, () => this.lookOf(a), 'dangle', true)
      : null;
    if (key) {
      const frame = motionFrame('dangle', this.time.now, still);
      this.showMotion(a, key, frame, DANGLE_GRIP.x / MOTION_W, DANGLE_GRIP.y / MOTION_H);
    } else {
      this.showSheet(a, FRAMES.walk[1 + 2 * loopFrame(this.time.now, 260, 2)]!);
      a.img.setOrigin(0.5, 0.18);
    }
    a.img.setFlipX(false).setPosition(w.x, w.y).setRotation(angle).setScale(a.sx, a.sy);
    const room = this.roomAtScreen(cur.x, cur.y);
    this.carryView.draw(room ? { id: room.id, rect: roomRect(room) } : null, this.view.zoom);
  }

  /** What a person looks like, for their motions (the sheet's own look). */
  private lookOf(a: Actor): ColonistLook {
    const c = this.state.colonists.find((x) => x.id === a.id)!;
    const look = this.crewLook(c);
    return colonistLook(c.id, look.outfit, look.named, armedNow(this.state, c.id));
  }

  /** Their own sheet again, feet on the floor. */
  private showSheet(a: Actor, frame: string = a.frame): void {
    if (a.img.texture.key !== a.sheet) a.img.setTexture(a.sheet, frame).setOrigin(0.5, 1);
    else a.img.setFrame(frame);
    a.frame = frame;
  }

  private showMotion(
    a: Actor,
    key: string,
    frame: number,
    ox = MOTION_FOOT.x / MOTION_W,
    oy = MOTION_FOOT.y / MOTION_H,
  ): void {
    if (a.img.texture.key !== key) a.img.setTexture(key, String(frame));
    else a.img.setFrame(String(frame));
    a.img.setOrigin(ox, oy);
  }

  /** The foam from a dousing hand's nozzle. */
  private showFoam(a: Actor, x: number, y: number, still: boolean): void {
    const key = this.crewArt.foam();
    if (!key) return;
    let img = this.foams.get(a.id);
    if (!img) {
      img = this.add.image(0, 0, key, '0');
      this.layerFx.add(img);
      this.foams.set(a.id, img);
    }
    const frame = still ? FOAM.still : loopFrame(this.time.now + a.seed, FOAM.ms, FOAM.frames);
    const left = a.face < 0;
    img
      .setFrame(String(frame))
      .setFlipX(left)
      .setOrigin(left ? 1 : 0, 0.5)
      .setPosition(x + a.face * (FOAM_AT.x - MOTION_FOOT.x), y - MOTION_FOOT.y + FOAM_AT.y);
  }

  private dropFoam(id: string): void {
    this.foams.get(id)?.destroy();
    this.foams.delete(id);
  }

  /** Back onto the floor's layer, standing as usual. */
  private putDown(a: Actor): void {
    this.layerActors.add(a.img);
    this.showSheet(a);
    a.img.setOrigin(0.5, 1).setRotation(0).setScale(a.sx, a.sy);
  }

  private carryEnd(x: number, y: number): void {
    const cur = this.carry;
    if (!cur) return;
    const a = this.actors.get(cur.id);
    const room = this.roomAtScreen(x, y);
    this.carry = null;
    this.carryView.clear();
    if (!a) return;
    this.putDown(a);
    const w = screenToWorld(this.view, this.viewport, x, y);
    const takes =
      !!room &&
      (this.state.vault.incidents.some((i) => i.roomId === room.id) ||
        dropPlan(this.state, cur.id, room) !== null);
    if (!reducedMotion()) {
      if (room && takes) {
        const r = roomRect(room);
        a.layer = floorDeck(room);
        a.x = Math.min(r.x + r.w - COLONIST_W / 2, Math.max(r.x + COLONIST_W / 2, w.x));
      } else {
        // nowhere to go: back to their own floor, under the hand's release only if that is their room
        a.layer = a.plan.layer;
        a.x = Math.min(a.plan.x1, Math.max(a.plan.x0, w.x));
      }
      a.y = floorY(a.layer, a.plan.depth);
      const from = Math.min(a.y, w.y + COLONIST_H * 0.82);
      a.fall = startFall(from);
      a.img.setPosition(a.x, from);
    } else {
      a.y = floorY(a.plan.layer, a.plan.depth);
      a.x = Math.min(a.plan.x1, Math.max(a.plan.x0, a.x));
      a.img.setPosition(a.x, a.y);
    }
    a.phase = 'stand';
    a.tx = a.x;
    if (room) this.dropCrew(cur.id, room);
  }

  /** A colonist sent to a room: an incident takes them as a responder, a full room swaps out its weakest. */
  private dropCrew(colonistId: string, room: Room): void {
    if (this.state.vault.incidents.some((i) => i.roomId === room.id)) {
      this.people.sendCrew(room.id, [colonistId]);
      return;
    }
    const plan = dropPlan(this.state, colonistId, room);
    if (!plan?.swapId) {
      this.people.assign(colonistId, room.id);
      return;
    }
    this.swap(colonistId, room, plan);
  }

  private swap(colonistId: string, room: Room, plan: DropPlan): void {
    const name = (id: string): string => {
      const c = this.state.colonists.find((x) => x.id === id);
      return c ? fullName(c) : '';
    };
    for (const action of plan.actions) if (this.dispatch(action)) return;
    this.eventLine.show(
      t('ui.drop.swapped', {
        name: name(colonistId),
        other: name(plan.swapId!),
        room: roomName(room),
      }),
      this.time.now,
    );
  }

  private cancelCarry(): void {
    const cur = this.carry;
    if (!cur) return;
    this.carry = null;
    this.carryView.clear();
    const a = this.actors.get(cur.id);
    if (!a) return;
    this.putDown(a);
    a.layer = a.plan.layer;
    a.x = Math.min(a.plan.x1, Math.max(a.plan.x0, a.x));
    a.y = floorY(a.layer, a.plan.depth);
    a.tx = a.x;
    a.phase = 'stand';
    a.img.setPosition(a.x, a.y);
  }

  /** A drag that began on a full tray takes every full tray it crosses. */
  private sweepAt(x: number, y: number, taken: Set<string>): void {
    const id =
      this.trayAt(x, y) ??
      (() => {
        const room = this.roomAtScreen(x, y);
        return room && this.roomViews.get(room.id)?.tray.visible ? room.id : null;
      })();
    if (id && !taken.has(id) && this.roomViews.get(id)?.tray.visible) {
      taken.add(id);
      this.bounce(id);
      void this.dispatch({ type: 'collect', roomId: id });
    }
  }

  private bounce(roomId: string): void {
    this.taps = this.taps.filter((x) => x.roomId !== roomId);
    this.taps.push({ roomId, t: 0 });
  }

  // --- M4k: hover ------------------------------------------------------------------------------------------
  private hover(target: Target | null, x: number, y: number): void {
    this.hovered = target && target.kind !== 'empty' ? { ...target, x, y } : null;
  }

  /** The light under the mouse, the bounce of a tap and the small card. */
  private drawHover(dt: number): void {
    const g = this.hoverG.clear();
    for (const tap of this.taps) {
      tap.t += dt;
      const room = this.state.rooms.find((r) => r.id === tap.roomId);
      if (!room) continue;
      const k = Math.min(1, tap.t / TAP_FX_MS);
      const r = roomRect(room);
      const grow = reducedMotion() ? 0 : 6 * Math.sin(Math.PI * k);
      g.fillStyle(0xfff2c8, 0.22 * (1 - k)).fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(3, 0xfff2c8, 0.9 * (1 - k)).strokeRect(
        r.x - grow,
        r.y - grow,
        r.w + 2 * grow,
        r.h + 2 * grow,
      );
    }
    this.taps = this.taps.filter((x) => x.t < TAP_FX_MS);
    const h = this.hovered;
    if (!h || this.carry || this.dialogUp()) return this.hoverCard.hide();
    let model: HoverModel | null;
    if (h.kind === 'person') {
      const a = this.actors.get(h.id);
      if (a) {
        g.lineStyle(2, 0xffffff, 0.9).strokeEllipse(a.x, a.y - 2, 40, 12);
        g.fillStyle(0xffffff, 0.14).fillEllipse(a.x, a.y - 2, 40, 12);
      }
      model = personHover(this.state, h.id);
    } else {
      const room = this.state.rooms.find((r) => r.id === h.id);
      const box = room ? roomRect(room) : hullBayRect(h.id as HullBayId);
      g.fillStyle(0xffffff, 0.07).fillRect(box.x, box.y, box.w, box.h);
      g.lineStyle(2, 0xffffff, 0.75).strokeRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);
      model = room ? roomHover(this.state, h.id) : null;
    }
    // the open sheet already says all this
    if (!model || this.selection?.id === h.id || this.mode.kind !== 'browse')
      return this.hoverCard.hide();
    this.hoverCard.show(model, h.x, h.y, this.clearRect());
  }

  private moveSelectedColonist(): void {
    if (this.selection?.kind === 'colonist') {
      this.setMode({ kind: 'assign', colonistId: this.selection.id });
    }
  }

  /** The "⋯" sits on the selected colonist's sheet (M4h): just above it, where no banner reaches. */
  private placeColonistMore(): void {
    const sel = this.selection;
    const c =
      sel?.kind === 'colonist' ? this.state.colonists.find((x) => x.id === sel.id) : undefined;
    const busy = this.tab !== 'colony' || this.mode.kind !== 'browse' || this.otherListOpen();
    const r = this.panel.rect;
    if (!c || c.building || busy || r.h === 0) return this.colonistMore.place(null);
    // a side column reaches the top bar: there it goes inside the header, left of Close
    const above = r.y - 28 > this.topBar.height + 22;
    this.colonistMore.place(
      above ? { x: r.x + r.w - 30, y: r.y - 28 } : { x: r.x + r.w - 128, y: r.y + 34 },
    );
  }

  private otherListOpen(): boolean {
    return this.people.isOpen || this.shipUi.isOpen || this.buildMenu.open;
  }

  // --- selecting ---------------------------------------------------------------------------------------
  /** What is at a screen point: a colonist first (they are small), then a room. */
  hitTest(sx: number, sy: number): Selection {
    if (!this.inViewport(sx, sy)) return null;
    const w = screenToWorld(this.view, this.viewport, sx, sy);
    const people = [...this.actors.values()]
      .filter((a) => a.img.visible)
      .map((a) => ({ id: a.id, x: a.x, y: a.y, vx: this.walkingAt(a) }));
    const person = pickPerson(people, w.x, w.y, this.view.zoom);
    if (person !== null) return { kind: 'colonist', id: person };
    const room = this.state.rooms.find((r) => inRoom(r, w.x, w.y));
    return room ? { kind: 'room', id: room.id } : null;
  }

  /** How fast somebody is going along the floor now, in world px/s (0: standing, climbing, riding or falling). */
  private walkingAt(a: Actor): number {
    if (a.fall || a.climb || this.carry?.id === a.id) return 0;
    if (a.route) {
      const step = a.route.stage === 'walk' ? a.route.steps[a.route.i] : undefined;
      if (!step || step.kind === 'ride' || step.kind === 'climb') return 0;
      return Math.sign(step.x - a.x) * RUN_SPEED;
    }
    return a.phase === 'walk' ? Math.sign(a.tx - a.x) * a.speed : 0;
  }

  private tap(sx: number, sy: number): void {
    // --- M2d build half: tap by mode
    if (this.buildMenu.open) {
      this.closeBuildMenu();
      return;
    }
    // from all of her a tap goes in to that part of the ship: her rooms are too small to work from there
    if (this.whole) {
      this.lastTap = null;
      const w = screenToWorld(this.view, this.viewport, sx, sy);
      this.closeIn(w.x, w.y);
      return;
    }
    if (this.mode.kind !== 'browse') {
      this.tapInMode(sx, sy);
      return;
    }
    const trayRoom = this.trayAt(sx, sy);
    if (trayRoom) {
      this.lastTap = null;
      this.bounce(trayRoom);
      void this.dispatch({ type: 'collect', roomId: trayRoom });
      return;
    }
    // --- end M2d build half: tap by mode
    // the first tap selects at once; a second tap close by in time and place zooms
    const hit = this.hitTest(sx, sy);
    // M4c: a tap on a standing Chapel's Memorial Wall reads the names (a colonist in front of it does not hide it)
    const chapel = this.roomAtScreen(sx, sy);
    if (chapel?.type === 'chapel' && !chapel.construction && hasChapel(this.state)) {
      const w = screenToWorld(this.view, this.viewport, sx, sy);
      if (wallHit(chapel, w.x, w.y)) {
        this.lastTap = null;
        this.openMemorial();
        return;
      }
    }
    const now = this.time.now;
    const last = this.lastTap;
    this.lastTap = null;
    if (
      last &&
      now - last.at <= DOUBLE_TAP_MS &&
      Math.hypot(sx - last.x, sy - last.y) <= DOUBLE_TAP_PX
    ) {
      const room = this.state.rooms.find((r) => r.id === last.roomId);
      if (room) {
        this.toggleRoomZoom(room);
        return;
      }
    }
    // one tap on a room with a full tray collects it, and its sheet stays shut (M4k)
    if (
      hit?.kind === 'room' &&
      this.statuses.get(hit.id)?.trayFull &&
      this.roomViews.get(hit.id)?.tray.visible &&
      !this.state.vault.incidents.some((i) => i.roomId === hit.id)
    ) {
      this.bounce(hit.id);
      void this.dispatch({ type: 'collect', roomId: hit.id });
      return;
    }
    if (hit?.kind === 'room') this.bounce(hit.id);
    // a tap on a colonist counts for the room they stand in, so double-tapping a busy room works too
    const tapped =
      hit?.kind === 'room'
        ? hit.id
        : hit
          ? this.roomAtWorld(this.actors.get(hit.id)?.layer ?? -1, this.actors.get(hit.id)?.x ?? -1)
              ?.id
          : undefined;
    if (tapped) this.lastTap = { at: now, x: sx, y: sy, roomId: tapped };
    // a room with an incident answers the tap: a colonist in the smoke would hide its sheet and the send-crew card
    if (
      hit?.kind === 'colonist' &&
      tapped &&
      this.state.vault.incidents.some((i) => i.roomId === tapped)
    ) {
      this.select({ kind: 'room', id: tapped }, false);
      return;
    }
    if (!hit) {
      const w = screenToWorld(this.view, this.viewport, sx, sy);
      const bay = this.inViewport(sx, sy) ? hullBayAt(this.state, w.x, w.y, this.view.zoom) : null;
      if (bay) {
        this.select({ kind: 'bay', id: bay }, false);
        return;
      }
      this.saySealed(sx, sy);
    }
    // tapped where it is seen: nothing moves
    this.select(hit, false);
  }

  /** A tap on a sealed part of the forward half says what it is and why it is shut. */
  private saySealed(sx: number, sy: number): void {
    const cell = this.cellAtScreen(sx, sy);
    const id = cell ? forwardSectionOf(cell.layer, cell.x) : null;
    if (!cell || !id || sectionOpen(this.state, id)) return;
    if (hullLook(this.state).half) {
      const n = wingHangarAt(cell.layer, cell.x);
      const line = n ? t('ui.colony.section.yard_hangar', { n }) : t('ui.colony.section.yard');
      return this.eventLine.show(line, this.time.now);
    }
    const lock = sectionLock(this.state);
    const why =
      lock === 'section_needs_act_two'
        ? 'act'
        : lock === 'section_needs_decks'
          ? 'decks'
          : 'button';
    this.eventLine.show(
      t(`ui.colony.section.sealed_${why}`, { section: t(`ship.section.${id}`) }),
      this.time.now,
    );
  }

  /** Double-tap: zoom to the closest level centred on the room; at the closest level, back to the opening one. */
  private toggleRoomZoom(room: Room): void {
    const r = roomRect(room);
    const closest = zoomLevels()[zoomLevels().length - 1]!;
    const zoom = this.zoomTarget() === closest ? this.openZoom : closest;
    const to = centerOn({ ...this.view, zoom }, this.clearRect(), r.x + r.w / 2, r.y + r.h / 2);
    flyTo(this.cam, to, this.viewport, reducedMotion());
  }

  /** `reveal`: bring it into view if it is hidden (a tap never does: it was tapped where it is). */
  select(sel: Selection, reveal = true): void {
    if (sel?.kind !== this.selection?.kind || sel?.id !== this.selection?.id) {
      this.panel.resetScroll();
    }
    this.selection = sel;
    if (sel) this.tipSelected = true;
    this.drawFx();
    this.updatePanelRows();
    this.layoutBars();
    if (sel && reveal) this.revealSelection(sel);
  }

  private revealSelection(sel: NonNullable<Selection>): void {
    if (sel.kind === 'room') {
      const room = this.state.rooms.find((r) => r.id === sel.id);
      if (room) this.reveal(roomRect(room));
    } else if (sel.kind === 'bay') this.reveal(hullBayRect(sel.id));
    else {
      const a = this.actors.get(sel.id);
      if (a) this.reveal(colonistBounds(a.x, a.y, COLONIST_W));
    }
  }

  /** Scroll until a world rectangle shows clear of any panel; nothing moves when it already does. */
  private reveal(r: Rect, always = false): void {
    if (this.whole) return this.closeIn(r.x + r.w / 2, r.y + r.h / 2);
    const cover = this.cover();
    if (!always && rectShows(this.view, this.viewport, r, cover)) return;
    const to = centerOn(this.view, this.clearRect(), r.x + r.w / 2, r.y + r.h / 2);
    camGoTo(this.cam, to, reducedMotion());
    if (reducedMotion()) this.applyView();
  }

  // --- M2d build half: modes, build menu, room actions ---------------------------------------------------
  /** Change what a tap means. Entering place, move or assign closes the panel and the Build menu. */
  setMode(mode: Mode): void {
    this.mode = mode;
    // rooms are chosen from near by
    if (mode.kind !== 'browse' && this.whole)
      flyTo(this.cam, this.framedView(), this.viewport, reducedMotion());
    this.spotCache = null;
    this.buildMenu?.hide();
    if (mode.kind !== 'browse' && this.selection) this.select(null);
    else {
      this.drawFx();
      this.layoutBars();
    }
    if (mode.kind === 'place' || mode.kind === 'move') this.showASpot();
  }

  /**
   * A phone's screen may show only the top edge of where a tall room can go: bring one whole spot into the clear,
   * under the prompt.
   */
  private showASpot(): void {
    const { spots, width, decks } = this.modeSpots();
    // a one-deck room's spots are all over the decks already in view
    if (decks <= 1 || spots.length === 0) return;
    const boxes = spots.map((s) => {
      const a = cellRect(s.layer, s.x);
      const b = cellRect(s.layer + decks - 1, s.x + width - 1);
      return { x: a.x, y: a.y, w: b.x + b.w - a.x, h: b.y + b.h - a.y };
    });
    const vp = this.clearRect();
    const banner = this.banner.rect;
    const top = Math.max(vp.y, banner.y + banner.h);
    const free = { x: vp.x, y: top, w: vp.w, h: vp.y + vp.h - top };
    // `this.viewport` is what the camera's numbers are measured from
    const to = spotView(boxes, this.view, this.viewport, free, zoomLevels());
    if (to) flyTo(this.cam, clampView(to, this.viewport), this.viewport, reducedMotion());
  }

  /** Leave place, move or assign mode (Cancel, Esc, or a tap on nothing); move and assign reselect their subject. */
  cancelMode(): void {
    const m = this.mode;
    this.setMode({ kind: 'browse' });
    if (m.kind === 'move') this.select({ kind: 'room', id: m.roomId });
    else if (m.kind === 'assign') this.select({ kind: 'colonist', id: m.colonistId });
  }

  /** The action buttons for the current selection. */
  panelActions(): PanelAction[] {
    const sel = this.selection;
    if (!sel) return [];
    if (sel.kind === 'bay') {
      const bay = sel.id === 'cryo' ? 'cryo_bay' : 'shuttle_bay';
      return [...this.bayActions(sel.id), ...this.storeUi.buttons({ kind: 'hullBay', bay })];
    }
    return sel.kind === 'room'
      ? [
          ...roomPanelActions(this, sel.id),
          ...this.storeUi.buttons({ kind: 'room', roomId: sel.id }),
        ]
      : [
          ...colonistPanelActions(this, sel.id),
          ...this.storeUi.buttons({ kind: 'colonist', colonistId: sel.id }),
        ];
  }

  private menuPlace() {
    const { w, h } = viewSize(this);
    return {
      mode: this.panelMode(),
      screenW: w,
      screenH: h,
      top: this.topBar.height,
      bottom: TAB_H,
    };
  }

  private toggleBuildMenu(): void {
    if (this.buildMenu.open) {
      this.closeBuildMenu();
      return;
    }
    if (this.selection) this.select(null);
    this.buildMenu.show(this.state, this.menuPlace());
    this.layoutBars();
  }

  private closeBuildMenu(): void {
    this.buildMenu.hide();
    this.layoutBars();
  }

  /** Banner, action cluster and menu geometry for the current mode (called from `layoutBars`). */
  private layoutModeUi(): void {
    const vp = this.clearRect();
    const m = this.mode;
    if (m.kind === 'place') {
      this.banner.show('ui.colony.mode.place', { room: t(getRoomDef(m.roomType).nameKey) }, vp);
    } else if (m.kind === 'move') {
      const room = this.state.rooms.find((r) => r.id === m.roomId);
      this.banner.show('ui.colony.mode.move', { room: room ? roomName(room) : '' }, vp);
    } else if (m.kind === 'assign') {
      const c = this.state.colonists.find((x) => x.id === m.colonistId);
      this.banner.show('ui.colony.mode.assign', { name: c ? fullName(c) : '' }, vp);
    } else this.banner.hide();
    if (this.buildMenu.open) this.buildMenu.show(this.state, this.menuPlace());
    const sheetOpen = this.panel.visible && this.panelMode() === 'sheet';
    const opening = this.state.campaign.opening !== undefined;
    this.cluster.lone = opening;
    this.tabBar.lone(opening);
    this.cluster.setVisible(
      m.kind === 'browse' &&
        !this.buildMenu.open &&
        !this.people.isOpen &&
        !this.shipUi?.isOpen &&
        !sheetOpen,
    );
    this.cluster.layout(vp, this.panelMode() === 'sheet', vp.y + this.bannerOffset());
    // a sheet on a short screen can leave no room for the cluster: hide it rather than cover the top bar
    if (this.cluster.rect.y < vp.y + 4) this.cluster.setVisible(false);
  }

  private eventLineY(): number {
    const b = this.banner;
    const tip = this.tipCard?.visible ? this.tipCard.rect.h + 6 : 0;
    return this.viewport.y + 8 + this.bannerOffset() + (b?.visible ? b.rect.h + 6 : 0) + tip;
  }

  private cellAtScreen(sx: number, sy: number): { layer: number; x: number } | null {
    if (!this.inViewport(sx, sy)) return null;
    const w = screenToWorld(this.view, this.viewport, sx, sy);
    return cellAt(w.x, w.y);
  }

  private roomAtScreen(sx: number, sy: number): Room | null {
    if (!this.inViewport(sx, sy)) return null;
    const w = screenToWorld(this.view, this.viewport, sx, sy);
    return this.state.rooms.find((r) => inRoom(r, w.x, w.y)) ?? null;
  }

  /** The room whose floating tray icon is at a screen point, if any. */
  private trayAt(sx: number, sy: number): string | null {
    if (!this.inViewport(sx, sy)) return null;
    const w = screenToWorld(this.view, this.viewport, sx, sy);
    const pad = 14 / this.view.zoom;
    for (const [id, v] of this.roomViews) {
      if (!v.tray.visible) continue;
      const hw = v.tray.displayWidth / 2 + pad;
      const hh = v.tray.displayHeight;
      if (Math.abs(w.x - v.tray.x) <= hw && w.y >= v.tray.y - hh - pad && w.y <= v.tray.y + pad) {
        return id;
      }
    }
    return null;
  }

  /** Valid spots of the current place or move mode (cached per colony state and mode). */
  private modeSpots(): {
    spots: { layer: number; x: number; merges: boolean }[];
    width: number;
    decks: number;
  } {
    const m = this.mode;
    const c = this.spotCache;
    if (c && c.state === this.state && c.mode === m) return c;
    let spots: { layer: number; x: number; merges: boolean }[] = [];
    let width = 1;
    let decks = 1;
    if (m.kind === 'place') {
      spots = validBuildSpots(this.state, m.roomType, m.cells);
      width = m.cells;
      decks = decksOf(m.roomType);
    } else if (m.kind === 'move') {
      const room = this.state.rooms.find((r) => r.id === m.roomId);
      if (room) {
        spots = validMoveSpots(this.state, m.roomId).map((s) => ({ ...s, merges: false }));
        width = room.cells;
        decks = decksOf(room.type);
      }
    }
    this.spotCache = { state: this.state, mode: m, spots, width, decks };
    return this.spotCache;
  }

  private tapInMode(sx: number, sy: number): void {
    const m = this.mode;
    if (m.kind === 'assign') {
      const room = this.roomAtScreen(sx, sy);
      this.setMode({ kind: 'browse' });
      if (room) this.dropCrew(m.colonistId, room);
      this.select({ kind: 'colonist', id: m.colonistId });
      return;
    }
    if (m.kind === 'browse') return;
    const cell = this.cellAtScreen(sx, sy);
    const sp = this.modeSpots();
    const spot = cell ? pickSpot(sp.spots, sp.width, cell.layer, cell.x, sp.decks) : null;
    if (!spot) {
      this.cancelMode();
      return;
    }
    this.placeAt(spot);
  }

  /** Build the chosen room, or move the held one, at a valid spot. */
  private placeAt(spot: { layer: number; x: number }): void {
    const m = this.mode;
    if (m.kind === 'place') {
      const builderId = pickBuilder(this.state);
      this.setMode({ kind: 'browse' });
      if (builderId === null) return;
      const err = this.dispatch({
        type: 'build',
        roomType: m.roomType,
        layer: spot.layer,
        x: spot.x,
        cells: m.cells,
        builderId,
      });
      if (err) return;
      const room = this.state.rooms.find(
        (r) => r.layer === spot.layer && r.x === spot.x && r.type === m.roomType && r.construction,
      );
      if (room) this.select({ kind: 'room', id: room.id });
    } else if (m.kind === 'move') {
      this.setMode({ kind: 'browse' });
      this.dispatch({ type: 'move', roomId: m.roomId, layer: spot.layer, x: spot.x });
      this.select({ kind: 'room', id: m.roomId });
    }
  }

  /** Glowing valid spots (place, move) or rooms that can take the colonist (assign), on the fx layer. */
  private drawModeGlow(g: Phaser.GameObjects.Graphics): void {
    const m = this.mode;
    const notes = new Set<string>();
    const glow = (r: { x: number; y: number; w: number; h: number }) => {
      g.fillStyle(COLORS.holo, 0.2).fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(3, COLORS.holo, 0.95).strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    };
    if (m.kind === 'assign') {
      for (const room of this.state.rooms) {
        const plan = dropPlan(this.state, m.colonistId, room);
        if (plan && plan.actions.length > 0) glow(roomRect(room));
      }
    } else if (m.kind === 'place' || m.kind === 'move') {
      const sp = this.modeSpots();
      const drawn = new Set<string>();
      for (const spot of sp.spots) {
        for (let d = 0; d < sp.decks; d++) {
          for (let i = 0; i < sp.width; i++) {
            const key = `${spot.layer + d}:${spot.x + i}`;
            if (drawn.has(key)) continue;
            drawn.add(key);
            glow(cellRect(spot.layer + d, spot.x + i));
          }
        }
        if (spot.merges) notes.add(`${spot.layer}:${spot.x}`);
      }
    }
    // "+ merges" notes on spots next to a room of the same type
    let n = 0;
    for (const key of notes) {
      const [layer, x] = key.split(':').map(Number) as [number, number];
      let note = this.spotNotes[n];
      if (!note) {
        note = this.add
          .text(0, 0, '', {
            fontFamily: FONT_DISPLAY,
            fontSize: fontPx(16),
            fontStyle: 'bold',
            color: COLORS.amberCss,
          })
          .setOrigin(0.5)
          .setResolution(DPR * 1.25);
        this.layerNotes.add(note);
        this.spotNotes.push(note);
      }
      const r = cellRect(layer, x);
      note
        .setText(t('ui.colony.build.merges'))
        .setPosition(r.x + r.w / 2, r.y + 16)
        .setVisible(true);
      n++;
    }
    for (; n < this.spotNotes.length; n++) this.spotNotes[n]!.setVisible(false);
  }
  // --- end M2d build half

  /** The opening's sky follows the campaign's step; the lamps wait for the page that says the power has gone. */
  private updateSky(dt: number): void {
    if (!this.sky) return;
    const c = this.state.campaign;
    const slip = c.opening?.step === 'slip' && c.opening.stage === 1;
    const waiting = slip && (this.story.cardOpen || this.opening.awaits('outer_four'));
    this.sky.update(dt, openingSky(c, waiting), this.view, this.viewport);
    if (!this.sky.up) this.sky = null;
  }

  // --- per-frame ---------------------------------------------------------------------------------------
  /** The Ship sheet lies over the colony's tab: while it is up, Ship is the one marked. */
  private markTab(): void {
    const shown = this.shipUi?.onShip ? 'ship' : this.tab;
    if (this.tabBar.current !== shown) this.tabBar.setActive(shown);
  }

  override update(time: number, delta: number): void {
    if (!this.ready) return;
    this.markTab();
    const dt = Math.min(delta, 100);
    this.missionUi.update(time);
    this.watchSheets();
    this.opening.update(time, delta);
    // one text at a time: while the radio speaks, a notice waits
    this.eventLine.quiet = this.opening.speaking;
    this.story.update();
    if (this.tab === 'map') {
      this.eden?.update(time);
      this.placeEventLine(time);
      return;
    }
    if (this.tab === 'squads' || this.tab === 'research') {
      this.placeEventLine(time);
      return;
    }
    this.moveCamera(dt);
    this.shipInput?.update();
    this.updateActors(dt, time);
    this.updateTrays(time);
    this.placeColonistMore();
    this.updateSky(dt);
    this.updateAmbient(time);
    this.updateLabFx(time);
    this.updateSignalFx(time);
    this.groundFx?.update(time, reducedMotion(), this.state);
    this.incidentFx.update(time);
    this.drawHover(dt);
    this.refreshTips(false);
    this.eventLine.place(
      this.viewport.x + 8,
      this.eventLineY(),
      this.clearRect().w - 16,
      time,
      this.actionButtons(),
    );
  }

  /** Nothing moving and nothing left to spring back. */
  private camSettled(): boolean {
    const c = this.cam;
    if (c.zoom || c.goal || c.vx || c.vy) return false;
    const v = clampScroll(c.view, this.worldAt(c.view.zoom), this.viewport, this.scrollCover());
    return (
      Math.abs(v.scrollX - c.view.scrollX) < 0.01 && Math.abs(v.scrollY - c.view.scrollY) < 0.01
    );
  }

  /** WASD (and the arrows when the cursor leaves them), then glide, spring and zoom. */
  private moveCamera(dt: number): void {
    const k = this.keys;
    const down = (a?: Phaser.Input.Keyboard.Key, b?: Phaser.Input.Keyboard.Key) =>
      Boolean(a?.isDown || b?.isDown);
    const still = reducedMotion();
    if (!this.dialogUp() && !this.buildMenu.open) {
      const dx = (down(k.D, k.RIGHT) ? 1 : 0) - (down(k.A, k.LEFT) ? 1 : 0);
      const dy = (down(k.S, k.DOWN) ? 1 : 0) - (down(k.W, k.UP) ? 1 : 0);
      drive(this.cam, dx, dy, dt, still);
    }
    const changed = stepCamera(
      this.cam,
      dt,
      (zoom) => this.worldAt(zoom),
      this.viewport,
      this.steps(),
      {
        still,
        held: this.shipInput?.holding ?? false,
        cover: this.scrollCover(),
      },
    );
    if (changed) this.applyView();
    this.keepWhole();
  }

  /** All of her stays in view while the banners and buttons round her come and go. */
  private keepWhole(): void {
    if (this.cam.zoom || this.shipInput?.holding) {
      this.atWhole = false;
      return;
    }
    const to = this.wholeNow();
    const v = this.view;
    const off = Math.hypot(v.scrollX - to.scrollX, v.scrollY - to.scrollY) * v.zoom;
    if (Math.abs(v.zoom / to.zoom - 1) < 1e-4) this.atWhole = true;
    else if (this.atWhole) flyTo(this.cam, to, this.viewport, reducedMotion());
    if (this.atWhole && !this.cam.zoom && !this.cam.goal && off > 1 && !this.panel.visible)
      camGoTo(this.cam, to, reducedMotion());
  }

  /** Reactor glow and hydroponics lamp flicker: a few light overlays, redrawn about 11 times a second. */
  private updateAmbient(time: number): void {
    if (time - this.ambientAt < AMBIENT_MS) return;
    this.ambientAt = time;
    const g = this.ambientG;
    g.clear();
    let idx = 0;
    for (const room of this.state.rooms) {
      if (room.construction || !room.powered || !this.inView(room)) continue;
      const r = roomRect(room);
      if (room.type === 'reactor') {
        const k = 0.5 + 0.5 * wave(time, 900, idx);
        g.fillStyle(0xe8b04a, 0.025 + 0.075 * k).fillRect(
          r.x + BAY_INSET,
          r.y + 4,
          r.w - 2 * BAY_INSET,
          CELL_H - 18,
        );
      } else if (room.type === 'hydroponics') {
        // a lamp dips for one step now and then, never faster than the flash limit
        const dip = !reducedMotion() && hash2(motionStep(time, 130), idx, 77) > 0.96;
        const a = dip ? 0.01 : 0.1;
        g.fillStyle(0xdfeab0, a).fillRect(
          r.x + BAY_INSET + 4,
          r.y + 10,
          r.w - 2 * BAY_INSET - 8,
          60,
        );
      }
      idx++;
    }
  }

  private updateTrays(time: number): void {
    for (const v of this.roomViews.values()) {
      if (!v.tray.visible) continue;
      v.tray.y = v.trayBase + wave(time, 420, v.trayBase) * 3;
    }
  }

  private updateActors(dt: number, time: number): void {
    const still = reducedMotion();
    const ring = this.ring;
    ring.clear();
    this.updateLift(dt);
    for (const a of this.actors.values()) {
      if (this.carry?.id === a.id) continue; // in the hand
      const plan = a.plan;
      // someone fighting a fire or holding a breach stays at it
      const busy = a.stagger >= 0 || (a.phase === 'stand' && this.incidentAt(a) !== null);
      if (a.fall) this.stepLanding(a, dt);
      else if (a.route) this.stepRoute(a, dt);
      else if (busy) a.phase = 'stand';
      else if (a.phase === 'walk') {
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
      this.poseActor(a, dt, time, still);
    }
    const sel = this.selection;
    if (sel?.kind === 'colonist') {
      const a = this.actors.get(sel.id);
      if (a) {
        ring.lineStyle(3, COLORS.holo, 1).strokeEllipse(a.x, a.y - 2, 40, 12);
      }
    }
    if (this.carry) {
      if (!this.carry.offered) {
        this.carry.offered = true;
        this.carryView.offer(this.offers(this.carry.id));
      }
      this.drawCarry(dt);
    }
    this.crewArt.update(this.carry !== null);
  }

  /** The kind of incident in the room somebody is standing in (not on the way somewhere). */
  private incidentAt(a: Actor): string | null {
    if (a.route || a.fall || this.state.vault.incidents.length === 0) return null;
    const id = this.roomAtWorld(a.layer, a.x)?.id;
    return this.state.vault.incidents.find((i) => i.roomId === id)?.kind ?? null;
  }

  /** A dropped person falls, takes it in the knees, then runs to their post. */
  private stepLanding(a: Actor, dt: number): void {
    const floor = floorY(a.layer, a.plan.depth);
    a.fall = stepFall(a.fall!, floor, dt);
    a.y = a.fall.y;
    if (!fallDone(a.fall)) return;
    a.fall = null;
    a.y = floor;
    this.startCommute(a, false);
  }

  /** The picture for this frame: which motion or frame, which way, and the small offsets of weight. */
  private poseActor(a: Actor, dt: number, time: number, still: boolean): void {
    if (!a.img.visible) return this.dropFoam(a.id);
    const plan = a.plan;
    const running = a.route?.stage === 'walk';
    const strolling = !a.route && a.phase === 'walk';
    const working = a.working && plan.active && !a.route && !a.fall && !strolling;
    if (working) a.worked += dt;
    if (a.stagger >= 0) {
      a.stagger += dt;
      if (a.stagger >= CREW_MOTIONS.stagger.frames * CREW_MOTIONS.stagger.ms) a.stagger = -1;
    }
    if (a.cheer !== -1) {
      a.cheer += dt;
      if (a.cheer >= CHEER_MS) a.cheer = -1;
    }
    if (a.climb) {
      a.climb.t += dt;
      if (a.climb.t >= CLIMB_MS || still) a.climb = null;
    }
    // turning round takes a moment
    if (a.dir !== a.face && a.turn < 0) a.turn = still ? TURN_MS : 0;
    let width = 1;
    if (a.turn >= 0) {
      a.turn += dt;
      if (turnedOver(a.turn)) a.face = a.dir;
      width = turnWidth(a.turn);
      if (a.turn >= TURN_MS) a.turn = -1;
    }
    const second =
      working && secondSpell(a.slot, a.worked)
        ? secondWork(this.state.rooms.find((r) => r.id === plan.roomId)?.type)
        : null;
    const pick = this.pixel
      ? pickMotion({
          carried: false,
          fall: a.fall ? a.fall.landed : null,
          climb: a.climb ? a.climb.t : null,
          trip: a.route?.stage ?? null,
          bearing: a.bearing !== null,
          stagger: a.stagger,
          cheer: a.cheer,
          hurt: a.hurt,
          incident: this.incidentAt(a),
          turn: a.turn,
          strolling,
          working,
          second,
        })
      : null;
    let key: string | null = null;
    if (pick?.motion === 'carry') {
      const hurt = this.actors.get(a.bearing!);
      if (hurt) {
        key = this.crewArt.carried(
          a.sheet,
          () => this.lookOf(a),
          hurt.sheet,
          () => this.lookOf(hurt),
        );
      }
    } else if (pick) key = this.crewArt.motion(a.sheet, () => this.lookOf(a), pick.motion);
    if (pick && key) {
      this.showMotion(a, key, motionFrame(pick.motion, pick.at ?? time + a.seed, still));
      // the strip draws the turn: no need to squeeze the sprite
      width = 1;
    } else {
      // the plain sheet: also what shows while a motion is still being painted
      const pose: 'idle' | 'walk' | 'work' =
        running || strolling ? 'walk' : working ? 'work' : 'idle';
      const period = pose === 'walk' ? WALK_FRAME_MS : pose === 'work' ? 340 : 800;
      const i = still ? 0 : Math.floor((time + a.seed) / period) % FRAMES[pose].length;
      this.showSheet(a, FRAMES[pose][i]!);
    }
    if (a.img.flipX !== a.face < 0) a.img.setFlipX(a.face < 0);
    let x = a.x;
    let y = a.y;
    // the plain sheet hops where the cheer's strip is not ready
    if (a.cheer >= 0 && !(key && pick?.motion === 'cheer')) y -= cheerLift(a.cheer);
    if (a.climb) {
      const k = a.climb.t / CLIMB_MS;
      x = a.climb.x + (x - a.climb.x) * k;
      y = a.climb.y + (y - a.climb.y) * k - climbLift(k);
    }
    const squash = a.fall && !key ? landSquash(a.fall.landed) : { sx: 1, sy: 1 };
    a.img.setScale(a.sx * width * squash.sx, a.sy * squash.sy);
    a.img.setPosition(this.pixel ? Math.round(x) : x, this.pixel ? Math.round(y) : y);
    if (key && pick?.motion === 'douse') this.showFoam(a, a.img.x, a.img.y, still);
    else this.dropFoam(a.id);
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
      /** M4k: who shows which picture, and what the painting of them has cost. */
      crew: () => ({
        painted: scene.crewArt.painted,
        slowest: scene.crewArt.slowest,
        foams: scene.foams.size,
        actors: [...scene.actors.values()].map((a) => ({
          id: a.id,
          texture: a.img.texture.key,
          sheet: a.sheet,
          visible: a.img.visible,
          x: a.x,
          y: a.y,
        })),
      }),
      /** M4k: what the hand and the camera are doing. */
      feel: () => ({
        clear: scene.clearRect(),
        cover: scene.cover(),
        steps: [...zoomLevels()],
        openZoom: scene.openZoom,
        carrying: scene.carry?.id ?? null,
        offers: scene.carryView.offered.map((o) => ({
          room: o.roomId,
          label: scene.carryView.labelFor(o.roomId),
        })),
        hover: scene.hoverCard.rect.w > 0 ? { ...scene.hoverCard.rect } : null,
        keys: scene.keysCard.isOpen,
        buildOpen: scene.buildMenu.open,
        dialog: scene.dialogUp(),
        atRest: scene.camSettled(),
        world: { x: scene.world.x, y: scene.world.y },
        bounds: scene.worldAt(scene.view.zoom),
        whole: scene.whole,
        wholeZoom: scene.wholeNow().zoom,
        words: scene.layerNotes.visible,
        ship: scene.onScreen(shipBox()),
        chrome: [scene.cluster.rect, ...(scene.story?.chipRects() ?? [])],
        hullKey: scene.hull.painted,
      }),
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
      /** Screen (CSS px) centre of a bay on the hull (M4f). */
      bayPoint(id: HullBayId) {
        const r = hullBayRect(id);
        const v = scene.view;
        return {
          x: scene.viewport.x + (r.x + r.w / 2 - v.scrollX) * v.zoom,
          y: scene.viewport.y + (r.y + r.h / 2 - v.scrollY) * v.zoom,
        };
      },
      /** The open colony sheet's buttons, with their screen centres. */
      panelButtons() {
        return scene
          .panelActions()
          .map((a, i) => ({ id: a.id, enabled: a.enabled, point: scene.panel.actionPoint(i) }));
      },
      /** Trips in progress: who, which stage, where. */
      commuting() {
        return [...scene.actors.values()]
          .filter((a) => a.route)
          .map((a) => ({ id: a.id, stage: a.route!.stage, layer: a.layer, x: a.x, y: a.y }));
      },
      lift: () => ({
        pos: scene.lift.pos,
        riders: scene.lift.riders(),
        waiting: scene.lift.waitingCount(),
      }),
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
      /** M2d people: open the roster, read the open list's labels, tap a row. */
      openRoster() {
        scene.people.openRoster();
      },
      /** Dev only: change a copy of the colony and show it (to stage a story moment, never saved at speed 1 beyond the next sync). */
      patch(fn: (s: ColonyState) => void) {
        const next = structuredClone(scene.state);
        fn(next);
        scene.state = next;
        scene.sync(false);
      },
      /** Dev only: what the incident art and the story chips show. */
      fx: () => scene.incidentFx.debug(),
      story: () => scene.story.debug(),
      /** M4k: what the opening's screens show. */
      opening: () => scene.opening.debug(),
      openStory(kind: 'wren' | 'event' | 'wake' | 'hold') {
        scene.story.open(
          kind === 'wake'
            ? { kind: 'wake', pick: null }
            : kind === 'hold'
              ? { kind: 'hold', step: { kind: 'menu' } }
              : { kind },
        );
      },
      endStory: () => scene.story.escape(),
      openEnding: () => scene.scene.start('Ending', { from: 'Colony', slot: scene.slot }),
      openShip: (tab?: string) => scene.openShip(tab),
      openSettings: () => scene.openSettings(),
      colonistMore: () => scene.colonistMore.point(),
      settingsPoint: () => scene.topBar.settingsPoint(),
      openMemorial: () => scene.openMemorial(),
      openArmList: () => scene.openArmList(),
      ship: () => scene.shipUi.debug(),
      pickList() {
        if (scene.shipUi.isOpen) return scene.shipUi.list.labels();
        if (scene.soldierUi.isOpen) return scene.soldierUi.list.labels();
        return scene.people.isOpen ? scene.people.list.labels() : null;
      },
      pickRow(i: number) {
        if (scene.shipUi.isOpen) return scene.shipUi.list.pick(i);
        if (scene.soldierUi.isOpen) return scene.soldierUi.list.pick(i);
        return scene.people.list.pick(i);
      },
      openSoldierUi: (id: string, arg?: string) => scene.openSoldierUi(id, arg),
      /** M4a: the Research tab (page, tree, node), its buttons and the Lab overlay. */
      research: () => scene.research.debug(),
      researchGo: (to: Parameters<ResearchView['go']>[0]) => scene.research.go(to),
      researchTile: (id: string) => scene.research.tilePoint(id),
      researchTap: (x: number, y: number) => scene.research.tapAt(x, y),
      researchSheetPoint: (i: number) => scene.research.sheetActionPoint(i),
      labFx: () =>
        [...scene.labFx.values()].map((i) => ({ key: i.texture.key, visible: i.visible })),
      /** M2e: open the report built from a hand-made demo (every entry kind), or read the open one. */
      showDemoReport() {
        scene.showReport(demoReport(scene.state), scene.state);
      },
      /** M2f tips: forget which were shown, force one, read the one on screen. */
      resetTips() {
        scene.tips.reset();
        scene.tipSelected = false;
      },
      showTip(id: TipId) {
        scene.tips.force(id, scene.time.now);
        scene.refreshTips(false);
      },
      tipId: () => scene.tips.active?.id ?? null,
      tipRect: () => ({ ...scene.tipCard.rect }),
      reportOpen: () => scene.report.isOpen,
      reportModel: () => scene.report.snapshot(),
      closeReport() {
        scene.report.close();
      },
      /** M3d: the strike banner, the Alert chip and the Alert sheet. */
      strikes: () => ({ ...scene.strikeUi.debug(), lines: scene.strikeUi.current }),
      strikeButton: (id: string, action: StrikeActionId) => scene.strikeUi.buttonPoint(id, action),
      alertPoint: () => scene.topBar.alertPoint(),
      openAlert: () => scene.openAlert(),
      /** M4d: the Signal chip (null in Act I), the Signal sheet, its buttons and the rooms' working frames. */
      signalPoint: () => scene.topBar.signalPoint(),
      openSignal: () => scene.openSignal(),
      signalButton: (i: number) => scene.missionUi.actionPoint(i),
      groundFx: () => scene.groundFx?.debug() ?? [],
      signalFx: () =>
        [...scene.signalFx.values()].map(({ img, fx }) => ({
          room: fx.roomId,
          key: img.texture.key,
          visible: img.visible,
        })),
      missionUi: () => scene.missionUi.debug(),
      /** Redraw the HUD from the state (dev). */
      refreshHud: () => scene.refreshHud(),
      zoomIndex: () => nearestZoomIndex(scene.zoomTarget()),
      /** M3b2: the Map tab and the war table. */
      get tab() {
        return scene.tab;
      },
      setTab: (tab: TabId) => scene.setTab(tab),
      eden: () => scene.eden,
      nearestZoomIndex,
      // --- M2d build half: dev hook
      get mode() {
        return scene.mode;
      },
      setMode(m: Mode) {
        scene.setMode(m);
      },
      /** The current panel actions (ids, enabled and reason keys). */
      panelActions() {
        return scene.panelActions().map((a) => ({
          id: a.id,
          labelKey: a.labelKey,
          enabled: a.enabled,
          reasonKey: a.reasonKey,
        }));
      },
      /** Run a panel action as its button would (nothing when it is disabled or missing). */
      tapAction(id: string) {
        const a = scene.panelActions().find((x) => x.id === id);
        if (!a || !a.enabled) return false;
        a.onClick();
        return true;
      },
      /** Screen centre of a panel action's button (null when scrolled out or missing). */
      actionPoint(id: string) {
        const i = scene.panelActions().findIndex((x) => x.id === id);
        return i < 0 ? null : scene.panel.actionPoint(i);
      },
      /** Screen (CSS px) centre of a grid cell. */
      cellPoint(layer: number, x: number) {
        const r = cellRect(layer, x);
        const v = scene.view;
        return {
          x: scene.viewport.x + (r.x + r.w / 2 - v.scrollX) * v.zoom,
          y: scene.viewport.y + (r.y + r.h / 2 - v.scrollY) * v.zoom,
        };
      },
      /** Screen centre of a HUD button: build, collectAll, dig, cancel. */
      hudPoint(name: 'build' | 'collectAll' | 'dig' | 'section' | 'cancel') {
        const b =
          name === 'build'
            ? scene.cluster.build
            : name === 'collectAll'
              ? scene.cluster.collectAll
              : name === 'dig'
                ? scene.cluster.dig
                : name === 'section'
                  ? scene.cluster.section
                  : null;
        if (b) return { x: b.x, y: b.y };
        const r = scene.banner.rect;
        return { x: r.x + r.w - 48, y: r.y + r.h / 2 };
      },
      openBuildMenu() {
        if (!scene.buildMenu.open) scene.toggleBuildMenu();
      },
      buildItems() {
        return scene.buildMenu.current.map((i) => ({
          type: i.type,
          cells: i.cells,
          cost: i.cost,
          enabled: i.enabled,
          reasonKey: i.reasonKey,
        }));
      },
      chooseBuild(type: RoomTypeId, cells?: number) {
        scene.buildMenu.choose(type, cells);
      },
      spots() {
        return scene.modeSpots().spots;
      },
      // --- end M2d build half: dev hook
    };
  }
}
