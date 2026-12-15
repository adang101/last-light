import { alertTierOf } from '../aegis/footprint';
import type { ColonyState } from '../colony/types';

/**
 * The Aegis Alert tier (1 to 5) that modifies a mission's odds, from Footprint (see `shared/aegis/footprint.ts`):
 * it rises at once, falls one tier per two days and is capped by the act (Act I: tier 2).
 */
export function alertTier(
  state: Pick<ColonyState, 'aegis' | 'eden' | 'colonists' | 'minute'>,
): number {
  return alertTierOf(state);
}
