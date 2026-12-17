import { describe, expect, it } from 'vitest';
import { ROOMS } from '../../src/data/colony/rooms';
import { MEDBAY_CAPACITY_PER_CELL, SHIELD_CHARGES } from '../../src/data/vault/balance';
import { STOCK_IDS } from '../../src/shared/colony/types';
import {
  CELL_W,
  LAB_ACTIVE_FRAMES,
  ROOM_H,
  STOCK_ICON,
  STOCK_ICON_SIZES,
  colonyKeys,
  labActiveTextures,
  medbayBeds,
  roomArtTiers,
  shieldCapacitors,
  stockTextures,
} from '../../src/game/colony/art';
import { paintResearchRoomKey } from '../../src/game/colony/researchArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { COLONY_ART_VERSION, colonyJobs } from '../../src/game/art3d/colony/bake';

function recordingContext() {
  let calls = 0;
  const target: Record<string, unknown> = {};
  const grad = () => ({ addColorStop: () => undefined });
  const ctx = new Proxy(target, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return grad;
      if (prop in t) return t[prop];
      return () => {
        calls++;
      };
    },
    set(t, prop: string, value) {
      t[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls: () => calls };
}

describe('colony art contract: research and salvage (M4a)', () => {
  it('has tier 3 art for every room that upgrades, and none for the fixed rooms', () => {
    const jobs = new Map(colonyJobs().map((j) => [j.key, j]));
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    for (const def of ROOMS) {
      const t3 = colonyKeys.room(def.id, 3, def.minCells);
      expect(roomArtTiers(def).includes(3), def.id).toBe(!def.fixed);
      expect(jobs.has(t3), def.id).toBe(!def.fixed);
      expect(specs.has(t3), def.id).toBe(!def.fixed);
    }
    expect(COLONY_ART_VERSION).toBeGreaterThanOrEqual(18);
  });

  it('bakes and paints the lab overlay and the stock icons at their sizes', () => {
    const jobs = new Map(colonyJobs().map((j) => [j.key, j]));
    const specs = new Map(placeholderSpecs().map((s) => [s.key, s]));
    expect(labActiveTextures()).toHaveLength(3 * LAB_ACTIVE_FRAMES);
    expect(stockTextures()).toHaveLength(STOCK_IDS.length * STOCK_ICON_SIZES.length);
    expect(STOCK_IDS).toContain('salvage');
    for (const t of [...labActiveTextures(), ...stockTextures()]) {
      expect([jobs.get(t.key)?.w, jobs.get(t.key)?.h], t.key).toEqual([t.w, t.h]);
      expect(specs.has(t.key), t.key).toBe(true);
      const { ctx, calls } = recordingContext();
      expect(paintResearchRoomKey(ctx, t.key), t.key).toBe(true);
      expect(calls(), t.key).toBeGreaterThan(0);
    }
    for (const id of STOCK_IDS) {
      const bar = stockTextures().find((t) => t.key === colonyKeys.stock(id, 'bar'))!;
      expect([bar.w, bar.h]).toEqual([STOCK_ICON.bar, STOCK_ICON.bar]);
    }
    expect(paintResearchRoomKey(recordingContext().ctx, 'colony.nope.1')).toBe(false);
  });

  it('puts a bed or pod per Medbay place at tier 3, inside the room', () => {
    for (const cells of [1, 2, 3]) {
      const t3 = medbayBeds(cells, 3);
      expect(t3).toHaveLength(cells * MEDBAY_CAPACITY_PER_CELL[2]);
      for (const b of t3) {
        expect(b.x).toBeGreaterThan(0);
        expect(b.x).toBeLessThan(cells * CELL_W);
        expect(b.y).toBeLessThan(ROOM_H);
      }
      const xs = t3.map((b) => b.x);
      expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    }
  });

  it('shows one Shield Array capacitor per charge the tier can hold', () => {
    for (const tier of [1, 2, 3] as const) {
      // tier 1 and 2 share the two-capacitor room art
      expect(shieldCapacitors(tier).length).toBe(tier === 3 ? SHIELD_CHARGES[2] : 2);
      for (const c of shieldCapacitors(tier)) {
        expect(c.x).toBeGreaterThan(0);
        expect(c.x).toBeLessThan(2 * CELL_W);
      }
    }
  });
});
