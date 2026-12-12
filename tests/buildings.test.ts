import { describe, expect, it } from 'vitest';
import {
  ROOF_FAINT,
  buildingIndexAt,
  buildingRole,
  buildingRoles,
  roofAlphaTarget,
  roofsCutAway,
  stepRoofAlpha,
  type BuildingDef,
  type Pos,
  type TileType,
} from '../src/shared/battle';
import { M1_SKIRMISH } from '../src/data/maps';
import { parseMap } from '../src/shared/battle';
import { buildingMask, buildingTag, resolveSurfaces, roofTag } from '../src/game/art3d/shared';

const A: BuildingDef = { x: 1, y: 9, w: 4, h: 5 };
const B: BuildingDef = { x: 8, y: 9, w: 4, h: 5 };

describe('walk-in building roofs', () => {
  it('finds the building a tile is in', () => {
    expect(buildingIndexAt([A, B], 2, 10)).toBe(0);
    expect(buildingIndexAt([A, B], 11, 13)).toBe(1);
    expect(buildingIndexAt([A, B], 5, 10)).toBe(-1);
    expect(buildingIndexAt([A, B], 1, 14)).toBe(-1);
  });

  it('cuts a roof away for a squad unit, the hovered or the selected tile inside', () => {
    expect(roofsCutAway([A, B], [])).toEqual([false, false]);
    expect(roofsCutAway([A, B], [{ x: 3, y: 11 }])).toEqual([true, false]);
    expect(roofsCutAway([A, B], [null, { x: 9, y: 10 }, undefined])).toEqual([false, true]);
    expect(
      roofsCutAway(
        [A, B],
        [
          { x: 4, y: 11 },
          { x: 10, y: 13 },
        ],
      ),
    ).toEqual([true, true]);
    // Just outside the walls: roof stays.
    expect(
      roofsCutAway(
        [A, B],
        [
          { x: 0, y: 9 },
          { x: 5, y: 11 },
          { x: 8, y: 14 },
        ],
      ),
    ).toEqual([false, false]);
  });

  it('fades to a faint outline and back, or snaps when motion is reduced', () => {
    expect(roofAlphaTarget(true)).toBe(ROOF_FAINT);
    expect(roofAlphaTarget(false)).toBe(1);
    const mid = stepRoofAlpha(1, ROOF_FAINT, 110, false);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(ROOF_FAINT);
    expect(stepRoofAlpha(mid, ROOF_FAINT, 500, false)).toBe(ROOF_FAINT);
    expect(stepRoofAlpha(ROOF_FAINT, 1, 50, false)).toBeGreaterThan(ROOF_FAINT);
    expect(stepRoofAlpha(1, ROOF_FAINT, 16, true)).toBe(ROOF_FAINT);
    expect(stepRoofAlpha(ROOF_FAINT, 1, 16, true)).toBe(1);
  });

  it('classifies perimeter and interior tiles from the ordinary tile types', () => {
    expect(buildingRole(A, 'full', 1, 9)).toBe('wall');
    expect(buildingRole(A, 'half', 3, 9)).toBe('window');
    expect(buildingRole(A, 'open', 4, 11)).toBe('door');
    expect(buildingRole(A, 'open', 2, 10)).toBe('floor');
    expect(buildingRole(A, 'half', 3, 12)).toBe('crate');
  });

  it('classifies a full-cover tile strictly inside the footprint as an inner wall', () => {
    expect(buildingRole(A, 'full', 3, 11)).toBe('inner');
    expect(buildingRole(A, 'full', 1, 11)).toBe('wall');
    expect(buildingRole(A, 'half', 3, 11)).toBe('crate');
    expect(buildingRole(A, 'open', 3, 11)).toBe('floor');
  });

  it('describes the M1 walk-in buildings and keeps their tiles valid', () => {
    const buildings = M1_SKIRMISH.buildings ?? [];
    expect(buildings.length).toBeGreaterThanOrEqual(4);
    expect(buildings.length).toBeLessThanOrEqual(6);
    const grid = parseMap(M1_SKIRMISH);
    const tiles = grid.tiles as TileType[][];
    const roles = buildingRoles(tiles, buildings);
    const surf = resolveSurfaces(tiles, M1_SKIRMISH.surfaces, roles);
    for (const b of buildings) {
      // World scale: at least 8 x 8 tiles.
      expect(b.w).toBeGreaterThanOrEqual(8);
      expect(b.h).toBeGreaterThanOrEqual(8);
      const count: Record<string, number> = {};
      let window: Pos | null = null;
      let inner: Pos | null = null;
      for (let y = b.y; y < b.y + b.h; y++)
        for (let x = b.x; x < b.x + b.w; x++) {
          const role = roles[y]?.[x] ?? null;
          expect(role).not.toBeNull();
          count[role as string] = (count[role as string] ?? 0) + 1;
          if (role === 'window') window ??= { x, y };
          if (role === 'inner') inner ??= { x, y };
        }
      expect(count.door ?? 0).toBeGreaterThanOrEqual(2);
      expect(count.door ?? 0).toBeLessThanOrEqual(4);
      expect(count.window ?? 0).toBeGreaterThanOrEqual(2);
      expect(count.crate ?? 0).toBeGreaterThanOrEqual(2);
      // Rooms: inner walls (full cover) with doorway gaps in them.
      expect(count.inner ?? 0).toBeGreaterThanOrEqual(6);
      // Walls and inner walls are low wall pieces, windows have an opening, crates are furniture.
      expect(buildingTag(surf, 'full', b.x, b.y).startsWith('w')).toBe(true);
      expect(buildingTag(surf, 'full', (inner as Pos).x, (inner as Pos).y).startsWith('i')).toBe(
        true,
      );
      expect(buildingTag(surf, 'half', (window as Pos).x, (window as Pos).y).startsWith('n')).toBe(
        true,
      );
      // The roof covers the whole footprint.
      expect(roofTag(surf, b.x + 1, b.y + 1).startsWith('r')).toBe(true);
      expect(buildingMask(surf, b.x + 2, b.y + 2)).toBe(15);
    }
    // An inner wall is a centred slab whose arms run on to the wall tiles around it.
    for (const b of buildings)
      for (let y = b.y + 1; y < b.y + b.h - 1; y++)
        for (let x = b.x + 1; x < b.x + b.w - 1; x++)
          if (roles[y]?.[x] === 'inner') {
            const mask = Number(buildingTag(surf, 'full', x, y).slice(1));
            expect(mask).toBeGreaterThanOrEqual(0);
            expect(mask).toBeLessThanOrEqual(15);
          }
    expect(buildingTag(surf, 'full', 20, 3)).toBe('');
    expect(roofTag(surf, 0, 0)).toBe('');
    expect(buildingMask(surf, 0, 0)).toBe(0);
  });
});
