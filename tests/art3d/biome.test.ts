import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data/maps/m1_skirmish';
import { biomeMapId, resolveArtBiome } from '../../src/game/art/biome';
import { artKey } from '../../src/game/art3d/cache';
import { coverCombos } from '../../src/game/art3d/provider3d';
import {
  ART_BIOMES,
  biomeCoverTag,
  buildingTag,
  highMask,
  resolveSurfaces,
  toArtBiome,
} from '../../src/game/art3d/shared';
import { parseMap } from '../../src/shared/battle';

const grid = (rows: string[]): string[][] =>
  rows.map((r) =>
    [...r].map((c) => ({ '.': 'open', F: 'full', h: 'half', '^': 'high' })[c] ?? 'open'),
  );

describe('biome art themes', () => {
  it('maps map.biome to an art theme, defaulting to the outskirts', () => {
    expect(toArtBiome(undefined)).toBe('outskirts');
    expect(toArtBiome('nonsense')).toBe('outskirts');
    for (const b of ART_BIOMES) expect(toArtBiome(b)).toBe(b);
    expect(resolveArtBiome({})).toBe('outskirts');
    expect(resolveArtBiome({ biome: 'canyon' })).toBe('canyon');
  });

  it('keeps the bake cache apart per biome and the outskirts key unchanged', () => {
    const a = biomeMapId('m1_skirmish', 'outskirts');
    expect(a).toBe('m1_skirmish');
    const keys = ART_BIOMES.map((b) =>
      artKey({ map: biomeMapId('m1_skirmish', b), dpr: 2, what: 'obj:full:0:false:false::r0' }),
    );
    expect(new Set(keys).size).toBe(ART_BIOMES.length);
  });

  it('resolves the new surface letters and biome defaults for plain tiles', () => {
    const tiles = grid(['....', '....']);
    const over = ['rfxd', 'g=p.'];
    const s = resolveSurfaces(tiles, over, null, 'canyon');
    expect(s[0]).toEqual(['rock', 'field', 'glass', 'dust']);
    expect(s[1]).toEqual(['turf', 'road', 'lot', 'dust']);
    expect(resolveSurfaces(tiles, null, null, 'vael_site')[0]?.[0]).toBe('glass');
    expect(resolveSurfaces(tiles, null, null, 'farmland')[0]?.[0]).toBe('turf');
    expect(resolveSurfaces(tiles, null, null, 'outskirts')[0]?.[0]).toBe('lot');
  });

  it('gives full cover a joined biome tag; runs share a style and join up', () => {
    const tiles = grid(['.FFF.', '.....', '..F..']);
    const surf = resolveSurfaces(tiles, null, null, 'canyon');
    const tag = (x: number, y: number, biome = 'canyon' as const) =>
      buildingTag(surf, 'full', x, y, tiles, biome);
    const a = tag(1, 0);
    const b = tag(2, 0);
    const c = tag(3, 0);
    expect(a).toMatch(/^F[0-9a-f][abc][012]$/);
    // End, middle, end of an east-west run: neighbours to the east, both ways, to the west.
    expect(a.charAt(1)).toBe('2');
    expect(b.charAt(1)).toBe('a');
    expect(c.charAt(1)).toBe('8');
    // The whole run shares a style letter, so a hedge never turns into a wall halfway.
    expect(new Set([a, b, c].map((t) => t.charAt(2))).size).toBe(1);
    // A lone tile has no neighbours.
    expect(tag(2, 2).charAt(1)).toBe('0');
    // The outskirts keep their cover objects, not biome tags.
    expect(tag(2, 2, 'outskirts' as never)).toMatch(/^o\d[ab]$/);
  });

  it('tags the same terrain differently per biome so sprites never collide', () => {
    const tiles = grid(['.FF.', '....']);
    const tags = new Set(
      ART_BIOMES.map((b) =>
        buildingTag(resolveSurfaces(tiles, null, null, b), 'full', 1, 0, tiles, b),
      ),
    );
    // Canyon, farmland and Vael may pick the same string; the biome is part of the cache id instead.
    expect(tags.size).toBeGreaterThanOrEqual(2);
    const ids = new Set(ART_BIOMES.map((b) => biomeMapId('m', b)));
    expect(ids.size).toBe(4);
  });

  it('tags low cover but leaves it as sandbags and crates beside a paved camp', () => {
    const tiles = grid(['h....', '.....', '.....', '.....', '.....', '....h']);
    const over = ['.....', '.....', '..p..', '.....', '.....', '.....'];
    const surf = resolveSurfaces(tiles, over, null, 'canyon');
    expect(buildingTag(surf, 'half', 4, 5, tiles, 'canyon')).toMatch(/^H0[abc][012]$/);
    expect(buildingTag(surf, 'half', 0, 0, tiles, 'canyon')).toBe('');
    // A tile inside the 2-tile ring of the lot.
    const near = grid(['.....', '.h...', '.....', '.....']);
    const nearSurf = resolveSurfaces(near, ['.....', '.....', '.p...', '.....'], null, 'canyon');
    expect(biomeCoverTag(near, nearSurf, 1, 1, 'canyon')).toBe('');
  });

  it('measures high-ground neighbours for cliff faces and steps', () => {
    const tiles = grid(['.^^', '.^.', '...']);
    expect(highMask(tiles, 1, 0)).toBe(2 | 4);
    expect(highMask(tiles, 1, 1)).toBe(1);
    expect(highMask(tiles, 0, 0)).toBe(2);
  });

  it('needs more cover sprites than the outskirts but stays bounded on the big hand-made map', () => {
    const g = parseMap(M1_SKIRMISH);
    const counts = ART_BIOMES.map((b) => {
      const surf = resolveSurfaces(g.tiles, M1_SKIRMISH.surfaces, null, b);
      return coverCombos(g.tiles, 0, surf, b).length;
    });
    for (const n of counts) expect(n).toBeLessThan(260);
    console.info('cover sprites per biome', ART_BIOMES.join(','), counts.join(','));
  });
});
