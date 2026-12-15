import { describe, expect, it } from 'vitest';
import {
  FOUND_COST_ALLOYS,
  HOUSING_BASE,
  HOUSING_MAX,
  MAX_SETTLEMENTS,
  STOCKPILE_CAP,
} from '../../src/data/eden/balance';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { hexDistance, hexKey, parseHexKey, range, ring } from '../../src/shared/eden/hex';
import {
  aegisZoneKeys,
  crewedHexes,
  hexYield,
  housingOf,
  edenIndex,
  ownerOf,
  settlementYield,
} from '../../src/shared/eden/rules';
import { uniformColony } from '../colony/helpers';
import {
  LANDING,
  RING1,
  errorOf,
  founded,
  hexOf,
  must,
  reveal,
  setTerrain,
  settle,
} from './helpers';

/** A hex at least 3 from the landing base that a second settlement may be founded on. */
function farHex(s: ColonyState): string {
  const zone = aegisZoneKeys(s.eden.hexes);
  const h = s.eden.hexes.find(
    (x) =>
      hexDistance(x, { q: 0, r: 0 }) === 3 &&
      x.feature === undefined &&
      x.terrain !== 'ash' &&
      !zone.has(hexKey(x.q, x.r)),
  );
  if (!h) throw new Error('no far hex');
  return hexKey(h.q, h.r);
}

describe('hex helpers', () => {
  it('distance, rings and ranges', () => {
    expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(hexDistance({ q: -3, r: 3 }, { q: 3, r: -3 })).toBe(6);
    expect(ring({ q: 0, r: 0 }, 0)).toHaveLength(1);
    expect(ring({ q: 0, r: 0 }, 3)).toHaveLength(18);
    expect(range({ q: 1, r: 1 }, 3)).toHaveLength(37);
    for (const h of ring({ q: 2, r: -1 }, 2)) expect(hexDistance(h, { q: 2, r: -1 })).toBe(2);
  });

  it('parses only canonical keys', () => {
    expect(parseHexKey('0,0')).toEqual({ q: 0, r: 0 });
    expect(parseHexKey('-2,3')).toEqual({ q: -2, r: 3 });
    for (const bad of ['', '1', '1,', '01,0', '-0,0', '1, 2', 'a,b', '1,2,3', 5, null]) {
      expect(parseHexKey(bad)).toBeNull();
    }
  });
});

describe('founding', () => {
  it('the first settlement is the Landfall Base: on the landing hex, free, id from nextId', () => {
    const start = uniformColony(1);
    const before = start.nextId;
    expect(errorOf(start, { type: 'found', q: 1, r: 0 })).toBe('colony.error.eden_first_landing');
    expect(errorOf(start, { type: 'found', q: 9, r: 9 })).toBe('colony.error.eden_bad_hex');
    expect(errorOf(start, { type: 'found', q: 0.5, r: 0 })).toBe('colony.error.eden_bad_hex');
    const s = must(start, { type: 'found', q: 0, r: 0 });
    expect(s.resources).toEqual(start.resources);
    expect(s.nextId).toBe(before + 1);
    const founded1 = s.eden.settlements.map((x) => ({ ...x, held: [...x.held].sort() }));
    expect(founded1).toEqual([
      {
        id: `s${before}`,
        q: 0,
        r: 0,
        foundedAt: 0,
        held: ['0,0', ...RING1.filter((k) => k !== '0,0')].sort(),
        crewOrder: ['farm', 'mine', 'dig_site', 'turret_nest'],
        stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
        hungry: false,
      },
    ]);
    expect(start.eden.settlements).toEqual([]); // the input is untouched
  });

  it('holds its centre and the 6 hexes around it, and reveals every hex within 2 of that land', () => {
    const { s } = founded(2);
    expect(s.eden.settlements[0]!.held).toHaveLength(7);
    for (const h of s.eden.hexes) expect(h.revealed).toBe(hexDistance(h, { q: 0, r: 0 }) <= 2);
  });

  it('a later settlement needs a revealed, clear, non-ash hex 3 or more from every settlement, and 300 Alloys', () => {
    const { s: base } = founded(4);
    const key = farHex(base);
    const at = parseHexKey(key) as { q: number; r: number };
    const found = { type: 'found', q: at.q, r: at.r } as const;
    hexOf(base, key).revealed = false;
    expect(errorOf(base, found)).toBe('colony.error.eden_not_revealed');
    reveal(base, key);
    const s = must(base, found);
    expect(s.resources.alloys).toBe(base.resources.alloys - FOUND_COST_ALLOYS);
    expect(s.eden.settlements).toHaveLength(2);
    expect(s.eden.settlements[1]?.foundedAt).toBe(s.minute);
    expect(s.eden.settlements[1]?.id).not.toBe(s.eden.settlements[0]?.id);

    // Too close, feature, ash, an improvement, and no Alloys.
    const closeKey = RING1[0] as string;
    reveal(base, closeKey);
    const close = parseHexKey(closeKey) as { q: number; r: number };
    expect(errorOf(base, { type: 'found', q: close.q, r: close.r })).toBe(
      'colony.error.eden_too_close',
    );
    const ring2 = ring({ q: 0, r: 0 }, 2).map((h) => hexKey(h.q, h.r));
    expect(ring2.every((k) => hexDistance(parseHexKey(k)!, { q: 0, r: 0 }) < 3)).toBe(true);

    const feature = base.eden.hexes.find((h) => h.feature !== undefined) as {
      q: number;
      r: number;
    };
    hexOf(base, hexKey(feature.q, feature.r)).revealed = true;
    expect(errorOf(base, { type: 'found', q: feature.q, r: feature.r })).toBe(
      'colony.error.eden_hex_blocked',
    );
    setTerrain(base, key, 'ash');
    expect(errorOf(base, found)).toBe('colony.error.eden_hex_blocked');
    setTerrain(base, key, 'canyon');
    hexOf(base, key).improvement = 'road';
    expect(errorOf(base, found)).toBe('colony.error.eden_hex_blocked');
    delete hexOf(base, key).improvement;
    base.resources.alloys = FOUND_COST_ALLOYS - 1;
    expect(errorOf(base, found)).toBe('colony.error.cannot_afford');
  });

  it('allows at most three settlements', () => {
    const { s } = founded(6);
    const zone = aegisZoneKeys(s.eden.hexes);
    const spots = s.eden.hexes
      .filter(
        (h) =>
          h.feature === undefined &&
          h.terrain !== 'ash' &&
          !zone.has(hexKey(h.q, h.r)) &&
          hexDistance(h, { q: 0, r: 0 }) >= 3,
      )
      .map((h) => ({ q: h.q, r: h.r }));
    const picked: { q: number; r: number }[] = [];
    for (const c of spots) {
      if ([{ q: 0, r: 0 }, ...picked].every((p) => hexDistance(p, c) >= 3)) picked.push(c);
    }
    expect(picked.length).toBeGreaterThanOrEqual(MAX_SETTLEMENTS - 1);
    s.resources.alloys = 5000;
    let state = s;
    for (const p of picked.slice(0, MAX_SETTLEMENTS - 1)) {
      reveal(state, hexKey(p.q, p.r));
      state = must(state, { type: 'found', q: p.q, r: p.r });
    }
    expect(state.eden.settlements).toHaveLength(MAX_SETTLEMENTS);
    const extra = picked[MAX_SETTLEMENTS - 1] ?? { q: -3, r: 0 };
    reveal(state, hexKey(extra.q, extra.r));
    expect(errorOf(state, { type: 'found', q: extra.q, r: extra.r })).toBe(
      'colony.error.eden_max_settlements',
    );
  });
});

describe('held land', () => {
  it('never grows with population or age, and never shrinks', () => {
    const { s, id } = founded(1);
    settle(s, id, 12);
    const after = simulate(s, 5 * 1440).state.eden.settlements[0]!;
    expect([...after.held].sort()).toEqual([...s.eden.settlements[0]!.held].sort());
    const emptied = simulate(s, 5 * 1440).state;
    for (const c of emptied.colonists) c.settlementId = null;
    expect(simulate(emptied, 6 * 1440).state.eden.settlements[0]!.held).toHaveLength(7);
  });

  it('a hex belongs to the settlement that holds it (one owner each)', () => {
    const { s } = founded(1);
    s.eden.settlements.push({
      ...structuredClone(s.eden.settlements[0]!),
      id: 'sx',
      q: 3,
      r: 0,
      foundedAt: 5,
      held: ['3,0', '2,0', '4,0'],
    });
    const first = s.eden.settlements[0]!.id;
    expect(ownerOf(s.eden, 0, 0)?.id).toBe(first);
    expect(ownerOf(s.eden, 3, 0)?.id).toBe('sx');
    expect(ownerOf(s.eden, 1, 0)?.id).toBe(first);
    expect(ownerOf(s.eden, 2, 0)?.id).toBe('sx');
    expect(ownerOf(s.eden, 2, 1)).toBeUndefined(); // nobody holds it
    expect(ownerOf(s.eden, 5, 0)).toBeUndefined();
  });
});

describe('yields', () => {
  const rate = (terrain: Parameters<typeof setTerrain>[2], river = false) => {
    const { s } = founded(1);
    const h = hexOf(s, RING1[0] as string);
    h.terrain = terrain;
    h.river = river;
    return hexYield(h);
  };

  it('match the terrain table', () => {
    expect(rate('flats')).toEqual({ rations: 30, alloys: 0, data: 0 });
    expect(rate('flats', true)).toEqual({ rations: 40, alloys: 0, data: 0 });
    expect(rate('forest')).toEqual({ rations: 15, alloys: 10, data: 5 });
    expect(rate('canyon')).toEqual({ rations: 0, alloys: 25, data: 0 });
    expect(rate('mountains')).toEqual({ rations: 0, alloys: 35, data: 0 });
    expect(rate('glass')).toEqual({ rations: 0, alloys: 10, data: 10 });
    expect(rate('ash')).toEqual({ rations: 0, alloys: 0, data: 0 });
    expect(rate('coast')).toEqual({ rations: 20, alloys: 5, data: 0 });
    expect(rate('canyon', true)).toEqual({ rations: 0, alloys: 25, data: 0 }); // the river bonus is for flats
  });

  it('the settlement centre yields free; crewed improvements add their terrain and bonus; the rest makes nothing', () => {
    const { s, id } = founded(1);
    settle(s, id, 4);
    setTerrain(s, RING1[0] as string, 'canyon');
    setTerrain(s, RING1[1] as string, 'glass');
    hexOf(s, RING1[0] as string).improvement = 'mine';
    const st = s.eden.settlements[0]!;
    const index = edenIndex(s.eden);
    const none = new Set<string>();
    expect(settlementYield(index, st, 4, none)).toEqual({ rations: 40, alloys: 0, data: 0 }); // the river flats centre
    // Unimproved glass is held but makes nothing: only the Mine is crewed.
    const crewed = crewedHexes(index, st, 4, false);
    expect([...crewed]).toEqual([RING1[0]]);
    expect(settlementYield(index, st, 4, crewed)).toEqual({ rations: 40, alloys: 55, data: 0 });
    expect(settlementYield(index, st, 0, crewed)).toEqual({ rations: 0, alloys: 0, data: 0 });
  });

  it('accumulate per minute into the stockpile (an hour of the centre alone is 40 Rations)', () => {
    const { s, id } = founded(1);
    settle(s, id, 1);
    const after = simulate(s, 60).state.eden.settlements[0]!.stockpile;
    expect(after.rations).toBeCloseTo(40 - 1, 9); // minus the one colonist's hour of food
    expect(after.alloys).toBe(0);
    expect(after.data).toBe(0);
  });

  it('are capped at 600 per resource', () => {
    const { s, id } = founded(1);
    settle(s, id, 1);
    s.eden.settlements[0]!.stockpile.rations = STOCKPILE_CAP - 1;
    s.eden.settlements[0]!.stockpile.alloys = STOCKPILE_CAP;
    const after = simulate(s, 170).state.eden.settlements[0]!.stockpile; // before the first shuttle run
    expect(after.rations).toBeGreaterThan(STOCKPILE_CAP - 3); // capped, less the one colonist's meals
    expect(after.alloys).toBe(STOCKPILE_CAP);
  });

  it('feed the settlement: each colonist eats 1 Ration an hour from its stockpile, never the ship', () => {
    const { s, id } = founded(1);
    settle(s, id, 10);
    const after = simulate(s, 60).state;
    // +40 made, -10 eaten
    expect(after.eden.settlements[0]?.stockpile.rations).toBeCloseTo(30, 9);
    // The ship fed only the 10 colonists still aboard.
    expect(s.resources.rations - after.resources.rations).toBe(10);
  });

  it('a settlement that cannot feed its people is hungry (events at both edges) and its stockpile is 0', () => {
    const { s, id } = founded(1);
    settle(s, id, 20); // the whole crew
    setTerrain(s, LANDING, 'ash'); // nothing made
    s.eden.settlements[0]!.stockpile.rations = 0;
    const r = simulate(s, 10);
    const st = r.state.eden.settlements[0]!;
    expect(st.hungry).toBe(true);
    expect(st.stockpile.rations).toBe(0);
    const hungry = r.events.filter((e) => e.type === 'eden_hungry');
    expect(hungry).toEqual([{ type: 'eden_hungry', minute: 1, settlementId: id }]);
    // Feeding it again: the centre makes food, hunger ends.
    setTerrain(r.state, LANDING, 'flats');
    r.state.eden.settlements[0]!.stockpile.rations = 100;
    const fed = simulate(r.state, 12);
    expect(fed.events).toEqual([{ type: 'eden_fed', minute: 11, settlementId: id }]);
    expect(fed.state.eden.settlements[0]?.hungry).toBe(false);
  });
});

describe('housing', () => {
  it('is 12 plus 6 per finished Habitat on its land, at most 30', () => {
    const { s } = founded(1);
    const st = s.eden.settlements[0]!;
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE);
    hexOf(s, RING1[0] as string).improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE + 6);
    for (const k of RING1) hexOf(s, k).improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_MAX); // 12 + 36 capped
    // A Habitat on land nobody holds does not count.
    for (const k of RING1) delete hexOf(s, k).improvement;
    const far = s.eden.hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 4)!;
    far.improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE);
  });
});
