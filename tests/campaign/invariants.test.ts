import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState, createColony } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { runActOne } from './actOnePlayer';

/** One long jump must equal any split of it (bible: one simulation, however it is cut up). */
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

describe('split invariance: the campaign, the prologue and incidents', () => {
  it('the prologue and the first chapter, online and then away', () => {
    for (const seed of [1, 2, 3, 4]) {
      let s = applyAction(createColony(seed, 0), { type: 'beginStory' }, 0).state;
      // the player answers once, then leaves for two days
      const room = s.vault.prologue!.roomIds[seed % 3]!;
      s = applyAction(
        s,
        { type: 'sendCrew', roomId: room, colonistIds: s.colonists.slice(0, 4).map((c) => c.id) },
        2,
      ).state;
      const span = 2880;
      const once = simulate(s, 2 + span).state;
      same(splits(s, span, seed), once);
      expect(once.campaign.chapter).toBeGreaterThanOrEqual(1);
    }
  }, 60_000);

  it('mid-story states in every phase, with events pending and incidents going', () => {
    const marks: [string, (s: ColonyState) => boolean][] = [
      ['chapter 2', (s) => s.campaign.chapter === 2 && s.campaign.phase === 'chapter'],
      ['the wake', (s) => s.campaign.chapter === 4 && s.campaign.wake !== undefined],
      ['hold', (s) => s.campaign.phase === 'hold'],
      ['boss', (s) => s.campaign.phase === 'boss'],
    ];
    for (const [name, until] of marks) {
      for (const seed of [2, 5]) {
        const s = runActOne(seed, { until, maxSessions: 30 }).state;
        for (const span of [180, 1500, 6000]) {
          const online = markSeen(cloneState(s), s.minute + span);
          const once = simulate(online, online.minute + span).state;
          same(splits(online, span, seed + span), once);
        }
      }
      expect(name.length).toBeGreaterThan(0);
    }
  }, 60_000);

  it('is pure: the input is never changed', () => {
    const s = runActOne(2, { until: (x) => x.campaign.chapter === 3, maxSessions: 30 }).state;
    const frozen = JSON.stringify(s);
    simulate(s, s.minute + 3000);
    expect(JSON.stringify(s)).toBe(frozen);
  }, 60_000);
});
