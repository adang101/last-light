import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SaveGame, UserSession } from '../shared/types';

export const SAVE_SLOTS = 3;
export const SAVE_VERSION = 1;

/** The single seam between the game and a server. The server owns time and saves. */
export interface Backend {
  /** Authoritative time in ms since epoch. Timers must never trust the device clock. */
  getServerTime(): Promise<number>;
  loadSave(slot: number): Promise<SaveGame | null>;
  writeSave(slot: number, data: unknown): Promise<SaveGame>;
  signInGuest(): Promise<UserSession>;
  /**
   * In-progress battles, by key (see `battleKey` rules in `game/battle/battleSave.ts`: one for the skirmish, one per
   * colony slot and mission). A separate keyed store: it never occupies one of the SAVE_SLOTS campaign saves, so a
   * battle autosave cannot overwrite campaign data, and a skirmish and a mission battle never share an entry.
   */
  loadBattle(key: string): Promise<SaveGame | null>;
  writeBattle(key: string, data: unknown): Promise<SaveGame>;
  clearBattle(key: string): Promise<void>;
}

/** A battle key is a short name of letters, digits, dots, dashes and underscores. */
function assertBattleKey(key: string): void {
  if (typeof key !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(key)) {
    throw new RangeError(`Battle key must be a short plain name, got ${String(key)}`);
  }
}

/** The colony slot a battle key belongs to (`mission.<slot>.<id>`, or a legacy bare slot); 0 for the skirmish. */
export function battleSlotOf(key: string): number {
  const m = /^(?:mission\.)?([0-2])(?:\.|$)/.exec(key);
  return m ? Number(m[1]) : 0;
}

function assertSlot(slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SAVE_SLOTS) {
    throw new RangeError(`Save slot must be 0-${SAVE_SLOTS - 1}, got ${slot}`);
  }
}

/** Offline/dev backend. The "server" time is the device clock, so it is NOT cheat-proof. */
export class LocalBackend implements Backend {
  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage,
    private readonly prefix = 'lastlight.',
  ) {}

  async getServerTime(): Promise<number> {
    return Date.now();
  }

  async loadSave(slot: number): Promise<SaveGame | null> {
    assertSlot(slot);
    const raw = this.storage.getItem(`${this.prefix}save.${slot}`);
    return raw ? (JSON.parse(raw) as SaveGame) : null;
  }

  async writeSave(slot: number, data: unknown): Promise<SaveGame> {
    assertSlot(slot);
    const save: SaveGame = { slot, version: SAVE_VERSION, updatedAt: Date.now(), data };
    this.storage.setItem(`${this.prefix}save.${slot}`, JSON.stringify(save));
    return save;
  }

  async loadBattle(key: string): Promise<SaveGame | null> {
    assertBattleKey(key);
    const raw = this.storage.getItem(`${this.prefix}battle.${key}`);
    return raw ? (JSON.parse(raw) as SaveGame) : null;
  }

  async writeBattle(key: string, data: unknown): Promise<SaveGame> {
    assertBattleKey(key);
    const save: SaveGame = {
      slot: battleSlotOf(key),
      version: SAVE_VERSION,
      updatedAt: Date.now(),
      data,
    };
    this.storage.setItem(`${this.prefix}battle.${key}`, JSON.stringify(save));
    return save;
  }

  async clearBattle(key: string): Promise<void> {
    assertBattleKey(key);
    this.storage.removeItem(`${this.prefix}battle.${key}`);
  }

  async signInGuest(): Promise<UserSession> {
    const key = `${this.prefix}guestId`;
    let userId = this.storage.getItem(key);
    if (!userId) {
      userId = `guest-${Math.random().toString(36).slice(2, 10)}`;
      this.storage.setItem(key, userId);
    }
    return { userId, isGuest: true };
  }
}

export class FunctionCallError extends Error {
  constructor(
    message: string,
    /** HTTP status, or undefined for a network failure or timeout. */
    readonly status?: number,
  ) {
    super(message);
  }
}

/**
 * Supabase backend. The schema lives in `supabase/migrations`: RPC `server_time()`, and the RLS tables
 * `saves` (user_id, slot, ...; unique (user_id, slot)) and `battles` (user_id, key, slot, version, data, updated_at;
 * unique (user_id, key)). In-progress
 * battles have their own table so they never consume a campaign slot. The colony is not stored here: it
 * is owned by the `colony-sync` edge function (see `colonySync.ts`).
 */
export class SupabaseBackend implements Backend {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  /**
   * POST JSON to an edge function as the signed-in guest. Rejects with `FunctionCallError` (carrying the
   * HTTP status when there was a response) on any failure.
   */
  async callFunction(name: string, body: unknown, timeoutMs = 15_000): Promise<unknown> {
    const { data, error } = await this.client.functions.invoke(name, {
      body: body as Record<string, unknown>,
      timeout: timeoutMs,
    });
    if (error) {
      const res = (error as { context?: unknown }).context;
      throw new FunctionCallError(error.message, res instanceof Response ? res.status : undefined);
    }
    return data;
  }

  async getServerTime(): Promise<number> {
    const { data, error } = await this.client.rpc('server_time');
    if (error) throw error;
    return new Date(data as string).getTime();
  }

  async loadSave(slot: number): Promise<SaveGame | null> {
    assertSlot(slot);
    const { data, error } = await this.client
      .from('saves')
      .select('slot, version, data, updated_at')
      .eq('slot', slot)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      slot: data.slot as number,
      version: data.version as number,
      updatedAt: new Date(data.updated_at as string).getTime(),
      data: data.data,
    };
  }

  async writeSave(slot: number, data: unknown): Promise<SaveGame> {
    assertSlot(slot);
    const { data: row, error } = await this.client
      .from('saves')
      .upsert({ slot, version: SAVE_VERSION, data }, { onConflict: 'user_id,slot' })
      .select('slot, version, data, updated_at')
      .single();
    if (error) throw error;
    return {
      slot: row.slot as number,
      version: row.version as number,
      updatedAt: new Date(row.updated_at as string).getTime(),
      data: row.data,
    };
  }

  async loadBattle(key: string): Promise<SaveGame | null> {
    assertBattleKey(key);
    const { data, error } = await this.client
      .from('battles')
      .select('slot, version, data, updated_at')
      .eq('key', key)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      slot: data.slot as number,
      version: data.version as number,
      updatedAt: new Date(data.updated_at as string).getTime(),
      data: data.data,
    };
  }

  async writeBattle(key: string, data: unknown): Promise<SaveGame> {
    assertBattleKey(key);
    const { data: row, error } = await this.client
      .from('battles')
      .upsert(
        { key, slot: battleSlotOf(key), version: SAVE_VERSION, data },
        { onConflict: 'user_id,key' },
      )
      .select('slot, version, data, updated_at')
      .single();
    if (error) throw error;
    return {
      slot: row.slot as number,
      version: row.version as number,
      updatedAt: new Date(row.updated_at as string).getTime(),
      data: row.data,
    };
  }

  async clearBattle(key: string): Promise<void> {
    assertBattleKey(key);
    const { error } = await this.client.from('battles').delete().eq('key', key);
    if (error) throw error;
  }

  async signInGuest(): Promise<UserSession> {
    const existing = await this.client.auth.getSession();
    const user = existing.data.session?.user;
    if (user) return { userId: user.id, isGuest: user.is_anonymous ?? true };
    const { data, error } = await this.client.auth.signInAnonymously();
    if (error || !data.user) throw error ?? new Error('Anonymous sign-in failed');
    return { userId: data.user.id, isGuest: true };
  }
}

/**
 * Supabase when both env vars are set (`.env.production` sets them for production builds; dev uses
 * `.env.local`), otherwise localStorage. `?backend=local` forces the local backend in any build.
 */
export function createBackend(search: string = globalThis.location?.search ?? ''): Backend {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const forceLocal = new URLSearchParams(search).get('backend') === 'local';
  return url && key && !forceLocal ? new SupabaseBackend(url, key) : new LocalBackend();
}
