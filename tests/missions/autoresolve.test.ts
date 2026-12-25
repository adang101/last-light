/**
 * The M3c odds gate (bible: "Auto-resolve and manual play", expected bands): each case is rolled many thousand
 * times from seeded generators and its success rate (clean, success and hard together) must land within 3 points
 * of the bible's target.
 */
import { MODIFIERS_FOR } from '../../src/data/missions/modifiers';
import { describe, expect, it } from 'vitest';
import {
  AUTO_RESOLVE_DEATHS,
  CASUALTIES,
  CHANCE_MAX,
  CHANCE_MIN,
} from '../../src/data/missions/balance';
import {
  casualtyRisk,
  classifyRoll,
  isSuccess,
  missionOdds,
  rollMission,
} from '../../src/shared/missions';
import type { OddsInput } from '../../src/shared/missions';
import type { MissionOutcome } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { MISSION_XP } from '../../src/data/missions/balance';
import { oddsFor } from '../../src/shared/missions/plan';
import { baseWithSquad, target } from './helpers';
import { soldierStrength } from '../../src/shared/missions/squad';

const ROLLS = 20_000;

/** Squad strength S and garrison G that give margin M exactly (G = 100). */
const at = (margin: number, rest: Partial<OddsInput>): OddsInput => ({
  strength: margin * 100,
  garrison: 100,
  intel: 'none',
  doctrine: 'standard',
  alertTier: 1,
  ...rest,
});

function successRate(input: OddsInput, deaths = false): number {
  const odds = missionOdds(input);
  let wins = 0;
  for (let seed = 1; seed <= ROLLS; seed++) {
    const r = rollMission(odds, [{ id: 'a', armorMark: 1 }], false, new Rng(seed), deaths);
    if (isSuccess(r.outcome)) wins++;
  }
  return (100 * wins) / ROLLS;
}

describe('the odds formula', () => {
  it('is 50% + 100 x (M - 1), plus intel, doctrine and minus 5% per Alert tier above 1', () => {
    expect(missionOdds(at(1, {})).chance).toBe(50);
    expect(missionOdds(at(1.1, {})).chance).toBe(60);
    expect(missionOdds(at(0.9, {})).chance).toBe(40);
    expect(missionOdds(at(1, { intel: 'partial' })).chance).toBe(60);
    expect(missionOdds(at(1, { intel: 'full' })).chance).toBe(70);
    expect(missionOdds(at(1, { doctrine: 'cautious' })).chance).toBe(60);
    expect(missionOdds(at(1, { doctrine: 'aggressive' })).chance).toBe(45);
    expect(missionOdds(at(1, { alertTier: 2 })).chance).toBe(45);
    expect(missionOdds(at(1, { alertTier: 5 })).chance).toBe(30);
    expect(missionOdds(at(1, { intel: 'full' })).parts).toEqual({
      base: 50,
      intel: 20,
      doctrine: 0,
      alert: 0,
    });
  });

  it('is kept between 5% and 95%', () => {
    expect(missionOdds(at(5, { intel: 'full' })).chance).toBe(CHANCE_MAX);
    expect(missionOdds(at(0, {})).chance).toBe(CHANCE_MIN);
    expect(missionOdds(at(0.2, { alertTier: 5 })).chance).toBe(5);
    expect(CHANCE_MIN).toBe(5);
    expect(CHANCE_MAX).toBe(95);
  });

  it('a garrison of nothing is a walkover, not a division by zero', () => {
    const odds = missionOdds({ ...at(1, {}), garrison: 0 });
    expect(Number.isFinite(odds.margin)).toBe(true);
    expect(odds.chance).toBe(95);
  });
});

describe('expected bands over many thousand seeded rolls', () => {
  const cases: [string, OddsInput, number][] = [
    ['M 1.0, no intel, Standard, Alert 1', at(1, {}), 50],
    ['M 1.0, full intel', at(1, { intel: 'full' }), 70],
    ['M 0.8, partial intel, Cautious', at(0.8, { intel: 'partial', doctrine: 'cautious' }), 50],
    ['M 1.3, full intel, Alert 2 (capped)', at(1.3, { intel: 'full', alertTier: 2 }), 95],
    ['M 0.6, no intel, Alert 3 (floor)', at(0.6, { alertTier: 3 }), 5],
  ];
  for (const [name, input, target] of cases) {
    it(`${name}: ${target}% (within 3 points)`, () => {
      expect(missionOdds(input).chance).toBe(target);
      expect(Math.abs(successRate(input) - target)).toBeLessThanOrEqual(3);
    });
  }

  it('the success rate stays within 3 points of P for every chance from 5 to 95', () => {
    for (let chance = 5; chance <= 95; chance += 5) {
      const input = at(1 + (chance - 50) / 100, {});
      expect(missionOdds(input).chance).toBe(chance);
      expect(Math.abs(successRate(input) - chance), `P ${chance}`).toBeLessThanOrEqual(3);
    }
  });

  it('full intel is worth about +20 points and partial about +10 against none', () => {
    const none = successRate(at(1, {}));
    expect(successRate(at(1, { intel: 'partial' })) - none).toBeGreaterThan(7);
    expect(successRate(at(1, { intel: 'partial' })) - none).toBeLessThan(13);
    expect(successRate(at(1, { intel: 'full' })) - none).toBeGreaterThan(17);
    expect(successRate(at(1, { intel: 'full' })) - none).toBeLessThan(23);
  });
});

describe('outcome grades', () => {
  it('grade a roll by how far under or over the chance it fell', () => {
    // P = 60
    expect(classifyRoll(1, 60)).toBe('clean'); // 59 under
    expect(classifyRoll(20, 60)).toBe('clean'); // 40 under
    expect(classifyRoll(21, 60)).toBe('success'); // 39 under
    expect(classifyRoll(40, 60)).toBe('success'); // 20 under
    expect(classifyRoll(41, 60)).toBe('hard'); // 19 under
    expect(classifyRoll(60, 60)).toBe('hard'); // 0 under
    expect(classifyRoll(61, 60)).toBe('partial'); // 1 over
    expect(classifyRoll(75, 60)).toBe('partial'); // 15 over
    expect(classifyRoll(76, 60)).toBe('failure'); // 16 over
    expect(classifyRoll(100, 60)).toBe('failure');
  });

  it('shares at P = 50 are 10 / 20 / 20 / 15 / 35 percent', () => {
    const odds = missionOdds(at(1, {}));
    const count: Record<MissionOutcome, number> = {
      clean: 0,
      success: 0,
      hard: 0,
      partial: 0,
      failure: 0,
    };
    for (let seed = 1; seed <= ROLLS; seed++) {
      count[rollMission(odds, [], false, new Rng(seed), false).outcome]++;
    }
    const share = (o: MissionOutcome) => (100 * count[o]) / ROLLS;
    expect(Math.abs(share('clean') - 10)).toBeLessThan(2);
    expect(Math.abs(share('success') - 20)).toBeLessThan(2);
    expect(Math.abs(share('hard') - 20)).toBeLessThan(2);
    expect(Math.abs(share('partial') - 15)).toBeLessThan(2);
    expect(Math.abs(share('failure') - 35)).toBeLessThan(2);
  });
});

describe('casualties', () => {
  it('follow the table; a Medic halves the death chance and each armor mark lowers it by 1 point', () => {
    expect(casualtyRisk('clean', false, 1)).toEqual({ injury: 0, death: 0 });
    expect(casualtyRisk('success', false, 1)).toEqual({ injury: 15, death: 0 });
    expect(casualtyRisk('hard', false, 0)).toEqual({ injury: 35, death: 5 });
    expect(casualtyRisk('hard', true, 0)).toEqual({ injury: 35, death: 2.5 });
    expect(casualtyRisk('hard', false, 2).death).toBe(3);
    expect(casualtyRisk('hard', true, 5).death).toBe(0);
    expect(casualtyRisk('partial', false, 0)).toEqual({ injury: 40, death: 5 });
    expect(casualtyRisk('failure', false, 0)).toEqual({ injury: 50, death: 12 });
    expect(CASUALTIES.failure.death).toBe(12);
  });

  const trial = (outcomeChance: number, armor: number, medic: boolean, deaths: boolean) => {
    // A low chance, counting only the rolls that came out as failures.
    const odds = missionOdds(at(0.4 + (outcomeChance - 5) / 100, {}));
    let injured = 0;
    let dead = 0;
    let n = 0;
    for (let seed = 1; seed <= 40_000; seed++) {
      const r = rollMission(odds, [{ id: 'a', armorMark: armor }], medic, new Rng(seed), deaths);
      if (r.outcome !== 'failure') continue;
      n++;
      injured += r.injured.length;
      dead += r.dead.length;
    }
    return { n, injured: (100 * injured) / n, dead: (100 * dead) / n };
  };

  it('a failed mission wounds half the squad and kills 12% when deaths are on (armor 0, no Medic)', () => {
    const t = trial(5, 0, false, true);
    expect(Math.abs(t.dead - 12)).toBeLessThan(1.5);
    expect(Math.abs(t.injured - 50)).toBeLessThan(2);
  });

  it('with deaths off the same draws injure instead: injury plus death share, nobody dies', () => {
    expect(AUTO_RESOLVE_DEATHS).toBe(false);
    const off = trial(5, 0, false, false);
    expect(off.dead).toBe(0);
    expect(Math.abs(off.injured - 62)).toBeLessThan(2);
  });

  it('the roll and the draws are the same whether deaths are on or off', () => {
    const odds = missionOdds(at(0.5, {}));
    const squad = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, armorMark: 1 }));
    for (let seed = 1; seed <= 500; seed++) {
      const on = rollMission(odds, squad, false, new Rng(seed), true);
      const off = rollMission(odds, squad, false, new Rng(seed), false);
      expect(off.roll).toBe(on.roll);
      expect(off.outcome).toBe(on.outcome);
      expect([...off.injured].sort()).toEqual([...on.injured, ...on.dead].sort());
      expect(off.dead).toEqual([]);
    }
  });

  it('a Medic and armor lower the deaths', () => {
    const base = trial(5, 0, false, true).dead;
    expect(trial(5, 0, true, true).dead).toBeLessThan(base - 2);
    expect(trial(5, 5, false, true).dead).toBeLessThan(base - 2);
  });
});

describe('the bands still hold with gear marks (M4b)', () => {
  const MK3 = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    armorMark: 3,
    classId: 'rifleman' as const,
  }));

  it('marks change the squad, not the formula: at margin 1 a Mk III squad still succeeds about half the time', () => {
    const odds = missionOdds(at(1, {}));
    let wins = 0;
    for (let seed = 1; seed <= ROLLS; seed++) {
      const r = rollMission(odds, MK3, false, new Rng(seed), false);
      if (isSuccess(r.outcome)) wins++;
    }
    expect(Math.abs((100 * wins) / ROLLS - 50)).toBeLessThan(3);
  });

  it('each mark adds 8 strength to the squad (weapon and armor), a Mk III squad stays inside the 5 to 95 clamp, and nobody dies offline', () => {
    const base = {
      classId: 'rifleman' as const,
      rank: 'private' as const,
      xp: 0,
      kills: 0,
      active: true,
      missionId: null,
      woundedUntil: 0,
    };
    const mk = (m: number) => soldierStrength({ ...base, weaponMark: m, armorMark: m }, 0);
    expect(mk(2) - mk(1)).toBe(16);
    expect(mk(3) - mk(1)).toBe(32);
    const odds = missionOdds({
      strength: 4 * mk(3),
      garrison: 220,
      intel: 'full',
      doctrine: 'standard',
      alertTier: 1,
    });
    expect(odds.chance).toBeGreaterThanOrEqual(5);
    expect(odds.chance).toBeLessThanOrEqual(95);
    for (let seed = 1; seed <= 500; seed++) {
      expect(
        rollMission(missionOdds(at(0.4, {})), MK3, false, new Rng(seed), AUTO_RESOLVE_DEATHS).dead,
      ).toEqual([]);
    }
  });
});

describe('Kindling recovery (M4j) uses the same bands', () => {
  it('rolls within 3 points of its chance at Alert 1 to 3, and pays 40 Mission XP', () => {
    for (const tier of [1, 2, 3]) {
      const { s: base, ids } = baseWithSquad(1);
      base.aegis.tier = tier;
      const hex = '0,-3';
      const odds = oddsFor(
        base,
        { kind: 'recovery', hex, soldierIds: ids, supportId: null, doctrine: 'standard' },
        'none',
        base.minute,
      );
      expect(odds.chance).toBeGreaterThanOrEqual(CHANCE_MIN);
      expect(odds.chance).toBeLessThanOrEqual(CHANCE_MAX);
      const input = { ...at(odds.margin, {}), alertTier: tier };
      const rate = successRate({ ...input, strength: odds.strength, garrison: odds.garrison });
      expect(Math.abs(rate - odds.chance), `tier ${tier}`).toBeLessThanOrEqual(3);
    }
    expect(MISSION_XP.recovery).toBe(40);
  });

  it('is easier than an eliminate on the same ground (scavengers, never a heavy)', () => {
    const { s, ids } = baseWithSquad(1);
    const a = oddsFor(
      s,
      { kind: 'recovery', hex: '0,-3', soldierIds: ids, supportId: null, doctrine: 'standard' },
      'none',
      s.minute,
    );
    const b = oddsFor(
      s,
      { kind: 'assault', hex: '0,-3', soldierIds: ids, supportId: null, doctrine: 'standard' },
      'none',
      s.minute,
    );
    expect(a.garrison).toBeLessThan(b.garrison);
  });
});

describe('the bands hold with modifiers and support (M4e)', () => {
  it('a modifier or a support call moves the chance by exactly its points, and the rate follows', () => {
    // Elite presence (+25% garrison) at M 1.25 is M 1.0; an orbital strike and Cinder reinforcements add 10 each.
    const elite = missionOdds(at(1.25 / 1.25, {}));
    expect(elite.chance).toBe(50);
    const struck = missionOdds({ ...at(1, {}), bonus: 10 });
    const both = missionOdds({ ...at(1, {}), bonus: 20 });
    expect(struck.chance).toBe(60);
    expect(both.chance).toBe(70);
    const target = (chance: number) => chance;
    for (const [input, expected] of [
      [{ ...at(1, {}), bonus: 10 }, 60],
      [{ ...at(1, {}), bonus: 20 }, 70],
      [{ ...at(1, { intel: 'partial' }), bonus: -5 }, 55], // Timed
      [{ ...at(1, {}), bonus: 10 + 5 }, 65], // a strike and the leader's Dig in
    ] as [OddsInput, number][]) {
      expect(Math.abs(successRate(input) - target(expected))).toBeLessThanOrEqual(3);
    }
  });

  it('a squad with a support unit and a modifier still lands in the bands the formula gives', () => {
    const { s, ids } = baseWithSquad(1);
    const hex = '2,0';
    const base = {
      kind: 'gather',
      hex,
      soldierIds: ids.slice(0, 3),
      supportId: null,
      doctrine: 'standard',
    } as const;
    const plain = oddsFor(s, base, 'none', 0);
    const withBulldog = oddsFor(s, { ...base, supportId: 'bulldog' }, 'none', 0);
    expect(withBulldog.strength - plain.strength).toBe(30);
    expect(withBulldog.chance).toBeGreaterThanOrEqual(plain.chance);
    const elite = oddsFor(s, { ...base, modifiers: ['elite', 'night'] }, 'none', 0);
    expect(elite.garrison).toBeCloseTo(plain.garrison * 1.35, 5);
    expect(elite.chance).toBeLessThanOrEqual(plain.chance);
    // and the clamps hold with everything stacked
    const stacked = oddsFor(
      s,
      { ...base, supportId: 'bulldog', support: { orbital: true, reinforce: ['x'] } },
      'none',
      0,
    );
    expect(stacked.chance).toBeLessThanOrEqual(CHANCE_MAX);
    expect(stacked.chance).toBeGreaterThanOrEqual(CHANCE_MIN);
  });
});

describe('hard missions with real modifiers and support (M4e)', () => {
  /** A five of this rank and gear at Alert 2: the squad each hard target is a real fight for. */
  function squadOf(rank: 'corporal' | 'sergeant', mark: 1 | 2) {
    const { s, ids } = baseWithSquad(1);
    s.aegis.act = 2;
    s.aegis.tier = 2;
    for (const id of ids) {
      const rec = s.colonists.find((c) => c.id === id)!.soldier!;
      rec.rank = rank;
      rec.weaponMark = mark;
      rec.armorMark = mark;
    }
    return { s, ids };
  }

  it('no modifier or pair of them, with any support, sits the chance on a flat cap', () => {
    for (const [kind, feature, rank, mark] of [
      ['assault', 'stronghold', 'sergeant', 2],
      ['sabotage', 'foundry', 'corporal', 1],
    ] as const) {
      const { s, ids } = squadOf(rank, mark);
      const hex = target(s, 2, 0, 'canyon', feature);
      const pool = MODIFIERS_FOR[kind];
      const sets = [
        ...pool.map((a) => [a]),
        ...pool.flatMap((a, i) => pool.slice(i + 1).map((b) => [a, b])),
      ];
      const chances = new Set<number>();
      for (const modifiers of sets) {
        for (const support of [{}, { orbital: true }, { orbital: true, reinforce: ['x'] }]) {
          for (const supportId of [null, 'bulldog']) {
            const odds = oddsFor(
              s,
              { kind, hex, soldierIds: ids, supportId, doctrine: 'standard', modifiers, support },
              'partial',
              0,
            );
            const what = `${kind} ${modifiers.join('+')} ${JSON.stringify(support)} ${supportId}`;
            expect(odds.chance, what).toBeGreaterThan(CHANCE_MIN);
            expect(odds.chance, what).toBeLessThan(CHANCE_MAX);
            chances.add(odds.chance);
          }
        }
      }
      expect(chances.size).toBeGreaterThan(10);
    }
  });
});
