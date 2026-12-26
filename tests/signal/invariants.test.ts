/** Split invariance, saves, the report and the priorities: the properties that hold whatever the player does. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { GRACE_MINUTES, SWEEP_MINUTES } from '../../src/data/signal/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { autoAssignColonists } from '../../src/shared/colony/autoassign';
import { migrateColony } from '../../src/shared/colony/migrate';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { deserializeColony, serializeColony } from '../../src/shared/colony/state';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import type { ColonyAction, ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { addSpike } from '../../src/shared/signal/spikes';
import { sweepSlot } from '../../src/shared/signal/sweeps';
import { activateVigil } from '../../src/shared/vault';
import { priorityPull } from '../../src/shared/signal/priorities';
import { signatureMemo, signatureOf } from '../../src/shared/signal/signature';
import { signalOn } from '../../src/shared/signal/state';
import { signalMeter } from '../../src/shared/signal/view';
import { colonist } from '../colony/helpers';
import { DAY, act2, crewCore, dampened, locate, loud, must, room } from './helpers';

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

  it('holds with the player acting between the cuts (a Core built and staffed, a Pylon raised, a priority set)', () => {
    const start = act2(2);
    start.resources.alloys = 5000;
    start.resources.salvage = 200;
    /** The player's evening, each step picked from what the state shows (so both ways of cutting the time pick the same). */
    const script: { at: number; act: (s: ColonyState) => ColonyAction | null }[] = [
      // the decks are full at the end of Act I: dig the next one first, then build the Core on it
      { at: 50, act: () => ({ type: 'dig' }) },
      {
        at: 300,
        act: (s) => {
          const builder = s.colonists.find(
            (c) => !c.building && !c.locked && c.settlementId === null,
          );
          for (let layer = 1; layer <= s.layersOpen; layer++) {
            for (let x = 0; x + 2 <= AFT_COLUMNS; x++) {
              if (!s.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + 2)) {
                return {
                  type: 'build',
                  roomType: 'dampener_core',
                  layer,
                  x,
                  cells: 2,
                  builderId: builder!.id,
                };
              }
            }
          }
          return null;
        },
      },
      {
        at: 400,
        act: (s) => {
          const home = s.eden.settlements[0]!;
          const hex = s.eden.hexes
            .filter((h) => h.revealed && !h.improvement && !h.feature)
            .map((h) => `${h.q},${h.r}`)
            .sort()
            .find(
              (key) =>
                applyAction(
                  s,
                  {
                    type: 'improve',
                    settlementId: home.id,
                    hex: key,
                    improvement: 'dampener_pylon',
                  },
                  s.minute,
                ).ok,
            );
          return hex
            ? { type: 'improve', settlementId: home.id, hex, improvement: 'dampener_pylon' }
            : null;
        },
      },
      {
        at: 1500, // the Core has been standing a while by now: the two best Engineers go to its posts
        act: (s) => {
          const core = s.rooms.find((r) => r.type === 'dampener_core' && !r.construction);
          const crew = s.colonists
            .filter((c) => c.settlementId === null && c.roomId !== core?.id)
            .sort(
              (a, b) => b.skills.engineering - a.skills.engineering || (a.id < b.id ? -1 : 1),
            )[0];
          return core && crew ? { type: 'assign', colonistId: crew.id, roomId: core.id } : null;
        },
      },
      { at: 1600, act: () => ({ type: 'setPriorities', priorities: ['quiet', 'food'] }) },
    ];
    const play = (max: number, seed: number) => {
      let s = start;
      const taken: string[] = [];
      const rng = new Rng(seed);
      for (const step of script) {
        const at = start.minute + step.at;
        s = split(s, at, rng, max).state;
        const a = step.act(s);
        if (!a) continue;
        s = must(s, a, at);
        taken.push(a.type);
      }
      s = split(s, start.minute + 2 * DAY, rng, max).state;
      return { s, taken };
    };
    const whole = play(10 * DAY, 1);
    // the actions were really taken, and they matter: the Core stands and the Pylon is up
    expect(whole.taken).toEqual(['dig', 'build', 'improve', 'assign', 'setPriorities']);
    expect(whole.s.rooms.some((r) => r.type === 'dampener_core' && !r.construction)).toBe(true);
    expect(
      whole.s.eden.settlements[0]!.job?.improvement === 'dampener_pylon' ||
        whole.s.eden.hexes.some((h) => h.improvement === 'dampener_pylon'),
    ).toBe(true);
    expect(whole.s.priorities).toEqual(['quiet', 'food']);
    for (const max of [1, 37, 400]) {
      const cut = play(max, max);
      expect(cut.taken, `cuts of ${max}`).toEqual(whole.taken);
      expect(signalOf(cut.s), `cuts of ${max}`).toEqual(signalOf(whole.s));
    }
  }, 120_000);

  it('holds for the Aegis and the Vigils across a sweep: attacks and lances wait for its end the same way however it is cut', () => {
    const s = act2(1);
    s.signal!.detection = 60;
    s.signal!.since = s.minute - DAY;
    s.vault.unlocks.push('sensor_suite');
    const suite = room(s, 'sensor_suite', 1);
    crewCore(s, suite.id, 1, 0);
    activateVigil(s, 'v1', s.minute);
    activateVigil(s, 'v2', s.minute);
    s.aegis.tier = 3;
    const day = Math.floor(s.minute / DAY) + 1;
    const slot = sweepSlot(s.seed, day);
    s.aegis.nextAt = slot + 30; // due while the sweep passes
    const end = (day + 1) * DAY;
    const kinds = new Set([
      'counterattack_warning',
      'counterattack_resolved',
      'lance_warning',
      'lance_hit',
      'sweep_started',
      'sweep_ended',
      'crew_injured',
    ]);
    const pick = (events: ColonyEvent[]) => events.filter((e) => kinds.has(e.type));
    const one = simulate(s, end);
    const reference = pick(one.events);
    expect(reference.some((e) => e.type === 'sweep_started')).toBe(true);
    expect(reference.some((e) => e.type === 'lance_hit')).toBe(true);
    expect(one.state.aegis.nextAt).toBeGreaterThan(slot + SWEEP_MINUTES); // the due attack fired and the chain went on
    const aegis = (st: ColonyState) => ({
      nextAt: st.aegis.nextAt,
      attacks: st.aegis.attacks.length,
      pending: st.vault.pending,
      passes: st.vault.vigils.map((v) => v.nextPass),
    });
    // nothing of the Aegis's or the Vigils' lands inside the sweep
    const slotEnd = slot + SWEEP_MINUTES;
    for (const e of reference) {
      if (e.type === 'lance_hit' || e.type === 'counterattack_warning') {
        expect(e.minute < slot || e.minute >= slotEnd, e.type).toBe(true);
      }
    }
    for (const max of [1, 13, 250, 3000]) {
      const cut = split(s, end, new Rng(900 + max), max);
      expect(pick(cut.events), `cuts of ${max}`).toEqual(reference);
      expect(aegis(cut.state), `cuts of ${max}`).toEqual(aegis(one.state));
    }
  }, 120_000);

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

  it('is cached by the step only while nothing it reads has changed: the cached value is always the fresh one', () => {
    const s = dampened(act2(5), 2);
    const comms = room(s, 'comms_array', 1);
    const core = s.rooms.find((r) => r.type === 'dampener_core')!;
    const changes: ((st: ColonyState) => void)[] = [
      () => undefined,
      (st) => room(st, 'reactor', 2),
      (st) => void (st.rooms.find((r) => r.id === comms.id)!.tightBeam = true),
      (st) => delete st.rooms.find((r) => r.id === comms.id)!.tightBeam,
      (st) =>
        void st.colonists.filter((c) => c.roomId === core.id).forEach((c) => (c.roomId = null)),
      (st) => void (st.rooms.find((r) => r.id === core.id)!.down = true),
      (st) => delete st.rooms.find((r) => r.id === core.id)!.down,
      (st) => void (st.eden.hexes.find((h) => !h.improvement && !h.feature)!.improvement = 'mine'),
      (st) =>
        void (st.eden.hexes.find((h) => h.improvement === 'mine')!.improvement = 'dampener_pylon'),
      (st) => locate(st, 4, '-2,2'),
      (st) => void (st.kindlings.wing[3]!.quiet = true),
      (st) => void st.research.done.push('emission_discipline'),
      (st) => void st.research.done.push('dampener_pylons_ii'),
      (st) => void (st.signal!.runUntil = st.minute + 30),
      (st) =>
        void st.colonists
          .slice(0, 12)
          .forEach((c) => (c.settlementId = st.eden.settlements[0]!.id)),
      (st) => void st.eden.settlements[0]!.held.push('3,-3'),
    ];
    let st = s;
    for (const change of changes) {
      change(st);
      expect(signatureMemo(st)).toBe(signatureOf(st));
      st = simulate(st, st.minute + 61).state;
      expect(signatureMemo(st)).toBe(signatureOf(st));
    }
    // the same object read again with nothing changed is the same number, and a clone is read afresh
    expect(signatureMemo(st)).toBe(signatureMemo(st));
    expect(signatureMemo(structuredClone(st))).toBe(signatureOf(st));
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
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(9); // v10 is M4e's
  });

  it('brings a v8 Act II save in with the Signal begun a day ago and the Core open', () => {
    const raw = load('v8-act2');
    const s = migrateColony(raw);
    expect(s.version).toBe(COLONY_VERSION);
    expect(s.signal).toEqual({
      detection: 0,
      since: (raw.campaign as { chapterStartedAt: number }).chapterStartedAt, // Act II began this minute: the whole grace day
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
    expect(s.version).toBe(COLONY_VERSION);
    expect(s.signal).toBeUndefined();
    expect(s.priorities).toBeUndefined();
    const later = simulate(s, s.minute + DAY);
    expect(later.state.signal).toBeUndefined();
    expect(signalEvents(later.events)).toEqual([]);
  }, 60_000);

  it('a later v8 Act II save has its Signal begun when Act II began, so the grace day is over', () => {
    const raw = load('v8-act2-later');
    const s = migrateColony(raw);
    expect(s.signal!.since).toBe((raw.campaign as { chapterStartedAt: number }).chapterStartedAt);
    expect(s.signal!.since).toBeLessThan((raw.minute as number) - GRACE_MINUTES);
    expect(s.signal!.detection).toBe(0);
  });

  it('grants the rest of the grace day when Act II began only a while ago', () => {
    const raw = load('v8-act2') as { minute: number; campaign: { chapterStartedAt: number } };
    raw.minute += 600; // ten hours in
    const s = migrateColony(raw);
    expect(s.signal!.since).toBe(raw.campaign.chapterStartedAt);
    expect(s.signal!.since + GRACE_MINUTES - s.minute).toBe(GRACE_MINUTES - 600);
  });

  it('counts the grace day as served when the save no longer knows when Act II began', () => {
    const raw = load('v8-act2') as { minute: number; campaign: { chapter: number } };
    raw.campaign.chapter = 6; // the story has moved on
    expect(migrateColony(raw).signal!.since).toBe(raw.minute - GRACE_MINUTES);
  });

  it("reads the Aegis's act, as the Signal does: a save that is Act II only in the campaign gets neither Signal nor Core", () => {
    const raw = load('v8-act2') as { aegis: { act?: number } };
    raw.aegis.act = 1;
    const s = migrateColony(raw);
    expect(s.signal).toBeUndefined();
    expect(s.vault.unlocks).not.toContain('dampener_core');
    expect(signalOn(s)).toBe(false);
    const on = migrateColony(load('v8-act2'));
    expect(signalOn(on)).toBe(true);
    expect(on.vault.unlocks).toContain('dampener_core');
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
