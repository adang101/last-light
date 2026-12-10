import type { Backend } from '../../services/backend';
import { deserializeBattle, serializeBattle, type BattleState } from '../../shared/battle';

/**
 * Campaign slot the current battle belongs to. The battle autosave lives in the backend's separate
 * battle store keyed by this slot, so it never touches the campaign saves. Single value until the
 * campaign slot picker exists.
 */
export const ACTIVE_CAMPAIGN_SLOT = 0;

interface BattleSaveData {
  kind: 'battle';
  /** serializeBattle() output: plain JSON incl. rngState, so reloading never rerolls a shot. */
  state: string;
}

/** Write the battle at the start of a player turn. Ended battles clear the slot instead. */
export async function saveBattle(backend: Backend, state: BattleState): Promise<void> {
  if (state.outcome !== 'ongoing') {
    await backend.clearBattle(ACTIVE_CAMPAIGN_SLOT);
    return;
  }
  const data: BattleSaveData = { kind: 'battle', state: serializeBattle(state) };
  await backend.writeBattle(ACTIVE_CAMPAIGN_SLOT, data);
}

/** The saved battle, or null when there is none (or it is unreadable). */
export async function loadBattle(backend: Backend): Promise<BattleState | null> {
  try {
    const save = await backend.loadBattle(ACTIVE_CAMPAIGN_SLOT);
    const data = save?.data as Partial<BattleSaveData> | undefined;
    if (!data || data.kind !== 'battle' || typeof data.state !== 'string') return null;
    const state = deserializeBattle(data.state);
    return state.outcome === 'ongoing' ? state : null;
  } catch (err) {
    console.warn('[battle] could not read battle save', err);
    return null;
  }
}
