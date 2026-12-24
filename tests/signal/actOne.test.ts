/** Act I shows nothing of the Signal: no state, no events, no report lines, no read models, and its actions are locked. */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { kindlingLog } from '../../src/shared/kindlings';
import { signalOn } from '../../src/shared/signal/state';
import { signalMeter, signalOverlay, signalSheet } from '../../src/shared/signal/view';
import { runActOne } from '../campaign/actOnePlayer';
import { errorOf, founded } from '../eden/helpers';
import { baseWithSquad, launch, target } from '../missions/helpers';
import { act2, room } from './helpers';

const SIGNAL_EVENTS = new Set([
  'signal_spike',
  'sweep_started',
  'sweep_ended',
  'aegis_riled',
  'signal_noticed',
]);
const SIGNAL_ENTRIES = new Set(['spike', 'sweep', 'riled', 'noticed']);

/** A quiet look at what the Signal would show: every read model, the report and the Kindling log. */
function nothingShown(before: ColonyState, after: ColonyState, events: ColonyEvent[]): void {
  expect(signalOn(after)).toBe(false);
  expect(after.signal).toBeUndefined();
  expect(signalSheet(after)).toBeNull();
  expect(signalMeter(after)).toBeNull();
  expect(signalOverlay(after)).toBeNull();
  expect(events.filter((e) => SIGNAL_EVENTS.has(e.type))).toEqual([]);
  const report = buildColonyReport(before, after, events);
  expect(report.signal).toBeUndefined();
  expect(report.entries.filter((e) => SIGNAL_ENTRIES.has(e.kind))).toEqual([]);
  for (const row of kindlingLog(after).rows) {
    expect(row).not.toHaveProperty('quiet');
    expect(row).not.toHaveProperty('canGoQuiet');
  }
}

describe('Act I', () => {
  it('plays through with the Signal never made, never shown and never counted', () => {
    const run = runActOne(1, { startMinute: 0 });
    expect(run.finishedSession).not.toBeNull();
    const end = run.state;
    expect(end.aegis.act ?? 1).toBe(1);
    nothingShown(end, end, []);
    // a further three days, with every kind of building about
    for (const type of ['reactor', 'comms_array', 'dampener_core'] as const) room(end, type, 1);
    const r = simulate(end, end.minute + 3 * 1440);
    nothingShown(end, r.state, r.events);
    expect(r.state.priorities).toBeUndefined();
  }, 60_000);

  it('counts no Signature and keeps no Detection however loud the colony is', () => {
    const { s } = founded(2, 0);
    s.eden.shuttle.destroyed = false;
    for (const h of s.eden.hexes.slice(0, 20)) h.improvement = 'mine';
    room(s, 'reactor', 30);
    const r = simulate(s, 5 * 1440);
    nothingShown(s, r.state, r.events);
  }, 60_000);

  it('hides the Pylon, the Core and the new doctrines, and locks the actions', () => {
    const { s, id } = founded(1, 0);
    s.resources.alloys = 5000;
    s.resources.salvage = 100;
    const hex = '0,1';
    expect(
      errorOf(s, { type: 'improve', settlementId: id, hex, improvement: 'dampener_pylon' }),
    ).toBe('colony.error.signal_locked');
    const comms = room(s, 'comms_array', 1);
    expect(errorOf(s, { type: 'tightBeam', roomId: comms.id, on: true })).toBe(
      'colony.error.signal_locked',
    );
    const set = applyAction(
      s,
      { type: 'setPriorities', priorities: ['food', 'industry'] },
      s.minute,
    );
    // priorities are everyday play (Food and Industry work in Act I); only Quiet waits for Act II
    expect(set.ok).toBe(true);
    const quiet = applyAction(s, { type: 'setPriorities', priorities: ['quiet'] }, s.minute);
    expect(quiet.ok).toBe(false);
    expect(quiet.error).toBe('colony.error.signal_bad_priorities');
  });

  it('locks the Dampener Core build, which opens with Act II', () => {
    const { s } = founded(1, 0);
    s.resources.alloys = 5000;
    const builder = s.colonists.find((c) => c.settlementId === null && !c.building)!;
    const build = (st: ColonyState) =>
      errorOf(st, {
        type: 'build',
        roomType: 'dampener_core',
        layer: 1,
        x: 0,
        cells: 2,
        builderId: builder.id,
      });
    expect(s.vault.unlocks).not.toContain('dampener_core');
    expect(build(s)).toBe('colony.error.room_locked');
    // the real end of Act I leaves it locked too
    const end = runActOne(2, { startMinute: 0 }).state;
    expect(end.vault.unlocks).not.toContain('dampener_core');
    // and Act II's start opens it
    const two = act2(2);
    expect(two.vault.unlocks).toContain('dampener_core');
    expect(build(two)).not.toBe('colony.error.room_locked');
  }, 60_000);

  it('refuses a Silent or Overwhelming launch', () => {
    const { s, ids } = baseWithSquad(1);
    const hex = target(s, 2, 0, 'flats');
    for (const doctrine of ['silent', 'overwhelming'] as const) {
      expect(errorOf(s, launch('gather', hex, ids, 'auto', { doctrine }))).toBe(
        'colony.error.signal_locked',
      );
    }
    // the ordinary doctrines launch
    expect(
      errorOf(s, launch('gather', hex, ids, 'auto', { doctrine: 'standard' })),
    ).toBeUndefined();
  });
});
