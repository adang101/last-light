import { describe, expect, it } from 'vitest';
import type { Backend } from '../../src/services/backend';
import { SAVE_VERSION } from '../../src/services/backend';
import type { SaveGame } from '../../src/shared/types';
import { COLONY_SLOT, loadColony, saveColony } from '../../src/game/colony/colonySave';
import { createColony, simulate } from '../../src/shared/colony';

/** A Backend that keeps saves in memory. */
function fakeBackend(): Backend & { saves: Map<number, SaveGame> } {
  const saves = new Map<number, SaveGame>();
  const unused = () => Promise.reject(new Error('not used'));
  return {
    saves,
    getServerTime: async () => 0,
    loadSave: async (slot) => saves.get(slot) ?? null,
    writeSave: async (slot, data) => {
      const save = { slot, version: SAVE_VERSION, updatedAt: 1, data };
      saves.set(slot, save);
      return save;
    },
    signInGuest: unused,
    loadBattle: unused,
    writeBattle: unused,
    clearBattle: unused,
  };
}

describe('colony save', () => {
  it('has nothing to load on a first launch', async () => {
    expect(await loadColony(fakeBackend())).toBeNull();
  });

  it('round-trips the colony through campaign slot 0', async () => {
    const backend = fakeBackend();
    const state = simulate(createColony(42, 1000), 1000 + 300).state;
    await saveColony(backend, state);
    expect(backend.saves.has(COLONY_SLOT)).toBe(true);
    expect(typeof (backend.saves.get(COLONY_SLOT)?.data as { colony: unknown }).colony).toBe(
      'string',
    );
    expect(await loadColony(backend)).toEqual(state);
  });

  it('keeps other fields of the slot and returns null for unreadable data', async () => {
    const backend = fakeBackend();
    await backend.writeSave(COLONY_SLOT, { campaign: { act: 1 } });
    await saveColony(backend, createColony(1, 0));
    const data = backend.saves.get(COLONY_SLOT)?.data as Record<string, unknown>;
    expect(data.campaign).toEqual({ act: 1 });
    expect(data.colony).toBeTypeOf('string');

    await backend.writeSave(COLONY_SLOT, { colony: '{"version":999}' });
    expect(await loadColony(backend)).toBeNull();
    await backend.writeSave(COLONY_SLOT, 'garbage');
    expect(await loadColony(backend)).toBeNull();
  });
});
