import { ALERT_TIER_PLACEHOLDER } from '../../data/missions/balance';
import type { ColonyState } from '../colony/types';

/**
 * The Aegis Alert tier (1 to 5) that modifies a mission's odds. The Alert is built in M3d (Footprint and the five
 * tiers); until then every mission is fought at the Act I start, tier 1. This is the hook: M3d changes this
 * one function to read the tier from the state.
 */
export function alertTier(state: Pick<ColonyState, 'minute'>): number {
  void state; // M3d reads the Alert from the state
  return ALERT_TIER_PLACEHOLDER;
}
