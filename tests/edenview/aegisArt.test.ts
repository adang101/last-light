import { describe, expect, it } from 'vitest';
import {
  ALERT_TIERS,
  CARD,
  FRAMES,
  HEX_DIRS,
  ICON,
  INTERCEPT_OUTCOMES,
  MARKER,
  MODEL,
  RUN_ORDER_ICONS,
  SHUTTLE,
  UPGRADE_ICONS,
  edenKeys,
  edenTextures,
  wallLayers,
} from '../../src/game/eden/art';
import { interceptLayout } from '../../src/game/eden/aegisDecals';
import { drawEdenSpec, placeholderEdenSpecs } from '../../src/game/eden/placeholderArt';
import { planMap } from '../../src/game/eden/mapPlan';
import { EDEN_ART_VERSION, edenJobs } from '../../src/game/art3d/eden/bake';
import { HEX_DIRECTIONS, hexKey, range } from '../../src/shared/eden/hex';
import type { EdenHex } from '../../src/shared/colony';

/** A 2D context that accepts every call and gradient, and counts the drawing it was asked for. */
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

const M3D_KEY =
  /^eden\.(wall|contested|attack|aegis|intercept|order|upgrade|icon|alert|improvement\.(wall|turret_nest))\b/;

describe('Eden art contract: the Aegis answers (M3d)', () => {
  it('bumps the art version and bakes every contract key at its frame', () => {
    expect(EDEN_ART_VERSION).toBeGreaterThanOrEqual(3);
    const jobs = new Map(edenJobs().map((j) => [j.key, j.frame]));
    const tex = edenTextures();
    expect(jobs.size).toBe(tex.length);
    for (const t of tex) expect(jobs.get(t.key), t.key).toBe(t.frame);
    const whats = edenJobs().map((j) => j.what);
    expect(new Set(whats).size).toBe(whats.length);
  });

  it('gives every M3d piece the frame its use needs', () => {
    const frame = new Map(edenTextures().map((t) => [t.key, t.frame]));
    for (let d = 0; d < HEX_DIRS; d++) expect(frame.get(edenKeys.wallSegment(d))).toBe('model');
    expect(frame.get(edenKeys.wallCore)).toBe('model');
    expect(frame.get(edenKeys.contested(0))).toBe('decal');
    expect(frame.get(edenKeys.attackWarning)).toBe('model');
    expect(frame.get(edenKeys.aegisLaunch)).toBe('model');
    expect(frame.get(edenKeys.aegisInbound)).toBe('shuttle');
    expect(frame.get(edenKeys.aegisForce)).toBe('marker');
    for (const o of INTERCEPT_OUTCOMES) expect(frame.get(edenKeys.intercept(o))).toBe('card');
    for (const o of RUN_ORDER_ICONS) expect(frame.get(edenKeys.runOrder(o))).toBe('icon');
    for (const u of UPGRADE_ICONS) expect(frame.get(edenKeys.upgrade(u))).toBe('icon');
    for (const t of ALERT_TIERS) expect(frame.get(edenKeys.alertTier(t))).toBe('icon');
    expect(frame.get(edenKeys.lock)).toBe('icon');
    // Off-board frames are centred; the strike force is a marker like the squad.
    expect(CARD.anchor).toEqual({ x: CARD.w / 2, y: CARD.h / 2 });
    expect(ICON.anchor).toEqual({ x: ICON.w / 2, y: ICON.h / 2 });
    expect(FRAMES.marker).toBe(MARKER);
    expect(FRAMES.shuttle).toBe(SHUTTLE);
    expect(FRAMES.model).toBe(MODEL);
  });

  it('the placeholder draws every M3d piece', () => {
    const specs = placeholderEdenSpecs().filter((s) => M3D_KEY.test(s.key));
    expect(specs.length).toBe(edenTextures().filter((t) => M3D_KEY.test(t.key)).length);
    for (const spec of specs) {
      const { ctx, calls } = recordingContext();
      drawEdenSpec(ctx, 2, spec);
      expect(calls(), spec.key).toBeGreaterThan(0);
    }
  });

  it('orders a Wall edge-aware: back segments, the post, front segments; a full ring when no edge is open', () => {
    expect(wallLayers([])).toEqual([edenKeys.improvement('wall')]);
    expect(wallLayers([5, 1, 4, 0])).toEqual([
      edenKeys.wallSegment(1),
      edenKeys.wallSegment(0),
      edenKeys.wallCore,
      edenKeys.wallSegment(4),
      edenKeys.wallSegment(5),
    ]);
    expect(wallLayers([2, 2, 9])).toEqual([edenKeys.wallSegment(2), edenKeys.wallCore]);
    const all = wallLayers([0, 1, 2, 3, 4, 5]);
    expect(all).toHaveLength(7);
    expect(all.indexOf(edenKeys.wallCore)).toBe(4);
  });

  it('keeps every interception card actor on the card', () => {
    for (const o of INTERCEPT_OUTCOMES) {
      const L = interceptLayout(o);
      for (const p of [L.shuttle, ...L.drones]) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(CARD.w);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(CARD.h);
      }
    }
    expect(interceptLayout('shot_down').shuttle.state).toBe('broken');
    expect(interceptLayout('damaged').shuttle.state).toBe('damaged');
    expect(interceptLayout('evaded').bolts.every((b) => !b.hit)).toBe(true);
  });
});

describe('planMap: Walls and Contested hexes', () => {
  const ring = (): EdenHex[] =>
    range({ q: 0, r: 0 }, 2).map((c) => ({
      q: c.q,
      r: c.r,
      region: 'ashfall_canyon',
      terrain: 'flats',
      river: false,
      revealed: true,
    }));

  it('stands a Wall on its open edges only', () => {
    const hexes = ring();
    const held = range({ q: 0, r: 0 }, 1).map((c) => hexKey(c.q, c.r));
    const east = hexes.find((h) => h.q === 1 && h.r === 0)!;
    east.improvement = 'wall';
    const plan = planMap({ hexes, settlements: [{ q: 0, r: 0, held }] }).find(
      (p) => p.key === '1,0',
    )!;
    const keys = plan.layers.map((l) => l.key);
    const segs = keys.filter((k) => /^eden\.wall\.\d$/.test(k));
    // (1,0) on a radius-1 holding: its edges towards (0,0), (0,1) and (1,-1) stay inside.
    expect(segs.length).toBe(3);
    expect(keys).toContain(edenKeys.wallCore);
    expect(keys).not.toContain(edenKeys.improvement('wall'));
    for (const k of segs) {
      const d = Number(k.split('.').pop());
      const n = HEX_DIRECTIONS[d]!;
      expect(held).not.toContain(hexKey(1 + n.q, 0 + n.r));
      expect(keys).toContain(edenKeys.border(d));
    }
    // A wall whose land grew past it draws its full ring.
    const wide = range({ q: 0, r: 0 }, 2).map((c) => hexKey(c.q, c.r));
    const inner = planMap({ hexes, settlements: [{ q: 0, r: 0, held: wide }] }).find(
      (p) => p.key === '1,0',
    )!;
    expect(inner.layers.at(-1)!.key).toBe(edenKeys.improvement('wall'));
  });

  it('lays the Contested overlay after the edges and before the model, breathing', () => {
    const hexes = ring();
    const h = hexes.find((x) => x.q === 1 && x.r === 0)!;
    h.contested = { left: 60, force: 4 };
    h.improvement = 'farm';
    const held = range({ q: 0, r: 0 }, 1).map((c) => hexKey(c.q, c.r));
    const before = planMap({ hexes: ring(), settlements: [{ q: 0, r: 0, held }] }).find(
      (p) => p.key === '1,0',
    )!;
    const plan = planMap({ hexes, settlements: [{ q: 0, r: 0, held }] }).find(
      (p) => p.key === '1,0',
    )!;
    const keys = plan.layers.map((l) => l.key);
    const at = keys.indexOf(edenKeys.contested(0));
    const lastEdge = Math.max(...keys.map((k, i) => (/^eden\.border\.\d$/.test(k) ? i : -1)));
    expect(at).toBeGreaterThan(lastEdge);
    expect(at).toBeLessThan(keys.indexOf(edenKeys.improvement('farm')));
    expect(plan.layers[at]!.pulse).toBe(true);
    expect(plan.sig).not.toBe(before.sig);
  });
});
