/**
 * Procedural battle maps: the contract between the generator stages (bible: "Procedural battle maps").
 *
 * Pipeline: plot -> parcels -> sockets -> mission layer -> enemy groups -> dressing -> validation.
 * Every stage is a pure function over a `Blueprint` and takes its own sub-seed (`subSeed(seed, stage)`),
 * so changing one stage never reshuffles another. The final output is an ordinary `MapDef` that the
 * battle engine already understands, plus `pois` and `mission`.
 *
 * Content lives in registries (biomes, plots, parcels, pod templates, mission types) so new content
 * never needs generator changes.
 */
import type { BuildingDef, LightMood, MapDef, MapPodDef, Pos } from '../battle/types';
import type { StringKey } from '../types';

// ---------- Inputs ----------

export type BiomeId = string;
export type MissionTypeId = string;

export interface MapGenParams {
  seed: number;
  biome: BiomeId;
  missionType: MissionTypeId;
  /** 1 = Act I early ... 5 = late game; scales the pod budget and roster. */
  difficulty: number;
  /** Mission modifiers from the bible ("Night", "Elite presence", ...). Free-form ids. */
  modifiers?: readonly string[];
  /** Overrides the plot's default size. */
  size?: { width: number; height: number };
  /** Kindling recovery: crew alive at the wreck (0 to 4; 0 for a Lost crew). Other mission types ignore it. */
  survivors?: number;
}

// ---------- Registries ----------

export interface BiomeDef {
  id: BiomeId;
  nameKey: StringKey;
  plots: readonly string[];
  /** Parcel kinds this biome may use, with relative weights. */
  parcelWeights: Readonly<Record<ParcelKind, number>>;
  /** Hand-made map used if generation fails validation after all retries. */
  fallbackMapId: string;
  defaultMood: LightMood;
  /**
   * Band for the share of walkable tiles, replacing the default (validate.ts OPEN_SHARE_BAND). A biome whose
   * identity is vast open ground (the Glass Flats) widens it instead of scattering filler cover.
   */
  openShareBand?: readonly [number, number];
}

export type Side = 'n' | 'e' | 's' | 'w';

/** A rectangular slot the plot leaves for a parcel. */
export interface Zone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Edges that touch a road or path: a parcel placed here must have an entrance on at least one. */
  roadSides: readonly Side[];
  /** Plot hint, e.g. 'centre', 'edge', 'lz'. */
  tags: readonly string[];
}

export interface PlotDef {
  id: string;
  width: number;
  height: number;
  /** Lays roads/paths into `bp` and returns the zones to fill. */
  layout: (bp: Blueprint, rngSeed: number) => Zone[];
  /** Map edges the landing zone may sit on. */
  lzSides: readonly Side[];
}

export type ParcelKind =
  | 'building'
  | 'yard'
  | 'plaza'
  | 'carpark'
  | 'ruin'
  | 'graveyard'
  | 'park'
  | 'vael'
  | 'wilds'
  | 'lz';

export type SocketKind = 'poi' | 'pod' | 'lz' | 'scatter';

/** What a `poi` socket can host. */
export type PoiTag =
  | 'terminal'
  | 'cache'
  | 'captive'
  | 'pylon'
  | 'vehicle'
  | 'defend'
  | 'extraction'
  | 'landmark'
  /** A Kindling's black box, in the wreck's cockpit (Kindling recovery). */
  | 'wreck'
  /** A crew member alive at the wreck: follows the nearest soldier to extraction (Kindling recovery). */
  | 'survivor';

export interface SocketDef {
  kind: SocketKind;
  /** Parcel-local position (before rotation/mirroring) and size. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** For `poi`: what may go here. For `pod`: e.g. 'interior', 'rooftop', 'street'. */
  tags: readonly string[];
}

export interface ParcelDef {
  id: string;
  kind: ParcelKind;
  /** Only maps whose mission asks for this POI tag use the parcel (the crash site for a Kindling recovery). */
  onlyForPoi?: PoiTag;
  biomes: readonly BiomeId[];
  /** ASCII terrain rows (legend: src/data/maps/ascii.ts), parcel-local. */
  rows: readonly string[];
  /** Same-size art overlay (road/paved/dust/turf), optional. */
  surfaces?: readonly string[];
  /** Walk-in building footprints, parcel-local. */
  buildings?: readonly BuildingDef[];
  /** Edges with at least one walkable entrance. */
  entrances: readonly Side[];
  sockets: readonly SocketDef[];
  /** Relative pick weight within its kind. */
  weight?: number;
  /**
   * Zone classes this parcel may fill. A plot tags a zone `zone:<class>` to ask for a class (rock mass, crop field,
   * pylon ring...): such a zone only takes parcels listing that class, and a parcel that lists classes only goes
   * into zones that ask for one of them. Absent: the parcel fits any zone that asks for no class.
   */
  zones?: readonly string[];
  /** Every side of its zone that touches a road/path must be one of the parcel's entrances (corridors, dead ends). */
  strict?: boolean;
  /** Disallow rotation/mirroring (e.g. text-like layouts). */
  fixedOrientation?: boolean;
}

/** A parcel instance after placement (all coordinates in map space). */
export interface PlacedParcel {
  parcelId: string;
  zoneId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: 0 | 1 | 2 | 3;
  mirrored: boolean;
  sockets: PlacedSocket[];
}

export interface PlacedSocket extends Omit<SocketDef, 'x' | 'y'> {
  id: string;
  x: number;
  y: number;
  parcelId: string;
  /** Set once a later stage fills it. */
  usedBy?: string;
}

// ---------- Points of interest and missions ----------

export interface Poi {
  id: string;
  tag: PoiTag;
  /** Anchor tile (e.g. the terminal itself, the centre of an extraction zone). */
  pos: Pos;
  /** Tiles that count as "at" the POI (interact, extraction, defend). */
  area: readonly Pos[];
  socketId: string;
  /** Pods that must guard it, copied from the requirement by the mission stage (the pod stage reads these). */
  guards?: number;
  guardRadius?: number;
  /** Short label key for the HUD/minimap ("Relay terminal", "Extraction"). */
  labelKey: StringKey;
}

export interface PoiRequirement {
  tag: PoiTag;
  count: number;
  /** Walking distance from the landing zone, in tiles. */
  minDistFromLz?: number;
  maxDistFromLz?: number;
  /** Groups that must guard it (placed within `guardRadius`). */
  guards?: number;
  guardRadius?: number;
  /** Place at the landing zone instead of on a socket (extraction at the dropship). */
  atLz?: boolean;
  /** Placed beside the POI of this tag (within 4 tiles), on open ground, not on a socket (survivors at the wreck). */
  near?: PoiTag;
}

/** Pod rules a mission adds on top of the biome/difficulty defaults. */
export interface PodRules {
  /** Multiplies the difficulty budget. */
  budgetScale?: number;
  minPods?: number;
  maxPods?: number;
  /** Share of pods that patrol between POIs instead of sitting dormant. */
  patrolShare?: number;
}

/** Engine-side objective the battle checks each turn; the engine implements each `kind`. */
export type MissionObjective =
  | { kind: 'eliminate' }
  | {
      kind: 'interact';
      poiId: string;
      thenExtract: boolean;
      extractionPoiId?: string;
      /** Pulling it wakes every dormant pod (the black box's beacon). */
      wakesPods?: boolean;
    };

export interface MissionTypeDef {
  id: MissionTypeId;
  nameKey: StringKey;
  /** One-line objective text for the HUD. */
  objectiveKey: StringKey;
  pois: readonly PoiRequirement[];
  pods?: PodRules;
  /** Builds the engine objective from the POIs the mission layer placed. */
  objective: (pois: readonly Poi[]) => MissionObjective;
  /** Turn limit, if timed. */
  turnLimit?: number;
  /** Waves that drop at the far edge on a schedule (every `every` turns from the first `every`). */
  reinforce?: ReinforcePlan;
  /** The POI requirements for these params (a count that depends on the battle, e.g. survivors); default `pois`. */
  poisFor?: (params: MapGenParams) => readonly PoiRequirement[];
}

/** A reinforcement schedule: the generator adds drop tiles at the far edge once the map is dressed. */
export interface ReinforcePlan {
  every: number;
  maxWaves: number;
  defId: string;
  count: number;
}

export interface MissionInfo {
  type: MissionTypeId;
  objective: MissionObjective;
  objectiveKey: StringKey;
  turnLimit?: number;
  /** Pod rules of the mission type, copied by the mission stage so the pod stage needs no definition. */
  pods?: PodRules;
  /** Copied from the mission type; the generator turns it into `MapDef.reinforcements`. */
  reinforce?: ReinforcePlan;
}

/** A pod composition template; the pod stage scales and picks these by difficulty. */
export interface PodTemplate {
  id: string;
  /** Enemy def ids, leader first. */
  units: readonly string[];
  /** Budget cost (roughly enemy strength). */
  cost: number;
  minDifficulty: number;
  maxDifficulty?: number;
  weight?: number;
}

// ---------- Working state ----------

/** Mutable working state passed through the stages. `rows` etc. are char grids (rows[y][x]). */
export interface Blueprint {
  params: MapGenParams;
  width: number;
  height: number;
  terrain: string[][];
  surfaces: string[][];
  buildings: BuildingDef[];
  zones: Zone[];
  parcels: PlacedParcel[];
  sockets: PlacedSocket[];
  landingZone: Pos[];
  soldierSpawns: Pos[];
  pois: Poi[];
  pods: MapPodDef[];
  mission?: MissionInfo;
  mood: LightMood;
  /** Free-form notes for debugging/tests ("retry 2: pod saw LZ"). */
  log: string[];
}

/** Generator output: a playable map plus its mission data. */
export interface GeneratedMap extends MapDef {
  pois: readonly Poi[];
  mission: MissionInfo;
  /** Seed actually used (after retries) and whether the biome fallback map was used. */
  gen: { seed: number; attempts: number; fallback: boolean; version: number };
}

export type StageName = 'plot' | 'parcels' | 'lz' | 'mission' | 'pods' | 'dressing';

/** Stable per-stage sub-seed (so stages don't reshuffle each other). */
export function subSeed(seed: number, stage: StageName, attempt = 0): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  const key = `${stage}#${attempt}`;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
  }
  return h >>> 0;
}
