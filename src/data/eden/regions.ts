import type { FeatureId, RegionId, TerrainId } from '../../shared/colony/types';

/**
 * The regions of Eden (bible: "Regions of Eden", M4c): every hex and every Vigil names one. Act I has one, Ashfall
 * Canyon; the board grows into the others in M4f (their hexes are added by a migration then).
 */
export interface RegionDef {
  id: RegionId;
  nameKey: string;
}

export const REGIONS: readonly RegionDef[] = [
  { id: 'ashfall_canyon', nameKey: 'eden.region.ashfall_canyon' },
  { id: 'silverrun_basin', nameKey: 'eden.region.silverrun_basin' },
  { id: 'glass_flats', nameKey: 'eden.region.glass_flats' },
];

/** The region every hex of the Act I board belongs to, and the one the Landfall Base stands in. */
export const START_REGION: RegionId = 'ashfall_canyon';

/** The region each Vigil hangs over: `v1` over Ashfall Canyon (the prologue's), `v2` over Silverrun Basin (Act II). */
export const VIGIL_REGIONS: Readonly<Record<string, RegionId>> = {
  v1: 'ashfall_canyon',
  v2: 'silverrun_basin',
};

export const vigilRegion = (id: string): RegionId => VIGIL_REGIONS[id] ?? START_REGION;
export const regionName = (id: RegionId): string => `eden.region.${id}`;

// ---- the Act II board (M4f) ------------------------------------------------------------------------------------------

/** One feature of a region recipe: how many, and where they may stand. */
export interface FeatureRule {
  feature: FeatureId;
  count: number;
  /** Hexes from the Landfall hex, both ends included. */
  from: number;
  to: number;
  /** A pylon stands this many hexes from its region's Foundry, so that it extends the Foundry's zone. */
  byFoundry?: readonly [number, number];
}

export interface RegionRecipe {
  region: RegionId;
  /** Terrain of the hexes off the river; with the river's hexes they add up to 37. */
  terrain: readonly (readonly [TerrainId, number])[];
  /** A straight run of river flats through the middle of the region. */
  river: boolean;
  /** Placed in this order (the Foundry before the pylons that lean on it). */
  features: readonly FeatureRule[];
}

/** The two Act II regions are hexagons of this radius (37 hexes), beside Ashfall Canyon. */
export const REGION_RADIUS = 3;
/**
 * The Aegis's works stand on each region's far side, so that no zone of theirs reaches Ashfall and the near side
 * of a region is free to settle.
 */
export const SILVERRUN: RegionRecipe = {
  region: 'silverrun_basin',
  river: true,
  terrain: [
    ['flats', 13],
    ['forest', 11],
    ['canyon', 6],
  ],
  features: [
    { feature: 'foundry', count: 1, from: 8, to: 10 },
    { feature: 'pylon', count: 2, from: 7, to: 10, byFoundry: [2, 3] },
    { feature: 'stronghold', count: 1, from: 7, to: 10 },
    { feature: 'uplink', count: 1, from: 7, to: 10 },
    { feature: 'dampener', count: 1, from: 6, to: 7 },
    { feature: 'relay', count: 1, from: 6, to: 8 },
    { feature: 'ruin', count: 2, from: 5, to: 10 },
  ],
};

export const GLASS_FLATS: RegionRecipe = {
  region: 'glass_flats',
  river: false,
  terrain: [
    ['glass', 22],
    ['ash', 8],
    ['mountains', 7],
  ],
  features: [
    { feature: 'foundry', count: 1, from: 8, to: 10 },
    { feature: 'pylon', count: 1, from: 7, to: 10, byFoundry: [2, 3] },
    { feature: 'stronghold', count: 1, from: 7, to: 10 },
    { feature: 'probe', count: 1, from: 7, to: 10 },
    { feature: 'vault', count: 1, from: 6, to: 9 },
    { feature: 'ruin', count: 3, from: 5, to: 10 },
  ],
};

/** The Canyon rim: six more hexes of Ashfall Canyon, one of them holding `v1`'s Uplink (on its outer edge). */
export const RIM_TERRAIN: readonly (readonly [TerrainId, number])[] = [
  ['canyon', 3],
  ['mountains', 3],
];
export const RIM_HEXES = 6;
