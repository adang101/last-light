import { describe, expect, it } from 'vitest';
import { DESCENT_MINUTES } from '../../src/data/missions/balance';
import { markerAt, missionMarkers, missionOverlays } from '../../src/game/squads/missionLayers';
import { dirBetween, originHex, poseOf, routeArms, routeOf } from '../../src/game/squads/routePath';
import { hexToScreen } from '../../src/game/eden/art';
import { edenKeys } from '../../src/game/eden/art';
import { groundMinutes, groundRoute, hexTravelMinutes } from '../../src/shared/colony';
import { HEX_DIRECTIONS, hexDistance, hexKey } from '../../src/shared/eden/hex';
import { departureFor } from '../../src/shared/colony';
import type { Axial } from '../../src/shared/eden/hex';
import { edenIndex } from '../../src/shared/eden/rules';
import { baseWithSquad, hexOf, launch, mission, must, target } from '../missions/helpers';

function field(kind: 'gather' | 'scout' = 'gather', mode: 'auto' | 'manual' = 'auto') {
  const { s, ids } = baseWithSquad(1, 0);
  const hex = target(s, 3, 0, 'canyon');
  const out = must(s, launch(kind, hex, ids.slice(0, 4), mode));
  return { s: out, m: mission(out), hex };
}

describe('route', () => {
  it('walks the same hexes the rules charge for, from any start, over roads and ties', () => {
    const { s } = baseWithSquad(1, 0);
    // a road, a pad, a mountain wall and flat ties all in the way
    hexOf(s, hexKey(1, 0)).improvement = 'road';
    hexOf(s, hexKey(2, 0)).improvement = 'landing_pad';
    hexOf(s, hexKey(0, -1)).terrain = 'mountains';
    hexOf(s, hexKey(1, -1)).terrain = 'forest';
    hexOf(s, hexKey(-1, 1)).improvement = 'road';
    const index = edenIndex(s.eden);
    const starts: Axial[] = [
      { q: 0, r: 0 },
      { q: 2, r: 0 }, // the pad
      { q: 1, r: 0 }, // the road
      { q: -2, r: 3 },
    ];
    const ends: Axial[] = [
      { q: 3, r: 0 },
      { q: -2, r: 3 },
      { q: 0, r: -3 },
      { q: 2, r: -3 },
      { q: 0, r: 0 },
      { q: 1, r: 1 },
    ];
    for (const from of starts) {
      for (const to of ends) {
        const route = groundRoute(index, from, to);
        expect(route.path[0]).toEqual(from);
        expect(route.path[route.path.length - 1]).toEqual(to);
        expect(route.path).toHaveLength(hexDistance(from, to) + 1);
        expect(route.costs).toHaveLength(route.path.length - 1);
        let total = 0;
        route.path.slice(1).forEach((p, i) => {
          const prev = route.path[i]!;
          expect(hexDistance(prev, p)).toBe(1); // each step is one hex nearer the target
          expect(hexDistance(p, to)).toBe(hexDistance(prev, to) - 1);
          const cost = hexTravelMinutes(index.get(hexKey(p.q, p.r))!);
          expect(route.costs[i]).toBe(cost);
          // the step taken is the cheapest of those that close in, ties in the fixed direction order
          const closer = HEX_DIRECTIONS.map((d) => ({ q: prev.q + d.q, r: prev.r + d.r })).filter(
            (n) => hexDistance(n, to) === hexDistance(prev, to) - 1,
          );
          const cheapest = Math.min(
            ...closer.map((n) => hexTravelMinutes(index.get(hexKey(n.q, n.r))!)),
          );
          expect(cost).toBe(cheapest);
          const first = closer.find(
            (n) => hexTravelMinutes(index.get(hexKey(n.q, n.r))!) === cheapest,
          )!;
          expect(p).toEqual(first);
          total += cost;
        });
        expect(route.minutes).toBe(total);
        expect(groundMinutes(index, from, to)).toBe(total);
      }
    }
  });

  it('draws a squad that left from a Landing Pad from the pad, not the base centre', () => {
    const { s, ids } = baseWithSquad(1, 0);
    for (const h of [hexKey(1, 0), hexKey(2, 0)]) hexOf(s, h).terrain = 'flats';
    hexOf(s, hexKey(1, 0)).improvement = 'landing_pad';
    const hex = target(s, 3, 0, 'flats');
    const dep = departureFor(s, { q: 3, r: 0 }, 0);
    expect(dep.origin).toEqual({ q: 1, r: 0 });
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m = mission(out);
    expect(m.origin).toEqual({ q: 1, r: 0 });
    const route = routeOf(out, m);
    expect(route.origin).toEqual({ q: 1, r: 0 });
    expect(route.path[0]).toEqual({ q: 1, r: 0 });
    expect(route.path).toHaveLength(3); // (1,0) to (3,0): two steps on, not three from the centre
    expect(route.descent + route.costs.reduce((n, c) => n + c, 0)).toBe(m.arriveAt - m.departAt);
    // the dropship comes down on the pad too
    const origin = hexToScreen(1, 0);
    const drop = poseOf(route, m, m.departAt + 1);
    expect(Math.abs(drop.ship!.x - origin.x)).toBeLessThan(60);
  });

  it('gives each hex of the route arms towards its neighbours on the path', () => {
    const { s, m } = field();
    const route = routeOf(s, m);
    const arms = routeArms(route);
    expect(arms.size).toBe(route.path.length);
    const first = arms.get(hexKey(route.path[0]!.q, route.path[0]!.r))!;
    expect(first).toHaveLength(1);
    expect(first[0]).toBe(dirBetween(route.path[0]!, route.path[1]!));
    const mid = arms.get(hexKey(route.path[1]!.q, route.path[1]!.r))!;
    expect(mid).toHaveLength(2);
  });
});

describe('pose', () => {
  it('goes through the dropship, the march, the stay and the way home', () => {
    const { s, m } = field();
    const route = routeOf(s, m);
    expect(route.descent).toBeLessThanOrEqual(DESCENT_MINUTES);
    const origin = hexToScreen(route.origin.q, route.origin.r);
    const target = hexToScreen(route.target.q, route.target.r);
    const drop = poseOf(route, m, m.departAt + 1);
    expect(drop.phase).toBe('drop');
    expect(drop.squad).toBeNull();
    expect(drop.ship!.y).toBeLessThan(origin.y + 16);
    const start = poseOf(route, m, m.departAt + route.descent);
    expect(start.phase).toBe('march');
    expect(start.squad!.x).toBeCloseTo(origin.x, 3);
    const mid = poseOf(route, m, (m.departAt + route.descent + m.arriveAt) / 2);
    expect(mid.phase).toBe('march');
    expect(mid.progress).toBeCloseTo(0.5, 1);
    expect(Math.hypot(mid.squad!.x - origin.x, mid.squad!.y - origin.y)).toBeGreaterThan(10);
    expect(Math.hypot(mid.squad!.x - target.x, mid.squad!.y - target.y)).toBeGreaterThan(10);
    const end = poseOf(route, { ...m, status: 'working' }, m.arriveAt + 5);
    expect(end.phase).toBe('target');
    expect(end.squad!.x).toBeGreaterThan(target.x);
  });

  it('moves smoothly: the squad never jumps between two close minutes', () => {
    const { s, m } = field();
    const route = routeOf(s, m);
    let prev = poseOf(route, m, m.departAt + route.descent).squad!;
    for (let t = m.departAt + route.descent; t <= m.arriveAt; t += 0.5) {
      const p = poseOf(route, m, t).squad!;
      expect(Math.hypot(p.x - prev.x, p.y - prev.y)).toBeLessThan(20);
      prev = p;
    }
  });

  it('walks home along the same route and lifts off at the end', () => {
    const { s, m } = field();
    const route = routeOf(s, m);
    const back = {
      ...m,
      status: 'returning' as const,
      returnAt: 1000,
      travelBack: m.arriveAt - m.departAt,
    };
    const startBack = back.returnAt - back.travelBack;
    expect(poseOf(route, back, startBack - 1).phase).toBe('target');
    expect(poseOf(route, back, startBack + 1).phase).toBe('march_back');
    const lift = poseOf(route, back, back.returnAt - 1);
    expect(lift.phase).toBe('lift');
    expect(lift.squad).toBeNull();
    expect(lift.ship!.alpha).toBeLessThanOrEqual(1);
  });
});

describe('markers and overlays', () => {
  it('shows a squad while marching, a beacon when a battle waits and nothing for an empty board', () => {
    const { s, m } = field('gather', 'manual');
    expect(missionMarkers(baseWithSquad(1, 0).s, 0)).toEqual([]);
    const marching = missionMarkers(s, m.arriveAt - 3);
    expect(marching.map((k) => k.kind)).toEqual(['squad', 'dropship']); // the dropship waits at the base
    expect(marching[0]!.key).toBe(edenKeys.squad);
    const waiting = { ...s, missions: [{ ...m, status: 'awaiting_battle' as const }] };
    const kinds = missionMarkers(waiting, m.arriveAt + 1).map((k) => k.kind);
    expect(kinds).toEqual(expect.arrayContaining(['squad', 'beacon']));
    const dropping = missionMarkers(s, m.departAt + 2).map((k) => k.kind);
    expect(dropping).toEqual(['dropship']);
    expect(missionMarkers(s, m.departAt - 1)).toEqual([]);
  });

  it('picks the marker under a tap, the beacon first', () => {
    const { s, m } = field('gather', 'manual');
    const waiting = { ...s, missions: [{ ...m, status: 'awaiting_battle' as const }] };
    const list = missionMarkers(waiting, m.arriveAt + 1);
    const id = (x: number, y: number) => ({ x, y });
    const squad = list.find((k) => k.kind === 'squad')!;
    const hit = markerAt(list, (x, y) => id(x, y), squad.x, squad.y - 26, 30);
    expect(hit).not.toBeNull();
    expect(markerAt(list, (x, y) => id(x, y), 9999, 9999, 30)).toBeNull();
    const beacon = list.find((k) => k.kind === 'beacon')!;
    expect(markerAt([...list], (x, y) => id(x, y), beacon.x, beacon.y - 26, 80)!.kind).toBe(
      'beacon',
    );
  });

  it('draws the target blue under way and amber when a battle waits; the way home has no target', () => {
    const { s, m, hex } = field();
    expect(missionOverlays(s, 0).targets.get(hex)).toEqual({ kind: 'gather', attention: false });
    const waiting = { ...s, missions: [{ ...m, status: 'awaiting_battle' as const }] };
    expect(missionOverlays(waiting, 0).targets.get(hex)).toEqual({
      kind: 'gather',
      attention: true,
    });
    const back = { ...s, missions: [{ ...m, status: 'returning' as const }] };
    const o = missionOverlays(back, 0);
    expect(o.targets.size).toBe(0);
    expect([...o.routes.values()].every((r) => r.back)).toBe(true);
  });

  it('marks intel on revealed hexes only', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    s.intel[hex] = 0;
    expect(missionOverlays(s, 5).intel.get(hex)).toBe('full');
    expect(missionOverlays(s, 24 * 60 + 5).intel.get(hex)).toBe('partial');
    expect(originHex(s, { originId: null })).toEqual({ q: 0, r: 0 });
  });
});
