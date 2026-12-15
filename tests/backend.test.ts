import { describe, expect, it } from 'vitest';
import { LocalBackend, SAVE_SLOTS, battleSlotOf } from '../src/services/backend';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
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

  it('keeps battle saves separate from campaign slots', async () => {
    const b = new LocalBackend(memoryStorage());
    for (let slot = 0; slot < SAVE_SLOTS; slot++) await b.writeSave(slot, { campaign: slot });
    const battle = await b.writeBattle('skirmish', { kind: 'battle' });
    expect(await b.loadBattle('skirmish')).toEqual(battle);
    expect(await b.loadBattle('mission.0.m1')).toBeNull();
    for (let slot = 0; slot < SAVE_SLOTS; slot++) {
      expect((await b.loadSave(slot))?.data).toEqual({ campaign: slot });
    }
    // and the other way round: a campaign write does not touch the battle
    await b.writeSave(0, { campaign: 'new' });
    expect((await b.loadBattle('skirmish'))?.data).toEqual({ kind: 'battle' });
    await b.clearBattle('skirmish');
    expect(await b.loadBattle('skirmish')).toBeNull();
    expect((await b.loadSave(0))?.data).toEqual({ campaign: 'new' });
    await expect(b.writeBattle('../x', {})).rejects.toThrow(RangeError);
    await expect(b.writeBattle('', {})).rejects.toThrow(RangeError);
  });

  it('keeps a skirmish and each mission battle in entries of their own', async () => {
    const b = new LocalBackend(memoryStorage());
    await b.writeBattle('skirmish', { which: 'skirmish' });
    await b.writeBattle('mission.0.m1', { which: 'm1' });
    await b.writeBattle('mission.0.m2', { which: 'm2' });
    await b.clearBattle('skirmish');
    expect((await b.loadBattle('mission.0.m1'))?.data).toEqual({ which: 'm1' });
    expect((await b.loadBattle('mission.0.m2'))?.slot).toBe(0);
    expect(battleSlotOf('mission.2.m9')).toBe(2);
    expect(battleSlotOf('skirmish')).toBe(0);
  });
});
