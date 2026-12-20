/**
 * Generating the lost wing (bible: "The Kindlings: the lost wing"): over 500 seeds the wing is always sixteen Kindlings
 * in the recipe's split, every wreck on a legal fogged hex of its region at least 3 from the Landfall hex and 2 from
 * another, K-03 the nearest in Ashfall with Hale alive, exactly 4 Lost and 2 Taken, and the pods and officers as
 * the tables say.
 */
import { describe, expect, it } from 'vitest';
import {
  CREW_PER_KINDLING,
  FLIGHT_RATING,
  LOST_BY_PLACE,
  OFFICERS_PER_KINDLING,
  POD_CLUSTER_PEOPLE,
} from '../../src/data/kindlings/balance';
import { RECIPE, kindlingId, kindlingNameKey } from '../../src/data/kindlings/wing';
import { createColony } from '../../src/shared/colony/state';
import type { Kindling, KindlingPlace } from '../../src/shared/colony/types';
import { generateEden } from '../../src/shared/eden/generate';
import { hexDistance, hexKey, parseHexKey } from '../../src/shared/eden/hex';
import { generateKindlings } from '../../src/shared/kindlings';
import { tables } from '../../src/i18n';
import { storyColony } from './helpers';

const SEEDS = Array.from({ length: 500 }, (_, i) => i + 1);
const wingFor = (seed: number) => generateKindlings(seed, generateEden(seed, 0), 0);
const placed = (k: Kindling) => parseHexKey(k.hex as string)!;

describe('the wing of a seed', () => {
  it('is sixteen named Kindlings in the recipe split, for 500 seeds', () => {
    for (const seed of SEEDS) {
      const { wing } = wingFor(seed);
      expect(wing.map((k) => k.id)).toEqual(
        Array.from({ length: 16 }, (_, i) => kindlingId(i + 1)),
      );
      for (const r of RECIPE) {
        const here = wing.filter((k) => k.place === r.place).map((k) => k.no);
        expect(here, `${seed} ${r.place}`).toHaveLength(r.count);
        for (const n of r.fixed) expect(here).toContain(n);
      }
      expect(wing.filter((k) => k.place === 'aboard').map((k) => k.no)).toEqual([1, 2]);
    }
  }, 60_000);

  it('has a name for every number in the locale file', () => {
    for (let n = 1; n <= 16; n++) expect(tables.en[kindlingNameKey(n)], `K-${n}`).toBeTruthy();
    expect(tables.en[kindlingNameKey(3)]).toBe('Grace Under Fire');
    expect(tables.en[kindlingNameKey(16)]).toBe('Silence Before the Dawn');
  }, 60_000);

  it('puts every Ashfall wreck on a legal fogged hex, 3 from Landfall and 2 from another, K-03 the nearest', () => {
    for (const seed of SEEDS) {
      const eden = generateEden(seed, 0);
      const wing = generateKindlings(seed, eden, 0).wing;
      const landing = parseHexKey(eden.landing)!;
      const here = wing.filter((k) => k.place === 'ashfall_canyon');
      expect(here).toHaveLength(5);
      for (const k of here) {
        expect(k.hex, `${seed} ${k.id}`).not.toBeNull();
        const h = eden.hexes.find((x) => hexKey(x.q, x.r) === k.hex)!;
        expect(h.region).toBe('ashfall_canyon');
        expect(h.feature).toBeUndefined();
        expect(h.revealed, `${seed} ${k.id} starts in fog`).toBe(false);
        expect(hexDistance(placed(k), landing)).toBeGreaterThanOrEqual(3);
      }
      for (const a of wing) {
        for (const b of wing) {
          if (a.no < b.no && a.hex !== null && b.hex !== null) {
            expect(
              hexDistance(placed(a), placed(b)),
              `${seed} ${a.id} ${b.id}`,
            ).toBeGreaterThanOrEqual(2);
          }
        }
      }
      const k3 = here.find((k) => k.no === 3)!;
      const nearest = Math.min(...here.map((k) => hexDistance(placed(k), landing)));
      expect(hexDistance(placed(k3), landing), `${seed} K-03 is the nearest`).toBe(nearest);
    }
  }, 60_000);

  it('leaves the wrecks of regions that are not on the board yet with no hex', () => {
    const { wing } = wingFor(7);
    for (const k of wing) {
      if (k.place === 'ashfall_canyon') continue;
      expect(k.hex, k.id).toBeNull();
      expect(k.pods.every((c) => c.hex === null)).toBe(true);
    }
  }, 60_000);

  it('has exactly 4 Lost crews (1 Ashfall, 1 Silverrun, 2 Glass Flats) and 2 Taken, K-12 among them', () => {
    for (const seed of SEEDS) {
      const { wing } = wingFor(seed);
      const lost = wing.filter((k) => k.fate === 'lost');
      expect(lost).toHaveLength(4);
      for (const [place, n] of Object.entries(LOST_BY_PLACE)) {
        expect(lost.filter((k) => k.place === (place as KindlingPlace))).toHaveLength(n);
      }
      const taken = wing.filter((k) => k.fate === 'taken');
      expect(taken.map((k) => k.place).sort()).toEqual(['glass_flats', 'silverrun_basin']);
      expect(taken.some((k) => k.no === 12)).toBe(true);
      // The story's wrecks are never Lost.
      for (const n of [3, 7, 12, 16]) expect(wing[n - 1]!.fate).not.toBe('lost');
      expect(wing[2]!.fate).toBe('survived'); // K-03 carries Hale, and she lives
      expect(wing.filter((k) => k.fate === 'survived')).toHaveLength(8);
    }
  }, 60_000);

  it('keeps 20 to 45% of a surviving crew alive, 35 to 50% of a taken one, none of a lost one', () => {
    for (const seed of SEEDS) {
      for (const k of wingFor(seed).wing) {
        if (k.fate === 'survived') {
          expect(k.survivors).toBeGreaterThanOrEqual(CREW_PER_KINDLING * 0.2);
          expect(k.survivors).toBeLessThanOrEqual(CREW_PER_KINDLING * 0.45);
        } else if (k.fate === 'taken') {
          expect(k.survivors).toBeGreaterThanOrEqual(CREW_PER_KINDLING * 0.35);
          expect(k.survivors).toBeLessThanOrEqual(CREW_PER_KINDLING * 0.5);
          expect(k.officers.every((o) => o.alive)).toBe(true);
        } else {
          expect(k.survivors).toBe(0);
        }
      }
    }
  }, 60_000);

  it('gives each Kindling four named officers, at least two alive in a surviving crew, the pilot often', () => {
    let pilots = 0;
    let withPilot = 0;
    for (const seed of SEEDS) {
      for (const k of wingFor(seed).wing) {
        expect(k.officers.map((o) => o.role)).toEqual(['captain', 'pilot', 'engineer', 'gunnery']);
        expect(k.officers).toHaveLength(OFFICERS_PER_KINDLING);
        for (const o of k.officers) {
          expect(tables.en[o.givenKey]).toBeTruthy();
          expect(tables.en[o.familyKey]).toBeTruthy();
          expect(o.traits).toHaveLength(3);
        }
        const [captain, pilot, engineer, gunnery] = k.officers as [
          (typeof k.officers)[number],
          (typeof k.officers)[number],
          (typeof k.officers)[number],
          (typeof k.officers)[number],
        ];
        expect(captain.skills.command).toBeGreaterThanOrEqual(7);
        expect(captain.skills.command).toBeLessThanOrEqual(9);
        expect(pilot.skills.command).toBeGreaterThanOrEqual(6);
        expect(pilot.skills.command).toBeLessThanOrEqual(8);
        expect(engineer.skills.engineering).toBeGreaterThanOrEqual(6);
        expect(engineer.skills.engineering).toBeLessThanOrEqual(8);
        expect(gunnery.skills.combat).toBeGreaterThanOrEqual(6);
        expect(gunnery.skills.combat).toBeLessThanOrEqual(8);
        expect(pilot.rating).toBeGreaterThanOrEqual(FLIGHT_RATING[0]);
        expect(pilot.rating).toBeLessThanOrEqual(FLIGHT_RATING[1]);
        expect(captain.rating).toBeUndefined();
        if (k.fate === 'survived') {
          expect(k.officers.filter((o) => o.alive).length).toBeGreaterThanOrEqual(2);
          pilots++;
          if (pilot.alive) withPilot++;
        }
        if (k.no === 3 || k.no === 16) expect(pilot.rating).toBe(3);
      }
    }
    expect(withPilot / pilots).toBeGreaterThan(2 / 3);
  }, 60_000);

  it('loads follow the shares', () => {
    const counts: Record<string, number> = { spares: 0, rations: 0, medical: 0, survey: 0 };
    for (const seed of SEEDS) for (const k of wingFor(seed).wing) counts[k.load]!++;
    const total = 500 * 16;
    expect(Math.abs((counts.spares! / total) * 100 - 30)).toBeLessThan(2);
    expect(Math.abs((counts.rations! / total) * 100 - 25)).toBeLessThan(2);
    expect(Math.abs((counts.medical! / total) * 100 - 20)).toBeLessThan(2);
    expect(Math.abs((counts.survey! / total) * 100 - 25)).toBeLessThan(2);
  }, 60_000);
});

describe('escape pods', () => {
  it('put 5 to 15% of each crew in 2 to 4 clusters of 8 to 30 within 3 hexes of the wreck', () => {
    let clusters = 0;
    let named = 0;
    let loads = 0;
    for (const seed of SEEDS) {
      for (const k of wingFor(seed).wing) {
        if (k.place === 'aboard') {
          expect(k.pods).toEqual([]);
          continue;
        }
        expect(k.pods.length).toBeGreaterThanOrEqual(2);
        expect(k.pods.length).toBeLessThanOrEqual(4);
        const people = k.pods.reduce((n, c) => n + c.people, 0);
        expect(people).toBeGreaterThanOrEqual(CREW_PER_KINDLING * 0.05);
        expect(people).toBeLessThanOrEqual(CREW_PER_KINDLING * 0.15);
        for (const c of k.pods) {
          expect(c.people).toBeGreaterThanOrEqual(POD_CLUSTER_PEOPLE[0]);
          expect(c.people).toBeLessThanOrEqual(POD_CLUSTER_PEOPLE[1]);
          expect(c.home).toBe(false); // found only if its hex happens to be in view at the start
          clusters++;
          if (c.specialist) named++;
          if (c.load !== null) loads++;
          if (k.hex !== null) {
            expect(c.hex, `${seed} ${c.id}`).not.toBeNull();
            const d = hexDistance(parseHexKey(c.hex!)!, placed(k));
            expect(d).toBeGreaterThanOrEqual(1);
            expect(d).toBeLessThanOrEqual(3);
          }
        }
      }
    }
    expect(Math.abs((named / clusters) * 100 - 25)).toBeLessThan(3); // one cluster in four
    expect(Math.abs((loads / clusters) * 100 - 33)).toBeLessThan(3); // one in three
  }, 60_000);

  it("scatter the Ember's twelve pods, about 120 people, round the Landfall hex", () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const eden = generateEden(seed, 0);
      const { emberPods } = generateKindlings(seed, eden, 0);
      expect(emberPods).toHaveLength(4);
      expect(emberPods.reduce((n, c) => n + c.pods, 0)).toBe(12);
      const people = emberPods.reduce((n, c) => n + c.people, 0);
      expect(people).toBeGreaterThanOrEqual(108);
      expect(people).toBeLessThanOrEqual(132);
      const hexes = emberPods.map((c) => c.hex);
      expect(new Set(hexes).size).toBe(4);
      for (const c of emberPods) {
        const d = hexDistance(parseHexKey(c.hex!)!, { q: 0, r: 0 });
        expect(d).toBeGreaterThanOrEqual(2);
        expect(d).toBeLessThanOrEqual(3);
        expect(eden.hexes.find((h) => hexKey(h.q, h.r) === c.hex)!.feature).toBeUndefined();
      }
    }
  }, 60_000);
});

describe('the start of each state', () => {
  it('Ashfall is Heard with a fix within 1 of the wreck, the hangar pair Aboard, the rest Missing', () => {
    const { wing } = wingFor(3);
    for (const k of wing) {
      if (k.place === 'aboard') expect(k.status).toBe('aboard');
      else if (k.place === 'ashfall_canyon') {
        expect(k.status).toBe('heard');
        expect(k.heardAt).toBe(0);
        expect(hexDistance(parseHexKey(k.fix!)!, placed(k))).toBeLessThanOrEqual(1);
      } else expect(k.status).toBe('missing');
    }
  }, 60_000);
});

describe('determinism', () => {
  it('is the same for a seed, differs between seeds and never touches the ship rng', () => {
    expect(wingFor(11)).toEqual(wingFor(11));
    expect(wingFor(11)).not.toEqual(wingFor(12));
    const s = createColony(11, 0);
    const before = s.rngState;
    const story = storyColony(11);
    expect(story.rngState).toBe(before);
    expect(story.kindlings.wing).toHaveLength(16);
    expect(story.kindlings.wing).toEqual(wingFor(11).wing);
  }, 60_000);

  it('a colony that has not begun its story, and a sandbox, have no wing', () => {
    expect(createColony(5, 0).kindlings.wing).toEqual([]);
  }, 60_000);
});
