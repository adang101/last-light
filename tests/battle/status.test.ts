import { describe, expect, it } from 'vitest';
import { act, eventsOfType, scenario, unit } from './helpers';
import { M1_SKIRMISH_SMALL as M1_SKIRMISH } from '../../src/data';
import {
  applyAction,
  canPerform,
  createBattle,
  getAvailableActions,
} from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';

function squadScenario(extra: Partial<Parameters<typeof scenario>[0]> = {}): BattleState {
  return scenario({
    soldiers: [
      { classId: 'rifleman', pos: { x: 4, y: 5 } },
      { classId: 'medic', pos: { x: 5, y: 5 } },
      { classId: 'heavy', pos: { x: 6, y: 5 } },
    ],
    enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    ...extra,
  });
}

function down(s: BattleState, id: string): void {
  const u = unit(s, id);
  u.status = 'downed';
  u.hp = 0;
  u.bleedTurns = 3;
  u.ap = 0;
}

describe('bleeding out', () => {
  it('a downed soldier dies after 3 turns', () => {
    let s = squadScenario();
    down(s, 's1');
    s = act(s, { type: 'endTurn' }).state;
    expect(unit(s, 's1')).toMatchObject({ status: 'downed', bleedTurns: 2 });
    s = act(s, { type: 'endTurn' }).state;
    expect(unit(s, 's1')).toMatchObject({ status: 'downed', bleedTurns: 1 });
    const last = act(s, { type: 'endTurn' });
    expect(unit(last.state, 's1').status).toBe('dead');
    expect(eventsOfType(last.events, 'unit_died')[0]).toMatchObject({
      unitId: 's1',
      cause: 'bleed_out',
    });
    expect(eventsOfType(last.events, 'bleed_tick')).toHaveLength(1);
  });

  it('an adjacent ally revives for 1 AP and the bleeding stops', () => {
    let s = squadScenario();
    down(s, 's1');
    s = act(s, { type: 'endTurn' }).state;
    const r = act(s, { type: 'revive', unitId: 's2', targetId: 's1' });
    expect(unit(r.state, 's1')).toMatchObject({ status: 'active', hp: 1, bleedTurns: null, ap: 0 });
    expect(unit(r.state, 's2').ap).toBe(1);
    expect(eventsOfType(r.events, 'revived')).toHaveLength(1);
    let t = r.state;
    for (let i = 0; i < 4; i++) t = act(t, { type: 'endTurn' }).state;
    expect(unit(t, 's1').status).toBe('active');
  });

  it('revive needs adjacency and a downed target', () => {
    const s = squadScenario();
    down(s, 's3');
    expect(canPerform(s, { type: 'revive', unitId: 's1', targetId: 's3' })).toMatchObject({
      ok: false,
      error: { key: 'battle.error.out_of_range' },
    });
    expect(canPerform(s, { type: 'revive', unitId: 's2', targetId: 's1' }).ok).toBe(false);
    expect(canPerform(s, { type: 'revive', unitId: 's2', targetId: 's3' }).ok).toBe(true);
    // A downed soldier cannot act.
    expect(canPerform(s, { type: 'hunker', unitId: 's3' })).toMatchObject({ ok: false });
  });

  it('the battle is lost once every soldier is down', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 4, y: 5 } }],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    });
    unit(s, 's1').hp = 1;
    s.grid.tiles[5]![4] = 'hazard';
    const r = act(s, { type: 'endTurn' });
    expect(r.state.outcome).toBe('defeat');
    expect(r.state.phase).toBe('ended');
    expect(eventsOfType(r.events, 'battle_ended')).toEqual([
      { type: 'battle_ended', outcome: 'defeat' },
    ]);
    expect(applyAction(r.state, { type: 'endTurn' }).ok).toBe(false);
  });
});

describe('medkit', () => {
  it('heals 4 (capped), costs a charge and 1 AP', () => {
    const s = squadScenario();
    const max = unit(s, 's1').maxHp;
    unit(s, 's1').hp = 2;
    const r = act(s, { type: 'useItem', unitId: 's2', item: 'medkit', targetId: 's1' });
    expect(unit(r.state, 's1').hp).toBe(6);
    expect(unit(r.state, 's2')).toMatchObject({ medkits: 1, ap: 1 });
    expect(eventsOfType(r.events, 'healed')[0]).toMatchObject({ amount: 4 });
    unit(r.state, 's1').hp = max - 2;
    const r2 = act(r.state, { type: 'useItem', unitId: 's2', item: 'medkit', targetId: 's1' });
    expect(unit(r2.state, 's1').hp).toBe(max);
  });

  it('stabilizes a downed soldier at range', () => {
    const s = squadScenario();
    down(s, 's3');
    const r = act(s, { type: 'useItem', unitId: 's2', item: 'medkit', targetId: 's3' });
    expect(unit(r.state, 's3')).toMatchObject({ status: 'active', hp: 2, bleedTurns: null });
  });

  it('rejects full-health targets, out of range, and non-medics', () => {
    const s = squadScenario();
    expect(
      canPerform(s, { type: 'useItem', unitId: 's2', item: 'medkit', targetId: 's1' }),
    ).toMatchObject({
      error: { key: 'battle.error.full_hp' },
    });
    unit(s, 's1').hp = 1;
    expect(
      canPerform(s, { type: 'useItem', unitId: 's1', item: 'medkit', targetId: 's1' }),
    ).toMatchObject({
      error: { key: 'battle.error.no_item' },
    });
    unit(s, 's2').pos = { x: 0, y: 9 };
    expect(
      canPerform(s, { type: 'useItem', unitId: 's2', item: 'medkit', targetId: 's1' }),
    ).toMatchObject({
      error: { key: 'battle.error.out_of_range' },
    });
  });
});

describe('ammo, hunker, available actions', () => {
  it('shooting spends ammo and ends the turn; reload restores it for 1 AP', () => {
    let s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'skitter', pos: { x: 5, y: 5 }, active: false }],
    });
    s = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' }).state;
    expect(unit(s, 's1')).toMatchObject({ ammo: 3, ap: 0 });
    s = act(s, { type: 'endTurn' }).state;
    unit(s, 's1').ammo = 0;
    expect(canPerform(s, { type: 'shoot', unitId: 's1', targetId: 'e1' })).toMatchObject({
      error: { key: 'battle.error.no_ammo' },
    });
    s = act(s, { type: 'reload', unitId: 's1' }).state;
    expect(unit(s, 's1')).toMatchObject({ ammo: 4, ap: 1 });
    expect(canPerform(s, { type: 'reload', unitId: 's1' })).toMatchObject({
      error: { key: 'battle.error.full_ammo' },
    });
  });

  it('hunker and overwatch reset at the start of the next player turn', () => {
    let s = squadScenario();
    s = act(s, { type: 'hunker', unitId: 's1' }).state;
    s = act(s, { type: 'overwatch', unitId: 's3' }).state;
    expect(unit(s, 's1').hunkered).toBe(true);
    s = act(s, { type: 'endTurn' }).state;
    expect(unit(s, 's1')).toMatchObject({ hunkered: false, ap: 2 });
    expect(unit(s, 's3').overwatch).toBe(false);
    expect(s.turn).toBe(2);
  });

  it('getAvailableActions lists targets and reasons', () => {
    const s = scenario({
      soldiers: [
        { classId: 'medic', pos: { x: 4, y: 5 } },
        { classId: 'rifleman', pos: { x: 5, y: 5 } },
      ],
      enemies: [{ defId: 'skitter', pos: { x: 8, y: 5 } }],
    });
    unit(s, 's2').hp = 3;
    const opts = getAvailableActions(s, 's1');
    const byType = Object.fromEntries(opts.map((o) => [o.type, o]));
    expect(byType.shoot).toMatchObject({ available: true, targets: ['e1'], apCost: 1 });
    expect(byType.useItem).toMatchObject({ available: true, targets: ['s2'] });
    expect(byType.reload).toMatchObject({ available: false, reasonKey: 'battle.error.full_ammo' });
    expect(byType.revive).toMatchObject({ available: false, reasonKey: 'battle.error.no_targets' });
    expect(byType.dash.apCost).toBe(2);
    unit(s, 's1').ap = 1;
    expect(getAvailableActions(s, 's1').find((o) => o.type === 'dash')).toMatchObject({
      available: false,
    });
  });
});

describe('panic', () => {
  function hazardDown(will: number): {
    state: BattleState;
    events: ReturnType<typeof act>['events'];
  } {
    const s = squadScenario();
    s.grid.tiles[5]![4] = 'hazard';
    unit(s, 's1').hp = 1; // the hazard downs it at the end of the turn
    unit(s, 's2').will = will;
    unit(s, 's3').will = 100;
    return act(s, { type: 'endTurn' });
  }

  it('an ally going down within 6 tiles forces a Will roll; failure panics', () => {
    const r = hazardDown(0);
    const checks = eventsOfType(r.events, 'will_check');
    expect(checks.map((c) => [c.unitId, c.success])).toEqual([
      ['s2', false],
      ['s3', true],
    ]);
    expect(eventsOfType(r.events, 'panicked')).toEqual([{ type: 'panicked', unitId: 's2' }]);
    // The panicked soldier acts on its own on their next turn (flees and hunkers), then recovers.
    expect(eventsOfType(r.events, 'panic_acted')).toHaveLength(1);
    expect(unit(r.state, 's2')).toMatchObject({ panicked: false, hunkered: true, ap: 0 });
    expect(unit(r.state, 's3').ap).toBe(2);
  });

  it('a successful Will roll keeps the soldier in control', () => {
    const r = hazardDown(100);
    expect(eventsOfType(r.events, 'panicked')).toHaveLength(0);
    expect(unit(r.state, 's2').ap).toBe(2);
  });

  it('panic only reaches soldiers within 6 tiles', () => {
    const s = scenario({
      soldiers: [
        { classId: 'rifleman', pos: { x: 0, y: 0 } },
        { classId: 'medic', pos: { x: 9, y: 9 } },
      ],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 5 }, active: false }],
    });
    s.grid.tiles[0]![0] = 'hazard';
    unit(s, 's1').hp = 1;
    unit(s, 's2').will = 0;
    const r = act(s, { type: 'endTurn' });
    expect(eventsOfType(r.events, 'will_check')).toHaveLength(0);
  });
});

describe('Vael behaviours', () => {
  it('a mote bursts for 1 on death, hitting adjacent units', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = scenario({
        soldiers: [
          { classId: 'rifleman', pos: { x: 2, y: 5 } },
          { classId: 'heavy', pos: { x: 6, y: 6 } },
        ],
        enemies: [{ defId: 'mote', pos: { x: 5, y: 5 }, active: false }],
        seed,
      });
      const mote = unit(s, 'e1');
      mote.hp = 1;
      mote.defense = -100;
      const hp = unit(s, 's2').hp;
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (unit(r.state, 'e1').status !== 'dead') continue;
      expect(eventsOfType(r.events, 'burst')).toEqual([
        { type: 'burst', unitId: 'e1', targetIds: ['s2'] },
      ]);
      expect(unit(r.state, 's2').hp).toBe(hp - 1);
      expect(unit(r.state, 's1').hp).toBe(unit(r.state, 's1').maxHp);
      return;
    }
    throw new Error('mote never died');
  });

  it('skitters flee when their Warden leader dies, and shoot only when cornered', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = createBattle({ seed, map: M1_SKIRMISH });
      s.pods[1]!.active = true;
      unit(s, 's1').pos = { x: 6, y: 3 };
      const warden = unit(s, 'e4');
      expect(warden.defId).toBe('warden');
      warden.hp = 1;
      warden.shield = 0;
      warden.defense = -100;
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e4' });
      if (unit(r.state, 'e4').status !== 'dead') continue;
      expect(eventsOfType(r.events, 'enemy_fleeing')).toEqual([
        { type: 'enemy_fleeing', unitId: 'e5' },
      ]);
      expect(unit(r.state, 'e5').fleeing).toBe(true);
      const before = unit(r.state, 'e5').pos;
      const e = act(r.state, { type: 'endTurn' });
      const after = unit(e.state, 'e5').pos;
      const d2 = (p: { x: number; y: number }) => (p.x - 6) ** 2 + (p.y - 3) ** 2;
      expect(d2(after)).toBeGreaterThan(d2(before));
      expect(eventsOfType(e.events, 'shot').filter((x) => x.attackerId === 'e5')).toHaveLength(0);
      return;
    }
    throw new Error('warden never died');
  });
});
