import { describe, expect, it } from 'vitest';
import {
  BORDER_STEPS,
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
  hexYield,
  housingOf,
  isWorkable,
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
  const h = s.eden.hexes.find(
    (x) => hexDistance(x, { q: 0, r: 0 }) === 3 && x.feature === undefined && x.terrain !== 'ash',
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
    expect(s.eden.settlements).toEqual([
      {
        id: `s${before}`,
        q: 0,
        r: 0,
        foundedAt: 0,
        radius: 1,
        worked: [],
        stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
        hungry: false,
      },
    ]);
    expect(start.eden.settlements).toEqual([]); // the input is untouched
  });

  it('reveals every hex within radius + 1 of the settlement', () => {
    const { s } = founded(2);
    for (const h of s.eden.hexes) expect(h.revealed).toBe(hexDistance(h, { q: 0, r: 0 }) <= 2);
  });

  it('a later settlement needs a revealed, clear, non-ash hex 3 or more from every settlement, and 300 Alloys', () => {
    const { s: base } = founded(4);
    const key = farHex(base);
    const at = parseHexKey(key) as { q: number; r: number };
    const found = { type: 'found', q: at.q, r: at.r } as const;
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
    const spots = s.eden.hexes
      .filter(
        (h) =>
          h.feature === undefined && h.terrain !== 'ash' && hexDistance(h, { q: 0, r: 0 }) >= 3,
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

describe('borders', () => {
  const [, r3] = BORDER_STEPS;

  it('grow to 2 at 6 colonists and 24 hours, to 3 at 12 colonists and 72 hours, and never shrink', () => {
    const { s, id } = founded(1);
    settle(s, id, 6);
    const at = (state: ColonyState, minute: number) =>
      simulate(state, minute).state.eden.settlements[0]!.radius;
    expect(at(s, 1439)).toBe(1);
    expect(at(s, 1440)).toBe(2);
    expect(at(s, 72 * 60)).toBe(2); // 6 colonists are not enough for 3

    const big = founded(1);
    settle(big.s, big.id, 12);
    expect(at(big.s, 1440)).toBe(2);
    expect(at(big.s, 72 * 60 - 1)).toBe(2);
    expect(at(big.s, 72 * 60)).toBe(r3?.radius);

    const few = founded(1);
    settle(few.s, few.id, 5);
    expect(at(few.s, 5 * 1440)).toBe(1);

    // Population drops: the border stays.
    const grown = simulate(big.s, 72 * 60).state;
    for (const c of grown.colonists) c.settlementId = null;
    expect(simulate(grown, 80 * 60).state.eden.settlements[0]?.radius).toBe(3);
  });

  it('a border growing reveals the next ring', () => {
    const { s, id } = founded(1);
    settle(s, id, 6);
    const grown = simulate(s, 1440).state;
    for (const h of grown.eden.hexes) expect(h.revealed).toBe(hexDistance(h, { q: 0, r: 0 }) <= 3);
  });

  it('a hex belongs to the nearest settlement that covers it; a tie goes to the older', () => {
    const { s } = founded(1);
    s.eden.settlements.push({
      ...structuredClone(s.eden.settlements[0]!),
      id: 'sx',
      q: 3,
      r: 0,
      foundedAt: 5,
      radius: 2,
    });
    s.eden.settlements[0]!.radius = 2;
    const first = s.eden.settlements[0]!.id;
    expect(ownerOf(s.eden, 0, 0)?.id).toBe(first);
    expect(ownerOf(s.eden, 3, 0)?.id).toBe('sx');
    expect(ownerOf(s.eden, 1, 0)?.id).toBe(first); // distance 1 from the base, 2 from sx
    expect(ownerOf(s.eden, 2, 0)?.id).toBe('sx'); // 2 from the base, 1 from sx
    expect(ownerOf(s.eden, 1, 1)?.id).toBe(first);
    // Equal distance: hex (1.5, ...) does not exist on a grid, so use a two-hex gap: base (0,0), sx (2,0)...
    s.eden.settlements[1] = { ...s.eden.settlements[1]!, q: 2, r: 0, radius: 1 };
    s.eden.settlements[0]!.radius = 1;
    expect(ownerOf(s.eden, 1, 0)?.id).toBe(first); // distance 1 from both: the older wins
    expect(ownerOf(s.eden, 5, 0)).toBeUndefined();
  });
});

describe('working hexes', () => {
  it('a settlement works one hex per 2 colonists, inside its border, revealed, with no feature', () => {
    const { s, id } = founded(1);
    settle(s, id, 5); // 2 hexes
    const work = (hex: string, on = true) => ({ type: 'work', settlementId: id, hex, on }) as const;
    expect(errorOf(s, work(RING1[0] as string))).toBeUndefined();
    const one = must(s, work(RING1[0] as string));
    const two = must(one, work(RING1[1] as string));
    expect(errorOf(two, work(RING1[2] as string))).toBe('colony.error.eden_work_limit');
    expect(errorOf(two, work(RING1[0] as string))).toBeUndefined(); // already worked: nothing changes
    expect(two.eden.settlements[0]?.worked).toEqual([RING1[0], RING1[1]]);
    expect(must(two, work(RING1[0] as string, false)).eden.settlements[0]?.worked).toEqual([
      RING1[1],
    ]);

    expect(errorOf(s, work(LANDING))).toBe('colony.error.eden_not_workable'); // the centre is worked free
    expect(errorOf(s, work('2,0'))).toBe('colony.error.eden_not_workable'); // outside the border
    expect(errorOf(s, work('nope'))).toBe('colony.error.eden_bad_hex');
    expect(errorOf(s, work('40,40'))).toBe('colony.error.eden_bad_hex');
    expect(
      errorOf(s, { type: 'work', settlementId: 'zz', hex: RING1[0] as string, on: true }),
    ).toBe('colony.error.eden_unknown_settlement');
    const lonely = founded(1);
    expect(errorOf(lonely.s, { ...work(RING1[0] as string), settlementId: lonely.id })).toBe(
      'colony.error.eden_work_limit',
    );
  });

  it('features block working, except a ruin with a finished Dig Site; fog blocks too', () => {
    const { s, id } = founded(1);
    const index = edenIndex(s.eden);
    const settlement = s.eden.settlements[0]!;
    const key = RING1[0] as string;
    const h = hexOf(s, key);
    expect(isWorkable(s.eden, index, settlement, key)).toBe(true);
    h.feature = 'relay';
    expect(isWorkable(s.eden, index, settlement, key)).toBe(false);
    h.feature = 'ruin';
    expect(isWorkable(s.eden, index, settlement, key)).toBe(false);
    h.improvement = 'dig_site';
    expect(isWorkable(s.eden, index, settlement, key)).toBe(true);
    delete h.feature;
    delete h.improvement;
    h.revealed = false;
    expect(isWorkable(s.eden, index, settlement, key)).toBe(false);
    expect(id).toBe(settlement.id);
  });

  it('another settlement centre is never workable', () => {
    const { s } = founded(1);
    s.eden.settlements[0]!.radius = 3;
    s.eden.settlements.push({
      ...structuredClone(s.eden.settlements[0]!),
      id: 'sx',
      q: 2,
      r: 0,
      radius: 1,
    });
    const index = edenIndex(s.eden);
    expect(isWorkable(s.eden, index, s.eden.settlements[0]!, '2,0')).toBe(false);
    expect(isWorkable(s.eden, index, s.eden.settlements[0]!, '-2,0')).toBe(true);
    // A hex owned by the other settlement cannot be worked from the first.
    expect(isWorkable(s.eden, index, s.eden.settlements[0]!, '3,0')).toBe(false);
  });

  it('when the population drops, the newest worked hexes are dropped', () => {
    const { s, id } = founded(1);
    const ids = settle(s, id, 8); // 4 hexes
    let state = s;
    for (const k of RING1.slice(0, 4))
      state = must(state, { type: 'work', settlementId: id, hex: k, on: true });
    expect(state.eden.settlements[0]?.worked).toEqual(RING1.slice(0, 4));
    // Three colonists come up (recalled; the shuttle at minute 180 takes them).
    state = must(state, { type: 'recall', colonistIds: ids.slice(0, 3) });
    state = simulate(state, 179).state;
    expect(state.eden.settlements[0]?.worked).toEqual(RING1.slice(0, 4)); // still 8 living there
    state = simulate(state, 180).state;
    expect(state.colonists.filter((c) => c.settlementId === id)).toHaveLength(5);
    state = simulate(state, 181).state;
    expect(state.eden.settlements[0]?.worked).toEqual(RING1.slice(0, 2)); // floor(5 / 2) = 2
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

  it('the settlement centre is worked free; worked hexes add their terrain and improvements', () => {
    const { s, id } = founded(1);
    settle(s, id, 4);
    setTerrain(s, RING1[0] as string, 'canyon');
    setTerrain(s, RING1[1] as string, 'glass');
    hexOf(s, RING1[0] as string).improvement = 'mine';
    const st = s.eden.settlements[0]!;
    const index = edenIndex(s.eden);
    expect(settlementYield(index, st)).toEqual({ rations: 40, alloys: 0, data: 0 }); // the river flats centre
    st.worked = [RING1[0] as string, RING1[1] as string];
    expect(settlementYield(index, st)).toEqual({ rations: 40, alloys: 25 + 30 + 10, data: 10 });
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
  it('is 12 plus 6 per finished Habitat inside the border, at most 30', () => {
    const { s } = founded(1);
    s.eden.settlements[0]!.radius = 3;
    const st = s.eden.settlements[0]!;
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE);
    hexOf(s, RING1[0] as string).improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE + 6);
    for (const k of RING1) hexOf(s, k).improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_MAX); // 12 + 36 capped
    // A Habitat outside the border does not count.
    for (const k of RING1) delete hexOf(s, k).improvement;
    const far = s.eden.hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 4)!;
    far.improvement = 'habitat';
    expect(housingOf(s.eden, st)).toBe(HOUSING_BASE);
  });
});
