/**
 * The store's one player action: `speedUp`. Cryo-stock is added only by the server (see `grants.ts`); no action
 * adds any. Like every action it runs on the simulated state, so it replays the same on resync.
 */
import { SPEED_MAX_CRYO, SPEED_MINUTES_PER_CRYO } from '../../data/store';
import type { ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { speedTimer } from './timers';

export type StoreAction = {
  type: 'speedUp';
  /** A key from `speedTimers`. */
  timer: string;
  /** The most Cryo-stock to spend; only what is used is charged. */
  cryo: number;
};

export const STORE_ACTION_TYPES: readonly StoreAction['type'][] = ['speedUp'];
export const isStoreAction = <A extends { type: string }>(a: A): a is A & StoreAction =>
  (STORE_ACTION_TYPES as readonly string[]).includes(a.type);

export type StoreOutcome =
  { ok: true; events: ColonyEvent[] } | { ok: false; error: ColonyErrorKey };

/** What `cryo` Cryo-stock buys on a timer with `removable` minutes: the minutes removed and the price charged. */
export function speedQuote(removable: number, cryo: number): { minutes: number; cost: number } {
  const minutes = Math.min(removable, cryo * SPEED_MINUTES_PER_CRYO);
  return { minutes, cost: Math.ceil(minutes / SPEED_MINUTES_PER_CRYO) };
}

export function performStore(s: ColonyState, a: StoreAction): StoreOutcome {
  const fail = (error: ColonyErrorKey): StoreOutcome => ({ ok: false, error });
  if (!s.store?.on) return fail('colony.error.store_off');
  if (!Number.isInteger(a.cryo) || a.cryo < 1 || a.cryo > SPEED_MAX_CRYO) {
    return fail('colony.error.speed_bad');
  }
  const timer = speedTimer(s, a.timer);
  if (!timer) return fail('colony.error.speed_no_timer');
  const { minutes, cost } = speedQuote(timer.removable, a.cryo);
  if (minutes < 1) return fail('colony.error.speed_floor');
  if (s.resources.cryo < cost) return fail('colony.error.cannot_afford');
  s.resources.cryo -= cost;
  timer.remove(minutes);
  return { ok: true, events: [] };
}
