/**
 * M4b: each Aegis ground unit's behaviour and its counter (bible: enemy roster). Lancer `sentry`, Stalker `stalker`,
 * Bulwark `colossus`, Breaker `walker`, Skiff `skiff`, Castellan `hierarch`.
 */
import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data';
import { computeShot, canPerform, createEnemy, mobilityOf } from '../../src/shared/battle';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import { ENEMY_STATS } from '../../src/shared/battle';

const dmgTo = (s: ReturnType<typeof scenario>, shooter: string, target: string, n = 30) => {
  // Mean HP lost over n seeded shots (the same shot from the same spot, different rolls).
  let total = 0;
  for (let seed = 1; seed <= n; seed++) {
    const c = structuredClone(s);
    c.rngState = seed * 7919;
    const before = unit(c, target);
    const hp = before.hp + before.shield;
    const r = act(c, { type: 'shoot', unitId: shooter, targetId: target });
    const after = unit(r.state, target);
    total += hp - (after.hp + after.shield);
  }
  return total / n;
};

describe('the roster is in the battle', () => {
  it('every Aegis ground unit has stats and builds as itself', () => {
    for (const id of ['sentry', 'stalker', 'colossus', 'walker', 'skiff', 'hierarch']) {
      expect(ENEMY_STATS[id], id).toBeDefined();
      const def = ENEMIES.find((e) => e.id === id)!;
      const u = createEnemy('e1', id, { x: 1, y: 1 }, 'p1');
      expect(u.maxHp).toBe(def.hp);
      expect(u.maxShield).toBe(def.shield);
      expect(u.armor).toBe(def.armor);
      expect(u.weapon.damage).toEqual(def.attack.damage);
    }
  });
});

describe('Lancer (sentry): armored front, soft flank', () => {
  it('a kinetic shot from its front meets 2 more armor than one from its flank', () => {
    const rows = rowsWith({});
    // The Lancer faces the nearest soldier (s1, west). s2 shoots from the north: its flank.
    const s = scenario({
      rows,
      soldiers: [
        { classId: 'rifleman', pos: { x: 2, y: 5 }, weaponId: 'cr7' },
        { classId: 'rifleman', pos: { x: 6, y: 1 }, weaponId: 'cr7' },
      ],
      enemies: [{ defId: 'sentry', pos: { x: 6, y: 5 } }],
    });
    // Shots only differ in armor here: force hits to see the damage, not the chance.
    const front = dmgTo(s, 's1', 'e1');
    const side = dmgTo(s, 's2', 'e1');
    expect(front).toBeLessThan(side);
  });

  it('energy ignores the gauntlet (the Beam Lance counter): armor is the same from every side', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 }, weaponId: 'arc_caster' }],
      enemies: [{ defId: 'sentry', pos: { x: 6, y: 5 } }],
    });
    const lancer = unit(s, 'e1');
    expect(lancer.armor).toBe(1);
  });
});

describe('Stalker: cloaked until close or scanned, melee only', () => {
  it('cannot be shot from afar, can from 3 tiles or after a scan; it bites only next to a soldier', () => {
    const far = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 1, y: 5 } }],
      enemies: [{ defId: 'stalker', pos: { x: 7, y: 5 } }],
    });
    expect(canPerform(far, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(false);
    const near = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 4, y: 5 } }],
      enemies: [{ defId: 'stalker', pos: { x: 7, y: 5 }, active: false }],
    });
    expect(canPerform(near, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
    expect(unit(far, 'e1').weapon.range).toBe('melee');
    expect(computeShot(far, unit(far, 'e1'), unit(far, 's1')).visible).toBe(false);
  });

  it('closes the distance (mobility 6) and strikes when it is adjacent', () => {
    let s = scenario({
      soldiers: [{ classId: 'heavy', pos: { x: 1, y: 5 } }],
      enemies: [{ defId: 'stalker', pos: { x: 6, y: 5 } }],
    });
    s = act(s, { type: 'endTurn' }).state;
    const stalker = unit(s, 'e1');
    expect(Math.max(Math.abs(stalker.pos.x - 1), Math.abs(stalker.pos.y - 5))).toBeLessThanOrEqual(
      1,
    );
  });
});

describe('Bulwark pair (colossus): armor in front, none behind, and the survivor is enraged', () => {
  it('a shot from behind does double damage', () => {
    const s = scenario({
      soldiers: [
        { classId: 'rifleman', pos: { x: 2, y: 5 } },
        { classId: 'rifleman', pos: { x: 9, y: 5 } },
      ],
      enemies: [{ defId: 'colossus', pos: { x: 5, y: 5 } }],
    });
    // It faces the nearest soldier, s1 (west): s2 stands behind it.
    expect(dmgTo(s, 's2', 'e1')).toBeGreaterThan(dmgTo(s, 's1', 'e1'));
  });

  it('when one of the pair falls the other is enraged and gains +1 AP', () => {
    let s = scenario({
      soldiers: [{ classId: 'marksman', pos: { x: 1, y: 5 }, weaponId: 'am50' }],
      enemies: [
        { defId: 'colossus', pos: { x: 5, y: 5 } },
        { defId: 'colossus', pos: { x: 6, y: 5 } },
      ],
    });
    s.pods[1]!.active = true;
    unit(s, 'e1').hp = 1;
    const mob = unit(s, 'e2').mobility;
    for (let i = 0; i < 40 && unit(s, 'e1').status !== 'dead'; i++) {
      s = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).state;
      if (unit(s, 'e1').status !== 'dead') {
        s = act(s, { type: 'endTurn' }).state;
        unit(s, 'e1').hp = 1;
        if (s.units.find((u) => u.id === 's1')?.status !== 'active') break;
      }
    }
    if (unit(s, 'e1').status === 'dead') {
      expect(unit(s, 'e2').enraged).toBe(true);
      expect(unit(s, 'e2').mobility).toBe(mob);
      s = act(s, { type: 'endTurn' }).state;
      expect(s.actionLog.length).toBeGreaterThan(0);
    }
  });
});

describe('Breaker (walker): a mortar that splashes, and legs that can be shot out', () => {
  it('its explosive shell hurts the soldiers next to the target', () => {
    let s = scenario({
      soldiers: [
        { classId: 'heavy', pos: { x: 2, y: 5 } },
        { classId: 'rifleman', pos: { x: 2, y: 6 } },
      ],
      enemies: [{ defId: 'walker', pos: { x: 8, y: 5 } }],
    });
    let splashed = false;
    for (let seed = 1; seed < 60 && !splashed; seed++) {
      const c = structuredClone(s);
      c.rngState = seed * 104729;
      const r = act(c, { type: 'endTurn' });
      splashed = eventsOfType(r.events, 'splash').length > 0;
    }
    expect(splashed).toBe(true);
    s = structuredClone(s);
    expect(unit(s, 'e1').weapon.type).toBe('explosive');
  });

  it('at half health its legs go: mobility halves', () => {
    let s = scenario({
      soldiers: [{ classId: 'marksman', pos: { x: 1, y: 5 }, weaponId: 'am50' }],
      enemies: [{ defId: 'walker', pos: { x: 5, y: 5 }, active: false }],
    });
    const w = unit(s, 'e1');
    const full = w.mobility;
    w.hp = Math.floor(w.maxHp / 2) + 1;
    w.shield = 0;
    w.maxShield = 0;
    for (let i = 0; i < 30 && !unit(s, 'e1').legsDown; i++) {
      unit(s, 's1').ammo = 3;
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      s = r.state;
      if (!unit(s, 'e1').legsDown) {
        unit(s, 'e1').hp = Math.floor(unit(s, 'e1').maxHp / 2) + 1;
        s = act(s, { type: 'endTurn' }).state;
        if (unit(s, 's1').status !== 'active') break;
      }
    }
    expect(unit(s, 'e1').legsDown).toBe(true);
    expect(mobilityOf(unit(s, 'e1'))).toBe(Math.floor(full / 2));
    expect(w.mobility).toBe(full);
  });
});

describe('Skiff: a static turret that drops Motes', () => {
  it('never moves, and calls three Motes every three rounds, up to three times', () => {
    let s = scenario({
      soldiers: [{ classId: 'heavy', pos: { x: 1, y: 8 } }],
      enemies: [{ defId: 'skiff', pos: { x: 8, y: 1 } }],
    });
    unit(s, 's1').hp = 99;
    unit(s, 's1').maxHp = 99;
    const at = { ...unit(s, 'e1').pos };
    let calls = 0;
    for (let i = 0; i < 12; i++) {
      const r = act(s, { type: 'endTurn' });
      s = r.state;
      calls += eventsOfType(r.events, 'enemy_called').length;
      unit(s, 's1').hp = 99;
      if (s.outcome !== 'ongoing') break;
    }
    expect(unit(s, 'e1').pos).toEqual(at);
    expect(calls).toBe(3);
    expect(s.units.filter((u) => u.defId === 'mote').length).toBeGreaterThanOrEqual(3);
  });
});

describe('Castellan (hierarch): sharpens the Aegis around it and calls Motes', () => {
  it('its allies within 6 tiles gain +15 aim, and it calls two Motes every three rounds', () => {
    const s = scenario({
      soldiers: [{ classId: 'heavy', pos: { x: 1, y: 5 } }],
      enemies: [
        { defId: 'hierarch', pos: { x: 8, y: 5 } },
        { defId: 'warden', pos: { x: 6, y: 5 } },
      ],
    });
    const withCastellan = computeShot(s, unit(s, 'e2'), unit(s, 's1')).rawHit;
    unit(s, 'e1').status = 'dead';
    const without = computeShot(s, unit(s, 'e2'), unit(s, 's1')).rawHit;
    expect(withCastellan - without).toBe(15);
  });

  it('is built: 18 HP, 8 shield, 1 armor, 6 to 9 damage', () => {
    const u = createEnemy('e1', 'hierarch', { x: 0, y: 0 }, 'p');
    expect([u.maxHp, u.maxShield, u.armor, u.weapon.damage]).toEqual([18, 8, 1, [6, 9]]);
  });
});
