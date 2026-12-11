import { describe, expect, it } from 'vitest';
import { BOTS, runBalance, seedRange } from './balance';

/**
 * Balance regression bands (designer: "victories should be hard fought; the player is expected to
 * mount losses in order to have minimal gains"). The bounds are deliberately loose around the
 * 100-seed numbers in `npm run balance`, so a tuning change that quietly makes battles easy (or
 * hopeless) fails here. Fixed seeds keep it deterministic.
 */
const SEEDS = seedRange(1, 30);

describe('M1 balance bands', () => {
  it('a crude greedy bot almost never wins', { timeout: 30_000 }, () => {
    const s = runBalance(BOTS.crude, SEEDS);
    expect(s.winRate).toBeLessThanOrEqual(0.2);
    expect(s.meanKilled).toBeGreaterThanOrEqual(0.6);
  });

  it('a tactical bot wins about half the time, and pays for it', { timeout: 90_000 }, () => {
    const s = runBalance(BOTS.tactical, SEEDS);
    expect(s.winRate).toBeGreaterThanOrEqual(0.2);
    expect(s.winRate).toBeLessThanOrEqual(0.55);
    // Wins are costly: soldiers down or dead on average, and a death in a good share of them.
    expect(s.win.meanHurt).toBeGreaterThanOrEqual(1.3);
    expect(s.win.anyKilled).toBeGreaterThanOrEqual(0.4);
    // Exploring a 24x24 board takes a while, but fights do not stall into the turn cap.
    expect(s.turns.median).toBeGreaterThanOrEqual(15);
    expect(s.turns.median).toBeLessThanOrEqual(33);
    expect(s.timeoutRate).toBeLessThanOrEqual(0.3);
  });
});
