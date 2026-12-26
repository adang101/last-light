/**
 * Real-time ship battles (bible: M4k part 2). Pure rules; the numbers are in `src/data/shipbattle`.
 *
 * How a screen drives it:
 * 1. `setup = shipBattleSetup(colony, enemyId)`, `state = createShipBattle(setup, seed)`; keep an empty `log`.
 * 2. Each frame, while not paused, add `elapsed x speed` to a budget and call `stepShipBattle(state)` once for every
 *    whole `TICK_MS` in it (or `advanceShipBattle(state, n)`, which returns the events of all n ticks for sounds and
 *    effects). Never scale a tick: 2x is twice as many ticks. Pausing is simply not stepping.
 * 3. Draw only from `shipBattleView(state)`. Positions change once a tick: interpolate between two views if wanted.
 *    Shots carry their progress; `warned` marks the rooms about to be hit.
 *    `ember.jump` carries the drive's rate and the seconds left at it: show both, so that the Bridge, the Engines and
 *    the Reactor are seen to matter.
 * 4. Orders go through `giveOrder(state, order)`, paused or not. When it returns `ok`, push `[state.tick, order]` onto
 *    the log and play its events; when it returns an error, show that key. `orderError` greys out a button.
 * 5. "Pause on a hit or a fire": stop stepping after a tick whose events hold `shot_hit` (side 'enemy') or
 *    `hazard_started`.
 * 6. When `state.result` is not null: `shipBattleOutcome(state)`, then `applyShipBattleOutcome(colony, outcome)`. The
 *    server takes (setup from its own colony, seed, log) to `replayShipBattle` and applies only that result.
 *    A log may hold `MAX_ORDERS` orders: stop taking them at that many, or the replay is refused.
 * 7. Auto: `autoShipBattle(setup, seed)` fights it with the plain captain and returns the state and its log.
 */
export * from './types';
export { createShipBattle, stepShipBattle, advanceShipBattle, cloneShipBattle } from './engine';
export { giveOrder, orderError, parseOrder } from './orders';
export type { OrderResult } from './orders';
export { replayShipBattle } from './replay';
export type { ReplayResult, ReplayErrorKey } from './replay';
export { shipBattleSetup } from './setup';
export type { SetupOptions } from './setup';
export { shipBattleView } from './view';
export type { ShipBattleView, ShotView } from './view';
export {
  autoShipBattle,
  captainOrders,
  captainTurn,
  BEGINNER_CAPTAIN,
  CAPTAIN_EVERY,
  PLAIN_CAPTAIN,
} from './captain';
export type { CaptainStyle } from './captain';
export { shipBattleOutcome, applyShipBattleOutcome } from './outcome';
export type { ShipBattleOutcome } from './outcome';
export { TICK_MS } from '../../data/shipbattle/balance';
