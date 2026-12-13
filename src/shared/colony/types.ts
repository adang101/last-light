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
  | { type: 'collectAll' };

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
  | { type: 'collected'; minute: number; roomId: string; resource: ResourceId; amount: number };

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
  | 'colony.error.storage_full';

export interface ColonyResult {
  ok: boolean;
  /** The new state (unchanged copy when !ok). Inputs are never mutated. */
  state: ColonyState;
  events: ColonyEvent[];
  error?: ColonyErrorKey;
}
