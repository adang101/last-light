import { describe, expect, it, vi } from 'vitest';
import { BIOMES, MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { MISSIONS } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { canSeeFrom, VISION_RANGE, validateMap } from '../../src/shared/battle';
import { generateMap } from '../../src/shared/mapgen/generate';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';
import { probeState, walkDistances } from '../../src/shared/mapgen/stage-util';
import type { GeneratedMap } from '../../src/shared/mapgen/types';

// Many-seed generator sweeps: allow for slower CI machines.
vi.setConfig({ testTimeout: 60_000 });

const deps = {
  registry: MAPGEN_REGISTRY,
  missions: MISSIONS,
  podTemplates: POD_TEMPLATES,
  missionStage,
  podStage,
};
const gen = (biome: string, seed: number, missionType: string, difficulty = 2): GeneratedMap =>
  generateMap({ seed, biome, missionType, difficulty }, deps);

const NEW_BIOMES = ['canyon', 'farmland', 'vael_site'];
const SEEDS = 200;

describe('biome registry', () => {
  it('has the four biomes with two plots, names and a fallback map each', () => {
    expect(BIOMES.map((b) => b.id)).toEqual(['outskirts', ...NEW_BIOMES]);
    for (const b of BIOMES) {
      expect(b.plots.length).toBe(2);
      expect(b.fallbackMapId).toBeTruthy();
      for (const p of b.plots) expect(MAPGEN_REGISTRY.plots.some((x) => x.id === p)).toBe(true);
    }
  });
});

describe.each(NEW_BIOMES)('biome %s', (biome) => {
  it('is deterministic', () => {
    expect(gen(biome, 7, 'eliminate')).toEqual(gen(biome, 7, 'eliminate'));
    expect(gen(biome, 7, 'eliminate').rows).not.toEqual(gen(biome, 8, 'eliminate').rows);
    expect(gen(biome, 7, 'eliminate').biome).toBe(biome);
  });

  for (const missionType of ['eliminate', 'hack_relay']) {
    it(`${missionType}: ${SEEDS} seeds, zero fallbacks, pod rules intact`, () => {
      let total = 0;
      let max = 0;
      let retries = 0;
      const t0 = performance.now();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const t = performance.now();
        const map = gen(biome, seed, missionType);
        const dt = performance.now() - t;
        total += dt;
        max = Math.max(max, dt);
        if (map.gen.attempts > 1) retries++;
        expect(map.gen.fallback, `${biome} ${missionType} seed ${seed}`).toBe(false);
        expect(validateMap(map), `${biome} seed ${seed}`).toEqual([]);
        expect(map.pods.length).toBeGreaterThanOrEqual(4);
        const grid = probeState({
          width: map.width,
          height: map.height,
          tiles: map.rows.map((r) =>
            [...r].map((c) =>
              c === 'F' ? 'full' : c === 'h' ? 'half' : c === 'D' ? 'destructible' : 'open',
            ),
          ),
        } as never);
        for (const pod of map.pods)
          for (const u of pod.units)
            for (const l of map.landingZone ?? [])
              expect(canSeeFrom(grid, l, u.pos, VISION_RANGE), `${biome} seed ${seed}`).toBe(false);
        if (missionType === 'hack_relay') {
          const terminal = map.pois.find((p) => p.tag === 'terminal');
          expect(terminal, `${biome} seed ${seed}`).toBeDefined();
          expect(map.pods.filter((p) => p.guard?.poiId === terminal!.id).length).toBe(2);
          const dist = walkDistances(grid.grid, map.landingZone ?? []);
          expect(dist[terminal!.pos.y]![terminal!.pos.x]).toBeGreaterThanOrEqual(26);
        }
      }
      console.log(
        `[gen-time] ${biome} ${missionType}: avg ${(total / SEEDS).toFixed(1)} ms, max ${max.toFixed(0)} ms, ` +
          `${retries}/${SEEDS} needed a retry, wall ${(performance.now() - t0).toFixed(0)} ms`,
      );
    });
  }
});
