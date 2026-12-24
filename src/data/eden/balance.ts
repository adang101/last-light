import type { FeatureId, TerrainId } from '../../shared/colony/types';

/**
 * Eden balance constants (bible: "Eden: the territory board" and "The shuttle run", slice M3b1). The Eden rules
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
/** A settlement's centre reveals the hexes within this distance; other held land within HELD; a finished Sensor Mast within MAST. */
export const SETTLEMENT_SIGHT = 2;
export const HELD_SIGHT = 1;
export const SENSOR_MAST_SIGHT = 3;
/** A settlement holds its centre and the hexes within this distance of it from the day it is founded. */
export const HELD_RING_RADIUS = 1;
/** Aegis zones: hexes this close to a Foundry take no building and no founding. */
export const AEGIS_ZONE_RADIUS = 2;
/** An Aegis pylon (M4e) extends its Foundry's zone by this many hexes around itself; one that stands further than `AEGIS_ZONE_RADIUS + PYLON_ZONE_REACH` from every Foundry has no zone to extend. */
export const PYLON_ZONE_EXTENSION = 1;
export const PYLON_ZONE_REACH = 1;

/** Settlements: up to 3 in Act I and 6 from Act II (M4f). */
export const MAX_SETTLEMENTS = 3;
export const MAX_SETTLEMENTS_ACT_TWO = 6;
export const SETTLEMENT_MIN_DISTANCE = 3;
export const FOUND_COST_ALLOYS = 300;
/** Founding with the Settler Charter researched (M4f). */
export const FOUND_COST_CHARTER = 200;
/** Ash Restoration (M4f): an ash hex becomes grassland. */
export const RESTORE_COST_ALLOYS = 300;
export const RESTORE_MINUTES = 24 * 60;
/** Colonists living in a settlement that crew one Farm, Mine or Dig Site. */
export const CREW_SIZE = 2;
/**
 * While the Ember holds fewer hours of its own Rations upkeep than this, every settlement crews its Farms first
 * whatever its priority says (the settlement being Hungry does the same).
 */
export const EMBER_RATIONS_ALARM_HOURS = 6;
export const HOUSING_BASE = 12;
/** The base once the Settler Charter is researched. */
export const HOUSING_BASE_CHARTER = 18;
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
/** The second shuttle (M4f) flies this many minutes after the first, so a run leaves every 90. */
export const SECOND_SHUTTLE_OFFSET = 90;
/** What one run carries of each surface resource, by Shuttle Bay tier, from Act II (M4f; Act I has no cap). */
export const SHUTTLE_CARRY_CAP: readonly [number, number, number] = [300, 800, 2000];
