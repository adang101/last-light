import { describe, expect, it, vi } from 'vitest';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { KINDLING_RECOVERY, MISSIONS } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { BATTLE_MISSION } from '../../src/data/missions/garrison';
import {
  applyAction,
  createBattle,
  missionVictory,
  objectivePhase,
  survivorsSaved,
  validateMap,
} from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import { mapSurvivors } from '../../src/shared/kindlings/states';
import { generateMapReport } from '../../src/shared/mapgen/generate';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';
import { blueprintGrid, euclid, walkDistances } from '../../src/shared/mapgen/stage-util';
import type { GenerateReport } from '../../src/shared/mapgen/generate';

// 200-seed sweeps per biome (each map is ~20 ms locally; CI is ~3x slower).
vi.setConfig({ testTimeout: 60_000 });

const deps = {
  registry: MAPGEN_REGISTRY,
  missions: MISSIONS,
  podTemplates: POD_TEMPLATES,
  missionStage,
  podStage,
};
/** The four biomes a recovery is fought in: Ashfall Canyon, the colony outskirts, Silverrun farmland, the precursor site. */
const BIOMES = ['canyon', 'outskirts', 'farmland', 'vael_site'] as const;
const SEEDS = 200;

const gen = (biome: string, seed: number, survivors = seed % 5): GenerateReport =>
  generateMapReport(
    {
      seed,
      biome,
      missionType: 'kindling_recovery',
      difficulty: 1 + (seed % 5),
      survivors,
      size: { width: 56, height: 56 },
    },
    deps,
  );

describe('the Kindling recovery map type', () => {
  it('is the hand-played recovery mission, and the pod pickup stays a plain clear', () => {
    expect(BATTLE_MISSION.recovery).toBe('kindling_recovery');
    expect(BATTLE_MISSION.pickup).toBe('eliminate');
    expect(MISSIONS).toContain(KINDLING_RECOVERY);
  }, 60_000);

  for (const biome of BIOMES) {
    it(`generates for ${biome} over ${SEEDS} seeds and never falls back`, () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const r = gen(biome, seed);
        const where = `${biome} seed ${seed}`;
        expect(r.map.gen.fallback, `${where}: ${JSON.stringify(r.failures.at(-1))}`).toBe(false);
        expect(validateMap(r.map), where).toEqual([]);
        expect(r.map.mission.type).toBe('kindling_recovery');
      }
    });

    it(`puts the wreck in its crash-site parcel, 24+ walking tiles out, guarded, in ${biome}`, () => {
      for (let seed = 1; seed <= 60; seed++) {
        const r = gen(biome, seed);
        const bp = r.blueprint;
        const where = `${biome} seed ${seed}`;
        expect(bp, where).toBeDefined();
        if (!bp) continue;
        const wreck = bp.pois.find((p) => p.tag === 'wreck');
        expect(wreck, where).toBeDefined();
        if (!wreck) continue;
        // On the crash-site parcel.
        const socket = bp.sockets.find((s) => s.id === wreck.socketId);
        expect(socket?.parcelId, where).toBe(`crash_site_${biome}`);
        // Far from the landing zone on foot.
        const dist = walkDistances(blueprintGrid(bp), bp.landingZone);
        expect(dist[wreck.pos.y]?.[wreck.pos.x] ?? 0, where).toBeGreaterThanOrEqual(24);
        // A scavenger pod stands on it.
        const near = bp.pods.filter((p) =>
          p.units.some((u) => euclid(u.pos, wreck.pos) <= (wreck.guardRadius ?? 7)),
        );
        expect(near.length, where).toBeGreaterThanOrEqual(1);
        expect(
          bp.pods.some((p) => p.guard?.poiId === wreck.id),
          where,
        ).toBe(true);
      }
    });
  }

  it('is a 1 AP pull from the cockpit that wakes the pods, then evac or clear', () => {
    const { map } = gen('canyon', 5);
    const wreck = map.pois.find((p) => p.tag === 'wreck')!;
    const zone = map.pois.find((p) => p.tag === 'extraction')!;
    expect(map.mission.objective).toEqual({
      kind: 'interact',
      poiId: wreck.id,
      thenExtract: true,
      extractionPoiId: zone.id,
      wakesPods: true,
    });
    expect(map.mission.objectiveKey).toBe('mission.kindling_recovery.objective');
  }, 60_000);

  it('drops a Mote swarm at the far edge every 4 turns', () => {
    for (const biome of BIOMES) {
      for (let seed = 1; seed <= 20; seed++) {
        const { map } = gen(biome, seed);
        const w = map.reinforcements!;
        expect(w, `${biome} ${seed}`).toBeDefined();
        expect([w.firstTurn, w.every, w.defId, w.count]).toEqual([4, 4, 'mote', 3]);
        expect(w.spawns.length).toBeGreaterThanOrEqual(w.count);
        const lz = map.landingZone!;
        for (const s of w.spawns) {
          expect(Math.min(s.x, s.y, map.width - 1 - s.x, map.height - 1 - s.y)).toBeLessThan(3);
          expect(lz.some((p) => euclid(p, s) < 14)).toBe(false);
        }
      }
    }
  }, 60_000);

  it('seats 0 to 4 survivors beside the wreck, and none for a Lost crew', () => {
    for (const biome of BIOMES) {
      for (let seed = 1; seed <= 30; seed++) {
        for (const n of [0, 1, 2, 3, 4]) {
          const { map } = gen(biome, seed, n);
          const wreck = map.pois.find((p) => p.tag === 'wreck')!;
          const crew = map.pois.filter((p) => p.tag === 'survivor');
          expect(crew, `${biome} ${seed} n${n}`).toHaveLength(n);
          for (const c of crew) expect(euclid(c.pos, wreck.pos)).toBeLessThanOrEqual(4);
          expect(new Set(crew.map((c) => `${c.pos.x},${c.pos.y}`)).size).toBe(n);
        }
      }
    }
    expect(gen('canyon', 3, 9).map.pois.filter((p) => p.tag === 'survivor')).toHaveLength(4);
    expect(gen('canyon', 3, -2).map.pois.filter((p) => p.tag === 'survivor')).toHaveLength(0);
  }, 60_000);

  it('is deterministic: the same params give the same map', () => {
    for (const biome of BIOMES) {
      expect(gen(biome, 11, 3).map).toEqual(gen(biome, 11, 3).map);
    }
  }, 60_000);
});

/** Teleport soldier `id` next to a tile (the battle is about rules here, not about walking the map). */
function place(s: BattleState, id: string, to: { x: number; y: number }): void {
  (s.units.find((u) => u.id === id) as { pos: { x: number; y: number } }).pos = { ...to };
}
const endRound = (s: BattleState): BattleState => {
  const r = applyAction(s, { type: 'endTurn' });
  expect(r.ok).toBe(true);
  return r.state;
};

describe('the Kindling recovery battle', () => {
  it('the black box is a 1 AP pull that wakes every dormant pod', () => {
    const { map } = gen('farmland', 4, 2);
    let s = createBattle({ seed: 4, map });
    expect(objectivePhase(s)).toBe('interact');
    expect(s.pods.some((p) => !p.active)).toBe(true);
    const wreck = map.pois.find((p) => p.tag === 'wreck')!;
    place(s, 's1', wreck.pos);
    const ap = s.units.find((u) => u.id === 's1')!.ap;
    const pull = applyAction(s, { type: 'interact', unitId: 's1', poiId: wreck.id });
    expect(pull.ok).toBe(true);
    s = pull.state;
    expect(s.units.find((u) => u.id === 's1')!.ap).toBe(ap - 1);
    expect(s.objectiveDone).toBe(true);
    expect(s.pods.every((p) => p.active)).toBe(true);
    expect(pull.events.some((e) => e.type === 'objective_complete')).toBe(true);
    expect(objectivePhase(s)).toBe('extract');
  }, 60_000);

  it('a Mote swarm lands every 4 turns, six waves at most', () => {
    const { map } = gen('canyon', 9, 0);
    let s = createBattle({ seed: 9, map });
    // Keep the squad out of harm's way: only the schedule is under test.
    const waves: number[] = [];
    for (let round = 1; round <= 30 && s.outcome === 'ongoing'; round++) {
      const before = s.reinforce?.waves ?? 0;
      s = endRound(s);
      if ((s.reinforce?.waves ?? 0) > before) waves.push(round);
    }
    expect(waves.slice(0, 3)).toEqual([4, 8, 12]);
    expect(waves.length).toBeLessThanOrEqual(6);
  }, 60_000);

  it('survivors wait, follow the nearest soldier, and are saved in the evac zone', () => {
    const { map } = gen('outskirts', 6, 3);
    let s = createBattle({ seed: 6, map });
    // Only the survivors' rules are under test: no Vael on the board.
    s.units = s.units.filter((u) => u.team === 'player');
    s.pods = [];
    delete s.reinforce;
    expect(s.survivors).toHaveLength(3);
    expect(s.survivors!.every((x) => x.status === 'waiting')).toBe(true);
    const wreck = map.pois.find((p) => p.tag === 'wreck')!;
    const zone = map.pois.find((p) => p.tag === 'extraction')!;
    // Nobody near: they stay put.
    s = endRound(s);
    expect(s.survivors!.every((x) => x.status === 'waiting')).toBe(true);
    // A soldier arrives: they take the lead.
    place(s, 's1', wreck.pos);
    s = endRound(s);
    expect(s.survivors!.every((x) => x.status === 'following')).toBe(true);
    // The soldier walks home; the survivors follow and, once a soldier stands in the zone, step in.
    place(s, 's1', zone.pos);
    for (let i = 0; i < 40 && survivorsSaved(s) < 3 && s.outcome === 'ongoing'; i++) {
      place(s, 's1', zone.pos);
      s = endRound(s);
    }
    expect(survivorsSaved(s)).toBe(3);
  }, 60_000);

  it('is won with the box out and every survivor at the extraction point, not by clearing the map', () => {
    const { map } = gen('outskirts', 6, 3);
    const s = createBattle({ seed: 6, map });
    s.units = s.units.filter((u) => u.team === 'player');
    s.pods = [];
    delete s.reinforce;
    s.objectiveDone = true; // the box is out and the map is clear
    expect(s.survivors).toHaveLength(3);
    expect(missionVictory(s)).toBe(false);
    for (const sv of s.survivors!) sv.status = 'out';
    expect(missionVictory(s)).toBe(true);
    s.survivors![0]!.status = 'waiting';
    expect(missionVictory(s)).toBe(false);
  }, 60_000);

  it('the last soldier out takes the survivors in or beside the zone with the squad', () => {
    const { map } = gen('outskirts', 6, 3);
    let s = createBattle({ seed: 6, map });
    s.units = s.units.filter((u) => u.team === 'player');
    s.pods = [];
    delete s.reinforce;
    s.objectiveDone = true;
    const zone = map.pois.find((p) => p.tag === 'extraction')!;
    const wreck = map.pois.find((p) => p.tag === 'wreck')!;
    const [a, b, c] = s.survivors!;
    // one has reached the zone's edge, two wait at the wreck
    const beside =
      zone.area.find((p) => zone.area.every((q) => q.x !== p.x + 1 || q.y !== p.y)) ?? zone.pos;
    a!.pos = { ...beside };
    a!.status = 'following';
    b!.pos = { ...wreck.pos };
    c!.pos = { ...wreck.pos };
    const soldiers = s.units.filter((u) => u.team === 'player');
    for (const u of soldiers) {
      place(s, u.id, zone.pos);
      const r = applyAction(s, { type: 'evac', unitId: u.id });
      expect(r.ok, u.id).toBe(true);
      s = r.state;
      if (u !== soldiers.at(-1)) expect(survivorsSaved(s)).toBe(0); // only the last one out takes them
    }
    expect(survivorsSaved(s)).toBe(1);
    expect(s.survivors![0]!.status).toBe('out');
    expect(s.survivors!.filter((x) => x.status === 'waiting')).toHaveLength(2);
  }, 60_000);

  it('a Lost crew has none: the map seats no survivors and the battle carries none', () => {
    const { map } = gen('vael_site', 2, 0);
    const s = createBattle({ seed: 2, map });
    expect(s.survivors).toBeUndefined();
    expect(survivorsSaved(s)).toBe(0);
  }, 60_000);

  it('seats one survivor for each 30 alive at the wreck, one to four, none when Lost', () => {
    expect(mapSurvivors(undefined)).toBe(0);
    expect(mapSurvivors({ survivors: 0, fate: 'lost' })).toBe(0);
    expect(mapSurvivors({ survivors: 90, fate: 'lost' })).toBe(0);
    expect(mapSurvivors({ survivors: 12, fate: 'survived' })).toBe(1);
    expect(mapSurvivors({ survivors: 31, fate: 'survived' })).toBe(2);
    expect(mapSurvivors({ survivors: 135, fate: 'survived' })).toBe(4);
    expect(mapSurvivors({ survivors: 900, fate: 'survived' })).toBe(4);
  }, 60_000);
});
