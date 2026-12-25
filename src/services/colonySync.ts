/**
 * The colony's server seam. One method: send a sync request, get the authoritative colony back. The
 * Supabase implementation calls the `colony-sync` edge function; the local one runs the very same
 * `processSync` in the page against localStorage, with the device clock as its "server" time, so it is
 * NOT cheat-proof (dev and offline play only).
 */
import { COLONY_VERSION } from '../data/colony/balance';
import { listSlots, processSync, serializeColony } from '../shared/colony';
import type { ServerStore } from '../shared/store';
import type {
  ColonyRow,
  ColonyState,
  DeleteResponse,
  ListResponse,
  StoredRow,
  SyncRequest,
  SyncResponse,
} from '../shared/colony';
import { SAVE_SLOTS } from './backend';
import { type Backend, FunctionCallError, SupabaseBackend } from './backend';

export interface ColonySync {
  readonly kind: 'local' | 'supabase';
  /** Resolves with the server's answer; rejects (FunctionCallError for HTTP failures) when unreachable. */
  request(request: SyncRequest): Promise<ColonyAnswer>;
  /** Summaries of slots 0..2 (null = empty). Never creates a colony. */
  list(): Promise<ListResponse>;
  /** Empty a slot (the server removes the colony). */
  remove(slot: number): Promise<void>;
}

export const FUNCTION_NAME = 'colony-sync';

/** The colony has been written by a newer game than this one, which can neither read it nor safely write it. */
/** The local backend's answer when the save could not be read: it is kept aside and this colony is a new one. */
export type ColonyAnswer = SyncResponse & { setAside?: boolean };

export class NewerGameError extends Error {
  constructor(readonly version: number) {
    super(`the colony is from a newer game (v${version})`);
  }
}

/** The server's side of the store, for the local backend's dev switch (M4i). */
export interface StoreServer {
  server(): ServerStore;
  /** The colony holding the grants has been written. */
  stored(): void;
}

export class SupabaseColonySync implements ColonySync {
  readonly kind = 'supabase';
  constructor(private readonly backend: SupabaseBackend) {}

  async request(request: SyncRequest): Promise<SyncResponse> {
    const data = await this.backend.callFunction(FUNCTION_NAME, request);
    const res = data as Partial<SyncResponse> | null;
    if (!res || typeof res !== 'object' || !res.state || typeof res.serverMs !== 'number') {
      throw new FunctionCallError('bad response from colony-sync');
    }
    return res as SyncResponse;
  }

  async list(): Promise<ListResponse> {
    const data = (await this.backend.callFunction(FUNCTION_NAME, {
      op: 'list',
    })) as Partial<ListResponse> | null;
    if (!data || !Array.isArray(data.slots) || typeof data.serverMs !== 'number') {
      throw new FunctionCallError('bad response from colony-sync');
    }
    return data as ListResponse;
  }

  async remove(slot: number): Promise<void> {
    const data = (await this.backend.callFunction(FUNCTION_NAME, {
      slot,
      op: 'delete',
    })) as Partial<DeleteResponse> | null;
    if (!data || data.deleted !== true)
      throw new FunctionCallError('bad response from colony-sync');
  }
}

/** The save version a stored colony says it is, or 0 when it cannot be told. */
function versionOf(state: string): number {
  try {
    return Number((JSON.parse(state) as { version?: unknown }).version) || 0;
  } catch {
    return 0;
  }
}

/** Keeps the colony in campaign slot `slot` of the local backend, under `colony` (plus its action number). */
export class LocalColonySync implements ColonySync {
  readonly kind = 'local';
  constructor(
    private readonly backend: Backend,
    private readonly now: () => number = Date.now,
    /** Dev only: builds the first colony of an empty slot (the `?story=act2` URL). */
    private readonly starter?: (seed: number, nowMs: number) => Promise<ColonyState>,
    private readonly store?: StoreServer,
  ) {}

  private async read(slot: number): Promise<{
    data: Record<string, unknown>;
    row: StoredRow | null;
  }> {
    const save = await this.backend.loadSave(slot);
    const data =
      save?.data && typeof save.data === 'object' && !Array.isArray(save.data)
        ? (save.data as Record<string, unknown>)
        : {};
    const row: StoredRow | null =
      typeof data.colony === 'string'
        ? {
            state: data.colony,
            minute: typeof data.colonyMinute === 'number' ? data.colonyMinute : 0,
            seq: typeof data.colonySeq === 'number' ? data.colonySeq : 0,
            version: COLONY_VERSION,
            updatedMs: save?.updatedAt ?? null,
          }
        : null;
    return { data, row };
  }

  async list(): Promise<ListResponse> {
    const rows: (StoredRow | null)[] = [];
    for (let slot = 0; slot < SAVE_SLOTS; slot++) rows.push((await this.read(slot)).row);
    return listSlots(rows, this.now());
  }

  async remove(slot: number): Promise<void> {
    const { data } = await this.read(slot);
    const rest = { ...data };
    delete rest.colony;
    delete rest.colonyMinute;
    delete rest.colonySeq;
    await this.backend.writeSave(slot, rest);
  }

  async request(request: SyncRequest): Promise<ColonyAnswer> {
    const { data, row: stored } = await this.read(request.slot);
    const version = stored ? versionOf(stored.state) : 0;
    if (version > COLONY_VERSION) throw new NewerGameError(version);
    let row: ColonyRow | null = stored;
    const seed = Math.floor(Math.random() * 0x7fffffff) + 1;
    if (row === null && this.starter) {
      const st = await this.starter(seed, this.now());
      row = { state: serializeColony(st), minute: st.minute, seq: 0, version: COLONY_VERSION };
    }
    let result: ReturnType<typeof processSync>;
    let unreadable: string | null = null;
    try {
      result = processSync(row, request, this.now(), seed, this.store?.server());
    } catch (err) {
      // An unreadable save: start a new colony rather than get stuck, and keep the old one.
      console.warn('[colony] could not read the colony save, starting a new one', err);
      unreadable = row?.state ?? null;
      result = processSync(null, request, this.now(), seed);
    }
    // every save ever set aside stays, under its own key beside the colony's
    const aside = Array.isArray(data.colonyUnreadable) ? (data.colonyUnreadable as unknown[]) : [];
    await this.backend.writeSave(request.slot, {
      ...data,
      ...(unreadable === null ? {} : { colonyUnreadable: [...aside, unreadable] }),
      colony: result.row.state,
      colonyMinute: result.row.minute,
      colonySeq: result.row.seq,
    });
    this.store?.stored();
    return unreadable === null ? result.response : { ...result.response, setAside: true };
  }
}

export function createColonySync(
  backend: Backend,
  starter?: (seed: number, nowMs: number) => Promise<ColonyState>,
  store?: StoreServer,
): ColonySync {
  return backend instanceof SupabaseBackend
    ? new SupabaseColonySync(backend)
    : new LocalColonySync(backend, Date.now, starter, store);
}
