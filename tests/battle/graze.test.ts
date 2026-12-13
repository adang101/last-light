import { describe, expect, it } from 'vitest';
import {
  GRAZE_BAND,
  OVERWATCH_AIM_PENALTY,
  calculateDamage,
  computeShot,
  previewShot,
} from '../../src/shared/battle';
import type { ShotEvent } from '../../src/shared/battle';
import { act, eventsOfType, scenario, unit } from './helpers';

/** Rifleman at aim 70 shooting a skitter (defense 5) from 3 tiles: a clean 65% shot. */
function duel(seed: number) {
  const s = scenario({
    seed,
    soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
    enemies: [{ defId: 'skitter', pos: { x: 5, y: 5 } }],
  });
  unit(s, 's1').aim = 70;
  return s;
}

describe('graze (bible: a miss by 10 or less deals half damage, never crits)', () => {
  it('the preview shows the graze band above the hit chance', () => {
    const p = previewShot(duel(1), 's1', 'e1')!;
    expect(p.hit).toBe(65);
    expect(p.graze).toBe(GRAZE_BAND);
    const sure = duel(1);
    unit(sure, 's1').aim = 200;
    expect(previewShot(sure, 's1', 'e1')!.graze).toBe(5); // hit capped at 95: rolls 96..100
  });

  it('every shot is one of hit, crit, graze or miss, matching its roll', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const shot = eventsOfType(
        act(duel(seed), { type: 'shoot', unitId: 's1', targetId: 'e1' }).events,
        'shot',
      )[0] as ShotEvent;
      seen.add(shot.result);
      if (shot.roll <= 65) expect(['hit', 'crit']).toContain(shot.result);
      else if (shot.roll <= 75) expect(shot.result).toBe('graze');
      else expect(shot.result).toBe('miss');
      expect(shot.hit).toBe(shot.result === 'hit' || shot.result === 'crit');
      expect(shot.graze).toBe(shot.result === 'graze');
      expect(shot.crit).toBe(shot.result === 'crit');
      if (shot.result === 'graze') {
        expect(shot.damage).toBeGreaterThanOrEqual(1);
        // CR-7 rolls 3-5: half rounded down, armor 0 on a skitter.
        expect(shot.damage).toBeLessThanOrEqual(2);
      }
      if (shot.result === 'miss') expect(shot.damage).toBe(0);
    }
    expect([...seen].sort()).toEqual(['crit', 'graze', 'hit', 'miss']);
  });

  it('half damage rounds down with a minimum of 1, and never crits', () => {
    const dmg = (roll: number, graze: boolean, armor = 0) =>
      calculateDamage({ roll, crit: false, graze, type: 'kinetic', armor, shield: 0 }).healthDamage;
    expect(dmg(5, true)).toBe(2);
    expect(dmg(4, true)).toBe(2);
    expect(dmg(3, true)).toBe(1);
    expect(dmg(1, true)).toBe(1);
    expect(dmg(5, true, 3)).toBe(1); // armor still applies after the halving
    expect(dmg(5, false)).toBe(5);
  });

  it('a graze counts as a miss for Grit', () => {
    let checked = 0;
    for (let seed = 1; seed <= 300 && checked < 5; seed++) {
      const r = act(duel(seed), { type: 'shoot', unitId: 's1', targetId: 'e1' });
      const shot = eventsOfType(r.events, 'shot')[0] as ShotEvent;
      if (shot.result !== 'graze') continue;
      checked++;
      expect(unit(r.state, 's1').grit).toBe(true);
      expect(eventsOfType(r.events, 'grit_gained')).toHaveLength(1);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('overwatch reaction shots (bible: -15 aim, no crits)', () => {
  it('the preview applies the penalty and zeroes the crit chance', () => {
    const s = duel(1);
    const open = previewShot(s, 's1', 'e1')!;
    const ow = computeShot(s, unit(s, 's1'), unit(s, 'e1'), unit(s, 's1').pos, true);
    expect(ow.hit).toBe(open.hit + OVERWATCH_AIM_PENALTY);
    expect(ow.breakdown.find((m) => m.key === 'battle.mod.overwatch')?.value).toBe(
      OVERWATCH_AIM_PENALTY,
    );
    expect(ow.crit).toBe(0);
  });

  it('overwatch shots never crit (soldier reaction shot)', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const s = scenario({
        seed,
        soldiers: [{ classId: 'marksman', pos: { x: 5, y: 9 } }],
        enemies: [{ defId: 'mote', pos: { x: 5, y: 0 } }],
      });
      unit(s, 's1').crit = 100;
      const r = act(act(s, { type: 'overwatch', unitId: 's1' }).state, { type: 'endTurn' });
      for (const e of eventsOfType(r.events, 'shot').filter((x) => x.overwatch)) {
        expect(e.critChance).toBe(0);
        expect(e.crit).toBe(false);
      }
    }
  });
});
