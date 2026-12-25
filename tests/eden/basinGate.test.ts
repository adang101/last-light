/**
 * The M4f gate: from the Act II start, over 5 days, the scripted basin player founds a settlement in Silverrun and
 * links it to the Landfall Base by road, is never Hungry and grows held land by at least 6 hexes.
 */
import { describe, expect, it } from 'vitest';
import { isLinked, runBasin } from './basinPlayer';

// 55, 61, 84 and 111 had no road-legal way out of Ashfall before the board's tiles were chosen for one.
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 55, 61, 84, 111];

describe('the basin gate (M4f)', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: settles Silverrun, links it, never goes Hungry and grows by 6 hexes`, () => {
      const run = runBasin(seed, 5);
      const report = JSON.stringify({
        seed,
        founded: run.foundedAt,
        linked: run.linkedAt,
        held: [run.startHeld, run.endHeld],
        hungry: run.minutesHungry,
        shipHungry: run.minutesShipHungry,
      });
      process.stdout.write(`${report}\n`);
      expect(run.foundedAt, report).not.toBeNull();
      expect(run.state.eden.settlements.length, report).toBeGreaterThanOrEqual(2);
      // The road was joined, and it still stands at the end. (A counterattack may hold one of its hexes Contested for
      // some hours, which parts the stockpiles until it is held again: the line itself is still there.)
      expect(run.linkedAt, report).not.toBeNull();
      const calm = structuredClone(run.state);
      for (const h of calm.eden.hexes) delete h.contested;
      expect(isLinked(calm), report).toBe(true);
      expect(run.minutesHungry, report).toBe(0);
      expect(run.minutesShipHungry, report).toBe(0);
      expect(run.endHeld - run.startHeld, report).toBeGreaterThanOrEqual(6);
    }, 60_000);
  }
});
