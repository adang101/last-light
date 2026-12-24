/**
 * The colony side of a mission battle, free of Phaser: starting a battle from a mission at contact, and filing its
 * result exactly once. The battle scene never touches the colony: it queues the result (`queueReport`) and the colony
 * scene files it (`fileDueReport`) at once, even inside the 5-minute floor (the rules hold it until the floor), and
 * keeps it queued until the server has acknowledged the action and the colony holds the result, so a result is never
 * lost to a rejected or unsent action, and is never applied twice.
 */
import { colonistName } from '../../shared/colony/colonists';
import type { BattleResult, ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { defenseBattleSpec } from '../../shared/aegis';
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
  /** The sequence number of the last action dispatched (the sync log's), and the highest the server has acknowledged. */
  seq(): number;
  acked(): number;
  /** Whether the run that asked is still the live one (a scene that shut down or restarted says no). */
  current?(): boolean;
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
  const attack = state.aegis.attacks.find((x) => x.id === missionId);
  if (attack) return defenseSpecOf(state, missionId);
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
 * The battle spec of a counterattack at contact (or one already opened, resumed): the rules' defense spec in the
 * mission battle's shape. The defender knows the ground: the force's size is marked (Partial), nothing else.
 */
export function defenseSpecOf(state: ColonyState, attackId: string): BattleSpec | null {
  const a = state.aegis.attacks.find((x) => x.id === attackId);
  if (!a || (a.status !== 'awaiting_battle' && a.status !== 'in_battle')) return null;
  const waiting: ColonyState =
    a.status === 'awaiting_battle'
      ? state
      : {
          ...state,
          aegis: {
            ...state.aegis,
            attacks: state.aegis.attacks.map((x) =>
              x.id === attackId ? { ...x, status: 'awaiting_battle' as const } : x,
            ),
          },
        };
  const d = defenseBattleSpec(waiting, attackId);
  if (!d) return null;
  return {
    missionId: d.missionId,
    kind: 'defense',
    battleSeed: d.battleSeed,
    biome: d.biome,
    missionType: d.missionType,
    mapSize: d.mapSize,
    pods: d.pods,
    intel: 'partial',
    marks: { objective: false, podCount: true, podDetail: false },
    squad: d.squad,
    alertTier: d.alertTier,
    supportId: null,
    defense: { turrets: d.turrets, walls: d.walls },
    bonuses: d.bonuses,
    ...(d.cinders ? { cinders: d.cinders } : {}),
  };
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
  // A counterattack is named by its attack id, exactly as a mission by its own.
  const m =
    state.missions.find((x) => x.id === missionId) ??
    state.aegis.attacks.find((x) => x.id === missionId);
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
      names: squadNames(
        state,
        spec.squad.map((s) => s.id),
        translate,
      ),
    },
  };
}

// ------------------------------------------------------------------------------------------------ the report queue

export interface PendingReport {
  missionId: string;
  result: BattleResult;
  /** The result is of a hand-played defense: `missionId` is an attack's. */
  defense?: boolean;
  /** Set once the report was dispatched: its sequence number in the sync log. */
  seq?: number;
  /** How many times it was dispatched (a retry after the server did not take it). */
  tries?: number;
}

/** A report the server never takes (a final rejection) is dropped after this many tries. */
export const MAX_REPORT_TRIES = 3;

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
 * Keep a finished battle's result until the colony has it. Idempotent: a second call for a battle that is already
 * queued (the scene ending twice) changes nothing. Returns whether this call queued it.
 */
export function queueReport(
  store: Store,
  slot: number,
  report: Pick<PendingReport, 'missionId' | 'result' | 'defense'>,
): boolean {
  const existing = readPending(store, slot);
  if (
    existing &&
    existing.missionId === report.missionId &&
    existing.result.battleSeed === report.result.battleSeed
  ) {
    return false;
  }
  store.setItem(
    pendingKey(slot),
    JSON.stringify({
      missionId: report.missionId,
      result: report.result,
      ...(report.defense ? { defense: true } : {}),
    }),
  );
  return true;
}

export const dropPending = (store: Store, slot: number): void => store.removeItem(pendingKey(slot));

/**
 * - `none`: nothing queued.
 * - `sent`: dispatched just now (the colony holds the result, or will once the floor passes), not yet acknowledged.
 * - `waiting`: dispatched earlier, the server has not acknowledged it yet.
 * - `filed`: acknowledged and the colony holds the result: the entry is removed.
 * - `dropped`: the mission is gone, resolved some other way, or the rules keep refusing it: the entry is removed.
 */
export type FileOutcome = 'none' | 'sent' | 'waiting' | 'filed' | 'dropped';

/**
 * File the queued result into the colony. A result is dispatched as soon as the mission is in battle (before the
 * floor too: the rules hold it until `MIN_BATTLE_MINUTES` after the opening). The entry is removed only after the
 * sync log's acknowledgement of that action, and only if the colony then holds the result; when the server did
 * not take it (rejected, or the action never arrived) it is dispatched again, up to `MAX_REPORT_TRIES` times.
 */
const heldResult = (
  m: { pendingResult?: unknown; result?: { auto: boolean } | null } | undefined,
): boolean => !!m && !!(m.pendingResult || (m.result && !m.result.auto));

export function fileDueReport(host: MissionHost, store: Store): FileOutcome {
  const pending = readPending(store, host.slot);
  if (!pending) return 'none';
  const state = host.state();
  const drop = (): FileOutcome => {
    dropPending(store, host.slot);
    return 'dropped';
  };
  // A counterattack's result is named by the attack's id and filed the same way (it leaves the colony once resolved).
  const mission = pending.defense
    ? undefined
    : state.missions.find((x) => x.id === pending.missionId);
  const attack = pending.defense
    ? state.aegis.attacks.find((x) => x.id === pending.missionId)
    : undefined;
  const m = mission ?? attack;
  if (!m && !(pending.defense && pending.seq !== undefined)) return drop();
  if (pending.seq !== undefined) {
    if (host.acked() < pending.seq) return 'waiting';
    // Acknowledged: it counts when the colony holds the hand-played result (held for the floor, or applied).
    if (pending.defense ? !attack || !!attack.pendingResult : heldResult(mission)) {
      dropPending(store, host.slot);
      return 'filed';
    }
    if ((pending.tries ?? 0) >= MAX_REPORT_TRIES) return drop();
  }
  if (!m || m.status !== 'in_battle' || m.openedAt === null) return drop(); // resolved some other way (the 24-hour cap)
  const err = host.dispatch({
    type: 'reportBattle',
    missionId: pending.missionId,
    result: pending.result,
  });
  if (err) return drop();
  const next: PendingReport = { ...pending, seq: host.seq(), tries: (pending.tries ?? 0) + 1 };
  store.setItem(pendingKey(host.slot), JSON.stringify(next));
  return 'sent';
}
