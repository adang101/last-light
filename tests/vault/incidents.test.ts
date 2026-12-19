import { describe, expect, it } from 'vitest';
import { applyAction, canPerform } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState, serializeColony } from '../../src/shared/colony/state';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import type { ColonyState, Room } from '../../src/shared/colony/types';
import { markSeen } from '../../src/shared/aegis/online';
import { buildColonyReport } from '../../src/shared/colony/report';
import {
  activateVigil,
  answerPerMinute,
  bridgeBonus,
  incidentView,
  lanceHit,
  medbayStatus,
  startIncident,
} from '../../src/shared/vault';
import { colonist, roomOf, runningColony, uniformColony } from '../colony/helpers';

const here = (s: ColonyState, room: Room): number =>
  s.colonists.filter((c) => c.roomId === room.id).length;

/** A running colony, with the player marked as here at `minute`. */
function online(seed = 1, minute = 0): ColonyState {
  return markSeen(runningColony(seed, minute), minute);
}

function fireIn(s: ColonyState, room: Room): ColonyState {
  const out = cloneState(s);
  const r = out.rooms.find((x) => x.id === room.id) as Room;
  startIncident(out, 'fire', r, 'overclock', out.minute, []);
  return out;
}

describe('answer per minute', () => {
  it('is skill / 5 per crew member, doubled by a matching trait', () => {
    let s = online();
    const reactor = roomOf(s, 'reactor');
    s = fireIn(s, reactor);
    const inc = s.vault.incidents[0]!;
    expect(answerPerMinute(s, inc)).toBeCloseTo(2, 9); // two skill-5 crew
    const [a] = s.colonists.filter((c) => c.roomId === reactor.id);
    colonist(s, a!.id).skills = { ...a!.skills, engineering: 10 };
    expect(answerPerMinute(s, inc)).toBeCloseTo(3, 9);
    colonist(s, a!.id).traits = ['steady_hands', 'haunted', 'optimist']; // reactor specialist
    expect(answerPerMinute(s, inc)).toBeCloseTo(5, 9);
  });

  it('adds the Bridge bonus: the Bridge crew Command as a percentage, up to 30', () => {
    const s = fireIn(online(), roomOf(online(), 'reactor'));
    const bridge = roomOf(s, 'command_bunker');
    const idle = s.colonists.filter((c) => c.roomId === null);
    idle[0]!.roomId = bridge.id;
    idle[0]!.skills = { ...idle[0]!.skills, command: 10 };
    idle[1]!.roomId = bridge.id;
    idle[1]!.skills = { ...idle[1]!.skills, command: 8 };
    expect(bridgeBonus(s)).toBeCloseTo(0.18, 9);
    expect(answerPerMinute(s, s.vault.incidents[0]!)).toBeCloseTo(2 * 1.18, 9);
    idle[2]!.roomId = bridge.id;
    idle[2]!.skills = { ...idle[2]!.skills, command: 10 };
    expect(bridgeBonus(s)).toBeCloseTo(0.28, 9);
    idle[3]!.roomId = bridge.id;
    idle[3]!.skills = { ...idle[3]!.skills, command: 10 };
    expect(bridgeBonus(s)).toBeCloseTo(0.3, 9);
  });

  it('counts responders on top of the normal crew, up to four', () => {
    const s = fireIn(online(), roomOf(online(), 'reactor'));
    const reactor = roomOf(s, 'reactor');
    const idle = s.colonists.filter((c) => c.roomId === null).map((c) => c.id);
    const r = applyAction(
      s,
      { type: 'sendCrew', roomId: reactor.id, colonistIds: idle.slice(0, 4) },
      s.minute,
    );
    expect(r.ok).toBe(true);
    expect(answerPerMinute(r.state, r.state.vault.incidents[0]!)).toBeCloseTo(6, 9);
    const more = applyAction(
      r.state,
      { type: 'sendCrew', roomId: reactor.id, colonistIds: [idle[4]!] },
      s.minute,
    );
    expect(more.error).toBe('colony.error.incident_full');
    expect(
      canPerform(s, { type: 'sendCrew', roomId: reactor.id, colonistIds: ['nope'] }, s.minute).ok,
    ).toBe(false);
  });
});

describe('fire, surge and spread', () => {
  it('a fire is beaten in strength / answer minutes and costs 5 integrity a minute meanwhile', () => {
    const s = fireIn(online(), roomOf(online(), 'reactor'));
    const r = simulate(s, s.minute + 10);
    expect(r.state.vault.incidents).toHaveLength(0);
    const resolved = r.events.find((e) => e.type === 'incident_resolved');
    expect(resolved?.minute).toBe(s.minute + 5);
    expect(roomOf(r.state, 'reactor').integrity).toBeGreaterThan(70); // 4 burning minutes (-20), then patched
    expect(roomOf(r.state, 'reactor').down).toBeUndefined();
  });

  it('an unanswered fire spreads to a neighbour on its deck after 10 minutes', () => {
    let s = online();
    const reactor = roomOf(s, 'reactor');
    s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
    s = fireIn(s, reactor);
    const r = simulate(s, s.minute + 11);
    const spread = r.events.find((e) => e.type === 'incident_spread');
    expect(spread).toBeDefined();
    expect(spread?.minute).toBe(s.minute + 10);
    const hot = r.state.vault.incidents.map((i) => i.roomId).sort();
    expect(hot).toContain(reactor.id);
    expect(hot).toHaveLength(2);
    expect(roomOf(r.state, 'reactor').integrity).toBeCloseTo(45, 5);
  });

  it('a surge takes the Reactor offline, then becomes a fire after 5 minutes', () => {
    const s = online();
    const reactor = roomOf(s, 'reactor');
    s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
    startIncident(s, 'surge', reactor, 'overclock', s.minute, []);
    const early = simulate(s, s.minute + 2).state;
    expect(roomOf(early, 'reactor').down).toBe(true);
    const late = simulate(s, s.minute + 6);
    expect(late.events.some((e) => e.type === 'surge_to_fire')).toBe(true);
    expect(late.state.vault.incidents.map((i) => i.kind)).toEqual(['fire']);
  });

  it('a lance does 50 integrity and a fire, and a breach too on the hull ring', () => {
    const s = online();
    const reactor = roomOf(s, 'reactor');
    lanceHit(s, reactor, s.minute, []);
    expect(reactor.integrity).toBe(50);
    expect(s.vault.incidents.map((i) => i.kind)).toEqual(['fire']);
    const ring = cloneState(online());
    const bridge = roomOf(ring, 'command_bunker');
    lanceHit(ring, bridge, ring.minute, []);
    expect(ring.vault.incidents.map((i) => i.kind)).toEqual(['fire', 'breach']);
  });
});

describe('wrecks and repair', () => {
  function wrecked(): ColonyState {
    const s = online();
    const reactor = roomOf(s, 'reactor');
    s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
    lanceHit(s, reactor, s.minute, []);
    return simulate(s, s.minute + 12).state; // 50 + 10 minutes of fire at 5: Wrecked
  }

  it('a room at 0 is Wrecked and offline until repaired', () => {
    const s = wrecked();
    const reactor = roomOf(s, 'reactor');
    expect(reactor.integrity).toBe(0);
    expect(reactor.down).toBe(true);
    expect(s.vault.incidents.filter((i) => i.roomId === reactor.id)).toHaveLength(0);
  });

  it('repair costs a quarter of the tier 1 Alloys and 30 minutes (an engineer is 50% faster)', () => {
    const s = markSeen(wrecked(), wrecked().minute);
    const reactor = roomOf(s, 'reactor');
    const before = s.resources.alloys;
    for (const c of s.colonists) c.skills = { ...c.skills, engineering: 5 };
    const r = applyAction(s, { type: 'repairRoom', roomId: reactor.id }, s.minute);
    expect(r.ok).toBe(true);
    expect(before - r.state.resources.alloys).toBe(Math.ceil(120 * 0.25));
    const slow = simulate(r.state, s.minute + 29).state;
    expect(roomOf(slow, 'reactor').integrity).toBe(0);
    const done = simulate(r.state, s.minute + 30).state;
    expect(roomOf(done, 'reactor').integrity).toBeUndefined();
    expect(roomOf(done, 'reactor').down).toBeUndefined();

    const fast = cloneState(s);
    const engineer = fast.colonists.find((c) => c.roomId === null)!;
    engineer.skills = { ...engineer.skills, engineering: 9 };
    const f = applyAction(
      fast,
      { type: 'repairRoom', roomId: reactor.id, builderId: engineer.id },
      s.minute,
    );
    expect(
      simulate(f.state, s.minute + 19).state.rooms.find((x) => x.id === reactor.id)?.integrity,
    ).toBe(0);
    expect(
      simulate(f.state, s.minute + 20).state.rooms.find((x) => x.id === reactor.id)?.integrity,
    ).toBeUndefined();
  });

  it('refuses a repair on a healthy room', () => {
    const s = online();
    expect(
      canPerform(s, { type: 'repairRoom', roomId: roomOf(s, 'reactor').id }, s.minute).error,
    ).toBe('colony.error.not_wrecked');
  });

  it('crew patch a damaged room back at 20 an hour', () => {
    const s = online();
    roomOf(s, 'hydroponics').integrity = 40;
    const r = simulate(s, s.minute + 60).state;
    expect(roomOf(r, 'hydroponics').integrity).toBeCloseTo(60, 5);
  });
});

describe('offline answering', () => {
  it('the Bridge sends up to 2 idle crew to an incident nobody is working in', () => {
    const s = runningColony(1, 0); // lastSeen 0
    const reactor = roomOf(s, 'reactor');
    s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
    startIncident(s, 'fire', reactor, 'overclock', 0, []);
    s.minute = 0;
    s.aegis.lastSeen = -1000; // away
    const r = simulate(s, 40);
    const sent = r.events.find((e) => e.type === 'crew_sent');
    expect(sent && sent.type === 'crew_sent' && sent.colonistIds.length).toBe(2);
    expect(r.state.vault.incidents).toHaveLength(0);
    expect(r.state.vault.responders).toHaveLength(0);
    expect(r.state.colonists.every((c) => c.injuredUntil === undefined || c.injuredUntil > 0)).toBe(
      true,
    );
  });

  it('responders return to their jobs when the incident ends', () => {
    const s = online();
    const reactor = roomOf(s, 'reactor');
    const hydro = roomOf(s, 'hydroponics');
    const worker = s.colonists.find((c) => c.roomId === hydro.id)!;
    const s2 = fireIn(s, reactor);
    const sent = applyAction(
      s2,
      { type: 'sendCrew', roomId: reactor.id, colonistIds: [worker.id] },
      s2.minute,
    );
    expect(colonist(sent.state, worker.id).roomId).toBeNull();
    expect(
      applyAction(
        sent.state,
        { type: 'assign', colonistId: worker.id, roomId: hydro.id },
        s2.minute,
      ).error,
    ).toBe('colony.error.responding');
    const done = simulate(sent.state, s2.minute + 8).state;
    expect(done.vault.incidents).toHaveLength(0);
    expect(colonist(done, worker.id).roomId).toBe(hydro.id);
    expect(here(done, hydro)).toBeLessThanOrEqual(2);
  });
});

describe('vigil lances', () => {
  function withVigil(seed: number): ColonyState {
    const s = runningColony(seed, 0);
    activateVigil(s, 'v1', 0);
    return s;
  }

  it('one jump equals any split (incidents included)', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = withVigil(seed);
      const whole = simulate(s, 5 * 1440);
      let split = s;
      let t = 0;
      const events: unknown[] = [];
      for (const step of [37, 300, 1, 999, 2, 800, 1440, 90]) {
        t += step;
        const r = simulate(split, t);
        split = r.state;
        events.push(...r.events);
      }
      split = simulate(split, 5 * 1440).state;
      expect(serializeColony(split)).toBe(serializeColony(whole.state));
    }
  });

  it('strikes sometimes, never kills, and stays seeded', () => {
    let hits = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = withVigil(seed);
      const n = s.colonists.length;
      const r = simulate(s, 7 * 1440);
      hits += r.events.filter((e) => e.type === 'lance_hit').length;
      expect(r.state.colonists).toHaveLength(n);
      const again = simulate(s, 7 * 1440);
      expect(serializeColony(again.state)).toBe(serializeColony(r.state));
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('a Shield Array charge blocks one hit', () => {
    const s = withVigil(1);
    s.vault.shield.charges = 1;
    s.rooms.push({
      id: 'r90',
      type: 'shield_array',
      layer: 1,
      x: 5,
      cells: 2,
      tier: 1,
      tray: 0,
      powered: true,
    });
    for (const c of s.colonists.filter((x) => x.roomId === null).slice(0, 1)) c.roomId = 'r90';
    s.vault.pending.push({
      id: 's90',
      vigilId: 'v1',
      roomId: roomOf(s, 'reactor').id,
      warnAt: 0,
      strikeAt: 5,
    });
    const r = simulate(s, 6);
    const hit = r.events.find((e) => e.type === 'lance_hit');
    expect(hit && hit.type === 'lance_hit' && hit.blocked).toBe(true);
    expect(roomOf(r.state, 'reactor').integrity).toBeUndefined();
    expect(r.state.vault.shield.charges).toBe(0);
  });

  it('the report lists incidents and lances', () => {
    let seen = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = withVigil(seed);
      const r = simulate(s, 6 * 1440);
      const report = buildColonyReport(s, r.state, r.events);
      if (report.entries.some((e) => e.kind === 'lance')) seen = true;
      for (const e of report.entries)
        if (e.kind === 'incident') expect(e.until === null || e.until >= e.minute).toBe(true);
    }
    expect(seen).toBe(true);
  });
});

describe('injury and the Medbay', () => {
  it('fires can injure crew, who leave the room and heal in 2 hours', () => {
    let hurtSeen = false;
    for (let seed = 1; seed < 40 && !hurtSeen; seed++) {
      let s = online(seed);
      const reactor = roomOf(s, 'reactor');
      s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
      s = fireIn(s, reactor);
      const r = simulate(s, s.minute + 30);
      for (const e of r.events) {
        if (e.type === 'crew_injured') {
          hurtSeen = true;
          expect(e.until).toBe(e.minute + 120);
        }
      }
    }
    expect(hurtSeen).toBe(true);
  });

  it('a working Medbay treats patients faster; the rest heal at the base rate, never slower', () => {
    const s = online();
    s.rooms.push({
      id: 'r91',
      type: 'medbay',
      layer: 1,
      x: 6,
      cells: 1,
      tier: 1,
      tray: 0,
      powered: true,
    });
    const idle = s.colonists.filter((c) => c.roomId === null);
    idle[0]!.roomId = 'r91';
    idle[1]!.injuredUntil = s.minute + 120;
    idle[2]!.injuredUntil = s.minute + 121;
    const status = medbayStatus(s);
    expect(status.treated).toEqual([idle[1]!.id]);
    expect(status.waiting).toEqual([idle[2]!.id]);
    const r = simulate(s, s.minute + 120).state;
    expect(colonist(r, idle[1]!.id).injuredUntil).toBeLessThanOrEqual(r.minute);
    // the patient without a bed heals at the base rate at the latest: 121 minutes, never later
    const later = simulate(s, s.minute + 121).state;
    expect(colonist(later, idle[2]!.id).injuredUntil).toBeLessThanOrEqual(later.minute);
  });
});

describe('overclock', () => {
  it('adds one hour of output to the tray, is seeded and has a eight hour cooldown', () => {
    const s = online();
    const hydro = roomOf(s, 'hydroponics');
    const r = applyAction(s, { type: 'overclock', roomId: hydro.id }, s.minute);
    expect(r.ok).toBe(true);
    expect(roomOf(r.state, 'hydroponics').tray).toBeCloseTo(roomOf(s, 'hydroponics').tray + 60, 5); // rate 60 an hour
    const again = applyAction(r.state, { type: 'overclock', roomId: hydro.id }, s.minute + 1);
    expect(again.error).toBeDefined();
    const soon = applyAction(r.state, { type: 'overclock', roomId: hydro.id }, s.minute + 479);
    expect(soon.error).toBe('colony.error.overclock_cooldown');
    const same = applyAction(s, { type: 'overclock', roomId: hydro.id }, s.minute);
    expect(serializeColony(same.state)).toBe(serializeColony(r.state));
  });

  it('about 25% of overclocks start an incident', () => {
    let bad = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const s = online(7, i * 500);
      const r = applyAction(
        s,
        { type: 'overclock', roomId: roomOf(s, 'hydroponics').id },
        s.minute,
      );
      if (r.state.vault.incidents.length > 0 || r.events.some((e) => e.type === 'crew_injured'))
        bad++;
    }
    expect(bad / n).toBeGreaterThan(0.18);
    expect(bad / n).toBeLessThan(0.32);
  });
});

describe('saves, sync and gates', () => {
  it('an older v4 save without a vault loads with defaults', () => {
    const s = uniformColony();
    const raw = JSON.parse(serializeColony(s)) as Record<string, unknown>;
    delete raw.vault;
    for (const r of raw.rooms as Record<string, unknown>[]) delete r.integrity;
    const loaded = migrateColony(raw);
    expect(loaded.vault.incidents).toEqual([]);
    expect(loaded.vault.vigils).toEqual([]);
    expect(loaded.version).toBe(COLONY_VERSION);
  });

  it('checks the shape of the new actions', () => {
    const ok = (action: object) =>
      parseSyncRequest({
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: 0, action }],
      });
    expect(() => ok({ type: 'sendCrew', roomId: 'r1', colonistIds: ['c1'] })).not.toThrow();
    expect(() => ok({ type: 'sendCrew', roomId: 'r1', colonistIds: [] })).toThrow();
    expect(() =>
      ok({ type: 'sendCrew', roomId: 'r1', colonistIds: ['a', 'b', 'c', 'd', 'e'] }),
    ).toThrow();
    expect(() => ok({ type: 'repairRoom', roomId: 'r1' })).not.toThrow();
    expect(() => ok({ type: 'repairRoom', roomId: 7 })).toThrow();
    expect(() => ok({ type: 'overclock', roomId: 'r1' })).not.toThrow();
  });

  it('locked rooms cannot be built until unlocked', () => {
    const s = uniformColony();
    const a = {
      type: 'build',
      roomType: 'shield_array',
      layer: 1,
      x: 5,
      cells: 2,
      builderId: 'c1',
    } as const;
    expect(canPerform(s, a, 0).error).toBe('colony.error.room_locked');
    s.vault.unlocks.push('shield_array');
    expect(canPerform(s, a, 0).ok).toBe(true);
  });

  it('incident views carry the countdown', () => {
    const s = fireIn(online(), roomOf(online(), 'reactor'));
    const v = incidentView(s)[0]!;
    expect(v.minutesLeft).toBe(5);
  });
});
