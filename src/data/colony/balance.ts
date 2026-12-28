/**
 * Colony balance constants (bible: "M2 plan: colony prototype", colony rules table). First pass; tuned in
 * M2f. The rules read every number from here so a balance change is one edit.
 */
import type { RoomTypeId, Stock } from '../../shared/colony/types';

/**
 * v2 (M3b1): Eden's hex map, settlements and shuttle, and `settlementId` on every colonist.
 * v3 (M3b3): the territory board: settlements hold land (`held`) and a crew priority instead of a border radius
 * and worked hexes.
 * v4 (M3c): soldiers (`Colonist.soldier`), squads in the field (`missions`) and hex intel (`intel`). M3d (the Aegis)
 * and M3e (the vault: incidents, room integrity, `vault`) folded in with defaults for older saves, so it stays 4.
 * v5 (M4a): Precursor salvage in the stores, the research state, tier 3 rooms, and officer trust as a 0 to 100 meter
 * (the v4 counters become 50 plus 5 each).
 * v6 (M4b): the shared armory, crafting queues, squad presets and the hull rooms' tiers (`military`); soldiers' picks,
 * fatigue and gear are optional fields, so a v5 save needs only the empty military state.
 * v7 (M4c): regions and the vault's Memorial Wall, Covering fire and arming.
 * v8 (M4j): the lost wing (`kindlings`) and the shuttle's pilot slot; a story colony gets its Kindlings from its seed.
 * v9 (M4d): the Signal (`signal`, from Act II), the production priorities, tight-beam and go-quiet marks. A colony already
 * in Act II gets its Signal on load, with the grace day served and Detection at 0.
 * v10 (M4e): the ground war (`ground`).
 * v11 (M4f): Eden grows. A colony in Act II gets the Silverrun Basin, the Glass Flats and the Canyon rim added to its
 * board, its Act II wrecks and pods placed on them, and the Rec Deck and Precursor Vault open for building. Act I
 * colonies get them when Act II begins.
 * v12 (M4g): Act II's story (`campaign.act2`, its sites and the convoy). A story colony already in Act II gets it on
 * load, at chapter 5.
 */
export const COLONY_VERSION = 17;

/** The rooms Act II opens for building besides the ground war's (M4f): their `RoomDef.gate`s. */
export const EDEN_ACT_TWO_ROOMS: readonly string[] = ['rec_deck', 'precursor_vault_room'];

/** The rooms Act II opens for building besides the Dampener Core (M4e): their `RoomDef.gate`s. */
export const GROUND_WAR_ROOMS: readonly string[] = ['drop_bay', 'weapons_deck', 'hangar'];

/** The deepest deck (0 is the hull ring at the top). Columns, sections and the gun are in `shipGrid.ts`. */
export const MAX_LAYERS = 6;
export const START_LAYERS_OPEN = 2;

/** Simulation step and the most offline time simulated in one go (7 days). */
export const STEP_MINUTES = 1;
export const MAX_OFFLINE_MINUTES = 7 * 24 * 60;

/** A worker contributes skill / SKILL_NORM (an average 5 counts as 1); a matching trait doubles it. */
export const SKILL_NORM = 5;
export const TRAIT_MULT = 2;
export const SKILL_MIN = 1;
export const SKILL_MAX = 10;

/** Merged rooms: +10% output per cell beyond the first. */
export const MERGE_BONUS_PER_CELL = 0.1;

/** A producing room's tray holds this many hours of its current output. */
export const TRAY_HOURS = 3;

/** Base cap of every stock resource but cryo; Storage Depots add to it. */
export const BASE_STORAGE_CAP = 1000;
export const CRYO_CAP = 500;
/** Precursor salvage (M4a): the ship holds at most this much, whatever its Storage Depots. */
export const SALVAGE_CAP = 300;

/** Tier 3 rooms (M4a): 6 times the base cost per cell plus a flat 20 Precursor salvage, 8 hours of work. */
export const TIER3_COST_MULT = 6;
export const TIER3_SALVAGE = 20;
export const TIER3_MINUTES = 8 * 60;

/** Where salvage comes from (bible: M4 numbers). Mission loot is in `data/missions/balance.ts`. */
export const DIG_SITE_SALVAGE_CHANCE = 20; // percent, each hour a crewed Dig Site works
export const DIG_SITE_SALVAGE = 5;
export const VAULT_SALVAGE_PER_HOUR = 10; // a captured Fabrication vault (a held hex with a `vault` feature)
export const TURRET_SALVAGE = 5; // a downed drone, for the shuttle's Tail turret
export const BOARDING_SALVAGE = 5; // a defeated boarding party (M4c triggers it)

/** Power demand per drawing room cell per hour; rooms below layer DEEP_LAYER draw +1 per cell. */
export const POWER_PER_CELL = 3;
export const DEEP_LAYER = 2;
export const DEEP_EXTRA_POWER = 1;

/** Upkeep and morale. */
export const RATIONS_PER_COLONIST_HOUR = 1;
export const MORALE_MAX = 100;
export const MORALE_START = 60;
export const MORALE_DRIFT_PER_HOUR = 5;
export const MORALE_TARGET_BASE = 50;
export const MORALE_FED = 10;
export const MORALE_BED = 10;
export const MORALE_HUNGRY = -25;
export const MORALE_NO_BED = -15;
/** Below LOW the worker counts LOW_FACTOR; below STRIKE they do not work at all. */
export const MORALE_LOW = 40;
export const MORALE_LOW_FACTOR = 0.75;
export const MORALE_STRIKE = 15;

/** Construction minutes by room width; fast builders (Engineering >= FAST_BUILDER_SKILL) work 1.5x. */
export const BUILD_MINUTES_BY_CELLS: readonly [number, number, number] = [5, 15, 30];
export const UPGRADE_MINUTES = 120;
export const UPGRADE_COST_MULT = 2.5;
export const FAST_BUILDER_SKILL = 7;
export const FAST_BUILDER_SPEED = 1.5;
export const DEMOLISH_REFUND = 0.5;

/** Digging layer n costs DIG_COST_PER_LAYER * n Alloys and DIG_MINUTES_PER_LAYER * n minutes. */
export const DIG_COST_PER_LAYER = 200;
export const DIG_MINUTES_PER_LAYER = 30;

/** Cryo-stock gift at the first sync of each UTC server day. */
export const CRYO_PER_DAY = 5;

/** The starting colony. */
export const START_COLONISTS = 20;
export const START_RESOURCES: Readonly<Stock> = {
  rations: 300,
  alloys: 500,
  data: 100,
  cryo: 25,
  salvage: 0,
};
/** Starting rooms: [type, layer, x, cells]. All tier 1 and complete; `createColony` staffs them with auto-assign. */
export const START_ROOMS: readonly (readonly [RoomTypeId, number, number, number])[] = [
  ['command_bunker', 0, 0, 3],
  ['quarters', 1, 0, 2],
  ['reactor', 1, 2, 1],
  ['hydroponics', 1, 3, 1],
];
