import type { ParcelDef } from '../../../shared/mapgen/types';
import * as buildings from './buildings';
import { CANYON_PARCELS } from './canyon';
import { CRASH_SITES } from './crashsite';
import { FARMLAND_PARCELS } from './farmland';
import { RESCUE_PENS, SABOTAGE_CORES } from './groundwar';
import * as open from './open';
import * as special from './special';
import { VAEL_PARCELS } from './vael';

export const PARCELS: readonly ParcelDef[] = [
  ...Object.values(buildings),
  ...Object.values(open),
  ...Object.values(special),
  ...CANYON_PARCELS,
  ...FARMLAND_PARCELS,
  ...VAEL_PARCELS,
  ...CRASH_SITES,
  ...SABOTAGE_CORES,
  ...RESCUE_PENS,
];
