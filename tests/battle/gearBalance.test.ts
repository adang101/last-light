/**
 * M4b gear balance (bible: M4 numbers, Soldiers): gear should help but not break the hand-played bands. On the M1 skirmish
 * with the six-class squads of classBalance and the same bots, a squad in all Mk II gear wins at most 65% (competent) and 15%
 * (careless); in all Mk III gear at most 80% and 30%. (Without gear the bands are 35 to 55% and under 10%.)
 */
import { describe, expect, it } from 'vitest';
import { seedRange } from './balance';
import { carelessBot, competentBot, MK2, MK3, winsWith } from './gearHelper';

/** The careless bot is fast: every classBalance seed. The competent bot (with abilities) is slower: 16 seeds that cover all six squads, in two halves. */
const CARELESS_SEEDS = seedRange(1, 48);
const COMPETENT = [
  [1, 5, 9, 10, 14, 18, 19, 23],
  [27, 28, 32, 36, 37, 41, 45, 46],
] as const;

describe('gear marks keep the battle bands', () => {
  it('all Mk II gear: a careless squad wins at most 15%', { timeout: 300_000 }, () => {
    const r = winsWith(carelessBot, CARELESS_SEEDS, MK2);
    console.info(`careless Mk II win rate ${(r * 100).toFixed(1)}%`);
    expect(r).toBeLessThanOrEqual(0.15);
  });

  it('all Mk III gear: a careless squad wins at most 30%', { timeout: 300_000 }, () => {
    const r = winsWith(carelessBot, CARELESS_SEEDS, MK3);
    console.info(`careless Mk III win rate ${(r * 100).toFixed(1)}%`);
    expect(r).toBeLessThanOrEqual(0.3);
  });

  for (const [name, gear, cap] of [
    ['Mk II', MK2, 0.65],
    ['Mk III', MK3, 0.8],
  ] as const) {
    const halves: number[] = [];
    COMPETENT.forEach((seeds, i) => {
      it(`all ${name} gear: a competent squad, seeds half ${i + 1}`, { timeout: 300_000 }, () => {
        halves.push(winsWith(competentBot, seeds, gear));
      });
    });
    it(`all ${name} gear: a competent squad wins at most ${cap * 100}%`, () => {
      const r = halves.reduce((a, b) => a + b, 0) / halves.length;
      console.info(`competent ${name} win rate ${(r * 100).toFixed(1)}%`);
      expect(halves).toHaveLength(2);
      expect(r).toBeLessThanOrEqual(cap);
    });
  }
});
