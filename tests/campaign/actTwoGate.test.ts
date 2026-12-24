import { describe, expect, it } from 'vitest';
import { runActTwo } from './actTwoPlayer';
import type { ActTwoRun } from './actTwoPlayer';

/**
 * The M4g gate (bible: M4g Act II). A scripted player who finished Act I, three short sessions a day, plays Act II
 * from the Act I gate's end state: the four chapters, the Long Convoy and the Plough (capped at 50% on Auto, so it is
 * fought by hand). For every seed it finishes within 32 sessions (median 21 to 26), is never Hungry for a full hour,
 * touches at most two modes in every session, never sees Detection above 50, ends with at least 3 settlements and has
 * Sgt. Hale alive. The seeds are played a few per test so no single one is slow.
 */
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const BATCH = 4;
const runs = new Map<number, ActTwoRun>();
const runOf = (seed: number): ActTwoRun => {
  let r = runs.get(seed);
  if (!r) runs.set(seed, (r = runActTwo(seed)));
  return r;
};

describe('Act II gate: a player who finished Act I finishes Act II', () => {
  const batches = Array.from({ length: SEEDS.length / BATCH }, (_, i) =>
    SEEDS.slice(i * BATCH, (i + 1) * BATCH),
  );
  it.each(batches)(
    'seeds %i, %i, %i, %i: finish in time, fed, quiet enough, three settlements, Hale alive',
    (...seeds) => {
      for (const seed of seeds as number[]) {
        const r = runOf(seed);
        const at = `seed ${seed}`;
        expect(r.finishedSession, at).not.toBeNull();
        expect(r.finishedSession as number, at).toBeLessThanOrEqual(32);
        expect(r.longestHungry, at).toBeLessThan(60);
        for (const x of r.sessions)
          expect(x.modes.length, `${at} session ${x.index}`).toBeLessThanOrEqual(2);
        expect(r.maxDetection, at).toBeLessThanOrEqual(50);
        expect(r.state.eden.settlements.length, at).toBeGreaterThanOrEqual(3);
        expect(
          r.state.colonists.some((c) => c.named === 'hale'),
          at,
        ).toBe(true);
        const c = r.state.campaign;
        expect(c.flags, at).toEqual(
          expect.arrayContaining(['act_2_complete', 'plough_down', 'first_drop', 'wreck_chosen']),
        );
        expect(['strip', 'bury'], at).toContain(c.choices.wreck);
      }
    },
    60_000,
  );

  it('has a median of 21 to 26 sessions', () => {
    const sorted = SEEDS.map((s) => runOf(s).finishedSession as number).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] as number;
    console.info(
      `Act II gate: finished in ${sorted[0]} to ${sorted.at(-1)} sessions (median ${median}) over ${sorted.length} seeds`,
    );
    const all = SEEDS.map(runOf);
    console.info(
      `Act II gate: longest Hungry spell ${Math.max(...all.map((r) => r.longestHungry))} min, Detection at most ${Math.max(...all.map((r) => r.maxDetection))}, modes a session at most ${Math.max(...all.flatMap((r) => r.sessions.map((x) => x.modes.length)))}, settlements at least ${Math.min(...all.map((r) => r.state.eden.settlements.length))}, Hale alive in ${all.filter((r) => r.state.colonists.some((c) => c.named === 'hale')).length} of ${all.length}; sessions ${sorted.join(' ')}`,
    );
    expect(median).toBeGreaterThanOrEqual(21);
    expect(median).toBeLessThanOrEqual(26);
  }, 60_000);

  it('opens the chapters in order, then the convoy and the Plough', () => {
    for (const seed of SEEDS) {
      const at = runOf(seed).chapterAt;
      const order = [5, 6, 7, 8].map((n) => at[n]!);
      expect(
        order.every((n) => n !== undefined),
        `seed ${seed}`,
      ).toBe(true);
      expect(
        [...order].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual(order);
      // the finale: the column or the Plough is seen after the fourth chapter (one visit can hold both)
      const finale = Math.min(at[9] ?? Infinity, at[10] ?? Infinity);
      expect(finale, `seed ${seed}`).toBeGreaterThanOrEqual(order[3]!);
      expect(finale, `seed ${seed}`).toBeLessThan(Infinity);
    }
  }, 60_000);
});
