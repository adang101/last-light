/** Eden terrain catalog (bible: "Eden: the hex frontier", terrain table). Yields are per hour when worked. */
import type { FeatureId, TerrainDef, TerrainId } from '../../shared/colony/types';

export const TERRAINS: readonly TerrainDef[] = [
  { id: 'flats', nameKey: 'eden.terrain.flats', rations: 30, alloys: 0, data: 0, riverRations: 10 },
  {
    id: 'forest',
    nameKey: 'eden.terrain.forest',
    rations: 15,
    alloys: 10,
    data: 5,
    riverRations: 0,
  },
  {
    id: 'canyon',
    nameKey: 'eden.terrain.canyon',
    rations: 0,
    alloys: 25,
    data: 0,
    riverRations: 0,
  },
  {
    id: 'mountains',
    nameKey: 'eden.terrain.mountains',
    rations: 0,
    alloys: 35,
    data: 0,
    riverRations: 0,
  },
  { id: 'glass', nameKey: 'eden.terrain.glass', rations: 0, alloys: 10, data: 10, riverRations: 0 },
  { id: 'ash', nameKey: 'eden.terrain.ash', rations: 0, alloys: 0, data: 0, riverRations: 0 },
  { id: 'coast', nameKey: 'eden.terrain.coast', rations: 20, alloys: 5, data: 0, riverRations: 0 },
];

export const TERRAIN_IDS: readonly TerrainId[] = TERRAINS.map((t) => t.id);

export function getTerrainDef(id: TerrainId): TerrainDef {
  const def = TERRAINS.find((t) => t.id === id);
  if (!def) throw new Error(`unknown terrain ${id}`);
  return def;
}

/** Map features (Aegis nodes and structures, and ruins). Only ruins can be worked, once they have a Dig Site. */
export const FEATURE_IDS: readonly FeatureId[] = [
  'ruin',
  'relay',
  'dampener',
  'vault',
  'uplink',
  'foundry',
  'stronghold',
  'pylon',
  'probe',
];

export const featureNameKey = (id: string): string => `eden.feature.${id}`;
