/** The Pale's recon sweeps, and the Aegis going still while one passes (bible: "Detection", "Signal link"). */
import { describe, expect, it } from 'vitest';
import {
  SWEEP_FROM_DETECTION,
  SWEEP_MINUTES,
  SWEEP_WARNING_MINUTES,
} from '../../src/data/signal/balance';
import { CADENCE_MINUTES } from '../../src/data/aegis/balance';
import { markSeen } from '../../src/shared/aegis';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { activateVigil } from '../../src/shared/vault';
import { alertTierOf, tierCap } from '../../src/shared/aegis/footprint';
import { Rng, seedFromString } from '../../src/shared/rng';
import { riledTier } from '../../src/shared/signal/spikes';
import { lanceChance, sensorLead } from '../../src/shared/vault/step';
import { passMinute } from '../../src/shared/vault/state';
import { bandOf, nextSweep, sweepSlot, sweeping, sweepsAt } from '../../src/shared/signal/sweeps';
import { signalSheet } from '../../src/shared/signal/view';
import { settle } from '../eden/helpers';
import { DAY, crewCore, loud, room, ticks } from './helpers';

/** Hold Detection where it is for a while: a quiet Signature would drain it, so the tests set it high enough to ride out the day. */
function riding(detection: number, seed = 1): ColonyState {
  const { s } = loud(seed);
  s.signal!.detection = detection;
  s.signal!.since = s.minute - DAY; // the grace day is over
  return s;
}

const named = <T extends ColonyEvent['type']>(events: ColonyEvent[], type: T) =>
  events.filter((e): e is Extract<ColonyEvent, { type: T }> => e.type === type);

describe('the day of a sweep', () => {
  it('has a seeded slot inside the day, with room for the warning and the sweep', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (let day = 0; day < 20; day++) {
        const at = sweepSlot(seed, day);
        expect(at).toBeGreaterThanOrEqual(day * DAY + SWEEP_WARNING_MINUTES + 60);
        expect(at + SWEEP_MINUTES).toBeLessThan((day + 1) * DAY);
        expect(sweepSlot(seed, day)).toBe(at);
      }
    }
    const slots = new Set(Array.from({ length: 20 }, (_, d) => sweepSlot(3, d) - d * DAY));
    expect(slots.size).toBeGreaterThan(10); // it moves from day to day
  });

  it('is a band: nothing below 26, a sweep from 26', () => {
    expect(SWEEP_FROM_DETECTION).toBe(26);
    expect(sweepsAt(25.9)).toBe(false);
    expect(sweepsAt(26)).toBe(true);
    expect([0, 25, 26, 50, 51, 75, 76, 90, 91, 100].map(bandOf)).toEqual([
      0, 0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
  });

  it('comes once a day, two hours long, from 26 up', () => {
    const s = riding(60);
    const start = s.minute;
    const r = ticks(s, start + 3 * DAY);
    const began = named(r.events, 'sweep_started');
    const ended = named(r.events, 'sweep_ended');
    expect(began.length).toBeGreaterThanOrEqual(2);
    expect(ended.length).toBeGreaterThanOrEqual(2);
    for (const b of began) expect(b.endsAt - b.minute).toBeLessThanOrEqual(SWEEP_MINUTES);
    const days = began.map((b) => Math.floor(b.minute / DAY));
    expect(new Set(days).size).toBe(days.length);
    for (const e of ended) {
      const b = began.find((x) => x.endsAt === e.minute)!;
      expect(b).toBeDefined();
      expect(e.minute - sweepSlot(s.seed, Math.floor(b.minute / DAY))).toBe(SWEEP_MINUTES);
    }
  }, 60_000);

  it('does not come below 26', () => {
    const s = riding(25);
    s.signal!.detection = 25;
    const r = ticks(s, s.minute + 3 * DAY);
    expect(named(r.events, 'sweep_started')).toEqual([]);
    expect(r.state.signal!.sweep).toBeNull();
  }, 60_000);

  it('a day Detection is under 26 at its slot is skipped for good, not made up later', () => {
    const s = riding(20);
    const day = Math.floor(s.minute / DAY) + 1;
    const slot = sweepSlot(s.seed, day);
    const mid = simulate(s, slot + 5).state; // past the slot with Detection low
    expect(mid.signal!.sweep).toBeNull();
    mid.signal!.detection = 40; // it climbs afterwards
    const later = simulate(mid, slot + 200).state;
    expect(later.signal!.sweep).toBeNull();
  });

  it('is on the Signal sheet: when, when the warning opens, and whether it is coming', () => {
    const s = riding(40);
    const sheet = signalSheet(s)!;
    expect(sheet.sweep.coming).toBe(true);
    expect(sheet.sweep.warnAt).toBe(sheet.sweep.at - SWEEP_WARNING_MINUTES - 0);
    expect(nextSweep(s, 30)!.warnAt).toBe(sheet.sweep.at - SWEEP_WARNING_MINUTES - 30);
    const quiet = riding(10);
    expect(signalSheet(quiet)!.sweep.coming).toBe(false);
    // while one passes, it says so
    const during = simulate(s, nextSweep(s, 0)!.at + 10).state;
    expect(signalSheet(during)!.sweep).toMatchObject({ active: true });
    expect(sweeping(during, during.minute)).toBe(true);
    expect(sweeping(during, during.signal!.sweep!.end)).toBe(false);
  });

  it('shows on the meter', () => {
    const s = riding(40);
    expect(simulate(s, nextSweep(s, 0)!.at + 10).state.signal!.sweep).not.toBeNull();
  });
});

describe('the Aegis goes still', () => {
  /** A colony where the Aegis's next counterattack comes due 30 minutes into tomorrow's sweep, with the player here. */
  function aimed(withSweep: boolean) {
    const s = riding(withSweep ? 60 : 0);
    settle(s, s.eden.settlements[0]!.id, 4);
    s.resources.rations = 100000;
    s.aegis.tier = 2;
    const day = Math.floor(s.minute / DAY) + 1;
    const slot = sweepSlot(s.seed, day);
    s.aegis.nextAt = slot + 30;
    s.aegis.extraRate = 0;
    s.aegis.nextExtraAt = 0;
    return { s, slot };
  }

  /** Run to `end` with the player here the whole time; the minute each counterattack's warning began. */
  function play(s0: ColonyState, end: number): number[] {
    let s = s0;
    const warned: number[] = [];
    while (s.minute < end) {
      markSeen(s, s.minute + 5);
      const r = simulate(s, Math.min(end, s.minute + 5));
      s = r.state;
      for (const e of r.events) if (e.type === 'counterattack_warning') warned.push(e.minute);
      for (const h of s.eden.hexes) delete h.contested;
    }
    return warned;
  }

  it('fires a due counterattack right after the sweep, not during it', () => {
    const calm = aimed(false);
    const calmWarned = play(calm.s, calm.slot + 400);
    expect(calmWarned.length).toBeGreaterThan(0);
    expect(calmWarned[0]).toBeLessThan(calm.slot + SWEEP_MINUTES); // without a sweep it fires as scheduled

    const { s, slot } = aimed(true);
    const warned = play(s, slot + 400);
    expect(warned.length).toBeGreaterThan(0);
    for (const m of warned) expect(m < slot || m >= slot + SWEEP_MINUTES).toBe(true);
    expect(warned[0]).toBeGreaterThanOrEqual(slot + SWEEP_MINUTES);
    expect(warned[0]).toBeLessThanOrEqual(slot + SWEEP_MINUTES + 5); // the first minute after, give or take a step
  }, 60_000);

  it('loses none: the day brings as many attacks as a day without a sweep', () => {
    const count = (withSweep: boolean): number => {
      const { s, slot } = aimed(withSweep);
      const end = slot + 3 * CADENCE_MINUTES[1]!;
      let seen = 0;
      let state = s;
      while (state.minute < end) {
        markSeen(state, state.minute + 5);
        const r = simulate(state, Math.min(end, state.minute + 5));
        state = r.state;
        seen += r.events.filter((e) => e.type === 'counterattack_warning').length;
        for (const h of state.eden.hexes) delete h.contested;
      }
      return seen;
    };
    // the one that waited fires after the sweep and the schedule goes on from the minute it was due: none is lost
    expect(count(true)).toBeGreaterThan(0);
    expect(count(true)).toBeGreaterThanOrEqual(count(false));
  }, 60_000);

  it('keeps the cadence: the next attack is scheduled from the minute the late one was due', () => {
    const chain = (withSweep: boolean): { due: number; next: number } => {
      const { s, slot } = aimed(withSweep);
      const due = s.aegis.nextAt;
      let state = s;
      while (state.aegis.nextAt === due && state.minute < slot + 600) {
        markSeen(state, state.minute + 5);
        state = simulate(state, state.minute + 1).state;
        for (const h of state.eden.hexes) delete h.contested;
      }
      return { due, next: state.aegis.nextAt };
    };
    const calm = chain(false);
    const swept = chain(true);
    expect(swept.due).toBe(calm.due);
    expect(swept.next).toBe(calm.next);
  }, 60_000);

  it('holds a warned attack at its warning during the sweep, and lands it after', () => {
    const { s, slot } = aimed(true);
    s.aegis.nextAt = slot - 5; // fires just before
    let state = s;
    const landed: number[] = [];
    while (state.minute < slot + 400) {
      markSeen(state, state.minute + 5);
      const r = simulate(state, state.minute + 5);
      state = r.state;
      for (const e of r.events) if (e.type === 'counterattack_resolved') landed.push(e.minute);
      for (const h of state.eden.hexes) delete h.contested;
    }
    for (const m of landed) expect(m < slot || m >= slot + SWEEP_MINUTES).toBe(true);
  }, 60_000);

  /**
   * A colony with a staffed Sensor Suite and one Vigil whose next hitting pass falls `into` minutes into a sweep that
   * begins now and lasts `SWEEP_MINUTES`.
   */
  function swept(into: number, withSweep = true) {
    const s = riding(60);
    s.vault.unlocks.push('sensor_suite');
    const suite = room(s, 'sensor_suite', 1);
    crewCore(s, suite.id, 1, 0);
    s.aegis.tier = 2;
    activateVigil(s, 'v1', s.minute);
    const v = s.vault.vigils[0]!;
    const tier = riledTier(s, alertTierOf(s), v.region, s.minute, tierCap(s));
    let k = v.nextPass;
    const hits = (n: number) =>
      new Rng(seedFromString(`${s.seed}:lance:v1:${n}`)).chance(lanceChance(tier));
    while (!hits(k)) k++;
    v.nextPass = k;
    const t = passMinute(s.seed, 'v1', k);
    s.minute = t - into; // the pass falls `into` minutes after the sweep began
    s.signal!.sweepDay = Math.floor(s.minute / DAY);
    if (withSweep) s.signal!.sweep = { start: s.minute, end: s.minute + SWEEP_MINUTES };
    s.vault.pending = [];
    return { s, t, lead: sensorLead(s) };
  }

  it('holds a Vigil pass during the sweep: no strike, and a warning after it, ahead of the strike', () => {
    const { s, t, lead } = swept(30);
    expect(lead).toBeGreaterThan(0);
    const end = s.signal!.sweep!.end;
    const r = ticks(s, end + 3 * 60);
    const warnings = named(r.events, 'lance_warning');
    const hits = named(r.events, 'lance_hit');
    // nothing scheduled or landed while the sweep passes
    expect(warnings.filter((w) => w.minute < end)).toEqual([]);
    expect(hits.filter((h) => h.minute < end)).toEqual([]);
    // after it the pass is scheduled with the Sensor Suite's lead, and the warning comes before the strike
    const w = warnings.find((x) => x.minute >= end)!;
    expect(w).toBeDefined();
    expect(w.strikeAt).toBe(w.minute + lead);
    expect(w.minute).toBe(end);
    expect(hits.some((h) => h.minute === w.strikeAt)).toBe(true);
    expect(t).toBeLessThan(end);
  }, 60_000);

  it('holds a lance already pending: it lands after the sweep, not during it', () => {
    const { s } = swept(30);
    const end = s.signal!.sweep!.end;
    s.vault.vigils[0]!.active = false; // only the lance that was already warned
    const target = s.rooms[0]!;
    s.vault.pending.push({
      id: 's99',
      vigilId: 'v1',
      roomId: target.id,
      warnAt: s.minute - 5,
      strikeAt: s.minute + 20,
    });
    const r = ticks(s, end + 30);
    const hits = named(r.events, 'lance_hit');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.minute).toBeGreaterThanOrEqual(end);
  }, 60_000);

  it('a calm colony lands the same pass at its own minute', () => {
    const { s, t } = swept(30, false);
    const r = ticks(s, t + 2 * 60);
    const warnings = named(r.events, 'lance_warning');
    expect(warnings.length).toBeGreaterThan(0);
    const hits = named(r.events, 'lance_hit');
    expect(hits.some((h) => h.minute === t)).toBe(true);
  }, 60_000);

  it('does not apply in Act I', () => {
    const s = riding(60);
    s.aegis.act = 1;
    s.signal!.sweep = { start: s.minute - 10, end: s.minute + 100 };
    expect(sweeping(s, s.minute)).toBe(false);
  });
});
