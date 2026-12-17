import { describe, expect, it } from 'vitest';
import {
  CADENCE_MINUTES,
  CONTESTED_MINUTES,
  TIER_FROM,
  WARNING_MINUTES,
} from '../../src/data/aegis/balance';
import {
  alertSummary,
  alertTierOf,
  attackStrength,
  footprintBreakdown,
  footprintOf,
  hexGarrison,
  markSeen,
  pressureOf,
  scheduleAfter,
  tierForFootprint,
  warningMinutes,
  weakestHexes,
} from '../../src/shared/aegis';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { hexKey } from '../../src/shared/eden/hex';
import { RING1, errorOf, founded, hexOf, must, setTerrain, settle } from '../eden/helpers';

const DAY = 24 * 60;
const FOUNDRY = 4;

/** A founded colony whose Footprint is `footprint` (the rest in destroyed Foundries), the Alert already there. */
function atFootprint(footprint: number, act = 5, seed = 7): { s: ColonyState; id: string } {
  const f = founded(seed);
  f.s.aegis.act = act;
  settle(f.s, f.id, 4);
  f.s.resources.rations = 100000;
  f.s.resources.alloys = 5000;
  f.s.aegis.foundriesDestroyed = Math.max(0, Math.ceil((footprint - footprintOf(f.s)) / FOUNDRY));
  const tier = Math.min(act === 1 ? 2 : 5, tierForFootprint(footprintOf(f.s)));
  f.s.aegis.tier = tier;
  f.s.aegis.nextAt = scheduleAfter(f.s.seed, 'main', CADENCE_MINUTES[tier - 1] as number, 0);
  return f;
}

/** Run `days` with the player here the whole time (marked seen every `step` minutes). */
function playOnline(
  s0: ColonyState,
  days: number,
  step = 15,
): { s: ColonyState; events: ColonyEvent[] } {
  let s = s0;
  const events: ColonyEvent[] = [];
  const end = s.minute + days * DAY;
  while (s.minute < end) {
    markSeen(s, s.minute + step);
    const r = simulate(s, Math.min(end, s.minute + step));
    s = r.state;
    events.push(...r.events);
    // The scaffolding: this test counts attacks, so no hex is ever lost to them.
    for (const h of s.eden.hexes) delete h.contested;
  }
  return { s, events };
}

const perDay = (events: ColonyEvent[], days: number, type: ColonyEvent['type']): number[] => {
  const out = new Array<number>(days).fill(0);
  for (const e of events) if (e.type === type) out[Math.floor(e.minute / DAY)]!++;
  return out;
};

describe('Footprint (bible table)', () => {
  it('counts a settlement 6, other held hexes 2, nodes by kind, soldiers 1 per 2, Foundries 4', () => {
    const { s, id } = founded(3);
    expect(footprintOf(s)).toBe(6);
    const st = s.eden.settlements[0]!;
    const far = s.eden.hexes.filter((h) => !st.held.includes(hexKey(h.q, h.r))).slice(0, 3);
    for (const h of far) {
      h.revealed = true;
      h.terrain = 'flats';
      delete h.feature;
    }
    // a hex two out is held but not in the ring: 2 points
    st.held.push(hexKey(far[0]!.q, far[0]!.r));
    expect(footprintBreakdown(s).heldHexes).toBe(2);
    far[1]!.feature = 'relay';
    st.held.push(hexKey(far[1]!.q, far[1]!.r));
    expect(footprintBreakdown(s).nodes).toBe(3);
    far[2]!.feature = 'ruin';
    st.held.push(hexKey(far[2]!.q, far[2]!.r));
    expect(footprintBreakdown(s).nodes).toBe(3); // a ruin counts nothing
    s.aegis.foundriesDestroyed = 2;
    expect(footprintBreakdown(s).foundries).toBe(8);
    void id;
  });

  it('puts a typical Act I colony near 21', () => {
    // one settlement (6), five improved hexes beyond the ring (10), a Relay (3), two soldiers (1), a Foundry down (4)
    const { s } = founded(3);
    const st = s.eden.settlements[0]!;
    const far = s.eden.hexes.filter((h) => !st.held.includes(hexKey(h.q, h.r))).slice(0, 6);
    far.forEach((h, i) => {
      delete h.feature;
      if (i === 5) h.feature = 'relay';
      st.held.push(hexKey(h.q, h.r));
    });
    s.aegis.foundriesDestroyed = 1;
    expect(footprintOf(s)).toBe(6 + 10 + 3 + 4);
  });

  it('maps footprint to the five tiers', () => {
    expect(TIER_FROM).toEqual([0, 20, 45, 80, 130]);
    expect([0, 19, 20, 44, 45, 79, 80, 129, 130, 500].map(tierForFootprint)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
  });
});

describe('the Alert follows Footprint', () => {
  it('holds at tier 2 in Act I however large the Footprint, and the rest is pressure', () => {
    const { s } = atFootprint(135, 1);
    expect(tierForFootprint(footprintOf(s))).toBe(5);
    expect(alertTierOf(s)).toBe(2);
    // pressure: footprint above the first of tier 3 (45): 135 - 45 + 1 = 91 -> 9 extra attacks a day
    expect(pressureOf(s)).toBe(footprintOf(s) - 44);
    expect(alertSummary(s).tier).toBe(2);
  });

  it('rises at once and falls one tier per two days', () => {
    const { s } = atFootprint(130);
    markSeen(s, 1);
    const r = simulate(s, 1);
    expect(alertTierOf(r.state)).toBe(5);
    // the Foundries are forgotten: Footprint drops to 6
    r.state.aegis.foundriesDestroyed = 0;
    const tiers: number[] = [];
    let cur = r.state;
    for (let d = 1; d <= 9; d++) {
      markSeen(cur, d * DAY);
      cur = simulate(cur, d * DAY).state;
      tiers.push(cur.aegis.tier);
    }
    // never faster than one tier per two days, and it gets all the way down
    for (let i = 1; i < tiers.length; i++) expect(tiers[i - 1]! - tiers[i]!).toBeLessThanOrEqual(1);
    expect(tiers[tiers.length - 1]).toBe(1);
    expect(tiers[0]).toBeGreaterThanOrEqual(4);
  });
});

describe('counterattack cadence (30 days online)', () => {
  const perTier: [number, number][] = [
    [6, 1],
    [20, 2],
    [45, 3],
    [80, 4],
    [130, 5],
  ];
  for (const [fp, tier] of perTier) {
    it(`tier ${tier}: one attack every ${(CADENCE_MINUTES[tier - 1] as number) / 60} h`, () => {
      const { s } = atFootprint(fp);
      expect(alertTierOf(s)).toBe(tier);
      const { events } = playOnline(s, 30);
      const want = DAY / (CADENCE_MINUTES[tier - 1] as number);
      const days = perDay(events, 30, 'counterattack_warning');
      for (let d = 1; d < 30; d++)
        expect(Math.abs(days[d]! - want), `day ${d}`).toBeLessThanOrEqual(1);
      const total = days.reduce((a, b) => a + b, 0);
      expect(Math.abs(total - want * 30)).toBeLessThanOrEqual(2);
      // the same campaign gets the same attacks
      expect(playOnline(atFootprint(fp).s, 3).events.map((e) => e.minute)).toEqual(
        events.filter((e) => e.minute <= 3 * DAY).map((e) => e.minute),
      );
    });
  }

  it('Act I at Footprint 130+: tier stays 2 and pressure adds an attack per 10 points a day', () => {
    const { s } = atFootprint(135, 1);
    const extra = Math.floor(pressureOf(s) / 10);
    expect(extra).toBeGreaterThan(0);
    const { events } = playOnline(s, 10);
    const days = perDay(events, 10, 'counterattack_warning');
    for (let d = 1; d < 10; d++)
      expect(Math.abs(days[d]! - (2 + extra)), `day ${d}`).toBeLessThanOrEqual(1);
    expect(
      events
        .filter((e) => e.type === 'alert_changed')
        .every((e) => e.type === 'alert_changed' && e.to <= 2),
    ).toBe(true);
  });
});

describe('offline', () => {
  it('starts nothing: at most one attack waits, and it warns when the player returns', () => {
    const { s } = atFootprint(130);
    s.aegis.lastSeen = 0;
    const r = simulate(s, 10 * DAY);
    expect(r.events.filter((e) => e.type === 'counterattack_warning')).toHaveLength(0);
    expect(r.state.aegis.attacks.filter((a) => a.status === 'waiting')).toHaveLength(1);
    expect(r.state.aegis.attacks).toHaveLength(1);
    expect(r.state.colonists.length).toBe(s.colonists.length);
    // back online: the waiting attack begins its warning with the full lead time
    markSeen(r.state, r.state.minute + 1);
    const back = simulate(r.state, r.state.minute + 1);
    const w = back.events.find((e) => e.type === 'counterattack_warning');
    expect(w).toBeDefined();
    if (w?.type === 'counterattack_warning') expect(w.landAt - w.minute).toBe(WARNING_MINUTES);
  });

  it('never kills, however long the player is away', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { s } = atFootprint(130, 5, seed);
      s.aegis.lastSeen = 0;
      const people = s.colonists.length;
      const r = simulate(s, 20 * DAY);
      expect(r.state.colonists.length).toBe(people);
      expect(r.events.some((e) => e.type === 'counterattack_resolved' && e.dead.length > 0)).toBe(
        false,
      );
    }
  });
});

describe('garrisons and the warning', () => {
  it('adds militia, stationed soldiers, walls and crewed turret nests', () => {
    const { s, id } = founded(3);
    settle(s, id, 4);
    const k = RING1.find((x) => hexOf(s, x).feature === undefined) as string;
    setTerrain(s, k, 'flats');
    const base = hexGarrison(s, k);
    expect(base.militia).toBe(20 + 5 * 4);
    expect(base.total).toBe(base.militia);
    hexOf(s, k).improvement = 'wall';
    expect(hexGarrison(s, k).wall).toBe(30);
    expect(hexGarrison(s, k).total).toBe(base.total + 30);
  });

  it('the weakest hex is chosen as the target', () => {
    const { s, id } = founded(3);
    settle(s, id, 4);
    const a = RING1.filter((x) => hexOf(s, x).feature === undefined);
    for (const k of a.slice(0, 2)) setTerrain(s, k, 'flats');
    hexOf(s, a[0] as string).improvement = 'wall';
    const weak = weakestHexes(s);
    expect(weak.length).toBeGreaterThan(0);
    const order = weak.map((w) => w.hex);
    expect(order.indexOf(a[0] as string)).toBeGreaterThan(order.indexOf(a[1] as string));
  });

  it('lead time is 30 minutes, 50 with a Sensor Mast', () => {
    const { s } = founded(3);
    expect(warningMinutes(s)).toBe(30);
    const k = RING1.find((x) => hexOf(s, x).feature === undefined) as string;
    setTerrain(s, k, 'flats');
    hexOf(s, k).improvement = 'sensor_mast';
    expect(warningMinutes(s)).toBe(50);
  });

  it('an attack on a held hex is held by a strong garrison, auto or by leaving', () => {
    const { s, id } = atFootprint(6, 5, 9);
    settle(s, id, 6);
    const { events, s: after } = playOnline(s, 3);
    const results = events.filter((e) => e.type === 'counterattack_resolved');
    expect(results.length).toBeGreaterThan(0);
    for (const e of results) if (e.type === 'counterattack_resolved') expect(e.dead).toEqual([]);
    expect(after.aegis.attacks.length).toBeLessThanOrEqual(1);
  });

  it('Leave contests the hex; the garrison keeps it or it is lost after 180 online minutes', () => {
    const { s, id } = atFootprint(6, 5, 9);
    // wait for the first warning
    let cur = s;
    let attackId = '';
    while (!attackId) {
      markSeen(cur, cur.minute + 1);
      cur = simulate(cur, cur.minute + 1).state;
      attackId = cur.aegis.attacks.find((a) => a.status === 'warning')?.id ?? '';
      if (cur.minute > 2 * DAY) throw new Error('no attack');
    }
    const left = must(cur, { type: 'respond', attackId, response: 'leave' });
    const contested = left.eden.hexes.filter((h) => h.contested);
    expect(contested).toHaveLength(1);
    const force = contested[0]!.contested!.force;
    expect(force).toBeGreaterThan(0);
    expect(contested[0]!.contested!.left).toBe(CONTESTED_MINUTES);
    // offline the countdown does not run
    const away = simulate(left, left.minute + 600);
    const still = away.state.eden.hexes.find((h) => h.contested);
    expect(still?.contested?.left).toBeGreaterThanOrEqual(CONTESTED_MINUTES - 31); // only the 30 minutes of grace ran
    expect(away.state.colonists.length).toBe(s.colonists.length);
    // back online, 180 minutes later: no garrison to speak of beyond the militia, so the hex is held or lost, never both
    let later = away.state;
    for (let i = 0; i < CONTESTED_MINUTES + 1; i++) {
      markSeen(later, later.minute + 1);
      later = simulate(later, later.minute + 1).state;
    }
    expect(later.eden.hexes.some((h) => h.contested)).toBe(false);
    expect(errorOf(left, { type: 'respond', attackId, response: 'defend' })).toBe(
      'colony.error.aegis_unknown_attack',
    );
    void id;
  });

  it('Defend needs stationed soldiers', () => {
    const { s } = atFootprint(6, 5, 9);
    let cur = s;
    let attackId = '';
    while (!attackId) {
      markSeen(cur, cur.minute + 1);
      cur = simulate(cur, cur.minute + 1).state;
      attackId = cur.aegis.attacks.find((a) => a.status === 'warning')?.id ?? '';
      if (cur.minute > 2 * DAY) throw new Error('no attack');
    }
    expect(errorOf(cur, { type: 'respond', attackId, response: 'defend' })).toBe(
      'colony.error.aegis_no_garrison',
    );
    const auto = must(cur, { type: 'respond', attackId, response: 'auto' });
    expect(auto.aegis.attacks.find((a) => a.id === attackId)).toBeUndefined();
  });

  it('a lost settlement centre sends its colonists back aboard', () => {
    const { s, id } = atFootprint(6, 5, 9);
    const people = s.colonists.filter((c) => c.settlementId === id).length;
    expect(people).toBeGreaterThan(0);
    const centre = s.eden.settlements[0]!;
    const h = hexOf(s, hexKey(centre.q, centre.r));
    h.contested = { left: 1, force: 100000 };
    markSeen(s, s.minute + 1);
    const r = simulate(s, s.minute + 1);
    expect(r.events.some((e) => e.type === 'settlement_lost')).toBe(true);
    // the event names the settlement by its founding order (the settlement itself is gone from the state)
    expect(r.events.find((e) => e.type === 'settlement_lost')).toMatchObject({ ordinal: 1 });
    expect(r.state.eden.settlements).toHaveLength(0);
    expect(r.state.colonists.every((c) => c.settlementId === null)).toBe(true);
    expect(r.state.colonists.length).toBe(s.colonists.length);
  });
});

describe('actions', () => {
  it('rejects answers for attacks that do not exist or are not warning', () => {
    const { s } = founded(3);
    expect(errorOf(s, { type: 'respond', attackId: 'nope', response: 'auto' })).toBe(
      'colony.error.aegis_unknown_attack',
    );
    expect(errorOf(s, { type: 'station', settlementId: 'x', soldierIds: [] })).toBeDefined();
  });

  it('strength scales with the tier', () => {
    const { s } = founded(3);
    const k = RING1[0] as string;
    const strengths = [1, 2, 3, 4, 5].map((tier) => attackStrength(s, { tier, hex: k }));
    for (let i = 1; i < strengths.length; i++)
      expect(strengths[i]!).toBeGreaterThan(strengths[i - 1]!);
  });
});
