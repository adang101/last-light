import { slotsOf } from '../../src/data/colony/rooms';
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_OFFLINE_MINUTES } from '../../src/data/colony/balance';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { MIN_BATTLE_MINUTES } from '../../src/data/missions/balance';
import { getRoomDef } from '../../src/data/colony/rooms';
import { applyAction } from '../../src/shared/colony/actions';
import { bedCount, isStriking } from '../../src/shared/colony/core';
import { isAboard } from '../../src/shared/colony/colonists';
import { powerStatus } from '../../src/shared/colony/power';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import type {
  ColonyAction,
  ColonyState,
  ImprovementId,
  RoomTypeId,
} from '../../src/shared/colony/types';
import { IMPROVEMENT_IDS } from '../../src/data/eden/improvements';
import { hexKey } from '../../src/shared/eden/hex';
import { crewOf, settlementPops } from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { newLog, playSession, SESSION_MINUTES } from './idlePlayer';
import type { PlayerLog } from './idlePlayer';
import { deepFreeze, runningColony, uniformColony } from './helpers';
import { markSeen } from '../../src/shared/aegis';
import { founded, settle } from '../eden/helpers';

vi.setConfig({ testTimeout: 60_000 });

const REPORT = process.env.COLONY_REPORT === '1';
const report = (...a: unknown[]) => {
  if (REPORT) console.info(...a);
};

/** Structural sanity that must hold in every reachable state. */
function checkInvariants(s: ColonyState): void {
  for (const k of ['rations', 'alloys', 'data', 'cryo', 'salvage'] as const) {
    expect(Number.isInteger(s.resources[k])).toBe(true);
    expect(s.resources[k]).toBeGreaterThanOrEqual(0);
  }
  for (const r of s.rooms) {
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.cells).toBeLessThanOrEqual(AFT_COLUMNS);
    expect(r.layer).toBeLessThanOrEqual(s.layersOpen);
    expect(r.tray).toBeGreaterThanOrEqual(0);
    const def = getRoomDef(r.type);
    expect(r.cells).toBeLessThanOrEqual(def.maxCells);
    const crew = s.colonists.filter((c) => c.roomId === r.id && !c.building).length;
    expect(crew).toBeLessThanOrEqual(slotsOf(def, r.cells));
    for (const o of s.rooms) {
      if (o !== r && o.layer === r.layer)
        expect(r.x + r.cells <= o.x || o.x + o.cells <= r.x).toBe(true);
    }
  }
  const ids = new Set(s.rooms.map((r) => r.id));
  expect(ids.size).toBe(s.rooms.length);
  for (const c of s.colonists) {
    if (c.roomId !== null) expect(ids.has(c.roomId)).toBe(true);
    expect(c.morale).toBeGreaterThanOrEqual(0);
    expect(c.morale).toBeLessThanOrEqual(100);
    if (c.building) {
      const room = s.rooms.find((r) => r.id === c.roomId);
      expect(room?.construction?.builderId).toBe(c.id);
    }
  }
}

const ROOM_TYPES: RoomTypeId[] = [
  'quarters',
  'mess_hall',
  'reactor',
  'hydroponics',
  'mine_shaft',
  'lab',
  'storage_depot',
];

function randomAction(s: ColonyState, rng: Rng): ColonyAction {
  const pickRoom = () => s.rooms[rng.int(0, s.rooms.length - 1)]!.id;
  const pickColonist = () => s.colonists[rng.int(0, s.colonists.length - 1)]!.id;
  switch (rng.int(0, 11)) {
    case 0:
    case 1:
    case 2:
      return {
        type: 'build',
        roomType: rng.pick(ROOM_TYPES),
        layer: rng.int(0, s.layersOpen),
        x: rng.int(0, AFT_COLUMNS - 1),
        cells: rng.int(1, 3),
        builderId: pickColonist(),
      };
    case 3:
      return { type: 'upgrade', roomId: pickRoom(), builderId: pickColonist() };
    case 4:
      return {
        type: 'move',
        roomId: pickRoom(),
        layer: rng.int(0, s.layersOpen),
        x: rng.int(0, 8),
      };
    case 5:
      return rng.chance(30) ? { type: 'demolish', roomId: pickRoom() } : { type: 'autoAssign' };
    case 6:
      return { type: 'dig' };
    case 7:
    case 8:
      return {
        type: 'assign',
        colonistId: pickColonist(),
        roomId: rng.chance(15) ? null : pickRoom(),
      };
    case 9:
      return { type: 'lock', colonistId: pickColonist(), locked: rng.chance(50) };
    case 10:
      return { type: 'collect', roomId: pickRoom() };
    default:
      return { type: 'collectAll' };
  }
}

/** A random but legal trajectory: states with rich structure (rooms, builds, strikes, hunger). */
function randomTrajectory(seed: number, steps: number): ColonyState[] {
  const rng = new Rng(seed);
  let s = createColony(seed, rng.int(0, 5000));
  const out: ColonyState[] = [s];
  for (let i = 0; i < steps; i++) {
    const minute = s.minute + rng.int(0, 400);
    const r = applyAction(s, randomAction(s, rng), minute);
    s = r.state;
    if (rng.chance(10)) {
      // Stress morale and stock so strikes, hunger and trays all happen.
      s = {
        ...s,
        resources: { ...s.resources, rations: rng.int(0, 50), alloys: rng.int(0, 3000) },
      };
      for (const c of s.colonists) if (rng.chance(15)) c.morale = rng.int(0, 100);
    }
    out.push(s);
  }
  return out;
}

describe('determinism and purity', () => {
  it('the same state and minute always give the same result', () => {
    const s = runningColony(9);
    const a = simulate(s, 3000);
    const b = simulate(s, 3000);
    expect(a).toEqual(b);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  });

  it('createColony is deterministic per seed and differs between seeds', () => {
    expect(createColony(5, 100)).toEqual(createColony(5, 100));
    expect(createColony(5, 100).colonists).not.toEqual(createColony(6, 100).colonists);
  });

  it('simulating a deeply frozen state does not throw (no mutation)', () => {
    expect(() => simulate(deepFreeze(runningColony()), 5000)).not.toThrow();
  });

  it('is independent of any clock: Date and performance are never read', () => {
    const a = simulate(runningColony(), 4000);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('1999-01-01T00:00:00Z'));
    const b = simulate(runningColony(), 4000);
    vi.setSystemTime(new Date('2099-01-01T00:00:00Z'));
    const c = simulate(runningColony(), 4000);
    vi.useRealTimers();
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('the rule sources contain no clock, DOM, Phaser or Math.random', () => {
    const dir = join(__dirname, '../../src/shared/colony');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, f).not.toMatch(
        /Date\b|performance\.|Math\.random|setTimeout|setInterval|window|document|phaser/i,
      );
    }
  });
});

describe('split invariance', () => {
  it('8 hours in one jump equals 480 one-minute steps', () => {
    const s = runningColony(4);
    let stepped = s;
    const events = [];
    for (let m = 1; m <= 480; m++) {
      const r = simulate(stepped, m);
      stepped = r.state;
      events.push(...r.events);
    }
    const jump = simulate(s, 480);
    expect(stepped).toEqual(jump.state);
    expect(events).toEqual(jump.events);
  });

  it('any random split of a random trajectory equals the single jump (states and events)', () => {
    const rng = new Rng(2024);
    let checked = 0;
    for (let seed = 1; seed <= 25; seed++) {
      for (const s of randomTrajectory(seed, 12)) {
        const total = rng.int(0, 3 * 1440);
        const cut = rng.int(0, total);
        const whole = simulate(s, s.minute + total);
        const first = simulate(s, s.minute + cut);
        const second = simulate(first.state, s.minute + total);
        expect(second.state).toEqual(whole.state);
        expect([...first.events, ...second.events]).toEqual(whole.events);
        // Three-way split, too.
        const cut2 = rng.int(cut, total);
        const mid = simulate(first.state, s.minute + cut2);
        expect(simulate(mid.state, s.minute + total).state).toEqual(whole.state);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it('actions at a split point agree with simulating first: applyAction(s, a, t) = apply to simulate(s, t)', () => {
    const rng = new Rng(77);
    for (const s of randomTrajectory(31, 20)) {
      const t = s.minute + rng.int(0, 600);
      const a = randomAction(s, rng);
      const direct = applyAction(s, a, t);
      const viaSim = applyAction(simulate(s, t).state, a, t);
      expect(direct.state).toEqual(viaSim.state);
      expect(direct.ok).toBe(viaSim.ok);
    }
  });

  it('structural invariants hold along random play, and inputs are never mutated', () => {
    for (let seed = 100; seed < 112; seed++) {
      const rng = new Rng(seed);
      let s = createColony(seed, 0);
      for (let i = 0; i < 40; i++) {
        const frozen = deepFreeze(s);
        const r = applyAction(frozen, randomAction(frozen, rng), frozen.minute + rng.int(0, 500));
        s = r.state;
        checkInvariants(s);
        if (!r.ok) expect(r.error).toMatch(/^colony\.error\./);
      }
    }
  });
});

describe('offline cap and performance', () => {
  it('simulates at most 7 days: a month away equals 7 days, and the minute jumps to now', () => {
    const s = runningColony(2);
    const week = simulate(s, MAX_OFFLINE_MINUTES);
    const month = simulate(s, 30 * 1440);
    expect(month.state.minute).toBe(30 * 1440);
    const sans = (st: typeof week.state) => ({
      ...st,
      minute: 0,
      eden: { ...st.eden, shuttle: { ...st.eden.shuttle, nextRun: 0 } },
    });
    expect(sans(month.state)).toEqual(sans(week.state)); // nextRun follows the jumped clock (tested in tests/eden)
    expect(month.events).toEqual(week.events);
    // The jump is not simulated: no cryo for the skipped days beyond the 7 simulated ones.
    expect(month.state.lastCryoDay).toBe(7);
  });

  it('exactly 7 days is fully simulated, 7 days and one minute adds nothing', () => {
    const s = runningColony(2);
    const a = simulate(s, MAX_OFFLINE_MINUTES + 1);
    expect(a.state.minute).toBe(MAX_OFFLINE_MINUTES + 1);
    expect({ ...a.state, minute: 0 }).toEqual({
      ...simulate(s, MAX_OFFLINE_MINUTES).state,
      minute: 0,
    });
  });

  it('7 days (10,080 steps) of a busy colony run fast', () => {
    const s = runningColony(3);
    s.resources.alloys = 5000;
    const busy = [
      { type: 'build', roomType: 'lab', layer: 1, x: 5, cells: 2, builderId: 'c20' },
      { type: 'build', roomType: 'mine_shaft', layer: 2, x: 0, cells: 3, builderId: 'c19' },
      { type: 'build', roomType: 'hydroponics', layer: 2, x: 4, cells: 3, builderId: 'c18' },
    ] as const;
    let state = s;
    for (const a of busy) state = applyAction(state, a, 0).state;
    state = applyAction(simulate(state, 40).state, { type: 'autoAssign' }, 40).state;
    simulate(state, 100); // warm up
    const t0 = performance.now();
    const r = simulate(state, 40 + 7 * 1440);
    const ms = performance.now() - t0;
    report(`7 days: ${ms.toFixed(1)} ms, ${r.events.length} events`);
    expect(r.state.minute).toBe(40 + 7 * 1440);
    expect(ms).toBeLessThan(200);
  });
});

/** Run the idle player for `days`, returning the final state, log and per-session snapshots. */
function playDays(seed: number, days: number, startDay = 0, from?: ColonyState) {
  let s = from ?? createColony(seed, 0);
  const log: PlayerLog = newLog();
  const snaps: {
    day: number;
    minute: number;
    rations: number;
    alloys: number;
    data: number;
    hungry: boolean;
    shut: number;
    meanMorale: number;
    rooms: number;
    beds: number;
    striking: number;
  }[] = [];
  for (let d = startDay; d < startDay + days; d++) {
    for (const m of SESSION_MINUTES) {
      const minute = d * 1440 + m;
      s = playSession(s, minute, log);
      s = simulate(s, minute + 5).state;
      snaps.push({
        day: d,
        minute,
        rations: s.resources.rations,
        alloys: s.resources.alloys,
        data: s.resources.data,
        hungry: s.hungry,
        shut: powerStatus(s).shutdown.length,
        meanMorale: s.colonists.reduce((a, c) => a + c.morale, 0) / s.colonists.length,
        rooms: s.rooms.length,
        beds: bedCount(s.rooms),
        striking: s.colonists.filter(isStriking).length,
      });
    }
  }
  return { state: s, log, snaps };
}

describe('the start colony', () => {
  it('is staffed at minute 0: Reactor and Hydroponics full, powered, producing from the first step', () => {
    const s = createColony(1, 0);
    const reactor = s.rooms.find((r) => r.type === 'reactor')!;
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    expect(s.colonists.filter((c) => c.roomId === reactor.id)).toHaveLength(2);
    expect(s.colonists.filter((c) => c.roomId === hydro.id)).toHaveLength(2);
    expect(powerStatus(s).shutdown).toEqual([]);
    expect(simulate(s, 60).state.rooms.find((r) => r.id === hydro.id)!.tray).toBeGreaterThan(30);
  });
});

describe('scripted idle player (3 sessions a day)', () => {
  it('keeps the colony fed, powered and growing for 3 days without a deadlock', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { state, log, snaps } = playDays(seed, 3);
      checkInvariants(state);
      report(
        `seed ${seed}`,
        JSON.stringify(snaps.map((x) => ({ ...x, meanMorale: Math.round(x.meanMorale) }))),
      );
      report(
        '  built',
        log.built.map((b) => `${b.minute}:${b.type}`).join(' '),
        'failures',
        JSON.stringify(log.failures),
      );
      const first = snaps[0]!;
      const last = snaps[snaps.length - 1]!;
      // Recovers once the player acts: powered and fed at every session end, nobody on strike.
      for (const x of snaps) {
        expect(x.shut, `seed ${seed} day ${x.day} shut`).toBe(0);
        expect(x.hungry, `seed ${seed} day ${x.day} hungry`).toBe(false);
        expect(x.striking).toBe(0);
      }
      // Growth: rooms, beds for everyone, income of Alloys and Data, morale above the start.
      expect(last.rooms).toBeGreaterThan(first.rooms);
      expect(last.beds).toBeGreaterThanOrEqual(state.colonists.length);
      expect(log.built.map((b) => b.type)).toEqual(
        expect.arrayContaining(['quarters', 'mine_shaft', 'lab']),
      );
      expect(last.data).toBeGreaterThan(100);
      expect(last.meanMorale).toBeGreaterThan(55);
      expect(last.rations).toBeGreaterThan(100);
      report('  upgrades', log.upgrades.map((b) => `${b.minute}:${b.type}`).join(' '));
      expect(log.upgrades.length).toBeGreaterThan(0);
      expect(log.failures).toEqual([]);
      // Alloys: spending is covered by the Mine Shaft; never stuck at zero with nothing to build.
      expect(last.alloys).toBeGreaterThan(0);
    }
  });

  it('a neglected colony (no actions for 3 days) starves and slows down, then recovers once the player returns', () => {
    const start = createColony(11, 0);
    const neglected = simulate(start, 3 * 1440);
    const n = neglected.state;
    expect(n.hungry).toBe(true);
    expect(n.resources.rations).toBe(0);
    expect(neglected.events.some((e) => e.type === 'hungry')).toBe(true);
    // The start colony is staffed, so power holds; but nothing is collected, so stores never change.
    expect(neglected.events.some((e) => e.type === 'power_shortage')).toBe(false);
    expect(neglected.events.some((e) => e.type === 'strike')).toBe(true); // hungry and bedless
    expect(n.resources.alloys).toBe(500);
    const meanBefore = n.colonists.reduce((a, c) => a + c.morale, 0) / n.colonists.length;
    expect(meanBefore).toBeLessThan(45);
    expect(n.colonists.some((c) => c.morale < 15)).toBe(true);

    const back = playDays(11, 3, 3, n);
    report(
      'neglect return',
      JSON.stringify(back.snaps.map((x) => ({ ...x, meanMorale: Math.round(x.meanMorale) }))),
    );
    checkInvariants(back.state);
    const firstSession = back.snaps[0]!;
    // The very first session restores power (Reactor staffed); food follows once the tray fills (3 h).
    expect(firstSession.shut).toBe(0);
    const fedAgain = back.snaps.findIndex((x) => !x.hungry);
    expect(fedAgain).toBeGreaterThanOrEqual(0);
    expect(fedAgain).toBeLessThanOrEqual(2);
    const last = back.snaps[back.snaps.length - 1]!;
    expect(last.striking).toBe(0);
    expect(last.hungry).toBe(false);
    expect(last.shut).toBe(0);
    expect(last.rations).toBeGreaterThan(0);
    expect(last.meanMorale).toBeGreaterThan(meanBefore + 10);
    expect(back.state.rooms.length).toBeGreaterThan(start.rooms.length);
  });

  it('no stuck state: hungry colonies are always able to get food by staffing Hydroponics', () => {
    const s = uniformColony(5);
    s.resources.rations = 0;
    s.hungry = true;
    const log = newLog();
    const after = playSession(s, 10, log);
    const later = simulate(after, 10 + 4 * 60);
    const collected = applyAction(later.state, { type: 'collectAll' }, later.state.minute);
    expect(collected.ok).toBe(true);
    expect(simulate(collected.state, collected.state.minute + 1).state.hungry).toBe(false);
  });
});

/** Structural sanity of Eden that must hold in every reachable state (M3b3: held land and crews). */
function checkEdenInvariants(s: ColonyState): void {
  const keys = new Set(s.eden.hexes.map((h) => hexKey(h.q, h.r)));
  const seen = new Set<string>();
  const pops = settlementPops(s.colonists);
  for (const home of s.eden.settlements) {
    expect(home.held[0], 'the centre is held first').toBe(hexKey(home.q, home.r));
    expect(new Set(home.held).size).toBe(home.held.length);
    for (const k of home.held) {
      expect(keys.has(k), `held ${k} is on the map`).toBe(true);
      expect(seen.has(k), `${k} has one owner`).toBe(false);
      seen.add(k);
    }
    expect([...home.crewOrder].sort()).toEqual(['dig_site', 'farm', 'mine', 'turret_nest']);
    // Never more crews than the settlement has hands for, and a crewed hex is held and improved.
    const crewed = crewOf(s, home);
    expect(crewed.size * 2).toBeLessThanOrEqual(pops.get(home.id) ?? 0);
    for (const k of crewed) {
      expect(home.held).toContain(k);
      expect(s.eden.hexes.find((h) => hexKey(h.q, h.r) === k)?.improvement).toBeDefined();
    }
    expect(home.stockpile.rations).toBeGreaterThanOrEqual(0);
  }
  // A revealed hex stays revealed is checked by the callers (it compares two states).
}

const EDEN_ORDERS: ImprovementId[][] = [
  ['farm', 'mine', 'dig_site'],
  ['mine', 'farm', 'dig_site'],
  ['dig_site', 'mine', 'farm'],
  ['farm', 'farm', 'mine'],
];

function randomEdenAction(s: ColonyState, rng: Rng): ColonyAction {
  const home = s.eden.settlements[rng.int(0, Math.max(0, s.eden.settlements.length - 1))];
  const hex = s.eden.hexes[rng.int(0, s.eden.hexes.length - 1)]!;
  const ship = s.colonists.filter((c) => c.settlementId === null).map((c) => c.id);
  const here = s.colonists.filter((c) => c.settlementId !== null).map((c) => c.id);
  switch (rng.int(0, 7)) {
    case 0:
      return { type: 'found', q: hex.q, r: hex.r };
    case 1:
    case 2:
    case 3: {
      // Mostly sensible builds (near the land, suited to the ground), now and then anything.
      const nearby = s.eden.hexes.filter(
        (h) => h.revealed && home && home.held.some((k) => hexKey(h.q, h.r) !== k) && !h.feature,
      );
      const pick = rng.chance(75) && nearby.length > 0 ? rng.pick(nearby) : hex;
      const suited: ImprovementId =
        pick.terrain === 'flats' || pick.terrain === 'coast'
          ? 'farm'
          : pick.terrain === 'canyon' || pick.terrain === 'mountains'
            ? 'mine'
            : 'road';
      return {
        type: 'improve',
        settlementId: home?.id ?? 's1',
        hex: hexKey(pick.q, pick.r),
        improvement: rng.chance(80) ? suited : rng.pick(IMPROVEMENT_IDS),
      };
    }
    case 4:
      return {
        type: 'crewOrder',
        settlementId: home?.id ?? 's1',
        order: rng.pick(EDEN_ORDERS),
      };
    case 5:
      return {
        type: 'sendDown',
        colonistIds: ship.slice(0, rng.int(1, 4)),
        settlementId: home?.id ?? 's1',
      };
    case 6:
      return { type: 'recall', colonistIds: here.slice(0, rng.int(1, 3)) };
    default:
      return { type: 'autoAssign' };
  }
}

/** A random but legal Eden trajectory: the base founded, people sent down, land built on and crews reordered. */
function randomEdenTrajectory(seed: number, steps: number): ColonyState[] {
  const rng = new Rng(seed);
  let s = createColony(seed, rng.int(0, 5000));
  s = applyAction(s, { type: 'found', q: 0, r: 0 }, s.minute).state;
  s = { ...s, resources: { ...s.resources, alloys: 4000 } };
  const id = s.eden.settlements[0]!.id;
  const first = s.colonists.slice(0, 8).map((c) => c.id);
  s = applyAction(s, { type: 'sendDown', colonistIds: first, settlementId: id }, s.minute).state;
  s = simulate(s, s.minute + 190).state; // the first shuttle run lands them
  const out: ColonyState[] = [s];
  for (let i = 0; i < steps; i++) {
    const minute = s.minute + rng.int(0, 300);
    s = applyAction(s, randomEdenAction(s, rng), minute).state;
    if (rng.chance(15)) {
      // Stress rations so hunger, short Embers and Farms-first all happen.
      s = {
        ...s,
        resources: { ...s.resources, rations: rng.int(0, 60), alloys: rng.int(0, 4000) },
      };
      for (const h of s.eden.settlements) if (rng.chance(30)) h.stockpile.rations = rng.int(0, 30);
    }
    out.push(s);
  }
  return out;
}

describe('Eden: crewing and expansion', () => {
  it('any random split of a random Eden trajectory equals the single jump (states and events)', () => {
    const rng = new Rng(3030);
    let checked = 0;
    let built = 0;
    for (let seed = 1; seed <= 24; seed++) {
      for (const s of randomEdenTrajectory(seed, 14)) {
        const total = rng.int(0, 3 * 1440);
        const cut = rng.int(0, total);
        const whole = simulate(s, s.minute + total);
        const first = simulate(s, s.minute + cut);
        const second = simulate(first.state, s.minute + total);
        expect(second.state).toEqual(whole.state);
        expect([...first.events, ...second.events]).toEqual(whole.events);
        const cut2 = rng.int(cut, total);
        const mid = simulate(first.state, s.minute + cut2);
        expect(simulate(mid.state, s.minute + total).state).toEqual(whole.state);
        built += whole.events.filter((e) => e.type === 'improve_done').length;
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(built, 'the trajectories really build things').toBeGreaterThan(20);
  });

  it('one jump equals minute-by-minute steps while crews form and land is taken', () => {
    for (const seed of [2, 5, 9]) {
      const traj = randomEdenTrajectory(seed, 10);
      const s = traj[traj.length - 1]!;
      let stepped = s;
      const events = [];
      for (let m = 1; m <= 600; m++) {
        const r = simulate(stepped, s.minute + m);
        stepped = r.state;
        events.push(...r.events);
      }
      const jump = simulate(s, s.minute + 600);
      expect(stepped).toEqual(jump.state);
      expect(events).toEqual(jump.events);
    }
  });

  it('actions at a split point agree with simulating first', () => {
    const rng = new Rng(88);
    for (const s of randomEdenTrajectory(41, 24)) {
      const t = s.minute + rng.int(0, 600);
      const a = randomEdenAction(s, rng);
      const direct = applyAction(s, a, t);
      const viaSim = applyAction(simulate(s, t).state, a, t);
      expect(direct.state).toEqual(viaSim.state);
      expect(direct.ok).toBe(viaSim.ok);
    }
  });

  it('structural invariants hold along random play, land never shrinks, fog never returns, inputs are never mutated', () => {
    for (let seed = 200; seed < 216; seed++) {
      const rng = new Rng(seed);
      let s = createColony(seed, 0);
      s = applyAction(s, { type: 'found', q: 0, r: 0 }, 0).state;
      s.resources.alloys = 4000;
      for (let i = 0; i < 40; i++) {
        const frozen = deepFreeze(s);
        const r = applyAction(
          frozen,
          randomEdenAction(frozen, rng),
          frozen.minute + rng.int(0, 500),
        );
        const next = r.state;
        checkInvariants(next);
        checkEdenInvariants(next);
        // Land only shrinks when the Aegis takes it (a Contested hex that was lost, or a settlement that fell).
        const lostHexes = new Set(
          r.events.flatMap((e) => (e.type === 'hex_contest_ended' && !e.held ? [e.hex] : [])),
        );
        const fallen = new Set(
          r.events.flatMap((e) => (e.type === 'settlement_lost' ? [e.settlementId] : [])),
        );
        for (const was of s.eden.settlements) {
          const home = next.eden.settlements.find((x) => x.id === was.id);
          if (fallen.has(was.id)) expect(home).toBeUndefined();
          else if (home) {
            for (const key of was.held) if (!lostHexes.has(key)) expect(home.held).toContain(key);
          }
        }
        for (const h of s.eden.hexes) {
          if (h.revealed) {
            expect(next.eden.hexes.find((x) => x.q === h.q && x.r === h.r)!.revealed).toBe(true);
          }
        }
        if (!r.ok) expect(r.error).toMatch(/^colony\.error\./);
        s = next;
      }
    }
  });
});

/** A random legal result for a battle in progress. */
function randomReport(m: ColonyState['missions'][number], rng: Rng): ColonyAction {
  return {
    type: 'reportBattle',
    missionId: m.id,
    result: {
      battleSeed: m.battleSeed,
      outcome: rng.pick(['success', 'partial', 'failure'] as const),
      soldiers: m.soldierIds.map((id) => {
        const dead = rng.chance(20);
        return {
          id,
          hp: dead ? 0 : rng.int(1, 10),
          maxHp: 10,
          wounded: rng.chance(40),
          dead,
          kills: rng.int(0, 3),
        };
      }),
    },
  };
}

/** A random but legal mission action for the one-place property. */
function randomMissionAction(s: ColonyState, rng: Rng): ColonyAction {
  const colonist = () => s.colonists[rng.int(0, s.colonists.length - 1)]!.id;
  const soldiers = s.colonists.filter((c) => c.soldier?.active).map((c) => c.id);
  const hex = () => s.eden.hexes[rng.int(0, s.eden.hexes.length - 1)]!;
  const waiting = s.missions.find((m) => m.status === 'awaiting_battle');
  const fighting = s.missions.find((m) => m.status === 'in_battle');
  switch (rng.int(0, 7)) {
    case 0:
      return {
        type: 'enlist',
        colonistId: colonist(),
        classId: rng.pick(['rifleman', 'engineer', 'medic', 'scout', 'heavy', 'marksman'] as const),
      };
    case 1:
      return { type: 'standDown', colonistId: soldiers.length ? rng.pick(soldiers) : colonist() };
    case 2:
    case 3:
    case 4: {
      const h = hex();
      return {
        type: 'launchMission',
        kind: rng.pick(['scout', 'gather', 'capture', 'assault'] as const),
        hex: hexKey(h.q, h.r),
        soldierIds: rng.shuffle(soldiers).slice(0, rng.int(4, 5)),
        mode: rng.pick(['auto', 'manual'] as const),
      };
    }
    case 5:
      if (waiting) return { type: 'openBattle', missionId: waiting.id };
      return fighting ? randomReport(fighting, rng) : { type: 'autoAssign' };
    case 6:
      return rng.chance(50)
        ? { type: 'sendDown', colonistIds: [colonist()], settlementId: s.eden.settlements[0]!.id }
        : { type: 'recall', colonistIds: [colonist()] };
    default:
      return { type: 'autoAssign' };
  }
}

/** Exactly one place per colonist, and the mission books agree with the soldiers' records. */
function checkOnePlace(s: ColonyState): void {
  const ids = new Set<string>();
  for (const c of s.colonists) {
    expect(ids.has(c.id), `${c.id} listed twice`).toBe(false);
    ids.add(c.id);
    const places: string[] = [];
    const queued = s.eden.shuttle.down.includes(c.id);
    const away = c.soldier?.missionId ?? null;
    if (c.settlementId !== null) places.push('eden');
    if (queued) places.push('queued');
    if (away !== null) places.push('mission');
    if (c.settlementId === null && !queued && away === null) places.push('aboard');
    expect(places, `${c.id} at minute ${s.minute}`).toHaveLength(1);
    expect(isAboard(s, c)).toBe(places[0] === 'aboard');
    if (c.soldier?.active) {
      expect(c.roomId, `${c.id} on the roster works nowhere`).toBeNull();
      expect(c.building).toBe(false);
      expect(c.settlementId, `${c.id} soldiers stay aboard`).toBeNull();
    }
    if (away !== null) {
      expect(c.soldier!.active).toBe(true);
      const m = s.missions.find((x) => x.id === away);
      expect(m, `${c.id} is on a mission that exists`).toBeDefined();
      expect(m!.soldierIds).toContain(c.id);
    }
  }
  for (const m of s.missions) {
    for (const id of m.soldierIds) {
      const c = s.colonists.find((x) => x.id === id);
      expect(c, `${id} of ${m.id} exists`).toBeDefined();
      expect(c!.soldier!.missionId).toBe(m.id);
    }
    for (const id of m.result?.dead ?? []) expect(ids.has(id), `${id} died`).toBe(false);
    // A result held until the floor belongs to a battle still in progress, and never outlives the floor.
    if (m.pendingResult) {
      expect(m.status, `${m.id} holds a result`).toBe('in_battle');
      expect(m.result).toBeUndefined();
      expect(s.minute, `${m.id} held past the floor`).toBeLessThan(
        m.openedAt! + MIN_BATTLE_MINUTES,
      );
    }
  }
  expect(new Set(s.missions.map((m) => m.id)).size).toBe(s.missions.length);
  const queue = new Set([...s.eden.shuttle.down, ...s.eden.shuttle.up]);
  for (const id of queue) expect(ids.has(id), `queued ${id} exists`).toBe(true);
}

describe('one place at every minute (one population)', () => {
  it('a colonist is aboard, on Eden, queued or on a mission, never two, at every minute of random play', () => {
    const seen = { launched: 0, returned: 0, reported: 0, fallen: 0, held: 0 };
    for (let seed = 300; seed < 308; seed++) {
      const rng = new Rng(seed);
      let s = createColony(seed, 0);
      s = applyAction(s, { type: 'found', q: 0, r: 0 }, 0).state;
      s.resources.alloys = 4000;
      for (const h of s.eden.hexes) h.revealed = true;
      for (let i = 0; i < 6; i++) {
        s = applyAction(
          s,
          { type: 'enlist', colonistId: `c${i + 1}`, classId: 'rifleman' },
          0,
        ).state;
      }
      for (let step = 0; step < 30; step++) {
        const act = randomMissionAction(s, rng);
        const r = applyAction(s, act, s.minute + rng.int(0, 5));
        s = r.state;
        if (r.ok && act.type === 'reportBattle') seen.reported++;
        if (r.ok && act.type === 'openBattle' && rng.chance(60)) {
          // A battle won at once: the result is filed before the floor and held.
          const fresh = s.missions.find((m) => m.id === act.missionId)!;
          const filed = applyAction(s, randomReport(fresh, rng), s.minute);
          s = filed.state;
          if (filed.ok) seen.reported++;
        }
        if (s.missions.some((m) => m.pendingResult)) seen.held++;
        for (const e of r.events) if (e.type === 'mission_launched') seen.launched++;
        checkOnePlace(s);
        const end = s.minute + rng.int(1, 90);
        while (s.minute < end) {
          const sim = simulate(s, s.minute + 1);
          s = sim.state;
          for (const e of sim.events) {
            if (e.type === 'mission_returned') seen.returned++;
            if (e.type === 'mission_resolved') seen.fallen += e.dead.length;
          }
          checkOnePlace(s);
        }
      }
    }
    // The property is not vacuous: squads left, came home and hand-played results were written back.
    expect(seen.launched).toBeGreaterThan(5);
    expect(seen.returned).toBeGreaterThan(3);
    expect(seen.reported).toBeGreaterThan(0);
    expect(seen.held).toBeGreaterThan(0); // some were filed before the floor and held
  });

  it('a result filed before the floor applies at the floor: one jump, any split and a late report agree', () => {
    for (let seed = 500; seed < 506; seed++) {
      const rng = new Rng(seed);
      let s = createColony(seed, 0);
      s = applyAction(s, { type: 'found', q: 0, r: 0 }, 0).state;
      for (const h of s.eden.hexes) h.revealed = true;
      for (let i = 0; i < 4; i++) {
        s = applyAction(
          s,
          { type: 'enlist', colonistId: `c${i + 1}`, classId: 'rifleman' },
          0,
        ).state;
      }
      const hex = s.eden.hexes.find((h) => h.q === 2 && h.r === 0)!;
      hex.terrain = 'canyon';
      const launched = applyAction(
        s,
        {
          type: 'launchMission',
          kind: 'scout',
          hex: hexKey(hex.q, hex.r),
          soldierIds: ['c1', 'c2', 'c3', 'c4'],
          mode: 'manual',
        },
        0,
      );
      expect(launched.ok).toBe(true);
      let at = simulate(launched.state, launched.state.missions[0]!.arriveAt).state;
      at = applyAction(at, { type: 'openBattle', missionId: at.missions[0]!.id }, at.minute).state;
      const m0 = at.missions[0]!;
      const result = {
        battleSeed: m0.battleSeed,
        outcome: rng.pick(['success', 'partial', 'failure'] as const),
        soldiers: m0.soldierIds.map((id) => ({
          id,
          hp: 5,
          maxHp: 10,
          wounded: rng.chance(50),
          dead: false,
          kills: rng.int(0, 2),
        })),
      };
      const early = at.minute + rng.int(0, MIN_BATTLE_MINUTES - 1);
      const held = applyAction(at, { type: 'reportBattle', missionId: m0.id, result }, early);
      expect(held.ok).toBe(true);
      expect(held.state.missions[0]!.pendingResult).toBeDefined();
      const floor = m0.openedAt! + MIN_BATTLE_MINUTES;
      const target = floor + rng.int(1, 600);
      const jump = simulate(held.state, target);
      let split = held.state;
      const events: unknown[] = [];
      while (split.minute < target) {
        const r = simulate(split, Math.min(target, split.minute + rng.int(1, 40)));
        split = r.state;
        events.push(...r.events);
      }
      expect(split).toEqual(jump.state);
      expect(events).toEqual(jump.events);
      const resolved = jump.events.find((e) => e.type === 'mission_resolved');
      expect(resolved?.minute).toBe(floor);
      // The same result filed at the floor itself gives the same resolution.
      const lateState = simulate(at, floor).state;
      const filed = applyAction(
        lateState,
        { type: 'reportBattle', missionId: m0.id, result },
        floor,
      );
      expect(filed.ok).toBe(true);
      // (the filing is the player being here, so only where they were last seen differs)
      const later = simulate(filed.state, target).state;
      expect({ ...later, aegis: { ...later.aegis, lastSeen: 0 } }).toEqual({
        ...jump.state,
        aegis: { ...jump.state.aegis, lastSeen: 0 },
      });
    }
  });

  it('splits at random equal one jump with squads in the field (travel, resolution, return)', () => {
    for (let seed = 400; seed < 410; seed++) {
      const rng = new Rng(seed);
      let s = createColony(seed, 0);
      s = applyAction(s, { type: 'found', q: 0, r: 0 }, 0).state;
      for (const h of s.eden.hexes) h.revealed = true;
      for (let i = 0; i < 6; i++) {
        s = applyAction(
          s,
          { type: 'enlist', colonistId: `c${i + 1}`, classId: i === 0 ? 'engineer' : 'medic' },
          0,
        ).state;
      }
      for (let step = 0; step < 12; step++) {
        s = applyAction(s, randomMissionAction(s, rng), s.minute + rng.int(0, 5)).state;
        const target = s.minute + rng.int(1, 700);
        const jump = simulate(s, target);
        let split = s;
        const events: unknown[] = [];
        while (split.minute < target) {
          const r = simulate(split, Math.min(target, split.minute + rng.int(1, 120)));
          split = r.state;
          events.push(...r.events);
        }
        expect(split).toEqual(jump.state);
        expect(events).toEqual(jump.events);
        s = jump.state;
      }
    }
  });

  it('the mission rules read no clock, DOM or Math.random', () => {
    const dir = join(__dirname, '../../src/shared/missions');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, f).not.toMatch(
        /Date\b|performance\.|Math\.random|setTimeout|setInterval|window|document|phaser/i,
      );
    }
  });
});

describe('M3d: counterattacks and shuttle runs', () => {
  /** A founded colony at a high Alert, people on Eden, queued trips, with the player last seen at `seen`. */
  function embattled(seed: number, seen: number): ColonyState {
    const { s, id } = founded(seed);
    s.aegis.act = 5;
    s.aegis.foundriesDestroyed = 20;
    settle(s, id, 6);
    s.resources.alloys = 4000;
    s.resources.rations = 50000;
    s.eden.shuttle.up = s.colonists
      .filter((c) => c.settlementId === id)
      .slice(0, 3)
      .map((c) => c.id);
    s.aegis.lastSeen = seen;
    return s;
  }

  it('any random split of attacks, defense and interceptions equals the single jump', () => {
    const rng = new Rng(4040);
    let warnings = 0;
    let intercepted = 0;
    let resolved = 0;
    for (let seed = 1; seed <= 16; seed++) {
      for (const seen of [0, 600, 2000]) {
        const s = embattled(seed, seen);
        const total = rng.int(2 * 1440, 6 * 1440);
        const whole = simulate(s, s.minute + total);
        const cuts = [rng.int(0, total), rng.int(0, total)].sort((a, b) => a - b);
        let cur = s;
        const events: unknown[] = [];
        for (const c of [...cuts, total]) {
          const r = simulate(cur, s.minute + c);
          cur = r.state;
          events.push(...r.events);
        }
        expect(cur).toEqual(whole.state);
        expect(events).toEqual(whole.events);
        warnings += whole.events.filter((e) => e.type === 'counterattack_warning').length;
        resolved += whole.events.filter((e) => e.type === 'counterattack_resolved').length;
        intercepted += whole.events.filter((e) => e.type === 'shuttle_intercepted').length;
      }
    }
    expect(warnings, 'attacks really come').toBeGreaterThan(20);
    expect(resolved).toBeGreaterThan(10);
    expect(intercepted, 'runs really get hit').toBeGreaterThan(3);
  });

  it('the same holds when the player drops in between (marks seen at the split points)', () => {
    const rng = new Rng(5050);
    for (let seed = 1; seed <= 10; seed++) {
      const s = embattled(seed, 0);
      const stops = [0, 1, 2, 3].map(() => rng.int(1, 2 * 1440)).sort((a, b) => a - b);
      // two ways to reach the same end with the same sightings: with and without extra splits
      const seenAt = (st: ColonyState, minute: number): ColonyState =>
        markSeen(structuredClone(st), minute);
      let a = s;
      let b = s;
      for (const t of stops) {
        a = simulate(seenAt(a, t), t + 20).state;
        const mid = rng.int(0, 20);
        b = simulate(simulate(seenAt(b, t), t + mid).state, t + 20).state;
      }
      expect(b).toEqual(a);
    }
  });

  it('the Aegis rules read no clock, DOM or Math.random', () => {
    for (const rel of ['../../src/shared/aegis', '../../src/data/aegis']) {
      const dir = join(__dirname, rel);
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
        const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
        expect(code, f).not.toMatch(
          /Date\b|performance\.|Math\.random|setTimeout|setInterval|window|document|phaser/i,
        );
      }
    }
  });
});
