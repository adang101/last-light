import { describe, expect, it } from 'vitest';
import { LocalBackend } from '../src/services/backend';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

describe('LocalBackend', () => {
  it('round-trips saves per slot and keeps a stable guest id', async () => {
    const b = new LocalBackend(memoryStorage());
    expect(await b.loadSave(0)).toBeNull();
    const saved = await b.writeSave(0, { colony: 1 });
    expect(await b.loadSave(0)).toEqual(saved);
    expect(await b.loadSave(1)).toBeNull();
    expect((await b.signInGuest()).userId).toBe((await b.signInGuest()).userId);
    await expect(b.writeSave(3, {})).rejects.toThrow(RangeError);
  });
});
