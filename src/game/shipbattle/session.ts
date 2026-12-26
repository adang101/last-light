/**
 * The battle as the screen drives it (no Phaser): the state, the log of orders, the clock that steps it, Auto, and the
 * record that lets an unfinished battle be left and resumed. A state is a function of (setup, seed, log, tick), so the
 * record is only those.
 */
import { MAX_ORDERS, TICK_MS } from '../../data/shipbattle/balance';
import {
  CAPTAIN_EVERY,
  captainTurn,
  createShipBattle,
  giveOrder,
  stepShipBattle,
  type BattleEvent,
  type LoggedOrder,
  type Order,
  type OrderResult,
  type ShipBattleSetup,
  type ShipBattleState,
} from '../../shared/shipbattle';

export interface BattleRecord {
  v: 1;
  setup: ShipBattleSetup;
  seed: number;
  tick: number;
  log: LoggedOrder[];
  auto: boolean;
  speed: number;
}

export interface BattleHandover {
  seed: number;
  log: LoggedOrder[];
  result: NonNullable<ShipBattleState['result']>;
}

/** What may stop the clock by itself. */
export function alarms(e: BattleEvent): boolean {
  return (e.type === 'shot_hit' && e.side === 'enemy') || e.type === 'hazard_started';
}

/** The most ticks one frame may run: a tab that was away does not fight the battle alone. */
const MAX_TICKS_A_FRAME = 4;
/** A log near its limit leaves the captain out. */
const CAPTAIN_ROOM = 100;

export class BattleSession {
  state: ShipBattleState;
  readonly log: LoggedOrder[] = [];
  paused = true;
  speed = 1;
  auto = false;
  /** Pause by itself on a hit or a fire. */
  autoPause = false;
  private budget = 0;

  constructor(
    readonly setup: ShipBattleSetup,
    readonly seed: number,
  ) {
    this.state = createShipBattle(setup, seed);
  }

  /** The battle a record describes, paused; null when the record cannot be played. */
  static resume(value: unknown): BattleSession | null {
    const r = value as BattleRecord | null;
    if (!r || r.v !== 1 || !Array.isArray(r.log) || !Number.isSafeInteger(r.tick)) return null;
    try {
      const s = new BattleSession(r.setup, r.seed);
      for (const [tick, order] of r.log) {
        while (s.state.tick < tick && s.state.result === null) stepShipBattle(s.state);
        if ('error' in giveOrder(s.state, order)) return null;
        s.log.push([tick, order]);
      }
      while (s.state.tick < r.tick && s.state.result === null) stepShipBattle(s.state);
      s.state.events = [];
      s.auto = r.auto === true;
      s.speed = r.speed === 2 ? 2 : 1;
      return s;
    } catch {
      return null;
    }
  }

  record(): BattleRecord {
    const { setup, seed, log, auto, speed } = this;
    return { v: 1, setup, seed, tick: this.state.tick, log: [...log], auto, speed };
  }

  handover(): BattleHandover | null {
    const result = this.state.result;
    return result === null ? null : { seed: this.seed, log: [...this.log], result };
  }

  /** Give an order now, paused or not. */
  order(order: Order): OrderResult {
    if (this.log.length >= MAX_ORDERS) return { error: 'shipbattle.error.over' };
    const given = giveOrder(this.state, order);
    if ('ok' in given) this.log.push([this.state.tick, order]);
    return given;
  }

  /** Let the captain give what it would now; returns what that did. */
  private captain(): BattleEvent[] {
    if (this.log.length >= MAX_ORDERS - CAPTAIN_ROOM) return [];
    const before = this.state.events.length;
    this.log.push(...captainTurn(this.state));
    return this.state.events.slice(before);
  }

  /** Auto on or off, at any time: the captain takes over from the state as it stands. */
  setAuto(on: boolean): BattleEvent[] {
    this.auto = on;
    return on && this.state.result === null ? this.captain() : [];
  }

  /** One tick, with the captain's orders first when Auto is on. Returns everything that happened. */
  tick(): BattleEvent[] {
    if (this.state.result !== null) return [];
    const orders = this.auto && this.state.tick % CAPTAIN_EVERY === 0 ? this.captain() : [];
    stepShipBattle(this.state);
    return orders.length > 0 ? [...orders, ...this.state.events] : this.state.events;
  }

  /** How far between the last tick and the next the clock stands, 0 to 1. */
  get frac(): number {
    return Math.min(1, this.budget / TICK_MS);
  }

  /**
   * Run the clock for `dtMs` of real time. `onTick` sees each tick's events. Returns true when the clock paused
   * itself (a hit or a fire).
   */
  advance(dtMs: number, onTick: (events: BattleEvent[]) => void): boolean {
    if (this.paused || this.state.result !== null) return false;
    this.budget += dtMs * this.speed;
    let n = 0;
    while (this.budget >= TICK_MS && this.state.result === null) {
      if (++n > MAX_TICKS_A_FRAME) {
        this.budget = 0;
        break;
      }
      this.budget -= TICK_MS;
      const events = this.tick();
      onTick(events);
      if (this.autoPause && !this.auto && events.some(alarms)) {
        this.paused = true;
        this.budget = 0;
        return true;
      }
    }
    return false;
  }
}
