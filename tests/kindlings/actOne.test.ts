/** The scripted Act I player recovers Ashfall's Kindlings on the way (bible: the lost wing's first five). */
import { describe, expect, it } from 'vitest';
import type { Kindling } from '../../src/shared/colony/types';
import { runActOne } from '../campaign/actOnePlayer';

const SEEDS = [1, 2, 3, 4, 5, 6];
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

/** A wreck is recovered when its crew are home, or when the squad reached a Lost wreck (box, hull and load brought home). */
const recovered = (k: Kindling): boolean =>
  k.status === 'recovered' || (k.status === 'lost' && k.box);

describe('the scripted Act I player and the lost wing', () => {
  it("recovers at least 3 of Ashfall Canyon's 5 Kindlings by the end of the act, on every seed", () => {
    const counts = SEEDS.map((seed) => {
      const r = runActOne(seed, { startMinute: startOf(seed) });
      expect(r.finishedSession, `seed ${seed}`).not.toBeNull();
      return r.state.kindlings.wing.filter((k) => k.place === 'ashfall_canyon' && recovered(k))
        .length;
    });
    console.info(`Kindlings recovered at Ashfall by the Act I player: ${counts.join(', ')}`);
    SEEDS.forEach((seed, i) => expect(counts[i], `seed ${seed}`).toBeGreaterThanOrEqual(3));
  }, 120_000);
});
