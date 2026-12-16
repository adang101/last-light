import { describe, expect, it } from 'vitest';
import { edenKeys, terrainVariant } from '../../src/game/eden/art';
import { aegisZone, modelKey, planMap, settlementTier } from '../../src/game/eden/mapPlan';
import { generateEden } from '../../src/shared/eden/generate';
import { hexDistance, hexKey, range } from '../../src/shared/eden/hex';
import type { EdenHex } from '../../src/shared/colony';

const eden = () => generateEden(5, 0);
const plansOf = (hexes: EdenHex[], extra = {}) =>
  new Map(planMap({ hexes, settlements: [], ...extra }).map((p) => [p.key, p]));

describe('planMap', () => {
  it('plans every hex, back to front', () => {
    const plans = planMap({ hexes: eden().hexes, settlements: [] });
    expect(plans).toHaveLength(40);
    for (let i = 1; i < plans.length; i++)
      expect(plans[i]!.y).toBeGreaterThanOrEqual(plans[i - 1]!.y);
  });

  it('draws fog for unrevealed hexes and nothing else', () => {
    const hexes = eden().hexes;
    for (const h of hexes) h.revealed = false;
    for (const p of planMap({ hexes, settlements: [] })) {
      expect(p.layers).toHaveLength(1);
      expect(p.layers[0]!.key).toMatch(/^eden\.fog\.[01]$/);
    }
  });

  it('draws natural terrain on a plain revealed hex and the site frame under models', () => {
    const hexes = eden().hexes;
    const plain = hexes.find(
      (h) => h.revealed && !h.feature && !h.river && h.terrain === 'canyon',
    )!;
    const first = plansOf(hexes).get(hexKey(plain.q, plain.r))!.layers[0]!.key;
    expect(first).toBe(edenKeys.terrain('canyon', terrainVariant(plain.q, plain.r)));
    const feature = hexes.find((h) => h.feature)!;
    feature.revealed = true;
    expect(plansOf(hexes).get(hexKey(feature.q, feature.r))!.layers[0]!.key).toBe(
      edenKeys.site(feature.terrain),
    );
  });

  it('stands a settlement model by the land it holds and a border around that land', () => {
    const hexes = eden().hexes;
    for (const h of hexes) h.revealed = true;
    const held = range({ q: 0, r: 0 }, 2).map((c) => hexKey(c.q, c.r)); // 19 hexes: tier 2
    const plans = plansOf(hexes, { settlements: [{ q: 0, r: 0, held }] });
    const centre = plans.get('0,0')!;
    expect(centre.layers.at(-1)!.key).toBe(edenKeys.settlement(2));
    expect(settlementTier(7)).toBe(1);
    expect(settlementTier(12)).toBe(2);
    expect(settlementTier(20)).toBe(3);
    expect(centre.layers.some((l) => l.key === edenKeys.borderFill)).toBe(true);
    // the rim of the held land has border edges, the centre none
    const rim = hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 2)!;
    const rimLayers = plans.get(hexKey(rim.q, rim.r))!.layers.map((l) => l.key);
    expect(rimLayers.some((k) => k.startsWith('eden.border.') && k !== edenKeys.borderFill)).toBe(
      true,
    );
    expect(centre.layers.some((l) => /^eden\.border\.\d$/.test(l.key))).toBe(false);
    // outside the held land there is no fill
    const far = hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 3)!;
    expect(plans.get(hexKey(far.q, far.r))!.layers.some((l) => l.key === edenKeys.borderFill)).toBe(
      false,
    );
  });

  it('shows construction over a hex with a job, and the improvement model once it is done', () => {
    const hexes = eden().hexes;
    const flats = hexes.find(
      (h) => h.revealed && h.terrain === 'flats' && !h.feature && !(h.q === 0 && h.r === 0),
    )!;
    const key = hexKey(flats.q, flats.r);
    expect(
      plansOf(hexes, { building: new Set([key]) })
        .get(key)!
        .layers.at(-1)!.key,
    ).toBe(edenKeys.construction);
    flats.improvement = 'farm';
    expect(plansOf(hexes).get(key)!.layers.at(-1)!.key).toBe(edenKeys.improvement('farm'));
  });

  it('draws river arms (a lone neighbour runs off the map) and road arms to roads and settlements', () => {
    const hexes = eden().hexes;
    const landing = plansOf(hexes).get('0,0')!;
    const arms = landing.layers.filter((l) => /^eden\.river\.\d$/.test(l.key));
    expect(arms.length).toBeGreaterThanOrEqual(2);
    const road = hexes.find(
      (h) => h.revealed && !h.river && !h.feature && hexDistance(h, { q: 0, r: 0 }) === 1,
    )!;
    road.improvement = 'road';
    const p = plansOf(hexes, {
      settlements: [{ q: 0, r: 0, held: range({ q: 0, r: 0 }, 1).map((c) => hexKey(c.q, c.r)) }],
    }).get(hexKey(road.q, road.r))!;
    const keys = p.layers.map((l) => l.key);
    expect(keys).toContain(edenKeys.roadHub);
    expect(keys.filter((k) => /^eden\.road\.\d$/.test(k))).toHaveLength(1); // towards the settlement
    expect(p.layers.at(-1)!.key).not.toMatch(/improvement/); // a road has no model
  });

  it('draws crew pips on improvements that take a crew, lit when staffed, and re-signs when that changes', () => {
    const hexes = eden().hexes;
    const flats = hexes.find(
      (h) => h.revealed && h.terrain === 'flats' && !h.feature && !(h.q === 0 && h.r === 0),
    )!;
    flats.improvement = 'farm';
    const key = hexKey(flats.q, flats.r);
    const none = plansOf(hexes).get(key)!;
    expect(none.pips).toBeUndefined();
    const idle = plansOf(hexes, { crew: new Map([[key, { need: 2, crewed: false }]]) }).get(key)!;
    const lit = plansOf(hexes, { crew: new Map([[key, { need: 2, crewed: true }]]) }).get(key)!;
    expect(idle.pips).toEqual({ need: 2, crewed: false });
    expect(lit.pips).toEqual({ need: 2, crewed: true });
    expect(new Set([none.sig, idle.sig, lit.sig]).size).toBe(3);
    // a fogged hex never shows pips
    flats.revealed = false;
    expect(
      plansOf(hexes, { crew: new Map([[key, { need: 2, crewed: true }]]) }).get(key)!.pips,
    ).toBeUndefined();
  });

  it('pulses on mines and keeps a signature that changes only with the picture', () => {
    const hexes = eden().hexes;
    const canyon = hexes.find(
      (h) => h.revealed && h.terrain === 'canyon' && !h.feature && !h.river,
    )!;
    const key = hexKey(canyon.q, canyon.r);
    const before = plansOf(hexes).get(key)!;
    expect(before.layers.some((l) => l.pulse)).toBe(false);
    expect(plansOf(hexes).get(key)!.sig).toBe(before.sig);
    canyon.improvement = 'mine';
    const after = plansOf(hexes).get(key)!;
    expect(after.layers.some((l) => l.pulse)).toBe(true);
    expect(after.sig).not.toBe(before.sig);
  });

  it('modelKey picks settlement, construction, feature, improvement in that order', () => {
    const h = { q: 1, r: 0, terrain: 'flats', river: false, revealed: true } as EdenHex;
    expect(modelKey(h, undefined, false)).toBeNull();
    expect(modelKey({ ...h, improvement: 'road' }, undefined, false)).toBeNull();
    expect(modelKey({ ...h, improvement: 'farm' }, undefined, false)).toBe(
      edenKeys.improvement('farm'),
    );
    expect(modelKey({ ...h, feature: 'relay' }, undefined, false)).toBe(edenKeys.feature('relay'));
    expect(modelKey({ ...h, feature: 'ruin', improvement: 'dig_site' }, undefined, false)).toBe(
      edenKeys.improvement('dig_site'),
    );
    expect(modelKey({ ...h, feature: 'relay' }, undefined, true)).toBe(edenKeys.construction);
    expect(modelKey(h, 3, true)).toBe(edenKeys.settlement(3));
  });
});

describe('aegisZone', () => {
  it('covers radius 2 around a revealed Foundry only', () => {
    const hexes = eden().hexes;
    const foundry = hexes.find((h) => h.feature === 'foundry')!;
    foundry.revealed = false;
    expect(aegisZone(hexes).size).toBe(0);
    foundry.revealed = true;
    const zone = aegisZone(hexes);
    expect(zone.has(hexKey(foundry.q, foundry.r))).toBe(true);
    for (const k of zone) {
      const [q, r] = k.split(',').map(Number) as [number, number];
      expect(hexDistance({ q, r }, foundry)).toBeLessThanOrEqual(2);
    }
    const inZone = plansOf(hexes).get(hexKey(foundry.q, foundry.r))!;
    expect(inZone.layers.some((l) => l.key === edenKeys.zoneFill)).toBe(true);
  });
});
