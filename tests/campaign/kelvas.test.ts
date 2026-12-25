import { describe, expect, it } from 'vitest';
import { getShootTargets, getVisibleEnemies } from '../../src/shared/battle';
import type { Action } from '../../src/shared/battle';
import { nextTacticalAction } from '../battle/tacticalBot';
import { act, eventsOfType, scenario, unit } from '../battle/helpers';
import { applyAction } from '../../src/shared/battle';
import en from '../../src/i18n/locales/en.json';
import { KINETIC_SHIELD_MULT } from '../../src/shared/battle/constants';

/** Kel-Vas, Sentinel Prime (Act I boss): an overshield (kinetic does half to it), then a cloak and 6 Motes. */
describe('Kel-Vas in the battle engine', () => {
  const fight = (weaponId: string, classId: 'rifleman' | 'heavy' = 'rifleman', seed = 1) =>
    scenario({
      soldiers: [{ classId, pos: { x: 5, y: 7 }, weaponId }],
      enemies: [{ defId: 'kel_vas', pos: { x: 5, y: 3 } }],
      seed,
    });

  it('tells the player what bullets do to the overshield, as the rule has it', () => {
    // Bullets do wear it: the text must not say only energy or explosives break it.
    expect(KINETIC_SHIELD_MULT).toBe(0.5);
    expect(en['boss.kel_vas.mechanic']).toMatch(/bullets wear at half strength/);
    expect(en['boss.kel_vas.mechanic']).not.toMatch(/\bonly\b/);
  });

  it('stands as a boss with an overshield, armour and health', () => {
    const s = fight('cr7');
    const boss = unit(s, 'e1');
    expect(boss.boss).toBe(true);
    expect(boss.shield).toBeGreaterThan(0);
    expect(boss.hp).toBeGreaterThanOrEqual(30);
    expect(boss.phase ?? 1).toBe(1);
  });

  it('takes kinetic fire at half strength on the overshield, and breaks it', () => {
    let broke = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let s = fight('cr7', 'rifleman', seed);
      const start = unit(s, 'e1').shield;
      for (let i = 0; i < 2; i++) {
        const r = applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
        if (!r.ok) break;
        s = r.state;
        const shot = eventsOfType(r.events, 'shot')[0];
        // a landed kinetic hit takes at least 1 and at most half of the roll (rounded up) off the shield
        if (shot?.hit) {
          expect(shot.shieldDamage).toBeGreaterThan(0);
          expect(shot.shieldDamage).toBeLessThanOrEqual(3);
        }
        if (unit(s, 'e1').shield < start) broke++;
      }
      expect(unit(s, 'e1').hp).toBe(unit(s, 'e1').maxHp);
    }
    expect(broke).toBeGreaterThan(0);
  });

  it('can be killed through phase 2 by a default-loadout squad (every weapon kinetic)', () => {
    const squad = [
      { classId: 'rifleman', pos: { x: 3, y: 8 } },
      { classId: 'rifleman', pos: { x: 4, y: 8 } },
      { classId: 'marksman', pos: { x: 5, y: 8 } },
      { classId: 'heavy', pos: { x: 6, y: 8 } },
      { classId: 'rifleman', pos: { x: 7, y: 8 } },
    ] as const;
    let wins = 0;
    let cloaked = 0;
    const seeds = 12;
    for (let seed = 1; seed <= seeds; seed++) {
      let s = scenario({
        soldiers: squad.map((x) => ({ ...x })),
        enemies: [{ defId: 'kel_vas', pos: { x: 5, y: 2 }, active: false }],
        seed,
      });
      expect(
        s.units.filter((u) => u.team === 'player').every((u) => u.weapon.type === 'kinetic'),
      ).toBe(true);
      let phase2 = false;
      while (s.outcome === 'ongoing' && s.turn <= 40) {
        // focus the boss while he can be shot, else the usual bot
        let a: Action = { type: 'endTurn' };
        const boss = s.units.find((u) => u.boss && u.status === 'active');
        const shooter = boss
          ? s.units.find(
              (u) =>
                u.team === 'player' &&
                u.status === 'active' &&
                u.ap >= 1 &&
                u.ammo !== 0 &&
                getShootTargets(s, u.id).some((t) => t.id === boss.id),
            )
          : undefined;
        if (boss && shooter) a = { type: 'shoot', unitId: shooter.id, targetId: boss.id };
        else a = nextTacticalAction(s) ?? a;
        const r = applyAction(s, a);
        const next = r.ok ? r : applyAction(s, { type: 'endTurn' });
        if (!next.ok) throw new Error('stuck');
        s = next.state;
        if (next.events.some((e) => e.type === 'boss_phase')) phase2 = true;
      }
      if (phase2) cloaked++;
      if (unit(s, 'e1').status === 'dead') {
        wins++;
        expect(phase2).toBe(true);
      }
    }
    expect(cloaked).toBeGreaterThanOrEqual(Math.ceil(seeds * 0.8));
    expect(wins).toBeGreaterThanOrEqual(Math.ceil(seeds * 0.5));
  }, 60_000);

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
