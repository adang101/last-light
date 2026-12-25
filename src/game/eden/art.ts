/**
 * The seam between Eden's hex map (the "war table") and its art (bible: "Eden: the hex frontier", "The hex
 * map's look"). The Eden scene only ever draws Phaser textures under the keys below; an `EdenArtSource`
 * makes them. The 3D source (src/game/art3d/eden) bakes them with the foundry; the placeholder source
 * (./placeholderArt) draws flat shapes so the scene works without WebGL and in tests.
 *
 * Projection. The table is seen from the south at a fixed 3/4 tilt: an orthographic camera whose elevation
 * has sin = SQUASH. On screen a plan distance north-south shrinks by SQUASH and a height of h px (in plan
 * pixels) rises by h * LIFT. Hexes are pointy-top, HEX_R px from centre to corner in plan. `hexToScreen`
 * gives a hex centre on the table (map origin = hex (0,0)); `screenToHex` inverts it for picking.
 *
 * Every texture is drawn at its nominal size below (CSS px at zoom 1): the 3D bake stores `edenScale(dpr)`
 * pixels per nominal pixel, the placeholder `dpr` pixels, so use `setDisplaySize(w, h)`. Every hex-anchored
 * texture comes in one of three frames, each with an anchor: the pixel that sits on the hex centre. Use
 * `setOrigin(anchor.x / w, anchor.y / h)` and position the sprite at `hexToScreen(q, r)`.
 *
 *  - TILE frame (terrain and fog): a hex plinth of the table with its terrain diorama on top.
 *  - MODEL frame (features, improvements, settlements, construction): a small model with its own contact
 *    shadow, standing on the hex centre.
 *  - DECAL frame (river and road arms, borders, zones, tints, selection, pulse, mission targets, intel,
 *    routes): flat on the hex top.
 *
 * Two more frames are hex-anchored but smaller: MARKER (the squad on the board) and SHUTTLE (the shuttle and
 * the dropship). GLYPH is not on the board at all: it is a flat icon for the battle-briefing mini-map.
 *
 * Draw order: the backdrop, then hexes back to front (ascending screen y; within a row any order). Per hex:
 * terrain (or fog) -> fills (owned / zone) -> river arms -> road arms -> border and zone edges -> pulse ->
 * model. Selection and hover rings go after their hex's model (or on a layer above all hexes), the
 * shuttle marker above everything. Models and tall terrain of a nearer row correctly cover what is behind.
 *
 * The war-table overlays for missions (bible: "Squad deployment and mission resolution", "Auto-resolve and
 * manual play") go per hex after the pulse and before the model: intel -> route arms -> mission target. The
 * battle beacon, squad markers and dropships go on the marker layer above all hexes (with the shuttle), so a
 * squad is never hidden behind a mountain. Colour language: blue friendly, red hostile, violet and teal
 * Aegis, amber pending or attention, cyan the selection only. The target and route decals are white so the
 * scene tints them (`setTint`), as it does the pulse.
 */
import { ARCHETYPES, CALL_OPEN, type ArchetypeId } from '../../data/calls';
import { MAP_RADIUS } from '../../data/eden/balance';
import type {
  EdenHex,
  FeatureId,
  ImprovementId,
  IntelLevel,
  MissionKind,
  RunOrder,
  RunOutcome,
  ShuttleUpgradeId,
  TerrainId,
} from '../../shared/colony/types';
import { hexDistance } from '../../shared/eden/hex';
import { PALETTE, THEME } from '../ui/theme';

// --- projection and layout --------------------------------------------------------------------------------
/** Plan circumradius of a hex (centre to corner) in nominal px. */
export const HEX_R = 64;
/** sin(camera elevation): plan north-south distances are multiplied by this on screen (about 48.6 degrees). */
export const SQUASH = 0.75;
/** cos(camera elevation): a height of h plan px rises h * LIFT px on screen. */
export const LIFT = Math.sqrt(1 - SQUASH * SQUASH);
/** Column pitch: flat-to-flat width of a pointy-top hex (110.85 px). */
export const HEX_W = HEX_R * Math.sqrt(3);
/** Row pitch on screen (72 px). */
export const ROW_H = 1.5 * HEX_R * SQUASH;
/** Projected height of the hex top, corner to corner (96 px). */
export const HEX_H = 2 * HEX_R * SQUASH;
/** Plinths are inset this fraction of HEX_R so a thin seam of table shows between hexes. */
export const PLINTH_INSET = 0.05;
/** Visible plinth side under a hex's front edges, in screen px. */
export const PLINTH_SIDE = 6;

/** Screen position (nominal px) of a hex centre on the table; hex (0,0) is at (0,0). */
export function hexToScreen(q: number, r: number): { x: number; y: number } {
  return { x: HEX_W * (q + r / 2), y: ROW_H * r };
}

/** The hex under a screen point on the table plane (cube rounding). */
export function screenToHex(x: number, y: number): { q: number; r: number } {
  const r = y / ROW_H;
  const q = x / HEX_W - r / 2;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - (-q - r));
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq + 0, r: rr + 0 };
}

/**
 * Edge and arm directions follow `HEX_DIRECTIONS` (src/shared/eden/hex.ts): 0 east, 1 north-east,
 * 2 north-west, 3 west, 4 south-west, 5 south-east. Direction d's edge faces the neighbour (q, r) + dir[d].
 */
export const HEX_DIRS = 6;

// --- frames -----------------------------------------------------------------------------------------------
export interface Frame {
  w: number;
  h: number;
  /** The pixel (in nominal px) that sits on the hex centre. */
  anchor: { x: number; y: number };
}

/** Terrain and fog: 128 x 160, the hex top centred at (64, 104); up to 56 px of relief rises above it. */
export const TILE: Frame = { w: 128, h: 160, anchor: { x: 64, y: 104 } };
/** Models: 128 x 128, standing on (64, 88). */
export const MODEL: Frame = { w: 128, h: 128, anchor: { x: 64, y: 88 } };
/** Flat decals on the hex top: 128 x 112, centred on (64, 56). */
export const DECAL: Frame = { w: 128, h: 112, anchor: { x: 64, y: 56 } };
/** Covering fire frames over the shuttle (M4c). */
export const COVERING_FRAMES = 2;
/** M4e: the orbital strike on a hex (MODEL frames, played once ~140 ms each, on the marker layer). */
export const ORBITAL_FRAMES = 4;
/** M4e: Cinder reinforcements landing on a hex (MODEL frames, played once ~140 ms each, on the marker layer). */
export const CINDER_DROP_FRAMES = 4;
/** The shuttle marker: 72 x 80, its ground shadow centred on (36, 66); the craft hovers above it. */
export const SHUTTLE: Frame = { w: 72, h: 80, anchor: { x: 36, y: 66 } };
/**
 * The squad on the board: 64 x 80, the base disc centred on (32, 62). Four tiny UTSC figures on a blue holo
 * disc with a mast beacon; about 40 px wide and 54 px tall at zoom 1. Position it at the hex centre, or
 * offset it (about +22, +10) when it shares a hex with a settlement or a target model.
 */
export const MARKER: Frame = { w: 64, h: 80, anchor: { x: 32, y: 62 } };
/** Briefing mini-map icons: 32 x 32, centred on (16, 16). Not on the board. */
export const GLYPH: Frame = { w: 32, h: 32, anchor: { x: 16, y: 16 } };
/**
 * Interception result card art (not on the board): 288 x 160, a widescreen illustration of the shuttle and
 * the Aegis orbital drones over Eden's limb. Show it at its nominal size or scaled to the card's width.
 */
export const CARD: Frame = { w: 288, h: 160, anchor: { x: 144, y: 80 } };
/** UI icons (run orders, shuttle upgrades, the lock badge, Alert tiers): 48 x 48, centred. Not on the board. */
export const ICON: Frame = { w: 48, h: 48, anchor: { x: 24, y: 24 } };
/**
 * A Pale recon sweep crossing the table's sky (M4d): 480 x 400, the craft at the anchor and its scanning curtain
 * falling below it to the table. Not hex-anchored: put the anchor where the craft flies and move it across the map
 * over the sweep's two hours (or in a few seconds as a flourish when one starts); loop SWEEP_FRAMES ~160 ms. On the
 * marker layer, above every hex.
 */
export const SWEEP: Frame = { w: 480, h: 400, anchor: { x: 240, y: 44 } };
/** The holo table under the map: 1600 x 1100, its centre on the map's centre. Stretch it to cover. */
export const BACKDROP: Frame = { w: 1600, h: 1100, anchor: { x: 800, y: 550 } };

/** Natural looks per terrain (pick with `terrainVariant`). */
export const TERRAIN_VARIANTS = 3;
/**
 * Looks of the Act II regions (M4f), over the seven terrains: Silverrun's old farmland (flats) and river meadows
 * (river flats), the Glass Flats' fused sheet (glass), the gorge country of the Canyon rim and Silverrun's canyons
 * (canyon), and ash brought back to life (`restored`). `terrainLook` picks one for a hex.
 */
export const TERRAIN_LOOKS = ['farmland', 'meadow', 'fused', 'rim', 'restored'] as const;
export type TerrainLook = (typeof TERRAIN_LOOKS)[number];
/** Variants of each look (pick with `lookVariant`), besides its `site`. */
export const LOOK_VARIANTS: Readonly<Record<TerrainLook, number>> = {
  farmland: 6,
  meadow: 3,
  fused: 6,
  rim: 3,
  restored: 3,
};
/** Ash Restoration's stages on a hex: the ground broken, shoots up, nearly grass (`restoreStage`). */
export const RESTORE_STAGES = 3;
/** Fog frames: alternate them every ~150 ms for crawling static, or use one. */
export const FOG_VARIANTS = 2;
/** Settlement models grow with the border radius (1..3). */
export const SETTLEMENT_TIERS = [1, 2, 3] as const;
export type SettlementTier = (typeof SETTLEMENT_TIERS)[number];

export const EDEN_TERRAINS: readonly TerrainId[] = [
  'flats',
  'forest',
  'canyon',
  'mountains',
  'glass',
  'ash',
  'coast',
];
export const EDEN_FEATURES: readonly FeatureId[] = [
  'ruin',
  'relay',
  'dampener',
  'vault',
  'uplink',
  'foundry',
  'stronghold',
  'pylon',
  'probe',
];
/** Improvements with a model. The road has none: it is drawn with `road` arms and `roadHub`. */
export const MODEL_IMPROVEMENTS: readonly ImprovementId[] = [
  'farm',
  'mine',
  'habitat',
  'landing_pad',
  'sensor_mast',
  'dig_site',
  'turret_nest',
  'wall',
  'dampener_pylon',
];
/** The mission kinds with a target decal (src/shared/missions: MISSION_KINDS). */
export const MISSION_TARGETS: readonly MissionKind[] = [
  'scout',
  'gather',
  'capture',
  'assault',
  'sabotage',
  'recovery',
  'pickup',
];
/** Intel levels with an overlay ('none' draws nothing). */
export const INTEL_OVERLAYS = ['partial', 'full'] as const satisfies readonly IntelLevel[];
export type IntelOverlay = (typeof INTEL_OVERLAYS)[number];
/** Briefing mini-map pod marks: a pod only known to exist, or one whose position and make-up are known. */
export const POD_MARKS = ['unknown', 'known'] as const;
export type PodMark = (typeof POD_MARKS)[number];
/** Contested overlay frames: alternate them every ~350 ms for the marching hazard rim, or use frame 0. */
export const CONTESTED_FRAMES = 2;
/** The interception outcomes with a card (a clear run has none: nobody came). */
export const INTERCEPT_OUTCOMES = [
  'evaded',
  'damaged',
  'shot_down',
] as const satisfies readonly Exclude<RunOutcome, 'clear'>[];
export type InterceptOutcome = (typeof INTERCEPT_OUTCOMES)[number];
/** Run orders with an icon (src/data/eden/shuttle.ts: RUN_ORDERS). */
export const RUN_ORDER_ICONS: readonly RunOrder[] = ['standard', 'burn', 'chaff', 'covering'];
/** Shuttle upgrades with an icon (src/data/eden/shuttle.ts: SHUTTLE_UPGRADES). */
export const UPGRADE_ICONS: readonly ShuttleUpgradeId[] = [
  'armor_plating',
  'countermeasure_pods',
  'tail_turret',
  'escort_drone',
  'baffled_hull',
  'second_shuttle',
];
/** The Aegis Alert's five tiers (Dormant, Watchful, Roused, Mobilized, Purge). */
export const ALERT_TIERS = [1, 2, 3, 4, 5] as const;
export type AlertTierGlyph = (typeof ALERT_TIERS)[number];
/** Tints for the Aegis's marks (see `strikeRoute` for the strike lane). Red hostile, never on the terrain. */
export const AEGIS_INK = {
  /** The strike lane from the Foundry to the target: tint `strikeRoute` arms with it. */
  get strike(): number {
    return PALETTE.vael;
  },
  /** Alert tier accents, 1..5: cool teal (dormant) through violet to hot red (purge). */
  get tiers(): readonly number[] {
    return THEME.sem.tiers;
  },
};

/**
 * Act I's story sites on the war table (M3e): the Ember's escape pod where the survivors came down, the
 * wrecked lander, and the Sentinel line across a canyon mouth (where Kel-Vas holds). Each is a MODEL on the
 * hex centre (draw it over `site(terrain)` like a feature); mark the hex of the next story mission with
 * `storyBeacon` on the marker layer.
 */
export const STORY_SITES = ['escape_pod', 'lander_wreck', 'sentinel_line'] as const;
export type StorySite = (typeof STORY_SITES)[number];
/** Act II's own story sites on the table (M4g); its other sites are features that stand there already. */
export const ACT_TWO_SITE_ART = ['survey_team', 'plough', 'plough_down'] as const;
export type ActTwoSite = (typeof ACT_TWO_SITE_ART)[number];
/** What the story has done to the probe wreck (chapter 6); before that it is `feature('probe')`. */
export const PROBE_STATES = ['skiff', 'stripped', 'buried'] as const;
export type ProbeState = (typeof PROBE_STATES)[number];
/** The Long Convoy: waiting at the base, rolling, stopped, under fire, unloaded. */
export const CONVOY_LOOKS = ['ready', 'moving', 'halted', 'ambushed', 'arrived'] as const;
export type ConvoyLook = (typeof CONVOY_LOOKS)[number];
/** Frames of the rolling column (~320 ms each; reduced motion keeps frame 0). */
export const CONVOY_FRAMES = 2;
export const CONVOY_ROUTE_ART = ['river', 'highway'] as const;
/**
 * Calls from Eden (M4k). A call's marker is a MODEL on its hex with the time ring (a DECAL) round it. The ring has
 * CALL_RING_STEPS blocks that empty clockwise from the top; in a call's last CALL_LAST_HOURS it is the `last` ring.
 * `callRingKey` picks one. Both pulse over CALL_FRAMES (~600 ms each); reduced motion keeps frame 0.
 */
export const CALL_ARCHETYPES: readonly ArchetypeId[] = ARCHETYPES.map((a) => a.id);
export const CALL_RING_STEPS = 12;
export const CALL_LAST_HOURS = 6;
/** The most blocks a ring can have left in its last hours: six of the shortest call's twenty. */
export const CALL_RING_LAST = Math.ceil(((CALL_LAST_HOURS * 60) / CALL_OPEN[0]) * CALL_RING_STEPS);
export const CALL_FRAMES = 2;
export const CALL_FRAME_MS = 600;
/** The Kindling wing (M4j): sixteen numbered wrecks, K-01 to K-16 (src/data/kindlings). */
export const KINDLING_WRECKS = 16;
/** Wreck marker pulse frames: alternate them (~500 ms) for the beacon's pulse; reduced motion keeps frame 0. */
export const KINDLING_PULSE_FRAMES = 2;
/**
 * The Signal on the war table (M4d, from Act II). A noisy hex's pulse comes in SIGNAL_LEVELS by its net Signature
 * (`signalLevel`); a dampened hex's quiet wash in QUIET_LEVELS by the dampening covering it (`quietLevel`). Frames:
 * the pulse rings widen over PULSE_FRAMES (~260 ms each), the Pylon's field closes in over FIELD_FRAMES (~400 ms),
 * the sweep's scan band runs down over SWEEP_FRAMES, the recon craft's lens blinks over RECON_FRAMES. Under reduced
 * motion keep frame 0 of each.
 */
export const SIGNAL_LEVELS = 4;
export const PULSE_FRAMES = 3;
export const QUIET_LEVELS = 3;
export const FIELD_FRAMES = 2;
export const SWEEP_FRAMES = 4;
export const RECON_FRAMES = 2;
/** The pulse level (1..SIGNAL_LEVELS) for a hex's net Signature, or 0 for a silent hex (draw nothing). */
export function signalLevel(net: number): number {
  if (net <= 0) return 0;
  return net <= 1 ? 1 : net <= 3 ? 2 : net <= 5 ? 3 : 4;
}
/** The quiet level (1..QUIET_LEVELS) for the dampening covering a hex, or 0 for none. */
export function quietLevel(amount: number): number {
  if (amount <= 0) return 0;
  return amount <= 2 ? 1 : amount <= 4 ? 2 : 3;
}

/** Story colour: warm white-gold, never used by the factions or the mission states. */
export const STORY_INK = 0xffd98a;

/** Features that read as hostile (destroy, not capture): red-lit; the rest are violet and teal. */
export const HOSTILE_FEATURES: readonly FeatureId[] = ['foundry', 'stronghold'];

// --- keys -------------------------------------------------------------------------------------------------
export const edenKeys = {
  /** TILE. Natural terrain, variant 0..TERRAIN_VARIANTS-1. */
  terrain: (t: TerrainId, variant: number) => `eden.terrain.${t}.${variant}`,
  /**
   * TILE. The terrain with its centre cleared and low (clutter pushed to the rim): use it under any model
   * (settlement, feature, improvement, construction) and for a river hex that is not flats.
   */
  site: (t: TerrainId) => `eden.terrain.${t}.site`,
  /** TILE (M4f). A regional look of a terrain, variant 0..LOOK_VARIANTS[look]-1. */
  look: (l: TerrainLook, variant: number) => `eden.look.${l}.${variant}`,
  /** TILE (M4f). A look with its centre cleared and low for a model, as `site` is for a terrain. */
  lookSite: (l: TerrainLook) => `eden.look.${l}.site`,
  /** TILE. Unrevealed hex: a dark plinth of static. */
  fog: (variant: number) => `eden.fog.${variant}`,
  /**
   * DECAL. Half a river: water from the hex centre to the middle of edge `dir` (a pool covers the centre).
   * Draw one arm towards each river neighbour; a river end with one river neighbour also gets the
   * opposite arm, so the river runs off the map.
   */
  river: (dir: number) => `eden.river.${dir}`,
  /** DECAL (M4f). `river`, as the Silverrun runs: broad and winding, with silt banks and silver on the water. */
  broadRiver: (dir: number) => `eden.river.broad.${dir}`,
  /** DECAL. Half a road, centre to edge `dir`: one arm towards each neighbour with a road or settlement. */
  road: (dir: number) => `eden.road.${dir}`,
  /** DECAL. The road's centre patch (draw it under the arms on every road hex). */
  roadHub: 'eden.road.hub',
  /**
   * DECAL (M4f). A Road past another improvement: the lane runs round the hex, clear of the model, and the arms join
   * it. Draw it in place of `roadHub` when a model stands on a road hex.
   */
  roadLoop: 'eden.road.loop',
  /** MODEL. Aegis and Precursor sites. */
  feature: (f: FeatureId) => `eden.feature.${f}`,
  /** MODEL (M4f). A captured Uplink: its light out, the spire strapped and flagged by the UTSC. In place of the feature. */
  uplinkSilent: 'eden.uplink.silent',
  /** DECAL (M4f). Ash that may be restored now: survey stakes and the first shoots round the rim. Before the model. */
  restorable: 'eden.restore.open',
  /** DECAL (M4f). Ash Restoration under way, stage 0..RESTORE_STAGES-1 (`restoreStage`), over the ash `site`. */
  restoring: (stage: number) => `eden.restore.work.${stage}`,
  /** MODEL. A finished improvement (not the road: see `road`). */
  improvement: (i: ImprovementId) => `eden.improvement.${i}`,
  /** MODEL. Scaffold, crane and hazard tape over a hex whose improvement is being built. */
  construction: 'eden.construction',
  /** MODEL. A settlement (Landfall Base prefabs) by border radius 1..3. */
  settlement: (tier: SettlementTier) => `eden.settlement.${tier}`,
  /** SHUTTLE. The Ember's shuttle on the table, for the landing hex or a run in flight. */
  shuttle: 'eden.shuttle',
  /** SHUTTLE (M4f). The second shuttle: a boxy olive settler hauler with twin booms and a gold stripe. */
  shuttleSecond: 'eden.shuttle.second',
  /** DECAL. The selected hex: a bright cyan double ring (UI colour, never on the map). */
  select: 'eden.select',
  /** DECAL. Hover / drag target: a thin pale ring. */
  hover: 'eden.hover',
  /** DECAL. A settlement border edge (clean UTSC blue) on edge `dir`. */
  border: (dir: number) => `eden.border.${dir}`,
  /** DECAL. A faint blue wash over every hex inside a border. */
  borderFill: 'eden.border.fill',
  /** DECAL. An Aegis zone edge (violet) on edge `dir`. */
  zone: (dir: number) => `eden.zone.${dir}`,
  /** DECAL. A violet hatch over every hex inside an Aegis zone. */
  zoneFill: 'eden.zone.fill',
  /** DECAL. Signature: a soft white ring; tint it and pulse scale and alpha in the scene. */
  pulse: 'eden.pulse',
  /**
   * MARKER. A UTSC fireteam on the board (blue disc, four figures, beacon): a squad out on a mission, on the
   * ground (`working`, `awaiting_battle`, `in_battle`, or the ground legs of `outbound` and `returning`).
   */
  squad: 'eden.squad',
  /**
   * SHUTTLE. The dropship that flies a squad to its staging hex and back: the shuttle's hull, stretched and
   * gunmetal, with a blue stripe, tail fins and a blue beacon (the shuttle has an orange stripe and none).
   */
  dropship: 'eden.dropship',
  /**
   * SHUTTLE. Covering fire (M4c): tracers and flak over the shuttle, frame 0..COVERING_FRAMES-1. Draw it at the
   * shuttle marker's position, over it, while a run flies with the Covering fire order (alternate ~120 ms).
   */
  covering: (frame: number) => `eden.covering.${frame}`,
  /**
   * DECAL. A mission's target hex, white for tinting: scout (sweep and eye), gather (crate), capture (node
   * brackets), assault (crosshair). The emblem sits at the hex's front rim so a model on the hex leaves it
   * visible. Suggested tints: blue for the player's own mission, amber while awaiting battle.
   */
  target: (kind: MissionKind) => `eden.target.${kind}`,
  /**
   * DECAL. Intel on a hex, in pale friendly blue: `partial` (sparse scanlines, two corner marks) and `full`
   * (dense scanlines, six corner brackets). Draw nothing for intel 'none'.
   */
  intel: (level: IntelOverlay) => `eden.intel.${level}`,
  /**
   * DECAL. A dashed leg of a squad's route, centre to edge `dir` (like `road`). Draw one arm towards the
   * previous hex and one towards the next; dashes meet across edges. White for tinting (squad blue
   * outbound, paler on the way back).
   */
  route: (dir: number) => `eden.route.${dir}`,
  /**
   * DECAL (M4h). A leg of an Aegis strike lane, like `route` but a chain of crosses, so the two never differ by colour
   * alone. White, for the scene to tint (AEGIS_INK.strike).
   */
  strikeRoute: (dir: number) => `eden.strike.${dir}`,
  /**
   * MODEL. Battle pending: an amber ring and light column with a warning diamond, over a mission that is
   * `awaiting_battle` or `in_battle`. Pulse its alpha (0.6..1) in the scene; do not tint.
   */
  battleBeacon: 'eden.beacon.battle',
  /**
   * GLYPH. A garrison pod on the battle-briefing mini-map: `unknown` (a dashed red ring with a query mark,
   * partial intel) or `known` (a solid red diamond, full intel).
   */
  pod: (mark: PodMark) => `eden.pod.${mark}`,
  /**
   * MODEL. One rampart segment of a Wall on edge `dir`: concrete barriers with a sandbag parapet, a little
   * inside the hex edge. Use `wallLayers` to pick and order them.
   */
  wallSegment: (dir: number) => `eden.wall.${dir}`,
  /** MODEL. A Wall's watch post (a sandbagged tower with a lamp), drawn with its segments. */
  wallCore: 'eden.wall.core',
  /**
   * DECAL. A Contested hex: a red wash, a marching red-and-amber hazard rim, a jagged tear across the hex and a
   * broken-shield badge at the front rim. Frame 0..CONTESTED_FRAMES-1 (the rim's dashes march). Draw it after
   * the border edges and before the mission overlays; do not tint.
   */
  contested: (frame: number) => `eden.contested.${frame}`,
  /**
   * MODEL. A counterattack inbound on this hex (status `warning`): a red ground ring with four chevrons closing
   * in, a light column and a warning triangle above. Pulse its alpha (0.6..1) like the battle beacon; do not
   * tint.
   */
  attackWarning: 'eden.attack.warning',
  /**
   * SHUTTLE. Aegis drop pods coming down (pearl-violet teardrops, teal seams, red-hot heat trails), over the
   * target hex during the warning or along the strike lane. On the marker layer.
   */
  aegisInbound: 'eden.aegis.inbound',
  /**
   * MARKER. The Aegis strike force on the ground (landed, `awaiting_battle` or `in_battle`): a red-rimmed holo
   * disc, opened drop pods and three hovering drones. Offset it like the squad (about -22, +10) when it
   * shares the hex with a model, the squad on the other side.
   */
  aegisForce: 'eden.aegis.force',
  /**
   * MODEL. The origin cue: a red-violet launch flare rising from a Foundry that sent a counterattack. Draw it
   * over the Foundry's model for the warning; pulse its alpha.
   */
  aegisLaunch: 'eden.aegis.launch',
  /** CARD. The shuttle's interception outcome: evaded, damaged or shot down. */
  intercept: (outcome: InterceptOutcome) => `eden.intercept.${outcome}`,
  /** ICON. A run order: standard (shuttle on course), burn (afterburner), chaff (a burst of chaff). */
  runOrder: (order: RunOrder) => `eden.order.${order}`,
  /** ICON. A transport upgrade for the Shuttle Bay sheet; overlay `lock` on one that research has not opened. */
  upgrade: (id: ShuttleUpgradeId) => `eden.upgrade.${id}`,
  /** ICON. A padlock badge, drawn in the icon's lower-right quarter: overlay it on a locked upgrade. */
  lock: 'eden.icon.lock',
  /**
   * ICON. The Alert tier glyph 1..5 for the Alert meter: an Aegis eye that opens tier by tier inside a hex,
   * with that many pips under it (the tier never rides on colour alone).
   */
  alertTier: (tier: AlertTierGlyph) => `eden.alert.${tier}`,
  /**
   * MODEL. An Act I story site (see STORY_SITES): `escape_pod` (a scorched lifeboat in its furrow, hatch open,
   * an orange distress blinker), `lander_wreck` (a broken lander in two pieces, a torn wing, small fires) or
   * `sentinel_line` (a row of pearl-violet Sentinel pylons across a canyon mouth, joined by a teal light
   * fence, a taller spire with a red eye in the middle). Draw it like a feature, over `site(terrain)`.
   */
  storySite: (id: StorySite) => `eden.story.${id}`,
  /**
   * MODEL. The next story mission: a warm white-gold ring with a light column and a four-point star badge
   * above it. On the marker layer (like the battle beacon); pulse its alpha (0.6..1); do not tint. If a
   * battle beacon is on the same hex, draw the battle beacon only.
   */
  storyBeacon: 'eden.beacon.story',
  /**
   * DECAL (M4a). A hex that yields Precursor salvage (a crewed Dig Site, a held Fabrication vault): a dashed pearl
   * ring inside the hex edge, three shard glints on its near corners and a faint teal wash. Draw it with the zone
   * edges, before the model; do not tint.
   */
  salvageSite: 'eden.salvage.site',
  /**
   * MODEL (M4a). Salvage found on this hex (`salvage_found` with a hex): a pearl shard over a teal ring with a light
   * column and sparkles. Pop it on the marker layer for ~2.5 s (rise ~12 px, fade out); offset it about (+22, -6)
   * when the hex has a model; do not tint.
   */
  salvagePickup: 'eden.salvage.pickup',
  /**
   * MODEL (M4j). Kindling `n`'s located wreck (1..KINDLING_WRECKS): an amber ground ring and broken light column, a
   * broken-wing badge and the number on a plate. Pulse frame 0..KINDLING_PULSE_FRAMES-1 (frame 0 under reduced
   * motion). On the marker layer like the beacons; do not tint.
   */
  kindlingWreck: (n: number, pulse: number) => `eden.kindling.wreck.${n}.${pulse}`,
  /**
   * DECAL (M4j). A heard beacon's fix: a dashed amber ring centred on the fix (where to look, not where the wreck is),
   * with a tick at its centre. Draw it with the zone edges; do not tint.
   */
  kindlingFix: 'eden.kindling.fix',
  /**
   * DECAL (M4d). A hex's Signature pulse: thin dashed rings in the Pale's bile, more and brighter by `level`
   * (`signalLevel` of its net Signature), widening over frame 0..PULSE_FRAMES-1. Draw it where the old `pulse` went
   * (after the edges, before the model); do not tint.
   */
  signalPulse: (level: number, frame: number) => `eden.signal.pulse.${level}.${frame}`,
  /**
   * DECAL (M4d). A hex under dampening (a Pylon's or the sensor-dampener node's reach): a muffling dither and blue
   * hush ticks, denser by `level` (`quietLevel` of the dampening). Draw it with the zone fills; do not tint.
   */
  signalQuiet: (level: number) => `eden.signal.quiet.${level}`,
  /**
   * DECAL (M4d). The dampened area's edge on edge `dir`: a dotted blue line just inside the hex edge. Draw it on every
   * edge of a dampened hex that faces a hex outside the area, with the zone edges.
   */
  signalEdge: (dir: number) => `eden.signal.edge.${dir}`,
  /** DECAL (M4d). A Dampener Pylon's own hex: blue ripples closing in on it, frame 0..FIELD_FRAMES-1. */
  pylonField: (frame: number) => `eden.signal.field.${frame}`,
  /** SWEEP (M4d). A Pale recon sweep over the table, frame 0..SWEEP_FRAMES-1 (see SWEEP). */
  sweep: (frame: number) => `eden.sweep.${frame}`,
  /**
   * SHUTTLE (M4d). The Pale recon craft alone, high over the table with no ground shadow (a bone ribcage round a
   * spine, a bile lens under the head), frame 0..RECON_FRAMES-1: for the sweep's warning and the Signal sheet.
   */
  recon: (frame: number) => `eden.recon.${frame}`,
  /**
   * MODEL (M4e). The orbital strike on a hex, frame 0..ORBITAL_FRAMES-1 played once: the gold targeting ring locks,
   * the beam falls, the strike blooms, the scorch smokes. On the marker layer over the hex; do not tint.
   */
  orbitalStrike: (frame: number) => `eden.ground.strike.${frame}`,
  /**
   * MODEL (M4e). Cinder reinforcements landing on a hex, frame 0..CINDER_DROP_FRAMES-1 played once: the ember landing
   * ring, a burning pod streaking in, the impact, the pod open and steaming. On the marker layer; do not tint.
   */
  cinderDrop: (frame: number) => `eden.ground.drop.${frame}`,
  /**
   * MODEL (M4e). A destroyed Foundry (its zone cleared): the carapace split open and cold, smoke rising. Draw it in
   * place of `feature('foundry')` once the Foundry falls.
   */
  foundryRuin: 'eden.ground.foundry_ruin',
  /**
   * MODEL (M4g). An Act II story site: Takeda's `survey_team` in the glass, the `plough` standing in its furrows, or
   * `plough_down` once it has fallen. Draw it like an Act I site (`storySite`).
   */
  actTwoSite: (id: ActTwoSite) => `eden.act2.site.${id}`,
  /** MODEL (M4g). The probe wreck once the story has been at it, in place of `feature('probe')`. */
  probe: (state: ProbeState) => `eden.act2.probe.${state}`,
  /**
   * MODEL (M4g). The Long Convoy, on the marker layer over its hex; `west` turns the column round. Only `moving` has
   * more than one frame (0..CONVOY_FRAMES-1); the other looks take frame 0 and face east. Do not tint.
   */
  convoy: (look: ConvoyLook, frame = 0, west = false) =>
    `eden.act2.convoy.${look}.${frame}.${west ? 'w' : 'e'}`,
  /**
   * DECAL (M4g). A route option's lane from the hex centre to edge `dir`: `river` (blue beads) and `highway` (amber
   * dashes) keep to their own side of the way, so both can cross one hex. Draw with the routes; do not tint.
   */
  convoyRoute: (route: 'river' | 'highway', dir: number) => `eden.act2.route.${route}.${dir}`,
  /**
   * MODEL (M4k). A call's marker on its hex, one silhouette an archetype, frame 0..CALL_FRAMES-1. On the marker layer
   * over its ring; do not tint.
   */
  callMarker: (id: ArchetypeId, frame = 0) => `eden.call.marker.${id}.${frame}`,
  /** MODEL (M4k). The place of a call that has closed: unlit and grey under a struck-out board. Draw it with no ring. */
  callSpent: (id: ArchetypeId) => `eden.call.spent.${id}`,
  /** DECAL (M4k). The time ring with `left` of CALL_RING_STEPS blocks still full (see `callRingKey`). */
  callRing: (left: number) => `eden.call.ring.${left}`,
  /** DECAL (M4k). The last hours' ring: red, its blocks broken in two, an hourglass at its front; frame 0..CALL_FRAMES-1. */
  callRingLast: (left: number, frame = 0) => `eden.call.last.${left}.${frame}`,
  /** MODEL (M4k). A paired call's link plate, at the ring's right shoulder: draw it over the marker. */
  callLink: 'eden.call.mark.link',
  /** MODEL (M4k). A follow-up's lead plate, at the ring's left shoulder: draw it over the marker. */
  callLead: 'eden.call.mark.lead',
  /** BACKDROP. The holographic table surface, its rim and projector glow. */
  backdrop: 'eden.backdrop',
} as const;

export type EdenFrameName =
  | 'tile'
  | 'model'
  | 'decal'
  | 'shuttle'
  | 'marker'
  | 'glyph'
  | 'card'
  | 'icon'
  | 'sweep'
  | 'backdrop';

export interface EdenTexture {
  key: string;
  frame: EdenFrameName;
}

export const FRAMES: Readonly<Record<EdenFrameName, Frame>> = {
  tile: TILE,
  model: MODEL,
  decal: DECAL,
  shuttle: SHUTTLE,
  marker: MARKER,
  glyph: GLYPH,
  card: CARD,
  icon: ICON,
  sweep: SWEEP,
  backdrop: BACKDROP,
};

/** Every texture of the contract with its frame, in bake order. */
export function edenTextures(): EdenTexture[] {
  const out: EdenTexture[] = [];
  const add = (key: string, frame: EdenFrameName) => out.push({ key, frame });
  for (const t of EDEN_TERRAINS) {
    for (let v = 0; v < TERRAIN_VARIANTS; v++) add(edenKeys.terrain(t, v), 'tile');
    add(edenKeys.site(t), 'tile');
  }
  for (let v = 0; v < FOG_VARIANTS; v++) add(edenKeys.fog(v), 'tile');
  for (const f of EDEN_FEATURES) add(edenKeys.feature(f), 'model');
  for (const i of MODEL_IMPROVEMENTS) add(edenKeys.improvement(i), 'model');
  add(edenKeys.construction, 'model');
  for (const s of SETTLEMENT_TIERS) add(edenKeys.settlement(s), 'model');
  add(edenKeys.shuttle, 'shuttle');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.river(d), 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.road(d), 'decal');
  add(edenKeys.roadHub, 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.border(d), 'decal');
  add(edenKeys.borderFill, 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.zone(d), 'decal');
  add(edenKeys.zoneFill, 'decal');
  add(edenKeys.select, 'decal');
  add(edenKeys.hover, 'decal');
  add(edenKeys.pulse, 'decal');
  // Missions on the war table.
  add(edenKeys.squad, 'marker');
  add(edenKeys.dropship, 'shuttle');
  for (let f = 0; f < COVERING_FRAMES; f++) add(edenKeys.covering(f), 'shuttle');
  for (const k of MISSION_TARGETS) add(edenKeys.target(k), 'decal');
  for (const l of INTEL_OVERLAYS) add(edenKeys.intel(l), 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.route(d), 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.strikeRoute(d), 'decal');
  add(edenKeys.battleBeacon, 'model');
  for (const p of POD_MARKS) add(edenKeys.pod(p), 'glyph');
  // The Aegis answers (M3d).
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.wallSegment(d), 'model');
  add(edenKeys.wallCore, 'model');
  for (let f = 0; f < CONTESTED_FRAMES; f++) add(edenKeys.contested(f), 'decal');
  add(edenKeys.attackWarning, 'model');
  add(edenKeys.aegisInbound, 'shuttle');
  add(edenKeys.aegisForce, 'marker');
  add(edenKeys.aegisLaunch, 'model');
  for (const o of INTERCEPT_OUTCOMES) add(edenKeys.intercept(o), 'card');
  for (const o of RUN_ORDER_ICONS) add(edenKeys.runOrder(o), 'icon');
  for (const u of UPGRADE_ICONS) add(edenKeys.upgrade(u), 'icon');
  add(edenKeys.lock, 'icon');
  for (const t of ALERT_TIERS) add(edenKeys.alertTier(t), 'icon');
  // Act I story (M3e).
  for (const id of STORY_SITES) add(edenKeys.storySite(id), 'model');
  add(edenKeys.storyBeacon, 'model');
  // Precursor salvage (M4a).
  add(edenKeys.salvageSite, 'decal');
  add(edenKeys.salvagePickup, 'model');
  // The Kindlings (M4j).
  for (let n = 1; n <= KINDLING_WRECKS; n++)
    for (let f = 0; f < KINDLING_PULSE_FRAMES; f++) add(edenKeys.kindlingWreck(n, f), 'model');
  add(edenKeys.kindlingFix, 'decal');
  // The Signal (M4d).
  for (let l = 1; l <= SIGNAL_LEVELS; l++)
    for (let f = 0; f < PULSE_FRAMES; f++) add(edenKeys.signalPulse(l, f), 'decal');
  for (let l = 1; l <= QUIET_LEVELS; l++) add(edenKeys.signalQuiet(l), 'decal');
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.signalEdge(d), 'decal');
  for (let f = 0; f < FIELD_FRAMES; f++) add(edenKeys.pylonField(f), 'decal');
  for (let f = 0; f < SWEEP_FRAMES; f++) add(edenKeys.sweep(f), 'sweep');
  for (let f = 0; f < RECON_FRAMES; f++) add(edenKeys.recon(f), 'shuttle');
  // The ground war (M4e).
  for (let f = 0; f < ORBITAL_FRAMES; f++) add(edenKeys.orbitalStrike(f), 'model');
  for (let f = 0; f < CINDER_DROP_FRAMES; f++) add(edenKeys.cinderDrop(f), 'model');
  add(edenKeys.foundryRuin, 'model');
  // The Act II regions (M4f).
  for (const l of TERRAIN_LOOKS) {
    for (let v = 0; v < LOOK_VARIANTS[l]; v++) add(edenKeys.look(l, v), 'tile');
    add(edenKeys.lookSite(l), 'tile');
  }
  for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.broadRiver(d), 'decal');
  add(edenKeys.roadLoop, 'decal');
  add(edenKeys.uplinkSilent, 'model');
  add(edenKeys.restorable, 'decal');
  for (let i = 0; i < RESTORE_STAGES; i++) add(edenKeys.restoring(i), 'decal');
  add(edenKeys.shuttleSecond, 'shuttle');
  // Act II's story (M4g).
  for (const id of ACT_TWO_SITE_ART) add(edenKeys.actTwoSite(id), 'model');
  for (const p of PROBE_STATES) add(edenKeys.probe(p), 'model');
  for (const l of CONVOY_LOOKS) {
    if (l !== 'moving') add(edenKeys.convoy(l), 'model');
    else
      for (let f = 0; f < CONVOY_FRAMES; f++)
        for (const west of [false, true]) add(edenKeys.convoy(l, f, west), 'model');
  }
  for (const r of CONVOY_ROUTE_ART)
    for (let d = 0; d < HEX_DIRS; d++) add(edenKeys.convoyRoute(r, d), 'decal');
  // Calls from Eden (M4k).
  for (const id of CALL_ARCHETYPES) {
    for (let f = 0; f < CALL_FRAMES; f++) add(edenKeys.callMarker(id, f), 'model');
    add(edenKeys.callSpent(id), 'model');
  }
  for (let n = 0; n <= CALL_RING_STEPS; n++) add(edenKeys.callRing(n), 'decal');
  for (let n = 1; n <= CALL_RING_LAST; n++)
    for (let f = 0; f < CALL_FRAMES; f++) add(edenKeys.callRingLast(n, f), 'decal');
  add(edenKeys.callLink, 'model');
  add(edenKeys.callLead, 'model');
  add(edenKeys.backdrop, 'backdrop');
  return out;
}

/** The blocks still full on a call's ring: rounded up, so an open call never shows an empty one. */
export function callRingLeft(minutesLeft: number, openFor: number): number {
  if (minutesLeft <= 0) return 0;
  const n = Math.ceil((minutesLeft / Math.max(1, openFor)) * CALL_RING_STEPS);
  return Math.max(1, Math.min(CALL_RING_STEPS, n));
}

/** The ring for a call with `minutesLeft` of the `openFor` minutes it opened for; `frame` pulses the last hours only. */
export function callRingKey(minutesLeft: number, openFor: number, frame = 0): string {
  const n = callRingLeft(minutesLeft, openFor);
  return n > 0 && minutesLeft <= CALL_LAST_HOURS * 60
    ? edenKeys.callRingLast(Math.min(n, CALL_RING_LAST), frame)
    : edenKeys.callRing(n);
}

/**
 * Draw order for one Wall hex, edge-aware: the rampart segments on the `open` edges (those facing a hex the
 * settlement does not hold), back ones first, then the watch post, then the front ones. With no open edge
 * (the land grew past it) the Wall draws its full ring, `improvement('wall')`. All are MODEL frames on the
 * hex centre.
 */
export function wallLayers(open: readonly number[]): string[] {
  const set = new Set(open.filter((d) => d >= 0 && d < HEX_DIRS));
  if (!set.size) return [edenKeys.improvement('wall')];
  // Edges by depth: north-west and north-east (back), then west and east, then the two front edges.
  const back = [2, 1, 3, 0].filter((d) => set.has(d)).map(edenKeys.wallSegment);
  const front = [4, 5].filter((d) => set.has(d)).map(edenKeys.wallSegment);
  return [...back, edenKeys.wallCore, ...front];
}

export interface EdenArtSource {
  /** Registers every texture of `edenTextures()` on the scene's texture manager (at a device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
  /** True for the 3D bake: textures carry their own lighting and shadows. */
  readonly baked: boolean;
}

/** Stable natural terrain variant for a hex, so neighbouring hexes rarely repeat. */
export function terrainVariant(q: number, r: number): number {
  const h = Math.imul(q * 73856093 + r * 19349663 + 0x2545f491, 0x85ebca6b) >>> 0;
  return (h >>> 9) % TERRAIN_VARIANTS;
}

/** The regional look of a hex (M4f), or null where the terrain's own art stands. */
export function terrainLook(
  h: Pick<EdenHex, 'q' | 'r' | 'region' | 'terrain' | 'river' | 'restored'>,
): TerrainLook | null {
  // ash brought back to life, in any region (Ashfall and Silverrun have grass of their own)
  if (h.restored && h.terrain === 'flats') return 'restored';
  switch (h.terrain) {
    case 'flats':
      // the Glass Flats are made without any grassland, so grass there is ash brought back to life
      if (h.region === 'glass_flats') return 'restored';
      if (h.region !== 'silverrun_basin') return null;
      return h.river ? 'meadow' : 'farmland';
    case 'glass':
      return h.region === 'glass_flats' ? 'fused' : null;
    case 'canyon':
      return h.region !== 'ashfall_canyon' || hexDistance(h, ORIGIN) > MAP_RADIUS ? 'rim' : null;
    default:
      return null;
  }
}
const ORIGIN = { q: 0, r: 0 };

/** One of `n` variants for a hex (`n` a multiple of 3): stable, never the same on two neighbours, and not a pattern. */
export function lookVariant(q: number, r: number, n: number): number {
  const h = (Math.imul(q * 73856093 + r * 19349663 + 0x1b873593, 0x85ebca6b) >>> 0) >>> 9;
  return ((((q - r) % 3) + 3) % 3) + 3 * (h % Math.max(1, Math.floor(n / 3)));
}

/** The picture of a restoration with `left` of its `total` minutes to go. */
export function restoreStage(left: number, total: number): number {
  const done = 1 - Math.max(0, Math.min(1, left / total));
  return Math.min(RESTORE_STAGES - 1, Math.floor(done * RESTORE_STAGES));
}
