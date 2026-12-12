import type { MapGenRegistry } from '../../shared/mapgen/generate';
import { MAPS } from '../maps';
import { BIOMES, OUTSKIRTS } from './biomes';
import { PARCELS } from './parcels';
import { CITY_GRID, MAIN_ROAD, PLOTS } from './plots';

export { BIOMES, OUTSKIRTS, PARCELS, PLOTS, CITY_GRID, MAIN_ROAD };

/** The layout content registries, ready to pass as `deps.registry` to `generateMap`. */
export const MAPGEN_REGISTRY: MapGenRegistry = {
  biomes: BIOMES,
  plots: PLOTS,
  parcels: PARCELS,
  maps: MAPS,
};
