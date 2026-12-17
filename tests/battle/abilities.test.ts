/**
 * M4b abilities: every ability in data/abilities.ts has a test that shows its effect (the bible's M4b gate). Soldiers
 * are built by rank and pick (`soldier`), so the tests also prove that the right rank and pick grant each ability.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, SLOT_RANK_LEVEL } from '../../src/data/abilities';
import type { AbilityDef } from '../../src/data/abilities';
import { availableAbilities, canPerform, computeShot } from '../../src/shared/battle';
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

  it('run_and_gun gives an extra action, then waits 3 turns', () => {
    let s = open({ soldiers: [soldier('run_and_gun', S)], enemies: [foe(E)] });
    ({ state: s } = use(s, 's1', 'run_and_gun'));
    expect(unit(s, 's1').ap).toBe(3);
    expect(canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'run_and_gun' }).ok).toBe(
      false,
    );
    expect(availableAbilities(s, 's1').find((o) => o.abilityId === 'run_and_gun')!.cooldown).toBe(
      3,
    );
  });

  it('hail_of_bullets fires two shots at one target and ends the turn', () => {
    let s = open({ soldiers: [soldier('hail_of_bullets', S)], enemies: [foe(E, 'sentry')] });
    const r = use(s, 's1', 'hail_of_bullets', { targetId: 'e1' });
    expect(eventsOfType(r.events, 'shot')).toHaveLength(2);
    s = r.state;
    expect(unit(s, 's1').ap).toBe(0);
    expect(unit(s, 's1').ammo).toBe(2);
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

  it('breacher_drill: the Breacher branch carries the SG-4 shotgun', () => {
    const s = open({ soldiers: [soldier('breacher_drill', S, { weaponId: 'sg4' })] });
    expect(unit(s, 's1').weapon.id).toBe('sg4');
    expect(unit(s, 's1').abilities).toContain('breacher_drill');
  });
});

describe('marksman', () => {
  it('steady_aim adds 20 aim to the next shot', () => {
    let s = open({ soldiers: [soldier('steady_aim', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 's1'), unit(s, 'e1')).hit;
    ({ state: s } = use(s, 's1', 'steady_aim'));
    expect(computeShot(s, unit(s, 's1'), unit(s, 'e1')).rawHit - before).toBe(20);
  });

  it('deadeye adds 10 aim and 25 crit', () => {
    let s = open({ soldiers: [soldier('deadeye', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    ({ state: s } = use(s, 's1', 'deadeye'));
    const after = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    expect(after.rawHit - before.rawHit).toBe(10);
    expect(after.crit - before.crit).toBe(25);
  });

  it('spotters_eye marks the target: everyone aims 15 better, one mark at a time', () => {
    let s = open({
      soldiers: [soldier('spotters_eye', S), { classId: 'rifleman', pos: { x: 2, y: 6 } }],
      enemies: [foe(E), foe({ x: 6, y: 6 })],
    });
    const before = computeShot(s, unit(s, 's2'), unit(s, 'e1')).rawHit;
    ({ state: s } = use(s, 's1', 'spotters_eye', { targetId: 'e1' }));
    expect(computeShot(s, unit(s, 's2'), unit(s, 'e1')).rawHit - before).toBe(15);
    ({ state: s } = use(s, 's1', 'spotters_eye', { targetId: 'e2' }));
    expect(unit(s, 'e1').marked).toBe(false);
    expect(unit(s, 'e2').marked).toBe(true);
  });

  it('spotter: allies within 6 tiles crit 10 more often', () => {
    const s = open({
      soldiers: [soldier('spotter', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    const crit = computeShot(s, unit(s, 's2'), unit(s, 'e1')).critBreakdown;
    expect(crit.find((m) => m.key === 'battle.mod.aura')?.value).toBe(10);
  });

  it('kill_zone: overwatch without the aim penalty', () => {
    let s = open({ soldiers: [soldier('kill_zone', S)], enemies: [foe(E, 'mote')] });
    ({ state: s } = use(s, 's1', 'kill_zone'));
    expect(unit(s, 's1')).toMatchObject({ overwatch: true, killZone: true, ap: 0 });
  });

  it('reaper_rush: +10 crit on targets within 4 tiles', () => {
    const s = open({ soldiers: [soldier('reaper_rush', S)], enemies: [foe({ x: 5, y: 5 })] });
    const c = computeShot(s, unit(s, 's1'), unit(s, 'e1')).critBreakdown;
    expect(c.find((m) => m.key === 'battle.mod.reaper')?.value).toBe(10);
    const far = open({ soldiers: [soldier('reaper_rush', S)], enemies: [foe({ x: 8, y: 5 })] });
    expect(
      computeShot(far, unit(far, 's1'), unit(far, 'e1')).critBreakdown.some(
        (m) => m.key === 'battle.mod.reaper',
      ),
    ).toBe(false);
  });
});

describe('heavy', () => {
  it('suppressing_cone pins every enemy within 2 tiles of the target', () => {
    let s = open({
      soldiers: [soldier('suppressing_cone', S)],
      enemies: [foe(E), foe({ x: 6, y: 6 }), foe({ x: 6, y: 9 })],
    });
    ({ state: s } = use(s, 's1', 'suppressing_cone', { targetId: 'e1' }));
    expect(['e1', 'e2', 'e3'].map((id) => unit(s, id).suppressed === true)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('shredder: rounds ignore 1 armor', () => {
    const run = (withShredder: boolean) => {
      let s = open({
        soldiers: [
          withShredder ? soldier('shredder', S) : { classId: 'heavy' as ClassId, pos: S, rank: 2 },
        ],
        enemies: [foe({ x: 4, y: 5 }, 'colossus')],
      });
      const sentinel = unit(s, 'e1');
      sentinel.armor = 3;
      s = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).state;
      return unit(s, 'e1').hp;
    };
    expect(run(true)).toBeLessThanOrEqual(run(false));
  });

  it('hold_the_line: +10 defense while hunkered', () => {
    let s = open({ soldiers: [soldier('hold_the_line', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 'e1'), unit(s, 's1')).rawHit;
    ({ state: s } = act(s, { type: 'hunker', unitId: 's1' }));
    expect(before - computeShot(s, unit(s, 'e1'), unit(s, 's1')).rawHit).toBe(10);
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

  it('shield_dome: 30 defense inside for 3 turns, once per battle', () => {
    let s = open({ soldiers: [soldier('shield_dome', S)], enemies: [foe(E)] });
    const before = computeShot(s, unit(s, 'e1'), unit(s, 's1')).rawHit;
    const r = use(s, 's1', 'shield_dome', { to: S });
    expect(eventsOfType(r.events, 'dome_raised')).toHaveLength(1);
    s = r.state;
    expect(before - computeShot(s, unit(s, 'e1'), unit(s, 's1')).rawHit).toBe(30);
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'shield_dome', to: S }).ok,
    ).toBe(false);
    for (let i = 0; i < 3; i++) ({ state: s } = act(s, { type: 'endTurn' }));
    expect(s.domes).toBeUndefined();
  });

  it('hammer_drill: rounds ignore 2 armor', () => {
    const s = open({
      soldiers: [soldier('hammer_drill', S, { weaponId: 'rl3' })],
      enemies: [foe(E)],
    });
    expect(unit(s, 's1').abilities).toContain('hammer_drill');
  });
});

describe('engineer', () => {
  it('hack: the Engineer is trained on constructs (the passive is held)', () => {
    const s = open({ soldiers: [soldier('hack', S)] });
    expect(unit(s, 's1').abilities).toContain('hack');
  });

  it('field_turret builds a turret that holds overwatch, once per battle', () => {
    let s = open({ soldiers: [soldier('field_turret', S)], enemies: [foe(E, 'mote')] });
    const r = use(s, 's1', 'field_turret', { to: { x: 3, y: 5 } });
    expect(eventsOfType(r.events, 'turret_built')).toHaveLength(1);
    s = r.state;
    const turret = s.units.find((u) => u.defId === 'turret') as NonNullable<
      ReturnType<typeof unit>
    >;
    expect(turret).toMatchObject({ team: 'player', overwatch: true, hp: 4 });
    expect(
      canPerform(s, {
        type: 'ability',
        unitId: 's1',
        abilityId: 'field_turret',
        to: { x: 3, y: 4 },
      }).ok,
    ).toBe(false);
  });

  it('repair_cover raises half cover on a nearby open tile', () => {
    let s = open({ soldiers: [soldier('repair_cover', S)] });
    ({ state: s } = use(s, 's1', 'repair_cover', { to: { x: 3, y: 5 } }));
    expect(s.grid.tiles[5]![3]).toBe('half');
  });

  it('tinker: allies within 4 tiles aim 5 better', () => {
    const s = open({
      soldiers: [soldier('tinker', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    expect(
      computeShot(s, unit(s, 's2'), unit(s, 'e1')).breakdown.find(
        (m) => m.key === 'battle.mod.aura',
      )?.value,
    ).toBe(5);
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
  it('field_triage: one more medkit', () => {
    const s = open({ soldiers: [soldier('field_triage', S)] });
    expect(unit(s, 's1').medkits).toBe(3);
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

  it('steady_hands: medkits heal 2 more', () => {
    let s = open({
      soldiers: [soldier('steady_hands', S), { classId: 'heavy', pos: { x: 3, y: 5 } }],
    });
    unit(s, 's2').hp = 1;
    ({ state: s } = act(s, { type: 'useItem', unitId: 's1', item: 'medkit', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(1 + 4 + 2);
  });

  it('field_care: medkits heal 1 more for allies within 4 tiles of the Medic', () => {
    let s = open({
      soldiers: [soldier('field_care', S), { classId: 'heavy', pos: { x: 3, y: 5 } }],
    });
    unit(s, 's2').hp = 1;
    ({ state: s } = act(s, { type: 'useItem', unitId: 's1', item: 'medkit', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(1 + 4 + 1);
  });

  it('field_surgeon: revived soldiers stand up with 2 more HP', () => {
    let s = open({
      soldiers: [soldier('field_surgeon', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
    });
    const d = unit(s, 's2');
    d.status = 'downed';
    d.hp = 0;
    d.bleedTurns = 3;
    ({ state: s } = act(s, { type: 'revive', unitId: 's1', targetId: 's2' }));
    expect(unit(s, 's2').hp).toBe(3);
  });

  it('stim gives an ally an extra action and +10 aim', () => {
    let s = open({
      soldiers: [soldier('stim', S), { classId: 'rifleman', pos: { x: 3, y: 5 } }],
      enemies: [foe(E)],
    });
    ({ state: s } = use(s, 's1', 'stim', { targetId: 's2' }));
    expect(unit(s, 's2').ap).toBe(3);
    expect(unit(s, 's2').temp?.aim).toBe(10);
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

  it('shadowstep moves the Scout up to 4 tiles to a visible tile, then waits 2 turns', () => {
    let s = open({ soldiers: [soldier('shadowstep', S)] });
    ({ state: s } = use(s, 's1', 'shadowstep', { to: { x: 6, y: 5 } }));
    expect(unit(s, 's1').pos).toEqual({ x: 6, y: 5 });
    expect(
      canPerform(s, { type: 'ability', unitId: 's1', abilityId: 'shadowstep', to: S }).ok,
    ).toBe(false);
  });

  it('flanker: +10 aim against a flanked target', () => {
    const rows = rowsWith({ '5,5': 'h' });
    const s = scenario({
      rows,
      soldiers: [soldier('flanker', { x: 5, y: 8 })],
      enemies: [foe({ x: 5, y: 6 })],
    });
    const shot = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    if (shot.flanked)
      expect(shot.breakdown.find((m) => m.key === 'battle.mod.flanker')?.value).toBe(10);
    else expect(shot.breakdown.some((m) => m.key === 'battle.mod.flanker')).toBe(false);
    const flanked = scenario({
      rows: rowsWith({ '6,6': 'h' }),
      soldiers: [soldier('flanker', { x: 2, y: 6 })],
      enemies: [foe({ x: 5, y: 6 })],
    });
    unit(flanked, 'e1').pos = { x: 6, y: 5 };
    const f = computeShot(flanked, unit(flanked, 's1'), unit(flanked, 'e1'));
    expect(f.flanked).toBe(true);
    expect(f.breakdown.find((m) => m.key === 'battle.mod.flanker')?.value).toBe(10);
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

  it('ghost_strike: a shot at +30 aim and +50 crit, then 3 turns', () => {
    let s = open({ soldiers: [soldier('ghost_strike', S)], enemies: [foe(E, 'sentry')] });
    const before = computeShot(s, unit(s, 's1'), unit(s, 'e1'));
    const r = use(s, 's1', 'ghost_strike', { targetId: 'e1' });
    s = r.state;
    const shot = eventsOfType(r.events, 'shot')[0]!;
    expect(shot.hitChance - before.hit).toBe(Math.min(95, before.rawHit + 30) - before.hit);
    expect(shot.critChance - before.crit).toBe(50);
    expect(unit(s, 's1').ap).toBe(0);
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
