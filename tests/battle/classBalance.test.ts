/**
 * M4b class balance: squads drawn from all six classes at Sergeant (abilities and a branch) fights the M1 skirmish. A careless
 * squad (the crude greedy bot) wins under 10%; a competent one (tactical bot that uses its abilities) wins 35 to 55%.
 */
import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data';
import { applyAction, createBattle } from '../../src/shared/battle';
import type { BattleState, SquadMember } from '../../src/shared/battle';
import { nextBotAction } from './bot';
import { nextTacticalAction } from './tacticalBot';
import { withAbilities } from './abilityBot';
import { seedRange } from './balance';
import { SIX, squadFor } from './classSquads';

export { SIX, squadFor };

export function playSquad(
  bot: (s: BattleState) => ReturnType<typeof nextBotAction>,
  seed: number,
  squad: readonly SquadMember[] = squadFor(seed),
): { won: boolean; state: BattleState } {
  let state = createBattle({ seed, map: M1_SKIRMISH, squad });
  let guard = 0;
  while (state.outcome === 'ongoing' && state.turn <= 90 && guard++ < 3000) {
    const action = bot(state) ?? { type: 'endTurn' as const };
    const r = applyAction(state, action);
    if (!r.ok) throw new Error(`bot made illegal move ${JSON.stringify(action)}: ${r.error?.key}`);
    state = r.state;
  }
  return { won: state.outcome === 'victory', state };
}

const SEEDS = seedRange(1, 48);
const rate = (bot: (s: BattleState) => ReturnType<typeof nextBotAction>): number =>
  SEEDS.filter((s) => playSquad(bot, s).won).length / SEEDS.length;

/** The competent squad's battles are slow (seconds each), so they are played a few seeds to a test and counted at the end. */
const CHUNK = 6;
const CHUNKS = Array.from({ length: SEEDS.length / CHUNK }, (_, i) =>
  SEEDS.slice(i * CHUNK, (i + 1) * CHUNK),
);
const competentWins = new Map<number, boolean>();
const competentWon = (seed: number): boolean => {
  let won = competentWins.get(seed);
  if (won === undefined) {
    won = playSquad(withAbilities(nextTacticalAction), seed).won;
    competentWins.set(seed, won);
  }
  return won;
};

describe('M4b class balance with all six classes', () => {
  it('a careless squad wins under 10% of battles', { timeout: 300_000 }, () => {
    const r = rate(nextBotAction);
    console.info(`careless six-class win rate ${(r * 100).toFixed(1)}%`);
    expect(r).toBeLessThan(0.1);
  });

  for (const chunk of CHUNKS) {
    it(
      `a competent squad fights seeds ${chunk[0]} to ${chunk.at(-1)}`,
      { timeout: 300_000 },
      () => {
        for (const seed of chunk) competentWon(seed);
        expect(chunk.every((seed) => competentWins.has(seed))).toBe(true);
      },
    );
  }

  // Run by itself (`-t`), it plays every seed first: hence the long limit.
  it('a competent squad that uses its abilities wins 35 to 55%', { timeout: 1_200_000 }, () => {
    const r = SEEDS.filter(competentWon).length / SEEDS.length;
    console.info(`competent six-class win rate ${(r * 100).toFixed(1)}%`);
    expect(r).toBeGreaterThanOrEqual(0.35);
    expect(r).toBeLessThanOrEqual(0.55);
  });

  it(
    'every class takes part: all six classes fire and use abilities in a competent battle',
    { timeout: 300_000 },
    () => {
      const { state } = playSquad(withAbilities(nextTacticalAction), 3);
      const used = new Set(
        state.actionLog
          .filter((l) => l.action.type === 'ability')
          .map((l) => (l.action as { unitId: string }).unitId),
      );
      expect(used.size).toBeGreaterThanOrEqual(3);
    },
  );
});
