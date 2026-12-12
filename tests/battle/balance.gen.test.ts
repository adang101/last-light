import { describe, expect, it } from 'vitest';
import { OBJECTIVE_BOTS, genMapFor, runBalance, seedRange } from './balance';

/**
 * Balance bands on generated maps (difficulty 1, colony outskirts). Fixed seeds keep it deterministic.
 * Over 20 seeds x 4 biomes at d1 (eased budget, generator v3): crude 6% (eliminate) and 11% (hack relay),
 * tactical 39% and 38% (before graze, the overwatch penalty and evac). With them, at d2 over 60 seeds x 4 biomes
 * the tactical bot wins about 25% (eliminate) and 24% (hack relay), the crude bot 2% and 5%; the bands below stay valid.
 */
describe('generated-map balance bands', () => {
  for (const mission of ['eliminate', 'hack_relay']) {
    it(`${mission}: a crude bot almost never wins`, { timeout: 120_000 }, () => {
      const s = runBalance(OBJECTIVE_BOTS.crude, seedRange(1, 12), genMapFor(mission));
      expect(s.winRate).toBeLessThanOrEqual(0.2);
      expect(s.meanKilled).toBeGreaterThanOrEqual(1);
    });
  }

  it(
    'hack_relay: a tactical bot wins a minority of the time, and pays for it',
    {
      timeout: 300_000,
    },
    () => {
      const s = runBalance(OBJECTIVE_BOTS.tactical, seedRange(1, 12), genMapFor('hack_relay'));
      expect(s.winRate).toBeLessThanOrEqual(0.5);
      expect(s.meanKilled).toBeGreaterThanOrEqual(1);
    },
  );
});
