import { describe, expect, it, vi } from 'vitest';
import { ELIMINATE, HACK_RELAY, MISSIONS } from '../../src/data/mapgen/missions';
import { StageError, blueprintGrid, walkDistances } from '../../src/shared/mapgen/stage-util';
import { missionStage } from '../../src/shared/mapgen/mission';
import { makeBlueprint } from './helpers';

// Many-seed generator sweeps: allow for slower CI machines (each map is ~15-25 ms locally).
vi.setConfig({ testTimeout: 60_000 });

describe('mission stage', () => {
  it('hack_relay places a far terminal, an LZ extraction and an interact objective', () => {
    let placed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const bp = makeBlueprint(seed);
      try {
        missionStage(bp, seed, HACK_RELAY);
      } catch (e) {
        expect(e).toBeInstanceOf(StageError);
        continue;
      }
      placed++;
      const terminal = bp.pois.find((p) => p.tag === 'terminal');
      const extraction = bp.pois.find((p) => p.tag === 'extraction');
      expect(terminal).toBeDefined();
      expect(extraction?.area).toEqual(bp.landingZone);
      const dist = walkDistances(blueprintGrid(bp), bp.landingZone);
      expect(dist[terminal!.pos.y]![terminal!.pos.x]).toBeGreaterThanOrEqual(26);
      expect(terminal).toMatchObject({ guards: 2, guardRadius: 9 });
      expect(bp.mission).toMatchObject({
        type: 'hack_relay',
        objectiveKey: 'mission.hack_relay.objective',
        objective: {
          kind: 'interact',
          poiId: terminal!.id,
          thenExtract: true,
          extractionPoiId: extraction!.id,
        },
      });
      expect(bp.sockets.find((s) => s.id === terminal!.socketId)?.usedBy).toBe(terminal!.id);
    }
    expect(placed).toBeGreaterThan(50);
  });

  it('eliminate needs no sockets: its only POI is the evac zone on the landing zone', () => {
    const bp = makeBlueprint(3, { poiTags: [] });
    missionStage(bp, 3, ELIMINATE);
    expect(bp.pois.map((p) => p.tag)).toEqual(['extraction']);
    expect(bp.pois[0]?.socketId).toBe('lz');
    expect(bp.mission?.objective).toEqual({ kind: 'eliminate' });
  });

  it('is deterministic and re-runnable on the same blueprint', () => {
    const a = makeBlueprint(7);
    const b = makeBlueprint(7);
    missionStage(a, 99, HACK_RELAY);
    missionStage(b, 99, HACK_RELAY);
    expect(a.pois).toEqual(b.pois);
    missionStage(a, 99, HACK_RELAY);
    expect(a.pois).toEqual(b.pois);
    const c = makeBlueprint(7);
    missionStage(c, 100, HACK_RELAY);
    expect(MISSIONS.length).toBe(2);
  });

  it('fails clearly (StageError + log) when no socket fits', () => {
    const none = makeBlueprint(5, { poiTags: ['cache'] });
    expect(() => missionStage(none, 1, HACK_RELAY)).toThrow(StageError);
    expect(() => missionStage(none, 1, HACK_RELAY)).toThrow(/no 'terminal' socket fits/);
    expect(none.log.join('\n')).toMatch(/hack_relay/);
    // Sockets exist but the distance band is impossible.
    const far = makeBlueprint(5);
    const def = {
      ...HACK_RELAY,
      pois: [{ tag: 'terminal' as const, count: 1, minDistFromLz: 500 }],
    };
    expect(() => missionStage(far, 1, def)).toThrow(/within 500\.\.any/);
    // Guards needed but no pod socket nearby.
    const lonely = makeBlueprint(5, { podSockets: false });
    expect(() => missionStage(lonely, 1, HACK_RELAY)).toThrow(/guard socket/);
  });
});
