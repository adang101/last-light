/** Client-side slot bookkeeping for the title screen: the last slot played and what this device remembers. */
import { SLOT_COUNT, deserializeColony, summarizeRow } from '../../shared/colony';
import type { SlotSummary } from '../../shared/colony';
import { colonyStorageKey } from '../../services/colonySession';
import { canStartActTwo } from '../../shared/campaign';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const LAST_SLOT_KEY = 'lastlight.colonyLastSlot';

/** The slot played last, or null on a first launch. */
export function getLastSlot(storage: Store = localStorage): number | null {
  try {
    const n = Number(storage.getItem(LAST_SLOT_KEY));
    return storage.getItem(LAST_SLOT_KEY) !== null &&
      Number.isInteger(n) &&
      n >= 0 &&
      n < SLOT_COUNT
      ? n
      : null;
  } catch {
    return null;
  }
}

export function setLastSlot(slot: number | null, storage: Store = localStorage): void {
  try {
    if (slot === null) storage.removeItem(LAST_SLOT_KEY);
    else storage.setItem(LAST_SLOT_KEY, String(slot));
  } catch {
    // private mode: the title just falls back to the first-launch button
  }
}

/** A summary of the colony this device last saw in `slot` (the session's cache), or null. */
export function cachedSummary(slot: number, storage: Store = localStorage): SlotSummary | null {
  try {
    const raw = storage.getItem(`${colonyStorageKey(slot)}.cache`);
    const c = raw
      ? (JSON.parse(raw) as { state?: unknown; seq?: unknown; serverMs?: unknown })
      : null;
    if (!c || typeof c.state !== 'string' || typeof c.serverMs !== 'number') return null;
    return summarizeRow({
      state: c.state,
      minute: 0,
      seq: typeof c.seq === 'number' ? c.seq : 0,
      version: 0,
      updatedMs: c.serverMs,
    });
  } catch {
    return null;
  }
}

/** Does the colony this device last saw in `slot` stand at Act I's end, ready for Act II (M4g)? */
export function cachedCanBeginActTwo(slot: number, storage: Store = localStorage): boolean {
  try {
    const raw = storage.getItem(`${colonyStorageKey(slot)}.cache`);
    const c = raw ? (JSON.parse(raw) as { state?: unknown }) : null;
    return !!c && typeof c.state === 'string' && canStartActTwo(deserializeColony(c.state));
  } catch {
    return false;
  }
}

/** Forget this device's cache and unsent actions for a slot (after a delete, or when the server says empty). */
export function clearSlotCache(slot: number, storage: Store = localStorage): void {
  try {
    for (const part of ['cache', 'outbox']) storage.removeItem(`${colonyStorageKey(slot)}.${part}`);
  } catch {
    // nothing to clear
  }
}
