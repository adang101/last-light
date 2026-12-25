/** The part of a garrison a squad under command meets (bible: "Battles by hand"). */
import { describe, expect, it } from 'vitest';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import {
  HAND_FIELD,
  HAND_FIELD_ACT_ONE,
  HAND_FIELD_ELITE,
  KEL_VAS_HAND,
} from '../../src/data/missions/balance';
import { garrisonPods, garrisonValue } from '../../src/data/missions/garrison';
import { applyAction, KEL_VAS_MOTES } from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import { fieldShare, handField } from '../../src/shared/missions/handField';
import { kelVasSpec, plain } from '../balance/measure';
import { applyAction as colonyAction } from '../../src/shared/colony/actions';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { SITES } from '../../src/data/campaign/chapters';
import { ACT_TWO_SITES } from '../../src/data/campaign/actTwo';
import { colony, squad, STAGE_GEAR } from '../calls/helpers';
import { hexKey } from '../../src/shared/eden/hex';
import { battlePods, ELITE_UNIT } from '../../src/shared/missions/plan';
import type { BattleSpec } from '../../src/shared/missions';

const STORY_SITES = [...SITES, ...ACT_TWO_SITES];

describe('the field of a hand-played battle', () => {
  const full = garrisonPods('capture', 'relay', 1, 1);

  it('keeps no more than the share asks, and no less than the share', () => {
    for (const share of [0.25, 0.4, 0.5, 0.75]) {
      const cut = handField(full, share);
      const whole = garrisonValue(full);
      expect(garrisonValue(cut)).toBeLessThanOrEqual(whole * share);
      // Within one unit of it.
      expect(garrisonValue(cut)).toBeGreaterThan(whole * share - 25);
    }
    expect(handField(full, 1)).toEqual(full);
    expect(handField(full, 0).flat()).toHaveLength(1);
  });

  it('never takes the boss, and weighs the share on its escort', () => {
    const pods = [
      ['mote', 'mote'],
      ['kel_vas', 'warden', 'warden'],
    ];
    expect(handField(pods, 0).flat()).toEqual(['kel_vas']);
    const half = handField(pods, 0.5).flat();
    expect(half).toContain('kel_vas');
    expect(half.length).toBeGreaterThan(1);
  });

  it('leaves an Elite presence its Castellan, however thin the field', () => {
    const state = colony('act2');
    const hex = state.eden.hexes.find((h) => h.revealed && h.feature === undefined)!;
    const mission = { kind: 'gather' as const, hex: hexKey(hex.q, hex.r) };
    const castellans = (share: number, modifiers: 'elite'[]) =>
      battlePods(state, { ...mission, modifiers }, share)
        .flat()
        .filter((u) => u === ELITE_UNIT).length;
    expect(castellans(0.01, [])).toBe(0);
    expect(castellans(0.01, ['elite'])).toBe(1);
  }, 60_000);

  it('gives Act I its own share where one share cannot serve both acts', () => {
    expect(fieldShare('gather', true)).toBe(HAND_FIELD_ACT_ONE.gather);
    expect(fieldShare('gather', false)).toBe(HAND_FIELD.gather);
    expect(fieldShare('capture', true)).toBe(HAND_FIELD.capture);
    // Act I's counterattack comes whole; a later one does not.
    const whole = (stage: 'act1' | 'act2') => {
      let got: BattleSpec | undefined;
      plain(stage, 'defense', 1, 0, (s) => ((got = s), true));
      return got!.pods.flat().length;
    };
    expect(fieldShare('defense', true)).toBe(1);
    expect(whole('act1')).toBeGreaterThan(0);
  }, 60_000);

  it('gives a story mission its own share, whatever its kind, and never fewer than three enemies', () => {
    for (const def of STORY_SITES.filter((x) => x.boss !== true && x.id !== 'plough')) {
      const left = handField(def.pods, fieldShare('story', def.act !== 2)).flat();
      expect([def.id, left.length >= Math.min(3, def.pods.flat().length - 1)]).toEqual([
        def.id,
        true,
      ]);
      expect(garrisonValue([left])).toBeLessThan(garrisonValue(def.pods));
    }
  });

  it('fields a story mission by the story share, not by its kind', () => {
    const s = colony('act1');
    const def = STORY_SITES.find((x) => x.id === 'sentinel_line')!;
    const key = s.eden.hexes
      .filter((h) => h.revealed && !h.feature && !h.improvement)
      .map((h) => hexKey(h.q, h.r))
      .sort()[0]!;
    Object.assign(s.campaign, { mode: 'story', phase: 'chapter', chapter: def.chapter, done: [] });
    s.campaign.won = s.campaign.won.filter((x) => x !== def.id);
    s.campaign.sites[def.id] = key;
    delete s.intel[key];
    const out = colonyAction(
      s,
      {
        type: 'launchMission',
        kind: def.kind,
        hex: key,
        soldierIds: squad(s, STAGE_GEAR.act1),
        mode: 'manual',
      },
      s.minute,
    );
    if (!out.ok) throw new Error(String(out.error));
    const m = out.state.missions.at(-1)!;
    m.status = 'awaiting_battle';
    const spec = missionBattleSpec(out.state, m.id)!;
    expect(spec.story?.site).toBe('sentinel_line');
    expect(spec.pods).toEqual(handField(def.pods, HAND_FIELD.story));
  });

  it('cuts the rest further for an Elite presence, and its Castellan hits less hard by hand', () => {
    const of = (elite: boolean): BattleSpec => {
      let got: BattleSpec | undefined;
      plain('act2', 'gather', 1, 0, (s) => ((got = s), true), 0, elite);
      return got!;
    };
    const [plainOne, elite] = [of(false), of(true)];
    const rest = (s: BattleSpec) =>
      garrisonValue(s.pods.map((p) => p.filter((u) => u !== ELITE_UNIT)));
    expect(rest(elite)).toBeLessThan(rest(plainOne));
    expect(plainOne.elite).toBeUndefined();
    expect(elite.elite).toEqual({ damage: HAND_FIELD_ELITE.damage });
    const hits = (s: BattleSpec) =>
      buildMissionBattle(s, {}).units.find((u) => u.defId === ELITE_UNIT)!.weapon.damage;
    expect(hits(elite)).toEqual([...HAND_FIELD_ELITE.damage]);
    const older = { ...elite };
    delete older.elite;
    expect(hits(older)).toEqual([6, 9]);
  }, 60_000);

  const specOf = (intel: 0 | 1 | 2): BattleSpec => {
    let got: BattleSpec | undefined;
    plain('act2', 'gather', 1, 0, (spec) => ((got = spec), true), intel);
    return got!;
  };

  it('is in the battle the game opens, and smaller when the target is scouted', () => {
    const size = (s: BattleSpec) => garrisonValue(s.pods);
    const [none, , full_] = [specOf(0), specOf(1), specOf(2)];
    const units = buildMissionBattle(none, {}).units.filter((u) => u.team === 'enemy');
    expect(units).toHaveLength(none.pods.flat().length);
    expect(none.intel).toBe('none');
    expect(full_.intel).toBe('full');
    expect(size(full_)).toBeLessThan(size(none));
    expect(HAND_FIELD.gather).toBeLessThan(1);
  });

  it('gives Kel-Vas his hand-played numbers, and an older setup the old ones', () => {
    const { spec } = kelVasSpec(1);
    expect(spec.boss).toEqual(KEL_VAS_HAND);
    const older = { ...spec };
    delete older.boss;
    const phaseTwo = (s: BattleSpec): number => {
      const b: BattleState = structuredClone(buildMissionBattle(s, {}));
      const boss = b.units.find((u) => u.boss)!;
      const soldier = b.units.find((u) => u.team === 'player')!;
      // Put the shooter beside him with a sure shot that takes him past half health.
      boss.hp = Math.floor(boss.maxHp / 2) + 1;
      boss.shield = 0;
      boss.armor = 0;
      soldier.aim = 200;
      for (const [dx, dy] of [
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
        [1, 1],
        [-1, -1],
      ]) {
        soldier.pos = { x: boss.pos.x + dx!, y: boss.pos.y + dy! };
        const r = applyAction(b, { type: 'shoot', unitId: soldier.id, targetId: boss.id });
        if (!r.ok) continue;
        const call = r.events.find((e) => e.type === 'boss_phase');
        if (call?.type === 'boss_phase') return call.unitIds.length;
      }
      throw new Error('no shot brought on the second phase');
    };
    expect(phaseTwo(spec)).toBe(KEL_VAS_HAND.motes);
    expect(phaseTwo(older)).toBe(KEL_VAS_MOTES);
    const dmg = (s: BattleSpec) =>
      buildMissionBattle(s, {}).units.find((u) => u.boss)!.weapon.damage;
    expect(dmg(spec)).toEqual([...KEL_VAS_HAND.damage]);
    expect(dmg(older)).toEqual([4, 6]);
  }, 60_000);
});
