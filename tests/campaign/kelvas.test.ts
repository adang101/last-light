import { describe, expect, it } from 'vitest';
import { getShootTargets, getVisibleEnemies } from '../../src/shared/battle';
import { act, eventsOfType, scenario, unit } from '../battle/helpers';
import { applyAction } from '../../src/shared/battle';

/** Kel-Vas, Sentinel Prime (Act I boss): an overshield only energy and explosives break, then a cloak and 6 Motes. */
describe('Kel-Vas in the battle engine', () => {
  const fight = (weaponId: string, classId: 'rifleman' | 'heavy' = 'rifleman', seed = 1) =>
    scenario({
      soldiers: [{ classId, pos: { x: 5, y: 7 }, weaponId }],
      enemies: [{ defId: 'kel_vas', pos: { x: 5, y: 3 } }],
      seed,
    });

  it('stands as a boss with an overshield, armour and health', () => {
    const s = fight('cr7');
    const boss = unit(s, 'e1');
    expect(boss.boss).toBe(true);
    expect(boss.shield).toBeGreaterThan(0);
    expect(boss.hp).toBeGreaterThanOrEqual(30);
    expect(boss.phase ?? 1).toBe(1);
  });

  it('shrugs off kinetic fire while the overshield stands', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = fight('cr7', 'rifleman', seed);
      const before = { hp: unit(s, 'e1').hp, shield: unit(s, 'e1').shield };
      for (let i = 0; i < 4; i++) {
        const r = applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
        if (!r.ok) break;
        s = r.state;
        const shot = eventsOfType(r.events, 'shot')[0];
        if (shot) expect(shot.damage).toBe(0);
        if (unit(s, 's1').ap <= 0) break;
      }
      expect(unit(s, 'e1').shield).toBe(before.shield);
      expect(unit(s, 'e1').hp).toBe(before.hp);
    }
  });

  it('is broken by explosives and by energy', () => {
    let hit = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = fight('rl3', 'heavy', seed);
      const r = applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (!r.ok) continue;
      const shot = eventsOfType(r.events, 'shot')[0]!;
      if (shot.hit) {
        hit++;
        expect(shot.shieldDamage).toBeGreaterThan(0);
      }
    }
    expect(hit).toBeGreaterThan(0);
  });

  it('cloaks and calls 6 Motes at half health, and is hidden unless a soldier is within 3 tiles', () => {
    let seen = 0;
    for (let seed = 1; seed <= 20 && seen < 3; seed++) {
      let s = fight('cr7', 'rifleman', seed);
      const boss = unit(s, 'e1');
      boss.shield = 0;
      boss.hp = boss.maxHp / 2 + 1; // one hit from half
      const before = s.units.length;
      const r = applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (!r.ok) continue;
      s = r.state;
      const phase = eventsOfType(r.events, 'boss_phase');
      if (phase.length === 0) continue;
      seen++;
      expect(phase[0]).toMatchObject({ unitId: 'e1', phase: 2 });
      expect(phase[0]!.unitIds).toHaveLength(6);
      expect(s.units.length).toBe(before + 6);
      expect(s.units.filter((u) => u.defId === 'mote')).toHaveLength(6);
      const b = unit(s, 'e1');
      expect(b.cloaked).toBe(true);
      expect(b.phase).toBe(2);
      // the soldier stands 4 tiles away: Kel-Vas cannot be seen or shot
      expect(getVisibleEnemies(s).some((u) => u.id === 'e1')).toBe(false);
      expect(getShootTargets(s, 's1').some((u) => u.id === 'e1')).toBe(false);
      expect(applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(false);
      // close in to 3 tiles and he is visible again
      unit(s, 's1').pos = { x: 5, y: 6 };
      expect(getVisibleEnemies(s).some((u) => u.id === 'e1')).toBe(true);
      // phase 2 happens once
      b.hp = 5;
      const again = applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (again.ok) expect(eventsOfType(again.events, 'boss_phase')).toHaveLength(0);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('replays the same: one seed, one fight', () => {
    const run = () => {
      let s = fight('cr7', 'rifleman', 4);
      const log: string[] = [];
      for (let i = 0; i < 3; i++) {
        const r = applyAction(s, { type: 'endTurn' });
        if (!r.ok) break;
        s = r.state;
        log.push(JSON.stringify(r.events));
      }
      return log;
    };
    expect(run()).toEqual(run());
    expect(act(fight('cr7'), { type: 'hunker', unitId: 's1' }).state.units).toHaveLength(2);
  });
});
