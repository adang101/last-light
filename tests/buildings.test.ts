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

  it('describes the M1 walk-in buildings and keeps their tiles valid', () => {
    const buildings = M1_SKIRMISH.buildings ?? [];
    expect(buildings.length).toBeGreaterThanOrEqual(2);
    const grid = parseMap(M1_SKIRMISH);
    const tiles = grid.tiles as TileType[][];
    const roles = buildingRoles(tiles, buildings);
    for (const b of buildings) {
      const r = (x: number, y: number) => roles[y]?.[x] ?? null;
      let doors = 0;
      let windows = 0;
      let crates = 0;
      for (let y = b.y; y < b.y + b.h; y++)
        for (let x = b.x; x < b.x + b.w; x++) {
          const role = r(x, y);
          expect(role).not.toBeNull();
          if (role === 'door') doors++;
          if (role === 'window') windows++;
          if (role === 'crate') crates++;
        }
      expect(doors).toBeGreaterThanOrEqual(1);
      expect(doors).toBeLessThanOrEqual(2);
      expect(windows).toBeGreaterThanOrEqual(1);
      expect(crates).toBeGreaterThanOrEqual(1);
    }
    // Art tags: walls and windows are low pieces, interior crates are furniture, roofs cover the footprint.
    const surf = resolveSurfaces(tiles, M1_SKIRMISH.surfaces, roles);
    const b0 = buildings[0] as BuildingDef;
    expect(buildingTag(surf, 'full', b0.x, b0.y).startsWith('w')).toBe(true);
    expect(buildingTag(surf, 'half', 3, 9).startsWith('n')).toBe(true);
    expect(buildingTag(surf, 'half', 3, 12)).toBe('c');
    expect(buildingTag(surf, 'full', 20, 3)).toBe('');
    expect(roofTag(surf, 2, 10)).toBe('r15');
    expect(roofTag(surf, 4, 11).endsWith('d')).toBe(true);
    expect(roofTag(surf, 0, 0)).toBe('');
    expect(buildingMask(surf, 2, 10)).toBe(15);
  });
});
