/**
 * Cover for the battlefield, built from the kit (see kit/gameKit.ts): half cover is the low stuff a
 * soldier crouches behind (sandbag walls, crate stacks, concrete block walls with planters, jersey
 * barriers and wrecked cars on the street); full cover is tall (cargo modules, prefab colony
 * buildings, a torn-open module with its interior showing, box trucks on the street); destructible
 * cover is a fuel-drum stack. Every builder returns a Group on the ground (y = 0) centred on a 1x1
 * tile. Heights follow iso.tileHeight via LEVEL_H: half ~0.5 level, full 1.2 to 1.4 levels.
 */
import { Group } from 'three';
import type { TileType } from '../../../shared/battle';
import type { MaterialLib } from '../materials';
import { kitDestructible, kitFull, kitHalf } from '../kit/gameKit';

export { tileHash, variantFor, VARIANTS } from '../shared';

/** `onRoad`: the tile's ground is asphalt, so cover is vehicles and barriers instead of buildings. */
export function buildCover(
  type: TileType,
  variant: number,
  m: MaterialLib,
  along: boolean,
  onRoad = false,
): Group {
  void m;
  const style = onRoad ? 'road' : 'other';
  if (type === 'half') return kitHalf(variant, style, along);
  if (type === 'full') return kitFull(variant, style, along);
  return kitDestructible(variant);
}
