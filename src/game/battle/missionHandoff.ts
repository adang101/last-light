/**
 * The colony side of a mission battle, free of Phaser: starting a battle from a mission at contact, and filing its
 * result exactly once. The battle scene never touches the colony: it queues the result (`queueReport`) and the colony
 * scene files it (`fileDueReport`) when the server would take it, so a battle that ends within the 5-minute floor, or
 * while the colony is not running, still reports once and only once.
 */
import { MIN_BATTLE_MINUTES } from '../../data/missions/balance';
import { colonistName } from '../../shared/colony/colonists';
import type { BattleResult, ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { missionBattleSpec, type BattleSpec } from '../../shared/missions';
import type { MissionBattleContext } from './battleSave';

/** What the handoff needs of the running colony: its state, and the one way to change it (applied and recorded). */
export interface MissionHost {
  slot: number;
  state(): ColonyState;
  /** Run an action at the colony clock's minute, apply it and keep it for the server; the error key on failure. */
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  /** The colony clock's minute now. */
  minute(): number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type PrepareResult =
  | { ok: true; context: MissionBattleContext }
  | { ok: false; error: ColonyErrorKey | 'colony.error.mission_unknown' };

/** Soldiers' names, for the battle's callsigns and the report. */
export function squadNames(
  state: ColonyState,
  soldierIds: readonly string[],
  translate: (key: string) => string,
): Record<string, string> {
  const names: Record<string, string> = {};
  for (const id of soldierIds) {
    const c = state.colonists.find((x) => x.id === id);
    if (c) names[id] = colonistName(c, translate);
  }
  return names;
}

/**
 * The battle spec of a mission that is waiting at contact or already opened (a battle that was left and is being
 * resumed has lost its `awaiting_battle` status, so the rules' own spec is asked for as if it still waited).
 */
export function specOf(state: ColonyState, missionId: string): BattleSpec | null {
  const m = state.missions.find((x) => x.id === missionId);
  if (!m || (m.status !== 'awaiting_battle' && m.status !== 'in_battle')) return null;
  const waiting: ColonyState =
    m.status === 'awaiting_battle'
      ? state
      : {
          ...state,
          missions: state.missions.map((x) =>
            x.id === missionId ? { ...x, status: 'awaiting_battle' as const } : x,
          ),
        };
  return missionBattleSpec(waiting, missionId);
}

/**
 * Start a mission battle: build its spec and, for a mission at contact, dispatch `openBattle` (which starts the
 * server's clock on the battle). A mission already `in_battle` (left or reloaded) is not opened again.
 */
export function prepareMission(
  host: MissionHost,
  missionId: string,
  translate: (key: string) => string,
): PrepareResult {
  const state = host.state();
  const m = state.missions.find((x) => x.id === missionId);
  if (!m) return { ok: false, error: 'colony.error.mission_unknown' };
  const spec = specOf(state, missionId);
  if (!spec) return { ok: false, error: 'colony.error.mission_not_awaiting' };
  if (m.status === 'awaiting_battle') {
    const err = host.dispatch({ type: 'openBattle', missionId });
    if (err) return { ok: false, error: err };
  }
  return {
    ok: true,
    context: {
      slot: host.slot,
      missionId,
      spec,
      names: squadNames(state, m.soldierIds, translate),
    },
  };
}

// ------------------------------------------------------------------------------------------------ the report queue

export interface PendingReport {
  missionId: string;
  result: BattleResult;
}

export const pendingKey = (slot: number, prefix = 'lastlight.'): string =>
  `${prefix}battleReport.${slot}`;

export function readPending(store: Store, slot: number): PendingReport | null {
  try {
    const raw = store.getItem(pendingKey(slot));
    const p = raw ? (JSON.parse(raw) as Partial<PendingReport>) : null;
    return p && typeof p.missionId === 'string' && p.result ? (p as PendingReport) : null;
  } catch {
    return null;
  }
}

/**
 * Keep a finished battle's result until the colony files it. Idempotent: a second call for a battle that is already
 * queued (the scene ending twice) changes nothing. Returns whether this call queued it.
 */
export function queueReport(store: Store, slot: number, report: PendingReport): boolean {
  const existing = readPending(store, slot);
  if (
    existing &&
    existing.missionId === report.missionId &&
    existing.result.battleSeed === report.result.battleSeed
  ) {
    return false;
  }
  store.setItem(pendingKey(slot), JSON.stringify(report));
  return true;
}

export type FileOutcome = 'none' | 'waiting' | 'filed' | 'dropped';

/**
 * File the queued result into the colony once the server would take it (at least `MIN_BATTLE_MINUTES` after the
 * battle was opened). The queue entry is removed as soon as the action is dispatched, so a result is dispatched at
 * most once; an entry for a mission that is gone or no longer in battle (auto-resolved after 24 hours) is dropped.
 */
export function fileDueReport(host: MissionHost, store: Store): FileOutcome {
  const pending = readPending(store, host.slot);
  if (!pending) return 'none';
  const state = host.state();
  const m = state.missions.find((x) => x.id === pending.missionId);
  if (!m || m.status !== 'in_battle' || m.openedAt === null) {
    store.removeItem(pendingKey(host.slot));
    return 'dropped';
  }
  if (host.minute() < m.openedAt + MIN_BATTLE_MINUTES) return 'waiting';
  store.removeItem(pendingKey(host.slot));
  const err = host.dispatch({
    type: 'reportBattle',
    missionId: pending.missionId,
    result: pending.result,
  });
  return err ? 'dropped' : 'filed';
}
