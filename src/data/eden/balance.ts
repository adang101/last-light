import type { FeatureId, TerrainId } from '../../shared/colony/types';

/**
 * Eden balance constants (bible: "Eden: the hex frontier" and "The shuttle run", slice M3b1). The Eden rules
 * read every number from here (or from the terrain and improvement catalogs) so a balance change is one edit.
 * Rates are per hour; a simulation step covers STEP_MINUTES, so they are divided by 60.
 */

/** The map: a hex-shaped region of this radius plus `MAP_EXTRA_HEXES` hexes on one edge ("Ashfall Canyon"). */
export const MAP_RADIUS = 3;
export const MAP_EXTRA_HEXES = 3;
/** Mixed into `state.seed` so Eden's generator never shares a stream with the colonist roller. */
export const EDEN_SEED_SALT = 0x0eded1e5;

/** Terrain counts among the 35 hexes that are not the landing hex or the four river flats (sum 35). */
export const TERRAIN_MIX: readonly (readonly [TerrainId, number])[] = [
  ['canyon', 18],
  ['mountains', 6],
  ['forest', 4],
  ['glass', 4],
  ['ash', 3],
];
/** River flats on each side of the landing hex along the river (the river itself is 7 hexes long). */
export const RIVER_FLATS_PER_SIDE = 2;

/** Features: how many of each, and the distance from the landing hex they may sit at. */
export const FEATURE_MIN_DISTANCE = 2;
export const FEATURE_COUNTS: readonly (readonly [FeatureId, number])[] = [
  ['foundry', 1],
  ['stronghold', 1],
  ['relay', 1],
  ['dampener', 1],
  ['ruin', 2],
];
/** These features sit exactly this far from the landing hex. */
export const FAR_FEATURES: readonly FeatureId[] = ['foundry', 'stronghold'];
export const FAR_FEATURE_DISTANCE = 3;

/** Fog: hexes this close to the landing hex start revealed. */
export const START_REVEAL_RADIUS = 1;
/** A settlement reveals hexes within its border radius plus this; a finished Sensor Mast reveals within MAST. */
export const SETTLEMENT_SIGHT_BONUS = 1;
export const SENSOR_MAST_SIGHT = 3;

/** Settlements. */
export const MAX_SETTLEMENTS = 3;
export const SETTLEMENT_MIN_DISTANCE = 3;
export const FOUND_COST_ALLOYS = 300;
/** Border radius by population and age (minutes); a border never shrinks. */
export const BORDER_STEPS: readonly { radius: 2 | 3; minPop: number; minAgeMinutes: number }[] = [
  { radius: 2, minPop: 6, minAgeMinutes: 24 * 60 },
  { radius: 3, minPop: 12, minAgeMinutes: 72 * 60 },
];
/** One worked hex per this many colonists living in the settlement. */
export const COLONISTS_PER_WORKED_HEX = 2;
export const HOUSING_BASE = 12;
export const HOUSING_MAX = 30;
export const STOCKPILE_CAP = 600;
export const EDEN_RATIONS_PER_COLONIST_HOUR = 1;

/** Improvements: a colonist with Engineering at least this builds at `IMPROVE_FAST_SPEED`. */
export const IMPROVE_FAST_SKILL = 7;
export const IMPROVE_FAST_SPEED = 1.5;

/** A run leaves each settlement this many hours of its own Rations upkeep (pop x hours x rate) and ships the rest. */
export const SHUTTLE_RESERVE_HOURS = 6;

/** The shuttle flies at every server minute divisible by this. */
export const SHUTTLE_PERIOD_MINUTES = 180;
