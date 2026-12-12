import { describe, expect, it, vi } from 'vitest';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { MISSIONS } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import {
  applyAction,
  canSeeFrom,
  createBattle,
  objectivePhase,
  VISION_RANGE,
  validateMap,
} from '../../src/shared/battle';
import type { MapDef } from '../../src/shared/battle';
import { generateMap } from '../../src/shared/mapgen/generate';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';
import { probeState, walkDistances } from '../../src/shared/mapgen/stage-util';
import type { GeneratedMap } from '../../src/shared/mapgen/types';

// Many-seed generator sweeps: allow for slower CI machines (each map is ~15-25 ms locally).
vi.setConfig({ testTimeout: 60_000 });

const deps = {
  registry: MAPGEN_REGISTRY,
  missions: MISSIONS,
  podTemplates: POD_TEMPLATES,
  missionStage,
  podStage,
};
const gen = (seed: number, missionType: string, difficulty: number): GeneratedMap =>
  generateMap({ seed, biome: 'outskirts', missionType, difficulty }, deps);

describe('mission + pod stages inside the real generator', () => {
  it('never falls back, and every map is valid with its mission data', () => {
    for (const missionType of ['eliminate', 'hack_relay']) {
      for (const difficulty of [1, 3, 5]) {
        for (let seed = 1; seed <= 12; seed++) {
          const map = gen(seed, missionType, difficulty);
          expect(map.gen.fallback, `${missionType} d${difficulty} seed ${seed}`).toBe(false);
          expect(validateMap(map)).toEqual([]);
          expect(map.mission.type).toBe(missionType);
          expect(map.pods.length).toBeGreaterThanOrEqual(5);
          expect(map.pods.length).toBeLessThanOrEqual(8);
          // No pod unit sees the landing zone.
          const rows = map.rows;
          const grid = probeState({
            width: map.width,
            height: map.height,
            tiles: rows.map((r) =>
              [...r].map((c) =>
                c === 'F' ? 'full' : c === 'h' ? 'half' : c === 'D' ? 'destructible' : 'open',
              ),
            ),
          } as never);
          for (const pod of map.pods)
            for (const u of pod.units)
              for (const l of map.landingZone ?? [])
                expect(canSeeFrom(grid, l, u.pos, VISION_RANGE)).toBe(false);
          if (missionType === 'hack_relay') {
            const terminal = map.pois.find((p) => p.tag === 'terminal');
            expect(terminal).toBeDefined();
            const guards = map.pods.filter((p) => p.guard?.poiId === terminal!.id);
            expect(guards.length).toBe(2);
            const dist = walkDistances(grid.grid, map.landingZone ?? []);
            expect(dist[terminal!.pos.y]![terminal!.pos.x]).toBeGreaterThanOrEqual(26);
          } else expect(map.pois.map((p) => p.tag)).toEqual(['extraction']);
          // Every mission has an evac zone on the landing zone.
          expect(map.pois.find((p) => p.tag === 'extraction')?.area).toEqual(map.landingZone);
        }
      }
    }
  });

  it('is deterministic per (seed, mission, difficulty)', () => {
    expect(gen(5, 'hack_relay', 2)).toEqual(gen(5, 'hack_relay', 2));
    expect(gen(5, 'hack_relay', 2).rows).not.toEqual(gen(6, 'hack_relay', 2).rows);
  });

  it('harder difficulty fields more enemies', () => {
    const units = (d: number) => {
      let n = 0;
      for (let seed = 1; seed <= 10; seed++)
        n += gen(seed, 'eliminate', d).pods.reduce((a, p) => a + p.units.length, 0);
      return n;
    };
    expect(units(5)).toBeGreaterThan(units(1) * 1.4);
  });

  it('a hack_relay battle plays out: hack the terminal, then extract', () => {
    const map = gen(3, 'hack_relay', 1);
    const m: MapDef = map;
    let s = createBattle({ seed: 3, map: m });
    expect(objectivePhase(s)).toBe('interact');
    const terminal = map.pois.find((p) => p.tag === 'terminal')!;
    const s1 = s.units.find((u) => u.id === 's1')!;
    s1.pos = { ...terminal.pos };
    const hack = applyAction(s, { type: 'interact', unitId: 's1', poiId: terminal.id });
    expect(hack.ok).toBe(true);
    s = hack.state;
    expect(objectivePhase(s)).toBe('extract');
    expect(s.outcome).toBe('ongoing');
    // Everyone home: each soldier evacuates, the last one ends the battle.
    const lz = map.landingZone ?? [];
    const soldiers = s.units.filter((u) => u.team === 'player');
    soldiers.forEach((u, i) => (u.pos = { ...(lz[i] as { x: number; y: number }) }));
    soldiers.forEach((u, i) => {
      const r = applyAction(s, { type: 'evac', unitId: u.id });
      expect(r.ok).toBe(true);
      s = r.state;
      expect(s.outcome).toBe(i === soldiers.length - 1 ? 'victory' : 'ongoing');
    });
  });
});
