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
   * In-progress battle for a campaign slot. A separate keyed store: it never occupies one of the
   * SAVE_SLOTS campaign saves, so a battle autosave cannot overwrite campaign data.
   */
  loadBattle(slot: number): Promise<SaveGame | null>;
  writeBattle(slot: number, data: unknown): Promise<SaveGame>;
  clearBattle(slot: number): Promise<void>;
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

  async loadBattle(slot: number): Promise<SaveGame | null> {
    assertSlot(slot);
    const raw = this.storage.getItem(`${this.prefix}battle.${slot}`);
    return raw ? (JSON.parse(raw) as SaveGame) : null;
  }

  async writeBattle(slot: number, data: unknown): Promise<SaveGame> {
    assertSlot(slot);
    const save: SaveGame = { slot, version: SAVE_VERSION, updatedAt: Date.now(), data };
    this.storage.setItem(`${this.prefix}battle.${slot}`, JSON.stringify(save));
    return save;
  }

  async clearBattle(slot: number): Promise<void> {
    assertSlot(slot);
    this.storage.removeItem(`${this.prefix}battle.${slot}`);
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

/**
 * Supabase skeleton. Assumes (not yet created) an RPC `server_time() returns timestamptz` and a
 * table `saves(user_id uuid, slot int, version int, data jsonb, updated_at timestamptz)` with RLS
 * and a unique (user_id, slot). In-progress battles live in a second table, also not yet created:
 * `battles(user_id uuid, slot int, version int, data jsonb, updated_at timestamptz)` with RLS and a
 * unique (user_id, slot), so they never consume a campaign slot.
 */
export class SupabaseBackend implements Backend {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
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

  async loadBattle(slot: number): Promise<SaveGame | null> {
    assertSlot(slot);
    const { data, error } = await this.client
      .from('battles')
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

  async writeBattle(slot: number, data: unknown): Promise<SaveGame> {
    assertSlot(slot);
    const { data: row, error } = await this.client
      .from('battles')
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

  async clearBattle(slot: number): Promise<void> {
    assertSlot(slot);
    const { error } = await this.client.from('battles').delete().eq('slot', slot);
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

/** Supabase only when both env vars are set; otherwise localStorage. */
export function createBackend(): Backend {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? new SupabaseBackend(url, key) : new LocalBackend();
}
