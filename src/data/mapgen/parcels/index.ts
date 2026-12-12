import type { ParcelDef } from '../../../shared/mapgen/types';
import * as buildings from './buildings';
import * as open from './open';
import * as special from './special';

export const PARCELS: readonly ParcelDef[] = [
  ...Object.values(buildings),
  ...Object.values(open),
  ...Object.values(special),
];
