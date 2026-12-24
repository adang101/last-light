/** The crash-site battle (M4j): the theme on the parcel's wreck socket, the survivors in the after-action report, and a hand-played recovery's survivors reaching the colony. */
import { describe, expect, it } from 'vitest';
import { MIN_BATTLE_MINUTES } from '../../src/data/missions/balance';
import { afterActionModel } from '../../src/game/battle/afterAction';
import { buildMissionMap, debriefOf } from '../../src/game/battle/missionBattle';
import { crashTheme } from '../../src/game/battle/crashSite';
import { crashSiteSprite } from '../../src/game/pixel/boardThemes';
import { applyAction } from '../../src/shared/colony/actions';
import type { BattleResult, ColonyState } from '../../src/shared/colony/types';
import { crewHome } from '../../src/shared/kindlings';
import { mapSurvivors } from '../../src/shared/kindlings/states';
import { missionBattleSpec } from '../../src/shared/missions';
import { t } from '../../src/i18n';
import { ashfall, kindling, missionColony, reveal } from '../kindlings/helpers';
import { launch, mission, must, stepTo } from '../missions/helpers';

/** A hand-played recovery of a survivors crew at contact, its battle open and past the floor. */
function recoveryAtContact(survivorsOnMap = 4) {
  const { s: base, ids } = missionColony(1);
  const k0 = ashfall(base).find((x) => x.fate === 'survived' && x.story === undefined)!;
  const s0 = reveal(base, k0.hex!);
  kindling(s0, k0.no).survivors = survivorsOnMap === 4 ? 120 : 30; // 4 on the map, or 1
  let s = must(s0, launch('recovery', k0.hex!, ids.slice(0, 4), 'manual'));
  s = stepTo(s, mission(s).arriveAt).state;
  const spec = missionBattleSpec(s, mission(s).id)!;
  s = must(s, { type: 'openBattle', missionId: mission(s).id });
  s = stepTo(s, s.minute + MIN_BATTLE_MINUTES).state;
  return { s, ids: ids.slice(0, 4), no: k0.no, spec };
}

const resultOf = (s: ColonyState, survivors?: number): BattleResult => {
  const m = mission(s);
  return {
    battleSeed: m.battleSeed,
    outcome: 'success',
    soldiers: m.soldierIds.map((id) => ({
      id,
      hp: 10,
      maxHp: 10,
      wounded: false,
      dead: false,
      kills: 0,
    })),
    ...(survivors !== undefined ? { survivors } : {}),
  };
};

describe('the crash-site board', () => {
  it('wears the crash-site theme on the wreck socket of a recovery map, and none on other maps', () => {
    const { spec } = recoveryAtContact();
    expect(spec.missionType).toBe('kindling_recovery');
    const map = buildMissionMap(spec);
    const wreck = map.pois?.find((p) => p.tag === 'wreck');
    expect(wreck).toBeDefined();
    const { theme } = crashTheme(map);
    expect(theme?.id).toBe('crash_site');
    // the furrow round the wreck is scorched
    expect(theme?.def.surface?.(wreck!.pos.x, wreck!.pos.y)).toBe('scorch');
    expect(crashTheme({ ...map, pois: [] })).toEqual({});
  });

  it('names the objective sprites by camera rotation', () => {
    expect(crashSiteSprite('cockpit', 1)).toBe('p:wreck_cockpit:1');
    expect(crashSiteSprite('survivor_wave', 0)).toBe('p:survivor_wave:0');
  });
});

describe('the survivors in the after-action report', () => {
  it('shows the box, the survivors out of those on the map and the wreck load', () => {
    const { s, spec } = recoveryAtContact();
    expect(spec.survivors).toBe(4);
    const result = resultOf(s, 3);
    const grid = { units: [], turn: 5, objectiveDone: true } as never;
    const d = debriefOf(s, spec, result, grid, {})!;
    expect(d.kindling).toMatchObject({ out: 3, of: 4, box: true });
    const model = afterActionModel(d, 0);
    expect(model.summary).toContain(t('battle.after.box_out'));
    expect(model.summary).toContain(t('battle.after.survivors', { out: 3, of: 4 }));
  });
});

describe('a hand-played recovery brings home the survivors who reached the evac zone', () => {
  const home = (survivors: number | undefined) => {
    const { s, no } = recoveryAtContact();
    const r = applyAction(
      s,
      { type: 'reportBattle', missionId: mission(s).id, result: resultOf(s, survivors) },
      s.minute,
    );
    expect(r.ok).toBe(true);
    let after = r.state;
    after = stepTo(after, after.minute + 3000).state;
    return { k: kindling(after, no), s: after, before: kindling(s, no) };
  };

  it('all of them with no count (an Auto result or an older client)', () => {
    const { k, before } = home(undefined);
    expect(k.status).toBe('recovered');
    expect(k.home).toBe(before.survivors);
  });

  it('half the crew when two of four reached the evac zone', () => {
    const { k, before, s } = home(2);
    expect(mapSurvivors(before)).toBe(4);
    expect(k.status).toBe('recovered');
    expect(k.home).toBe(Math.round(before.survivors / 2));
    expect(crewHome(k)).toBeGreaterThanOrEqual(k.home);
    expect(s.kindlings.asleep).toBeGreaterThanOrEqual(k.home);
  });

  it('none when nobody reached it, though the black box is still out', () => {
    const { k } = home(0);
    expect(k.home).toBe(0);
    expect(k.box).toBe(true);
  });
});
