/**
 * Battle saves (M3c review): a skirmish and a mission battle never share a save. A skirmish cannot read, write or
 * clear a mission battle's entry (and the reverse), a mission's entry is keyed by colony slot and mission, an old
 * save under the bare slot is migrated, and a finished mission battle keeps its result in the save until filed.
 */
import { describe, expect, it, vi } from 'vitest';
import { LocalBackend } from '../../src/services/backend';
import { serializeBattle } from '../../src/shared/battle';
import type { BattleResult } from '../../src/shared/colony';
import {
  SKIRMISH_KEY,
  clearSavedBattle,
  loadBattle,
  loadMissionBattle,
  migrateLegacyBattles,
  missionBattleKey,
  saveBattle,
  type MissionBattleContext,
} from '../../src/game/battle/battleSave';
import { buildMissionDemo, seedMissionDemo } from '../../src/game/battle/missionDemo';
import { missionBattleSpec } from '../../src/shared/missions';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { scenario } from '../battle/helpers';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

/** A mission battle at contact (from the dev demo's colony): its context and its starting state. */
function missionBattle(slot = 0) {
  const { state, missionId } = buildMissionDemo({
    kind: 'capture',
    intel: 'full',
    nowMinute: 30_000_000,
  });
  // The demo opened the battle; the spec is asked for as at contact.
  const waiting = structuredClone(state);
  waiting.missions[0]!.status = 'awaiting_battle';
  const spec = missionBattleSpec(waiting, missionId)!;
  const names = Object.fromEntries(spec.squad.map((s) => [s.id, s.id]));
  const context: MissionBattleContext = { slot, missionId, spec, names };
  return { context, battle: buildMissionBattle(spec, names) };
}

describe('battle saves are keyed apart', () => {
  it('a skirmish never reads, writes or clears a mission battle, and the reverse', async () => {
    const backend = new LocalBackend(memoryStorage());
    const { context, battle } = missionBattle(0);
    const skirmish = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 2 } }],
      enemies: [{ defId: 'mote', pos: { x: 6, y: 5 }, active: false }],
    });
    await saveBattle(backend, battle, context);
    await saveBattle(backend, skirmish); // the old code skipped this: a skirmish found the mission in its slot
    expect(await loadBattle(backend)).toEqual(skirmish);
    const mission = await loadMissionBattle(backend, 0, context.missionId);
    expect(mission?.mission?.missionId).toBe(context.missionId);
    expect(mission?.state).toEqual(battle);
    // A skirmish that ends clears the skirmish only.
    await saveBattle(backend, { ...skirmish, outcome: 'victory' });
    expect(await loadBattle(backend)).toBeNull();
    expect(await loadMissionBattle(backend, 0, context.missionId)).not.toBeNull();
    // A mission battle never shows up as the title screen's Continue.
    await saveBattle(backend, battle, context);
    expect(await loadBattle(backend)).toBeNull();
    // ...and clearing the mission's save leaves a skirmish alone.
    await saveBattle(backend, skirmish);
    await clearSavedBattle(backend, missionBattleKey(0, context.missionId));
    expect(await loadBattle(backend)).toEqual(skirmish);
    expect(await loadMissionBattle(backend, 0, context.missionId)).toBeNull();
  });

  it('keys a mission battle by colony slot and mission', async () => {
    const backend = new LocalBackend(memoryStorage());
    const a = missionBattle(0);
    const b = missionBattle(1);
    await saveBattle(backend, a.battle, a.context);
    expect(await loadMissionBattle(backend, 1, b.context.missionId)).toBeNull(); // same mission id, other colony
    await saveBattle(backend, b.battle, b.context);
    expect((await loadMissionBattle(backend, 1, b.context.missionId))?.mission?.slot).toBe(1);
    expect(await loadMissionBattle(backend, 0, 'm999')).toBeNull();
  });

  it('migrates a save under the old shared key: a mission battle to its mission, a skirmish to the skirmish key', async () => {
    const storage = memoryStorage();
    const backend = new LocalBackend(storage);
    const { context, battle } = missionBattle(0);
    // The old layout: slot 0 held a mission battle (and would have been overwritten by a skirmish).
    await backend.writeBattle('0', {
      kind: 'battle',
      state: serializeBattle(battle),
      mission: context,
    });
    expect(await loadBattle(backend)).toBeNull(); // not a skirmish
    expect(storage.m.has('lastlight.battle.0')).toBe(false); // moved, not copied
    expect((await loadMissionBattle(backend, 0, context.missionId))?.state).toEqual(battle);
    // An old skirmish save in slot 0 becomes the skirmish save.
    const skirmish = scenario({
      seed: 5,
      soldiers: [{ classId: 'rifleman', pos: { x: 1, y: 1 } }],
      enemies: [],
    });
    await backend.writeBattle('0', { kind: 'battle', state: serializeBattle(skirmish) });
    expect(await loadBattle(backend)).toEqual(skirmish);
    expect(storage.m.has('lastlight.battle.0')).toBe(false);
    // Migrating again, or with nothing there, is harmless.
    await migrateLegacyBattles(backend);
    expect(await loadBattle(backend)).toEqual(skirmish);
  });

  it('keeps a finished mission battle with its result until the colony has it; a finished skirmish clears', async () => {
    const backend = new LocalBackend(memoryStorage());
    const { context, battle } = missionBattle(0);
    const done = { ...battle, outcome: 'victory' as const };
    const result: BattleResult = {
      battleSeed: context.spec.battleSeed,
      outcome: 'success',
      soldiers: [],
    };
    await saveBattle(backend, done, context); // ended with nothing to file: nothing to keep
    expect(await loadMissionBattle(backend, 0, context.missionId)).toBeNull();
    await saveBattle(backend, done, context, { missionId: context.missionId, result });
    const saved = await loadMissionBattle(backend, 0, context.missionId);
    expect(saved?.report).toEqual({ missionId: context.missionId, result });
    expect(saved?.state.outcome).toBe('victory');
  });
});

describe('the dev demo only runs on the local backend', () => {
  it('shows a notice and changes nothing on any other backend', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const calls: string[] = [];
    const other = {
      writeSave: async () => void calls.push('writeSave'),
      writeBattle: async () => void calls.push('writeBattle'),
      clearBattle: async () => void calls.push('clearBattle'),
    };
    expect(await seedMissionDemo(other as never, '')).toBeNull();
    expect(calls).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    const local = new LocalBackend(memoryStorage());
    expect(await seedMissionDemo(local, '', 30_000_000 * 60_000)).toMatch(/^m\d+$/);
    expect(SKIRMISH_KEY).toBe('skirmish');
  });
});
