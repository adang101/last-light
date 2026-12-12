/**
 * Cover for the battlefield, built from the kit (see kit/gameKit.ts): half cover is the low stuff a
 * soldier crouches behind (sandbag walls, crate stacks, concrete block walls with planters, jersey
 * barriers and wrecked cars on the street); full cover is tall (cargo modules, prefab colony
 * buildings, a torn-open module with its interior showing, box trucks on the street); destructible
 * cover is a fuel-drum stack. Every builder returns a Group on the ground (y = 0) centred on a 1x1
 * tile. World scale: a tile is 2 m (KS = 0.5 units per metre), half cover is ~1 m (0.5 tile), full cover 1.2+ tiles,
 * a walk-in storey 1.6 tiles.
 */
import { Group } from 'three';
import type { TileType } from '../../../shared/battle';
import type { MaterialLib } from '../materials';
import type { ArtBiome } from '../shared';
import { biomeCover } from '../kit/biomeKit';
import {
  kitBuildingCrate,
  kitBuildingRoof,
  kitBuildingWall,
  kitCoverObject,
  kitInnerWall,
  kitDestructible,
  kitFull,
  kitHalf,
} from '../kit/gameKit';

export { tileHash, variantFor, VARIANTS } from '../shared';

/** `onRoad`: the tile's ground is asphalt, so cover is vehicles and barriers instead of buildings. */
export function buildCover(
  type: TileType,
  variant: number,
  m: MaterialLib,
  along: boolean,
  onRoad = false,
  /** Walk-in building piece (see art3d/shared.ts buildingTag / roofTag); '' for ordinary cover. */
  tag = '',
  biome: ArtBiome = 'outskirts',
): Group {
  void m;
  const mask = Number.parseInt(tag.slice(1), 10) || 0;
  if (tag.startsWith('w')) return kitBuildingWall(mask, false, biome);
  if (tag.startsWith('n')) return kitBuildingWall(mask, true, biome);
  if (tag.startsWith('i')) return kitInnerWall(mask, biome);
  const themed = biomeCover(biome, tag);
  if (themed) return themed;
  if (tag === 'c') return kitBuildingCrate(variant);
  if (tag.startsWith('o')) return kitCoverObject(mask, tag.endsWith('a'));
  if (tag.startsWith('r')) {
    const detail = Number.parseInt(/k(\d)/.exec(tag)?.[1] ?? '0', 10);
    return kitBuildingRoof(mask, tag.includes('d'), detail, biome);
  }
  const style = onRoad ? 'road' : 'other';
  if (type === 'half') return kitHalf(variant, style, along);
  if (type === 'full') return kitFull(variant, style, along);
  return kitDestructible(variant);
}
