/** A battle is its setup, its seed and its list of orders with their ticks: this plays it out again. */
import { MAX_ORDERS, MAX_TICKS } from '../../data/shipbattle/balance';
import { createShipBattle, stepShipBattle } from './engine';
import { giveOrder } from './orders';
import type { OrderErrorKey, ShipBattleSetup, ShipBattleState } from './types';

export type ReplayErrorKey = OrderErrorKey | 'shipbattle.error.bad_log';
export type ReplayResult =
  { ok: true; state: ShipBattleState } | { ok: false; error: ReplayErrorKey; index: number };

const fail = (error: ReplayErrorKey, index: number): ReplayResult => ({ ok: false, error, index });

/**
 * Play a whole battle: the orders in the log at their ticks, then on to the end. The log must be one a live battle
 * could have written (ticks in order, every order accepted when it was given); anything else is refused. Never throws
 * on a bad log or seed, and never runs more than `MAX_TICKS` ticks.
 */
export function replayShipBattle(
  setup: ShipBattleSetup,
  seed: unknown,
  log: unknown,
): ReplayResult {
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed))
    return fail('shipbattle.error.bad_log', -1);
  if (!Array.isArray(log) || log.length > MAX_ORDERS) return fail('shipbattle.error.bad_log', -1);
  const state = createShipBattle(setup, seed);
  let last = 0;
  for (let i = 0; i < log.length; i++) {
    const entry: unknown = log[i];
    if (!Array.isArray(entry) || entry.length !== 2) return fail('shipbattle.error.bad_log', i);
    const tick: unknown = entry[0];
    if (typeof tick !== 'number' || !Number.isSafeInteger(tick) || tick < last || tick > MAX_TICKS)
      return fail('shipbattle.error.bad_log', i);
    last = tick;
    while (state.tick < tick && state.result === null) stepShipBattle(state);
    const given = giveOrder(state, entry[1]);
    if ('error' in given) return fail(given.error, i);
  }
  while (state.result === null) stepShipBattle(state);
  return { ok: true, state };
}
