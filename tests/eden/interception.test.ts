import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type {
  Colonist,
  ColonyState,
  RunOrder,
  ShuttleUpgradeId,
} from '../../src/shared/colony/types';
import { markSeen } from '../../src/shared/aegis';
import { generateKindlings } from '../../src/shared/kindlings';
import { effectiveOrder, interceptionOdds, rollRunDetail } from '../../src/shared/eden/shuttle';
import { RUN_ORDERS, SHUTTLE_UPGRADES } from '../../src/data/eden/shuttle';
import { scenario } from '../vault/scenarios';
import { RING1, errorOf, founded, hexOf, must, setTerrain, settle } from './helpers';

/** A colony in Act V (no tier cap) at the given Alert tier, the player here at `minute`. */
function atTier(tier: number, seed = 1): { s: ColonyState; id: string } {
  const f = founded(seed);
  f.s.aegis.act = 5;
  f.s.aegis.tier = tier;
  settle(f.s, f.id, 2);
  f.s.resources.alloys = 3000;
  return f;
}

/** Share of `n` seeded runs that were intercepted (any outcome but clear). */
function hitRate(s: ColonyState, carries: boolean, n = 10000): number {
  let hits = 0;
  for (let i = 0; i < n; i++) {
    if (rollRunDetail(s, 1000 + i * 7, carries).outcome !== 'clear') hits++;
  }
  return (hits / n) * 100;
}

describe('interception chance (bible table)', () => {
  it('has the base chance of each tier, +5 with passengers', () => {
    for (const [tier, base] of [
      [1, 5],
      [2, 10],
      [3, 15],
      [4, 20],
      [5, 25],
    ] as const) {
      const { s } = atTier(tier);
      expect(interceptionOdds(s, s.minute, false).chance).toBe(base);
      expect(interceptionOdds(s, s.minute, true).chance).toBe(base + 5);
    }
  });

  it('seeded runs land within 2 points of the stated chance for every factor', () => {
    const cases: { name: string; make: () => { s: ColonyState; carries: boolean } }[] = [
      { name: 'tier 1', make: () => ({ s: atTier(1).s, carries: false }) },
      { name: 'tier 3', make: () => ({ s: atTier(3).s, carries: false }) },
      { name: 'tier 5 + passengers', make: () => ({ s: atTier(5).s, carries: true }) },
      {
        name: 'countermeasure pods',
        make: () => {
          const s = atTier(4).s;
          s.eden.shuttle.upgrades = ['countermeasure_pods'];
          return { s, carries: false };
        },
      },
      {
        name: 'chaff next',
        make: () => {
          const s = atTier(4).s;
          s.eden.shuttle.chaffNext = true;
          return { s, carries: false };
        },
      },
      {
        name: 'landing pad',
        make: () => {
          const { s } = atTier(4);
          const k = RING1.find((x) => hexOf(s, x).feature === undefined) as string;
          setTerrain(s, k, 'flats');
          hexOf(s, k).improvement = 'landing_pad';
          return { s, carries: false };
        },
      },
    ];
    for (const c of cases) {
      const { s, carries } = c.make();
      const chance = interceptionOdds(s, s.minute, carries).chance;
      expect(Math.abs(hitRate(s, carries) - chance), c.name).toBeLessThanOrEqual(2);
    }
  });

  it('subtracts a Landing Pad, and clamps to 2..60', () => {
    const { s } = atTier(1);
    const k = RING1.find((x) => hexOf(s, x).feature === undefined) as string;
    setTerrain(s, k, 'flats');
    hexOf(s, k).improvement = 'landing_pad';
    const o = interceptionOdds(s, s.minute, false);
    expect(o.parts.pad).toBe(-5);
    expect(o.chance).toBe(2); // 5 - 5 = 0, floored
    const t = atTier(5).s;
    t.eden.shuttle.chaffNext = true;
    expect(interceptionOdds(t, t.minute, true).chance).toBe(35);
  });
});

describe('run orders', () => {
  it('Burn is -5, Chaff is -10 and costs the Alloys at takeoff; Chaff gives +5 to the next run', () => {
    const { s } = atTier(3);
    markSeen(s, s.minute);
    const base = interceptionOdds(s, s.minute, false).chance;
    for (const order of ['burn', 'chaff'] as RunOrder[]) {
      const t = structuredClone(s);
      t.eden.shuttle.order = order;
      expect(interceptionOdds(t, t.minute, false).chance).toBe(base + RUN_ORDERS[order].chance);
    }
    // fly the next run with Chaff
    const t = must(s, { type: 'runOrder', order: 'chaff' });
    const next = t.eden.shuttle.nextRun;
    markSeen(t, next);
    const r = simulate(t, next);
    expect(r.state.eden.shuttle.order).toBe('standard');
    expect(r.state.eden.shuttle.chaffNext).toBe(true);
    expect(interceptionOdds(r.state, r.state.minute, false).parts.chaff).toBe(5);
  });

  it('flies Standard and free when offline or when the Alloys are short', () => {
    const { s } = atTier(3);
    s.eden.shuttle.order = 'burn';
    markSeen(s, 100);
    expect(effectiveOrder(s, 100)).toBe('burn');
    expect(effectiveOrder(s, 100 + 31)).toBe('standard'); // 31 minutes since last seen
    s.resources.alloys = 10;
    expect(effectiveOrder(s, 100)).toBe('standard');
  });

  it('rejects an unknown order', () => {
    const { s } = atTier(2);
    expect(errorOf(s, { type: 'runOrder', order: 'warp' as RunOrder })).toBe(
      'colony.error.shuttle_bad_order',
    );
  });
});

describe('outcomes and upgrades', () => {
  function outcomes(s: ColonyState, n = 6000): Record<string, number> {
    const out: Record<string, number> = { clear: 0, evaded: 0, damaged: 0, shot_down: 0 };
    for (let i = 0; i < n; i++) out[rollRunDetail(s, 5000 + i * 3, false).outcome]!++;
    return out;
  }

  it('splits interceptions about 40 / 45 / 15', () => {
    const { s } = atTier(5);
    s.eden.shuttle.chaffNext = true;
    s.eden.shuttle.order = 'standard';
    const o = outcomes(s);
    const hit = o.evaded! + o.damaged! + o.shot_down!;
    expect(o.evaded! / hit).toBeGreaterThan(0.36);
    expect(o.evaded! / hit).toBeLessThan(0.44);
    expect(o.damaged! / hit).toBeGreaterThan(0.41);
    expect(o.damaged! / hit).toBeLessThan(0.49);
    expect(o.shot_down! / hit).toBeGreaterThan(0.11);
    expect(o.shot_down! / hit).toBeLessThan(0.19);
  });

  it('armor plating turns every shot down into damaged', () => {
    const { s } = atTier(5);
    s.eden.shuttle.upgrades = ['armor_plating'];
    expect(outcomes(s).shot_down).toBe(0);
  });

  it('pods move outcomes toward Evaded', () => {
    const a = atTier(5).s;
    const b = atTier(5).s;
    b.eden.shuttle.upgrades = ['countermeasure_pods'];
    expect(outcomes(b).shot_down).toBeLessThan(outcomes(a).shot_down!);
    expect(outcomes(b).damaged).toBeLessThan(outcomes(a).damaged!);
  });

  it('buys the unlocked upgrades once, and refuses the research-locked ones', () => {
    const { s } = atTier(2);
    const bought = must(s, { type: 'upgradeShuttle', upgrade: 'armor_plating' });
    expect(bought.eden.shuttle.upgrades).toEqual(['armor_plating']);
    expect(bought.resources.alloys).toBe(s.resources.alloys - 200);
    expect(errorOf(bought, { type: 'upgradeShuttle', upgrade: 'armor_plating' })).toBe(
      'colony.error.shuttle_upgrade_owned',
    );
    for (const u of SHUTTLE_UPGRADES.filter((x) => x.unlock === 'research')) {
      expect(errorOf(s, { type: 'upgradeShuttle', upgrade: u.id })).toBe(
        'colony.error.shuttle_upgrade_locked',
      );
    }
    expect(errorOf(s, { type: 'upgradeShuttle', upgrade: 'nope' as ShuttleUpgradeId })).toBe(
      'colony.error.shuttle_unknown_upgrade',
    );
  });
});

describe('a run is never fatal offline', () => {
  it('no seed or run time kills anyone when the player is away', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { s, id } = atTier(5, seed);
      s.eden.shuttle.chaffNext = true;
      settle(s, id, 6);
      const people = s.colonists.length;
      // queue everyone on Eden to ride up; the player was last here a day before every run
      s.eden.shuttle.up = s.colonists.filter((c) => c.settlementId === id).map((c) => c.id);
      s.aegis.lastSeen = 0;
      const next = s.eden.shuttle.nextRun;
      const r = simulate(s, next + 24 * 60);
      expect(r.state.colonists.length, `seed ${seed}`).toBe(people);
    }
  });

  it('a shot-down shuttle is grounded, injures those aboard, and is rebuilt for 300 alloys', () => {
    let found = false;
    for (let seed = 1; seed <= 200 && !found; seed++) {
      const { s, id } = atTier(5, seed);
      s.eden.shuttle.chaffNext = true;
      settle(s, id, 4);
      s.eden.shuttle.up = s.colonists.filter((c) => c.settlementId === id).map((c) => c.id);
      s.aegis.lastSeen = 0;
      const t0 = s.eden.shuttle.nextRun;
      let state = s;
      const r = simulate(state, t0);
      const hit = r.events.find((e) => e.type === 'shuttle_intercepted');
      if (hit?.type !== 'shuttle_intercepted' || hit.outcome !== 'shot_down') continue;
      found = true;
      state = r.state;
      expect(state.eden.shuttle.destroyed || state.eden.shuttle.readyAt > t0).toBe(true);
      expect(hit.dead).toEqual([]);
      expect(hit.injured.length).toBeGreaterThan(0);
      // Nothing is rebuilt on the player's behalf, offline or not.
      const later = simulate(
        { ...state, resources: { ...state.resources, alloys: 900 } },
        t0 + 24 * 60,
      );
      expect(later.state.eden.shuttle.destroyed).toBe(true);
      expect(later.state.resources.alloys).toBeGreaterThanOrEqual(900);
      // The Rebuild action pays 300 Alloys and the shuttle flies again 6 hours later.
      const rebuilt = applyAction(later.state, { type: 'rebuildShuttle' }, later.state.minute);
      expect(rebuilt.ok).toBe(true);
      expect(rebuilt.state.eden.shuttle.destroyed).toBe(false);
      expect(rebuilt.state.resources.alloys).toBe(later.state.resources.alloys - 300);
      expect(rebuilt.state.eden.shuttle.readyAt).toBe(later.state.minute + 360);
      expect(rebuilt.events.some((e) => e.type === 'shuttle_rebuilt')).toBe(true);
      const again = applyAction(rebuilt.state, { type: 'rebuildShuttle' }, rebuilt.state.minute);
      expect(again.ok).toBe(false);
    }
    expect(found).toBe(true);
  });
});

describe('Vigil and Covering fire (M4c)', () => {
  /** An Act II ship at tier 3, a staffed Point Defense when `pd`, the player here for every roll below. */
  function overhead(vigil: boolean, covering: boolean): ColonyState {
    const s = scenario({
      seed: 9,
      act: 2,
      tier: 3,
      vigils: vigil ? ['v1'] : [],
      chapter: 8,
      defended: covering,
    });
    s.aegis.lastSeen = 1_000_000; // here at every minute the rolls use
    if (covering) s.eden.shuttle.order = 'covering';
    return s;
  }

  it('seeded runs land within 2 points of the table for Vigil, Covering fire and both', () => {
    const cases: [boolean, boolean, number][] = [
      [false, false, 15],
      [true, false, 30],
      [false, true, 7],
      [true, true, 22],
    ];
    for (const [vigil, covering, expected] of cases) {
      const s = overhead(vigil, covering);
      expect(interceptionOdds(s, 1000, false).chance).toBe(expected);
      expect(Math.abs(hitRate(s, false) - expected), `${vigil} ${covering}`).toBeLessThanOrEqual(2);
    }
  }, 60_000);

  it('a silenced Vigil or one over another region gives nothing', () => {
    const s = overhead(true, false);
    s.vault.vigils[0]!.active = false;
    expect(interceptionOdds(s, 1000, false).parts.vigil).toBe(0);
    const t = overhead(true, false);
    t.vault.vigils[0]!.region = 'silverrun_basin';
    expect(interceptionOdds(t, 1000, false).parts.vigil).toBe(0);
  });

  it('in Act I the story opens the Vigil bonus with the Shield Array (the Act I targets hold)', () => {
    const s = scenario({ seed: 9, act: 1, tier: 1, vigils: ['v1'] });
    s.campaign.mode = 'story';
    s.campaign.unlocks = [];
    expect(interceptionOdds(s, 1000, false).parts.vigil).toBe(0);
    s.campaign.unlocks = ['shield_array'];
    expect(interceptionOdds(s, 1000, false).parts.vigil).toBe(15);
    expect(Math.abs(hitRate(s, false) - 20)).toBeLessThanOrEqual(2);
  }, 60_000);
});

const aboard = (s: ColonyState): Colonist =>
  s.colonists.find(
    (x) => x.settlementId === null && !s.eden.shuttle.down.includes(x.id),
  ) as Colonist;

describe('the swarm study and pilots (M4j)', () => {
  it('every 3 black boxes take 1 point off, up to 4, and the rolls follow within 2 points', () => {
    for (const [boxes, points] of [
      [0, 0],
      [2, 0],
      [3, 1],
      [7, 2],
      [9, 3],
      [12, 4],
      [16, 4],
    ] as const) {
      const { s } = atTier(4);
      s.kindlings = generateKindlings(s.seed, s.eden, s.minute);
      s.kindlings.wing.slice(0, boxes).forEach((k) => (k.box = true));
      const odds = interceptionOdds(s, s.minute, false);
      expect(odds.parts.swarm).toBe(-points);
      expect(odds.chance).toBe(20 - points);
      expect(Math.abs(hitRate(s, false) - odds.chance), `${boxes} boxes`).toBeLessThanOrEqual(2);
    }
  }, 60_000);

  it('a pilot at the stick takes 2, 3 or 4 points off and the rolls follow within 2 points', () => {
    for (const rating of [1, 2, 3]) {
      const { s } = atTier(5);
      s.kindlings = generateKindlings(s.seed, s.eden, s.minute);
      const c = aboard(s);
      c.kindling = { id: 'K-01', role: 'pilot', rating };
      s.eden.shuttle.pilot = c.id;
      const odds = interceptionOdds(s, s.minute, false);
      expect(odds.parts.pilot).toBe(-(rating + 1));
      expect(odds.chance).toBe(25 - (rating + 1));
      expect(Math.abs(hitRate(s, false) - odds.chance), `rating ${rating}`).toBeLessThanOrEqual(2);
    }
  }, 60_000);

  it('swarm study and pilot stack, and an absent or unfit pilot takes nothing off', () => {
    const { s } = atTier(5);
    s.kindlings = generateKindlings(s.seed, s.eden, s.minute);
    s.kindlings.wing.slice(0, 12).forEach((k) => (k.box = true));
    const c = aboard(s);
    c.kindling = { id: 'K-01', role: 'pilot', rating: 3 };
    s.eden.shuttle.pilot = c.id;
    expect(interceptionOdds(s, s.minute, false).chance).toBe(25 - 4 - 4);
    c.injuredUntil = s.minute + 100;
    expect(interceptionOdds(s, s.minute, false).chance).toBe(25 - 4);
  });
});
