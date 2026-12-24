import { describe, expect, it, vi } from 'vitest';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { MISSIONS, RESCUE, SABOTAGE } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { BATTLE_MISSION } from '../../src/data/missions/garrison';
import {
  applyAction,
  createBattle,
  missionVictory,
  objectivePhase,
  validateMap,
} from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import { generateMapReport } from '../../src/shared/mapgen/generate';
import type { GenerateReport } from '../../src/shared/mapgen/generate';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';
import { blueprintGrid, euclid, walkDistances } from '../../src/shared/mapgen/stage-util';

// 200-seed sweeps per biome (each map is ~20 ms locally; CI is ~3x slower).
vi.setConfig({ testTimeout: 60_000 });

const deps = {
  registry: MAPGEN_REGISTRY,
  missions: MISSIONS,
  podTemplates: POD_TEMPLATES,
  missionStage,
  podStage,
};
const BIOMES = ['canyon', 'outskirts', 'farmland', 'vael_site'] as const;
const SEEDS = 200;

const gen = (
  biome: string,
  seed: number,
  missionType: 'sabotage' | 'rescue',
  survivors?: number,
): GenerateReport =>
  generateMapReport(
    {
      seed,
      biome,
      missionType,
      difficulty: 1 + (seed % 5),
      ...(survivors !== undefined ? { survivors } : {}),
      size: { width: 56, height: 56 },
    },
    deps,
  );

describe('the Sabotage and Rescue map types', () => {
  it('are registered, and a Sabotage is fought on its own map type', () => {
    expect(MISSIONS).toContain(SABOTAGE);
    expect(MISSIONS).toContain(RESCUE);
    expect(BATTLE_MISSION.sabotage).toBe('sabotage');
  }, 60_000);

  for (const type of ['sabotage', 'rescue'] as const) {
    for (const biome of BIOMES) {
      it(`${type} generates for ${biome} over ${SEEDS} seeds and never falls back`, () => {
        for (let seed = 1; seed <= SEEDS; seed++) {
          const r = gen(biome, seed, type, type === 'sabotage' ? seed % 5 : 1 + (seed % 4));
          const where = `${type} ${biome} seed ${seed}`;
          expect(r.map.gen.fallback, `${where}: ${JSON.stringify(r.failures.at(-1))}`).toBe(false);
          expect(validateMap(r.map), where).toEqual([]);
          expect(r.map.mission.type).toBe(type);
        }
      }, 60_000);
    }
  }

  for (const biome of BIOMES) {
    it(`puts the pylon core 24+ walking tiles out, guarded by two pods, in ${biome}`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const r = gen(biome, seed, 'sabotage');
        const bp = r.blueprint;
        const where = `${biome} seed ${seed}`;
        expect(bp, where).toBeDefined();
        if (!bp) continue;
        const core = bp.pois.find((p) => p.tag === 'pylon');
        expect(core, where).toBeDefined();
        if (!core) continue;
        const dist = walkDistances(blueprintGrid(bp), bp.landingZone);
        expect(dist[core.pos.y]?.[core.pos.x] ?? 0, where).toBeGreaterThanOrEqual(24);
        const guards = bp.pods.filter((p) =>
          p.units.some((u) => euclid(u.pos, core.pos) <= (core.guardRadius ?? 9)),
        );
        expect(guards.length, where).toBeGreaterThanOrEqual(2);
      }
    }, 60_000);

    it(`puts the holding pen 22+ walking tiles out with its captives beside it in ${biome}`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const n = 1 + (seed % 4);
        const bp = gen(biome, seed, 'rescue', n).blueprint;
        const where = `${biome} seed ${seed}`;
        expect(bp, where).toBeDefined();
        if (!bp) continue;
        const pen = bp.pois.find((p) => p.tag === 'captive');
        expect(pen, where).toBeDefined();
        if (!pen) continue;
        const dist = walkDistances(blueprintGrid(bp), bp.landingZone);
        expect(dist[pen.pos.y]?.[pen.pos.x] ?? 0, where).toBeGreaterThanOrEqual(22);
        const crew = bp.pois.filter((p) => p.tag === 'survivor');
        expect(crew, where).toHaveLength(n);
        for (const c of crew) expect(euclid(c.pos, pen.pos)).toBeLessThanOrEqual(4);
      }
    }, 60_000);
  }

  it('a Sabotage is a 1 AP charge at the core that wakes the pods, then evac or clear', () => {
    const { map } = gen('canyon', 5, 'sabotage');
    const core = map.pois.find((p) => p.tag === 'pylon')!;
    const zone = map.pois.find((p) => p.tag === 'extraction')!;
    expect(map.mission.objective).toEqual(
      {
        kind: 'interact',
        poiId: core.id,
        thenExtract: true,
        extractionPoiId: zone.id,
        wakesPods: true,
      },
      60_000,
    );
    expect(map.mission.objectiveKey).toBe('mission.sabotage.objective');
  }, 60_000);

  it('a Sabotage of a site holding a taken crew seats its captives, and none otherwise', () => {
    for (const biome of BIOMES) {
      for (const n of [0, 1, 3, 4]) {
        const { map } = gen(biome, 7, 'sabotage', n);
        expect(
          map.pois.filter((p) => p.tag === 'survivor'),
          `${biome} ${n}`,
        ).toHaveLength(n);
      }
    }
  }, 60_000);

  it('is deterministic: the same params give the same map', () => {
    for (const biome of BIOMES) {
      expect(gen(biome, 11, 'sabotage', 2).map).toEqual(gen(biome, 11, 'sabotage', 2).map);
      expect(gen(biome, 11, 'rescue', 2).map).toEqual(gen(biome, 11, 'rescue', 2).map);
    }
  }, 60_000);
});

function place(s: BattleState, id: string, to: { x: number; y: number }): void {
  (s.units.find((u) => u.id === id) as { pos: { x: number; y: number } }).pos = { ...to };
}

describe('the Sabotage and Rescue battles', () => {
  it('setting the charges is a 1 AP interaction that wakes every dormant pod', () => {
    const { map } = gen('farmland', 4, 'sabotage');
    let s = createBattle({ seed: 4, map });
    expect(objectivePhase(s)).toBe('interact');
    const core = map.pois.find((p) => p.tag === 'pylon')!;
    place(s, 's1', core.pos);
    const ap = s.units.find((u) => u.id === 's1')!.ap;
    const r = applyAction(s, { type: 'interact', unitId: 's1', poiId: core.id });
    expect(r.ok).toBe(true);
    s = r.state;
    expect(s.units.find((u) => u.id === 's1')!.ap).toBe(ap - 1);
    expect(s.objectiveDone).toBe(true);
    expect(s.pods.every((p) => p.active)).toBe(true);
    expect(objectivePhase(s)).toBe('extract');
  }, 60_000);

  it('a Rescue is won with the pen open and every captive out, not by clearing the map', () => {
    const { map } = gen('outskirts', 6, 'rescue', 3);
    const s = createBattle({ seed: 6, map });
    s.units = s.units.filter((u) => u.team === 'player');
    s.pods = [];
    s.objectiveDone = true;
    expect(s.survivors).toHaveLength(3);
    expect(missionVictory(s)).toBe(false);
    for (const sv of s.survivors!) sv.status = 'out';
    expect(missionVictory(s)).toBe(true);
  }, 60_000);

  it('a Sabotage that carries captives is won only with them out as well', () => {
    const { map } = gen('canyon', 9, 'sabotage', 2);
    const s = createBattle({ seed: 9, map });
    s.units = s.units.filter((u) => u.team === 'player');
    s.pods = [];
    s.objectiveDone = true;
    expect(missionVictory(s)).toBe(false);
    for (const sv of s.survivors!) sv.status = 'out';
    expect(missionVictory(s)).toBe(true);
  }, 60_000);
});
