import type { Backend } from '../../services/backend';
import { deserializeBattle, serializeBattle, type BattleState } from '../../shared/battle';
import type { BattleSpec } from '../../shared/missions';

/**
 * Campaign slot the current skirmish belongs to. The battle autosave lives in the backend's separate
 * battle store keyed by a slot, so it never touches the campaign saves. A mission battle uses its colony's slot.
 */
export const ACTIVE_CAMPAIGN_SLOT = 0;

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

interface BattleSaveData {
  kind: 'battle';
  /** serializeBattle() output: plain JSON incl. rngState, so reloading never rerolls a shot. */
  state: string;
  /** Present for a mission battle. */
  mission?: MissionBattleContext;
}

export interface SavedBattle {
  state: BattleState;
  mission: MissionBattleContext | null;
}

function readData(save: { data: unknown } | null): BattleSaveData | null {
  const data = save?.data as Partial<BattleSaveData> | undefined;
  if (!data || data.kind !== 'battle' || typeof data.state !== 'string') return null;
  return data as BattleSaveData;
}

/**
 * Write the battle at the start of a player turn. Ended battles clear the slot instead. A skirmish never
 * overwrites an unfinished mission battle that shares its slot (it simply is not saved).
 */
export async function saveBattle(
  backend: Backend,
  state: BattleState,
  mission?: MissionBattleContext,
): Promise<void> {
  const slot = mission ? mission.slot : ACTIVE_CAMPAIGN_SLOT;
  if (state.outcome !== 'ongoing') {
    await backend.clearBattle(slot);
    return;
  }
  if (!mission) {
    const existing = readData(await backend.loadBattle(slot).catch(() => null));
    if (existing?.mission) return;
  }
  const data: BattleSaveData = {
    kind: 'battle',
    state: serializeBattle(state),
    ...(mission ? { mission } : {}),
  };
  await backend.writeBattle(slot, data);
}

/** The saved battle of a slot, or null when there is none (or it is unreadable or over). */
export async function loadSavedBattle(backend: Backend, slot: number): Promise<SavedBattle | null> {
  try {
    const data = readData(await backend.loadBattle(slot));
    if (!data) return null;
    const state = deserializeBattle(data.state);
    if (state.outcome !== 'ongoing') return null;
    return { state, mission: data.mission ?? null };
  } catch (err) {
    console.warn('[battle] could not read battle save', err);
    return null;
  }
}

/** The saved skirmish (the title screen's Continue); a mission battle is resumed from its colony instead. */
export async function loadBattle(backend: Backend): Promise<BattleState | null> {
  const saved = await loadSavedBattle(backend, ACTIVE_CAMPAIGN_SLOT);
  return saved && !saved.mission ? saved.state : null;
}

export async function clearSavedBattle(backend: Backend, slot: number): Promise<void> {
  await backend.clearBattle(slot);
}
