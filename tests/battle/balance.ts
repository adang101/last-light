/**
 * Balance harness: plays whole M1 battles with a bot over a range of seeds and summarises the
 * outcomes. Used by tests/battle/balance.test.ts (regression bands) and `npm run balance` (table).
 */
import { M1_SKIRMISH } from '../../src/data';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import { MISSIONS } from '../../src/data/mapgen/missions';
import { POD_TEMPLATES } from '../../src/data/mapgen/podTemplates';
import { generateMap } from '../../src/shared/mapgen/generate';
import { missionStage } from '../../src/shared/mapgen/mission';
import { podStage } from '../../src/shared/mapgen/pods';
import { withObjective } from './objectiveBot';
import type { MapDef } from '../../src/shared/battle';
import { applyAction, createBattle } from '../../src/shared/battle';
import type { Action, BattleEvent, BattleState } from '../../src/shared/battle';
import { nextBotAction } from './bot';
import { nextTacticalAction } from './tacticalBot';

export type Bot = (state: BattleState) => Action | null;

export const BOTS: Record<'crude' | 'tactical', Bot> = {
  crude: nextBotAction,
  tactical: nextTacticalAction,
};

/** Per-seed generated maps of a mission type (colony outskirts), for `runBalance(bot, seeds, mapFor)`. */
export function genMapFor(missionType: string, difficulty = 1): (seed: number) => MapDef {
  return (seed) =>
    generateMap(
      { seed, biome: process.env.BALANCE_BIOME ?? 'outskirts', missionType, difficulty },
      {
        registry: MAPGEN_REGISTRY,
        missions: MISSIONS,
        podTemplates: POD_TEMPLATES,
        missionStage,
        podStage,
      },
    );
}

/** The same bots, taught the interact / extract objective (a no-op on eliminate maps). */
export const OBJECTIVE_BOTS: Record<'crude' | 'tactical', Bot> = {
  crude: withObjective(nextBotAction),
  tactical: withObjective(nextTacticalAction),
};

export interface BattleResult {
  seed: number;
  won: boolean;
  /** True when the battle was still going at the turn cap (counts as a loss). */
  timedOut: boolean;
  turns: number;
  /** Soldiers dead at the end. */
  killed: number;
  /** Soldiers that went down at some point but were alive at the end. */
  downedSurvived: number;
}

export function playOne(
  bot: Bot,
  seed: number,
  maxTurns = Number(process.env.BALANCE_TURNS ?? 90),
  map: MapDef = M1_SKIRMISH,
): BattleResult {
  let state = createBattle({ seed, map });
  const downed = new Set<string>();
  let guard = 0;
  while (state.outcome === 'ongoing' && state.turn <= maxTurns && guard++ < 2000) {
    const action = bot(state) ?? { type: 'endTurn' };
    const r = applyAction(state, action);
    if (!r.ok) throw new Error(`bot made illegal move ${JSON.stringify(action)}: ${r.error?.key}`);
    state = r.state;
    for (const e of r.events as BattleEvent[]) if (e.type === 'unit_downed') downed.add(e.unitId);
  }
  const soldiers = state.units.filter((u) => u.team === 'player');
  const killed = soldiers.filter((u) => u.status === 'dead').length;
  const downedSurvived = [...downed].filter(
    (id) => state.units.find((u) => u.id === id)?.status !== 'dead',
  ).length;
  return {
    seed,
    won: state.outcome === 'victory',
    timedOut: state.outcome === 'ongoing',
    turns: state.turn,
    killed,
    downedSurvived,
  };
}

export interface BalanceSummary {
  battles: number;
  winRate: number;
  timeoutRate: number;
  meanKilled: number;
  meanDownedSurvived: number;
  /** Over wins only. */
  win: {
    count: number;
    meanKilled: number;
    meanDowned: number;
    /** Mean of killed + downedSurvived. */
    meanHurt: number;
    /** Fraction of wins with at least one soldier killed. */
    anyKilled: number;
  };
  turns: {
    median: number;
    p10: number;
    p90: number;
    mean: number;
    winMedian: number;
    /** Fraction of battles that ended within 12 to 25 turns. */
    inBand: number;
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const quantile = (xs: number[], q: number) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number;
};

export function summarize(results: BattleResult[]): BalanceSummary {
  const wins = results.filter((r) => r.won);
  const turns = results.map((r) => r.turns);
  return {
    battles: results.length,
    winRate: wins.length / Math.max(1, results.length),
    timeoutRate: results.filter((r) => r.timedOut).length / Math.max(1, results.length),
    meanKilled: mean(results.map((r) => r.killed)),
    meanDownedSurvived: mean(results.map((r) => r.downedSurvived)),
    win: {
      count: wins.length,
      meanKilled: mean(wins.map((r) => r.killed)),
      meanDowned: mean(wins.map((r) => r.downedSurvived)),
      meanHurt: mean(wins.map((r) => r.killed + r.downedSurvived)),
      anyKilled: wins.length ? wins.filter((r) => r.killed > 0).length / wins.length : 0,
    },
    turns: {
      median: quantile(turns, 0.5),
      p10: quantile(turns, 0.1),
      p90: quantile(turns, 0.9),
      mean: mean(turns),
      inBand: turns.filter((t) => t >= 12 && t <= 25).length / Math.max(1, turns.length),
      winMedian: quantile(
        wins.map((r) => r.turns),
        0.5,
      ),
    },
  };
}

/** `mapFor` picks the map per seed (default: the hand-made M1 skirmish). */
export function runBalance(
  bot: Bot,
  seeds: number[],
  mapFor?: (seed: number) => MapDef,
): BalanceSummary {
  return summarize(
    seeds.map((s) =>
      mapFor
        ? playOne(bot, s, Number(process.env.BALANCE_TURNS ?? 90), mapFor(s))
        : playOne(bot, s),
    ),
  );
}

export function seedRange(from: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => from + i);
}

export function formatTable(rows: { name: string; summary: BalanceSummary }[]): string {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const f = (x: number) => x.toFixed(2);
  const head = [
    'bot',
    'n',
    'win%',
    'timeout%',
    'killed',
    'downed',
    'wins:killed',
    'wins:downed',
    'wins:hurt',
    'wins:>=1 dead',
    'turns med',
    'p10-p90',
    'win med',
    '12-25t',
  ];
  const lines = rows.map(({ name, summary: s }) => [
    name,
    String(s.battles),
    pct(s.winRate),
    pct(s.timeoutRate),
    f(s.meanKilled),
    f(s.meanDownedSurvived),
    f(s.win.meanKilled),
    f(s.win.meanDowned),
    f(s.win.meanHurt),
    pct(s.win.anyKilled),
    String(s.turns.median),
    `${s.turns.p10}-${s.turns.p90}`,
    String(s.turns.winMedian),
    pct(s.turns.inBand),
  ]);
  const widths = head.map((h, i) =>
    Math.max(h.length, ...lines.map((l) => (l[i] as string).length)),
  );
  const fmt = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i] as number)).join('  ');
  return [fmt(head), fmt(widths.map((w) => '-'.repeat(w))), ...lines.map(fmt)].join('\n');
}
