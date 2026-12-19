import type { RegionId } from '../../shared/colony/types';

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
