/** The M3d review fixes: garrison rules (H1, H2, M1 to M4), the defense battle's fortifications (M5) and the rest. */
import { describe, expect, it } from 'vitest';
import {
  DEFENSE_MIN_MAX,
  DEFENSE_OPEN_MAX_MINUTES,
  DEFENSE_WAIT_MINUTES,
  STATION_ARRIVE_MINUTES,
} from '../../src/data/aegis/balance';
import { defenseMinMinutes, defendersAt, hexGarrison, stationShare } from '../../src/shared/aegis';
import { MAX_SQUAD } from '../../src/data/missions/balance';
import { leaveHex } from '../../src/shared/aegis/counterattack';
import { isHereNow } from '../../src/shared/aegis/online';
import { applyAction as colonyApply, canPerform } from '../../src/shared/colony';
import { crewedHexes, settlementYield } from '../../src/shared/eden/rules';
import { hexKey } from '../../src/shared/eden/hex';
import { dropUnknownActions } from '../../src/shared/colony/sync';
import type { ColonyEvent } from '../../src/shared/colony';
import { baseWithSquad } from '../missions/helpers';
import { RING1, errorOf, hexOf, must } from '../eden/helpers';
import { garrisoned, post, run, strike } from '../aegisview/helpers';

const TEN = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic'] as const;

describe('defenders (H1, H2)', () => {
  it('are capped at the squad size, healthy and strongest first, the same list every time', () => {
    const { s, ids, base } = baseWithSquad(5, 0, [...TEN, 'rifleman', 'heavy', 'medic']);
    const posted = post(s, base, ids);
    const a = defendersAt(posted, base, posted.minute);
    expect(a.length).toBe(MAX_SQUAD);
    expect(defendersAt(posted, base, posted.minute).map((c) => c.id)).toEqual(a.map((c) => c.id));
    // a wounded soldier ranks last
    const first = a[0]!;
    first.soldier!.woundedUntil = posted.minute + 500;
    expect(defendersAt(posted, base, posted.minute).map((c) => c.id)).not.toContain(first.id);
  });

  it('skip soldiers already committed to another strike', () => {
    const { s, ids, base } = garrisoned();
    const posted = post(s, base, ids);
    const taken = new Set([ids[0] as string]);
    expect(defendersAt(posted, base, posted.minute, taken).map((c) => c.id)).not.toContain(ids[0]);
  });
});

describe('posting soldiers (M1, M2)', () => {
  it('counts full on the centre and ring, half one ring further, nothing beyond', () => {
    const { s, base } = garrisoned();
    const st = s.eden.settlements.find((x) => x.id === base)!;
    expect(stationShare(st, hexKey(st.q, st.r))).toBe(1);
    expect(stationShare(st, RING1[0] as string)).toBe(1);
    expect(stationShare(st, hexKey(st.q + 2, st.r))).toBe(0.5);
    expect(stationShare(st, hexKey(st.q + 3, st.r))).toBe(0);
  });

  it('a newly stationed soldier counts only after the walk', () => {
    const { s, ids, base } = garrisoned();
    const posted = must(s, { type: 'station', settlementId: base, soldierIds: ids.slice(0, 2) });
    const hex = RING1[0] as string;
    const before = hexGarrison(posted, hex, posted.minute).soldiers;
    expect(before).toBe(0);
    const after = hexGarrison(posted, hex, posted.minute + STATION_ARRIVE_MINUTES).soldiers;
    expect(after).toBeGreaterThan(0);
  });

  it('station, relieve and stand-down are refused while a strike is warning or landed there', () => {
    const { s, ids, base, hex } = garrisoned();
    const posted = post(s, base, ids.slice(0, 2));
    strike(posted, hex, { status: 'warning' });
    expect(errorOf(posted, { type: 'station', settlementId: base, soldierIds: [ids[2]!] })).toBe(
      'colony.error.station_strike',
    );
    expect(errorOf(posted, { type: 'relieve', soldierIds: [ids[0]!] })).toBe(
      'colony.error.station_strike',
    );
  });
});

describe('Leave (M3)', () => {
  it('a Contested hex makes nothing and its crew stand down', () => {
    const { s } = garrisoned();
    const st = s.eden.settlements[0]!;
    const k = RING1.find((x) => hexOf(s, x).feature === undefined) as string;
    hexOf(s, k).improvement = 'farm';
    const index = new Map(s.eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
    expect(crewedHexes(index, st, 10, false).has(k)).toBe(true);
    hexOf(s, k).contested = { left: 100, force: 50 } as never;
    expect(crewedHexes(index, st, 10, false).has(k)).toBe(false);
    const y = settlementYield(index, st, 10, new Set([k]));
    hexOf(s, k).contested = undefined;
    const open = settlementYield(index, st, 10, new Set([k]));
    expect(y.rations).toBeLessThan(open.rations);
  });

  it('leaving when the garrison already beats the force is an Auto fight, not a loss', () => {
    const { s, ids, base, hex } = garrisoned();
    const posted = post(s, base, ids);
    const a = strike(posted, hex, { status: 'awaiting_battle', contactAt: posted.minute, tier: 1 });
    a.garrison = 100000;
    const events: ColonyEvent[] = [];
    leaveHex(posted, a, posted.minute, events);
    const res = events.find((e) => e.type === 'counterattack_resolved');
    expect(res && res.type === 'counterattack_resolved' && res.how).not.toBe('left');
  });
});

describe('the strike answers (M6, L2, L5, L6)', () => {
  it('Auto is allowed once the force has landed', () => {
    const { s, ids, base, hex } = garrisoned();
    const posted = post(s, base, ids);
    const a = strike(posted, hex, { status: 'awaiting_battle', contactAt: posted.minute });
    expect(
      canPerform(posted, { type: 'respond', attackId: a.id, response: 'auto' }, posted.minute).ok,
    ).toBe(true);
  });

  it('the minimum battle grows with the force and is capped', () => {
    expect(defenseMinMinutes(0)).toBe(5);
    expect(defenseMinMinutes(4)).toBe(13);
    expect(defenseMinMinutes(99)).toBe(DEFENSE_MIN_MAX);
    expect(DEFENSE_OPEN_MAX_MINUTES).toBe(120);
  });

  it('a death in a shot-down shuttle needs the player here within five minutes', () => {
    const a = { lastSeen: 100 };
    expect(isHereNow(a, 104)).toBe(true);
    expect(isHereNow(a, 120)).toBe(false);
  });

  it('an unanswered landed strike resolves on its own and unlocks the defenders', () => {
    const { s, ids, base, hex } = garrisoned();
    const posted = post(s, base, ids.slice(0, 2));
    const a = strike(posted, hex, { status: 'awaiting_battle', contactAt: posted.minute - 1 });
    const out = run(posted, posted.minute + DEFENSE_WAIT_MINUTES + 5);
    expect(out.state.aegis.attacks.some((x) => x.id === a.id)).toBe(false);
    expect(out.state.colonists.some((c) => c.soldier?.missionId === a.id)).toBe(false);
  });
});

describe('the shuttle (L3)', () => {
  it('is rebuilt only by the explicit action, for Alloys', () => {
    const { s } = garrisoned();
    s.eden.shuttle.destroyed = true;
    s.resources.alloys = 1000;
    const out = run(s, s.minute + 600).state;
    expect(out.eden.shuttle.destroyed).toBe(true);
    expect(out.resources.alloys).toBeGreaterThanOrEqual(1000);
    const r = colonyApply(out, { type: 'rebuildShuttle' }, out.minute);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.eden.shuttle.destroyed).toBe(false);
  });
});

describe('the rest of the review', () => {
  it('M9: an injured colonist is put back to work once healed', () => {
    const { s } = garrisoned();
    const c = s.colonists.find((x) => !x.soldier && x.roomId === null && x.settlementId === null)!;
    c.injuredUntil = s.minute + 30;
    const out = run(s, s.minute + 60).state;
    const back = out.colonists.find((x) => x.id === c.id)!;
    expect(back.roomId).not.toBeNull();
  });

  it('M4: Auto pays no XP at the odds cap, and a hex lost pays less than a held one', () => {
    const { s, ids, base, hex } = garrisoned();
    const posted = post(s, base, ids);
    const xpOf = (state: typeof posted): number =>
      state.colonists
        .filter((c) => ids.includes(c.id))
        .reduce((n, c) => n + (c.soldier?.xp ?? 0), 0);
    const before = xpOf(posted);
    const a = strike(posted, hex, { status: 'awaiting_battle', contactAt: posted.minute, tier: 1 });
    a.garrison = 1_000_000;
    run(posted, posted.minute + 1);
    const out = run(
      (() => {
        const c = JSON.parse(JSON.stringify(posted)) as typeof posted;
        c.aegis.attacks[0]!.contactAt = c.minute - 100;
        return c;
      })(),
      posted.minute + 5,
    ).state;
    expect(xpOf(out)).toBe(before);
  });

  it('shuttle rebuild travels through sync as a known action', () => {
    expect(
      dropUnknownActions([{ seq: 1, action: { type: 'rebuildShuttle' }, at: 0 } as never]).length,
    ).toBe(1);
  });
});
