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
import { pickMark } from '../../src/shared/battle/plough';
import { PLOUGH_REACH } from '../../src/shared/battle/constants';
import { storyBriefRows } from '../../src/game/squads/briefingModel';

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

const squadOf = (
  classes: SquadMember['classId'][],
  rank: string,
  weaponMark: number,
  armorMark = weaponMark,
) =>
  classes.map((classId, i) => ({
    id: `x${i}`,
    classId,
    rank: rank as BattleSpec['squad'][number]['rank'],
    weaponMark,
    armorMark,
    wounded: false,
    ...(classId === 'heavy' && rank !== 'recruit'
      ? { picks: { private: 'shredder', branch: 'demolisher' } }
      : {}),
    ...(classId === 'marksman' && rank !== 'recruit' ? { picks: { private: 'deadeye' } } : {}),
  }));

function play(spec: BattleSpec, seed: number, squad: BattleSpec['squad']): BattleState {
  let b = buildMissionBattle({ ...spec, battleSeed: seed, squad }, {});
  for (let guard = 0; b.outcome === 'ongoing' && b.turn <= 60 && guard < 3000; guard++) {
    b = act(b, nextPloughAction(b) ?? { type: 'endTurn' }).state;
  }
  return b;
}

/**
 * Battles won, in percent, over 48 seeds, in the colony the gate's player brings to the Plough: Hale's trust High
 * (+10 Will) and the Alert at Act II's cap.
 */
const BATTLES = 48;
function winRate(squad: BattleSpec['squad']): number {
  const { spec } = finale(3);
  const there = { ...spec, alertTier: 3, bonuses: { ...spec.bonuses!, will: 10 } };
  let won = 0;
  for (let i = 0; i < BATTLES; i++) {
    if (play(there, 1000 + i, squad).outcome === 'victory') won++;
  }
  return Math.round((100 * won) / BATTLES);
}

const HEAVY_SQUAD: SquadMember['classId'][] = ['heavy', 'heavy', 'marksman', 'marksman', 'medic'];
/** The gate's squad as it arrives: a Lieutenant in Mk II, Sergeants in Mk I, one Heavy, no picks. */
const unprepared = () =>
  squadOf(['rifleman', 'heavy', 'marksman', 'rifleman', 'rifleman'], 'sergeant', 1).map((m, i) => ({
    ...m,
    picks: undefined,
    ...(i === 0 ? { rank: 'lieutenant' as const, weaponMark: 2, armorMark: 2 } : {}),
  }));
const recruits = () =>
  squadOf(['rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman'], 'recruit', 1);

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

  it.each([
    ['an unprepared squad', unprepared, 35, 55],
    [
      'a prepared squad (Sergeants, Mk II, two Heavies)',
      () => squadOf(HEAVY_SQUAD, 'sergeant', 2),
      60,
      85,
    ],
    ['a well prepared squad (Mk III armor)', () => squadOf(HEAVY_SQUAD, 'sergeant', 2, 3), 86, 100],
    ['five recruits', recruits, 0, 9],
    [
      'recruits re-equipped in Mk II after a wipe',
      () => squadOf(HEAVY_SQUAD, 'recruit', 2),
      20,
      100,
    ],
  ] as const)(
    'is won by %s as often as the gear and training say',
    (_, squad, least, most) => {
      const rate = winRate(squad());
      console.info(`Plough: ${_}: ${rate}% of ${BATTLES}`);
      expect(rate).toBeGreaterThanOrEqual(least);
      expect(rate).toBeLessThanOrEqual(most);
    },
    60_000,
  );

  it('mortars nobody standing beyond its reach', () => {
    const s = machine([{ x: 5, y: 9 }]);
    const core = unit(s, 'e1');
    core.pos = { x: 5, y: 9 - PLOUGH_REACH - 1 }; // the pick reads positions alone
    expect(pickMark(s, core)).toBeNull();
    core.pos = { x: 5, y: 9 - PLOUGH_REACH };
    expect(pickMark(s, core)?.id).toBe('s1');
  });

  it('is judged on Auto by the squad that goes', () => {
    const { s } = finale(3);
    const m = s.missions[0]!;
    const odds = (rank: 'recruit' | 'sergeant', mark: number) => {
      const t = structuredClone(s);
      for (const id of m.soldierIds) {
        const r = t.colonists.find((c) => c.id === id)!.soldier!;
        Object.assign(r, { classId: 'rifleman', rank, weaponMark: mark, armorMark: mark });
        r.woundedUntil = 0;
      }
      return briefingOdds(t, m, t.minute).chance;
    };
    expect(odds('recruit', 1)).toBeLessThanOrEqual(30);
    expect(odds('sergeant', 2)).toBeGreaterThanOrEqual(45);
    expect(odds('sergeant', 2)).toBeLessThanOrEqual(50);
  }, 60_000);

  it('names its counters on the briefing', () => {
    const { s } = finale(3);
    const rows = storyBriefRows(s, s.campaign.sites.plough!).map((r) =>
      'text' in r ? r.text : '',
    );
    expect(rows.join(' ')).toMatch(/anti-armor/);
    expect(rows.join(' ')).toMatch(/Legs first/);
    expect(rows.join(' ')).toMatch(/Mk II/);
  }, 60_000);
});
