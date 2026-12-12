import type { BiomeDef } from '../../shared/mapgen/types';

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

export const BIOMES: readonly BiomeDef[] = [OUTSKIRTS];
