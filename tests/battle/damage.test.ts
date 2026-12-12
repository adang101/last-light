import { describe, expect, it } from 'vitest';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import { calculateDamage } from '../../src/shared/battle';

const base = { crit: false, armor: 0, shield: 0 } as const;

describe('damage', () => {
  it('armor subtracts from each hit, minimum 1', () => {
    expect(calculateDamage({ ...base, type: 'kinetic', roll: 5, armor: 2 }).healthDamage).toBe(3);
    expect(calculateDamage({ ...base, type: 'kinetic', roll: 3, armor: 5 }).healthDamage).toBe(1);
    expect(calculateDamage({ ...base, type: 'kinetic', roll: 3, armor: 3 }).healthDamage).toBe(1);
  });

  it('crits deal x1.5, rounded half up, before armor', () => {
    expect(calculateDamage({ ...base, type: 'kinetic', roll: 4, crit: true }).healthDamage).toBe(6);
    expect(calculateDamage({ ...base, type: 'kinetic', roll: 3, crit: true }).healthDamage).toBe(5); // 4.5
    expect(
      calculateDamage({ ...base, type: 'kinetic', roll: 4, crit: true, armor: 2 }).healthDamage,
    ).toBe(4);
  });

  it('kinetic does half to shields (rounded half up), none to health until broken', () => {
    const r = calculateDamage({ ...base, type: 'kinetic', roll: 4, shield: 6 });
    expect(r).toMatchObject({ shieldDamage: 2, healthDamage: 0, shieldBroken: false });
    const odd = calculateDamage({ ...base, type: 'kinetic', roll: 3, shield: 6 });
    expect(odd.shieldDamage).toBe(2); // 1.5 -> 2
    const one = calculateDamage({ ...base, type: 'kinetic', roll: 1, shield: 6 });
    expect(one.shieldDamage).toBe(1); // never zero on a hit
  });

  it('kinetic overflow past a broken shield hits health at full value', () => {
    // shield 2 needs 4 raw damage; 6 raw leaves 2 for health.
    const r = calculateDamage({ ...base, type: 'kinetic', roll: 6, shield: 2 });
    expect(r).toMatchObject({ shieldDamage: 2, healthDamage: 2, shieldBroken: true });
  });

  it('energy does double to shields and 0.75x to health', () => {
    expect(calculateDamage({ ...base, type: 'energy', roll: 3, shield: 6 })).toMatchObject({
      shieldDamage: 6,
      healthDamage: 0,
      shieldBroken: true,
    });
    expect(calculateDamage({ ...base, type: 'energy', roll: 2, shield: 6 })).toMatchObject({
      shieldDamage: 4,
      shieldBroken: false,
    });
    expect(calculateDamage({ ...base, type: 'energy', roll: 4, shield: 6 })).toMatchObject({
      shieldDamage: 6,
      healthDamage: 1, // 1 raw overflow x0.75 -> 1
    });
    expect(calculateDamage({ ...base, type: 'energy', roll: 4 }).healthDamage).toBe(3);
    expect(calculateDamage({ ...base, type: 'energy', roll: 5 }).healthDamage).toBe(4); // 3.75
  });

  it('explosive: full damage to shields and health, strips 1 armor first', () => {
    const r = calculateDamage({ ...base, type: 'explosive', roll: 6, armor: 2 });
    expect(r).toMatchObject({ armorStripped: 1, healthDamage: 5 });
    expect(calculateDamage({ ...base, type: 'explosive', roll: 6, armor: 0 }).armorStripped).toBe(
      0,
    );
    expect(calculateDamage({ ...base, type: 'explosive', roll: 6, shield: 4 })).toMatchObject({
      shieldDamage: 4,
      healthDamage: 2,
    });
  });

  it('strip and drop: energy breaks the shield, kinetic finishes (engine, end to end)', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = scenario({
        soldiers: [
          { classId: 'rifleman', pos: { x: 2, y: 5 }, weaponId: 'arc_caster' },
          { classId: 'marksman', pos: { x: 3, y: 5 } },
        ],
        enemies: [{ defId: 'warden', pos: { x: 6, y: 5 }, active: false }],
        seed,
      });
      unit(s, 'e1').defense = -100;
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      const shot = eventsOfType(r.events, 'shot')[0]!;
      if (!shot.hit) continue;
      const w = unit(r.state, 'e1');
      expect(shot.shieldDamage).toBeGreaterThan(0);
      expect(w.shield).toBe(6 - shot.shieldDamage);
      expect(w.hp + shot.healthDamage).toBe(8);
      return;
    }
    throw new Error('no hit');
  });

  it('shield recharges 3 per turn if the unit was not hit', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'warden', pos: { x: 6, y: 5 }, active: false }],
    });
    unit(s, 'e1').shield = 1;
    const r1 = act(s, { type: 'endTurn' });
    expect(unit(r1.state, 'e1').shield).toBe(4);
    expect(eventsOfType(r1.events, 'shield_recharged')[0]).toMatchObject({ amount: 3 });
    const r2 = act(r1.state, { type: 'endTurn' });
    expect(unit(r2.state, 'e1').shield).toBe(6); // capped at max
  });

  it('a unit that was hit does not recharge that turn; a broken shield stays down 2 turns', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = scenario({
        soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 }, weaponId: 'arc_caster' }],
        enemies: [{ defId: 'warden', pos: { x: 5, y: 5 }, active: false }],
        seed,
      });
      const w0 = unit(s, 'e1');
      w0.defense = -100;
      w0.shield = 3; // one energy hit (3-5 x2) breaks it
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (!eventsOfType(r.events, 'shot')[0]!.hit) continue;
      expect(eventsOfType(r.events, 'shield_broken')).toHaveLength(1);
      expect(unit(r.state, 'e1').shield).toBe(0);
      const t1 = act(r.state, { type: 'endTurn' });
      expect(unit(t1.state, 'e1').shield).toBe(0); // hit this round, still broken
      const t2 = act(t1.state, { type: 'endTurn' });
      expect(unit(t2.state, 'e1').shield).toBe(0); // broken for a 2nd round
      const t3 = act(t2.state, { type: 'endTurn' });
      expect(unit(t3.state, 'e1').shield).toBe(3); // recharging again
      return;
    }
    throw new Error('no hit');
  });

  it('explosive shots ignore cover, destroy it, and strip armor', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = scenario({
        rows: rowsWith({ '5,5': 'F' }),
        soldiers: [{ classId: 'heavy', pos: { x: 2, y: 5 }, weaponId: 'rl3' }],
        enemies: [{ defId: 'skitter', pos: { x: 6, y: 5 }, active: false }],
        seed,
      });
      const e = unit(s, 'e1');
      e.defense = -100;
      e.armor = 2;
      const p = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      const shot = eventsOfType(p.events, 'shot')[0]!;
      expect(shot.hitChance).toBe(95); // full cover ignored
      expect(eventsOfType(p.events, 'cover_destroyed')[0]!.tiles).toEqual([{ x: 5, y: 5 }]);
      expect(p.state.grid.tiles[5]![5]).toBe('open');
      if (!shot.hit) continue;
      expect(unit(p.state, 'e1').armor).toBe(1);
      expect(shot.armorStripped).toBe(1);
      return;
    }
    throw new Error('no hit');
  });
});
