/** Support chosen on the briefing (M4e): the toggles, their reasons, the odds, and the calls made at launch. */
import { describe, expect, it } from 'vitest';
import { supportCalls, supportChoices } from '../../src/game/ground/groundModel';
import { briefingModel, defaultDraft, launchAction } from '../../src/game/squads/briefingModel';
import type { Draft } from '../../src/game/squads/briefingModel';
import { applyAction } from '../../src/shared/colony/actions';
import { target } from '../missions/helpers';
import { crew, makeCinders, put, warColony } from '../ground/helpers';

function setup() {
  const { s, ids } = warColony();
  put(s, 'drop_bay', 2);
  const deck = put(s, 'weapons_deck');
  crew(s, deck);
  s.ground.charge = 2;
  makeCinders(s, ids);
  const hex = target(s, 2, 0, 'canyon', 'pylon');
  const draft: Draft = {
    ...defaultDraft(s, 'sabotage', s.minute),
    soldierIds: ids.slice(0, 4),
  };
  return { s, ids, hex, draft };
}

const toggles = (brief: ReturnType<typeof briefingModel>) =>
  brief!.sheet.actions.filter((a) => a.id.startsWith('plan_'));

describe('the briefing support choices', () => {
  it('offers three on Auto, none by hand and none in Act I', () => {
    const { s, hex, draft } = setup();
    expect(toggles(briefingModel(s, 'sabotage', hex, draft, s.minute)).map((a) => a.id)).toEqual([
      'plan_orbital',
      'plan_reinforce',
      'plan_medevac',
    ]);
    const byHand: Draft = { ...draft, mode: 'manual' };
    expect(toggles(briefingModel(s, 'sabotage', hex, byHand, s.minute))).toEqual([]);
    s.aegis.act = 1;
    s.campaign.act = 1;
    expect(toggles(briefingModel(s, 'sabotage', hex, draft, s.minute))).toEqual([]);
  }, 60_000);

  it('locks a strike with no Charge, and reinforcements with nobody left behind', () => {
    const { s, ids, hex, draft } = setup();
    s.ground.charge = 0;
    const all: Draft = { ...draft, soldierIds: ids };
    const c = supportChoices(s, { ...all, orbital: true, reinforce: true }, hex, [], s.minute);
    expect(c.orbital).toEqual({ on: false, reasonKey: 'colony.error.support_no_charge' });
    expect(c.reinforce.reasonKey).toBe('colony.error.support_no_cinders');
    s.ground.charge = 2;
    expect(supportChoices(s, draft, hex, ['storm'], s.minute).orbital.reasonKey).toBe(
      'colony.error.support_storm',
    );
  });

  it('calls what was ticked on the mission just launched, and the rules take each call', () => {
    const { s, ids, hex, draft } = setup();
    const ticked: Draft = { ...draft, orbital: true, reinforce: true, medevac: true };
    const choices = supportChoices(s, ticked, hex, [], s.minute);
    expect(choices.reinforce.crew).toEqual([ids[4]]);
    let state = s;
    const launched = applyAction(state, launchAction('sabotage', hex, ticked), state.minute);
    expect(launched.ok).toBe(true);
    state = launched.state;
    const mission = state.missions[0]!;
    // a Storm rolled for this mission grounds the strike: leave it out of the plan as the briefing would
    const calls = supportCalls(
      supportChoices(s, ticked, hex, mission.modifiers ?? [], s.minute),
      mission.id,
    );
    for (const call of calls) {
      const r = applyAction(state, call, state.minute);
      expect(r.ok, r.ok ? '' : r.error).toBe(true);
      state = r.state;
    }
    expect(state.missions[0]!.support?.medevac).toBe(true);
    expect(state.missions[0]!.support?.reinforce).toEqual([ids[4]]);
  });
});
