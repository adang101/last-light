import type { BiomeDef, ParcelKind } from '../../shared/mapgen/types';

/** Kind weights with every kind present (unused kinds weigh nothing). */
function weights(w: Partial<Record<ParcelKind, number>>): Record<ParcelKind, number> {
  return {
    building: 0,
    yard: 0,
    plaza: 0,
    carpark: 0,
    ruin: 0,
    graveyard: 0,
    park: 0,
    vael: 0,
    wilds: 0,
    lz: 0,
    ...w,
  };
}

/** Colony outskirts / ruined town: the setting of the hand-made M1 skirmish. */
export const OUTSKIRTS: BiomeDef = {
  id: 'outskirts',
  nameKey: 'biome.outskirts.name',
  plots: ['city_grid', 'main_road'],
  parcelWeights: {
    building: 10,
    yard: 3,
    plaza: 1,
    carpark: 2,
    ruin: 2.5,
    graveyard: 1,
    park: 1.5,
    vael: 1.2,
    wilds: 0.6,
    lz: 1,
  },
  fallbackMapId: 'm1_skirmish',
  defaultMood: 'day',
};

/**
 * Ashfall Canyon (Act I): a winding canyon floor with side pockets, or a dry wash between two mesas.
 * The fallback is the M1 skirmish until a hand-made canyon map exists.
 */
export const CANYON: BiomeDef = {
  id: 'canyon',
  nameKey: 'biome.canyon.name',
  plots: ['canyon_floor', 'dry_wash'],
  parcelWeights: weights({ wilds: 10, yard: 4, lz: 1 }),
  fallbackMapId: 'm1_skirmish',
  defaultMood: 'dusk',
};

/**
 * Silverrun Basin (Act II): a country road with farmsteads, or a field grid cut by an irrigation channel.
 * The fallback is the M1 skirmish until a hand-made farmland map exists.
 */
export const FARMLAND: BiomeDef = {
  id: 'farmland',
  nameKey: 'biome.farmland.name',
  plots: ['country_road', 'field_grid'],
  parcelWeights: weights({ building: 3, yard: 3, park: 1.5, wilds: 5, lz: 1 }),
  fallbackMapId: 'm1_skirmish',
  defaultMood: 'day',
};

/**
 * The Glass Flats (Act II): concentric rings round a central Vael node, or a causeway between pylon fields.
 * The fallback is the M1 skirmish until a hand-made Vael site map exists.
 */
export const VAEL_SITE: BiomeDef = {
  id: 'vael_site',
  nameKey: 'biome.vael_site.name',
  plots: ['glass_rings', 'glass_causeway'],
  parcelWeights: weights({ vael: 10, yard: 3, lz: 1 }),
  fallbackMapId: 'm1_skirmish',
  defaultMood: 'night',
  // Vast open glass between the monolith rows is part of the site's identity: allow it to be mostly open.
  openShareBand: [0.45, 0.92],
};

export const BIOMES: readonly BiomeDef[] = [OUTSKIRTS, CANYON, FARMLAND, VAEL_SITE];
