import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data/maps/m1_skirmish';
import { defineMap } from '../../src/data/maps/ascii';
import { coverCombos } from '../../src/game/art3d/provider3d';
import {
  chunkSignature,
  planChunks,
  resolveSurfaces,
  roadAxis,
  surfaceSignature,
} from '../../src/game/art3d/shared';
import { parseMap } from '../../src/shared/battle';

describe('ground surfaces', () => {
  const grid = parseMap(M1_SKIRMISH);
  const surf = resolveSurfaces(grid.tiles, M1_SKIRMISH.surfaces);

  it('m1 carries an art overlay with the same size as its rows and no gameplay effect', () => {
    expect(M1_SKIRMISH.surfaces?.length).toBe(M1_SKIRMISH.rows.length);
    for (const r of M1_SKIRMISH.surfaces ?? []) expect(r.length).toBe(M1_SKIRMISH.width);
    // Same terrain as before the overlay existed: only the allowed characters.
    for (const r of M1_SKIRMISH.rows) expect(r).toMatch(/^[.hF^~D]+$/);
  });

  it('resolves a surface for every tile, with streets where the overlay says so', () => {
    expect(surf.length).toBe(grid.height);
    for (const row of surf) expect(row.length).toBe(grid.width);
    expect(surf[19]?.every((s) => s === 'road')).toBe(true);
    expect(surf[30]?.[20]).toBe('road');
    expect(surf[30]?.[3]).not.toBe('road');
    // A four-wide avenue is a street along its length, not a crossing; where two avenues meet it is a crossing.
    expect(roadAxis(surf, 6, 19)).toBe('h');
    expect(roadAxis(surf, 20, 32)).toBe('v');
    expect(roadAxis(surf, 20, 19)).toBe('x');
  });

  it('puts sidewalks beside roads and buildings when no overlay is given', () => {
    const tiles = [
      ['open', 'open', 'open', 'open'],
      ['open', 'full', 'open', 'open'],
      ['open', 'open', 'open', 'open'],
      ['open', 'open', 'open', 'open'],
    ];
    const s = resolveSurfaces(tiles);
    expect(s[0]?.[0]).toBe('walk');
    expect(s[3]?.[3]).toBe('lot');
  });

  it('keeps chunk signatures stable and sensitive to the overlay', () => {
    const c = planChunks(grid.width, grid.height)[0]!;
    const a = `${chunkSignature(grid.tiles, c)}|${surfaceSignature(surf, c)}`;
    const b = `${chunkSignature(grid.tiles, c)}|${surfaceSignature(resolveSurfaces(grid.tiles), c)}`;
    expect(a).toBe(`${chunkSignature(grid.tiles, c)}|${surfaceSignature(surf, c)}`);
    expect(a).not.toBe(b);
  });

  it('bakes separate cover sprites for street tiles', () => {
    const plain = coverCombos(grid.tiles, 0, resolveSurfaces(grid.tiles));
    const withRoads = coverCombos(grid.tiles, 0, surf);
    expect(withRoads.length).toBeGreaterThan(plain.length);
    expect(withRoads.some((c) => c.road)).toBe(true);
  });

  it('rejects malformed overlays', () => {
    expect(() =>
      defineMap({ id: 't', nameKey: 'k' as never, rows: ['..', '..'], surfaces: ['=='] }),
    ).toThrow(/surfaces/);
    expect(() =>
      defineMap({ id: 't', nameKey: 'k' as never, rows: ['..', '..'], surfaces: ['=x', '..'] }),
    ).toThrow(/unknown surface/);
  });
});
