/**
 * Variety (bible: M4k): no two campaigns share the same list of calls, a campaign meets at least 8 of the 10 archetypes,
 * and the same archetype with the same twist never comes twice running. The campaigns are the gate players' own, Act I
 * to the end of Act II, with Eden answered. Those players take the story as fast as it can be taken (Act II in about a
 * week); the bible's campaign is spread over weeks, so the story here moves on every third session (`PACE`).
 * `CALLS_FULL=1` measures all 24 seeds; the suite takes four.
 */
import { describe, expect, it } from 'vitest';
import { runCampaign } from './campaign';
import type { Campaign } from './campaign';

const FULL = process.env.CALLS_FULL === '1';
const SEEDS = FULL ? Array.from({ length: 24 }, (_, i) => i + 1) : [1, 2, 3, 4];
const PACE = 3;

const played = new Map<number, Campaign>();
const campaign = (seed: number): Campaign => {
  let c = played.get(seed);
  if (!c) played.set(seed, (c = runCampaign(seed, true, PACE)));
  return c;
};
const listOf = (c: Campaign): string[] =>
  c.opened.map((o) => `${o.archetype}/${o.twist}@${o.hex}`);
const kinds = (c: Campaign): number => new Set(c.opened.map((o) => o.archetype)).size;

describe('calls over whole campaigns', () => {
  it.each(SEEDS)(
    'seed %i meets at least 8 archetypes and never the same twice running',
    (seed) => {
      const c = campaign(seed);
      expect(c.act2.state.campaign.flags).toContain('act_2_complete');
      expect(kinds(c)).toBeGreaterThanOrEqual(8);
      for (let i = 1; i < c.opened.length; i++) {
        const a = c.opened[i - 1]!;
        const b = c.opened[i]!;
        expect(`${b.archetype}/${b.twist}`, `call ${i}`).not.toBe(`${a.archetype}/${a.twist}`);
      }
    },
    60_000,
  );

  it('no two campaigns share the same list', () => {
    const lists = SEEDS.map((s) => listOf(campaign(s)).join(' '));
    expect(new Set(lists).size).toBe(SEEDS.length);
    const all = SEEDS.map(campaign);
    console.info(
      `Calls variety over ${SEEDS.length} campaigns: ${Math.min(...all.map((c) => c.opened.length))} to ` +
        `${Math.max(...all.map((c) => c.opened.length))} calls, ${Math.min(...all.map(kinds))} to ` +
        `${Math.max(...all.map(kinds))} archetypes; by seed ${all.map((c) => `${c.seed}:${c.opened.length}/${kinds(c)}`).join(' ')}`,
    );
  }, 60_000);
});
