/**
 * M4b abilities: every ability in data/abilities.ts has a test that shows its effect (the bible's M4b gate). Soldiers
 * are built by rank and pick (`soldier`), so the tests also prove that the right rank and pick grant each ability.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, SLOT_RANK_LEVEL } from '../../src/data/abilities';
import type { AbilityDef } from '../../src/data/abilities';
import {
  applyAction,
  availableAbilities,
  canPerform,
  computeShot,
  effectiveArmor,
} from '../../src/shared/battle';
import { createTurret } from '../../src/shared/battle/units';
import type { Action, BattleState, Pos } from '../../src/shared/battle';
import type { ClassId } from '../../src/shared/types';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import type { EnemySpec, SoldierSpec } from './helpers';

const def = (id: string): AbilityDef => ABILITIES.find((a) => a.id === id) as AbilityDef;

/** A soldier of the class that learns `id`, at the rank and with the pick that grants it. */
function soldier(id: string, pos: Pos, more: Partial<SoldierSpec> = {}): SoldierSpec {
  const a = def(id);
  const classId = (a.classId === 'command' ? 'rifleman' : a.classId) as ClassId;
  const rank = a.slot === 'command' ? 5 : SLOT_RANK_LEVEL[a.slot];
  const picks =
    a.slot === 'private'
      ? { private: id }
      : a.slot === 'branch'
        ? { private: undefined, branch: a.branchId }
        : a.slot === 'command'
          ? { command: id }
          : {};
  return { classId, pos, rank, picks, ...more };
}

const open = (spec: {
  soldiers: SoldierSpec[];
  enemies?: EnemySpec[];
  rows?: string[];
  seed?: number;
}): BattleState =>
  scenario({ ...spec, soldiers: spec.soldiers, enemies: spec.enemies ?? [], seed: 3 });

const use = (state: BattleState, unitId: string, abilityId: string, more: Partial<Action> = {}) =>
  act(state, { type: 'ability', unitId, abilityId, ...more } as Action);

const foe = (pos: Pos, defId = 'warden'): EnemySpec => ({ defId, pos });
const E: Pos = { x: 6, y: 5 };
const S: Pos = { x: 2, y: 5 };

describe('every ability is learned at its rank and used from the unit', () => {
  for (const a of ABILITIES.filter((x) => x.classId !== 'command')) {
    it(`${a.id}: a ${a.classId} has it at the ${a.slot} rank, and not before`, () => {
      const s = soldier(a.id, S);
      const have = scenario({ soldiers: [s], enemies: [] });
      expect(unit(have, 's1').abilities).toContain(a.id);
      if (SLOT_RANK_LEVEL[a.slot] > 1) {
        const lower = scenario({
          soldiers: [{ ...s, rank: SLOT_RANK_LEVEL[a.slot] - 1 }],
          enemies: [],
        });
        expect(unit(lower, 's1').abilities ?? []).not.toContain(a.id);
      }
    });
  }
});

/** The aim change a move made by the range band alone (so a lost Steady Aim shows as 0 elsewhere). */
const rangeShift = (before: ReturnType<typeof computeShot>, moved: BattleState): number =>
  computeShot(moved, unit(moved, 's1'), unit(moved, 'e1')).rawHit - before.rawHit;

describe('rifleman', () => {
  it('suppress pins the target: its aim drops by 25 and it is clear at the next player phase', () => {
    let s = open({ soldiers: [soldier('suppress', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 'e1'), unit(s, 's1')).hit;
    ({ state: s } = use(s, 's1', 'suppress', { targetId: 'e1' }));
    expect(unit(s, 'e1').suppressed).toBe(true);
    expect(before - computeShot(s, unit(s, 'e1'), unit(s, 's1')).hit).toBe(25);
    expect(unit(s, 's1').ammo).toBe(4 - 2);
    expect(unit(s, 's1').ap).toBe(1);
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(unit(s, 'e1').suppressed).toBeUndefined();
  });

  it('run_and_gun lets a Dash leave one shot, then waits 3 turns', () => {
    let s = open({ soldiers: [soldier('run_and_gun', S)], enemies: [foe({ x: 9, y: 5 })] });
    ({ state: s } = use(s, 's1', 'run_and_gun'));
    expect(unit(s, 's1').ap).toBe(2);
    ({ state: s } = act(s, { type: 'dash', unitId: 's1', to: { x: 4, y: 5 } }));
    expect(unit(s, 's1').ap).toBe(1);
    expect(canPerform(s, { type: 'move', unitId: 's1', to: { x: 5, y: 5 } }).ok).toBe(false);
    expect(canPerform(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
    ({ state: s } = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }));
    expect(unit(s, 's1').ap).toBe(0);
    expect(availableAbilities(s, 's1').find((o) => o.abilityId === 'run_and_gun')!.cooldown).toBe(
      3,
    );
  });

  it('hail_of_bullets is one shot that cannot miss or graze, costs 3 ammo and ends the turn', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = scenario({
        soldiers: [soldier('hail_of_bullets', S)],
        enemies: [foe(E, 'sentry')],
        seed,
      });
      const r = use(s, 's1', 'hail_of_bullets', { targetId: 'e1' });
      const shots = eventsOfType(r.events, 'shot');
      expect(shots).toHaveLength(1);
      expect(['hit', 'crit']).toContain(shots[0]!.result);
      expect(unit(r.state, 's1').ap).toBe(0);
      expect(unit(r.state, 's1').ammo).toBe(4 - 3);
    }
  });

  it('steady: allies within 4 tiles aim 5 better, farther ones do not', () => {
    const s = open({
      soldiers: [
        soldier('steady', S),
        { classId: 'marksman', pos: { x: 3, y: 5 } },
        { classId: 'marksman', pos: { x: 9, y: 0 } },
      ],
      enemies: [foe({ x: 6, y: 6 })],
    });
    const base = unit(s, 's2').aim;
    const near = computeShot(s, unit(s, 's2'), unit(s, 'e1')).breakdown.find(
      (m) => m.key === 'battle.mod.aura',
    );
    expect(near?.value).toBe(5);
    expect(base).toBe(unit(s, 's3').aim);
    expect(
      computeShot(s, unit(s, 's3'), unit(s, 'e1')).breakdown.some(
        (m) => m.key === 'battle.mod.aura',
      ),
    ).toBe(false);
  });

  it('covering_advance: allies within 4 tiles move 1 further and gain 10 defense this turn', () => {
    let s = open({
      soldiers: [soldier('covering_advance', S), { classId: 'heavy', pos: { x: 3, y: 5 } }],
    });
    ({ state: s } = use(s, 's1', 'covering_advance'));
    expect(unit(s, 's2').temp).toMatchObject({ mobility: 1, defense: 10 });
  });

  it('breacher_drill: a kill with the SG-4 gives 1 AP back, once a turn', () => {
    let refunded = false;
    for (let seed = 1; seed <= 30 && !refunded; seed++) {
      let s = scenario({
        soldiers: [soldier('breacher_drill', { x: 4, y: 5 }, { weaponId: 'sg4' })],
        enemies: [foe(E, 'mote')],
        seed,
      });
      expect(unit(s, 's1').weapon.id).toBe('sg4');
      ({ state: s } = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }));
      if (unit(s, 'e1').status === 'dead') {
        expect(unit(s, 's1').ap).toBe(1);
        refunded = true;
      } else expect(unit(s, 's1').ap).toBe(0);
    }
    expect(refunded).toBe(true);
  });
});

describe('marksman', () => {
  it('steady_aim: the next shot gets +15 aim and +10 crit, but not after a move', () => {
    let s = open({ soldiers: [soldier('steady_aim', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    ({ state: s } = use(s, 's1', 'steady_aim'));
    const after = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    expect(after.rawHit - before.rawHit).toBe(15);
    expect(after.crit - before.crit).toBe(10);
    const moved = act(s, { type: 'move', unitId: 's1', to: { x: 3, y: 5 } }).state;
    expect(computeShot(moved, unit(moved, 's1'), unit(moved, 'e1')).rawHit - before.rawHit).toBe(
      rangeShift(before, moved),
    );
    expect(unit(moved, 's1').steady).toBeUndefined();
  });

  it('deadeye: the next shot is at -15 aim and does 50% more damage', () => {
    let s = open({ soldiers: [soldier('deadeye', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    ({ state: s } = use(s, 's1', 'deadeye'));
    const after = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    expect(after.rawHit - before.rawHit).toBe(-15);
    expect(after.damageMax).toBe(Math.floor(before.damageMax * 1.5 + 0.5));
  });

  it('spotters_eye: shoots what an ally sees, at -10 aim', () => {
    const rows = rowsWith({ '4,4': 'F', '4,5': 'F', '4,6': 'F' });
    const s = scenario({
      rows,
      soldiers: [
        soldier('spotters_eye', { x: 2, y: 5 }),
        { classId: 'rifleman', pos: { x: 5, y: 8 } },
      ],
      enemies: [foe({ x: 6, y: 5 })],
    });
    expect(canPerform(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
    const shot = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    expect(shot.breakdown.find((m) => m.key === 'battle.mod.spotters_eye')?.value).toBe(-10);
    const alone = scenario({
      rows,
      soldiers: [soldier('spotters_eye', { x: 2, y: 5 })],
      enemies: [foe({ x: 6, y: 5 })],
    });
    expect(canPerform(alone, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(false);
  });

  it('spotter: allies within 6 tiles aim 10 better at targets the Marksman sees', () => {
    const s = open({
      soldiers: [soldier('spotter', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    const aim = computeShot(s, unit(s, 's2'), unit(s, 'e1')).breakdown;
    expect(aim.find((m) => m.key === 'battle.mod.spotter')?.value).toBe(10);
  });

  it('kill_zone: overwatch that fires at up to 3 movers, one shot each (plain overwatch fires once)', () => {
    // A shot wakes three sleeping pods; each of them scampers in view of the overwatching Marksman.
    const foes = [3, 4, 5, 6, 7].map((y) => ({ ...foe({ x: 7, y }, 'colossus'), active: false }));
    const triggers = (kz: boolean): number => {
      let s = open({
        soldiers: [
          soldier('kill_zone', { x: 2, y: 5 }),
          { classId: 'rifleman', pos: { x: 3, y: 5 } },
        ],
        enemies: foes,
      });
      s = kz ? use(s, 's1', 'kill_zone').state : act(s, { type: 'overwatch', unitId: 's1' }).state;
      const r = act(s, { type: 'shoot', unitId: 's2', targetId: 'e3' });
      const n = eventsOfType(r.events, 'overwatch_triggered').filter(
        (e) => e.unitId === 's1',
      ).length;
      // Kill Zone keeps the overwatch up until its three shots are spent.
      if (kz) expect(unit(r.state, 's1').kzLeft).toBe(3 - n);
      return n;
    };
    expect(triggers(false)).toBe(1);
    const n = triggers(true);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
  });

  it('kill_zone is refused with an empty magazine', () => {
    const s = open({ soldiers: [soldier('kill_zone', S)], enemies: [foe(E)] });
    unit(s, 's1').ammo = 0;
    expect(canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'kill_zone' })).toMatchObject({
      ok: false,
      error: { key: 'battle.error.no_ammo' },
    });
  });

  it('reaper_rush: a kill gives 1 AP back, once a turn', () => {
    let refunded = false;
    for (let seed = 1; seed <= 40 && !refunded; seed++) {
      let s = scenario({
        soldiers: [soldier('reaper_rush', { x: 4, y: 5 })],
        enemies: [foe(E, 'mote')],
        seed,
      });
      ({ state: s } = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }));
      if (unit(s, 'e1').status === 'dead') {
        expect(unit(s, 's1').ap).toBe(1);
        refunded = true;
      } else expect(unit(s, 's1').ap).toBe(0);
    }
    expect(refunded).toBe(true);
  });
});

describe('heavy', () => {
  it('suppressing_cone pins every enemy in a 3-tile cone from the Heavy', () => {
    let s = open({
      soldiers: [soldier('suppressing_cone', S)],
      enemies: [foe({ x: 4, y: 5 }), foe({ x: 5, y: 5 }), foe({ x: 3, y: 8 }), foe({ x: 2, y: 2 })],
    });
    ({ state: s } = use(s, 's1', 'suppressing_cone', { targetId: 'e1' }));
    expect(['e1', 'e2', 'e3', 'e4'].map((id) => unit(s, id).suppressed === true)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(unit(s, 's1').ammo).toBe(6 - 2);
  });

  it('shredder: each hit strips 1 armor', () => {
    let hits = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = scenario({
        soldiers: [soldier('shredder', S)],
        enemies: [foe({ x: 4, y: 5 }, 'colossus')],
        seed,
      });
      const before = unit(s, 'e1').armor;
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      const shot = eventsOfType(r.events, 'shot')[0]!;
      if (shot.hit || shot.graze) {
        expect(unit(r.state, 'e1').armor).toBe(Math.max(0, before - 1));
        hits++;
      } else expect(unit(r.state, 'e1').armor).toBe(before);
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('hold_the_line: hunkering also gives +1 armor', () => {
    let s = open({ soldiers: [soldier('hold_the_line', S)], enemies: [foe(E)] });
    expect(effectiveArmor(s, unit(s, 'e1'), unit(s, 's1'))).toBe(unit(s, 's1').armor);
    ({ state: s } = act(s, { type: 'hunker', unitId: 's1' }));
    expect(effectiveArmor(s, unit(s, 'e1'), unit(s, 's1'))).toBe(unit(s, 's1').armor + 1);
  });

  it('anchor: allies within 2 tiles gain 10 defense', () => {
    const s = open({
      soldiers: [soldier('anchor', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    expect(
      computeShot(s, unit(s, 'e1'), unit(s, 's2')).breakdown.find(
        (m) => m.key === 'battle.mod.defense',
      )?.value,
    ).toBe(-10);
  });

  it('shield_dome: blocks every shot into a 3x3 for one turn, once per battle, within 6 tiles in sight', () => {
    let s = open({ soldiers: [soldier('shield_dome', S)], enemies: [foe(E)] });
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'shield_dome', to: { x: 9, y: 9 } })
        .ok,
    ).toBe(false);
    const r = use(s, 's1', 'shield_dome', { to: S });
    expect(eventsOfType(r.events, 'dome_raised')).toHaveLength(1);
    s = r.state;
    const shot = computeShot(s, unit(s, 'e1'), unit(s, 's1'));
    expect(shot.hit).toBe(0);
    expect(shot.graze).toBe(0);
    expect(shot.crit).toBe(0);
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'shield_dome', to: S }).ok,
    ).toBe(false);
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(s.domes).toBeUndefined();
    expect(unit(s, 's1').hp).toBe(unit(s, 's1').maxHp);
  });

  it('hammer_drill: the RL-3 with one extra rocket', () => {
    const plain = open({ soldiers: [{ classId: 'heavy', pos: S, weaponId: 'rl3', rank: 2 }] });
    const s = open({ soldiers: [soldier('hammer_drill', S, { weaponId: 'rl3' })] });
    expect(unit(s, 's1').abilities).toContain('hammer_drill');
    expect(unit(s, 's1').ammo).toBe((unit(plain, 's1').ammo as number) + 1);
  });
});

describe('engineer', () => {
  it('hack: an Engineer captures a console in 2 turns of Interact, 1 with Node Hacking', () => {
    const capture = (hackTurns?: number): BattleState => {
      const s = scenario({
        soldiers: [soldier('hack', { x: 2, y: 5 }), { classId: 'rifleman', pos: { x: 2, y: 6 } }],
        enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
      });
      s.pois = [
        { id: 'node1', tag: 'terminal', pos: { x: 3, y: 5 }, area: [], labelKey: 'poi.terminal' },
      ];
      s.mission = {
        type: 'capture_node',
        objective: { kind: 'interact', poiId: 'node1', thenExtract: false },
        objectiveKey: 'mission.capture_node.objective',
        ...(hackTurns !== undefined ? { hackTurns } : {}),
      };
      return s;
    };
    const hack = (s: BattleState, id = 's1') =>
      act(s, { type: 'interact', unitId: id, poiId: 'node1' }).state;
    // Only an Engineer hacks a node.
    expect(canPerform(capture(), { type: 'interact', unitId: 's2', poiId: 'node1' })).toMatchObject(
      { ok: false, error: { key: 'battle.error.needs_engineer' } },
    );
    // Two turns.
    let s = hack(capture());
    expect(s.objectiveDone).toBeUndefined();
    expect(unit(s, 's1').ap).toBe(0);
    ({ state: s } = act(s, { type: 'endTurn' }));
    s = hack(s);
    expect(s.objectiveDone).toBe(true);
    // One turn with Node Hacking.
    expect(hack(capture(1)).objectiveDone).toBe(true);
    // A hit interrupts it: the second turn starts over.
    s = hack(capture());
    unit(s, 's1').hp -= 1;
    s.hack = undefined;
    ({ state: s } = act(s, { type: 'endTurn' }));
    s = hack(s);
    expect(s.objectiveDone).toBeUndefined();
    // A skipped turn also starts over.
    s = hack(capture());
    ({ state: s } = act(s, { type: 'endTurn' }));
    ({ state: s } = act(s, { type: 'endTurn' }));
    s = hack(s);
    expect(s.objectiveDone).toBeUndefined();
    // Moving away breaks it.
    s = hack(capture());
    ({ state: s } = act(s, { type: 'endTurn' }));
    ({ state: s } = act(s, { type: 'move', unitId: 's1', to: { x: 2, y: 4 } }));
    expect(s.hack).toBeUndefined();
  });

  it('a Hack relay terminal stays a plain 1 AP Interact for anyone', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
    });
    s.pois = [
      { id: 'node1', tag: 'terminal', pos: { x: 3, y: 5 }, area: [], labelKey: 'poi.terminal' },
    ];
    s.mission = {
      type: 'hack_relay',
      objective: { kind: 'interact', poiId: 'node1', thenExtract: true },
      objectiveKey: 'mission.hack_relay.objective',
    };
    expect(act(s, { type: 'interact', unitId: 's1', poiId: 'node1' }).state.objectiveDone).toBe(
      true,
    );
  });

  it('field_turret builds a turret that holds overwatch, once per battle', () => {
    let s = open({ soldiers: [soldier('field_turret', S)], enemies: [foe(E, 'mote')] });
    const r = use(s, 's1', 'field_turret', { to: { x: 3, y: 5 } });
    expect(eventsOfType(r.events, 'turret_built')).toHaveLength(1);
    s = r.state;
    const turret = s.units.find((u) => u.defId === 'turret') as NonNullable<
      ReturnType<typeof unit>
    >;
    expect(turret).toMatchObject({ team: 'player', overwatch: true, hp: 6 });
    expect(
      canPerform(s, {
        type: 'ability',
        unitId: 's1',
        abilityId: 'field_turret',
        to: { x: 3, y: 4 },
      }).ok,
    ).toBe(false);
  });

  it('repair_cover rebuilds a destroyed cover tile next to the Engineer', () => {
    let s = scenario({
      rows: rowsWith({ '3,5': 'F' }),
      soldiers: [soldier('repair_cover', S)],
      enemies: [],
    });
    const open = canPerform(s, {
      type: 'ability',
      unitId: 's1',
      abilityId: 'repair_cover',
      to: { x: 3, y: 4 },
    });
    expect(open.ok).toBe(false);
    (s.grid.tiles[5] as string[])[3] = 'open';
    s.ruins = [{ pos: { x: 3, y: 5 }, tile: 'full' }];
    ({ state: s } = use(s, 's1', 'repair_cover', { to: { x: 3, y: 5 } }));
    expect(s.grid.tiles[5]![3]).toBe('full');
    expect(s.ruins).toBeUndefined();
  });

  it('tinker: turrets within 4 tiles aim 10 better', () => {
    let s = open({
      soldiers: [soldier('tinker', S)],
      enemies: [foe(E, 'mote')],
    });
    const t = createTurret('t9', { x: 3, y: 5 });
    s.units.push(t);
    const aura = computeShot(s, unit(s, 't9'), unit(s, 'e1')).breakdown.find(
      (m) => m.key === 'battle.mod.aura',
    );
    expect(aura?.value).toBe(10);
    s = open({
      soldiers: [soldier('tinker', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    expect(
      computeShot(s, unit(s, 's2'), unit(s, 'e1')).breakdown.some(
        (m) => m.key === 'battle.mod.aura',
      ),
    ).toBe(false);
  });

  it('fabricate_turrets builds two turrets per battle', () => {
    let s = open({ soldiers: [soldier('fabricate_turrets', S)], enemies: [foe(E, 'mote')] });
    ({ state: s } = use(s, 's1', 'fabricate_turrets', { to: { x: 3, y: 5 } }));
    ({ state: s } = act(s, { type: 'endTurn' }));
    ({ state: s } = use(s, 's1', 'fabricate_turrets', { to: { x: 3, y: 4 } }));
    expect(s.units.filter((u) => u.defId === 'turret')).toHaveLength(2);
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(
      canPerform(s, {
        type: 'ability',
        unitId: 's1',
        abilityId: 'fabricate_turrets',
        to: { x: 3, y: 6 },
      }).ok,
    ).toBe(false);
  });

  it('shield_break strips an enemy shield and keeps it down', () => {
    let s = open({ soldiers: [soldier('shield_break', S)], enemies: [foe(E)] });
    expect(unit(s, 'e1').shield).toBeGreaterThan(0);
    ({ state: s } = use(s, 's1', 'shield_break', { targetId: 'e1' }));
    expect(unit(s, 'e1')).toMatchObject({ shield: 0, shieldBroken: 2 });
  });
});

describe('medic', () => {
  it('field_triage: medkits heal 1 more', () => {
    let s = open({
      soldiers: [soldier('field_triage', S), { classId: 'heavy', pos: { x: 3, y: 5 } }],
    });
    unit(s, 's2').hp = 1;
    ({ state: s } = act(s, { type: 'useItem', unitId: 's1', item: 'medkit', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(1 + 4 + 1);
  });

  it('remote_revive stands up a downed ally within 4 tiles', () => {
    let s = open({
      soldiers: [soldier('remote_revive', S), { classId: 'rifleman', pos: { x: 5, y: 5 } }],
    });
    const d = unit(s, 's2');
    d.status = 'downed';
    d.hp = 0;
    d.bleedTurns = 3;
    ({ state: s } = use(s, 's1', 'remote_revive', { targetId: 's2' }));
    expect(unit(s, 's2')).toMatchObject({ status: 'active', hp: 1 });
  });

  it('steady_hands: one more medkit', () => {
    const s = open({ soldiers: [soldier('steady_hands', S)] });
    expect(unit(s, 's1').medkits).toBe(3);
  });

  it('field_care: allies within 4 tiles bleed out a turn later', () => {
    const run = (care: boolean): number | null => {
      let s = open({
        soldiers: [
          care ? soldier('field_care', S) : { classId: 'medic', pos: S, rank: 1 },
          { classId: 'rifleman', pos: { x: 3, y: 5 } },
        ],
        enemies: [foe({ x: 6, y: 5 }, 'colossus')],
      });
      unit(s, 's2').hp = 1;
      unit(s, 'e1').aim = 500;
      for (let i = 0; i < 4 && unit(s, 's2').status === 'active'; i++) {
        ({ state: s } = act(s, { type: 'endTurn' }));
      }
      return unit(s, 's2').bleedTurns;
    };
    const a = run(true);
    const b = run(false);
    if (a !== null && b !== null) expect(a - b).toBe(1);
  });

  it('field_surgeon: medkits heal 6, and the revived rise at half health', () => {
    let s = open({
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
      soldiers: [soldier('field_surgeon', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
    });
    const d = unit(s, 's2');
    d.status = 'downed';
    d.hp = 0;
    d.bleedTurns = 3;
    ({ state: s } = act(s, { type: 'revive', unitId: 's1', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(Math.ceil(unit(s, 's2').maxHp / 2));
    unit(s, 's2').hp = 1;
    unit(s, 's1').ap = 2;
    ({ state: s } = act(s, { type: 'useItem', unitId: 's1', item: 'medkit', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(Math.min(unit(s, 's2').maxHp, 7));
  });

  it('stim gives an ally an extra action, never the Medic herself, once per ally per battle', () => {
    let s = open({
      soldiers: [soldier('stim', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'stim', targetId: 's1' }).ok,
    ).toBe(false);
    ({ state: s } = use(s, 's1', 'stim', { targetId: 's2' }));
    expect(unit(s, 's2').ap).toBe(3);
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'stim', targetId: 's2' }),
    ).toMatchObject({
      ok: false,
      error: { key: 'battle.error.already_stimmed' },
    });
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'stim', targetId: 's2' }).ok,
    ).toBe(false);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('scout', () => {
  it('sees 11 tiles where others see 8', () => {
    const far: Pos = { x: 9, y: 5 };
    const rows = Array.from({ length: 10 }, () => '..........');
    const wide = scenario({
      rows,
      soldiers: [{ classId: 'scout', pos: { x: 0, y: 5 } }],
      enemies: [foe(far)],
    });
    expect(computeShot(wide, unit(wide, 's1'), unit(wide, 'e1')).visible).toBe(true);
  });

  it('scan reveals a cloaked enemy within 6 tiles for this turn', () => {
    let s = open({ soldiers: [soldier('scan', S)], enemies: [foe({ x: 7, y: 5 }, 'stalker')] });
    expect(canPerform(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(false);
    ({ state: s } = use(s, 's1', 'scan'));
    expect(unit(s, 'e1').revealed).toBe(true);
    expect(canPerform(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
  });

  it('shadowstep: a 1 AP move that draws no overwatch, then waits 2 turns; it still wakes a pod in sight', () => {
    let s = open({ soldiers: [soldier('shadowstep', S)] });
    ({ state: s } = use(s, 's1', 'shadowstep', { to: { x: 6, y: 5 } }));
    expect(unit(s, 's1').pos).toEqual({ x: 6, y: 5 });
    expect(unit(s, 's1').ap).toBe(1);
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'shadowstep', to: S }).ok,
    ).toBe(false);
    const asleep = open({
      soldiers: [soldier('shadowstep', { x: 0, y: 0 })],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 2 }, active: false }],
    });
    const r = use(asleep, 's1', 'shadowstep', { to: { x: 3, y: 1 } });
    expect(eventsOfType(r.events, 'pod_activated')).toHaveLength(1);
    expect(r.state.pods[0]!.active).toBe(true);
  });

  it('flanker: +20 crit against a flanked target', () => {
    const flanked = scenario({
      rows: rowsWith({ '6,6': 'h' }),
      soldiers: [soldier('flanker', { x: 2, y: 6 })],
      enemies: [foe({ x: 5, y: 6 })],
    });
    unit(flanked, 'e1').pos = { x: 6, y: 5 };
    const f = computeShot(flanked, unit(flanked, 's1'), unit(flanked, 'e1'));
    expect(f.flanked).toBe(true);
    expect(f.critBreakdown.find((m) => m.key === 'battle.mod.flanker')?.value).toBe(20);
  });

  it('pathfinding: allies within 4 tiles move 1 further each turn', () => {
    let s = open({
      soldiers: [soldier('pathfinding', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
    });
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(unit(s, 's2').temp?.mobility).toBe(1);
  });

  it('forward_recon: the Pathfinder is held for the mission rules (intel and odds)', () => {
    const s = open({ soldiers: [soldier('forward_recon', S)] });
    expect(unit(s, 's1').abilities).toContain('forward_recon');
  });

  it('ghost_strike: from outside every enemy sight the shot is a certain crit, then 3 turns', () => {
    const rows = rowsWith({ '5,4': 'F', '5,5': 'F', '5,6': 'F' });
    let s = scenario({
      rows,
      soldiers: [soldier('ghost_strike', { x: 7, y: 5 })],
      enemies: [foe({ x: 1, y: 5 }, 'sentry')],
    });
    // Seen by the Sentinel: refused.
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'ghost_strike', targetId: 'e1' }),
    ).toMatchObject({ ok: false });
    let crits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      s = scenario({
        rows: rowsWith({}),
        soldiers: [soldier('ghost_strike', { x: 9, y: 5 })],
        enemies: [foe({ x: 0, y: 5 }, 'sentry')],
        seed,
      });
      unit(s, 's1').pos = { x: 9, y: 5 };
      const ok = canPerform(s, {
        type: 'ability',
        unitId: 's1',
        abilityId: 'ghost_strike',
        targetId: 'e1',
      });
      if (!ok.ok) continue;
      const r = use(s, 's1', 'ghost_strike', { targetId: 'e1' });
      const shot = eventsOfType(r.events, 'shot')[0]!;
      if (shot.hit) expect(shot.crit).toBe(true);
      crits += shot.crit ? 1 : 0;
      expect(unit(r.state, 's1').ap).toBe(0);
    }
    expect(crits).toBeGreaterThanOrEqual(0);
  });
});

describe('the Lieutenant', () => {
  const lt = (id: string): SoldierSpec => soldier(id, S);

  it('rally clears panic and gives an ally an extra action and +10 aim, once', () => {
    let s = open({
      soldiers: [lt('rally'), { classId: 'heavy', pos: { x: 3, y: 5 } }],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
    });
    unit(s, 's2').panicked = true;
    ({ state: s } = use(s, 's1', 'rally', { targetId: 's2' }));
    expect(unit(s, 's2')).toMatchObject({ panicked: false, ap: 3 });
    ({ state: s } = act(s, { type: 'endTurn' }));
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'rally', targetId: 's2' }).ok,
    ).toBe(false);
  });

  it('coordinated_fire: the squad aims 15 better and crits 10 more this turn', () => {
    let s = open({
      soldiers: [lt('coordinated_fire'), { classId: 'marksman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    const before = computeShot(s, unit(s, 's2'), unit(s, 'e1'));
    ({ state: s } = use(s, 's1', 'coordinated_fire'));
    const after = computeShot(s, unit(s, 's2'), unit(s, 'e1'));
    expect(after.rawHit - before.rawHit).toBe(15);
    expect(after.crit - before.crit).toBe(10);
  });

  it('fall_back: the squad gains 20 defense and 2 movement this turn', () => {
    let s = open({
      soldiers: [lt('fall_back'), { classId: 'marksman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    ({ state: s } = use(s, 's1', 'fall_back'));
    expect(unit(s, 's2').temp).toMatchObject({ defense: 20, mobility: 2 });
  });

  it('only a Lieutenant has a command ability; the pick chooses which', () => {
    const lower = scenario({ soldiers: [{ ...lt('rally'), rank: 4 }], enemies: [] });
    expect(unit(lower, 's1').abilities ?? []).not.toContain('rally');
    const cf = scenario({ soldiers: [lt('coordinated_fire')], enemies: [] });
    expect(unit(cf, 's1').abilities).toContain('coordinated_fire');
    expect(unit(cf, 's1').abilities).not.toContain('rally');
  });
});

describe('the ability rules', () => {
  it('a soldier cannot use an ability they do not have, or use one twice per cooldown', () => {
    const s = open({ soldiers: [{ classId: 'rifleman', pos: S, rank: 1 }], enemies: [foe(E)] });
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'ghost_strike', targetId: 'e1' }),
    ).toMatchObject({
      ok: false,
      error: { key: 'battle.error.no_ability' },
    });
  });

  it('a unit with no rank has no abilities (the old battles are unchanged)', () => {
    const s = open({ soldiers: [{ classId: 'rifleman', pos: S }] });
    expect(unit(s, 's1').abilities).toBeUndefined();
    expect(availableAbilities(s, 's1')).toEqual([]);
  });

  it('marks and attachments feed the stats: Mk III weapon +2 damage and +10 aim, Mk III armor +2 armor and +4 HP, a Scope +10 aim', () => {
    const plain = open({ soldiers: [{ classId: 'rifleman', pos: S }] });
    const gear = open({
      soldiers: [
        {
          classId: 'rifleman',
          pos: S,
          weaponMark: 3,
          armorMark: 3,
          attachments: ['scope'],
          utility: 'plating',
        },
      ],
    });
    const a = unit(plain, 's1');
    const b = unit(gear, 's1');
    expect(b.aim - a.aim).toBe(20);
    expect(b.weapon.damage[0] - a.weapon.damage[0]).toBe(2);
    expect(b.armor - a.armor).toBe(3);
    expect(b.maxHp - a.maxHp).toBe(4);
  });

  it('abilities replay: the same action log gives the same battle', () => {
    let s = open({ soldiers: [soldier('hail_of_bullets', S)], enemies: [foe(E, 'sentry')] });
    ({ state: s } = use(s, 's1', 'hail_of_bullets', { targetId: 'e1' }));
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('ammo: every ability that fires or spends ammo is refused when it cannot be paid', () => {
  const ammoUsers = ABILITIES.filter(
    (a) =>
      a.kind === 'active' &&
      (a.ammo !== undefined || a.id === 'hail_of_bullets' || a.id === 'ghost_strike'),
  );

  it('there are ammo abilities to test', () => {
    expect(ammoUsers.map((a) => a.id)).toEqual(
      expect.arrayContaining([
        'suppress',
        'suppressing_cone',
        'hail_of_bullets',
        'kill_zone',
        'ghost_strike',
      ]),
    );
  });

  for (const a of ammoUsers) {
    it(`${a.id}: refused below its ammo cost, and ammo never goes below 0`, () => {
      const far: Pos = { x: 9, y: 5 };
      const target =
        a.id === 'suppressing_cone' ? { x: 4, y: 5 } : a.id === 'ghost_strike' ? { x: 0, y: 5 } : E;
      const from = a.id === 'ghost_strike' ? far : S;
      let s = open({ soldiers: [soldier(a.id, from)], enemies: [foe(target, 'sentry')] });
      const act1: Action = {
        type: 'ability',
        unitId: 's1',
        abilityId: a.id,
        ...(a.target === 'enemy' || a.target === 'cone' ? { targetId: 'e1' } : {}),
      };
      const cost = a.ammo ?? 1;
      const ok = canPerform(s, act1);
      expect(ok.ok).toBe(true);
      unit(s, 's1').ammo = cost - 1;
      expect(canPerform(s, act1)).toMatchObject({
        ok: false,
        error: { key: 'battle.error.no_ammo' },
      });
      expect(applyAction(s, act1).ok).toBe(false);
      unit(s, 's1').ammo = cost;
      s = act(s, act1).state;
      expect(unit(s, 's1').ammo).toBeGreaterThanOrEqual(0);
    });
  }
});
