/**
 * The winnability gate (bible: M4k): every archetype with every twist it allows, at the first act it can come in, fought
 * in the real battle engine by the scripted battle player with a sensible squad of that stage (Act I: Privates in Mk I;
 * Act II: Sergeants in Mk II; five of them). A false call is measured as bait. The suite asks that each can be won,
 * trying a battle seed known to win first; `CALLS_FULL=1` fights each of `FULL_SEEDS` seeds and prints the counts.
 * Split over three files so they run side by side.
 */
import { describe, expect, it } from 'vitest';
import { contact, fightCall } from './fight';
import { PAIRINGS } from './helpers';
import { WINNING_SEEDS } from './winningSeeds';

const FULL = process.env.CALLS_FULL === '1';
export const FULL_SEEDS = [101, 202, 303, 404, 505, 606];

export function winnable(part: number, parts: number): void {
  const mine = PAIRINGS.filter((_, i) => i % parts === part);
  describe(`every call can be won (part ${part + 1} of ${parts})`, () => {
    it.each(mine)(
      '%s with %s',
      (archetype, twist) => {
        const spec = contact(archetype, twist);
        const known = WINNING_SEEDS[`${archetype}/${twist}`];
        const seeds = FULL
          ? FULL_SEEDS
          : [...new Set([...(known === undefined ? [] : [known]), ...FULL_SEEDS])];
        let wins = 0;
        let fought = 0;
        let quickest: { seed: number; turns: number } | null = null;
        for (const seed of seeds) {
          const f = fightCall(spec, seed);
          fought++;
          if (f.state.outcome === 'victory') {
            wins++;
            if (!quickest || f.turns < quickest.turns) quickest = { seed, turns: f.turns };
            if (!FULL) break;
          }
        }
        if (FULL) {
          console.info(`WIN ${archetype}/${twist} ${wins}/${fought} seed ${quickest?.seed}`);
        }
        expect(wins).toBeGreaterThan(0);
      },
      FULL ? 600_000 : 60_000,
    );
  });
}
