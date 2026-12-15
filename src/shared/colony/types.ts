/**
 * Colony rules contract (bible: "M2 plan: colony prototype"). Pure data types shared by the game, the
 * tests and (later) the Supabase edge function. Time is counted in whole server minutes
 * (`Math.floor(serverMs / 60_000)`): the rules never read a clock themselves.
 */

/** Stockpiled resources. Power is not stock: it is a rate that must balance (see `PowerStatus`). */
export type ResourceId = 'rations' | 'alloys' | 'data' | 'cryo';
export const RESOURCE_IDS: readonly ResourceId[] = ['rations', 'alloys', 'data', 'cryo'];

export type SkillId = 'engineering' | 'combat' | 'medicine' | 'agriculture' | 'command';
export const SKILL_IDS: readonly SkillId[] = [
  'engineering',
  'combat',
  'medicine',
  'agriculture',
  'command',
];

export type RoomTypeId =
  | 'command_bunker'
  | 'quarters'
  | 'mess_hall'
  | 'reactor'
  | 'hydroponics'
  | 'mine_shaft'
  | 'lab'
  | 'storage_depot';

export type Tier = 1 | 2;

/** A per-tier number: index 0 is tier 1, index 1 is tier 2. */
export type PerTier = readonly [number, number];

export interface RoomDef {
  id: RoomTypeId;
  nameKey: string;
  descKey: string;
  /** The skill its workers use; absent for rooms without workers. */
  skill?: SkillId;
  /** Workers per cell (bible: 2); 0 for Quarters and Storage Depot. */
  workersPerCell: number;
  minCells: number;
  maxCells: number;
  /** Tier 1 build cost in Alloys (tier 2 costs `UPGRADE_COST_MULT` times this). */
  cost: number;
  /** What it makes per cell per hour at full average staffing, by tier. */
  produces?: { resource: ResourceId | 'power'; perCellPerHour: PerTier };
  /** Beds per cell, by tier (Quarters). */
  bedsPerCell?: PerTier;
  /** Extra storage cap per cell for every stock resource but cryo, by tier (Storage Depot). */
  storagePerCell?: PerTier;
  /** Colony morale target bonus, by tier, while at least half staffed (Mess Hall). */
  moraleBonus?: PerTier;
  /** Draws `POWER_PER_CELL` per cell (Reactors and Storage Depots draw none). */
  drawsPower: boolean;
  /** Shutdown order on a power shortage: lower shuts first. Absent: never shut down. */
  shutdownOrder?: number;
  /** Placed at the start and cannot be built, moved, upgraded or demolished (Command Bunker). */
  fixed?: boolean;
}

export interface TraitDef {
  id: string;
  nameKey: string;
  descKey: string;
  /** A worker with this trait counts double in this room type (for example Born Farmer: hydroponics). */
  doublesIn?: RoomTypeId;
}

export interface Colonist {
  id: string;
  /** Name parts as string keys (`colonist.given.*`, `colonist.family.*`): names are never hard-coded. */
  givenKey: string;
  familyKey: string;
  age: number;
  /** Trait ids, exactly 3, all different. */
  traits: readonly string[];
  /** 1 to 10 each. */
  skills: Readonly<Record<SkillId, number>>;
  /** 0 to 100. */
  morale: number;
  /** Room id the colonist works in or builds; null when idle. */
  roomId: string | null;
  /** Building or upgrading `roomId` rather than working in it. */
  building: boolean;
  /** Auto-assign skips locked colonists. */
  locked: boolean;
  /** The Eden settlement the colonist lives in; null while aboard the Ember (M3b1). */
  settlementId: string | null;
}

export interface Construction {
  kind: 'build' | 'upgrade';
  /** Whole minutes of work left at normal speed (a fast builder removes 1.5 per minute). */
  remaining: number;
  builderId: string;
}

export interface Room {
  id: string;
  type: RoomTypeId;
  /** 0 is the surface row, 1..MAX_LAYERS are underground. */
  layer: number;
  /** Leftmost cell, 0..GRID_WIDTH-1. */
  x: number;
  cells: number;
  tier: Tier;
  /** Output waiting to be collected (resource of `produces`; never power). */
  tray: number;
  /** Present while being built or upgraded; a room under construction produces nothing. */
  construction?: Construction;
  /** Set by the simulation each step: false when shut down by a power shortage. */
  powered: boolean;
}

export interface DigJob {
  layer: number;
  remaining: number;
}

export type TerrainId = 'flats' | 'forest' | 'canyon' | 'mountains' | 'glass' | 'ash' | 'coast';
export type FeatureId =
  'ruin' | 'relay' | 'dampener' | 'vault' | 'uplink' | 'foundry' | 'stronghold';
export type ImprovementId =
  'farm' | 'mine' | 'habitat' | 'road' | 'landing_pad' | 'sensor_mast' | 'dig_site';

/** Terrain catalog entry: yields per hour when worked (`riverRations` is added on a river hex). */
export interface TerrainDef {
  id: TerrainId;
  nameKey: string;
  rations: number;
  alloys: number;
  data: number;
  riverRations: number;
}

/** Improvement catalog entry. */
export interface ImprovementDef {
  id: ImprovementId;
  nameKey: string;
  descKey: string;
  /** Alloys, paid from the ship's stores when the job starts. */
  cost: number;
  /** Whole minutes of work at normal speed. */
  minutes: number;
  /** Allowed terrains; absent: any terrain. */
  terrains?: readonly TerrainId[];
  /** Needs this feature on the hex (the Dig Site needs a ruin). */
  feature?: FeatureId;
  /** Any non-ash hex next to the settlement's centre (Habitat). */
  nextToCentre?: boolean;
  /** Colonists living in the settlement that crew it for it to work (absent: it needs no crew). */
  crew?: number;
  /** Extra yield per hour on a crewed hex. */
  yields?: Partial<Record<'rations' | 'alloys' | 'data', number>>;
  /** Housing added to the settlement (Habitat). */
  housing?: number;
  /** Reveals hexes within `SENSOR_MAST_SIGHT` (Sensor Mast). */
  reveals?: boolean;
}

/** One hex of Eden's map; `"q,r"` (axial) is its key everywhere. */
export interface EdenHex {
  q: number;
  r: number;
  terrain: TerrainId;
  river: boolean;
  feature?: FeatureId;
  revealed: boolean;
  improvement?: ImprovementId;
}

export interface SettlementJob {
  /** Hex key. */
  hex: string;
  improvement: ImprovementId;
  /** Whole minutes of work left at normal speed (fast builders remove 1.5 per minute). */
  remaining: number;
}

export interface Settlement {
  id: string;
  q: number;
  r: number;
  /** Server minute it was founded at. */
  foundedAt: number;
  /**
   * Held land: the centre, the 6 hexes around it, and every hex with a finished improvement that the
   * settlement is nearest to, in the order they were taken (so crews fill in a stable order).
   */
  held: string[];
  /** Auto-crew priority: the crewed improvement kinds, first served first (a permutation of the catalog's). */
  crewOrder: ImprovementId[];
  /** Resources made on Eden waiting for the shuttle (fractions allowed; capped per resource). */
  stockpile: Record<ResourceId, number>;
  job?: SettlementJob;
  hungry: boolean;
}

export interface ShuttleState {
  /** The server minute of the next scheduled run, as of the last run (runs happen at every multiple of 180). */
  nextRun: number;
  /** Colonist ids waiting in the Shuttle Bay to go down, oldest first. */
  down: string[];
  /** Where each queued colonist goes (colonist id to settlement id). */
  bound: Record<string, string>;
  /** Colonist ids on Eden waiting to come up. */
  up: string[];
}

export interface EdenState {
  /** All hexes, in a fixed order (by q, then r). */
  hexes: EdenHex[];
  /** Key of the landing hex. */
  landing: string;
  settlements: Settlement[];
  shuttle: ShuttleState;
}

export interface ColonyState {
  version: number;
  /** Seed for the colonist generator and any later rolls. */
  seed: number;
  rngState: number;
  /** The server minute the state is simulated up to. */
  minute: number;
  /** Server day index (UTC, `Math.floor(minute / 1440)`) of the last Cryo-stock gift. */
  lastCryoDay: number;
  resources: Record<ResourceId, number>;
  colonists: Colonist[];
  rooms: Room[];
  /** Underground layers open (2 at the start, up to MAX_LAYERS). */
  layersOpen: number;
  dig?: DigJob;
  hungry: boolean;
  /** Counter for new ids. */
  nextId: number;
  /** Eden's hex map, settlements and shuttle (M3b1). */
  eden: EdenState;
}

export interface PowerStatus {
  supply: number;
  demand: number;
  /** Room ids shut down to cover the shortage. */
  shutdown: string[];
}

export type ColonyAction =
  | {
      type: 'build';
      roomType: RoomTypeId;
      layer: number;
      x: number;
      cells: number;
      builderId: string;
    }
  | { type: 'upgrade'; roomId: string; builderId: string }
  | { type: 'move'; roomId: string; layer: number; x: number }
  | { type: 'demolish'; roomId: string }
  | { type: 'dig' }
  | { type: 'assign'; colonistId: string; roomId: string | null }
  | { type: 'autoAssign' }
  | { type: 'lock'; colonistId: string; locked: boolean }
  | { type: 'collect'; roomId: string }
  | { type: 'collectAll' }
  | { type: 'found'; q: number; r: number }
  | { type: 'crewOrder'; settlementId: string; order: ImprovementId[] }
  | { type: 'improve'; settlementId: string; hex: string; improvement: ImprovementId }
  | { type: 'sendDown'; colonistIds: string[]; settlementId: string }
  | { type: 'recall'; colonistIds: string[] }
  | { type: 'cancelShuttle'; colonistId: string };

/**
 * What happened, with the server minute it happened at: the colony report (M2e) is built from these.
 * Events that start a condition have a matching end event.
 */
export type ColonyEvent =
  | { type: 'tray_full'; minute: number; roomId: string }
  | { type: 'build_done'; minute: number; roomId: string }
  | { type: 'upgrade_done'; minute: number; roomId: string }
  | { type: 'dig_done'; minute: number; layer: number }
  | { type: 'power_shortage'; minute: number; roomIds: string[] }
  | { type: 'power_restored'; minute: number }
  | { type: 'hungry'; minute: number }
  | { type: 'fed'; minute: number }
  | { type: 'strike'; minute: number; colonistId: string }
  | { type: 'strike_end'; minute: number; colonistId: string }
  | { type: 'cryo_gift'; minute: number; amount: number }
  | { type: 'collected'; minute: number; roomId: string; resource: ResourceId; amount: number }
  | { type: 'eden_hungry'; minute: number; settlementId: string }
  | { type: 'eden_fed'; minute: number; settlementId: string }
  | {
      type: 'improve_done';
      minute: number;
      settlementId: string;
      hex: string;
      improvement: ImprovementId;
    }
  | {
      type: 'shuttle_run';
      minute: number;
      /** Whole units that reached the ship's stores, per resource. */
      delivered: Record<ResourceId, number>;
      /** Colonist ids landed on Eden / returned aboard. */
      down: string[];
      up: string[];
    };

export type ColonyErrorKey =
  | 'colony.error.unknown_room'
  | 'colony.error.unknown_colonist'
  | 'colony.error.cannot_afford'
  | 'colony.error.bad_cells'
  | 'colony.error.occupied'
  | 'colony.error.layer_closed'
  | 'colony.error.builder_busy'
  | 'colony.error.room_full'
  | 'colony.error.room_busy'
  | 'colony.error.not_empty'
  | 'colony.error.fixed'
  | 'colony.error.max_tier'
  | 'colony.error.no_workers'
  | 'colony.error.dig_busy'
  | 'colony.error.max_layers'
  | 'colony.error.nothing_to_collect'
  | 'colony.error.storage_full'
  | 'colony.error.eden_unknown_settlement'
  | 'colony.error.eden_bad_hex'
  | 'colony.error.eden_not_revealed'
  | 'colony.error.eden_first_landing'
  | 'colony.error.eden_hex_blocked'
  | 'colony.error.eden_too_close'
  | 'colony.error.eden_max_settlements'
  | 'colony.error.eden_outside_border'
  | 'colony.error.eden_aegis_zone'
  | 'colony.error.eden_bad_order'
  | 'colony.error.unknown_action'
  | 'colony.error.eden_improved'
  | 'colony.error.eden_terrain'
  | 'colony.error.eden_no_pop'
  | 'colony.error.eden_job_busy'
  | 'colony.error.eden_away'
  | 'colony.error.eden_queued'
  | 'colony.error.eden_not_on_eden'
  | 'colony.error.eden_not_queued';

export interface ColonyResult {
  ok: boolean;
  /** The new state (unchanged copy when !ok). Inputs are never mutated. */
  state: ColonyState;
  events: ColonyEvent[];
  error?: ColonyErrorKey;
}
