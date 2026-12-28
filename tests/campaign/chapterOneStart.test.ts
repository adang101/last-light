/**
 * Chapter 1 begins as it did before the new opening: the states in the fixture were written by the old opening's
 * scripted player (commit 4bd0594). Only the save version and the old trials' two records may differ.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { startedStory } from './prologuePlayer';

const before = JSON.parse(
  gunzipSync(readFileSync('tests/campaign/fixtures/chapter1-before-k4b.json.gz')).toString(),
) as Record<string, ColonyState>;

/** A state without what is meant to differ. */
function comparable(s: ColonyState): unknown {
  const out = JSON.parse(JSON.stringify(s)) as ColonyState;
  const choices = out.campaign.choices as Record<string, string>;
  delete choices.exercise_grade;
  delete choices.live_fire;
  delete choices.hangar;
  out.version = 0;
  return out;
}

/** The same, to the last digit of a room's integrity. */
const same = (now: ColonyState, seed: string): void => {
  // the fixtures are older than the forward half (v15) and the hangars' craft (v16): at the start no section of it is
  // open, there is no small craft and both Kindlings lie wrecked
  const kindlings = [1, 2].map((no) => ({ no, status: 'wreck' as const, post: 'stood_down' as const, pilot: null, until: 0 })); // prettier-ignore
  const hangar = { craft: [], kindlings };
  expect(comparable(now)).toEqual(comparable({ ...before[seed]!, sectionsOpen: 0, hangar }));
};

describe('the start of chapter 1', () => {
  it('is what it was, for the scripted player', () => {
    for (const seed of Object.keys(before)) same(startedStory(Number(seed), 0), seed);
  }, 60_000);

  it('is what it was, for Skip pressed at once', () => {
    for (const seed of Object.keys(before)) {
      let s = createColony(Number(seed), 0);
      const actions: ColonyAction[] = [
        { type: 'beginPrologue' },
        { type: 'skipOpening' },
        { type: 'continueOpening' },
      ];
      for (const a of actions) {
        const r = applyAction(s, a, 0);
        if (!r.ok) throw new Error(r.error);
        s = r.state;
      }
      same(s, seed);
    }
  }, 60_000);
});
