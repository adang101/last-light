import { describe, expect, it } from 'vitest';
import {
  FORCE_OFFSET,
  attackAt,
  hexLine,
  originFoundry,
  strikeLanes,
  strikeMarkers,
} from '../../src/game/aegis/strikeMarkers';
import { edenKeys, hexToScreen } from '../../src/game/eden/art';
import { planMap } from '../../src/game/eden/mapPlan';
import { hexDistance, parseHexKey } from '../../src/shared/eden/hex';
import { hexOf } from '../eden/helpers';
import { garrisoned, strike } from './helpers';

/** A Foundry a few hexes beyond the target, on the far side of the base. */
function withFoundry(s: ReturnType<typeof garrisoned>['s']): string {
  const h = s.eden.hexes.find((x) => hexDistance(x, { q: 0, r: 0 }) === 4)!;
  h.feature = 'foundry';
  h.revealed = true;
  return `${h.q},${h.r}`;
}

describe('strike lines', () => {
  it('draws a straight chain of hexes, ends included', () => {
    const line = hexLine({ q: 0, r: 0 }, { q: 3, r: 0 });
    expect(line).toEqual([
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: 0 },
      { q: 3, r: 0 },
    ]);
    expect(hexLine({ q: 2, r: 2 }, { q: 2, r: 2 })).toEqual([{ q: 2, r: 2 }]);
    const long = hexLine({ q: 0, r: 0 }, { q: -3, r: 5 });
    for (let i = 1; i < long.length; i++) expect(hexDistance(long[i - 1]!, long[i]!)).toBe(1);
  });
});

describe('the strike on the war table', () => {
  it('names the nearest revealed Foundry as the launch', () => {
    const { s, hex } = garrisoned();
    const target = parseHexKey(hex)!;
    expect(originFoundry(s, target)).toBeNull();
    const key = withFoundry(s);
    expect(originFoundry(s, target)).toEqual(parseHexKey(key));
    // a Foundry the player has not seen names no launch
    hexOf(s, key).revealed = false;
    expect(originFoundry(s, target)).toBeNull();
  });

  it('lays a lane of route arms between the Foundry and the target while the strike is inbound', () => {
    const { s, hex } = garrisoned();
    const key = withFoundry(s);
    expect(strikeLanes(s).size).toBe(0);
    strike(s, hex);
    const lanes = strikeLanes(s);
    expect(lanes.has(key)).toBe(true);
    expect(lanes.has(hex)).toBe(true);
    for (const m of lanes.values()) expect(m.arms.length).toBeGreaterThan(0);
    const plans = planMap({
      hexes: s.eden.hexes,
      settlements: s.eden.settlements,
      building: new Set(),
      crew: new Map(),
      lanes,
    });
    expect(plans.find((p) => p.key === hex)!.sig).not.toBe(
      planMap({
        hexes: s.eden.hexes,
        settlements: s.eden.settlements,
        building: new Set(),
        crew: new Map(),
      }).find((p) => p.key === hex)!.sig,
    );
  });

  it('shows the warning ring, the pods and the launch flare, and the pods slide toward the target', () => {
    const { s, hex } = garrisoned();
    const key = withFoundry(s);
    const a = strike(s, hex, { landAt: s.minute + 60 });
    const at = (m: number) => strikeMarkers(s, m);
    const kinds = at(s.minute)
      .map((m) => m.kind)
      .sort();
    expect(kinds).toEqual(['launch', 'pods', 'warn']);
    const t = parseHexKey(hex)!;
    const o = parseHexKey(key)!;
    const target = hexToScreen(t.q, t.r);
    const origin = hexToScreen(o.q, o.r);
    const pods = (m: number) => at(m).find((x) => x.kind === 'pods')!;
    expect(at(s.minute).find((x) => x.kind === 'warn')!.key).toBe(edenKeys.attackWarning);
    expect(pods(s.minute).key).toBe(edenKeys.aegisInbound);
    const near = (p: { x: number; y: number }, q: { x: number; y: number }) =>
      Math.hypot(p.x - q.x, p.y - q.y);
    expect(near(pods(s.minute + 59), target)).toBeLessThan(near(pods(s.minute + 1), target));
    expect(at(s.minute).find((x) => x.kind === 'launch')!.x).toBe(origin.x);
    for (const m of at(s.minute)) expect(m.hex).toBe(hex);
    expect(attackAt(s, hex)!.id).toBe(a.id);
  });

  it('shows no launch or lane without a known Foundry: the pods stay over the target', () => {
    const { s, hex } = garrisoned();
    strike(s, hex);
    expect(
      strikeMarkers(s, s.minute)
        .map((m) => m.kind)
        .sort(),
    ).toEqual(['pods', 'warn']);
    expect(strikeLanes(s).size).toBe(0);
  });

  it('puts the landed force beside the hex, with the battle beacon over it', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { status: 'awaiting_battle', contactAt: s.minute });
    const marks = strikeMarkers(s, s.minute);
    const force = marks.find((m) => m.kind === 'force')!;
    const t = parseHexKey(hex)!;
    const p = hexToScreen(t.q, t.r);
    expect(force.key).toBe(edenKeys.aegisForce);
    expect(force.x).toBe(p.x + FORCE_OFFSET.x);
    expect(force.y).toBe(p.y + FORCE_OFFSET.y);
    expect(marks.find((m) => m.kind === 'beacon')!.key).toBe(edenKeys.battleBeacon);
  });

  it('draws nothing for a strike that is waiting, and a hex can be found by its strike', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { status: 'waiting', hex: null });
    expect(strikeMarkers(s, s.minute)).toEqual([]);
    expect(attackAt(s, hex)).toBeUndefined();
  });
});
