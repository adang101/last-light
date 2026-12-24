import { describe, expect, it } from 'vitest';
import { buildMissionBattle, buildMissionMap } from '../../src/game/battle/missionBattle';
import { applyAction, getShootTargets, previewShot } from '../../src/shared/battle';
import type { Action, BattleState, SquadMember } from '../../src/shared/battle';
import { startActTwo, storySites } from '../../src/shared/campaign';
import { applyAction as colonyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { briefingOdds, missionBattleSpec } from '../../src/shared/missions';
import type { BattleSpec } from '../../src/shared/missions';
import { act, eventsOfType, rowsWith, scenario, unit } from '../battle/helpers';
import { actOneEnd } from './actTwoPlayer';
import { nextPloughAction } from './ploughBot';

/** The Plough (M4g): three legs and a core; the core waits for two legs; cover is torn up; the mortar falls. */
const machine = (soldiers: { x: number; y: number }[], rows?: string[], seed = 1) =>
  scenario({
    ...(rows ? { rows } : {}),
    seed,
    soldiers: soldiers.map((pos) => ({ classId: 'heavy' as const, pos })),
    enemies: [
      { defId: 'plough_core', pos: { x: 5, y: 2 } },
      { defId: 'plough_leg', pos: { x: 4, y: 2 } },
      { defId: 'plough_leg', pos: { x: 6, y: 2 } },
      { defId: 'plough_leg', pos: { x: 5, y: 1 } },
    ],
  });

/** Kill legs outright (the rules under test are what that changes). */
const without = (s: BattleState, ...ids: string[]): BattleState => {
  const out = structuredClone(s);
  for (const id of ids) {
    const u = unit(out, id);
    u.status = 'dead';
    u.hp = 0;
  }
  return out;
};

describe('the Plough in the battle engine', () => {
  it('has the numbers of the bible', () => {
    const s = machine([{ x: 5, y: 7 }]);
    expect(unit(s, 'e1')).toMatchObject({ hp: 40, shield: 10, armor: 3 });
    for (const id of ['e2', 'e3', 'e4']) expect(unit(s, id)).toMatchObject({ hp: 12, armor: 2 });
    expect(unit(s, 'e1').weapon.damage).toEqual([4, 6]);
  });

  it('keeps its core out of reach until two legs are down', () => {
    const s = machine([{ x: 5, y: 7 }]);
    const shot: Action = { type: 'shoot', unitId: 's1', targetId: 'e1' };
    for (const state of [s, without(s, 'e2')]) {
      expect(getShootTargets(state, 's1').map((u) => u.id)).not.toContain('e1');
      expect(previewShot(state, 's1', 'e1')?.visible).toBe(false);
      expect(applyAction(state, shot)).toMatchObject({
        ok: false,
        error: { key: 'battle.error.core_shielded' },
      });
    }
    const open = without(s, 'e2', 'e3');
    expect(getShootTargets(open, 's1').map((u) => u.id)).toContain('e1');
    expect(applyAction(open, shot).ok).toBe(true);
  });

  it('takes the last leg down with the core', () => {
    let s = without(machine([{ x: 5, y: 7 }]), 'e2', 'e3');
    unit(s, 'e1').hp = 1;
    unit(s, 'e1').shield = 0;
    for (let seed = 1; unit(s, 'e1').status !== 'dead' && seed <= 20; seed++) {
      const copy = { ...structuredClone(s), rngState: seed };
      const r = applyAction(copy, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (r.ok && unit(r.state, 'e1').status === 'dead') s = r.state;
    }
    expect(unit(s, 'e4').status).toBe('dead');
    expect(s.outcome).toBe('victory');
  });

  it('erases the cover around one soldier and drops its mortar there', () => {
    const rows = rowsWith({ '4,7': 'F', '6,8': 'h', '0,0': 'F' });
    const s = machine(
      [
        { x: 5, y: 7 },
        { x: 6, y: 7 },
        { x: 0, y: 9 },
      ],
      rows,
    );
    const r = act(s, { type: 'endTurn' });
    expect(r.state.grid.tiles[7]![4]).toBe('open');
    expect(r.state.grid.tiles[8]![6]).toBe('open');
    expect(r.state.grid.tiles[0]![0]).toBe('full'); // far from anyone: left standing
    expect(eventsOfType(r.events, 'splash')[0]?.targetIds.sort()).toEqual(['s1', 's2']);
    for (const id of ['s1', 's2']) {
      const lost = unit(s, id).hp - unit(r.state, id).hp;
      // 4 to 6, less the armor, which the blast leaves whole
      expect(lost).toBeGreaterThanOrEqual(1);
      expect(lost).toBeLessThanOrEqual(6 - unit(s, id).armor);
      expect(unit(r.state, id).armor).toBe(unit(s, id).armor);
    }
    expect(unit(r.state, 's3').hp).toBe(unit(s, 's3').hp);
  });

  it('plays the same from the same log', () => {
    const setup = machine([{ x: 5, y: 7 }]);
    const r = act(setup, { type: 'endTurn' });
    expect(act(setup, { type: 'endTurn' }).state).toEqual(r.state);
  });
});

/** The finale's mission on a finished Act I colony. */
function finale(seed: number): { s: ColonyState; spec: BattleSpec } {
  let s = actOneEnd(seed);
  startActTwo(s, s.minute);
  s.campaign.phase = 'plough';
  s.campaign.chapter = 9;
  const squad = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, { woundedUntil: 0, fatigueUntil: 0, stationedAt: null });
    delete c.injuredUntil;
    c.roomId = null;
  }
  const hex = s.campaign.sites.plough!;
  const ids = squad.map((c) => c.id);
  const launch = colonyAction(
    s,
    { type: 'launchMission', kind: 'assault', hex, soldierIds: ids, mode: 'manual' },
    s.minute,
  );
  expect(launch.ok).toBe(true);
  s = simulate(launch.state, launch.state.missions[0]!.arriveAt).state;
  return { s, spec: missionBattleSpec(s, s.missions[0]!.id)! };
}

const veterans = (classes: SquadMember['classId'][], rank: string, mark: number) =>
  classes.map((classId, i) => ({
    id: `x${i}`,
    classId,
    rank: rank as BattleSpec['squad'][number]['rank'],
    weaponMark: mark,
    armorMark: mark,
    wounded: false,
    ...(classId === 'heavy' ? { picks: { private: 'shredder', branch: 'demolisher' } } : {}),
    ...(classId === 'marksman' ? { picks: { private: 'deadeye' } } : {}),
  }));

function play(spec: BattleSpec, seed: number, squad: BattleSpec['squad']): BattleState {
  let b = buildMissionBattle({ ...spec, battleSeed: seed, squad }, {});
  for (let guard = 0; b.outcome === 'ongoing' && b.turn <= 60 && guard < 3000; guard++) {
    b = act(b, nextPloughAction(b) ?? { type: 'endTurn' }).state;
  }
  return b;
}

describe('the finale on the map', () => {
  it('is a boss site in the basin, capped at 50% on Auto', () => {
    const { s } = finale(3);
    const site = storySites(s).find((x) => x.id === 'plough')!;
    expect(site).toMatchObject({ open: true, boss: true, kind: 'assault' });
    const m = s.missions[0]!;
    expect(m.story).toBe('plough');
    expect(briefingOdds(s, m, s.minute).chance).toBeLessThanOrEqual(50);
  }, 60_000);

  it('stands the whole machine together on the map, awake from the first turn', () => {
    const { spec } = finale(3);
    for (const seed of [1, 2, 3, 4]) {
      const map = buildMissionMap({ ...spec, battleSeed: seed });
      const pod = map.pods.find((p) => p.units.some((u) => u.defId === 'plough_core'))!;
      expect(pod.units.map((u) => u.defId).sort()).toEqual([
        'plough_core',
        'plough_leg',
        'plough_leg',
        'plough_leg',
      ]);
      const core = pod.units.find((u) => u.defId === 'plough_core')!.pos;
      for (const u of pod.units) {
        expect(Math.max(Math.abs(u.pos.x - core.x), Math.abs(u.pos.y - core.y))).toBeLessThan(4);
      }
      const b = buildMissionBattle({ ...spec, battleSeed: seed }, {});
      expect(b.pods.find((p) => p.id === pod.id)).toMatchObject({ active: true, revealed: true });
    }
  }, 60_000);

  it('can be won: veterans with anti-armor bring the core down', () => {
    const { spec } = finale(3);
    const squad = veterans(
      ['heavy', 'marksman', 'marksman', 'heavy', 'medic', 'engineer'],
      'lieutenant',
      3,
    );
    let won = 0;
    for (const seed of [1000, 1001, 1002]) {
      const b = play(spec, seed, squad);
      if (b.outcome === 'victory') won++;
    }
    expect(won).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it('can be lost: a squad of recruits with rifles is ground down', () => {
    const { spec } = finale(3);
    const squad = veterans(['rifleman', 'rifleman', 'rifleman', 'rifleman'], 'recruit', 1);
    for (const seed of [1000, 1001, 1002, 1003]) {
      const b = play(spec, seed, squad);
      expect(b.outcome, `seed ${seed}`).toBe('defeat');
    }
  }, 60_000);
});
