/**
 * The server's side of the wallet: putting verified purchases and ad views into a colony, once each. Only the
 * server calls this (inside `processSync`), with grants it read from tables no client can write.
 */
import { AD_CRYO, AD_SPEED_DIVISOR, AD_SPEED_MINUTES } from '../../data/store';
import type { ColonyState } from '../colony/types';
import { speedTimer } from './timers';
import type { Grant } from './types';

/** Minutes an ad's speed-up removes: 30, never more than half of what is left, never past the quarter floor. */
export function adSpeedMinutes(timer: { left: number; removable: number }): number {
  return Math.max(
    0,
    Math.min(AD_SPEED_MINUTES, Math.floor(timer.left / AD_SPEED_DIVISOR), timer.removable),
  );
}

function applyGrant(s: ColonyState, g: Grant): void {
  if (g.kind === 'ad_speed') {
    const timer = g.timer === undefined ? undefined : speedTimer(s, g.timer);
    const minutes = timer ? adSpeedMinutes(timer) : 0;
    if (timer && minutes > 0) timer.remove(minutes);
    // The timer finished first, or cannot be cut further: the view was watched, so it pays Cryo-stock instead.
    else s.resources.cryo += AD_CRYO;
    return;
  }
  // Paid and earned Cryo-stock is added in full: the storage cap only stops the daily gift.
  if (Number.isInteger(g.cryo) && g.cryo > 0) s.resources.cryo += g.cryo;
}

/**
 * Apply `grants` (every one the server has not marked applied) to the colony, in place. The ids are recorded in the
 * state, which is stored in one write with the Cryo-stock, so a grant whose mark was lost is skipped next time. The
 * server must read the colony before it reads the grants (an id is dropped once its grant stops coming back).
 */
export function applyGrants(s: ColonyState, grants: readonly Grant[]): void {
  const seen = new Set(s.store?.applied ?? []);
  const ids: string[] = [];
  for (const g of grants) {
    if (ids.includes(g.id)) continue;
    if (!seen.has(g.id)) applyGrant(s, g);
    ids.push(g.id);
  }
  if (ids.length > 0) s.store = { ...s.store, applied: ids };
  else if (s.store) delete s.store.applied;
}
