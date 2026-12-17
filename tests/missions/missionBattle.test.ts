/**
 * Mission battles (M3c part 2): a battle spec becomes a battle on a large generated map with the squad and the
 * garrison, intel marks follow the hex's intel, and a finished battle becomes the colony's result.
 */
import { BOSS_UNITS } from '../../src/data/enemies';
import { describe, expect, it } from 'vitest';
import {
  BATTLE_MAX_MINUTES,
  INTEL_FULL_MINUTES,
  MIN_BATTLE_MINUTES,
} from '../../src/data/missions/balance';
import { BATTLE_MISSION } from '../../src/data/missions/garrison';
import { ENEMIES } from '../../src/data';
import {
  BATTLE_CLASS,
  BATTLE_ENEMY,
  battleResultFrom,
  buildMissionBattle,
  buildMissionMap,
  debriefOf,
  intelMarksOf,
  killsFromLog,
  placeGarrison,
  squadFromSpec,
} from '../../src/game/battle/missionBattle';
import { afterActionModel } from '../../src/game/battle/afterAction';
import { t } from '../../src/i18n';
import { applyAction, parseMap } from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { act, scenario } from '../battle/helpers';
import { missionBattleSpec } from '../../src/shared/missions';
import type { BattleSpec } from '../../src/shared/missions';
import type { MissionKind } from '../../src/shared/colony';
import { baseWithSquad, launch, mission, must, soldier, stepTo, target } from './helpers';

const NAMES = (spec: BattleSpec) =>
  Object.fromEntries(spec.squad.map((s) => [s.id, `Name ${s.id}`]));

/** A colony with `kind` waiting at contact on a fitting hex; returns its spec. */
function contactSpec(kind: MissionKind, intel: 'none' | 'partial' | 'full', seed = 3) {
  const { s, ids } = baseWithSquad(seed);
  const feature = kind === 'capture' ? 'relay' : kind === 'assault' ? 'stronghold' : undefined;
  const key = target(s, 2, 0, 'canyon', feature);
  if (intel === 'full') s.intel[key] = 0;
  if (intel === 'partial') s.intel[key] = -INTEL_FULL_MINUTES - 1;
  let out = must(s, launch(kind, key, ids.slice(0, 4), 'manual'));
  out = stepTo(out, mission(out).arriveAt).state;
  const spec = missionBattleSpec(out, mission(out).id)!;
  return { state: out, spec, ids: ids.slice(0, 4) };
}

describe('the mapping of mission kinds to battle mission types', () => {
  it('Capture is the capture node; Assault, Scout and Gather clear the garrison', () => {
    expect(BATTLE_MISSION).toEqual({
      scout: 'eliminate',
      gather: 'eliminate',
      capture: 'capture_node',
      assault: 'eliminate',
    });
  });
});

describe('a spec becomes a battle', () => {
  const kinds: MissionKind[] = ['scout', 'gather', 'capture', 'assault'];
  const levels = ['none', 'partial', 'full'] as const;
  for (const kind of kinds) {
    for (const intel of levels) {
      it(`${kind} with ${intel} intel: a ${kind === 'capture' ? 'node' : 'clear'} battle on a large map`, () => {
        const { spec, ids } = contactSpec(kind, intel);
        expect(spec.intel).toBe(intel);
        const map = buildMissionMap(spec);
        expect(map.width).toBeGreaterThanOrEqual(56);
        expect(map.height).toBeGreaterThanOrEqual(56);
        expect(map.biome).toBe(spec.biome);
        expect(map.mission?.type).toBe(spec.missionType);
        // The garrison, unit for unit, on walkable tiles away from the landing zone.
        const garrisonUnits = spec.pods.reduce((n, p) => n + p.length, 0);
        const mapUnits = map.pods.flatMap((p) => p.units);
        expect(mapUnits).toHaveLength(garrisonUnits);
        const grid = parseMap(map);
        const seen = new Set<string>();
        for (const u of mapUnits) {
          expect(grid.tiles[u.pos.y]?.[u.pos.x], `${u.pos.x},${u.pos.y}`).toMatch(
            /^(open|high|hazard)$/,
          );
          const k = `${u.pos.x},${u.pos.y}`;
          expect(seen.has(k)).toBe(false);
          seen.add(k);
          expect(ENEMIES.find((e) => e.id === u.defId)?.hp).toBeGreaterThan(0);
          for (const lz of map.landingZone ?? [])
            expect(Math.max(Math.abs(lz.x - u.pos.x), Math.abs(lz.y - u.pos.y))).toBeGreaterThan(8);
        }
        // The squad is the actual soldiers.
        const state = buildMissionBattle(spec, NAMES(spec));
        const soldiers = state.units.filter((u) => u.team === 'player');
        expect(soldiers.map((u) => u.id)).toEqual(ids);
        expect(soldiers.map((u) => u.callsign)).toEqual(ids.map((id) => `Name ${id}`));
        expect(soldiers.map((u) => u.classId)).toEqual(
          spec.squad.map((s) => BATTLE_CLASS[s.classId].classId),
        );
        expect(state.seed).toBe(spec.battleSeed);
        expect(state.mission?.type).toBe(spec.missionType);
        if (kind === 'capture') {
          expect(state.mission?.objective).toMatchObject({ kind: 'interact', thenExtract: false });
          expect(state.pods.some((p) => p.guard)).toBe(true);
        } else expect(state.mission?.objective.kind).toBe('eliminate');
      });
    }
  }

  it('is deterministic: the same spec gives the same map and battle', () => {
    const { spec } = contactSpec('assault', 'none', 5);
    const a = buildMissionBattle(spec, NAMES(spec));
    const b = buildMissionBattle(structuredClone(spec), NAMES(spec));
    expect(b).toEqual(a);
    const other = { ...spec, battleSeed: spec.battleSeed + 1 };
    expect(buildMissionMap(other).rows).not.toEqual(buildMissionMap(spec).rows);
  });

  it('a wounded soldier starts at half health; an Engineer fights as a rifleman with an Engineer label', () => {
    const { state, spec } = contactSpec('capture', 'none');
    soldier(state, spec.squad[0]!.id).woundedUntil = state.minute + 100;
    const woundedSpec = missionBattleSpec(state, spec.missionId)!;
    expect(woundedSpec.squad[0]!.wounded).toBe(true);
    const battle = buildMissionBattle(woundedSpec, NAMES(woundedSpec));
    const [first, , , engineer] = battle.units.filter((u) => u.team === 'player');
    expect(first!.hp).toBe(Math.ceil(first!.maxHp / 2));
    expect(engineer!.classId).toBe('rifleman');
    expect(engineer!.nameKey).toBe('class.engineer.name');
    expect(squadFromSpec(woundedSpec, {}).map((m) => m.callsign)).toEqual(
      woundedSpec.squad.map((s) => s.id),
    );
  });

  it('High trust adds its aim and Will to every soldier; an old spec without bonuses changes nothing', () => {
    const { spec } = contactSpec('scout', 'none');
    const plain = buildMissionBattle(spec, NAMES(spec)).units.filter((u) => u.team === 'player');
    const boosted = buildMissionBattle(
      { ...spec, bonuses: { aim: 5, will: 10, hackTurns: 2 } },
      NAMES(spec),
    ).units.filter((u) => u.team === 'player');
    expect(boosted.length).toBeGreaterThan(0);
    boosted.forEach((u, i) => {
      expect(u.aim).toBe(plain[i]!.aim + 5);
      expect(u.will).toBe(plain[i]!.will + 10);
    });
    const old = { ...spec } as Partial<BattleSpec>;
    delete old.bonuses;
    const legacy = buildMissionBattle(old as BattleSpec, NAMES(spec)).units.filter(
      (u) => u.team === 'player',
    );
    expect(legacy.map((u) => u.aim)).toEqual(plain.map((u) => u.aim));
  });

  it('an unavailable enemy fights as the nearest one the battle has, one unit for one', () => {
    for (const id of Object.keys(BATTLE_ENEMY)) {
      expect(
        [...ENEMIES, ...BOSS_UNITS].find((e) => e.id === BATTLE_ENEMY[id])?.hp,
      ).toBeGreaterThan(0);
    }
    const map = buildMissionMap(contactSpec('assault', 'none').spec);
    const grid = placeGarrison(map, [
      ['hierarch', 'walker', 'colossus', 'skiff', 'stalker', 'mote'],
    ]);
    expect(grid).toHaveLength(1);
    expect(grid[0]!.units.map((u) => u.defId)).toEqual([
      'warden',
      'warden',
      'warden',
      'warden',
      'warden',
      'mote',
    ]);
  });

  it('more garrison pods than map positions: the extra pods join the others, no unit is lost', () => {
    const map = buildMissionMap(contactSpec('gather', 'none').spec);
    const many = Array.from({ length: 11 }, () => ['skitter', 'mote'] as const);
    const pods = placeGarrison(map, many);
    expect(pods.flatMap((p) => p.units)).toHaveLength(22);
    expect(pods.length).toBeLessThanOrEqual(map.pods.length);
  });
});

describe('intel marks', () => {
  const marksFor = (kind: MissionKind, intel: 'none' | 'partial' | 'full') => {
    const { spec } = contactSpec(kind, intel);
    const state = buildMissionBattle(spec, NAMES(spec));
    return { spec, state, marks: intelMarksOf(spec, state) };
  };

  it('none marks nothing', () => {
    const { marks } = marksFor('capture', 'none');
    expect(marks).toEqual({ level: 'none', objective: null, podCount: null, pods: [] });
  });

  it('partial marks the objective and how many pods, not where they are or what they are', () => {
    const { marks, state } = marksFor('capture', 'partial');
    const terminal = state.pois!.find((p) => p.tag === 'terminal')!;
    expect(marks.objective).toEqual(terminal.pos);
    expect(marks.podCount).toBe(state.pods.length);
    expect(marks.pods).toEqual([]);
  });

  it('full reveals every pod: where it stands and what is in it', () => {
    const { marks, state } = marksFor('capture', 'full');
    expect(marks.pods).toHaveLength(state.pods.length);
    for (const mark of marks.pods) {
      const pod = state.pods.find((p) => p.id === mark.id)!;
      expect(mark.units).toEqual(
        pod.unitIds.map((id) => state.units.find((u) => u.id === id)!.defId),
      );
    }
  });

  it('an eliminate mission has no objective to mark', () => {
    const { marks } = marksFor('assault', 'full');
    expect(marks.objective).toBeNull();
    expect(marks.podCount).not.toBeNull();
  });
});

describe('the result builder', () => {
  function ended(
    mutate: (s: BattleState) => void,
    outcome: BattleState['outcome'],
    kind: MissionKind = 'gather',
  ) {
    const { spec } = contactSpec(kind, 'none');
    const state = buildMissionBattle(spec, NAMES(spec));
    mutate(state);
    state.outcome = outcome;
    state.phase = 'ended';
    return { spec, state };
  }
  const by = (s: BattleState, i: number) => s.units.filter((u) => u.team === 'player')[i]!;

  it('a victory is a success; killed soldiers are dead, evacuated ones alive, hurt ones wounded', () => {
    const { spec, state } = ended((s) => {
      for (const u of s.units) if (u.team === 'enemy') u.status = 'dead';
      by(s, 0).status = 'dead';
      by(s, 0).hp = 0;
      by(s, 1).status = 'evacuated';
      by(s, 2).hp = Math.floor(by(s, 2).maxHp / 2);
    }, 'victory');
    const r = battleResultFrom(state, spec, { [spec.squad[1]!.id]: 3 });
    expect(r.outcome).toBe('success');
    expect(r.battleSeed).toBe(spec.battleSeed);
    expect(r.soldiers.map((x) => [x.dead, x.wounded])).toEqual([
      [true, false],
      [false, false],
      [false, true],
      [false, false],
    ]);
    expect(r.soldiers[0]).toMatchObject({ hp: 0, dead: true });
    expect(r.soldiers[1]).toMatchObject({ dead: false, wounded: false, kills: 3 });
    expect(r.soldiers[2]).toMatchObject({ dead: false, wounded: true });
    for (const x of r.soldiers) expect(x.hp).toBeLessThanOrEqual(x.maxHp);
  });

  it('a downed soldier is saved by a win and lost when the squad leaves them behind', () => {
    const down = (s: BattleState) => {
      by(s, 0).status = 'downed';
      by(s, 0).hp = 0;
      by(s, 1).status = 'evacuated';
    };
    const won = ended((s) => {
      down(s);
      for (const u of s.units) if (u.team === 'enemy') u.status = 'dead';
    }, 'victory');
    expect(battleResultFrom(won.state, won.spec, {}).soldiers[0]).toMatchObject({
      dead: false,
      wounded: true,
      hp: 1,
    });
    const aborted = ended(down, 'aborted');
    const r = battleResultFrom(aborted.state, aborted.spec, {});
    expect(r.soldiers[0]).toMatchObject({ dead: true, hp: 0 });
    expect(r.soldiers[1]).toMatchObject({ dead: false });
  });

  it('a pull-out is partial after beating half the garrison, a failure before; a defeat is a failure', () => {
    const half = ended((s) => {
      const foes = s.units.filter((u) => u.team === 'enemy');
      foes.slice(0, Math.ceil(foes.length / 2)).forEach((u) => (u.status = 'dead'));
      by(s, 0).status = 'evacuated';
    }, 'aborted');
    expect(battleResultFrom(half.state, half.spec, {}).outcome).toBe('partial');
    const none = ended((s) => (by(s, 0).status = 'evacuated'), 'aborted');
    expect(battleResultFrom(none.state, none.spec, {}).outcome).toBe('failure');
    const lost = ended(
      (s) => s.units.forEach((u) => u.team === 'player' && (u.status = 'dead')),
      'defeat',
    );
    const r = battleResultFrom(lost.state, lost.spec, {});
    expect(r.outcome).toBe('failure');
    expect(r.soldiers.every((x) => x.dead)).toBe(true);
  });

  it('a soldier who started wounded and was not healed is still wounded', () => {
    const { state: colony, spec: s0 } = contactSpec('gather', 'none');
    soldier(colony, s0.squad[0]!.id).woundedUntil = colony.minute + 50;
    const spec = missionBattleSpec(colony, s0.missionId)!;
    const state = buildMissionBattle(spec, NAMES(spec));
    state.outcome = 'victory';
    for (const u of state.units) if (u.team === 'enemy') u.status = 'dead';
    expect(battleResultFrom(state, spec, {}).soldiers[0]).toMatchObject({
      wounded: true,
      dead: false,
    });
  });

  it('counts kills from the action log, by who fired the shot that killed', () => {
    const initial = scenario({
      soldiers: [
        { classId: 'rifleman', pos: { x: 2, y: 2 } },
        { classId: 'marksman', pos: { x: 3, y: 2 } },
      ],
      enemies: [
        { defId: 'mote', pos: { x: 5, y: 2 }, active: false },
        { defId: 'mote', pos: { x: 6, y: 5 }, active: false },
      ],
    });
    const log: Action[] = [];
    const credited: Record<string, number> = {};
    let state = initial;
    for (let i = 0; i < 12 && state.outcome === 'ongoing'; i++) {
      const shooter = i % 2 === 0 ? 's1' : 's2';
      const target = state.units.find((u) => u.team === 'enemy' && u.status === 'active');
      if (!target) break;
      const action: Action = { type: 'shoot', unitId: shooter, targetId: target.id };
      const r = applyAction(state, action);
      if (!r.ok) {
        const end = act(state, { type: 'endTurn' });
        log.push({ type: 'endTurn' });
        state = end.state;
        continue;
      }
      log.push(action);
      if (r.events.some((e) => e.type === 'unit_died' && e.unitId === target.id))
        credited[shooter] = (credited[shooter] ?? 0) + 1;
      state = r.state;
    }
    const dead = state.units.filter((u) => u.team === 'enemy' && u.status === 'dead').length;
    expect(dead).toBeGreaterThan(0);
    const kills = killsFromLog(initial, log);
    expect(kills).toEqual(credited);
    expect(Object.values(kills).reduce((a, b) => a + b, 0)).toBe(dead);
    expect(killsFromLog(initial, [])).toEqual({});
  });

  it('credits a mote burst to whoever killed the mote', () => {
    // Two motes side by side: killing the first bursts onto the second, which dies of the burst.
    let found = 0;
    for (let seed = 1; seed < 400 && found === 0; seed++) {
      const initial = scenario({
        seed,
        soldiers: [{ classId: 'marksman', pos: { x: 2, y: 2 } }],
        enemies: [
          { defId: 'mote', pos: { x: 5, y: 2 }, active: false },
          { defId: 'mote', pos: { x: 6, y: 2 }, active: false },
        ],
      });
      initial.units.find((u) => u.id === 'e2')!.hp = 1; // the burst (1 damage) finishes it
      const action: Action = { type: 'shoot', unitId: 's1', targetId: 'e1' };
      const r = applyAction(initial, action);
      if (!r.ok) continue;
      const burstDeaths = r.events.filter((e) => e.type === 'unit_died' && e.cause === 'burst');
      if (burstDeaths.length === 0) continue;
      found++;
      expect(killsFromLog(initial, [action])).toEqual({ s1: 1 + burstDeaths.length });
    }
    expect(found).toBe(1); // some seed lets the shot kill and burst: the property is not vacuous
  });

  it('the debrief runs the result through the colony rules: XP, loot, wounds, rank-ups', () => {
    const { state: colony, spec } = contactSpec('gather', 'none');
    const opened = must(colony, { type: 'openBattle', missionId: spec.missionId });
    const names = NAMES(spec);
    const battle = buildMissionBattle(spec, names);
    for (const u of battle.units) if (u.team === 'enemy') u.status = 'dead';
    battle.outcome = 'victory';
    battle.turn = 6;
    soldier(opened, spec.squad[0]!.id).xp = 99; // 1 short of Private: any XP promotes
    const result = battleResultFrom(battle, spec, { [spec.squad[0]!.id]: 2 });
    const d = debriefOf(opened, spec, result, battle, names)!;
    expect(d).not.toBeNull();
    expect(d.outcome).toBe('success');
    expect(d.loot).toEqual({ alloys: 80, rations: 60, salvage: 5 });
    expect(d.soldiers[0]).toMatchObject({ kills: 2, xp: 25 + 20, promotedTo: 'private' });
    expect(d.soldiers[1]).toMatchObject({ kills: 0, xp: 25, promotedTo: null });
    const model = afterActionModel(d, 3);
    expect(model.title).toBe(t('battle.after.victory'));
    expect(model.rows).toHaveLength(4);
    expect(model.rows[0]!.detail).toContain(
      t('battle.after.promoted', { rank: t('rank.private.name') }),
    );
    expect(model.note).toBe(t('battle.after.filing', { minutes: 3 }));
    expect(afterActionModel(d, 0).note).toBe(t('battle.after.filed'));
    expect(d.expired).toBe(false);
    // The debrief is worked out at the later of the floor and now; past the 24-hour cap the mission has
    // auto-resolved, the result will not apply, and the report says so.
    const openedAt = opened.missions[0]!.openedAt!;
    const later = debriefOf(
      opened,
      spec,
      result,
      battle,
      names,
      openedAt + MIN_BATTLE_MINUTES + 30,
    )!;
    expect(later).toMatchObject({ expired: false, outcome: 'success' });
    const late = debriefOf(opened, spec, result, battle, names, openedAt + BATTLE_MAX_MINUTES)!;
    expect(late.expired).toBe(true);
    expect(late.soldiers[0]).toMatchObject({ kills: 2, xp: 25 + 20 }); // what it would have been
    expect(afterActionModel(late, 0).note).toBe(t('battle.after.expired'));
    // A mission that is gone gives no debrief.
    const gone = { ...opened, missions: [] };
    expect(debriefOf(gone, spec, result, battle, names)).toBeNull();
  });
});
