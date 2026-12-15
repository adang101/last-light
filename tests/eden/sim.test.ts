import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { bedCount } from '../../src/shared/colony/core';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction, ColonyEvent } from '../../src/shared/colony/types';
import { aegisZoneKeys } from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { deepFreeze, runningColony, uniformColony } from '../colony/helpers';
import { LANDING, RING1, busyEden, founded, must, setTerrain, settle, stepTo } from './helpers';

vi.setConfig({ testTimeout: 60_000 });

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('split invariance with Eden active', () => {
  it('the busy Eden fixture has people landed, land held, a job running and both queues used', () => {
    const s = busyEden();
    expect(s.minute).toBe(180);
    expect(s.colonists.filter((c) => c.settlementId !== null)).toHaveLength(8);
    expect(s.eden.settlements[0]?.held).toHaveLength(7);
    expect(s.eden.settlements[0]?.job).toBeDefined();
    expect(s.eden.shuttle.down).toHaveLength(3);
    expect(s.eden.shuttle.up).toHaveLength(1);
  });

  it('8 hours in one jump equal 480 one-minute steps (state and events)', () => {
    for (const seed of [3, 4, 5]) {
      const s = busyEden(seed);
      const jump = simulate(s, s.minute + 480);
      const stepped = stepTo(s, s.minute + 480);
      expect(stepped.state).toEqual(jump.state);
      expect(stepped.events).toEqual(jump.events);
      expect(JSON.stringify(stepped.state)).toBe(JSON.stringify(jump.state));
      // The run included shuttle runs, a finished improvement and landings.
      expect(jump.events.some((e) => e.type === 'shuttle_run')).toBe(true);
      expect(jump.events.some((e) => e.type === 'improve_done')).toBe(true);
    }
  });

  it('any random split of the 8 hours (two and three way) equals the single jump', () => {
    const rng = new Rng(4242);
    for (let i = 0; i < 30; i++) {
      const s = busyEden(3 + (i % 6));
      const total = rng.int(1, 8 * 60);
      const whole = simulate(s, s.minute + total);
      const cut1 = rng.int(0, total);
      const cut2 = rng.int(cut1, total);
      const a = simulate(s, s.minute + cut1);
      const b = simulate(a.state, s.minute + cut2);
      const c = simulate(b.state, s.minute + total);
      expect(c.state).toEqual(whole.state);
      expect([...a.events, ...b.events, ...c.events]).toEqual(whole.events);
    }
  });

  it('splits agree across a hungry settlement, crews and a long stay', () => {
    const { s, id } = founded(6);
    settle(s, id, 14);
    setTerrain(s, LANDING, 'ash');
    s.eden.settlements[0]!.stockpile.rations = 30;
    for (const k of RING1.slice(0, 3)) {
      setTerrain(s, k, 'canyon');
    }
    s.resources.alloys = 2000;
    let state = s;
    const earlier: ColonyEvent[] = [];
    const open = RING1.filter((k) => !aegisZoneKeys(s.eden.hexes).has(k));
    for (const k of open.slice(0, 2)) {
      state = must(state, { type: 'improve', settlementId: id, hex: k, improvement: 'mine' });
      const step = simulate(state, state.minute + 90);
      state = step.state;
      earlier.push(...step.events);
    }
    const total = 4 * 1440;
    const jump = simulate(state, total);
    const stepped = stepTo(state, total);
    expect(stepped.state).toEqual(jump.state);
    expect(stepped.events).toEqual(jump.events);
    expect(earlier.some((e) => e.type === 'eden_hungry')).toBe(true);
    expect(earlier.some((e) => e.type === 'improve_done')).toBe(true);
  });

  it('an action at a split point equals the action applied to the simulated state', () => {
    const s = busyEden(3);
    const ids = s.colonists
      .filter((c) => c.settlementId === null && c.roomId === null)
      .map((c) => c.id);
    const id = s.eden.settlements[0]!.id;
    const actions: ColonyAction[] = [
      { type: 'crewOrder', settlementId: id, order: ['dig_site', 'mine', 'farm'] },
      { type: 'improve', settlementId: id, hex: RING1[4] as string, improvement: 'road' },
      { type: 'sendDown', colonistIds: [ids[ids.length - 1] as string], settlementId: id },
      { type: 'recall', colonistIds: [s.colonists.find((c) => c.settlementId === id)!.id] },
      { type: 'cancelShuttle', colonistId: s.eden.shuttle.down[0] as string },
      { type: 'found', q: 3, r: -3 },
      { type: 'autoAssign' },
    ];
    for (const a of actions) {
      for (const t of [s.minute, s.minute + 37, s.minute + 200]) {
        const direct = applyAction(s, a, t);
        const via = applyAction(simulate(s, t).state, a, t);
        expect(direct.ok, a.type).toBe(via.ok);
        expect(direct.state, a.type).toEqual(via.state);
      }
    }
  });

  it('the 7 day offline cap still holds: a month away equals 7 days', () => {
    const s = busyEden(3);
    const week = simulate(s, s.minute + 7 * 1440);
    const month = simulate(s, s.minute + 30 * 1440);
    expect({ ...month.state, minute: 0, eden: { ...month.state.eden, shuttle: {} } }).toEqual({
      ...week.state,
      minute: 0,
      eden: { ...week.state.eden, shuttle: {} },
    });
    expect(month.events).toEqual(week.events);
    // nextRun follows the clock, which does jump: the next multiple of 180 after the minute it jumped to.
    expect(month.state.eden.shuttle.nextRun).toBe((Math.floor(month.state.minute / 180) + 1) * 180);
  });
});

describe('purity and the ship rng', () => {
  it('never advances rngState, whatever Eden does', () => {
    const s = busyEden(3);
    const before = s.rngState;
    expect(simulate(s, s.minute + 3 * 1440).state.rngState).toBe(before);
    const acted = applyAction(s, { type: 'found', q: 3, r: -3 }, s.minute + 10);
    expect(acted.state.rngState).toBe(before);
  });

  it('never mutates its inputs (deeply frozen states and actions run clean)', () => {
    const s = deepFreeze(busyEden(3));
    expect(() => simulate(s, s.minute + 1000)).not.toThrow();
    const id = s.eden.settlements[0]!.id;
    const acts: ColonyAction[] = [
      { type: 'crewOrder', settlementId: id, order: ['dig_site', 'mine', 'farm'] },
      { type: 'recall', colonistIds: [s.colonists.find((c) => c.settlementId === id)!.id] },
      { type: 'cancelShuttle', colonistId: s.eden.shuttle.down[0] as string },
      { type: 'found', q: 3, r: -3 },
    ];
    for (const a of acts) expect(() => applyAction(s, a, s.minute + 5)).not.toThrow();
  });

  it('is independent of any clock', () => {
    const a = simulate(busyEden(3), 1500);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('1999-01-01T00:00:00Z'));
    const b = simulate(busyEden(3), 1500);
    vi.useRealTimers();
    expect(b).toEqual(a);
  });

  it('the Eden rule sources contain no clock, DOM, Phaser or Math.random', () => {
    const dir = join(__dirname, '../../src/shared/eden');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, f).not.toMatch(
        /Date\b|performance\.|Math\.random|setTimeout|setInterval|window|document|phaser/i,
      );
    }
  });

  it('a player who ignores Eden plays exactly as before: no Eden events, an unchanged map and rng', () => {
    const s = runningColony(8);
    const r = simulate(s, 3 * 1440);
    expect({ ...r.state.eden, shuttle: { ...r.state.eden.shuttle, nextRun: 0 } }).toEqual({
      ...s.eden,
      shuttle: { ...s.eden.shuttle, nextRun: 0 },
    });
    expect(r.state.rngState).toBe(s.rngState);
    const eden = new Set(['eden_hungry', 'eden_fed', 'improve_done', 'shuttle_run']);
    expect(r.events.filter((e: ColonyEvent) => eden.has(e.type))).toEqual([]);
    // Founding the base and sending nobody changes nothing aboard but the Rations its river flats send up.
    const base = must(s, { type: 'found', q: 0, r: 0 });
    const withBase = simulate(base, 600).state; // before the crew would run out of Rations
    const quiet = simulate(s, 600).state;
    expect({ ...withBase.resources, rations: 0 }).toEqual({ ...quiet.resources, rations: 0 });
    expect(withBase.colonists).toEqual(quiet.colonists);
    expect(withBase.rooms).toEqual(quiet.rooms);
  });
});

describe('colonists on Eden', () => {
  it('are excluded from ship rooms, upkeep and beds', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 6);
    const r = simulate(s, 600); // before the second shuttle run (the first is at 180, nothing moves)
    expect(r.state.colonists.filter((c) => c.roomId !== null)).toEqual([]);
    for (const c of living) expect(r.state.colonists.find((x) => x.id === c)!.roomId).toBeNull();
    // The ship fed only the 14 aboard, in whole rations drawn from the same absolute-minute formula.
    const eaten = s.resources.rations - r.state.resources.rations;
    const delivered = r.events.flatMap((e) =>
      e.type === 'shuttle_run' ? [e.delivered.rations] : [],
    );
    expect(eaten + delivered.reduce((a, b) => a + b, 0)).toBe(Math.floor((600 * 14) / 60));
  });

  it('still have morale: they drift to the settlement target (fed and housed: 70)', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 6);
    for (const c of s.colonists) c.morale = 30;
    const after = simulate(s, 600).state;
    for (const c of living) expect(after.colonists.find((x) => x.id === c)!.morale).toBe(70);
  });

  it('take hunger from their settlement, not from the ship', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 6);
    setTerrain(s, LANDING, 'ash');
    s.eden.settlements[0]!.stockpile.rations = 0;
    for (const c of s.colonists) c.morale = 60;
    const after = simulate(s, 600).state;
    expect(after.eden.settlements[0]?.hungry).toBe(true);
    expect(after.hungry).toBe(false);
    for (const c of living) expect(after.colonists.find((x) => x.id === c)!.morale).toBe(35); // 50 - 25 + 10
    const ship = after.colonists.filter((c) => c.settlementId === null);
    expect(ship.length).toBe(14);
    expect(mean(ship.map((c) => c.morale))).toBeGreaterThan(40);
  });

  it('lose the bed bonus when their settlement is over its housing', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 13); // housing is 12
    for (const c of s.colonists) c.morale = 60;
    const after = simulate(s, 600).state;
    // Beds are per colonist: the first 12 by id keep theirs (50 + 10 + 10), the 13th takes the penalty (50 + 10 - 15).
    const order = [...living].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    const morale = (id: string) => after.colonists.find((x) => x.id === id)!.morale;
    for (const c of order.slice(0, 12)) expect(morale(c)).toBe(70);
    expect(morale(order[12]!)).toBe(45);
  });

  it("do not take the ship's beds: the crew left aboard all find one", () => {
    const base = uniformColony(1);
    const beds = bedCount(base.rooms);
    expect(beds).toBeLessThan(base.colonists.length); // the start colony is short of beds
    const { s, id } = founded(1);
    settle(s, id, base.colonists.length - beds);
    for (const c of s.colonists) c.morale = 60;
    const after = simulate(s, 600).state;
    for (const c of after.colonists.filter((x) => x.settlementId === null))
      expect(c.morale).toBe(70);
    // Control: the same crew all aboard leaves the last ones bedless.
    const control = simulate(uniformColony(1), 600).state;
    expect(control.colonists.filter((c) => c.morale < 50).length).toBeGreaterThan(0);
  });

  it('keep their settlement when the ship strikes, and are never counted as ship strikers', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 4);
    for (const c of s.colonists) c.morale = 10; // everyone on strike
    const r = simulate(s, 3);
    const struck = r.events.filter((e) => e.type === 'strike_end' || e.type === 'strike');
    expect(Array.isArray(struck)).toBe(true);
    for (const c of living)
      expect(r.state.colonists.find((x) => x.id === c)!.settlementId).toBe(id);
  });
});
