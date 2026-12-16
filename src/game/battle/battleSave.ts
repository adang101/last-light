import type { Backend } from '../../services/backend';
import { deserializeBattle, serializeBattle, type BattleState } from '../../shared/battle';
import type { BattleResult } from '../../shared/colony';
import type { BattleSpec } from '../../shared/missions';

/**
 * Battle saves live in the backend's separate battle store, keyed by name so a skirmish and a mission battle never
 * share an entry: one key for the skirmish, one per colony slot and mission. A skirmish can neither read, write nor
 * clear a mission battle's save, and the reverse holds too.
 */
export const SKIRMISH_KEY = 'skirmish';

/** The save key of a mission battle: its colony slot and its mission. */
export const missionBattleKey = (slot: number, missionId: string): string =>
  `mission.${slot}.${missionId}`;

/** Campaign slots a colony can use (a legacy battle save sat under the bare slot number). */
const LEGACY_SLOTS = [0, 1, 2];

/**
 * What a saved mission battle carries besides the state, so it can be resumed after a reload: the spec the battle was
 * built from (the colony no longer gives one once the battle is opened) and the soldiers' names.
 */
export interface MissionBattleContext {
  slot: number;
  missionId: string;
  spec: BattleSpec;
  names: Record<string, string>;
}

/** A finished mission battle's result, kept in its save until the colony has it (so another device can file it). */
export interface SavedReport {
  missionId: string;
  result: BattleResult;
  /** The result of a hand-played defense (`missionId` is an attack's). */
  defense?: boolean;
}

interface BattleSaveData {
  kind: 'battle';
  /** serializeBattle() output: plain JSON incl. rngState, so reloading never rerolls a shot. */
  state: string;
  /** Present for a mission battle. */
  mission?: MissionBattleContext;
  /** Present once a mission battle has ended and its result is not yet in the colony. */
  report?: SavedReport;
}

export interface SavedBattle {
  state: BattleState;
  mission: MissionBattleContext | null;
  report: SavedReport | null;
}

function readData(save: { data: unknown } | null): BattleSaveData | null {
  const data = save?.data as Partial<BattleSaveData> | undefined;
  if (!data || data.kind !== 'battle' || typeof data.state !== 'string') return null;
  return data as BattleSaveData;
}

/**
 * Move a battle saved under the old shared key (the bare campaign slot) to where it belongs: a mission battle to
 * its mission's key, a skirmish (slot 0 only) to the skirmish key. Idempotent; an entry already at the new key wins.
 */
export async function migrateLegacyBattles(
  backend: Backend,
  slots: readonly number[] = LEGACY_SLOTS,
): Promise<void> {
  for (const slot of slots) {
    const old = String(slot);
    try {
      const save = await backend.loadBattle(old);
      if (!save) continue;
      const data = readData(save);
      const to = data?.mission
        ? missionBattleKey(data.mission.slot, data.mission.missionId)
        : slot === 0
          ? SKIRMISH_KEY
          : null;
      if (data && to && !(await backend.loadBattle(to))) await backend.writeBattle(to, data);
      await backend.clearBattle(old);
    } catch (err) {
      console.warn('[battle] could not migrate the old battle save', err);
    }
  }
}

/** Where a battle is saved: its mission's key, or the skirmish's. */
const keyOf = (mission?: MissionBattleContext): string =>
  mission ? missionBattleKey(mission.slot, mission.missionId) : SKIRMISH_KEY;

/**
 * Write the battle. A skirmish saves at the start of a player turn and a mission battle after every player action
 * (so leaving mid-turn resumes exactly there). A finished skirmish clears its save; a finished mission battle keeps
 * its save with the result (`report`) until the colony has filed it, so another device can file it too.
 */
export async function saveBattle(
  backend: Backend,
  state: BattleState,
  mission?: MissionBattleContext,
  report?: SavedReport,
): Promise<void> {
  const key = keyOf(mission);
  if (state.outcome !== 'ongoing' && !(mission && report)) {
    await backend.clearBattle(key);
    return;
  }
  const data: BattleSaveData = {
    kind: 'battle',
    state: serializeBattle(state),
    ...(mission ? { mission } : {}),
    ...(mission && report ? { report } : {}),
  };
  await backend.writeBattle(key, data);
}

/**
 * The saved battle under a key, or null when there is none (or it is unreadable, or over without a result to
 * file).
 */
export async function loadSavedBattle(backend: Backend, key: string): Promise<SavedBattle | null> {
  try {
    const data = readData(await backend.loadBattle(key));
    if (!data) return null;
    const state = deserializeBattle(data.state);
    const report = data.mission && data.report ? data.report : null;
    if (state.outcome !== 'ongoing' && !report) return null;
    return { state, mission: data.mission ?? null, report };
  } catch (err) {
    console.warn('[battle] could not read battle save', err);
    return null;
  }
}

/** The saved battle of a colony's mission (a colony reads it only for a mission that is in battle). */
export async function loadMissionBattle(
  backend: Backend,
  slot: number,
  missionId: string,
): Promise<SavedBattle | null> {
  await migrateLegacyBattles(backend, [slot]);
  const saved = await loadSavedBattle(backend, missionBattleKey(slot, missionId));
  return saved?.mission?.missionId === missionId ? saved : null;
}

/** The saved skirmish (the title screen's Continue); a mission battle is resumed from its colony instead. */
export async function loadBattle(backend: Backend): Promise<BattleState | null> {
  await migrateLegacyBattles(backend, [0]);
  const saved = await loadSavedBattle(backend, SKIRMISH_KEY);
  return saved && !saved.mission && saved.state.outcome === 'ongoing' ? saved.state : null;
}

export async function clearSavedBattle(backend: Backend, key: string): Promise<void> {
  await backend.clearBattle(key);
}
