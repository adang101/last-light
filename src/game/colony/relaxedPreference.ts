/**
 * Relaxed timers are a rule input (M4h): the colony holds the mode and the server validates the `setRelaxedTimers`
 * action that changes it. A choice made on this device (the title's Settings, say) is sent to each colony when it
 * opens; a colony whose player never chose keeps what it has.
 */
import type { ColonyAction, ColonyState } from '../../shared/colony/types';
import { chosenRelaxedTimers, writeSetting } from '../settings';

export function relaxedTimersAction(state: Pick<ColonyState, 'ground'>): ColonyAction | null {
  const mode = chosenRelaxedTimers();
  if (mode === null || mode === (state.ground.relaxed ?? 'standard')) return null;
  return { type: 'setRelaxedTimers', mode };
}

/** A mode chosen inside a colony (any of its buttons) is the player's choice for this device too. */
export function rememberRelaxedTimers(action: ColonyAction): void {
  if (action.type === 'setRelaxedTimers') writeSetting('relaxedTimers', action.mode);
}
