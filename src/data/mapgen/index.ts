import type { MapGenRegistry } from '../../shared/mapgen/generate';
import { MAPS } from '../maps';
import { BIOMES, CANYON, FARMLAND, OUTSKIRTS, VAEL_SITE } from './biomes';
import { PARCELS } from './parcels';
import {
  CANYON_FLOOR,
  CITY_GRID,
  COUNTRY_ROAD,
  DRY_WASH,
  FIELD_GRID,
  GLASS_CAUSEWAY,
  GLASS_RINGS,
  MAIN_ROAD,
  PLOTS,
} from './plots';

export {
  BIOMES,
  OUTSKIRTS,
  CANYON,
  FARMLAND,
  VAEL_SITE,
  PARCELS,
  PLOTS,
  CITY_GRID,
  MAIN_ROAD,
  CANYON_FLOOR,
  DRY_WASH,
  COUNTRY_ROAD,
  FIELD_GRID,
  GLASS_RINGS,
  GLASS_CAUSEWAY,
};

/** The layout content registries, ready to pass as `deps.registry` to `generateMap`. */
export const MAPGEN_REGISTRY: MapGenRegistry = {
  biomes: BIOMES,
  plots: PLOTS,
  parcels: PARCELS,
  maps: MAPS,
};
