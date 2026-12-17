import { describe, expect, it, vi } from 'vitest';
import { getNode } from '../../src/data/research';
import { runActOne } from './actOnePlayer';
import type { ActOneRun } from './actOnePlayer';

/**
 * The M3e gate (bible: M3e Act I). A scripted first-time player, three short sessions a day, plays Act I from a
 * fresh colony (the finale, capped at 50% on Auto, is fought by hand): the prologue, four chapters, Hold the Landfall and Kel-Vas. For every seed tested it finishes within
 * 21 sessions (a week), is never Hungry for a full hour, and touches at most two modes (vault, Eden, battle) in any
 * session.
 */
vi.setConfig({ testTimeout: 120_000 });

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
/** Seeds start at different times of day and on different days, like the other gates. */
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

const runs: ActOneRun[] = SEEDS.map((seed) => runActOne(seed, { startMinute: startOf(seed) }));

describe('Act I gate: a first-time player finishes the act', () => {
  it('finishes within 21 sessions for every seed (median 15 to 17, none past 20)', () => {
    const finished = runs.map((r) => r.finishedSession);
    for (const r of runs) {
      expect(r.finishedSession, `seed ${r.seed}`).not.toBeNull();
      expect(r.finishedSession as number, `seed ${r.seed}`).toBeLessThanOrEqual(21);
    }
    const sorted = [...(finished as number[])].sort((a, b) => a - b);
    expect(sorted.at(-1)!).toBeLessThanOrEqual(20);
    expect(sorted[Math.floor(sorted.length / 2)]!).toBeGreaterThanOrEqual(15);
    expect(sorted[Math.floor(sorted.length / 2)]!).toBeLessThanOrEqual(17);
    console.info(
      `Act I gate: finished in ${sorted[0]} to ${sorted.at(-1)} sessions (median ${sorted[Math.floor(sorted.length / 2)]}) over ${runs.length} seeds`,
    );
  });

  it('researches 4 to 12 tier 1 nodes by the end of the act, and no tier 2 or tier 3', () => {
    const counts: number[] = [];
    for (const r of runs) {
      const done = r.state.research.done.map((id) => getNode(id)!);
      const n = done.filter((x) => x.tier === 1).length;
      counts.push(n);
      expect(n, `seed ${r.seed}`).toBeGreaterThanOrEqual(4);
      expect(n, `seed ${r.seed}`).toBeLessThanOrEqual(12);
      expect(
        done.every((x) => x.tier === 1),
        `seed ${r.seed}`,
      ).toBe(true);
      // Nothing done in Act I counts as Detection.
      expect(r.state.research.breakthroughs.every((b) => b.act === 1)).toBe(true);
    }
    console.info(
      `Act I gate: tier 1 nodes finished ${Math.min(...counts)} to ${Math.max(...counts)}`,
    );
  });

  it('ends with the act complete, Kel-Vas down and the flags set', () => {
    for (const r of runs) {
      const c = r.state.campaign;
      expect(c.phase, `seed ${r.seed}`).toBe('complete');
      expect(c.flags, `seed ${r.seed}`).toEqual(
        expect.arrayContaining(['prologue_done', 'hold_won', 'kel_vas_down', 'act_1_complete']),
      );
      expect(c.completedAt).not.toBeNull();
      expect(r.state.aegis.act).toBe(1);
      expect(c.won).toEqual(
        expect.arrayContaining(['first_light', 'pod', 'lander', 'sentinel_line', 'canyon_mouth']),
      );
      expect(c.choices.wake).toBe('needed');
      expect(c.hold?.status).toBe('won');
      expect(c.hold?.sacrifice).not.toBeNull();
    }
  });

  it('is never Hungry for a full hour', () => {
    for (const r of runs) {
      expect(r.longestHungry, `seed ${r.seed}`).toBeLessThan(60);
    }
    console.info(
      `Act I gate: longest Hungry spell ${Math.max(...runs.map((r) => r.longestHungry))} min, ship ${Math.max(...runs.map((r) => r.minutesShipHungry))} min, base ${Math.max(...runs.map((r) => r.minutesBaseHungry))} min`,
    );
  });

  it('touches at most two modes in every session, and opens a battle only for the finale', () => {
    for (const r of runs) {
      let battles = 0;
      for (const x of r.sessions) {
        expect(x.modes.length, `seed ${r.seed} session ${x.index}`).toBeLessThanOrEqual(2);
        if (x.modes.includes('battle')) {
          battles++;
          expect(x.phase, `seed ${r.seed} session ${x.index}`).toBe('boss');
        }
      }
      expect(battles, `seed ${r.seed}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('opens the chapters in order, none skipped, and unlocks what the table says', () => {
    for (const r of runs) {
      const chapters = Object.keys(r.chapterAt)
        .map(Number)
        .sort((a, b) => a - b);
      expect(chapters, `seed ${r.seed}`).toEqual([1, 2, 3, 4, 5]);
      for (let n = 2; n <= 5; n++) {
        expect(r.chapterAt[n]!, `seed ${r.seed} chapter ${n}`).toBeGreaterThanOrEqual(
          r.chapterAt[n - 1]!,
        );
      }
      expect(r.state.campaign.unlocks).toEqual(
        expect.arrayContaining(['missions', 'research', 'shield_array', 'walls', 'turret_nests']),
      );
    }
  });

  it('never kills anyone offline and never kills Sgt. Hale (Act I)', () => {
    for (const r of runs) {
      const hale = r.state.colonists.find((c) => c.named === 'hale');
      expect(hale, `seed ${r.seed}`).toBeDefined();
      const deaths = r.log.events.filter(
        (e) => e.type === 'counterattack_resolved' && e.dead.length > 0,
      );
      expect(deaths, `seed ${r.seed}`).toEqual([]);
    }
  });
});
