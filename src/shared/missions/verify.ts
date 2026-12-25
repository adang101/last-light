/**
 * The server's check of a hand-played result (bible: "action log"). It rebuilds the battle from the setup kept at
 * `openBattle`, replays the client's action log with the shared engine and takes the result from that replay.
 *
 * A report it cannot check is never refused, so an honest player keeps a won battle: it is taken as claimed, marked
 * `unproven`, and pays no Cryo-stock. A cheat gains nothing by breaking the log, only loses the Cryo-stock.
 */
import { MAX_LOG_ACTIONS, MAX_LOG_BYTES } from '../../data/missions/balance';
import { applyAction, type BattleEvent } from '../battle';
import type { BattleResult, ColonyState } from '../colony/types';
import { battleDigest, battleResultFrom, buildMissionBattle, creditKills } from './handBattle';

export type BattleFlag =
  /** No log came with it (an older client). */
  | 'no_log'
  | 'log_too_big'
  /** The request ran out of time to replay it. */
  | 'out_of_time'
  /** The battle was opened before its setup was kept. */
  | 'no_setup'
  /** The log does not replay to the battle the client says it ended in. */
  | 'replay_mismatch'
  /** The log proved another result than the one claimed: the replay's is used. */
  | 'claim_overruled';

export interface CheckedReport {
  result: BattleResult;
  flag?: BattleFlag;
}

const canonical = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

/** A result as the colony takes it: without its proof, and without a mark only the server may set. */
function bare(r: BattleResult): BattleResult {
  const out = { ...r };
  delete out.log;
  delete out.digest;
  delete out.unproven;
  return out;
}

/**
 * The result to apply for a report on `id`. Null when there is nothing to check (no such battle is open, the result is
 * for another battle, or one is already held): the rules answer those themselves.
 */
export function checkReport(
  s: ColonyState,
  id: string,
  report: BattleResult,
  budget: number = MAX_LOG_ACTIONS,
  /** True once the request has spent its time for replays. Only the server has a clock. */
  outOfTime: () => boolean = () => false,
): CheckedReport | null {
  const m = s.missions.find((x) => x.id === id) ?? s.aegis.attacks.find((x) => x.id === id);
  if (!m || m.status !== 'in_battle' || m.pendingResult) return null;
  if (report.battleSeed !== m.battleSeed) return null;
  const claim = bare(report);
  const { log, digest } = report;
  const unproven = (flag: BattleFlag): CheckedReport => ({
    result: { ...claim, unproven: true },
    flag,
  });
  if (!Array.isArray(log) || typeof digest !== 'string') return unproven('no_log');
  if (
    log.length > Math.min(MAX_LOG_ACTIONS, budget) ||
    JSON.stringify(log).length > MAX_LOG_BYTES
  ) {
    return unproven('log_too_big');
  }
  const setup = m.battle;
  if (!setup) return unproven('no_setup');
  if (outOfTime()) return unproven('out_of_time');
  try {
    const initial = buildMissionBattle(setup, {});
    const enemies = new Set(initial.units.filter((u) => u.team === 'enemy').map((u) => u.id));
    const kills: Record<string, number> = {};
    let state = initial;
    for (const action of log) {
      if (outOfTime()) return unproven('out_of_time');
      const r = applyAction(state, action);
      if (!r.ok) return unproven('replay_mismatch');
      state = r.state;
      creditKills(r.events as readonly BattleEvent[], kills, enemies);
    }
    if (state.outcome === 'ongoing' || battleDigest(state) !== digest) {
      return unproven('replay_mismatch');
    }
    const result = bare(battleResultFrom(state, setup, kills));
    return canonical(result) === canonical(claim)
      ? { result }
      : { result, flag: 'claim_overruled' };
  } catch {
    return unproven('replay_mismatch');
  }
}
