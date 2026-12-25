/** The M4f review's rule findings: housing, roads beside improvements, the drop's way home, beds, the draw, gaps. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESCENT_MINUTES, TERRAIN_TRAVEL_MINUTES } from '../../src/data/missions/balance';
import { planMap } from '../../src/game/eden/mapPlan';
import { edenKeys } from '../../src/game/eden/art';
import { cachedRoute } from '../../src/game/squads/missionLayers';
import { bedCountOf } from '../../src/shared/campaign/beds';
import { freeBeds } from '../../src/shared/campaign/people';
import { migrateColony } from '../../src/shared/colony/migrate';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState, EdenHex, Mission } from '../../src/shared/colony/types';
import { hexKey } from '../../src/shared/eden/hex';
import { housingOf } from '../../src/shared/eden/rules';
import { planShuttleRun } from '../../src/shared/eden/shuttle';
import { dropReturnAt, groundRoute, hexTravelMinutes } from '../../src/shared/missions/travel';
import { withSecond, layRoads } from './actTwoBoard';
import { hexOf, settle } from './helpers';

describe('the Settler Charter’s housing', () => {
  it('houses 18 before Habitats, in the beds and on the shuttle too', () => {
    const { s, base } = withSecond();
    const home = s.eden.settlements[0]!;
    const beds = bedCountOf(s);
    expect(housingOf(s, home)).toBe(12);
    s.research.done.push('settler_charter');
    expect(housingOf(s, home)).toBe(18);
    expect(bedCountOf(s)).toBe(beds + 12);
    // Twelve live there; a thirteenth may land.
    settle(s, base, 12);
    const next = s.colonists.find((c) => c.settlementId === null)!;
    s.eden.shuttle.down = [next.id];
    s.eden.shuttle.bound[next.id] = base;
    expect(planShuttleRun(s).down).toEqual([next.id]);
  });
});

describe('a Road beside an improvement', () => {
  const beside = (): { s: ColonyState; key: string } => {
    const { s, roads } = withSecond();
    const h = hexOf(s, roads[0]!);
    h.terrain = 'canyon';
    h.improvement = 'farm';
    return { s, key: roads[0]! };
  };

  it('speeds travel like any Road', () => {
    const { s, key } = beside();
    const h = hexOf(s, key);
    expect(hexTravelMinutes(h)).toBe(TERRAIN_TRAVEL_MINUTES.canyon);
    h.road = true;
    expect(hexTravelMinutes(h)).toBeLessThan(TERRAIN_TRAVEL_MINUTES.canyon);
  });

  it('is drawn on the war table and refreshes a cached route', () => {
    const { s, key } = beside();
    const drawn = (): string[] =>
      planMap({ hexes: s.eden.hexes, settlements: [] })
        .find((p) => p.key === key)!
        .layers.map((l) => l.key);
    const m = {
      id: 'beside',
      hex: hexKey(2, 0),
      originId: s.eden.settlements[0]!.id,
      departAt: 0,
      arriveAt: 500,
    } as unknown as Mission;
    const before = cachedRoute(s, m);
    expect(drawn()).not.toContain(edenKeys.roadLoop);
    hexOf(s, key).road = true;
    expect(drawn()).toContain(edenKeys.roadLoop);
    expect(cachedRoute(s, m).ground).not.toBeUndefined();
    expect(cachedRoute(s, m)).not.toBe(before);
  });
});

describe('a Cinder drop’s way home', () => {
  it('takes the next flight of either working shuttle', () => {
    const { s } = withSecond();
    s.eden.shuttle.second = { flyAt: null, readyAt: 0, destroyed: false };
    const at = hexKey(4, 0); // the second settlement's own centre: no walk
    expect(dropReturnAt(s, at, 185)).toBe(270 + DESCENT_MINUTES);
    expect(dropReturnAt(s, at, 270)).toBe(270 + DESCENT_MINUTES);
    expect(dropReturnAt(s, at, 271)).toBe(360 + DESCENT_MINUTES);
    s.eden.shuttle.destroyed = true;
    expect(dropReturnAt(s, at, 300)).toBe(450 + DESCENT_MINUTES);
    s.eden.shuttle.destroyed = false;
    s.eden.shuttle.second.destroyed = true;
    expect(dropReturnAt(s, at, 185)).toBe(360 + DESCENT_MINUTES);
    // A damaged shuttle's late run is the one they catch.
    s.eden.shuttle.flyAt = 400;
    expect(dropReturnAt(s, at, 185)).toBe(400 + DESCENT_MINUTES);
  });
});

describe('beds promised to a standard wake', () => {
  it('are not free for the story wake', () => {
    const file = 'tests/eden/fixtures/v10-act1.json';
    const s = migrateColony(readFileSync(file, 'utf8'));
    s.resources.cryo = 100;
    s.campaign.wake = { choice: 'needed', remaining: 5, arrived: 0, nextAt: s.minute + 5 };
    while (freeBeds(s) > 5) {
      s.colonists.push({
        ...structuredClone(s.colonists[0]!),
        id: `c${1000 + s.colonists.length}`,
        roomId: null,
        settlementId: null,
        soldier: undefined,
      });
    }
    expect(freeBeds(s)).toBe(5);
    const ordered = applyAction(s, { type: 'wake' }, s.minute);
    expect(ordered.ok).toBe(true);
    expect(freeBeds(ordered.state)).toBe(0);
    const after = simulate(ordered.state, s.minute + 90).state;
    expect(after.colonists.length).toBe(s.colonists.length + 5);
    expect(freeBeds(after)).toBeGreaterThanOrEqual(0);
    expect(after.campaign.wake!.remaining).toBe(5);
  });
});

describe('the shuttle’s draw on a shared stockpile', () => {
  it('leaves each settlement its part, so a road cut that minute empties none', () => {
    const { s, base, roads } = withSecond();
    layRoads(s, base, roads);
    settle(s, base, 10);
    s.resources.rations = 0;
    for (const x of s.eden.settlements) x.stockpile.rations = 60;
    const run = (Math.floor(s.minute / 180) + 1) * 180;
    const flown = simulate(s, run);
    expect(flown.events.some((e) => e.type === 'shuttle_run')).toBe(true);
    const [a, b] = flown.state.eden.settlements;
    expect(a!.stockpile.rations).toBeGreaterThan(0);
    expect(a!.stockpile.rations).toBeCloseTo(b!.stockpile.rations);
  });
});

describe('a gap in the board', () => {
  const at = (q: number, r: number): [string, EdenHex] => [
    hexKey(q, r),
    { q, r, region: 'ashfall_canyon', terrain: 'flats', river: false, revealed: true },
  ];

  it('is walked round where a way exists', () => {
    const index = new Map([at(0, 0), at(0, 1), at(1, 1), at(2, 0)]);
    const route = groundRoute(index, { q: 0, r: 0 }, { q: 2, r: 0 });
    expect(route.path).toEqual([
      { q: 0, r: 0 },
      { q: 0, r: 1 },
      { q: 1, r: 1 },
      { q: 2, r: 0 },
    ]);
    expect(route.minutes).toBe(3 * TERRAIN_TRAVEL_MINUTES.flats);
    expect(route.costs).toHaveLength(3);
  });

  it('is crossed only where no way exists', () => {
    const index = new Map([at(0, 0), at(2, 0)]);
    const route = groundRoute(index, { q: 0, r: 0 }, { q: 2, r: 0 });
    expect(route.path).toHaveLength(3);
  });
});
