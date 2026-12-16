/**
 * Colony balance constants (bible: "M2 plan: colony prototype", colony rules table). First pass; tuned in
 * M2f. The rules read every number from here so a balance change is one edit.
 */
import type { ResourceId, RoomTypeId } from '../../shared/colony/types';

/**
 * v2 (M3b1): Eden's hex map, settlements and shuttle, and `settlementId` on every colonist.
 * v3 (M3b3): the territory board: settlements hold land (`held`) and a crew priority instead of a border radius
 * and worked hexes.
 * v4 (M3c): soldiers (`Colonist.soldier`), squads in the field (`missions`) and hex intel (`intel`). M3d (the Aegis)
 * and M3e (the vault: incidents, room integrity, `vault`) folded in with defaults for older saves, so it stays 4.
 */
export const COLONY_VERSION = 4;

/** Cells per layer and the deepest layer (0 is the surface row). */
export const GRID_WIDTH = 10;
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
export const START_RESOURCES: Readonly<Record<ResourceId, number>> = {
  rations: 300,
  alloys: 500,
  data: 100,
  cryo: 25,
};
/** Starting rooms: [type, layer, x, cells]. All tier 1 and complete; `createColony` staffs them with auto-assign. */
export const START_ROOMS: readonly (readonly [RoomTypeId, number, number, number])[] = [
  ['command_bunker', 0, 0, 3],
  ['quarters', 1, 0, 2],
  ['reactor', 1, 2, 1],
  ['hydroponics', 1, 3, 1],
];
