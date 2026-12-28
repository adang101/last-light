/** A fight's report that the colony will not take leaves the opening playable, and the setup does not drift. */
import { describe, expect, it, vi } from 'vitest';
import { OpeningUi } from '../../src/game/opening/OpeningUi';
import { dropStaleBattle } from '../../src/game/opening/record';
import { openingBattleSetup } from '../../src/shared/campaign';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { deserializeColony, serializeColony } from '../../src/shared/colony';
import type { SyncRequest } from '../../src/shared/colony/sync';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import { processSync } from '../../src/shared/colony/sync';
import { playPrologue } from './prologuePlayer';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const at = (step: 'escape' | 'eden' | 'hangar') =>
  playPrologue(createColony(7, 0), 0, { until: (x) => x.campaign.opening?.step === step }).state;

interface Inside {
  key: string;
  launching: boolean;
  queue: { kind: string; page?: string; line?: { textKey: string } }[];
  stepKey(): string;
  report(battle: string, r: { seed: number; log: unknown[]; after: unknown[] }): void;
  refused(): void;
  enter(key: string, from: string): void;
  drop(): void;
}

/** The opening's screen over a colony whose rules refuse (or ignore) every report. */
const screen = (step: 'escape' | 'eden' | 'hangar', answer: 'refuses' | 'ignores' | 'throws') => {
  const state = at(step);
  const scene = { add: { graphics: () => ({ setDepth: () => ({}) }) } };
  const host = {
    state,
    slot: 0,
    flown: () => false,
    dispatch: () => {
      if (answer === 'throws') throw new Error('no');
      return answer === 'refuses' ? 'colony.error.prologue_bad_result' : null;
    },
  };
  const ui = new OpeningUi(scene as never, host as never) as unknown as Inside;
  ui.key = step;
  ui.launching = true;
  return ui;
};

/** What `update` does when it finds the step not yet entered. */
const nextFrame = (ui: Inside) => {
  const key = ui.stepKey();
  expect(key).not.toBe(ui.key);
  ui.key = key;
  ui.drop();
  ui.enter(key, '');
};

describe('a refused report', () => {
  for (const step of ['escape', 'eden', 'hangar'] as const) {
    it(`leaves ${step} playable, with a line that says why`, () => {
      for (const answer of ['refuses', 'ignores', 'throws'] as const) {
        const ui = screen(step, answer);
        if (step === 'hangar') ui.refused();
        else ui.report(step, { seed: 1, log: [], after: [] });
        expect(ui.launching).toBe(false);
        nextFrame(ui);
        const lines = ui.queue.flatMap((b) => (b.line ? [b.line.textKey] : []));
        expect(lines[0]).toBe('ui.opening.ui.refused');
        // the step's own page is back: something to press
        expect(ui.queue.some((b) => b.kind === 'card')).toBe(true);
      }
    });
  }
});

describe('the setup a fight is replayed with', () => {
  for (const step of ['escape', 'eden'] as const) {
    it(`is the one ${step} began with, after the clock, a reload and a sync`, () => {
      const start = at(step);
      const setup = openingBattleSetup(start, step);
      const later = simulate(start, start.minute + 3 * 24 * 60).state;
      expect(openingBattleSetup(later, step)).toEqual(setup);
      const loaded = deserializeColony(JSON.parse(JSON.stringify(serializeColony(start))));
      expect(openingBattleSetup(loaded, step)).toEqual(setup);
      const later2 = start.minute + 3 * 24 * 60;
      const { response } = processSync(
        { state: serializeColony(start), minute: start.minute, seq: 0, version: COLONY_VERSION },
        { op: 'actions', slot: 0, actions: [] } as unknown as SyncRequest,
        later2 * 60_000,
        start.seed,
      );
      expect(response.rejected).toEqual([]);
      expect(openingBattleSetup(response.state, step)).toEqual(setup);
    });
  }

  it('drops a saved battle begun with another setup, and keeps one that matches', () => {
    const setup = openingBattleSetup(at('escape'), 'escape');
    const held = new Map<string, string>();
    const store = {
      getItem: (k: string) => held.get(k) ?? null,
      removeItem: (k: string) => void held.delete(k),
    };
    held.set('k', JSON.stringify({ v: 1, setup }));
    dropStaleBattle(store, 'k', setup);
    expect(held.has('k')).toBe(true);
    dropStaleBattle(store, 'k', { ...setup, hull: setup.hull - 1 });
    expect(held.has('k')).toBe(false);
    held.set('k', 'not json');
    dropStaleBattle(store, 'k', setup);
    expect(held.has('k')).toBe(false);
  });
});
