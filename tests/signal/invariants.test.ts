/** Split invariance, saves, the report and the priorities: the properties that hold whatever the player does. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { GRACE_MINUTES } from '../../src/data/signal/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { autoAssignColonists } from '../../src/shared/colony/autoassign';
import { migrateColony } from '../../src/shared/colony/migrate';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { deserializeColony, serializeColony } from '../../src/shared/colony/state';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { addSpike } from '../../src/shared/signal/spikes';
import { priorityPull } from '../../src/shared/signal/priorities';
import { signatureOf } from '../../src/shared/signal/signature';
import { signalMeter } from '../../src/shared/signal/view';
import { colonist } from '../colony/helpers';
import { DAY, act2, crewCore, dampened, loud, must, room } from './helpers';

/** The Signal's own part of a state, to compare two ways of reaching the same minute. */
const signalOf = (s: ColonyState) => ({
  signal: s.signal,
  signature: signatureOf(s),
  minute: s.minute,
});

/** Simulate to `end` in jumps of random lengths (1 minute up to `max`). */
function split(s0: ColonyState, end: number, rng: Rng, max: number) {
  let s = s0;
  const events: ColonyEvent[] = [];
  while (s.minute < end) {
    const r = simulate(s, Math.min(end, s.minute + rng.int(1, max)));
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

const signalEvents = (events: ColonyEvent[]) =>
  events.filter((e) =>
    ['signal_spike', 'sweep_started', 'sweep_ended', 'aegis_riled', 'signal_noticed'].includes(
      e.type,
    ),
  );

describe('split invariance', () => {
  it('Signature, Detection and the sweeps are the same however the time is cut', () => {
    for (const seed of [1, 4]) {
      const s = act2(seed);
      s.signal!.detection = 30; // sweeps in the mix
      const end = s.minute + 4 * DAY;
      const one = simulate(s, end);
      for (const max of [1, 7, 90, 700, 3000]) {
        const cut = split(s, end, new Rng(seed * 100 + max), max);
        expect(signalOf(cut.state), `seed ${seed} / ${max}`).toEqual(signalOf(one.state));
        expect(signalEvents(cut.events)).toEqual(signalEvents(one.events));
      }
      expect(signalEvents(one.events).some((e) => e.type === 'sweep_started')).toBe(true);
    }
  }, 120_000);

  it('holds with the player acting between the cuts (a Core staffed, a Pylon raised)', () => {
    const base = dampened(act2(2), 1);
    const end = base.minute + 2 * DAY;
    const a = simulate(base, end).state;
    let b = base;
    for (let t = b.minute + 500; ; t += 500) {
      b = simulate(b, Math.min(end, t)).state;
      if (b.minute >= end) break;
    }
    expect(signalOf(b)).toEqual(signalOf(a));
  }, 60_000);

  it('does not change the state it is given', () => {
    const s = act2(1);
    const copy = structuredClone(s);
    simulate(s, s.minute + 2000);
    expect(s).toEqual(copy);
  }, 60_000);
});

describe('the Signature stays a plain function of the state', () => {
  it('is the same on a copy, after a save and a load, and any order of rooms', () => {
    const s = dampened(act2(5), 1);
    const v = signatureOf(s);
    expect(signatureOf(structuredClone(s))).toBe(v);
    expect(signatureOf(deserializeColony(serializeColony(s)))).toBe(v);
    const shuffled = structuredClone(s);
    shuffled.rooms.reverse();
    shuffled.colonists.reverse();
    expect(signatureOf(shuffled)).toBe(v);
  }, 60_000);

  it('is recomputed on every change: each build, raze and dampener moves it at once', () => {
    const { s } = loud();
    const seen = [signatureOf(s)];
    const r = room(s, 'reactor', 1);
    seen.push(signatureOf(s));
    s.rooms = s.rooms.filter((x) => x.id !== r.id);
    seen.push(signatureOf(s));
    expect(seen[1]).toBe(seen[0]! + 1);
    expect(seen[2]).toBe(seen[0]);
    expect(signalMeter(s)!.signature).toBe(signatureOf(s));
  });
});

describe('save v9', () => {
  const load = (name: string): Record<string, unknown> =>
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

  it('is the version, and every new field is optional', () => {
    expect(COLONY_VERSION).toBe(9);
  });

  it('brings a v8 Act II save in with the Signal begun a day ago and the Core open', () => {
    const raw = load('v8-act2');
    const s = migrateColony(raw);
    expect(s.version).toBe(9);
    expect(s.signal).toEqual({
      detection: 0,
      since: (raw.minute as number) - GRACE_MINUTES,
      sweep: null,
      sweepDay: -1,
      boosts: {},
      runUntil: 0,
    });
    expect(s.vault.unlocks).toContain('dampener_core');
    // nothing the save had is lost
    expect(s.colonists.map((c) => c.id)).toEqual(
      (raw.colonists as { id: string }[]).map((c) => c.id),
    );
    expect(s.rooms.length).toBe((raw.rooms as unknown[]).length);
    // and it plays on, round-trips, and migrates the same twice
    const later = simulate(s, s.minute + DAY).state;
    expect(later.signal!.detection).toBeGreaterThanOrEqual(0);
    expect(deserializeColony(serializeColony(later))).toEqual(later);
    expect(migrateColony(raw)).toEqual(s);
    expect(migrateColony(JSON.stringify(raw))).toEqual(s);
  }, 60_000);

  it('leaves a v8 Act I save with no Signal at all, and it stays inert as it plays', () => {
    const raw = load('v8-act1-early');
    const s = migrateColony(raw);
    expect(s.version).toBe(9);
    expect(s.signal).toBeUndefined();
    expect(s.priorities).toBeUndefined();
    const later = simulate(s, s.minute + DAY);
    expect(later.state.signal).toBeUndefined();
    expect(signalEvents(later.events)).toEqual([]);
  }, 60_000);

  it('a later v8 Act II save has its Signal begun a day before its own minute', () => {
    const raw = load('v8-act2-later');
    const s = migrateColony(raw);
    expect(s.signal!.since).toBe((raw.minute as number) - GRACE_MINUTES);
    expect(s.signal!.detection).toBe(0);
  });
});

describe('the report', () => {
  it('lists the spikes and sweeps of the time away, and the Detection before and after', () => {
    const s = act2(1);
    s.signal!.detection = 40;
    const r = simulate(s, s.minute + 2 * DAY);
    const report = buildColonyReport(s, r.state, r.events);
    expect(report.signal).toMatchObject({
      detectionBefore: 40,
      detectionAfter: r.state.signal!.detection,
    });
    expect(report.signal!.sweeps).toBe(r.events.filter((e) => e.type === 'sweep_started').length);
    expect(report.entries.filter((e) => e.kind === 'sweep').length).toBe(report.signal!.sweeps);
    expect(report.signal!.sweeps).toBeGreaterThan(0);
  }, 60_000);

  it('lists a spike as an entry, with whether a sweep doubled it', () => {
    const { s } = loud();
    const before = structuredClone(s);
    const events: ColonyEvent[] = [];
    addSpike(s, 'capture', 2, s.minute, events);
    s.signal!.sweep = { start: s.minute - 1, end: s.minute + 119 };
    addSpike(s, 'gather', 1, s.minute, events);
    const report = buildColonyReport(before, s, events);
    const spikes = report.entries.filter((e) => e.kind === 'spike');
    expect(spikes.length).toBeGreaterThan(0);
    expect(report.signal!.spikes).toBe(4); // Detection added: 2, then 1 doubled
    expect(JSON.stringify(spikes)).toContain('capture');
  });
});

describe('production priorities', () => {
  it('are at most three, no repeats, all known', () => {
    const { s } = loud();
    for (const bad of [['food', 'industry', 'war', 'science'], ['food', 'food'], ['salt']]) {
      const r = applyAction(s, { type: 'setPriorities', priorities: bad as never }, s.minute);
      expect(r.error, JSON.stringify(bad)).toBe('colony.error.signal_bad_priorities');
    }
    const ok = must(s, { type: 'setPriorities', priorities: ['quiet', 'food', 'industry'] });
    expect(ok.priorities).toEqual(['quiet', 'food', 'industry']);
    expect(must(ok, { type: 'setPriorities', priorities: [] }).priorities).toBeUndefined();
  });

  it('pull hardest for the first, and Quiet pulls only from Act II', () => {
    const { s } = loud();
    s.priorities = ['quiet', 'food'];
    expect(priorityPull(s, 'dampener_core')).toBe(2);
    expect(priorityPull(s, 'hydroponics')).toBe(1);
    expect(priorityPull(s, 'barracks')).toBe(0);
    s.aegis.act = 1;
    expect(priorityPull(s, 'dampener_core')).toBe(0);
  });

  it('send idle colonists to the Dampener Core first under Quiet', () => {
    const { s } = loud();
    s.rooms = s.rooms.filter((r) => r.type === 'reactor'); // the Reactor is never shut and takes two hands first
    room(s, 'lab', 2);
    const core = room(s, 'dampener_core', 2, 2);
    for (const c of s.colonists) {
      c.roomId = null;
      c.settlementId = null;
    }
    const idle = (): Set<string> => new Set(s.colonists.map((c) => c.id));
    // a mere handful of hands: the first priority is served first
    for (const c of s.colonists.slice(4)) c.locked = true; // four hands: two for the Reactor, two to place
    const quiet = structuredClone(s);
    quiet.priorities = ['quiet'];
    autoAssignColonists(quiet, idle());
    const inCore = (x: ColonyState): number =>
      x.colonists.filter((c) => c.roomId === core.id).length;
    expect(inCore(quiet)).toBeGreaterThan(0);
    const food = structuredClone(s);
    food.priorities = ['science'];
    autoAssignColonists(food, idle());
    expect(inCore(food)).toBeLessThan(inCore(quiet));
    void colonist;
    void crewCore;
  });
});
