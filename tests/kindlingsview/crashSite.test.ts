/** The crash-site battle (M4j): the theme on the parcel's wreck socket, the survivors in the after-action report, and a hand-played recovery's survivors reaching the colony. */
import { describe, expect, it } from 'vitest';
import { MIN_BATTLE_MINUTES } from '../../src/data/missions/balance';
import { afterActionModel } from '../../src/game/battle/afterAction';
import { buildMissionMap, debriefOf } from '../../src/game/battle/missionBattle';
import { crashTheme } from '../../src/game/battle/crashSite';
import { crashSiteSprite } from '../../src/game/pixel/boardThemes';
import { applyAction } from '../../src/shared/colony/actions';
import type { BattleResult, ColonyState } from '../../src/shared/colony/types';
import { bringHome, crewHome } from '../../src/shared/kindlings';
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

  it('a hand-played result with no count is refused (never read as everyone home)', () => {
    const { s } = recoveryAtContact();
    const r = applyAction(
      s,
      { type: 'reportBattle', missionId: mission(s).id, result: resultOf(s, undefined) },
      s.minute,
    );
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.mission_bad_result');
    // nor more than were on the map
    const over = applyAction(
      s,
      { type: 'reportBattle', missionId: mission(s).id, result: resultOf(s, 4 + 1) },
      s.minute,
    );
    expect(over.ok).toBe(false);
    expect(mission(s).status).toBe('in_battle');
  });

  it('everyone home when all four reached the evac zone: the wreck is Recovered with all its officers', () => {
    const { k, before } = home(4);
    expect(k.status).toBe('recovered');
    expect(k.home).toBe(before.survivors);
    expect(k.officers.filter((o) => o.alive).every((o) => o.colonistId !== undefined)).toBe(true);
  });

  it('half the crew when two of four reached the evac zone: the rest wait at the wreck, Located', () => {
    const { k, before, s } = home(2);
    expect(mapSurvivors(before)).toBe(4);
    const half = Math.round(before.survivors / 2);
    expect(k.status).toBe('located');
    expect(k.home).toBe(half);
    expect(k.survivors).toBe(before.survivors - half);
    expect(mapSurvivors(k)).toBe(2);
    expect(k.box).toBe(true);
    expect(crewHome(k)).toBeGreaterThanOrEqual(k.home);
    expect(s.kindlings.asleep).toBeGreaterThanOrEqual(k.home);
    // officers come aboard in the same share, the rest stay at the wreck
    const alive = before.officers.filter((o) => o.alive).length;
    const aboard = k.officers.filter((o) => o.colonistId !== undefined).length;
    expect(aboard).toBe(Math.round(alive / 2));
  });

  it('the left-behind crew can be recovered later: the wreck is finished when everyone is out', () => {
    const { s, k: mid, before } = home(2);
    const colonists = s.colonists.length;
    // a second squad finds the rest at the wreck
    const second = bringHome(
      s,
      mid,
      { outcome: 'success', medic: true, out: mapSurvivors(mid) },
      s.minute,
      [],
    );
    expect(mid.status).toBe('recovered');
    expect(mid.home).toBe(before.survivors);
    expect(s.colonists.length).toBe(colonists + second.length);
    expect(mid.officers.filter((o) => o.alive).every((o) => o.colonistId !== undefined)).toBe(true);
  });

  it('none when nobody reached it: the box is out, no officer comes aboard, the crew wait', () => {
    const { k, before } = home(0);
    expect(k.home).toBe(0);
    expect(k.box).toBe(true);
    expect(k.status).toBe('located');
    expect(k.survivors).toBe(before.survivors);
    expect(k.officers.every((o) => o.colonistId === undefined)).toBe(true);
  });
});
