/**
 * The colony sync protocol, as pure functions. The edge function (Supabase) and the local backend both run
 * `processSync`; the client runs `reconcile` to lay its unacknowledged actions on top of the server's state.
 * All time comes from the caller (`serverMs`): nothing here reads a clock.
 */
import { COLONY_VERSION } from '../../data/colony/balance';
import { applyAction } from './actions';
import { migrateColony } from './migrate';
import { simulate } from './sim';
import { createColony, serializeColony } from './state';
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
  'build',
  'upgrade',
  'move',
  'demolish',
  'dig',
  'assign',
  'autoAssign',
  'lock',
  'collect',
  'collectAll',
]);

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/** Validate untrusted JSON into a SyncRequest (throws SyncError 400). */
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
      !ACTION_TYPES.has(a.action.type)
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
 * `seed` the seed for a brand-new colony. Returns the row to store and the response to send.
 */
export function processSync(
  row: ColonyRow | null,
  request: SyncRequest,
  serverMs: number,
  seed: number,
): { row: ColonyRow; response: SyncResponse } {
  const serverMinute = minuteOf(serverMs);
  let state = row ? migrateColony(row.state) : createColony(seed, serverMinute);
  let seq = row?.seq ?? 0;
  const rejected: RejectedAction[] = [];

  if (request.op === 'actions') {
    for (const a of request.actions) {
      if (a.seq <= seq) continue; // a retry of something already applied
      seq = a.seq;
      const lo = state.minute;
      const hi = Math.max(serverMinute, lo);
      const wanted = Number.isFinite(a.minute) ? Math.floor(a.minute) : hi;
      const minute = Math.min(Math.max(wanted, lo), hi);
      try {
        const res = applyAction(state, a.action, minute);
        state = res.state;
        if (!res.ok) rejected.push({ seq: a.seq, error: String(res.error) });
      } catch {
        rejected.push({ seq: a.seq, error: 'bad_action' });
      }
    }
  }
  state = simulate(state, serverMinute).state;
  const out: ColonyRow = {
    state: serializeColony(state),
    minute: state.minute,
    seq,
    version: COLONY_VERSION,
  };
  return { row: out, response: { state, serverMs, seq, rejected } };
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
