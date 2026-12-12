/**
 * Walk-in buildings: art-only metadata on top of the ordinary tile types (the engine rules never read it).
 * A building is a rectangle. Its perimeter tiles are walls (full cover), windows (half cover) or doorways
 * (open); inside, full-cover tiles are inner walls (rooms, corridors and doorway gaps in them), half-cover
 * tiles are crates and everything else is open floor. The renderer draws a separate
 * roof layer per building and cuts it away while a squad unit, the hovered tile or the selected tile is inside.
 */
import type { BuildingDef, Pos, TileType } from './types';

export type BuildingRole = 'wall' | 'window' | 'door' | 'inner' | 'floor' | 'crate';

/** Index of the building whose footprint contains the tile, or -1. */
export function buildingIndexAt(buildings: readonly BuildingDef[], x: number, y: number): number {
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i] as BuildingDef;
    if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return i;
  }
  return -1;
}

/** What a tile of a building is, from its position in the footprint and its tile type. */
export function buildingRole(b: BuildingDef, tile: TileType, x: number, y: number): BuildingRole {
  const edge = x === b.x || x === b.x + b.w - 1 || y === b.y || y === b.y + b.h - 1;
  const solid = tile === 'full' || tile === 'half' || tile === 'destructible';
  if (edge)
    return tile === 'full' || tile === 'destructible'
      ? 'wall'
      : tile === 'half'
        ? 'window'
        : 'door';
  if (tile === 'full') return 'inner';
  return solid ? 'crate' : 'floor';
}

/** Role of every tile (null outside any building), for the art bake. */
export function buildingRoles(
  tiles: readonly (readonly TileType[])[],
  buildings: readonly BuildingDef[],
): (BuildingRole | null)[][] {
  return tiles.map((row, y) =>
    row.map((tile, x) => {
      const i = buildingIndexAt(buildings, x, y);
      return i < 0 ? null : buildingRole(buildings[i] as BuildingDef, tile, x, y);
    }),
  );
}

/** Which of the four neighbours (bit 1 = -y, 2 = +x, 4 = +y, 8 = -x) lie in the same building. */
export function buildingNeighbourMask(
  buildings: readonly BuildingDef[],
  x: number,
  y: number,
): number {
  const i = buildingIndexAt(buildings, x, y);
  if (i < 0) return 0;
  let m = 0;
  if (buildingIndexAt(buildings, x, y - 1) === i) m |= 1;
  if (buildingIndexAt(buildings, x + 1, y) === i) m |= 2;
  if (buildingIndexAt(buildings, x, y + 1) === i) m |= 4;
  if (buildingIndexAt(buildings, x - 1, y) === i) m |= 8;
  return m;
}

/**
 * Per building: true when its roof should be cut away, because any of the given tiles (squad units,
 * the hovered tile, the selected tile) lies in its footprint.
 */
export function roofsCutAway(
  buildings: readonly BuildingDef[],
  tiles: readonly (Pos | null | undefined)[],
): boolean[] {
  const out = buildings.map(() => false);
  for (const t of tiles) {
    if (!t) continue;
    const i = buildingIndexAt(buildings, t.x, t.y);
    if (i >= 0) out[i] = true;
  }
  return out;
}

/** Roof opacity target and tween: faint outline while cut away, solid otherwise. */
export const ROOF_FAINT = 0.15;
export function roofAlphaTarget(cut: boolean): number {
  return cut ? ROOF_FAINT : 1;
}
/** Move `alpha` toward its target over ~`ms` milliseconds; snaps when motion is reduced. */
export function stepRoofAlpha(
  alpha: number,
  target: number,
  dtMs: number,
  reduceMotion: boolean,
  ms = 220,
): number {
  if (reduceMotion || dtMs >= ms) return target;
  const step = ((1 - ROOF_FAINT) * Math.max(0, dtMs)) / ms;
  return alpha < target ? Math.min(target, alpha + step) : Math.max(target, alpha - step);
}
