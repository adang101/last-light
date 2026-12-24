import { describe, expect, it } from 'vitest';
import {
  CREWED_IMPROVEMENTS,
  IMPROVEMENTS,
  getImprovementDef,
} from '../../src/data/eden/improvements';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState, ImprovementId, TerrainId } from '../../src/shared/colony/types';
import { hexDistance, hexKey, parseHexKey } from '../../src/shared/eden/hex';
import { aegisZoneKeys, crewOf, hexYield, housingOf } from '../../src/shared/eden/rules';
import { RING1, errorOf, founded, hexOf, must, setTerrain, settle } from './helpers';

const H = RING1[0] as string;

/** A base with 2 colonists living on Eden (enough to build and to crew one improvement). */
function base(seed = 1): { s: ColonyState; id: string } {
  const f = founded(seed);
  settle(f.s, f.id, 2);
  f.s.resources.alloys = 2000;
  return f;
}

const improve = (id: string, hex: string, improvement: ImprovementId) =>
  ({ type: 'improve', settlementId: id, hex, improvement }) as const;

describe('improvement catalog', () => {
  it('matches the bible table', () => {
    const row = (id: ImprovementId) => {
      const d = getImprovementDef(id);
      return [d.cost, d.minutes];
    };
    expect(IMPROVEMENTS.map((i) => i.id)).toEqual([
      'farm',
      'mine',
      'habitat',
      'road',
      'landing_pad',
      'sensor_mast',
      'dig_site',
      'turret_nest',
      'wall',
      'dampener_pylon',
    ]);
    expect(row('farm')).toEqual([80, 60]);
    expect(row('mine')).toEqual([120, 90]);
    expect(row('habitat')).toEqual([150, 120]);
    expect(row('road')).toEqual([20, 20]);
    expect(row('landing_pad')).toEqual([200, 180]);
    expect(row('sensor_mast')).toEqual([120, 90]);
    expect(row('dig_site')).toEqual([100, 60]);
    expect(row('turret_nest')).toEqual([150, 120]);
    expect(row('wall')).toEqual([60, 45]);
    expect(row('dampener_pylon')).toEqual([250, 150]);
  });

  it('crews of 2 for Farms, Mines, Dig Sites and Turret Nests only, in that default priority', () => {
    for (const d of IMPROVEMENTS) {
      expect(d.crew, d.id).toBe(
        ['farm', 'mine', 'dig_site', 'turret_nest'].includes(d.id) ? 2 : undefined,
      );
    }
    expect(CREWED_IMPROVEMENTS).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
  });
});

describe('improve action', () => {
  it('pays from the ship stores at once and starts one job', () => {
    const { s, id } = base();
    setTerrain(s, H, 'flats');
    const r = must(s, improve(id, H, 'farm'));
    expect(r.resources.alloys).toBe(s.resources.alloys - 80);
    expect(r.eden.settlements[0]?.job).toEqual({ hex: H, improvement: 'farm', remaining: 60 });
    expect(hexOf(r, H).improvement).toBeUndefined(); // not yet
    expect(errorOf(r, improve(id, RING1[1] as string, 'road'))).toBe('colony.error.eden_job_busy');
    expect(s.eden.settlements[0]?.job).toBeUndefined(); // the input is untouched
  });

  it('follows the terrain rules', () => {
    const cases: [ImprovementId, TerrainId, boolean][] = [
      ['farm', 'flats', true],
      ['farm', 'coast', true],
      ['farm', 'canyon', false],
      ['farm', 'ash', false],
      ['mine', 'canyon', true],
      ['mine', 'mountains', true],
      ['mine', 'flats', false],
      ['sensor_mast', 'mountains', true],
      ['sensor_mast', 'canyon', false],
      ['habitat', 'canyon', true],
      ['habitat', 'forest', true],
      ['habitat', 'ash', false],
      ['road', 'ash', true],
      ['road', 'glass', true],
      ['landing_pad', 'ash', true],
      ['landing_pad', 'flats', true],
    ];
    for (const [improvement, terrain, ok] of cases) {
      const { s, id } = base();
      setTerrain(s, H, terrain);
      expect(errorOf(s, improve(id, H, improvement)), `${improvement} on ${terrain}`).toBe(
        ok ? undefined : 'colony.error.eden_terrain',
      );
    }
  });

  it('a Habitat must be next to the settlement centre; a Dig Site needs a ruin and a ruin takes nothing else', () => {
    const { s, id } = base();
    const two = s.eden.hexes.find(
      (h) =>
        hexDistance(h, { q: 0, r: 0 }) === 2 &&
        h.feature === undefined &&
        !aegisZoneKeys(s.eden.hexes).has(hexKey(h.q, h.r)),
    )!;
    setTerrain(s, hexKey(two.q, two.r), 'canyon');
    s.eden.settlements[0]!.held.push(hexKey(two.q, two.r)); // held land two out, as an earlier build would leave it
    expect(errorOf(s, improve(id, hexKey(two.q, two.r), 'habitat'))).toBe(
      'colony.error.eden_terrain',
    );
    expect(errorOf(s, improve(id, hexKey(two.q, two.r), 'road'))).toBeUndefined();

    expect(errorOf(s, improve(id, H, 'dig_site'))).toBe('colony.error.eden_terrain');
    hexOf(s, H).feature = 'ruin';
    expect(errorOf(s, improve(id, H, 'dig_site'))).toBeUndefined();
    for (const other of [
      'farm',
      'mine',
      'habitat',
      'road',
      'landing_pad',
      'sensor_mast',
    ] as const) {
      expect(errorOf(s, improve(id, H, other)), other).toBe('colony.error.eden_terrain');
    }
    hexOf(s, H).feature = 'relay';
    expect(errorOf(s, improve(id, H, 'dig_site'))).toBe('colony.error.eden_terrain');
  });

  it('is refused off the settlement land, in fog, on the centre, twice, without people, or without Alloys', () => {
    const { s, id } = base();
    setTerrain(s, H, 'canyon');
    const far = s.eden.hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 3)!;
    far.revealed = true;
    expect(errorOf(s, improve(id, hexKey(far.q, far.r), 'road'))).toBe(
      'colony.error.eden_outside_border',
    );
    expect(errorOf(s, improve(id, '0,0', 'road'))).toBe('colony.error.eden_hex_blocked');
    expect(errorOf(s, improve(id, 'x', 'road'))).toBe('colony.error.eden_bad_hex');
    expect(errorOf(s, improve('zz', H, 'road'))).toBe('colony.error.eden_unknown_settlement');
    expect(errorOf(s, improve(id, H, 'bogus' as ImprovementId))).toBe('colony.error.eden_terrain');

    const fog = structuredClone(s);
    hexOf(fog, H).revealed = false;
    expect(errorOf(fog, improve(id, H, 'road'))).toBe('colony.error.eden_not_revealed');

    const done = structuredClone(s);
    hexOf(done, H).improvement = 'road';
    expect(errorOf(done, improve(id, H, 'mine'))).toBe('colony.error.eden_improved');

    const empty = founded(1);
    expect(errorOf(empty.s, improve(empty.id, H, 'road'))).toBe('colony.error.eden_no_pop');

    s.resources.alloys = 119;
    expect(errorOf(s, improve(id, H, 'mine'))).toBe('colony.error.cannot_afford');
    s.resources.alloys = 120;
    expect(errorOf(s, improve(id, H, 'mine'))).toBeUndefined();
  });
});

describe('building', () => {
  it('remaining falls one a minute and the improvement lands with an event', () => {
    const { s, id } = base();
    setTerrain(s, H, 'canyon');
    const start = must(s, improve(id, H, 'road')); // 20 minutes
    const half = simulate(start, 10);
    expect(half.state.eden.settlements[0]?.job?.remaining).toBe(10);
    expect(half.events.filter((e) => e.type === 'improve_done')).toEqual([]);
    const done = simulate(start, 20);
    expect(hexOf(done.state, H).improvement).toBe('road');
    expect(done.state.eden.settlements[0]?.job).toBeUndefined();
    expect(done.events.filter((e) => e.type === 'improve_done')).toEqual([
      { type: 'improve_done', minute: 20, settlementId: id, hex: H, improvement: 'road' },
    ]);
    // The settlement can start another job at once.
    expect(errorOf(done.state, improve(id, RING1[1] as string, 'road'))).toBeUndefined();
  });

  it('goes 1.5 times as fast with a settlement colonist of Engineering 7 or more', () => {
    const { s, id } = base();
    setTerrain(s, H, 'flats');
    const ship = s.colonists.find((c) => c.settlementId === null)!;
    ship.skills = { ...ship.skills, engineering: 10 }; // a ship colonist does not count
    const slow = must(s, improve(id, H, 'farm'));
    expect(simulate(slow, 59).state.eden.settlements[0]?.job).toBeDefined();
    expect(simulate(slow, 60).state.eden.settlements[0]?.job).toBeUndefined();

    const living = s.colonists.find((c) => c.settlementId === id)!;
    living.skills = { ...living.skills, engineering: 7 };
    const fast = must(s, improve(id, H, 'farm'));
    expect(simulate(fast, 39).state.eden.settlements[0]?.job).toBeDefined();
    expect(simulate(fast, 40).state.eden.settlements[0]?.job).toBeUndefined(); // 60 / 1.5
    living.skills = { ...living.skills, engineering: 6 };
    expect(
      simulate(must(s, improve(id, H, 'farm')), 59).state.eden.settlements[0]?.job,
    ).toBeDefined();
  });

  it('a Farm adds 30 Rations an hour and a Mine 30 Alloys on a crewed hex', () => {
    const { s, id } = base();
    setTerrain(s, H, 'flats');
    setTerrain(s, RING1[1] as string, 'canyon');
    hexOf(s, H).improvement = 'farm';
    hexOf(s, RING1[1] as string).improvement = 'mine';
    expect(hexYield(hexOf(s, H))).toEqual({ rations: 60, alloys: 0, data: 0 });
    expect(hexYield(hexOf(s, RING1[1] as string))).toEqual({ rations: 0, alloys: 55, data: 0 });
    s.colonists.filter((c) => c.settlementId === id).forEach((c) => (c.settlementId = null));
    settle(s, id, 4);
    const made = simulate(s, 60).state.eden.settlements[0]!.stockpile;
    // centre 40 + farm hex 60 - 4 eaten
    expect(made.rations).toBeCloseTo(96, 6);
  });

  it('a Habitat raises housing by 6', () => {
    const { s, id } = base();
    setTerrain(s, H, 'canyon');
    const built = simulate(must(s, improve(id, H, 'habitat')), 120).state;
    expect(hexOf(built, H).improvement).toBe('habitat');
    expect(housingOf(built.eden, built.eden.settlements[0]!)).toBe(18);
    expect(
      housingOf(
        simulate(must(s, improve(id, H, 'habitat')), 119).state.eden,
        s.eden.settlements[0]!,
      ),
    ).toBe(12);
  });

  it('a Sensor Mast reveals every hex within 3', () => {
    const { s, id } = base();
    setTerrain(s, H, 'mountains');
    const at = parseHexKey(H)!;
    const fogged = s.eden.hexes.filter((h) => !h.revealed && hexDistance(h, at) <= 3);
    expect(fogged.length).toBeGreaterThan(0);
    const before = simulate(must(s, improve(id, H, 'sensor_mast')), 89).state;
    for (const h of fogged) expect(hexOf(before, hexKey(h.q, h.r)).revealed).toBe(false);
    const built = simulate(must(s, improve(id, H, 'sensor_mast')), 90).state;
    for (const h of built.eden.hexes) {
      if (hexDistance(h, at) <= 3) expect(h.revealed).toBe(true);
    }
    // Never re-fogged, and hexes beyond the mast stay as they were.
    const later = simulate(built, 1000).state;
    for (const h of later.eden.hexes) {
      if (built.eden.hexes.find((x) => x.q === h.q && x.r === h.r)!.revealed)
        expect(h.revealed).toBe(true);
    }
  });

  it('a Dig Site goes on a ruin and adds 15 Data an hour once crewed', () => {
    const { s, id } = base();
    hexOf(s, H).feature = 'ruin';
    const home = s.eden.settlements[0]!;
    expect(crewOf(s, home).has(H)).toBe(false);
    const built = simulate(must(s, improve(id, H, 'dig_site')), 60).state;
    expect(hexOf(built, H).improvement).toBe('dig_site');
    expect(crewOf(built, built.eden.settlements[0]!).has(H)).toBe(true); // 2 colonists live here
    const t = hexOf(built, H).terrain;
    expect(hexYield(hexOf(built, H)).data).toBe((t === 'forest' ? 5 : t === 'glass' ? 10 : 0) + 15);
  });
});
