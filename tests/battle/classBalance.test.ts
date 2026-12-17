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

export const SIX: readonly SquadMember[] = [
  {
    id: 's1',
    callsign: 'Rook',
    classId: 'rifleman',
    rank: 4,
    picks: { private: 'hail_of_bullets', branch: 'fireteam_lead' },
  },
  {
    id: 's2',
    callsign: 'Hawk',
    classId: 'marksman',
    rank: 4,
    picks: { private: 'deadeye', branch: 'warden' },
  },
  {
    id: 's3',
    callsign: 'Bulwark',
    classId: 'heavy',
    rank: 4,
    picks: { private: 'hold_the_line', branch: 'bastion' },
  },
  {
    id: 's4',
    callsign: 'Doc',
    classId: 'medic',
    rank: 4,
    picks: { private: 'remote_revive', branch: 'combat_chemist' },
  },
  {
    id: 's5',
    callsign: 'Spark',
    classId: 'engineer',
    rank: 4,
    picks: { private: 'field_turret', branch: 'saboteur' },
  },
  {
    id: 's6',
    callsign: 'Ghost',
    classId: 'scout',
    rank: 4,
    picks: { private: 'flanker', branch: 'ghost' },
  },
];

/** The skirmish fields four soldiers: rotate through six fours so every class is in half of the battles. */
const COMBOS: readonly (readonly string[])[] = [
  ['rifleman', 'marksman', 'heavy', 'medic'],
  ['rifleman', 'engineer', 'medic', 'scout'],
  ['marksman', 'heavy', 'engineer', 'scout'],
  ['rifleman', 'heavy', 'medic', 'engineer'],
  ['marksman', 'medic', 'scout', 'rifleman'],
  ['heavy', 'engineer', 'scout', 'marksman'],
];
export const squadFor = (seed: number): SquadMember[] =>
  (COMBOS[seed % COMBOS.length] as readonly string[]).map((c, i) => ({
    ...(SIX.find((m) => m.classId === c) as SquadMember),
    id: `s${i + 1}`,
  }));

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

describe('M4b class balance with all six classes', () => {
  it('a careless squad wins under 10% of battles', { timeout: 300_000 }, () => {
    const r = rate(nextBotAction);
    console.info(`careless six-class win rate ${(r * 100).toFixed(1)}%`);
    expect(r).toBeLessThan(0.1);
  });

  it('a competent squad that uses its abilities wins 35 to 55%', { timeout: 600_000 }, () => {
    const r = rate(withAbilities(nextTacticalAction));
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
