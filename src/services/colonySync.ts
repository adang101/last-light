/**
 * The colony's server seam. One method: send a sync request, get the authoritative colony back. The
 * Supabase implementation calls the `colony-sync` edge function; the local one runs the very same
 * `processSync` in the page against localStorage, with the device clock as its "server" time, so it is
 * NOT cheat-proof (dev and offline play only).
 */
import { COLONY_VERSION } from '../data/colony/balance';
import { processSync } from '../shared/colony';
import type { ColonyRow, SyncRequest, SyncResponse } from '../shared/colony';
import { type Backend, FunctionCallError, SupabaseBackend } from './backend';

export interface ColonySync {
  readonly kind: 'local' | 'supabase';
  /** Resolves with the server's answer; rejects (FunctionCallError for HTTP failures) when unreachable. */
  request(request: SyncRequest): Promise<SyncResponse>;
}

export const FUNCTION_NAME = 'colony-sync';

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
}

/** Keeps the colony in campaign slot `slot` of the local backend, under `colony` (plus its action number). */
export class LocalColonySync implements ColonySync {
  readonly kind = 'local';
  constructor(
    private readonly backend: Backend,
    private readonly now: () => number = Date.now,
  ) {}

  async request(request: SyncRequest): Promise<SyncResponse> {
    const save = await this.backend.loadSave(request.slot);
    const data =
      save?.data && typeof save.data === 'object' && !Array.isArray(save.data)
        ? (save.data as Record<string, unknown>)
        : {};
    const row: ColonyRow | null =
      typeof data.colony === 'string'
        ? {
            state: data.colony,
            minute: typeof data.colonyMinute === 'number' ? data.colonyMinute : 0,
            seq: typeof data.colonySeq === 'number' ? data.colonySeq : 0,
            version: COLONY_VERSION,
          }
        : null;
    const seed = Math.floor(Math.random() * 0x7fffffff) + 1;
    let result: ReturnType<typeof processSync>;
    try {
      result = processSync(row, request, this.now(), seed);
    } catch (err) {
      // An unreadable save: start a new colony (the old behaviour) rather than get stuck.
      console.warn('[colony] could not read the colony save, starting a new one', err);
      result = processSync(null, request, this.now(), seed);
    }
    await this.backend.writeSave(request.slot, {
      ...data,
      colony: result.row.state,
      colonyMinute: result.row.minute,
      colonySeq: result.row.seq,
    });
    return result.response;
  }
}

export function createColonySync(backend: Backend): ColonySync {
  return backend instanceof SupabaseBackend
    ? new SupabaseColonySync(backend)
    : new LocalColonySync(backend);
}
