/** M4b: the counterattack forces follow the bible's escalation table, tier by tier. */
import { describe, expect, it } from 'vitest';
import { ATTACK_FORCE, DEFENSE_XP } from '../../src/data/aegis/balance';
import { ENEMY_VALUE } from '../../src/data/missions/garrison';
import { ENEMY_STATS } from '../../src/shared/battle';
import { battleSquad } from '../../src/shared/missions/battle';
import { rec, soldierColony } from '../soldiers/helpers';
import { attackPods, attackUnits } from '../../src/shared/aegis';

const units = (tier: number) => attackPods(tier).flat();
const has = (tier: number, id: string) => units(tier).includes(id);

describe('counterattack forces by Alert tier', () => {
  it('tier 1: one pod of Motes and a Picket', () => {
    expect(attackPods(1)).toEqual([['mote', 'mote', 'skitter']]);
  });

  it('tier 2: Lancers and Skiffs join the counterattacks', () => {
    expect(has(2, 'sentry')).toBe(true);
    expect(has(2, 'skiff')).toBe(true);
    expect(has(1, 'sentry')).toBe(false);
    expect(attackPods(2)).toHaveLength(2);
  });

  it('tier 3: a Bulwark appears; no Breaker and no Castellan yet', () => {
    expect(has(3, 'colossus')).toBe(true);
    expect(has(3, 'walker')).toBe(false);
    expect(has(3, 'hierarch')).toBe(false);
  });

  it('tier 3: the Bulwarks are a pair in one pod', () => {
    const pod = attackPods(3).find((p) => p.includes('colossus'))!;
    expect(pod.filter((u) => u === 'colossus')).toHaveLength(2);
  });

  it('tier 4: Breakers join and a Castellan commands', () => {
    expect(has(4, 'walker')).toBe(true);
    expect(has(4, 'hierarch')).toBe(true);
  });

  it('tier 5: the full assault group, strictly the biggest', () => {
    for (const id of ['mote', 'colossus', 'walker', 'hierarch']) expect(has(5, id)).toBe(true);
    for (let t = 2; t <= 5; t++)
      expect(attackUnits(attackPods(t))).toBeGreaterThan(attackUnits(attackPods(t - 1)) - 1);
    expect(attackUnits(attackPods(5))).toBeGreaterThan(attackUnits(attackPods(4)));
  });

  it('every unit of every force has battle stats and a garrison value, and tiers clamp at 1 and 5', () => {
    for (const force of ATTACK_FORCE) {
      for (const pod of force) {
        for (const id of pod) {
          expect(ENEMY_STATS[id], id).toBeDefined();
          expect(ENEMY_VALUE[id], id).toBeGreaterThan(0);
        }
      }
    }
    expect(attackPods(0)).toEqual(attackPods(1));
    expect(attackPods(9)).toEqual(attackPods(5));
  });

  it('a defense pays 50 XP', () => {
    expect(DEFENSE_XP).toBe(50);
  });
});

describe('a defense squad carries the same gear and picks as a mission squad', () => {
  it('battleSquad passes picks, weapon, attachments and utility', () => {
    const { s, ids } = soldierColony();
    const r = rec(s, ids[0]!);
    r.picks = { private: 'run_and_gun' };
    r.weaponId = 'br9';
    r.attachments = ['scope'];
    r.utility = 'plating';
    expect(battleSquad(s, [ids[0]!])[0]).toMatchObject({
      picks: { private: 'run_and_gun' },
      weaponId: 'br9',
      attachments: ['scope'],
      utility: 'plating',
    });
  });
});
