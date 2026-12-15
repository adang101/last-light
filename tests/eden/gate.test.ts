/**
 * The M3b3 gate (bible: "M3 plan: first playable", slice M3b3): a scripted Landfall player (landfallPlayer.ts),
 * three short sessions a day for 3 days. For every seed, at start times spread over the day:
 *  - the Landfall Base is never Hungry;
 *  - its held land grows by at least 4 hexes (it starts with 7);
 *  - every finished Farm or Mine is crewed, at every sample.
 * The M2f day-one gate (tests/colony/gate.test.ts) still runs unchanged beside it.
 */
import { describe, expect, it, vi } from 'vitest';
import { runLandfall } from './landfallPlayer';

vi.setConfig({ testTimeout: 120_000 });

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

describe('M3b3 gate: the Landfall player over 3 days', () => {
  it('never lets the Landfall Base go Hungry, for every seed and time of day', () => {
    for (const seed of SEEDS) {
      const r = runLandfall(seed, 3, { startMinute: startOf(seed) });
      expect(r.state.eden.settlements, `seed ${seed} founded`).toHaveLength(1);
      expect(r.minutesHungry, `seed ${seed} hungry minutes`).toBe(0);
    }
  });

  it('grows held land by at least 4 hexes', () => {
    for (const seed of SEEDS) {
      const r = runLandfall(seed, 3, { startMinute: startOf(seed) });
      expect(r.startHeld, `seed ${seed} start`).toBe(7);
      expect(r.endHeld - r.startHeld, `seed ${seed} growth`).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < r.heldAfter.length; i++) {
        expect(r.heldAfter[i], `seed ${seed} never shrinks`).toBeGreaterThanOrEqual(
          r.heldAfter[i - 1]!,
        );
      }
    }
  });

  it('crews every finished Farm and Mine, at every sample', () => {
    for (const seed of SEEDS) {
      const r = runLandfall(seed, 3, { startMinute: startOf(seed) });
      expect(r.uncrewedSamples, `seed ${seed} uncrewed samples`).toEqual([]);
      const done = r.built.filter((b) => b.improvement === 'farm' || b.improvement === 'mine');
      expect(done.length, `seed ${seed} built a crewed improvement`).toBeGreaterThanOrEqual(1);
    }
  });

  it('is deterministic: the same seed and start give the same three days', () => {
    const a = runLandfall(5, 3, { startMinute: 600 });
    const b = runLandfall(5, 3, { startMinute: 600 });
    expect(b.state).toEqual(a.state);
    expect(b.built).toEqual(a.built);
  });
});
