import { describe, expect, it } from 'vitest';
import { SHUTTLE_PERIOD_MINUTES } from '../../src/data/eden/balance';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import {
  carryCap,
  interceptionOdds,
  planShuttleRun,
  rollRun,
  rollRunDetail,
} from '../../src/shared/eden/shuttle';
import { actTwo } from './actTwoBoard';
import { addRoom, runningColony, uniformColony } from '../colony/helpers';
import { RING1, errorOf, founded, hexOf, must, settle, setTerrain } from './helpers';

const runs = (events: ColonyEvent[]) =>
  events.filter(
    (e): e is Extract<ColonyEvent, { type: 'shuttle_run' }> => e.type === 'shuttle_run',
  );
const aboard = (s: ColonyState) => s.colonists.filter((c) => c.settlementId === null);

describe('the shuttle schedule', () => {
  it('flies at every minute divisible by 180, and only then', () => {
    const { s } = founded(1);
    expect(s.eden.shuttle.nextRun).toBe(180);
    expect(runs(simulate(s, 179).events)).toEqual([]);
    const r = simulate(s, 541);
    expect(runs(r.events).map((e) => e.minute)).toEqual([180, 360, 540]);
    expect(r.state.eden.shuttle.nextRun).toBe(720);
    expect(SHUTTLE_PERIOD_MINUTES).toBe(180);
  });

  it('starts from the next multiple after the colony was created', () => {
    const { s } = founded(1, 1000);
    expect(s.eden.shuttle.nextRun).toBe(1080);
    expect(runs(simulate(s, 1079).events)).toEqual([]);
    expect(runs(simulate(s, 1080).events)).toHaveLength(1);
  });

  it('does nothing while no settlement is founded', () => {
    const s = uniformColony(2);
    const r = simulate(s, 1000);
    expect(runs(r.events)).toEqual([]);
    expect(r.state.eden.settlements).toEqual(s.eden.settlements);
    expect(r.state.eden.hexes).toEqual(s.eden.hexes);
  });

  it('the interception hook always reports a clear run today', () => {
    expect(rollRun(uniformColony(1), 180)).toBe('clear');
    expect(rollRun(uniformColony(9), 360)).toBe('clear');
  });
});

describe('sending colonists down', () => {
  it('queues them, takes them off their post at once, and lands them at the next run', () => {
    const start = runningColony(1);
    const { s: base, id } = (() => {
      const s = must(start, { type: 'found', q: 0, r: 0 });
      return { s, id: s.eden.settlements[0]!.id };
    })();
    const worker = base.colonists.find((c) => c.roomId !== null)!;
    const queued = must(base, { type: 'sendDown', colonistIds: [worker.id], settlementId: id });
    const w = queued.colonists.find((c) => c.id === worker.id)!;
    expect(w.roomId).toBeNull();
    expect(w.settlementId).toBeNull(); // still aboard, waiting in the Shuttle Bay
    expect(queued.eden.shuttle.down).toEqual([worker.id]);
    expect(queued.eden.shuttle.bound).toEqual({ [worker.id]: id });

    expect(
      simulate(queued, 179).state.colonists.find((c) => c.id === worker.id)!.settlementId,
    ).toBeNull();
    const landed = simulate(queued, 180);
    expect(landed.state.colonists.find((c) => c.id === worker.id)!.settlementId).toBe(id);
    expect(landed.state.eden.shuttle.down).toEqual([]);
    expect(landed.state.eden.shuttle.bound).toEqual({});
    expect(runs(landed.events)[0]).toMatchObject({ minute: 180, down: [worker.id], up: [] });
  });

  it('the queued stay out of auto-assign and room work; Eden colonists stay out of rooms and beds', () => {
    const { s, id } = founded(1);
    const idle = s.colonists.map((c) => c.id);
    const one = must(s, { type: 'sendDown', colonistIds: [idle[0] as string], settlementId: id });
    const two = must(one, { type: 'autoAssign' });
    expect(two.colonists.find((c) => c.id === idle[0])!.roomId).toBeNull();
    expect(two.colonists.filter((c) => c.roomId !== null).length).toBeGreaterThan(0);
    expect(
      errorOf(one, { type: 'assign', colonistId: idle[0] as string, roomId: s.rooms[1]!.id }),
    ).toBe('colony.error.eden_queued');
    const living = settle(one, id, 3);
    const three = must(one, { type: 'autoAssign' });
    for (const c of living) expect(three.colonists.find((x) => x.id === c)!.roomId).toBeNull();
    expect(
      errorOf(one, { type: 'assign', colonistId: living[0] as string, roomId: s.rooms[1]!.id }),
    ).toBe('colony.error.eden_away');
    const reactor = one.rooms.find((r) => r.type === 'reactor')!;
    expect(
      errorOf(one, {
        type: 'build',
        roomType: 'lab',
        layer: 1,
        x: 6,
        cells: 1,
        builderId: living[0] as string,
      }),
    ).toBe('colony.error.eden_away');
    expect(reactor).toBeDefined();
  });

  it('refuses colonists who are on Eden, building, already queued, unknown or listed twice', () => {
    const { s, id } = founded(1);
    const [a, b] = s.colonists.map((c) => c.id) as [string, string];
    const send = (ids: string[], settlementId = id) =>
      ({ type: 'sendDown', colonistIds: ids, settlementId }) as const;
    expect(errorOf(s, send([a], 'zz'))).toBe('colony.error.eden_unknown_settlement');
    expect(errorOf(s, send(['nobody']))).toBe('colony.error.unknown_colonist');
    expect(errorOf(s, send([]))).toBe('colony.error.unknown_colonist');
    expect(errorOf(s, send([a, a]))).toBe('colony.error.eden_queued');
    const queued = must(s, send([a]));
    expect(errorOf(queued, send([b, a]))).toBe('colony.error.eden_queued');
    expect(queued.eden.shuttle.down).toEqual([a]); // a failed action changes nothing
    settle(queued, id, 2); // b and (the next idle one) now live on Eden
    expect(errorOf(queued, send([b]))).toBe('colony.error.eden_away');
    const builder = s.colonists[5]!.id;
    const building = must(s, {
      type: 'build',
      roomType: 'lab',
      layer: 1,
      x: 6,
      cells: 1,
      builderId: builder,
    });
    expect(errorOf(building, send([builder]))).toBe('colony.error.builder_busy');
  });

  it('a settlement with no free housing keeps them queued; they land when there is room', () => {
    const { s, id } = founded(1);
    settle(s, id, 11);
    const ship = aboard(s).map((c) => c.id);
    let q = must(s, { type: 'sendDown', colonistIds: ship.slice(0, 3), settlementId: id });
    const run = simulate(q, 180);
    expect(runs(run.events)[0]).toMatchObject({ down: [ship[0]] }); // 12 housing: one fits
    expect(run.state.eden.shuttle.down).toEqual(ship.slice(1, 3));
    expect(Object.keys(run.state.eden.shuttle.bound)).toEqual(ship.slice(1, 3));
    // A finished Habitat adds room, so the rest land at the next run.
    setTerrain(run.state, RING1[0] as string, 'canyon');
    hexOf(run.state, RING1[0] as string).improvement = 'habitat';
    const next = simulate(run.state, 360);
    expect(runs(next.events)[0]).toMatchObject({ minute: 360, down: ship.slice(1, 3) });
    expect(next.state.eden.shuttle.down).toEqual([]);
    q = next.state;
    expect(q.colonists.filter((c) => c.settlementId === id)).toHaveLength(14);
  });
});

describe('bringing colonists up', () => {
  it('recall queues Eden colonists, who return aboard at the next run', () => {
    const { s, id } = founded(1);
    const [a, b] = settle(s, id, 2) as [string, string];
    expect(errorOf(s, { type: 'recall', colonistIds: [s.colonists[10]!.id] })).toBe(
      'colony.error.eden_not_on_eden',
    );
    expect(errorOf(s, { type: 'recall', colonistIds: ['nobody'] })).toBe(
      'colony.error.unknown_colonist',
    );
    const q = must(s, { type: 'recall', colonistIds: [a] });
    expect(q.eden.shuttle.up).toEqual([a]);
    expect(errorOf(q, { type: 'recall', colonistIds: [a, b] })).toBe('colony.error.eden_queued');
    expect(q.colonists.find((c) => c.id === a)!.settlementId).toBe(id); // still there until the run
    const r = simulate(q, 180);
    expect(r.state.colonists.find((c) => c.id === a)!.settlementId).toBeNull();
    expect(r.state.colonists.find((c) => c.id === b)!.settlementId).toBe(id);
    expect(runs(r.events)[0]).toMatchObject({ up: [a], down: [] });
    expect(r.state.eden.shuttle.up).toEqual([]);
    // Back aboard they are ordinary crew again.
    expect(must(r.state, { type: 'autoAssign' }).colonists.find((c) => c.id === a)).toBeDefined();
  });

  it('cancelShuttle removes a colonist from either queue', () => {
    const { s, id } = founded(1);
    const [a] = settle(s, id, 1) as [string];
    const b = aboard(s)[0]!.id;
    let q = must(s, { type: 'recall', colonistIds: [a] });
    q = must(q, { type: 'sendDown', colonistIds: [b], settlementId: id });
    expect(errorOf(q, { type: 'cancelShuttle', colonistId: 'nobody' })).toBe(
      'colony.error.unknown_colonist',
    );
    expect(errorOf(q, { type: 'cancelShuttle', colonistId: aboard(q)[3]!.id })).toBe(
      'colony.error.eden_not_queued',
    );
    q = must(q, { type: 'cancelShuttle', colonistId: b });
    expect(q.eden.shuttle.down).toEqual([]);
    expect(q.eden.shuttle.bound).toEqual({});
    q = must(q, { type: 'cancelShuttle', colonistId: a });
    expect(q.eden.shuttle.up).toEqual([]);
    expect(runs(simulate(q, 180).events)[0]).toMatchObject({ down: [], up: [] });
  });

  it('up is handled before down, so a full settlement can swap people in one run', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 12);
    const newcomer = aboard(s)[0]!.id;
    let q = must(s, { type: 'sendDown', colonistIds: [newcomer], settlementId: id });
    const r1 = simulate(q, 180);
    expect(runs(r1.events)[0]).toMatchObject({ down: [] }); // full
    q = must(r1.state, { type: 'recall', colonistIds: [living[0] as string] });
    const r2 = simulate(q, 360);
    expect(runs(r2.events)[0]).toMatchObject({ minute: 360, up: [living[0]], down: [newcomer] });
    expect(r2.state.colonists.filter((c) => c.settlementId === id)).toHaveLength(12);
  });
});

describe('carrying the stockpile up', () => {
  function loaded() {
    const { s, id } = founded(1);
    s.eden.settlements[0]!.stockpile = { rations: 0, alloys: 250.5, data: 10.25, cryo: 0 };
    setTerrain(s, '0,0', 'ash'); // nothing is made during the test
    return { s, id };
  }

  it('moves whole units to the ship; fractions stay', () => {
    const { s } = loaded();
    const r = simulate(s, 180);
    expect(r.state.resources.alloys).toBe(s.resources.alloys + 250);
    expect(r.state.resources.data).toBe(s.resources.data + 10);
    const left = r.state.eden.settlements[0]!.stockpile;
    expect(left.alloys).toBeCloseTo(0.5, 9);
    expect(left.data).toBeCloseTo(0.25, 9);
    expect(runs(r.events)[0]?.delivered).toEqual({ rations: 0, alloys: 250, data: 10, cryo: 0 });
  });

  it('stops at the ship caps and leaves the excess on Eden', () => {
    const { s } = loaded();
    s.resources.alloys = 900; // the cap is 1000
    const r = simulate(s, 180);
    expect(r.state.resources.alloys).toBe(1000);
    expect(r.state.eden.settlements[0]!.stockpile.alloys).toBeCloseTo(150.5, 9);
    s.resources.alloys = 1200; // already above the cap: nothing moves, nothing is taken away
    const over = simulate(s, 180);
    expect(over.state.resources.alloys).toBe(1200);
    expect(over.state.eden.settlements[0]!.stockpile.alloys).toBeCloseTo(250.5, 9);
  });

  it('carries every settlement, and Rations reach the ship stores', () => {
    const { s } = loaded();
    s.eden.settlements.push({
      ...structuredClone(s.eden.settlements[0]!),
      id: 'sx',
      q: 3,
      r: 0,
      stockpile: { rations: 40, alloys: 20, data: 0, cryo: 0 },
    });
    setTerrain(s, '3,0', 'ash');
    const r = simulate(s, 180);
    expect(r.state.resources.alloys).toBe(s.resources.alloys + 270);
    expect(r.state.resources.rations).toBe(s.resources.rations - 60 + 40); // 20 colonists eat 60 in 3 hours; 40 come up
    expect(runs(r.events)[0]?.delivered.rations).toBe(40);
  });
});

describe('planShuttleRun: the one plan the run and the preview share', () => {
  it('does not touch the state, and the run delivers exactly what it planned', () => {
    const { s, id } = founded(1, 179);
    settle(s, id, 2);
    const home = s.eden.settlements[0]!;
    home.stockpile.rations = 100.7;
    home.stockpile.alloys = 12.9;
    home.stockpile.data = 0.99;
    s.resources.rations = 0;
    const ids = aboard(s)
      .slice(0, 3)
      .map((c) => c.id);
    const q = must(s, { type: 'sendDown', colonistIds: ids, settlementId: id }, 179);
    const frozen = JSON.stringify(q);
    const plan = planShuttleRun(q);
    expect(JSON.stringify(q)).toBe(frozen);
    expect(plan.down).toEqual(ids);
    expect(plan.delivered.data).toBe(0); // under one unit: skipped
    expect(plan.takes.every((x) => x.amount >= 1 && Number.isInteger(x.amount))).toBe(true);
    const run = runs(simulate(q, 180).events)[0]!;
    // (the minute of the run itself still produces and eats before the shuttle leaves: Rations may differ by one)
    expect({ ...run.delivered, rations: 0 }).toEqual({ ...plan.delivered, rations: 0 });
    expect(Math.abs(run.delivered.rations - plan.delivered.rations)).toBeLessThanOrEqual(1);
    expect(run.down).toEqual(plan.down);
  });

  it('plans the colonists up before the ones down, and keeps those that do not fit', () => {
    const { s, id } = founded(1, 179);
    const home = s.eden.settlements[0]!;
    settle(s, id, 12); // housing of a tier-1 base is 12
    const ship = aboard(s)
      .slice(0, 2)
      .map((c) => c.id);
    const q = must(s, { type: 'sendDown', colonistIds: ship, settlementId: id }, 179);
    expect(planShuttleRun(q).stay).toEqual(ship);
    expect(planShuttleRun(q).down).toEqual([]);
    const down = s.colonists.find((c) => c.settlementId === id)!.id;
    const swap = must(q, { type: 'recall', colonistIds: [down] }, 179);
    // the recalled colonist leaves first, which frees one bed for the first one waiting
    expect(planShuttleRun(swap).up).toEqual([down]);
    expect(planShuttleRun(swap).down).toEqual([ship[0]]);
    expect(planShuttleRun(swap).stay).toEqual([ship[1]]);
    void home;
  });
});

describe('the second shuttle and the carry cap (M4f)', () => {
  /** An Act II colony with the Settler Charter and both shuttles. */
  function fleet(seed = 1) {
    const { s, base } = actTwo(seed);
    s.research.done.push('settler_charter');
    const bought = must(s, { type: 'upgradeShuttle', upgrade: 'second_shuttle' });
    return { s: bought, base };
  }
  const runs = (events: ColonyEvent[]) =>
    events.flatMap((e) =>
      e.type === 'shuttle_run' ? [{ minute: e.minute, shuttle: e.shuttle ?? 1 }] : [],
    );

  it('needs Settler Charter and costs 600 Alloys', () => {
    const { s } = actTwo(1);
    expect(errorOf(s, { type: 'upgradeShuttle', upgrade: 'second_shuttle' })).toBe(
      'colony.error.shuttle_upgrade_locked',
    );
    s.research.done.push('settler_charter');
    const bought = must(s, { type: 'upgradeShuttle', upgrade: 'second_shuttle' });
    expect(bought.resources.alloys).toBe(s.resources.alloys - 600);
    expect(bought.eden.shuttle.second).toEqual({ flyAt: null, readyAt: 0, destroyed: false });
  });

  it('leaves a run every 90 minutes, the two taking turns', () => {
    const { s } = fleet();
    s.eden.shuttle.upgrades.push('armor_plating'); // nothing is shot down and left grounded
    const flown = runs(simulate(s, 720).events);
    expect(flown.map((r) => r.minute % 90)).toEqual(flown.map(() => 0));
    for (const r of flown) expect(r.shuttle).toBe(r.minute % 180 === 0 ? 1 : 2);
  });

  it('rolls each shuttle on its own, each within 2 points of its odds over 10,000 runs', () => {
    const { s } = fleet();
    let first = 0;
    let second = 0;
    let both = 0;
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const a = rollRunDetail(s, i * 90, false, 1).outcome !== 'clear';
      const b = rollRunDetail(s, i * 90, false, 2).outcome !== 'clear';
      if (a) first++;
      if (b) second++;
      if (a && b) both++;
    }
    const p = interceptionOdds(s, 0, false).chance / 100;
    expect(Math.abs(first / N - p)).toBeLessThan(0.02);
    expect(Math.abs(second / N - p)).toBeLessThan(0.02);
    // Independent: the same minute does not intercept the two together more often than chance.
    expect(Math.abs(both / N - p * p)).toBeLessThan(0.02);
  }, 60_000);

  it('a shot-down shuttle leaves the other flying, and is rebuilt on its own', () => {
    const { s } = fleet();
    s.eden.shuttle.second!.destroyed = true;
    const flown = runs(simulate(s, 720).events);
    expect(flown.length).toBeGreaterThan(0);
    expect(flown.every((r) => r.shuttle === 1)).toBe(true);
    const rebuilt = must(s, { type: 'rebuildShuttle' });
    expect(rebuilt.eden.shuttle.second!.destroyed).toBe(false);
    expect(rebuilt.eden.shuttle.second!.readyAt).toBeGreaterThan(rebuilt.minute);
    expect(rebuilt.eden.shuttle.destroyed).toBe(false);
  });

  it('kills nobody offline, and gives the same result however the time is split', () => {
    let lost = 0;
    let grounded = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { s, base } = fleet(seed);
      const ids = settle(s, base, 6);
      s.eden.shuttle.up = ids.slice(0, 3);
      const people = s.colonists.length;
      const out = simulate(s, s.minute + 2880);
      lost += people - out.state.colonists.length;
      grounded += out.events.filter((e) => e.type === 'shuttle_grounded').length;
      if (seed <= 3) {
        let split = s;
        for (let m = s.minute + 97; m < s.minute + 2880; m += 97) split = simulate(split, m).state;
        expect(simulate(split, s.minute + 2880).state).toEqual(out.state);
      }
    }
    expect(lost).toBe(0);
    expect(grounded).toBeGreaterThan(0); // the case was met
  }, 60_000);

  it('carries 300, 800 or 2,000 of each resource a run by the Shuttle Bay’s tier, from Act II', () => {
    for (const [tier, carry] of [
      [1, 300],
      [2, 800],
      [3, 2000],
    ] as const) {
      const { s } = actTwo(1);
      s.military.hull.shuttle_bay.tier = tier;
      s.resources.alloys = 0;
      addRoom(s, 'storage_depot', 2, 0, 3, { tier: 3 });
      addRoom(s, 'storage_depot', 2, 3, 3, { tier: 3 });
      s.eden.settlements[0]!.stockpile.alloys = 600;
      expect(planShuttleRun(s).delivered.alloys).toBe(Math.min(600, carry));
      expect(carryCap(s)).toBe(carry);
    }
    const { s } = actTwo(1);
    s.aegis.act = 1;
    s.resources.alloys = 0;
    s.eden.settlements[0]!.stockpile.alloys = 600;
    expect(planShuttleRun(s).delivered.alloys).toBe(600); // Act I has no cap
  });
});
