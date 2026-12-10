import type { Backend } from '../../services/backend';
import { deserializeBattle, serializeBattle, type BattleState } from '../../shared/battle';

/** Backend save slot used for the in-progress battle (slot 0 and 1 stay free for the campaign). */
export const BATTLE_SAVE_SLOT = 2;

interface BattleSaveData {
  kind: 'battle';
  /** serializeBattle() output: plain JSON incl. rngState, so reloading never rerolls a shot. */
  state: string;
}

/** Write the battle at the start of a player turn. Ended battles clear the slot instead. */
export async function saveBattle(backend: Backend, state: BattleState): Promise<void> {
  const data: BattleSaveData | { kind: 'none' } =
    state.outcome === 'ongoing'
      ? { kind: 'battle', state: serializeBattle(state) }
      : { kind: 'none' };
  await backend.writeSave(BATTLE_SAVE_SLOT, data);
}

/** The saved battle, or null when there is none (or it is unreadable). */
export async function loadBattle(backend: Backend): Promise<BattleState | null> {
  try {
    const save = await backend.loadSave(BATTLE_SAVE_SLOT);
    const data = save?.data as Partial<BattleSaveData> | undefined;
    if (!data || data.kind !== 'battle' || typeof data.state !== 'string') return null;
    const state = deserializeBattle(data.state);
    return state.outcome === 'ongoing' ? state : null;
  } catch (err) {
    console.warn('[battle] could not read battle save', err);
    return null;
  }
}
