import { describe, expect, it } from 'vitest';
import {
  SyncError,
  listSlots,
  parseColonyRequest,
  processSync,
  summarizeRow,
} from '../../src/shared/colony';
import type { StoredRow } from '../../src/shared/colony';
import { LocalBackend } from '../../src/services/backend';
import { LocalColonySync } from '../../src/services/colonySync';

const T0 = 20_000_000;
const NOW = T0 * 60_000 + 17_000;
const mem = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
};

describe('parseColonyRequest', () => {
  it('accepts list and delete, and still the sync ops', () => {
    expect(parseColonyRequest({ op: 'list' })).toEqual({ op: 'list' });
    expect(parseColonyRequest({ op: 'delete', slot: 2 })).toEqual({ op: 'delete', slot: 2 });
    expect(parseColonyRequest({ op: 'load', slot: 1 })).toEqual({ op: 'load', slot: 1 });
  });
  it('rejects a bad delete slot and unknown shapes', () => {
    for (const body of [
      { op: 'delete' },
      { op: 'delete', slot: 3 },
      { op: 'delete', slot: -1 },
      { op: 'delete', slot: 1.5 },
      { op: 'nope', slot: 0 },
      null,
      [],
    ]) {
      expect(() => parseColonyRequest(body)).toThrow(SyncError);
    }
  });
});

describe('list', () => {
  const row: StoredRow = {
    ...processSync(null, { slot: 0, op: 'load' }, NOW, 7).row,
    updatedMs: NOW,
  };
  it('summarises filled slots and leaves the others null', () => {
    const res = listSlots(new Map([[1, row]]), NOW);
    expect(res.slots[0]).toBeNull();
    expect(res.slots[2]).toBeNull();
    const s = res.slots[1]!;
    expect(s.minute).toBe(T0);
    expect(s.colonists).toBeGreaterThan(0);
    expect(s.rooms).toBeGreaterThan(0);
    expect(s.lastPlayedMs).toBe(NOW);
    expect(res.serverMs).toBe(NOW);
  });
  it('treats an unreadable row as empty', () => {
    expect(summarizeRow({ ...row, state: 'garbage' })).toBeNull();
  });
  it('the local backend lists and deletes without ever creating a colony', async () => {
    const backend = new LocalBackend(mem());
    const sync = new LocalColonySync(backend, () => NOW);
    expect((await sync.list()).slots).toEqual([null, null, null]);
    expect(await backend.loadSave(0)).toBeNull();
    await sync.request({ slot: 1, op: 'load' });
    const filled = await sync.list();
    expect(filled.slots.map((s) => s !== null)).toEqual([false, true, false]);
    expect(filled.slots[1]?.lastPlayedMs).toBeTypeOf('number');
    await sync.remove(1);
    expect((await sync.list()).slots).toEqual([null, null, null]);
    // a campaign save sharing the slot survives
    await backend.writeSave(2, { campaign: { act: 1 } });
    await sync.request({ slot: 2, op: 'load' });
    await sync.remove(2);
    expect((await backend.loadSave(2))?.data).toEqual({ campaign: { act: 1 } });
  });
});
