/** A Silent call: fought by hand, only what the squad does counts; left to resolve itself, the roll stands. */
import { describe, expect, it } from 'vitest';
import { getArchetype } from '../../src/data/calls';
import { MANUAL_WAIT_MINUTES } from '../../src/data/missions/balance';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { launchCall, must, run, squad, STAGE_GEAR, withCall } from './helpers';

/** A quiet_ground call launched by hand or on auto, with its battle seed set, and the minute it lands. */
function launched(mode: 'manual' | 'auto', seed: number): ColonyState {
  const def = getArchetype('quiet_ground');
  const { s, call } = withCall('act2', 'quiet_ground', def.twists[0]!);
  const ids = squad(s, STAGE_GEAR.act2);
  const state = must(s, launchCall(s, call, ids, { mode, doctrine: 'silent' }));
  state.missions[0]!.battleSeed = seed;
  return state;
}
const mission = (s: ColonyState) => s.missions[0]!;

/** A seed whose landing roll notices the squad. */
const noisy = (): number => {
  for (let seed = 1; seed < 400; seed++) {
    const s = launched('auto', seed);
    if (mission(run(s, mission(s).arriveAt).s).noticed) return seed;
  }
  throw new Error('no seed is noticed');
};

describe('a Silent call', () => {
  it('rolls nothing on landing when it is fought by hand', () => {
    const s = launched('manual', noisy());
    const landed = run(s, mission(s).arriveAt);
    expect(mission(landed.s).status).toBe('awaiting_battle');
    expect(mission(landed.s).noticed).toBeUndefined();
    expect(mission(landed.s).doctrine).toBe('silent');
    expect(landed.events.map((e) => e.type)).not.toContain('signal_noticed');
  }, 60_000);

  it('makes the roll when a by-hand battle is left to resolve itself, in one jump or many', () => {
    const s = launched('manual', noisy());
    const end = mission(s).arriveAt + MANUAL_WAIT_MINUTES + 5;
    const steps = run(s, end, false);
    expect(mission(steps.s).noticed).toBe(true);
    expect(steps.events.filter((e) => e.type === 'signal_noticed')).toHaveLength(1);
    const jump = simulate(cloneState(s), end);
    expect(jump.state).toEqual(steps.s);
  }, 60_000);
});
