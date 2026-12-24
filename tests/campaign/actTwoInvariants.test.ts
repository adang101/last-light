import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { convoyView, objectives, storySites } from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { PHASES, at } from './actTwoStates';
import { runActTwo } from './actTwoPlayer';

/**
 * Act II in every phase (M4g): one long jump equals any split of it, nobody dies while the player is away, and a
 * player who has been gone for days comes back to a story that can still be finished.
 */
function splits(s: ColonyState, span: number, seed: number): ColonyState {
  const rng = new Rng(seed);
  let t = s;
  let left = span;
  while (left > 0) {
    const step = Math.min(left, rng.int(1, 400));
    t = simulate(t, t.minute + step).state;
    left -= step;
  }
  return t;
}
const same = (a: ColonyState, b: ColonyState): void => {
  expect(JSON.parse(JSON.stringify(a))).toEqual(JSON.parse(JSON.stringify(b)));
};

/** The convoy on the road, to the river road's first ambush. */
function onTheRoad(): ColonyState {
  const s = at('convoy');
  s.missions = [];
  const squad = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, {
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  const r = applyAction(
    s,
    { type: 'startConvoy', route: 'river', soldierIds: squad.map((c) => c.id) },
    s.minute,
  );
  expect(r.error).toBeUndefined();
  return r.state;
}

const stateOf = (phase: string): ColonyState => (phase === 'moving' ? onTheRoad() : at(phase));

describe.each([...PHASES, 'moving'])('Act II at %s', (phase) => {
  it('one jump equals any split, with the player here and away', () => {
    const s = stateOf(phase);
    for (const span of [45, 700, 3000]) {
      for (const here of [true, false]) {
        const start = here ? markSeen(cloneState(s), s.minute + span) : cloneState(s);
        const frozen = JSON.stringify(start);
        const once = simulate(start, start.minute + span).state;
        same(splits(start, span, span + phase.length), once);
        expect(JSON.stringify(start)).toBe(frozen);
      }
    }
  }, 60_000);

  it('days away cost nobody their life, and the story waits', () => {
    const s = stateOf(phase);
    s.aegis.lastSeen = s.minute - 120; // gone already
    const r = simulate(s, s.minute + 6 * 1440);
    expect(r.events.filter((e) => e.type === 'crew_died')).toEqual([]);
    expect(r.state.vault.fallen).toEqual(s.vault.fallen);
    expect(r.state.colonists.length).toBeGreaterThanOrEqual(s.colonists.length);
    // no story site, goal or column is lost by being away
    expect(r.state.campaign.phase).toBe(s.campaign.phase);
    expect(r.state.campaign.chapter).toBeGreaterThanOrEqual(s.campaign.chapter);
    for (const site of storySites(s).filter((x) => x.open)) {
      const now = storySites(r.state).find((x) => x.id === site.id)!;
      expect(now.open || now.won || r.state.campaign.done.length > 0, site.id).toBe(true);
    }
    if (phase === 'moving') expect(convoyView(r.state)!.status).toBe('moving');
    expect(objectives(r.state).length).toBe(objectives(s).length);
  }, 60_000);
});

describe.each(['ch5', 'ch7', 'convoy', 'plough'])('coming back after a week at %s', (phase) => {
  it('finishes the act', () => {
    const s = stateOf(phase);
    s.aegis.lastSeen = s.minute - 120;
    const back = simulate(s, s.minute + 7 * 1440).state;
    const run = runActTwo(3, { from: back });
    expect(run.finishedSession).not.toBeNull();
    expect(run.state.colonists.some((c) => c.named === 'hale')).toBe(true);
  }, 60_000);
});
