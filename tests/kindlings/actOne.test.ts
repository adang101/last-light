/** The scripted Act I player recovers Ashfall's Kindlings on the way (bible: the lost wing's first five). */
import { describe, expect, it } from 'vitest';
import { runActOne } from '../campaign/actOnePlayer';

const SEEDS = [1, 2, 3, 4, 5, 6];
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

describe('the scripted Act I player and the lost wing', () => {
  it("brings home at least 3 of Ashfall Canyon's 5 Kindlings on most seeds, and at least 2 on every one", () => {
    const counts = SEEDS.map((seed) => {
      const r = runActOne(seed, { startMinute: startOf(seed) });
      expect(r.finishedSession, `seed ${seed}`).not.toBeNull();
      return r.state.kindlings.wing.filter(
        (k) => k.place === 'ashfall_canyon' && k.status === 'recovered',
      ).length;
    });
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(2);
    expect(counts.filter((n) => n >= 3).length).toBeGreaterThanOrEqual(4);
    console.info(`Kindlings recovered at Ashfall by the Act I player: ${counts.join(', ')}`);
  }, 120_000);
});
