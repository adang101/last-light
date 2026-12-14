import { describe, expect, it } from 'vitest';
import { getRoomDef } from '../../src/data/colony/rooms';
import { trayResource } from '../../src/shared/colony/core';
import { MAX_OFFLINE_MINUTES } from '../../src/data/colony/balance';
import {
  REPORT_MIN_MINUTES,
  buildColonyReport,
  shouldReport,
  simulate,
} from '../../src/shared/colony';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony';
import { act, addRoom, runningColony, staff, uniformColony } from './helpers';

/** A minimal pair of states for the entry unit tests. */
function pair(): { before: ColonyState; after: ColonyState } {
  const before = runningColony(3, 100);
  const after = { ...before, minute: 160 };
  return { before, after };
}

describe('buildColonyReport: entries', () => {
  it('turns each event kind into an entry with the room type', () => {
    const { before } = pair();
    const hydro = before.rooms.find((r) => r.type === 'hydroponics')!;
    const reactor = before.rooms.find((r) => r.type === 'reactor')!;
    const events: ColonyEvent[] = [
      { type: 'tray_full', minute: 110, roomId: hydro.id },
      { type: 'tray_full', minute: 130, roomId: hydro.id },
      { type: 'build_done', minute: 120, roomId: reactor.id },
      { type: 'upgrade_done', minute: 125, roomId: hydro.id },
      { type: 'dig_done', minute: 140, layer: 3 },
      { type: 'cryo_gift', minute: 150, amount: 5 },
      { type: 'collected', minute: 151, roomId: hydro.id, resource: 'rations', amount: 3 },
    ];
    const r = buildColonyReport(before, { ...before, minute: 160 }, events);
    expect(r.entries).toEqual([
      { kind: 'tray_full', minute: 110, roomId: hydro.id, roomType: 'hydroponics' },
      { kind: 'build_done', minute: 120, roomId: reactor.id, roomType: 'reactor' },
      { kind: 'upgrade_done', minute: 125, roomId: hydro.id, roomType: 'hydroponics' },
      { kind: 'dig_done', minute: 140, layer: 3 },
      { kind: 'cryo_gift', minute: 150, amount: 5 },
    ]);
  });

  it('looks the room type up in after first, then before', () => {
    const { before } = pair();
    const hydro = before.rooms.find((r) => r.type === 'hydroponics')!;
    const after = { ...before, minute: 160, rooms: before.rooms.filter((r) => r.id !== hydro.id) };
    const r = buildColonyReport(before, after, [
      { type: 'tray_full', minute: 110, roomId: hydro.id },
    ]);
    expect(r.entries[0]).toMatchObject({ kind: 'tray_full', roomType: 'hydroponics' });
  });

  it('pairs a power shortage with the next restore, and merges a second shortage into it', () => {
    const { before, after } = pair();
    const r = buildColonyReport(before, after, [
      { type: 'power_shortage', minute: 110, roomIds: ['a'] },
      { type: 'power_shortage', minute: 115, roomIds: ['a', 'b'] },
      { type: 'power_restored', minute: 120 },
      { type: 'power_shortage', minute: 140, roomIds: ['c'] },
    ]);
    expect(r.entries).toEqual([
      { kind: 'power_shortage', minute: 110, until: 120, roomIds: ['a', 'b'] },
      { kind: 'power_shortage', minute: 140, until: null, roomIds: ['c'] },
    ]);
  });

  it('pairs hungry with fed, and leaves an open one at null', () => {
    const { before, after } = pair();
    const r = buildColonyReport(before, after, [
      { type: 'hungry', minute: 110 },
      { type: 'fed', minute: 130 },
      { type: 'hungry', minute: 150 },
    ]);
    expect(r.entries).toEqual([
      { kind: 'hungry', minute: 110, until: 130 },
      { kind: 'hungry', minute: 150, until: null },
    ]);
  });

  it('groups strikes of the same minute, ending when the last one returns', () => {
    const { before, after } = pair();
    const r = buildColonyReport(before, after, [
      { type: 'strike', minute: 110, colonistId: 'a' },
      { type: 'strike', minute: 110, colonistId: 'b' },
      { type: 'strike', minute: 112, colonistId: 'c' },
      { type: 'strike_end', minute: 120, colonistId: 'a' },
      { type: 'strike_end', minute: 125, colonistId: 'b' },
      { type: 'strike', minute: 130, colonistId: 'a' },
      { type: 'strike_end', minute: 100, colonistId: 'zz' }, // began before the report: ignored
    ]);
    expect(r.entries).toEqual([
      { kind: 'strike', minute: 110, until: 125, colonistIds: ['a', 'b'] },
      { kind: 'strike', minute: 112, until: null, colonistIds: ['c'] },
      { kind: 'strike', minute: 130, until: null, colonistIds: ['a'] },
    ]);
  });

  it('a group stays open while any member still strikes', () => {
    const { before, after } = pair();
    const r = buildColonyReport(before, after, [
      { type: 'strike', minute: 110, colonistId: 'a' },
      { type: 'strike', minute: 110, colonistId: 'b' },
      { type: 'strike_end', minute: 120, colonistId: 'a' },
    ]);
    expect(r.entries).toEqual([
      { kind: 'strike', minute: 110, until: null, colonistIds: ['a', 'b'] },
    ]);
  });

  it('sorts by minute and keeps the simulation order for ties', () => {
    const { before, after } = pair();
    const r = buildColonyReport(before, after, [
      { type: 'cryo_gift', minute: 130, amount: 1 },
      { type: 'dig_done', minute: 120, layer: 3 },
      { type: 'hungry', minute: 130 },
      { type: 'dig_done', minute: 120, layer: 4 },
    ]);
    expect(r.entries.map((e) => e.kind)).toEqual(['dig_done', 'dig_done', 'cryo_gift', 'hungry']);
    expect(r.entries.map((e) => (e.kind === 'dig_done' ? e.layer : 0))).toEqual([3, 4, 0, 0]);
  });
});

describe('buildColonyReport: header, threshold and cap', () => {
  it('reports the span and shows from 10 minutes', () => {
    const s = runningColony(1, 0);
    const at = (m: number) => buildColonyReport(s, simulate(s, m).state, []);
    expect(at(9).awayMinutes).toBe(9);
    expect(shouldReport(at(REPORT_MIN_MINUTES - 1))).toBe(false);
    expect(shouldReport(at(REPORT_MIN_MINUTES))).toBe(true);
    const r = at(60);
    expect(r).toMatchObject({ fromMinute: 0, toMinute: 60, awayMinutes: 60, capped: false });
  });

  it('is capped only when the time away passes the offline limit', () => {
    const s = uniformColony(1, 0);
    const exact = simulate(s, MAX_OFFLINE_MINUTES);
    expect(buildColonyReport(s, exact.state, exact.events).capped).toBe(false);
    const over = simulate(s, MAX_OFFLINE_MINUTES + 1);
    const r = buildColonyReport(s, over.state, over.events);
    expect(r.capped).toBe(true);
    expect(r.awayMinutes).toBe(MAX_OFFLINE_MINUTES + 1);
  });

  it('rounds the average morale', () => {
    const s = uniformColony(1, 0);
    s.colonists.forEach((c, i) => (c.morale = i === 0 ? 61 : 60)); // 60.05
    const r = buildColonyReport(s, { ...s, minute: 20 }, []);
    expect(r.moraleBefore).toBe(60);
    s.colonists.forEach((c, i) => (c.morale = i < 10 ? 61 : 60)); // 60.5
    expect(buildColonyReport(s, s, []).moraleBefore).toBe(61);
  });
});

describe('buildColonyReport: produced and eaten', () => {
  it('is whole units, rounded down, omitting zero resources', () => {
    const before = runningColony(1, 0);
    const after = simulate(before, 90).state;
    const r = buildColonyReport(before, after, []);
    const tray = after.rooms.find((x) => x.type === 'hydroponics')!.tray;
    expect(tray).toBeGreaterThan(0);
    expect(r.produced).toEqual({ rations: Math.floor(tray) });
    expect(r.produced.alloys).toBeUndefined();
    expect(r.eaten).toBe(before.resources.rations - after.resources.rations);
  });

  it('counts a tray that was already part full only once, and one that finished and merged while away', () => {
    const before = runningColony(5, 0);
    const hydro = before.rooms.find((x) => x.type === 'hydroponics')!;
    hydro.tray = 2.5;
    // A second Hydroponics cell next to it, nearly finished: it merges into the first on completion.
    const builder = before.colonists.find((c) => c.roomId === null)!;
    const room = addRoom(before, 'hydroponics', hydro.layer, hydro.x + hydro.cells, 1, {
      construction: { kind: 'build', remaining: 5, builderId: builder.id },
    });
    builder.roomId = room.id;
    builder.building = true;
    before.resources.alloys = 5000;
    const run = simulate(before, 120);
    expect(run.events.some((e) => e.type === 'build_done')).toBe(true);
    expect(run.state.rooms.some((x) => x.id === room.id)).toBe(false); // merged away
    const r = buildColonyReport(before, run.state, run.events);
    const total = run.state.rooms.find((x) => x.id === hydro.id)!.tray;
    expect(r.produced.rations).toBe(Math.floor(total - 2.5));
    expect(r.entries.find((e) => e.kind === 'build_done')).toMatchObject({
      roomId: hydro.id,
      roomType: 'hydroponics',
    });
  });
});

// --- The M2 gate -----------------------------------------------------------------------------------------

/** A realistic colony: reactor, hydroponics, a mine shaft and a lab, a quarters going up, low rations. */
function gateColony(): ColonyState {
  let s = runningColony(42, 6_000);
  addRoom(s, 'mine_shaft', 1, 0, 2);
  addRoom(s, 'lab', 1, 3, 1);
  s = staff(s, 'mine_shaft');
  s = staff(s, 'lab');
  s.resources.rations = 40; // 20 colonists: runs dry after 2 hours
  s.resources.alloys = 2_000;
  const builder = s.colonists.find((c) => c.roomId === null)!;
  const r = act(s, {
    type: 'build',
    roomType: 'quarters',
    layer: 1,
    x: 6,
    cells: 2,
    builderId: builder.id,
  });
  if (!r.ok) throw new Error(`gate setup: ${r.error}`);
  s = r.state;
  s.dig = { layer: 3, remaining: 200 };
  return s;
}

function chunks(from: number, to: number, seed: number): number[] {
  let x = seed;
  const rnd = () => (x = (x * 1_664_525 + 1_013_904_223) % 4_294_967_296) / 4_294_967_296;
  const cuts: number[] = [];
  let m = from;
  while (m < to) {
    m = Math.min(to, m + 1 + Math.floor(rnd() * 90));
    cuts.push(m);
  }
  return cuts;
}

describe('M2 gate: eight hours away', () => {
  const MIN = 480;
  const before = gateColony();
  const whole = simulate(before, before.minute + MIN);
  const report = buildColonyReport(before, whole.state, whole.events);

  it('exercises several kinds of event', () => {
    const kinds = new Set(report.entries.map((e) => e.kind));
    for (const k of ['build_done', 'dig_done', 'hungry', 'tray_full'])
      expect(kinds, k).toContain(k);
    expect(kinds.size).toBeGreaterThanOrEqual(5);
  });

  it('matches the before and after states to the unit', () => {
    expect(report).toMatchObject({
      fromMinute: before.minute,
      toMinute: before.minute + MIN,
      awayMinutes: MIN,
      capped: false,
    });
    expect(report.eaten).toBe(before.resources.rations - whole.state.resources.rations);
    expect(report.eaten).toBe(40); // the stores ran dry
    const sum = (s: ColonyState, res: string) =>
      s.rooms
        .filter((r) => trayResource(getRoomDef(r.type)) === res)
        .reduce((a, r) => a + r.tray, 0);
    for (const [res, key] of [
      ['rations', 'rations'],
      ['alloys', 'alloys'],
      ['data', 'data'],
    ] as const) {
      const delta = Math.floor(sum(whole.state, res) - sum(before, res) + 1e-6);
      expect(report.produced[key] ?? 0, res).toBe(Math.max(0, delta));
    }
    const avg = (s: ColonyState) =>
      Math.round(s.colonists.reduce((a, c) => a + c.morale, 0) / s.colonists.length);
    expect(report.moraleBefore).toBe(avg(before));
    expect(report.moraleAfter).toBe(avg(whole.state));
    expect(report.moraleAfter).not.toBe(report.moraleBefore);
    expect(report.entries.every((e, i, a) => i === 0 || a[i - 1]!.minute <= e.minute)).toBe(true);
  });

  it.each([1, 2, 3, 4, 5])('equals the report from random chunks (split %i)', (seed) => {
    let state = before;
    const events: ColonyEvent[] = [];
    for (const to of chunks(before.minute, before.minute + MIN, seed)) {
      const r = simulate(state, to);
      state = r.state;
      events.push(...r.events);
    }
    expect(state).toEqual(whole.state);
    expect(buildColonyReport(before, state, events)).toEqual(report);
  });
});
