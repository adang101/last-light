/** A taken Kindling crew in a hand-played battle (M4e): the Sabotage or Assault on its site carries the Rescue. */
import { describe, expect, it } from 'vitest';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { missionVictory } from '../../src/shared/battle';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyAction, ColonyState, MissionKind } from '../../src/shared/colony/types';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { launch, mission, stepTo, target } from '../missions/helpers';
import { makeCinders, put, warColony } from './helpers';

const act = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

/** The spec of a hand-played mission at contact against a site, holding a taken crew or not. */
function spec(kind: MissionKind, taken: boolean, drop = false) {
  const { s, ids } = warColony();
  if (drop) {
    put(s, 'drop_bay');
    makeCinders(s, ids.slice(0, 4));
  }
  const hex = target(s, 2, 0, 'canyon', kind === 'sabotage' ? 'pylon' : 'stronghold');
  if (taken) {
    const k = s.kindlings.wing[3]!;
    k.status = 'taken';
    k.site = hex;
    k.survivors = 120;
  }
  const sent = act(s, launch(kind, hex, ids.slice(0, 4), 'manual', drop ? { drop: true } : {}));
  const arrived = stepTo(sent, mission(sent).arriveAt).state;
  return missionBattleSpec(arrived, mission(arrived).id)!;
}

describe('a held crew on the battle map', () => {
  it('adds captives to a Sabotage and makes an Assault a Rescue', () => {
    const sab = spec('sabotage', true);
    expect(sab.missionType).toBe('sabotage');
    expect(sab.survivors).toBeGreaterThan(0);
    expect(buildMissionBattle(sab, {}).survivors).toHaveLength(sab.survivors!);
    const assault = spec('assault', true);
    expect(assault.missionType).toBe('rescue');
    expect(buildMissionBattle(assault, {}).survivors).toHaveLength(assault.survivors!);
  }, 60_000);

  it('leaves a site holding nobody as it was', () => {
    expect(spec('sabotage', false).survivors).toBeUndefined();
    expect(spec('assault', false).missionType).not.toBe('rescue');
  }, 60_000);

  it('can be won by a drop, which has no evac zone', () => {
    const state = buildMissionBattle(spec('sabotage', true, true), {});
    state.objectiveDone = true;
    for (const u of state.units) if (u.team === 'enemy') u.status = 'dead';
    expect(missionVictory(state)).toBe(false); // the captives have not been reached
    for (const sv of state.survivors!) sv.status = 'following';
    expect(missionVictory(state)).toBe(true);
  }, 60_000);
});
