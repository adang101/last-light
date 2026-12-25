/**
 * One colony play session against a ColonySync: predicts locally, keeps the unacknowledged actions in a
 * persisted outbox, flushes them in batches, and reconciles the server's state with what is still pending.
 * Time comes only from the ServerClock (server time plus a monotonic offset).
 */
import { ServerClock } from '../game/colony/clock';
import { COLONY_VERSION } from '../data/colony/balance';
import {
  MAX_BATCH,
  deserializeColony,
  markSeen,
  migrateColony,
  minuteOf,
  reconcile,
  dropUnknownActions,
  serializeColony,
  setStore,
  simulate,
} from '../shared/colony';
import type {
  ColonyAction,
  ColonyState,
  RejectedAction,
  SyncAction,
  SyncResponse,
} from '../shared/colony';
import { FunctionCallError } from './backend';
import { type ColonyAnswer, type ColonySync, NewerGameError } from './colonySync';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const FLUSH_MS = 2_000;
/** With nothing to send, still sync this often (resyncs the clock, applies server-side changes). */
export const HEARTBEAT_MS = 5 * 60_000;
export const BACKOFF_BASE_MS = 2_000;
export const BACKOFF_MAX_MS = 30_000;
const MAX_ROUNDS = 10;

/** The localStorage key prefix of one slot's session data (`.cache`, `.outbox`). */
export const colonyStorageKey = (slot: number, prefix = 'lastlight.'): string =>
  `${prefix}colonysync.${slot}`;

export interface RejectedEntry extends RejectedAction {
  action: ColonyAction | null;
}

export interface FlushResult {
  /** False when nothing was attempted (a flush in flight, backing off, or nothing due). */
  attempted: boolean;
  /** True when the last attempt failed: the game is playing locally, the outbox is kept. */
  offline: boolean;
  /** The reconciled colony to show, when it differs from the one the caller has. */
  adopted: ColonyState | null;
  rejected: RejectedEntry[];
  /** The server answers as a newer game: this session sends nothing more, and the player must reload. */
  newer?: boolean;
}

interface Cache {
  state: string;
  seq: number;
  serverMs: number;
}

export interface SessionOptions {
  sync: ColonySync;
  slot: number;
  storage: Store;
  /** Called before the first request (guest sign-in). A failure is treated as being offline. */
  signIn?: () => Promise<unknown>;
  mono?: () => number;
  deviceNow?: () => number;
  prefix?: string;
}

/**
 * Offline, the server's switch is not known and a bought speed-up would be refused as stale, so spending is shut
 * until the next sync brings the switch back.
 */
function withoutStore(s: ColonyState): ColonyState {
  setStore(s, undefined, s.minute);
  return s;
}

export class ColonySession {
  clock!: ServerClock;
  offline = false;
  private newer = false;
  /** The local backend could not read the save, set it aside and started a new colony. The player is told. */
  setAside = false;
  /**
   * The colony as the player last saw it before this session (the previous session's cached server state
   * with its unacknowledged actions on top), or null on a first launch. The colony report (M2e) is
   * `simulate(lastSeen, now)` from here. Set by `open`.
   */
  lastSeen: ColonyState | null = null;
  private outbox: SyncAction[] = [];
  private ackedSeq = 0;
  private inFlight = false;
  private failures = 0;
  private backoffUntil = 0;
  private lastSync = 0;
  private readonly mono: () => number;
  private readonly key: string;
  /** Who owns the slot's persisted outbox and cache: the newest session (see `owns`). */
  private readonly id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

  constructor(private readonly o: SessionOptions) {
    this.mono = o.mono ?? (() => performance.now());
    this.key = colonyStorageKey(o.slot, o.prefix);
    this.outbox = this.readOutbox();
    try {
      o.storage.setItem(`${this.key}.owner`, this.id);
    } catch {
      /* without storage there is nothing to protect */
    }
  }

  get pending(): number {
    return this.outbox.length;
  }

  /** The highest sequence number the server has acknowledged. */
  get acked(): number {
    return this.ackedSeq;
  }

  /** The sequence number of the action recorded last (0 before any). */
  get lastSeq(): number {
    return Math.max(this.ackedSeq, this.outbox[this.outbox.length - 1]?.seq ?? 0);
  }

  /**
   * Whether this session may write the slot's persisted outbox and cache. A scene that shuts down flushes in the
   * background while the next one (already holding a newer session) starts; the old flush must not put its stale
   * copy over the new session's. The new session re-sends what the old one had not yet had acknowledged: the server
   * ignores a replayed sequence number, so nothing is lost or applied twice.
   */
  private owns(): boolean {
    try {
      const owner = this.o.storage.getItem(`${this.key}.owner`);
      return owner === null || owner === this.id;
    } catch {
      return true;
    }
  }

  /** The colony to start from: the server's (with pending actions on top), or the local cache offline. */
  async open(): Promise<ColonyState> {
    // What the player last saw: read the previous cache and outbox before the server's answer replaces them.
    this.lastSeen = this.seenBefore(this.readCache());
    try {
      await this.o.signIn?.();
      const res = await this.o.sync.request({ slot: this.o.slot, op: 'load' });
      // before anything is taken from the answer: the outbox and the cache stay as they are
      if (res.state.version > COLONY_VERSION) throw new NewerGameError(res.state.version);
      if (res.setAside) this.setAside = true;
      this.clock = new ServerClock(res.serverMs, this.mono);
      this.adoptAck(res);
      this.writeCache(res);
      this.offline = false;
      this.lastSync = this.mono();
      return reconcile(migrateColony(res.state), this.outbox, this.clock.nowMinute());
    } catch (err) {
      if (err instanceof NewerGameError) {
        this.markNewer(err.version);
        throw err;
      }
      // Offline after a newer game has answered: the cache is behind it, and its action numbers may be used.
      const seen = this.newerSeen();
      if (seen > COLONY_VERSION) throw new NewerGameError(seen);
      const cache = this.readCache();
      if (!cache) throw err;
      // Offline start. Never earlier than the last server time seen; the server clamps whatever we send.
      this.clock = new ServerClock(
        Math.max(cache.serverMs, (this.o.deviceNow ?? Date.now)()),
        this.mono,
      );
      this.ackedSeq = cache.seq;
      this.outbox = this.outbox.filter((a) => a.seq > cache.seq);
      this.saveOutbox();
      this.offline = true;
      this.failures = 1;
      this.backoffUntil = this.mono() + BACKOFF_BASE_MS;
      const state = deserializeColony(cache.state); // a cache from before an update is migrated
      return withoutStore(reconcile(state, this.outbox, this.clock.nowMinute()));
    }
  }

  /**
   * The previous session's cached state with the actions still pending then (seq above the cache's) on top,
   * simulated to the latest server time we know of: never the device clock. Null without a previous cache.
   */
  private seenBefore(cache: Cache | null): ColonyState | null {
    if (!cache) return null;
    try {
      const state = deserializeColony(cache.state); // a cache from before an update is migrated
      const pending = this.outbox.filter((a) => a.seq > cache.seq);
      let minute = Math.max(state.minute, minuteOf(cache.serverMs));
      for (const a of pending) minute = Math.max(minute, a.minute);
      return reconcile(state, pending, minute);
    } catch {
      return null;
    }
  }

  /** Remember an action the player just made (already applied locally at `minute`). */
  record(action: ColonyAction, minute: number): void {
    const last = this.outbox[this.outbox.length - 1];
    const seq = Math.max(this.ackedSeq, last?.seq ?? 0) + 1;
    this.outbox.push({ seq, minute, action });
    this.saveOutbox();
  }

  /**
   * Send what is pending (or a heartbeat when due). `current` is the caller's colony right now, read again
   * after the response so that nothing the player did meanwhile is lost.
   */
  async flush(current: () => ColonyState, force = false): Promise<FlushResult> {
    const idle: FlushResult = {
      attempted: false,
      offline: this.offline,
      adopted: null,
      rejected: [],
    };
    if (this.newer) return { ...idle, newer: true };
    if (this.inFlight) return idle;
    const now = this.mono();
    // offline there is always something to do: find the server again (no sooner than the backoff allows)
    const due =
      this.offline || this.outbox.length > 0 || force || now - this.lastSync >= HEARTBEAT_MS;
    if (!due || (!force && now < this.backoffUntil)) return idle;
    this.inFlight = true;
    const rejected: RejectedEntry[] = [];
    let last: SyncResponse | null = null;
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const batch = this.outbox.slice(0, MAX_BATCH);
        let res: ColonyAnswer;
        try {
          res = await this.o.sync.request({
            slot: this.o.slot,
            op: 'actions',
            baseSeq: this.ackedSeq,
            actions: batch,
          });
        } catch (err) {
          const status = err instanceof FunctionCallError ? err.status : undefined;
          if ((status === 400 || status === 413) && batch.length > 0) {
            // The server will never accept this batch: drop it rather than retry forever.
            for (const a of batch)
              rejected.push({ seq: a.seq, error: 'bad_action', action: a.action });
            this.outbox = this.outbox.slice(batch.length);
            this.saveOutbox();
            if (this.outbox.length === 0) break;
            continue;
          }
          if (!(err instanceof NewerGameError)) throw err;
          this.markNewer(err.version);
          break;
        }
        if (res.state.version > COLONY_VERSION) {
          // What it says it has taken, it has: that much leaves the outbox. Nothing else of it can be read.
          this.markNewer(res.state.version);
          this.adoptAck(res);
          break;
        }
        if (res.setAside) this.setAside = true;
        const byseq = new Map(batch.map((a) => [a.seq, a.action]));
        for (const r of res.rejected) rejected.push({ ...r, action: byseq.get(r.seq) ?? null });
        this.clock.resync(res.serverMs);
        this.adoptAck(res);
        this.writeCache(res);
        last = res;
        if (this.outbox.length === 0) break;
      }
      this.failures = 0;
      this.backoffUntil = 0;
      this.lastSync = this.mono();
      this.offline = false;
    } catch {
      this.failures += 1;
      this.backoffUntil =
        this.mono() + Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** (this.failures - 1));
      this.offline = true;
      withoutStore(current());
    } finally {
      this.inFlight = false;
    }
    let adopted: ColonyState | null = null;
    if (last) {
      const mine = current();
      const minute = Math.max(mine.minute, this.clock.nowMinute());
      const theirs = reconcile(migrateColony(last.state), this.outbox, minute);
      const predicted = simulate(mine, minute).state;
      // Where the player was last seen is the server's own mark (every sync sets it): it never makes a difference.
      const same = (a: ColonyState, b: ColonyState): boolean =>
        serializeColony({ ...a, aegis: { ...a.aegis, lastSeen: 0 } }) ===
        serializeColony({ ...b, aegis: { ...b.aegis, lastSeen: 0 } });
      if (!same(theirs, predicted)) adopted = theirs;
      else markSeen(mine, minute); // the sync is the player being here: the local prediction stays online
    }
    return {
      attempted: true,
      offline: this.offline,
      adopted,
      rejected,
      ...(this.newer ? { newer: true } : {}),
    };
  }

  // --- persistence -------------------------------------------------------------------------------------
  private markNewer(version: number): void {
    this.newer = true;
    try {
      this.o.storage.setItem(`${this.key}.newer`, String(version));
    } catch {
      /* without storage there is no offline start either */
    }
  }

  private newerSeen(): number {
    try {
      return Number(this.o.storage.getItem(`${this.key}.newer`)) || 0;
    } catch {
      return 0;
    }
  }

  private adoptAck(res: SyncResponse): void {
    this.ackedSeq = res.seq;
    this.outbox = this.outbox.filter((a) => a.seq > res.seq);
    this.saveOutbox();
  }

  private readOutbox(): SyncAction[] {
    try {
      const raw = this.o.storage.getItem(`${this.key}.outbox`);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(list) ? dropUnknownActions(list as SyncAction[]) : [];
    } catch {
      return [];
    }
  }

  private saveOutbox(): void {
    if (!this.owns()) return;
    try {
      if (this.outbox.length === 0) this.o.storage.removeItem(`${this.key}.outbox`);
      else this.o.storage.setItem(`${this.key}.outbox`, JSON.stringify(this.outbox));
    } catch (err) {
      console.warn('[colony] could not persist the outbox', err);
    }
  }

  private writeCache(res: SyncResponse): void {
    if (!this.owns()) return;
    try {
      const cache: Cache = {
        state: serializeColony(migrateColony(res.state)),
        seq: res.seq,
        serverMs: res.serverMs,
      };
      this.o.storage.setItem(`${this.key}.cache`, JSON.stringify(cache));
    } catch (err) {
      console.warn('[colony] could not cache the colony', err);
    }
  }

  private readCache(): Cache | null {
    try {
      const raw = this.o.storage.getItem(`${this.key}.cache`);
      const c = raw ? (JSON.parse(raw) as Partial<Cache>) : null;
      return c &&
        typeof c.state === 'string' &&
        typeof c.seq === 'number' &&
        typeof c.serverMs === 'number'
        ? (c as Cache)
        : null;
    } catch {
      return null;
    }
  }
}
