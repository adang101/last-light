import { describe, expect, it, vi } from 'vitest';
import { HACK_RELAY, ELIMINATE } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { canSeeFrom, VISION_RANGE } from '../../src/shared/battle';
import {
  StageError,
  blueprintGrid,
  probeState,
  walkDistances,
} from '../../src/shared/mapgen/stage-util';
import { missionStage } from '../../src/shared/mapgen/mission';
import { HARD_MIN_SPACING, podBudget, podStage } from '../../src/shared/mapgen/pods';
import type { Blueprint, MissionTypeDef } from '../../src/shared/mapgen/types';
import { makeBlueprint } from './helpers';

// Many-seed generator sweeps: allow for slower CI machines (each map is ~15-25 ms locally).
vi.setConfig({ testTimeout: 60_000 });

const COST: Record<string, number> = Object.fromEntries(POD_TEMPLATES.map((t) => [t.id, t.cost]));

function build(seed: number, difficulty: number, def: MissionTypeDef): Blueprint | null {
  const bp = makeBlueprint(seed, { difficulty });
  try {
    missionStage(bp, seed, def);
    podStage(bp, seed + 1, POD_TEMPLATES);
  } catch (e) {
    if (e instanceof StageError) return null;
    throw e;
  }
  return bp;
}

function check(bp: Blueprint): { nearest: number[] } {
  const grid = blueprintGrid(bp);
  const probe = probeState(grid);
  const dist = walkDistances(grid, bp.landingZone);
  const seen = new Set<string>();
  const nearest: number[] = [];
  expect(bp.pods.length).toBeGreaterThanOrEqual(5);
  expect(bp.pods.length).toBeLessThanOrEqual(8);
  for (const pod of bp.pods) {
    expect(pod.units.length).toBeGreaterThan(0);
    expect(pod.units.filter((u) => u.leader)).toHaveLength(1);
    expect(pod.units[0]?.leader).toBe(true);
    for (const u of pod.units) {
      const k = `${u.pos.x},${u.pos.y}`;
      expect(seen.has(k), `overlap at ${k}`).toBe(false);
      seen.add(k);
      expect(['.', '^']).toContain(bp.terrain[u.pos.y]![u.pos.x]);
      expect(Number.isFinite(dist[u.pos.y]![u.pos.x])).toBe(true);
      for (const l of bp.landingZone) {
        expect(canSeeFrom(probe, l, u.pos, VISION_RANGE)).toBe(false);
        expect(canSeeFrom(probe, u.pos, l, VISION_RANGE)).toBe(false);
      }
      for (const poi of bp.pois) expect(`${poi.pos.x},${poi.pos.y}`).not.toBe(k);
    }
    for (const w of pod.patrol ?? []) {
      expect(Number.isFinite(dist[w.y]![w.x])).toBe(true);
      expect(['.', '^']).toContain(bp.terrain[w.y]![w.x]);
    }
  }
  const leaders = bp.pods.map((p) => p.units[0]!.pos);
  for (let i = 0; i < leaders.length; i++) {
    let near = Infinity;
    for (let j = 0; j < leaders.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(leaders[i]!.x - leaders[j]!.x, leaders[i]!.y - leaders[j]!.y);
      near = Math.min(near, d);
      const sameGuard = bp.pods[i]!.guard && bp.pods[i]!.guard!.poiId === bp.pods[j]!.guard?.poiId;
      if (!sameGuard) expect(d).toBeGreaterThanOrEqual(HARD_MIN_SPACING);
    }
    nearest.push(near);
  }
  // Weakest pod nearest the LZ (guards excluded: they hold the strongest templates).
  const costOf = (i: number) =>
    bp.pods[i]!.units.reduce((a, u) => a + ({ mote: 1, skitter: 2, warden: 4 }[u.defId] ?? 0), 0);
  const lzDist = bp.pods.map((p) => dist[p.units[0]!.pos.y]![p.units[0]!.pos.x]!);
  const free = bp.pods.map((_, i) => i).filter((i) => !bp.pods[i]!.guard);
  const nearestFree = free.sort((a, b) => lzDist[a]! - lzDist[b]!)[0]!;
  for (const i of free) expect(costOf(nearestFree)).toBeLessThanOrEqual(costOf(i));
  return { nearest };
}

describe('pod stage', () => {
  it('keeps the invariants over many seeds, difficulties and missions', () => {
    let built = 0;
    let spaced = 0;
    let pairs = 0;
    for (const def of [ELIMINATE, HACK_RELAY]) {
      for (let difficulty = 1; difficulty <= 5; difficulty++) {
        for (let seed = 1; seed <= 25; seed++) {
          const bp = build(seed * 7 + difficulty, difficulty, def);
          if (!bp) continue;
          built++;
          const { nearest } = check(bp);
          for (const d of nearest) {
            pairs++;
            if (d >= 12 && d <= 20) spaced++;
          }
          // Budget: spent within reach of the allowance (minimum pods can overshoot, never undershoot by a template).
          const spent = bp.pods.reduce(
            (a, p) => a + (COST[templateOf(p.units.map((u) => u.defId))] ?? 0),
            0,
          );
          expect(spent).toBeLessThanOrEqual(podBudget(bp, def.pods?.budgetScale) + 3 * 8);
        }
      }
    }
    expect(built).toBeGreaterThan(200);
    expect(spaced / pairs).toBeGreaterThan(0.75);
  });

  it('guards the terminal: every guard unit within guardRadius', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const bp = build(seed, 2, HACK_RELAY);
      if (!bp) continue;
      const terminal = bp.pois.find((p) => p.tag === 'terminal')!;
      const guards = bp.pods.filter((p) => p.guard?.poiId === terminal.id);
      expect(guards.length).toBeGreaterThanOrEqual(1);
      for (const g of guards)
        for (const u of g.units)
          expect(
            Math.hypot(u.pos.x - terminal.pos.x, u.pos.y - terminal.pos.y),
          ).toBeLessThanOrEqual(g.guard!.radius);
      // Guards hold the strongest pods.
      const strength = (p: (typeof bp.pods)[number]) =>
        p.units.reduce((a, u) => a + ({ mote: 1, skitter: 2, warden: 4 }[u.defId] ?? 0), 0);
      const best = Math.max(...bp.pods.map(strength));
      expect(Math.max(...guards.map(strength))).toBe(best);
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('is deterministic, and some pods patrol while others stay dormant', () => {
    const a = build(11, 3, HACK_RELAY)!;
    const b = build(11, 3, HACK_RELAY)!;
    expect(a.pods).toEqual(b.pods);
    let patrolling = 0;
    let dormant = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const bp = build(seed, 3, ELIMINATE);
      if (!bp) continue;
      for (const p of bp.pods) {
        if (p.patrol) patrolling++;
        else dormant++;
      }
    }
    expect(patrolling).toBeGreaterThan(5);
    expect(dormant).toBeGreaterThan(patrolling);
  });

  it('scales with difficulty and fails clearly without pod sockets', () => {
    const count = (d: number) => {
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const bp = build(seed, d, ELIMINATE);
        if (bp) n += bp.pods.flatMap((p) => p.units).length;
      }
      return n;
    };
    expect(count(5)).toBeGreaterThan(count(1) * 1.5);
    const bp = makeBlueprint(2, { podSockets: false });
    missionStage(bp, 2, ELIMINATE);
    expect(() => podStage(bp, 2, POD_TEMPLATES)).toThrow(StageError);
    expect(bp.log.join()).toMatch(/pods fit/);
  });
});

function templateOf(units: string[]): string {
  const sig = units.join(',');
  return POD_TEMPLATES.find((t) => t.units.join(',') === sig)?.id ?? 'unknown';
}
