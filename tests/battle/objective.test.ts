import { describe, expect, it } from 'vitest';
import {
  applyAction,
  canPerform,
  createBattle,
  deserializeBattle,
  getAvailableActions,
  objectivePhase,
  replayBattle,
  serializeBattle,
} from '../../src/shared/battle';
import type { Action, BattleMission, BattleState, MapDef, Pos } from '../../src/shared/battle';
import { act, eventsOfType, unit } from './helpers';

const W = 40;
const H = 12;
const LZ: Pos[] = [];
for (let y = 4; y <= 7; y++) for (let x = 1; x <= 3; x++) LZ.push({ x, y });
const TERMINAL: Pos = { x: 30, y: 6 };

function mission(over: Partial<BattleMission> = {}, thenExtract = true): BattleMission {
  return {
    type: 'hack_relay',
    objectiveKey: 'mission.hack_relay.objective',
    objective: {
      kind: 'interact',
      poiId: 'terminal1',
      thenExtract,
      extractionPoiId: 'extraction1',
    },
    ...over,
  };
}

function map(opts: { pods?: MapDef['pods']; mission?: BattleMission } = {}): MapDef {
  return {
    id: 'test_relay',
    nameKey: 'map.m1_skirmish.name',
    width: W,
    height: H,
    rows: Array.from({ length: H }, () => '.'.repeat(W)),
    soldierSpawns: LZ.slice(0, 4),
    landingZone: LZ,
    pods: opts.pods ?? [
      { id: 'g', units: [{ defId: 'mote', pos: { x: 34, y: 2 }, leader: true }] },
    ],
    pois: [
      {
        id: 'terminal1',
        tag: 'terminal',
        pos: TERMINAL,
        area: [TERMINAL],
        labelKey: 'poi.terminal',
      },
      {
        id: 'extraction1',
        tag: 'extraction',
        pos: { x: 2, y: 5 },
        area: LZ,
        labelKey: 'poi.extraction',
      },
    ],
    mission: opts.mission ?? mission(),
  };
}

const teleport = (s: BattleState, id: string, p: Pos) => {
  unit(s, id).pos = { ...p };
};
const interact = (id: string): Action => ({ type: 'interact', unitId: id, poiId: 'terminal1' });
const ids = ['s1', 's2', 's3', 's4'];
const activeIds = (s: BattleState) =>
  s.units.filter((u) => u.team === 'player' && u.status === 'active').map((u) => u.id);

function atTerminal(m: MapDef = map()): BattleState {
  const s = createBattle({ seed: 5, map: m });
  teleport(s, 's1', { x: 29, y: 6 });
  return s;
}

describe('interact objective', () => {
  it('needs the soldier next to the terminal and costs 1 AP', () => {
    const s = createBattle({ seed: 5, map: map() });
    expect(canPerform(s, interact('s1'))).toMatchObject({
      ok: false,
      error: { key: 'battle.error.not_at_poi' },
    });
    expect(canPerform(s, { type: 'interact', unitId: 's1', poiId: 'nope' }).ok).toBe(false);
    const opt = (st: BattleState) =>
      getAvailableActions(st, 's1').find((o) => o.type === 'interact');
    expect(opt(s)).toMatchObject({ available: false, reasonKey: 'battle.error.not_at_poi' });
    const near = atTerminal();
    expect(opt(near)).toMatchObject({ available: true, apCost: 1, targets: ['terminal1'] });
    const r = act(near, interact('s1'));
    expect(unit(r.state, 's1').ap).toBe(1);
    expect(r.state.objectiveDone).toBe(true);
    expect(eventsOfType(r.events, 'interacted')).toHaveLength(1);
    expect(eventsOfType(r.events, 'objective_complete')).toHaveLength(1);
    expect(r.state.outcome).toBe('ongoing');
    expect(objectivePhase(r.state)).toBe('extract');
    expect(canPerform(r.state, interact('s1'))).toMatchObject({
      ok: false,
      error: { key: 'battle.error.objective_done' },
    });
  });

  it('plain eliminate maps still get an evac zone on the landing zone', () => {
    const plain = { ...map(), mission: undefined, pois: undefined } as unknown as MapDef;
    delete (plain as { mission?: unknown }).mission;
    delete (plain as { pois?: unknown }).pois;
    let s = createBattle({ seed: 1, map: plain });
    expect(s.pois?.map((p) => p.tag)).toEqual(['extraction']);
    expect(getAvailableActions(s, 's1').find((o) => o.type === 'evac')).toMatchObject({
      available: true,
    });
    // Everyone out with the enemy alive: aborted, not a victory.
    for (const id of ids) s = act(s, { type: 'evac', unitId: id }).state;
    expect(s.outcome).toBe('aborted');
  });

  it('plain maps have no interact option', () => {
    const plain = { ...map(), mission: undefined, pois: undefined } as unknown as MapDef;
    delete (plain as { mission?: unknown }).mission;
    delete (plain as { pois?: unknown }).pois;
    const s = createBattle({ seed: 1, map: plain });
    expect(getAvailableActions(s, 's1').some((o) => o.type === 'interact')).toBe(false);
    expect(objectivePhase(s)).toBe('eliminate');
  });

  it('evac: needs the zone, costs 1 AP and takes the soldier off the board', () => {
    let s = createBattle({ seed: 5, map: map() });
    const opt = (st: BattleState, id = 's1') =>
      getAvailableActions(st, id).find((o) => o.type === 'evac');
    // The zone exists from turn 1, hack or not.
    expect(opt(s)).toMatchObject({ available: true, apCost: 1, targets: ['extraction1'] });
    teleport(s, 's1', { x: 20, y: 6 });
    expect(opt(s)).toMatchObject({ available: false, reasonKey: 'battle.error.not_in_zone' });
    teleport(s, 's1', { x: 3, y: 4 });
    const r = act(s, { type: 'evac', unitId: 's1' });
    s = r.state;
    expect(unit(s, 's1').status).toBe('evacuated');
    expect(unit(s, 's1').ap).toBe(0);
    expect(eventsOfType(r.events, 'evacuated')).toHaveLength(1);
    expect(s.outcome).toBe('ongoing');
    // Gone: cannot act, is not targetable by medkit, and its tile is free.
    expect(canPerform(s, { type: 'hunker', unitId: 's1' }).ok).toBe(false);
    expect(
      canPerform(s, { type: 'useItem', unitId: 's4', item: 'medkit', targetId: 's1' }).ok,
    ).toBe(false);
    expect(activeIds(s)).toEqual(['s2', 's3', 's4']);
  });

  it('downed soldiers cannot evac', () => {
    const s = createBattle({ seed: 5, map: map() });
    const u = unit(s, 's1');
    u.status = 'downed';
    u.hp = 0;
    u.bleedTurns = 3;
    expect(canPerform(s, { type: 'evac', unitId: 's1' }).ok).toBe(false);
  });

  it('after the hack, evacuating every soldier left standing wins; a downed one is left behind', () => {
    let s = act(atTerminal(), interact('s1')).state;
    expect(s.outcome).toBe('ongoing');
    const down = unit(s, 's4');
    down.status = 'downed';
    down.hp = 0;
    down.bleedTurns = 3;
    teleport(s, 's1', { x: 3, y: 4 });
    for (const id of ['s1', 's2']) s = act(s, { type: 'evac', unitId: id }).state;
    expect(s.outcome).toBe('ongoing');
    const r = act(s, { type: 'evac', unitId: 's3' });
    expect(r.state.outcome).toBe('victory');
    expect(r.state.phase).toBe('ended');
    expect(eventsOfType(r.events, 'battle_ended')[0]).toMatchObject({ outcome: 'victory' });
    expect(canPerform(r.state, { type: 'endTurn' }).ok).toBe(false);
  });

  it('evacuating everyone before the hack aborts: a defeat, but the soldiers survive', () => {
    let s = createBattle({ seed: 5, map: map() });
    for (const id of ids) s = act(s, { type: 'evac', unitId: id }).state;
    expect(s.outcome).toBe('aborted');
    expect(ids.every((id) => unit(s, id).status === 'evacuated')).toBe(true);
  });

  it('no active soldier left and nobody out is a plain defeat', () => {
    const s = createBattle({ seed: 5, map: map() });
    for (const id of ids) {
      const u = unit(s, id);
      u.status = 'downed';
      u.hp = 0;
      u.bleedTurns = 1;
    }
    expect(act(s, { type: 'endTurn' }).state.outcome).toBe('defeat');
  });

  it('a mixed squad: one out, the rest downed, before the hack is aborted', () => {
    let s = createBattle({ seed: 5, map: map() });
    s = act(s, { type: 'evac', unitId: 's1' }).state;
    for (const id of ['s2', 's3', 's4']) {
      const u = unit(s, id);
      u.status = 'downed';
      u.hp = 0;
      u.bleedTurns = 1;
    }
    expect(act(s, { type: 'endTurn' }).state.outcome).toBe('aborted');
  });

  it('standing on the landing zone before the hack wins nothing', () => {
    const s = createBattle({ seed: 5, map: map() });
    const r = act(s, { type: 'hunker', unitId: 's1' });
    expect(r.state.outcome).toBe('ongoing');
  });

  it('clearing the map after the hack also wins; clearing it before does not', () => {
    const s0 = atTerminal();
    unit(s0, 'e1').status = 'dead';
    const r0 = act(s0, { type: 'hunker', unitId: 's2' });
    expect(r0.state.outcome).toBe('ongoing');
    const s1 = atTerminal();
    const hacked = act(s1, interact('s1')).state;
    unit(hacked, 'e1').status = 'dead';
    expect(act(hacked, { type: 'hunker', unitId: 's2' }).state.outcome).toBe('victory');
  });

  it('without extraction the hack alone wins', () => {
    const s = atTerminal(map({ mission: mission({}, false) }));
    const r = act(s, interact('s1'));
    expect(r.state.outcome).toBe('victory');
  });

  it('is lost when every soldier is down, and when the turn limit passes', () => {
    const s = atTerminal();
    for (const id of ids) {
      const u = unit(s, id);
      u.status = 'downed';
      u.hp = 0;
      u.bleedTurns = 1;
    }
    expect(act(s, { type: 'endTurn' }).state.outcome).toBe('defeat');

    let t = createBattle({ seed: 2, map: map({ mission: mission({ turnLimit: 3 }) }) });
    for (let i = 0; i < 2; i++) t = act(t, { type: 'endTurn' }).state;
    expect(t.outcome).toBe('ongoing');
    t = act(t, { type: 'endTurn' }).state;
    expect(t.outcome).toBe('defeat');
  });

  it('survives a save round trip and replays from the action log', () => {
    const m = map();
    let s = createBattle({ seed: 9, map: m });
    const actions: Action[] = [];
    const go = (a: Action) => {
      s = act(s, a).state;
      actions.push(a);
    };
    // Walk s1 next to the terminal over a few turns, hack, then end the turn.
    let guard = 0;
    while (unit(s, 's1').pos.x < 29 && guard++ < 20) {
      const to = { x: Math.min(29, unit(s, 's1').pos.x + 5), y: 6 };
      const dash = canPerform(s, { type: 'dash', unitId: 's1', to }).ok;
      if (canPerform(s, { type: dash ? 'dash' : 'move', unitId: 's1', to }).ok)
        go({ type: dash ? 'dash' : 'move', unitId: 's1', to });
      go({ type: 'endTurn' });
      if (s.outcome !== 'ongoing') break;
    }
    if (s.outcome === 'ongoing' && unit(s, 's1').status === 'active' && unit(s, 's1').pos.x >= 29) {
      go(interact('s1'));
      expect(s.objectiveDone).toBe(true);
    }
    const back = deserializeBattle(serializeBattle(s));
    expect(back).toEqual(s);
    expect(back.mission).toEqual(m.mission);
    expect(replayBattle({ seed: 9, map: m }, actions)).toEqual(s);
  });
});

describe('guard pods', () => {
  const guardMap = (guard: boolean) =>
    map({
      pods: [
        {
          id: 'g',
          units: [
            { defId: 'skitter', pos: { x: 32, y: 8 }, leader: true },
            { defId: 'skitter', pos: { x: 33, y: 8 } },
          ],
          ...(guard ? { guard: { poiId: 'terminal1', radius: 4 } } : {}),
        },
      ],
    });

  const run = (m: MapDef, turns: number): BattleState => {
    let s = createBattle({ seed: 3, map: m });
    // Squad stays on the LZ (beyond the search radius): the awake pod walks toward it unless leashed.
    s.pods[0]!.active = true;
    for (let i = 0; i < turns && s.outcome === 'ongoing'; i++)
      s = act(s, { type: 'endTurn' }).state;
    return s;
  };

  it('an awake guard pod stays near the terminal; an unguarded one marches on the squad', () => {
    const guarded = run(guardMap(true), 6);
    for (const id of ['e1', 'e2']) {
      const u = unit(guarded, id);
      expect(Math.hypot(u.pos.x - TERMINAL.x, u.pos.y - TERMINAL.y)).toBeLessThanOrEqual(6.1);
    }
    expect(guarded.pods[0]!.guard).toMatchObject({ poiId: 'terminal1', radius: 4 });
    const free = run(guardMap(false), 6);
    expect(unit(free, 'e1').pos.x).toBeLessThan(25);
  });

  it('guards go after the squad once the objective is done', () => {
    let s = createBattle({ seed: 3, map: guardMap(true) });
    s.pods[0]!.active = true;
    s.objectiveDone = true;
    teleport(s, 's1', { x: 5, y: 9 });
    for (let i = 0; i < 6; i++) s = act(s, { type: 'endTurn' }).state;
    expect(unit(s, 'e1').pos.x).toBeLessThan(25);
  });
});

describe('applyAction determinism with missions', () => {
  it('same seed and actions give the same state', () => {
    const a = createBattle({ seed: 4, map: map() });
    const b = createBattle({ seed: 4, map: map() });
    expect(applyAction(a, { type: 'endTurn' }).state).toEqual(
      applyAction(b, { type: 'endTurn' }).state,
    );
  });
});
