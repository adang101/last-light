import { describe, expect, it, vi } from 'vitest';
import { BIOMES, PLOTS } from '../../src/data/mapgen';
import { createBlueprint } from '../../src/shared/mapgen/blueprint';
import { runPlot } from '../../src/shared/mapgen/plot';

/** Seed sweeps: well over the 5 s default on slow CI runners. */
vi.setConfig({ testTimeout: 60_000 });

describe('plot templates', () => {
  for (const plot of PLOTS) {
    const biome = BIOMES.find((b) => b.plots.includes(plot.id))?.id ?? 'outskirts';
    it(`${plot.id}: zones tile cleanly and every zone touches a road`, () => {
      for (let seed = 1; seed <= 100; seed++) {
        const bp = runPlot(
          plot,
          { seed, biome, missionType: 'eliminate', difficulty: 1 },
          seed,
          'day',
        );
        expect(bp.zones.length).toBeGreaterThan(8);
        const claimed = new Set<number>();
        for (const z of bp.zones) {
          expect([8, 16]).toContain(z.w);
          expect([8, 16]).toContain(z.h);
          expect(z.x >= 0 && z.y >= 0 && z.x + z.w <= bp.width && z.y + z.h <= bp.height).toBe(
            true,
          );
          expect(z.roadSides.length, `${plot.id} ${seed} ${z.id}`).toBeGreaterThan(0);
          for (let y = z.y; y < z.y + z.h; y++)
            for (let x = z.x; x < z.x + z.w; x++) {
              expect(claimed.has(y * bp.width + x), `zones overlap at ${x},${y}`).toBe(false);
              claimed.add(y * bp.width + x);
              expect(bp.surfaces[y]?.[x]).not.toBe('=');
            }
        }
        expect(bp.zones.filter((z) => z.tags.includes('lz'))).toHaveLength(1);
        // Roads are drawn, and the zones plus roads cover (nearly) the whole map.
        const roadTiles = bp.surfaces.flat().filter((c) => c === '=' || c === 'd').length;
        if (biome === 'outskirts') {
          expect(roadTiles).toBeGreaterThan(300);
          expect(claimed.size + roadTiles).toBeGreaterThanOrEqual(56 * 56 - 1);
        } else {
          // Other biomes leave rock / channels between zones; at least most of the map is zoned.
          expect(claimed.size).toBeGreaterThan(56 * 56 * 0.5);
        }
      }
    });
  }

  it('different seeds give different skeletons', () => {
    const plot = PLOTS[0];
    if (!plot) return;
    const sig = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const bp = runPlot(
        plot,
        { seed, biome: 'outskirts', missionType: 'eliminate', difficulty: 1 },
        seed,
        'day',
      );
      sig.add(bp.zones.map((z) => `${z.x},${z.y},${z.w},${z.h}`).join(';'));
    }
    expect(sig.size).toBeGreaterThan(10);
    expect(createBlueprint).toBeDefined();
  });
});
