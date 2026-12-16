import { describe, expect, it } from 'vitest';
import {
  CELL_H,
  CELL_W,
  FX_H,
  FX_W,
  INCIDENT_ICONS,
  LANCE_H,
  LANCE_W,
  ROOM_H,
  SHIELD_CAPACITORS,
  SLAB_H,
  VIGIL_H,
  VIGIL_W,
  WARN_H,
  WARN_PLATE,
  WARN_W,
  colonyKeys,
  incidentTextures,
  medbayBeds,
} from '../../src/game/colony/art';
import { paintIncidentKey } from '../../src/game/colony/incidentArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { COLONY_ART_VERSION, colonyJobs } from '../../src/game/art3d/colony/bake';
import type { IncidentKind } from '../../src/shared/colony/types';

const INCIDENT_KINDS: readonly IncidentKind[] = [
  'fire',
  'breach',
  'surge',
  'boarding',
  'lamprey',
  'probe',
];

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

describe('colony art contract: vault incidents (M3e)', () => {
  it('lists every incident texture once, at its contract size', () => {
    const tex = incidentTextures();
    const keys = tex.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    const size = new Map(tex.map((t) => [t.key, [t.w, t.h]]));
    expect(size.get(colonyKeys.fire(0))).toEqual([FX_W, FX_H]);
    expect(size.get(colonyKeys.lance(3))).toEqual([LANCE_W, LANCE_H]);
    expect(LANCE_H).toBe(2 * CELL_H + SLAB_H);
    for (const n of [1, 2, 3]) {
      expect(size.get(colonyKeys.wrecked(n))).toEqual([n * CELL_W, ROOM_H]);
      expect(size.get(colonyKeys.repair(n))).toEqual([n * CELL_W, ROOM_H]);
    }
    expect(size.get(colonyKeys.warning(0))).toEqual([WARN_W, WARN_H]);
    expect(size.get(colonyKeys.vigil(2))).toEqual([VIGIL_W, VIGIL_H]);
    expect(WARN_PLATE.x + WARN_PLATE.w).toBeLessThanOrEqual(WARN_W);
    expect(WARN_PLATE.y + WARN_PLATE.h).toBeLessThanOrEqual(WARN_H);
  });

  it('has an icon for every incident kind and the lance', () => {
    for (const k of INCIDENT_KINDS) expect(INCIDENT_ICONS).toContain(k);
    expect(INCIDENT_ICONS).toContain('lance');
  });

  it('bakes every incident key (repair scaffolds in 3D) under a new art version', () => {
    expect(COLONY_ART_VERSION).toBeGreaterThanOrEqual(17);
    const jobs = new Map(colonyJobs().map((j) => [j.key, j]));
    for (const t of incidentTextures()) {
      const j = jobs.get(t.key);
      expect(j, t.key).toBeDefined();
      expect([j!.w, j!.h], t.key).toEqual([t.w, t.h]);
    }
    expect(jobs.get(colonyKeys.repair(2))!.what).toBe('repair:2');
    const whats = colonyJobs().map((j) => j.what);
    expect(new Set(whats).size).toBe(whats.length);
  });

  it('the placeholder covers every incident key, and every painter draws', () => {
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    for (const t of incidentTextures()) {
      expect(specs.has(t.key), t.key).toBe(true);
      if (t.key.startsWith('colony.repair.')) continue;
      const { ctx, calls } = recordingContext();
      expect(paintIncidentKey(ctx, t.key), t.key).toBe(true);
      expect(calls(), t.key).toBeGreaterThan(0);
    }
    expect(paintIncidentKey(recordingContext().ctx, 'colony.nope.0')).toBe(false);
  });

  it('puts one Medbay bed per cell at tier 1 and two at tier 2, inside the room', () => {
    for (const cells of [1, 2, 3]) {
      const t1 = medbayBeds(cells, 1);
      const t2 = medbayBeds(cells, 2);
      expect(t1).toHaveLength(cells);
      expect(t2).toHaveLength(cells * 2);
      for (const b of [...t1, ...t2]) {
        expect(b.x).toBeGreaterThan(0);
        expect(b.x).toBeLessThan(cells * CELL_W);
        expect(b.y).toBeLessThan(ROOM_H);
      }
      const xs = t2.map((b) => b.x);
      expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    }
  });

  it('keeps the Shield Array capacitors inside a 2-cell room', () => {
    for (const c of SHIELD_CAPACITORS) {
      expect(c.x).toBeGreaterThan(0);
      expect(c.x).toBeLessThan(2 * CELL_W);
    }
  });
});
