/**
 * The colony sync protocol, as pure functions. The edge function (Supabase) and the local backend both run
 * `processSync`; the client runs `reconcile` to lay its unacknowledged actions on top of the server's state.
 * All time comes from the caller (`serverMs`): nothing here reads a clock.
 */
import { DEFENSE_DROP_MAX } from '../../data/ground/balance';
import { COLONY_VERSION } from '../../data/colony/balance';
import { CLASSES } from '../../data/classes';
import { IMPROVEMENT_IDS } from '../../data/eden/improvements';
import { DOCTRINES, MAX_SQUAD, SUPPORT_STRENGTH } from '../../data/missions/balance';
import { HULL_ROOMS, PRESET_SLOTS } from '../../data/soldiers/balance';
import { RUN_ORDERS, SHUTTLE_UPGRADE_IDS } from '../../data/eden/shuttle';
import { SPEED_MAX_AGE_MINUTES, SPEED_MAX_CRYO } from '../../data/store';
import { applyGrants } from '../store/grants';
import { setStore } from '../store/server';
import type { ServerStore } from '../store/server';
import { MAX_PRIORITIES, PRIORITY_ROOMS } from '../../data/signal/priorities';
import { MAX_RESPONDERS } from '../../data/vault/balance';
import { markSeen } from '../aegis/online';
import { MAX_REPORT_HP, MAX_REPORT_KILLS, MISSION_KINDS } from '../missions/actions';
import { applyAction } from './actions';
import { migrateColony } from './migrate';
import { simulate } from './sim';
import { createColony, serializeColony } from './state';
import {
  MAX_LOG_ACTIONS,
  MAX_LOG_BYTES,
  MAX_REPLAY_ACTIONS,
  MAX_REPLAY_MS,
} from '../../data/missions/balance';
import { MAX_ORDERS } from '../../data/shipbattle/balance';
import { OPENING_STEPS } from '../campaign/opening';
import { checkReport } from '../missions/verify';
import type { BattleFlag } from '../missions/verify';
import type { ColonyAction, ColonyState } from './types';

export const MAX_BATCH = 200;

const MS_PER_MINUTE = 60_000;

export interface SyncAction {
  /** Client-assigned, increasing. The server skips anything at or below the last one it applied. */
  seq: number;
  /** The colony minute the client applied it at. The server clamps it to [colony minute, server minute]. */
  minute: number;
  action: ColonyAction;
}

export type SyncRequest =
  | { slot: number; op: 'load' }
  | { slot: number; op: 'actions'; baseSeq: number; actions: SyncAction[] };

export interface RejectedAction {
  seq: number;
  error: string;
}

export interface SyncResponse {
  state: ColonyState;
  serverMs: number;
  /** The last action number the server has applied or rejected. */
  seq: number;
  rejected: RejectedAction[];
  /** Hand-played results the replay could not prove, or overruled. */
  battleFlags?: { seq: number; flag: BattleFlag }[];
}

/** What the server stores per (user, slot). */
export interface ColonyRow {
  state: string;
  minute: number;
  seq: number;
  version: number;
}

export class SyncError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const ACTION_TYPES = new Set([
  'queueResearch',
  'unqueueResearch',
  'deferResearch',
  'pickAbility',
  'respec',
  'trainSoldier',
  'setPreset',
  'craft',
  'cancelCraft',
  'equip',
  'unequip',
  'convertSalvage',
  'upgradeHull',
  'build',
  'upgrade',
  'move',
  'demolish',
  'dig',
  'setPost',
  'repairKindling',
  'assign',
  'autoAssign',
  'lock',
  'collect',
  'collectAll',
  'found',
  'crewOrder',
  'improve',
  'sendDown',
  'recall',
  'cancelShuttle',
  'enlist',
  'standDown',
  'launchMission',
  'openBattle',
  'reportBattle',
  'station',
  'relieve',
  'respond',
  'runOrder',
  'upgradeShuttle',
  'rebuildShuttle',
  'sendCrew',
  'repairRoom',
  'overclock',
  'armCrew',
  'upgradeShip',
  'assignPilot',
  'freeWake',
  'wake',
  'restore',
  'tightBeam',
  'goQuiet',
  'tellSignal',
  'setPriorities',
  'answerMissionEvent',
  'callSupport',
  'extractSquad',
  'trainCinder',
  'setRelaxedTimers',
  'dropToDefend',
  'beginPrologue',
  'openingTick',
  'letBridgeChoose',
  'continueOpening',
  'reportOpeningBattle',
  'leaveHangar',
  'skipOpening',
  'answerEvent',
  'chooseWake',
  'startHold',
  'holdSacrifice',
  'beginActTwo',
  'chooseWreck',
  'startConvoy',
  'abortConvoy',
  'letGoCall',
  'speedUp',
]);

/** Every action type a client may send. */
export const SYNC_ACTION_TYPES: readonly string[] = [...ACTION_TYPES];

const SLOT_NAMES: readonly string[] = ['weapon', 'armor', 'gadget', 'utility', 'attachment'];

/** Most colonist ids one sendDown or recall may carry (a settlement holds 30; the ship starts with 20). */
const MAX_IDS = 100;

/** Most entries a crew order may carry (one per crewed improvement kind). */
const MAX_ORDER = 8;

const isString = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 64;
const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.length <= MAX_IDS && v.every(isString);

const isInt = (v: unknown, lo: number, hi: number): boolean =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isOwn = (table: object, key: unknown): boolean =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key);

/** Shape check of a hand-played result (the rules then check it against the mission). */
function validBattleResult(r: unknown): boolean {
  if (!isObject(r)) return false;
  if (!isInt(r.battleSeed, 0, 0xffffffff)) return false;
  if (r.outcome !== 'success' && r.outcome !== 'partial' && r.outcome !== 'failure') return false;
  // A defense fields the garrison's squad and a drop team; a mission its squad and its reinforcements.
  if (!Array.isArray(r.soldiers) || r.soldiers.length > MAX_SQUAD + DEFENSE_DROP_MAX) return false;
  if (r.survivors !== undefined && !isInt(r.survivors, 0, 4)) return false;
  if (r.beatClock !== undefined && typeof r.beatClock !== 'boolean') return false;
  return r.soldiers.every(
    (e: unknown) =>
      isObject(e) &&
      isString(e.id) &&
      isInt(e.maxHp, 1, MAX_REPORT_HP) &&
      isInt(e.hp, 0, MAX_REPORT_HP) &&
      typeof e.wounded === 'boolean' &&
      typeof e.dead === 'boolean' &&
      isInt(e.kills, 0, MAX_REPORT_KILLS),
  );
}

/** Shape check for the Eden and mission actions (the older actions are validated by the rules themselves). */
function validEdenShape(a: Record<string, unknown>): boolean {
  switch (a.type) {
    case 'enlist':
      return isString(a.colonistId) && CLASSES.some((c) => c.id === a.classId);
    case 'standDown':
      return isString(a.colonistId);
    case 'launchMission':
      return (
        (MISSION_KINDS as readonly unknown[]).includes(a.kind) &&
        isString(a.hex) &&
        Array.isArray(a.soldierIds) &&
        a.soldierIds.length <= MAX_SQUAD &&
        a.soldierIds.every(isString) &&
        (a.supportId === undefined || isOwn(SUPPORT_STRENGTH, a.supportId)) &&
        (a.mode === 'auto' || a.mode === 'manual') &&
        (a.doctrine === undefined || isOwn(DOCTRINES, a.doctrine)) &&
        (a.drop === undefined || typeof a.drop === 'boolean') &&
        (a.callId === undefined || isString(a.callId))
      );
    case 'letGoCall':
      return isString(a.callId);
    case 'speedUp':
      return isString(a.timer) && isInt(a.cryo, 1, SPEED_MAX_CRYO);
    case 'answerMissionEvent':
      return (
        isString(a.missionId) &&
        (a.choice === 'command' || (typeof a.choice === 'number' && isInt(a.choice, 0, 9)))
      );
    case 'callSupport':
      return (
        isString(a.missionId) &&
        (a.option === 'orbital' || a.option === 'reinforce' || a.option === 'medevac') &&
        (a.soldierIds === undefined ||
          (Array.isArray(a.soldierIds) && a.soldierIds.length <= 5 && a.soldierIds.every(isString)))
      );
    case 'extractSquad':
      return isString(a.missionId);
    case 'trainCinder':
      return isString(a.colonistId);
    case 'setRelaxedTimers':
      return a.mode === 'standard' || a.mode === 'doubled' || a.mode === 'off';
    case 'dropToDefend':
      return (
        isString(a.attackId) &&
        Array.isArray(a.soldierIds) &&
        a.soldierIds.length <= 5 &&
        a.soldierIds.every(isString)
      );
    case 'openBattle':
      return isString(a.missionId);
    case 'reportBattle':
      return isString(a.missionId) && validBattleResult(a.result);
    case 'found':
      return Number.isInteger(a.q) && Number.isInteger(a.r);
    case 'crewOrder':
      return (
        isString(a.settlementId) &&
        Array.isArray(a.order) &&
        a.order.length > 0 &&
        a.order.length <= MAX_ORDER &&
        a.order.every((id) => (IMPROVEMENT_IDS as readonly string[]).includes(id as string))
      );
    case 'improve':
      return (
        isString(a.settlementId) &&
        isString(a.hex) &&
        typeof a.improvement === 'string' &&
        (IMPROVEMENT_IDS as readonly string[]).includes(a.improvement)
      );
    case 'sendDown':
      return isStringList(a.colonistIds) && isString(a.settlementId);
    case 'recall':
      return isStringList(a.colonistIds);
    case 'queueResearch':
    case 'unqueueResearch':
    case 'deferResearch':
      return isString(a.nodeId);
    case 'cancelShuttle':
      return isString(a.colonistId);
    case 'pickAbility':
      return (
        isString(a.colonistId) &&
        (a.slot === 'private' || a.slot === 'branch' || a.slot === 'command') &&
        isString(a.id)
      );
    case 'respec':
      return isString(a.colonistId);
    case 'trainSoldier':
      return isString(a.colonistId) && typeof a.training === 'boolean';
    case 'setPreset':
      return (
        isInt(a.slot, 0, PRESET_SLOTS - 1) &&
        Array.isArray(a.soldierIds) &&
        a.soldierIds.length <= MAX_SQUAD &&
        a.soldierIds.every(isString)
      );
    case 'craft':
      return isString(a.item) && isInt(a.mark, 1, 3);
    case 'cancelCraft':
      return isString(a.jobId);
    case 'equip':
      return (
        isString(a.colonistId) &&
        SLOT_NAMES.includes(a.slot as string) &&
        isString(a.item) &&
        (a.mark === undefined || isInt(a.mark, 1, 3))
      );
    case 'unequip':
      return (
        isString(a.colonistId) &&
        SLOT_NAMES.includes(a.slot as string) &&
        (a.item === undefined || isString(a.item))
      );
    case 'convertSalvage':
      return isInt(a.amount, 1, 100_000);
    case 'upgradeHull':
      return (HULL_ROOMS as readonly unknown[]).includes(a.room);
    case 'station':
      return isString(a.settlementId) && isStringList(a.soldierIds);
    case 'relieve':
      return isStringList(a.soldierIds);
    case 'respond':
      return (
        isString(a.attackId) &&
        (a.response === 'defend' || a.response === 'auto' || a.response === 'leave')
      );
    case 'sendCrew':
      return (
        isString(a.roomId) && isStringList(a.colonistIds) && a.colonistIds.length <= MAX_RESPONDERS
      );
    case 'repairRoom':
      return isString(a.roomId) && (a.builderId === undefined || isString(a.builderId));
    case 'overclock':
      return isString(a.roomId);
    case 'armCrew':
      return (
        Array.isArray(a.colonistIds) && a.colonistIds.length <= 24 && a.colonistIds.every(isString)
      );
    case 'upgradeShip':
      return a.upgrade === 'pressure_doors';
    case 'assignPilot':
      return a.colonistId === null || isString(a.colonistId);
    case 'restore':
      return isString(a.hex);
    case 'wake':
    case 'freeWake':
      return true;
    case 'tightBeam':
      return isString(a.roomId) && typeof a.on === 'boolean';
    case 'goQuiet':
      return isString(a.kindlingId) && typeof a.on === 'boolean';
    case 'tellSignal':
      return true;
    case 'setPriorities':
      return (
        Array.isArray(a.priorities) &&
        a.priorities.length <= MAX_PRIORITIES &&
        a.priorities.every((p) => isOwn(PRIORITY_ROOMS, p))
      );
    case 'beginPrologue':
    case 'openingTick':
    case 'letBridgeChoose':
    case 'continueOpening':
    case 'leaveHangar':
    case 'startHold':
    case 'beginActTwo':
    case 'abortConvoy':
      return true;
    case 'chooseWreck':
      return a.choice === 'strip' || a.choice === 'bury';
    case 'startConvoy':
      return (
        (a.route === 'river' || a.route === 'highway') &&
        Array.isArray(a.soldierIds) &&
        a.soldierIds.length <= MAX_SQUAD &&
        a.soldierIds.every(isString)
      );
    case 'reportOpeningBattle':
      return (
        (a.battle === 'escape' || a.battle === 'eden' || a.battle === 'hangar') &&
        Number.isSafeInteger(a.seed) &&
        Array.isArray(a.log) &&
        a.log.length <= MAX_ORDERS &&
        JSON.stringify(a.log).length <= MAX_LOG_BYTES
      );
    case 'skipOpening':
      return a.to === undefined || (OPENING_STEPS as readonly unknown[]).includes(a.to);
    case 'answerEvent':
      return isString(a.eventId) && isInt(a.choice, 0, 3);
    case 'chooseWake':
      return a.choice === 'needed' || a.choice === 'volunteers';
    case 'holdSacrifice':
      return (
        (a.kind === 'rearguard' || a.kind === 'kill_zone' || a.kind === 'overclock') &&
        (a.target === undefined || isString(a.target))
      );
    case 'runOrder':
      return isOwn(RUN_ORDERS, a.order);
    case 'upgradeShuttle':
      return (
        typeof a.upgrade === 'string' &&
        (SHUTTLE_UPGRADE_IDS as readonly string[]).includes(a.upgrade)
      );
    default:
      return true;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Keep only the queued actions this build still understands. An outbox written before an update can hold an
 * action whose type or shape no longer exists (v2's `work`): the server would answer 400 for the whole batch,
 * so the client drops those entries when it reads its queue instead.
 */
export function dropUnknownActions(list: readonly SyncAction[]): SyncAction[] {
  return list.filter((a) => {
    const act = (a as { action?: unknown } | null)?.action;
    return (
      isObject(act) &&
      typeof act.type === 'string' &&
      ACTION_TYPES.has(act.type) &&
      validEdenShape(act)
    );
  });
}

/** Validate untrusted JSON into a SyncRequest (throws SyncError 400). An action of an unknown type is kept and rejected by `processSync`; a known type with a bad shape fails the request. */
export function parseSyncRequest(body: unknown): SyncRequest {
  if (!isObject(body)) throw new SyncError('bad request');
  const slot = body.slot;
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > 2) {
    throw new SyncError('bad slot');
  }
  if (body.op === 'load') return { slot, op: 'load' };
  if (body.op !== 'actions') throw new SyncError('bad op');
  const baseSeq = body.baseSeq;
  if (typeof baseSeq !== 'number' || !Number.isInteger(baseSeq) || baseSeq < 0) {
    throw new SyncError('bad baseSeq');
  }
  if (!Array.isArray(body.actions)) throw new SyncError('bad actions');
  if (body.actions.length > MAX_BATCH) throw new SyncError('batch too large', 413);
  const actions: SyncAction[] = body.actions.map((a: unknown) => {
    if (
      !isObject(a) ||
      typeof a.seq !== 'number' ||
      !Number.isInteger(a.seq) ||
      a.seq < 1 ||
      typeof a.minute !== 'number' ||
      !isObject(a.action) ||
      typeof a.action.type !== 'string' ||
      (ACTION_TYPES.has(a.action.type) && !validEdenShape(a.action))
    ) {
      throw new SyncError('bad action');
    }
    return { seq: a.seq, minute: a.minute, action: a.action as unknown as ColonyAction };
  });
  return { slot, op: 'actions', baseSeq, actions };
}

export const minuteOf = (ms: number): number => Math.floor(ms / MS_PER_MINUTE);

/**
 * Handle one request. `row` is the stored colony (null for a first launch), `serverMs` the server's time,
 * `seed` the seed for a brand-new colony, `clock` the time in ms while the request runs (it limits battle replays;
 * without one there is no limit). Returns the row to store and the response to send.
 */
export function processSync(
  row: ColonyRow | null,
  request: SyncRequest,
  serverMs: number,
  seed: number,
  store?: ServerStore,
  clock?: () => number,
): { row: ColonyRow; response: SyncResponse } {
  const serverMinute = minuteOf(serverMs);
  let state = row ? migrateColony(row.state) : createColony(seed, serverMinute);
  let seq = row?.seq ?? 0;
  const rejected: RejectedAction[] = [];
  const battleFlags: NonNullable<SyncResponse['battleFlags']> = [];
  let replayed = 0; // actions of battle logs replayed for this request
  const startedMs = clock?.() ?? 0;
  const outOfTime = (): boolean => clock !== undefined && clock() - startedMs > MAX_REPLAY_MS;
  setStore(state, store, serverMinute); // the server's switch, before any action is judged

  if (request.op === 'actions') {
    for (const a of request.actions) {
      if (a.seq <= seq) continue; // a retry of something already applied
      seq = a.seq;
      if (!ACTION_TYPES.has(a.action.type)) {
        // A type this build does not know (an older client's action): skip it, keep the rest of the batch.
        rejected.push({ seq: a.seq, error: 'colony.error.unknown_action' });
        continue;
      }
      // Bought time is never backdated. Free actions keep their own minute, so offline play is not lost.
      if (a.action.type === 'speedUp' && !(a.minute >= serverMinute - SPEED_MAX_AGE_MINUTES)) {
        rejected.push({ seq: a.seq, error: 'colony.error.speed_stale' });
        continue;
      }
      const lo = state.minute;
      const hi = Math.max(serverMinute, lo);
      const wanted = Number.isFinite(a.minute) ? Math.floor(a.minute) : hi;
      const minute = Math.min(Math.max(wanted, lo), hi);
      try {
        let action = a.action;
        // A hand-played result is what its action log replays to. At most a few replays a request.
        if (action.type === 'reportBattle') {
          const length = Array.isArray(action.result.log) ? action.result.log.length : 0;
          const checked = checkReport(
            state,
            action.missionId,
            action.result,
            MAX_REPLAY_ACTIONS - replayed,
            outOfTime,
          );
          if (checked) {
            replayed += length <= MAX_LOG_ACTIONS ? length : 0;
            action = { ...action, result: checked.result };
            if (checked.flag) battleFlags.push({ seq: a.seq, flag: checked.flag });
          }
        }
        const res = applyAction(state, action, minute);
        state = res.state;
        if (!res.ok) rejected.push({ seq: a.seq, error: String(res.error) });
      } catch {
        rejected.push({ seq: a.seq, error: 'bad_action' });
      }
    }
  }
  state = markSeen(simulate(state, serverMinute).state, serverMinute); // a sync is the player being here
  if (store?.grants) applyGrants(state, store.grants, store.marked); // paid and watched rewards, once each
  const out: ColonyRow = {
    state: serializeColony(state),
    minute: state.minute,
    seq,
    version: COLONY_VERSION,
  };
  return {
    row: out,
    response: {
      state,
      serverMs,
      seq,
      rejected,
      ...(battleFlags.length > 0 ? { battleFlags } : {}),
    },
  };
}

/**
 * The client's best guess of the colony: the server's state with every action the server has not
 * acknowledged yet applied on top at the minute it was made (never before the state's own minute, the same
 * clamp the server uses), then simulated to `minute`. Actions the rules now refuse are dropped (the server
 * will reject them too).
 */
export function reconcile(
  server: ColonyState,
  pending: readonly SyncAction[],
  minute: number,
): ColonyState {
  let state = server;
  for (const p of pending) {
    state = applyAction(state, p.action, Math.max(state.minute, p.minute)).state;
  }
  return simulate(state, minute).state;
}
