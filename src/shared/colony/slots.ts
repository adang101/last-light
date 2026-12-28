/**
 * Colony slots without playing them: `list` summarises slots 0..2 and `delete` empties one. Neither ever
 * creates a colony (`load` does). Pure, shared by the edge function and the local backend.
 */
import { migrateColony } from './migrate';
import { SyncError, parseSyncRequest } from './sync';
import type { ColonyRow, SyncRequest } from './sync';
import type { ResourceId } from './types';

export const SLOT_COUNT = 3;

export type ColonyRequest = SyncRequest | { op: 'list' } | { slot: number; op: 'delete' };

/** What the title screen shows for a filled slot. */
export interface SlotSummary {
  /** The colony minute the stored state is simulated to. */
  minute: number;
  colonists: number;
  rooms: number;
  resources: Record<ResourceId, number>;
  /** Server time (ms) of the last save, when the store knows it. */
  lastPlayedMs: number | null;
  /** This colony is past the opening: whoever owns it is offered the skip at once. */
  flown?: true;
}

export interface ListResponse {
  /** One entry per slot 0..2: null when empty. */
  slots: (SlotSummary | null)[];
  serverMs: number;
}

export interface DeleteResponse {
  deleted: true;
  slot: number;
}

/** A stored row plus when it was last written (ms), if known. */
export type StoredRow = ColonyRow & { updatedMs?: number | null };

/** Validate untrusted JSON: a sync request, `{op:'list'}` or `{slot, op:'delete'}` (throws SyncError 400). */
export function parseColonyRequest(body: unknown): ColonyRequest {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const b = body as Record<string, unknown>;
    if (b.op === 'list') return { op: 'list' };
    if (b.op === 'delete') {
      const slot = b.slot;
      if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
        throw new SyncError('bad slot');
      }
      return { slot, op: 'delete' };
    }
  }
  return parseSyncRequest(body);
}

/** Summarise one stored colony; null when the row is missing or unreadable. */
export function summarizeRow(row: StoredRow | null | undefined): SlotSummary | null {
  if (!row) return null;
  try {
    const state = migrateColony(row.state);
    return {
      minute: state.minute,
      colonists: state.colonists.length,
      rooms: state.rooms.length,
      resources: { ...state.resources },
      lastPlayedMs: typeof row.updatedMs === 'number' ? row.updatedMs : null,
      ...(state.campaign.flags.includes('prologue_done') ? { flown: true as const } : {}),
    };
  } catch {
    return null;
  }
}

/** The answer to `{op:'list'}` from the rows stored per slot (missing slots are empty). */
export function listSlots(
  rows: Map<number, StoredRow> | readonly (StoredRow | null)[],
  serverMs: number,
): ListResponse {
  const at = (i: number) => (rows instanceof Map ? rows.get(i) : rows[i]);
  return {
    slots: Array.from({ length: SLOT_COUNT }, (_, i) => summarizeRow(at(i))),
    serverMs,
  };
}
