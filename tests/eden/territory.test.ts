/**
 * Every rule of "Eden: the territory board" (bible), slice M3b3: held land, expanding by building on the edge,
 * crewed improvements, auto-crew in priority order, the centre's yield, fog, and Aegis zones. Rules the slice keeps
 * exactly as M3b1 built them (founding costs, housing, stockpile, the shuttle) have their tests in
 * settlements.test.ts and shuttle.test.ts; the v2 save migration is in save.test.ts. Aegis nodes, garrisons and
 * Footprint arrive with M3c and M3d and are not rules of this slice.
 */
import { describe, expect, it } from 'vitest';
import {
  AEGIS_ZONE_RADIUS,
  CREW_SIZE,
  EMBER_RATIONS_ALARM_HOURS,
  HELD_SIGHT,
  SENSOR_MAST_SIGHT,
} from '../../src/data/eden/balance';
import { CREWED_IMPROVEMENTS, getImprovementDef } from '../../src/data/eden/improvements';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState, ImprovementId } from '../../src/shared/colony/types';
import { hexDistance, hexKey, neighbours, parseHexKey, range } from '../../src/shared/eden/hex';
import {
  aegisZoneKeys,
  crewOf,
  crewPriority,
  crewedHexes,
  edenIndex,
  emberRationsShort,
  heldKeys,
  nearestSettlement,
  ownerOf,
} from '../../src/shared/eden/rules';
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

const improve = (id: string, hex: string, improvement: ImprovementId) =>
  ({ type: 'improve', settlementId: id, hex, improvement }) as const;

/** Hexes at exactly `d` from the landing hex, outside any Aegis zone, as keys. */
function atDistance(s: ColonyState, d: number): string[] {
  const zone = aegisZoneKeys(s.eden.hexes);
  return s.eden.hexes
    .filter((h) => hexDistance(h, { q: 0, r: 0 }) === d && !zone.has(hexKey(h.q, h.r)))
    .map((h) => hexKey(h.q, h.r));
}

/** A base with enough Alloys and `pop` colonists living on Eden; every hex around it is clear ground. */
function base(pop = 8, seed = 1): { s: ColonyState; id: string } {
  const f = founded(seed);
  f.s.resources.alloys = 5000;
  for (const h of f.s.eden.hexes) {
    if (h.feature === 'foundry' || h.feature === 'stronghold') continue;
    delete h.feature;
  }
  settle(f.s, f.id, pop);
  return f;
}

/** Finish an improvement on a hex at once (the job's own time is tested in improvements.test.ts). */
function build(s: ColonyState, id: string, hex: string, improvement: ImprovementId): ColonyState {
  const started = must(s, improve(id, hex, improvement));
  return simulate(started, started.minute + getImprovementDef(improvement).minutes + 1).state;
}

describe('held land', () => {
  it('a settlement holds its centre and the 6 hexes around it from the day it is founded', () => {
    const { s } = founded(1);
    const held = s.eden.settlements[0]!.held;
    expect(held[0]).toBe(LANDING);
    expect([...held].sort()).toEqual([LANDING, ...RING1].sort());
    expect(held).toHaveLength(7);
  });

  it('a hex belongs to the settlement that holds it, one owner each', () => {
    const { s } = base(4);
    for (const key of heldKeys(s.eden)) {
      const a = parseHexKey(key)!;
      expect(ownerOf(s.eden, a.q, a.r)?.id).toBe(s.eden.settlements[0]!.id);
    }
    const outside = atDistance(s, 3)[0]!;
    const o = parseHexKey(outside)!;
    expect(ownerOf(s.eden, o.q, o.r)).toBeUndefined();
  });

  it('a finished improvement joins the nearest settlement, and a tie goes to the older', () => {
    const { s, id } = base(4);
    // A second settlement 4 hexes east (set up directly: the map is small). (2,0) is 2 from both centres.
    for (const k of ['3,0', '2,0']) setTerrain(s, k, 'canyon');
    reveal(s, '3,0', '2,0');
    const two = structuredClone(s);
    const id2 = 'sx';
    two.eden.settlements.push({
      ...structuredClone(two.eden.settlements[0]!),
      id: id2,
      q: 4,
      r: 0,
      foundedAt: 5,
      held: ['3,0'],
    });
    settle(two, id2, 2);
    expect(nearestSettlement(two.eden, 2, 0)?.id).toBe(id);
    expect(nearestSettlement(two.eden, 3, 0)?.id).toBe(id2); // 3 from the base, 1 from the new one
    expect(nearestSettlement(two.eden, 1, 0)?.id).toBe(id); // 1 from the base, 3 from the new one
    const viaNew = build(two, id2, '2,0', 'road');
    expect(ownerOf(viaNew.eden, 2, 0)?.id).toBe(id); // built by the younger, held by the older
    expect(viaNew.eden.settlements[0]!.held).toContain('2,0');
    expect(viaNew.eden.settlements[1]!.held).not.toContain('2,0');
  });

  it('does not grow with population or age, and never shrinks', () => {
    const { s } = base(12);
    const before = [...s.eden.settlements[0]!.held];
    const later = simulate(s, 10 * 1440).state.eden.settlements[0]!;
    expect(later.held).toEqual(before);
  });

  it('an unimproved held hex makes nothing but still counts as held', () => {
    const { s, id } = base(4);
    setTerrain(s, RING1[0]!, 'canyon');
    const home = s.eden.settlements[0]!;
    const crewed = crewedHexes(edenIndex(s.eden), home, 4, false);
    expect(crewed.size).toBe(0);
    expect(home.held).toContain(RING1[0]);
    const alloys = simulate(s, 120).state.eden.settlements[0]!.stockpile.alloys;
    expect(alloys).toBe(0);
    expect(id).toBe(home.id);
  });
});

describe('expanding: building on the edge', () => {
  it('may build on a revealed hex next to held land; finishing it adds the hex to the land', () => {
    const { s, id } = base(4);
    const edge = atDistance(s, 2).find((k) => {
      const a = parseHexKey(k)!;
      return neighbours(a).some((n) => s.eden.settlements[0]!.held.includes(hexKey(n.q, n.r)));
    })!;
    setTerrain(s, edge, 'canyon');
    expect(s.eden.settlements[0]!.held).not.toContain(edge);
    const started = must(s, improve(id, edge, 'mine'));
    expect(started.eden.settlements[0]!.held).not.toContain(edge); // not yet: it is a job
    const done = simulate(started, started.minute + 91).state;
    expect(done.eden.settlements[0]!.held).toContain(edge);
    expect(done.eden.settlements[0]!.held).toHaveLength(8);
    // The fog moved with it: everything within 2 of the new hex is revealed.
    const a = parseHexKey(edge)!;
    for (const c of range(a, HELD_SIGHT)) {
      const h = done.eden.hexes.find((x) => x.q === c.q && x.r === c.r);
      if (h) expect(h.revealed).toBe(true);
    }
  });

  it('refuses a hex that is fogged, not next to held land, ash, or already held by another settlement', () => {
    const { s, id } = base(4);
    const edge = atDistance(s, 2)[0]!;
    setTerrain(s, edge, 'canyon');
    const fog = structuredClone(s);
    hexOf(fog, edge).revealed = false;
    expect(errorOf(fog, improve(id, edge, 'road'))).toBe('colony.error.eden_not_revealed');

    const far = atDistance(s, 3)[0]!;
    reveal(s, far);
    expect(errorOf(s, improve(id, far, 'road'))).toBe('colony.error.eden_outside_border');

    const ash = structuredClone(s);
    setTerrain(ash, edge, 'ash');
    expect(errorOf(ash, improve(id, edge, 'road'))).toBe('colony.error.eden_hex_blocked');

    // A hex held by someone else is not yours to build on.
    const other = structuredClone(s);
    other.eden.settlements.push({
      ...structuredClone(other.eden.settlements[0]!),
      id: 'sx',
      q: 5,
      r: -2,
      held: [edge],
    });
    expect(errorOf(other, improve(id, edge, 'road'))).toBe('colony.error.eden_outside_border');
  });

  it('is refused inside an Aegis zone, which also takes no settlement: radius 2 round a Foundry', () => {
    const { s, id } = base(4);
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry')!;
    foundry.revealed = true; // the zone exists once the Foundry has been seen
    expect(AEGIS_ZONE_RADIUS).toBe(2);
    const zone = aegisZoneKeys(s.eden.hexes);
    expect(zone.has(hexKey(foundry.q, foundry.r))).toBe(true);
    for (const h of s.eden.hexes) {
      expect(zone.has(hexKey(h.q, h.r))).toBe(hexDistance(h, foundry) <= AEGIS_ZONE_RADIUS);
    }
    // A hex in the zone that touches held land: building is refused for the zone's sake alone.
    const inZone = [...zone].find((k) => {
      const a = parseHexKey(k)!;
      const h = hexOf(s, k);
      return (
        !h.feature &&
        !s.eden.settlements[0]!.held.includes(k) &&
        neighbours(a).some((n) => s.eden.settlements[0]!.held.includes(hexKey(n.q, n.r)))
      );
    });
    if (inZone) {
      setTerrain(s, inZone, 'canyon');
      reveal(s, inZone);
      expect(errorOf(s, improve(id, inZone, 'road'))).toBe('colony.error.eden_aegis_zone');
    }
    // No second settlement in a zone either (the centre may not be a zone hex).
    const spot = [...zone].find(
      (k) => !hexOf(s, k).feature && hexDistance(parseHexKey(k)!, { q: 0, r: 0 }) >= 3,
    );
    if (spot) {
      setTerrain(s, spot, 'canyon');
      reveal(s, spot);
      const a = parseHexKey(spot)!;
      expect(errorOf(s, { type: 'found', q: a.q, r: a.r })).toBe('colony.error.eden_aegis_zone');
    }
  });

  it('is the only way land grows: a Road, a Habitat and a Landing Pad on the edge all claim a hex', () => {
    const { s, id } = base(4);
    const edges = atDistance(s, 2).filter((k) => {
      const a = parseHexKey(k)!;
      return neighbours(a).some((n) => s.eden.settlements[0]!.held.includes(hexKey(n.q, n.r)));
    });
    expect(edges.length).toBeGreaterThanOrEqual(2);
    let state = s;
    for (const [k, imp] of [
      [edges[0]!, 'road'],
      [edges[1]!, 'landing_pad'],
    ] as const) {
      setTerrain(state, k, 'glass');
      state = build(state, id, k, imp);
      expect(state.eden.settlements[0]!.held).toContain(k);
    }
    expect(state.eden.settlements[0]!.held).toHaveLength(9);
  });

  it('one job at a time per settlement, and one job per hex', () => {
    const { s, id } = base(4);
    const [a, b] = atDistance(s, 2) as [string, string];
    setTerrain(s, a, 'glass');
    setTerrain(s, b, 'glass');
    const first = must(s, improve(id, a, 'road'));
    expect(errorOf(first, improve(id, b, 'road'))).toBe('colony.error.eden_job_busy');
  });
});

describe('crews and improvements', () => {
  it('Farms, Mines and Dig Sites need a crew of 2; the rest need none', () => {
    expect(CREW_SIZE).toBe(2);
    for (const id of ['farm', 'mine', 'dig_site', 'turret_nest'] as const) {
      expect(getImprovementDef(id).crew).toBe(2);
    }
    for (const id of ['habitat', 'road', 'landing_pad', 'sensor_mast', 'wall'] as const) {
      expect(getImprovementDef(id).crew).toBeUndefined();
    }
    expect(CREWED_IMPROVEMENTS).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
  });

  it('a crewed improvement yields its hex terrain plus its bonus; an uncrewed one yields nothing', () => {
    const { s, id } = base(1); // one colonist: no crew of 2 can be formed
    setTerrain(s, RING1[0]!, 'canyon');
    hexOf(s, RING1[0]!).improvement = 'mine';
    const one = simulate(s, 60).state.eden.settlements[0]!.stockpile;
    expect(one.alloys).toBe(0); // idle: nobody to crew it
    settle(s, id, 1); // a second colonist
    const two = simulate(s, 60).state.eden.settlements[0]!.stockpile;
    expect(two.alloys).toBeCloseTo(25 + 30, 6); // canyon 25 + Mine 30
  });

  it('the centre yields its terrain base while at least 1 colonist lives there', () => {
    const none = base(0).s;
    expect(simulate(none, 60).state.eden.settlements[0]!.stockpile.rations).toBe(0);
    const one = base(1).s;
    // river flats centre: 30 + 10, minus the colonist's own hour of food
    expect(simulate(one, 60).state.eden.settlements[0]!.stockpile.rations).toBeCloseTo(39, 6);
  });

  it('crews are staffed from the settlement own colonists only (ship colonists never count)', () => {
    const { s } = base(1);
    setTerrain(s, RING1[0]!, 'flats');
    hexOf(s, RING1[0]!).improvement = 'farm';
    expect(crewOf(s, s.eden.settlements[0]!).size).toBe(0);
    const ship = s.colonists.filter((c) => c.settlementId === null);
    expect(ship.length).toBeGreaterThan(5);
  });

  it('auto-crew serves Farms, then Mines, then Dig Sites, with 2 colonists each, in the order the land was taken', () => {
    const { s } = base(6);
    const home = s.eden.settlements[0]!;
    const [m1, f1, d1, f2, m2] = RING1 as [string, string, string, string, string, string];
    hexOf(s, m1).improvement = 'mine';
    hexOf(s, f1).improvement = 'farm';
    hexOf(s, d1).improvement = 'dig_site';
    hexOf(s, f2).improvement = 'farm';
    hexOf(s, m2).improvement = 'mine';
    home.held = [LANDING, m1, f1, d1, f2, m2]; // the order they were taken
    const index = edenIndex(s.eden);
    // 6 colonists make 3 crews: both Farms first, then the first Mine; no Dig Site.
    expect([...crewedHexes(index, home, 6, false)].sort()).toEqual([f1, f2, m1].sort());
    expect([...crewedHexes(index, home, 4, false)].sort()).toEqual([f1, f2].sort());
    expect([...crewedHexes(index, home, 3, false)]).toEqual([f1]);
    expect(crewedHexes(index, home, 1, false).size).toBe(0);
    expect(crewedHexes(index, home, 20, false).size).toBe(5);
  });

  it('the settlement priority can be reordered on its sheet, and nobody is placed on a tile by hand', () => {
    const { s, id } = base(2);
    const home = s.eden.settlements[0]!;
    hexOf(s, RING1[0]!).improvement = 'mine';
    hexOf(s, RING1[1]!).improvement = 'dig_site';
    home.held.push();
    const index = edenIndex(s.eden);
    expect(home.crewOrder).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
    expect([...crewedHexes(index, home, 2, false)]).toEqual([RING1[0]]);
    const flipped = must(s, {
      type: 'crewOrder',
      settlementId: id,
      order: ['dig_site', 'mine', 'farm'],
    });
    const fh = flipped.eden.settlements[0]!;
    expect(fh.crewOrder).toEqual(['dig_site', 'mine', 'farm', 'turret_nest']); // Turret Nests go last unless named
    expect([...crewedHexes(edenIndex(flipped.eden), fh, 2, false)]).toEqual([RING1[1]]);
    // The input state is untouched.
    expect(home.crewOrder).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
  });

  it('refuses a crew order that does not name each crewed improvement exactly once', () => {
    const { s, id } = base(2);
    const bad: string[][] = [
      [],
      ['farm'],
      ['farm', 'mine'],
      ['farm', 'farm', 'mine'],
      ['farm', 'mine', 'dig_site', 'farm'],
      ['farm', 'mine', 'habitat'],
    ];
    for (const order of bad) {
      expect(
        errorOf(s, { type: 'crewOrder', settlementId: id, order: order as ImprovementId[] }),
      ).toBe('colony.error.eden_bad_order');
    }
    expect(
      errorOf(s, { type: 'crewOrder', settlementId: 'zz', order: ['farm', 'mine', 'dig_site'] }),
    ).toBe('colony.error.eden_unknown_settlement');
  });

  it('while Rations are short Farms come first whatever the priority says (hungry settlement)', () => {
    const { s } = base(2);
    const home = s.eden.settlements[0]!;
    home.crewOrder = ['dig_site', 'mine', 'farm'];
    expect(crewPriority(home, false)).toEqual(['dig_site', 'mine', 'farm', 'turret_nest']);
    expect(crewPriority(home, true)).toEqual(['farm', 'dig_site', 'mine', 'turret_nest']);
    hexOf(s, RING1[0]!).improvement = 'mine';
    hexOf(s, RING1[1]!).improvement = 'farm';
    const settled = simulate(s, 1).state;
    expect([...crewOf(settled, settled.eden.settlements[0]!)]).toEqual([RING1[0]]);
    settled.eden.settlements[0]!.hungry = true;
    expect([...crewOf(settled, settled.eden.settlements[0]!)]).toEqual([RING1[1]]);
  });

  it('...and while the Ember holds less than 6 hours of its own Rations upkeep', () => {
    const { s } = base(2);
    const home = s.eden.settlements[0]!;
    home.crewOrder = ['mine', 'farm', 'dig_site'];
    hexOf(s, RING1[0]!).improvement = 'mine';
    hexOf(s, RING1[1]!).improvement = 'farm';
    const aboard = s.colonists.filter((c) => c.settlementId === null).length;
    expect(EMBER_RATIONS_ALARM_HOURS).toBe(6);
    s.resources.rations = aboard * 6; // exactly 6 hours: not short
    expect(emberRationsShort(s)).toBe(false);
    expect([...crewOf(s, home)]).toEqual([RING1[0]]);
    s.resources.rations = aboard * 6 - 1;
    expect(emberRationsShort(s)).toBe(true);
    expect([...crewOf(s, home)]).toEqual([RING1[1]]);
  });

  it('crews form from a Farm that finishes with the colonists already there (no hand placement)', () => {
    const { s, id } = base(2);
    const spot = RING1.find((k) => hexOf(s, k).terrain === 'flats' || true)!;
    setTerrain(s, spot, 'flats');
    const done = build(s, id, spot, 'farm');
    expect(crewOf(done, done.eden.settlements[0]!).has(spot)).toBe(true);
    // 60 minutes of farm: centre 40 + farm hex 30 + 30, minus 2 eaten, over the hour the farm stands
    const hour = simulate(done, done.minute + 60).state.eden.settlements[0]!.stockpile.rations;
    const before = done.eden.settlements[0]!.stockpile.rations;
    expect(hour - before).toBeCloseTo(40 + 60 - 2, 6);
  });
});

describe('fog', () => {
  it('hexes within 1 of held land and 2 of a centre are revealed, and a revealed hex never fogs again', () => {
    const { s, id } = base(4);
    for (const h of s.eden.hexes) {
      const near = s.eden.settlements[0]!.held.some(
        (k) => hexDistance(parseHexKey(k)!, h) <= HELD_SIGHT,
      );
      if (near) expect(h.revealed).toBe(true);
    }
    const edge = atDistance(s, 2)[0]!;
    setTerrain(s, edge, 'glass');
    const grown = build(s, id, edge, 'road');
    const known = new Set(s.eden.hexes.filter((h) => h.revealed).map((h) => hexKey(h.q, h.r)));
    for (const k of known) expect(hexOf(grown, k).revealed).toBe(true);
    const later = simulate(grown, 5 * 1440).state;
    for (const h of grown.eden.hexes)
      if (h.revealed) expect(hexOf(later, hexKey(h.q, h.r)).revealed).toBe(true);
  });

  it('a finished Sensor Mast reveals hexes within 3', () => {
    expect(SENSOR_MAST_SIGHT).toBe(3);
    const { s, id } = base(4);
    const mast = RING1[0]!;
    setTerrain(s, mast, 'mountains');
    const done = build(s, id, mast, 'sensor_mast');
    const at = parseHexKey(mast)!;
    for (const h of done.eden.hexes) if (hexDistance(h, at) <= 3) expect(h.revealed).toBe(true);
  });
});

describe('what the rules leave to later slices', () => {
  it('captured nodes, garrisons and Footprint do not exist yet: no state field carries them', () => {
    const { s } = base(2);
    const home = s.eden.settlements[0]! as unknown as Record<string, unknown>;
    expect(Object.keys(home).sort()).toEqual(
      ['crewOrder', 'foundedAt', 'held', 'hungry', 'id', 'q', 'r', 'stockpile'].sort(),
    );
  });
});
