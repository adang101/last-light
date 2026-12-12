import type { PlotDef } from '../../../shared/mapgen/types';
import { CANYON_FLOOR, DRY_WASH } from './canyon';
import { COUNTRY_ROAD, FIELD_GRID } from './farmland';
import { CITY_GRID } from './cityGrid';
import { MAIN_ROAD } from './mainRoad';
import { GLASS_CAUSEWAY, GLASS_RINGS } from './vael';

export const PLOTS: readonly PlotDef[] = [
  CITY_GRID,
  MAIN_ROAD,
  CANYON_FLOOR,
  DRY_WASH,
  COUNTRY_ROAD,
  FIELD_GRID,
  GLASS_RINGS,
  GLASS_CAUSEWAY,
];
export {
  CITY_GRID,
  MAIN_ROAD,
  CANYON_FLOOR,
  DRY_WASH,
  COUNTRY_ROAD,
  FIELD_GRID,
  GLASS_RINGS,
  GLASS_CAUSEWAY,
};
