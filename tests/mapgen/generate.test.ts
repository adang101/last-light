import { describe, expect, it, vi } from 'vitest';
import { validateMap } from '../../src/shared/battle';
import { generateMap, generateMapReport } from '../../src/shared/mapgen/generate';
import type { MapGenParams, StageName } from '../../src/shared/mapgen/types';
import { subSeed } from '../../src/shared/mapgen/types';
import { validateBlueprint } from '../../src/shared/mapgen/validate';
import { TEST_DEPS, motePodStage } from './standins';

// Many-seed generator sweeps: allow for slower CI machines (each map is ~15-25 ms locally).
vi.setConfig({ testTimeout: 60_000 });

const params = (seed: number, extra: Partial<MapGenParams> = {}): MapGenParams => ({
  seed,
  biome: 'outskirts',
  missionType: 'eliminate',
  difficulty: 1,
  ...extra,
});

describe('generateMap', () => {
  it('is deterministic and seed-sensitive', () => {
    const a = generateMap(params(7), TEST_DEPS);
    const b = generateMap(params(7), TEST_DEPS);
    expect(b).toEqual(a);
    const rows = new Set<string>();
    for (let seed = 1; seed <= 12; seed++)
      rows.add(generateMap(params(seed), TEST_DEPS).rows.join('/'));
    expect(rows.size).toBe(12);
  });

  it('200 seeds never fall back and every map passes validation', () => {
    const plots = new Map<string, number>();
    let attempts = 0;
    let sameNeighbours = 0;
    let neighbourPairs = 0;
    const times: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const t0 = performance.now();
      const rep = generateMapReport(params(seed), TEST_DEPS);
      times.push(performance.now() - t0);
      const { map, blueprint: bp } = rep;
      expect(map.gen.fallback, `seed ${seed}: ${JSON.stringify(rep.failures)}`).toBe(false);
      expect(bp).toBeDefined();
      if (!bp) continue;
      attempts += map.gen.attempts;
      plots.set(rep.plotId ?? '?', (plots.get(rep.plotId ?? '?') ?? 0) + 1);
      expect(validateBlueprint(bp), `seed ${seed}`).toEqual([]);
      expect(validateMap(map), `seed ${seed}`).toEqual([]);
      expect(map.width).toBe(56);
      expect(map.height).toBe(56);
      expect(map.soldierSpawns.length).toBeGreaterThanOrEqual(6);
      expect(map.pods.length).toBeGreaterThanOrEqual(3);
      expect(map.mission.type).toBe('eliminate');
      expect(map.surfaces?.length).toBe(56);
      expect(map.buildings?.length).toBeGreaterThanOrEqual(2);
      expect(map.gen.version).toBeGreaterThan(0);
      const landmarks = bp.sockets.filter((s) => s.kind === 'poi' && s.tags[0] === 'landmark');
      expect(landmarks.length).toBeGreaterThanOrEqual(2);
      // Variety: neighbouring parcels are (almost) never the same stamp.
      for (let i = 0; i < bp.parcels.length; i++)
        for (let j = i + 1; j < bp.parcels.length; j++) {
          const a = bp.parcels[i];
          const b = bp.parcels[j];
          if (!a || !b) continue;
          if (
            a.x < b.x + b.w + 6 &&
            b.x < a.x + a.w + 6 &&
            a.y < b.y + b.h + 6 &&
            b.y < a.y + a.h + 6
          ) {
            neighbourPairs++;
            if (a.parcelId === b.parcelId) sameNeighbours++;
          }
        }
    }
    expect(plots.size).toBe(2);
    expect(attempts / 200).toBeLessThan(3);
    expect(sameNeighbours / neighbourPairs).toBeLessThan(0.02);
    const avg = times.reduce((s, t) => s + t, 0) / times.length;
    const max = Math.max(...times);
    console.log(
      `mapgen: avg ${avg.toFixed(1)} ms, max ${max.toFixed(1)} ms, avg attempts ${(attempts / 200).toFixed(2)}, plots ${[...plots].join(' ')}`,
    );
    expect(avg).toBeLessThan(100);
  });

  it('lays the landing zone on the map edge, ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const map = generateMap(params(seed), TEST_DEPS);
      const lz = map.landingZone ?? [];
      const edgeDist = Math.min(
        ...lz.flatMap((p) => [p.x, p.y, map.width - 1 - p.x, map.height - 1 - p.y]),
      );
      expect(edgeDist).toBeLessThanOrEqual(12);
    }
  });

  it('each retry draws every stage from subSeed(seed, stage, attempt)', () => {
    const seen: Record<string, number[]> = { mission: [], pods: [] };
    const deps = {
      ...TEST_DEPS,
      missionStage: (
        bp: Parameters<typeof TEST_DEPS.missionStage>[0],
        seed: number,
        def: Parameters<typeof TEST_DEPS.missionStage>[2],
      ) => {
        seen.mission?.push(seed);
        TEST_DEPS.missionStage(bp, seed, def);
      },
      podStage: (bp: Parameters<typeof TEST_DEPS.podStage>[0], seed: number) => {
        seen.pods?.push(seed);
        if ((seen.pods?.length ?? 0) < 3) throw new Error('forced failure');
        motePodStage(bp);
      },
    };
    const rep = generateMapReport(params(11), deps);
    expect(rep.map.gen.attempts).toBeGreaterThanOrEqual(3);
    expect(rep.failures.length).toBeGreaterThanOrEqual(2);
    for (const stage of ['mission', 'pods'] as StageName[])
      expect(seen[stage]?.slice(0, 3)).toEqual([0, 1, 2].map((n) => subSeed(11, stage, n)));
  });

  it('falls back to the biome map when every attempt fails', () => {
    const deps = {
      ...TEST_DEPS,
      maxAttempts: 3,
      podStage: () => {
        throw new Error('no room');
      },
    };
    const rep = generateMapReport(params(5), deps);
    expect(rep.failures).toHaveLength(3);
    expect(rep.map.gen).toMatchObject({ fallback: true, attempts: 3, seed: 5 });
    expect(rep.map.id).toBe('m1_skirmish');
    expect(rep.map.mission.objective).toEqual({ kind: 'eliminate' });
    expect(validateMap(rep.map)).toEqual([]);
  });

  it('can force a plot, honours the night modifier and rejects unknown ids', () => {
    for (const plotId of ['city_grid', 'main_road']) {
      const rep = generateMapReport(params(3), { ...TEST_DEPS, plotId });
      expect(rep.plotId).toBe(plotId);
    }
    expect(generateMap(params(3, { modifiers: ['Night'] }), TEST_DEPS).mood).toBe('night');
    expect(generateMap(params(3), TEST_DEPS).mood).toBe('day');
    expect(() => generateMap(params(1, { biome: 'nope' }), TEST_DEPS)).toThrow(/biome/);
    expect(() => generateMap(params(1, { missionType: 'nope' }), TEST_DEPS)).toThrow(/mission/);
  });

  it('validation reports sealed pockets and a blocked landing zone', () => {
    const rep = generateMapReport(params(2), TEST_DEPS);
    const bp = rep.blueprint;
    expect(bp).toBeDefined();
    if (!bp) return;
    const broken = structuredClone(bp);
    // Wall the landing zone in completely.
    const xs = broken.landingZone.map((p) => p.x);
    const ys = broken.landingZone.map((p) => p.y);
    for (let y = Math.min(...ys) - 1; y <= Math.max(...ys) + 1; y++)
      for (let x = Math.min(...xs) - 1; x <= Math.max(...xs) + 1; x++) {
        const inside =
          x >= Math.min(...xs) &&
          x <= Math.max(...xs) &&
          y >= Math.min(...ys) &&
          y <= Math.max(...ys);
        if (!inside && broken.terrain[y]?.[x] === '.') (broken.terrain[y] as string[])[x] = 'F';
      }
    const problems = validateBlueprint(broken);
    expect(problems.some((p) => /cannot be reached|unreachable/.test(p))).toBe(true);
    const overlap = structuredClone(bp);
    const first = overlap.parcels[0];
    if (first) overlap.parcels.push({ ...first });
    expect(validateBlueprint(overlap).some((p) => /overlap/.test(p))).toBe(true);
  });
});
