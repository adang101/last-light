/**
 * Colonists commuting by lift (bible: "Colony look and feel", pure, no Phaser). When the rules move a
 * colonist to another room the view only shows the trip: walk to the nearest bulkhead door, along the
 * layer to the lift, ride the car, walk to the new room. `planCommute` lays out the path; `LiftCar` is the
 * one car shared by everybody (queue, 4 riders at a time, doors pause 0.3 s).
 */
import { LAYER_PITCH, LIFT_BOARD_X, doorX } from './layout';

/** Walking speed of a colonist on the way somewhere, px/s. */
export const COMMUTE_WALK_SPEED = 110;
/** Lift car speed, px/s. */
export const LIFT_SPEED = 220;
/** The doors pause this long at every stop. */
export const LIFT_DWELL_MS = 300;
/** Riders the car carries at once. */
export const LIFT_CAPACITY = 4;
/** More colonists commuting than this and the extras skip the walk and fade into place. */
export const CROWD_LIMIT = 8;

export interface RoomSpan {
  layer: number;
  x: number;
  cells: number;
}

/** A place on the layer map: world x, the layer, and the room there if any (null on open ground). */
export interface Spot {
  layer: number;
  x: number;
  room: RoomSpan | null;
}

export type Step =
  { kind: 'walk'; layer: number; x: number } | { kind: 'ride'; from: number; to: number };

/** Add a walk, skipping one that goes nowhere. */
function walk(steps: Step[], layer: number, x: number, at: { x: number }): void {
  if (Math.abs(x - at.x) < 1) return;
  steps.push({ kind: 'walk', layer, x });
  at.x = x;
}

/**
 * The trip from one spot to another. Same layer: out of the room's door toward the target, and in at the
 * target room's door. Another layer: to the door that faces the lift (the left one), along to the lift,
 * the ride, and out of the lift to the new room's left door. Empty when there is nowhere to go.
 */
export function planCommute(from: Spot, to: Spot): Step[] {
  const steps: Step[] = [];
  const at = { x: from.x };
  if (from.layer === to.layer) {
    const same = from.room && to.room && from.room.x === to.room.x;
    if (!same && from.room)
      walk(steps, from.layer, doorX(from.room, to.x < from.x ? 'left' : 'right'), at);
    if (!same && to.room)
      walk(steps, to.layer, doorX(to.room, to.x < from.x ? 'right' : 'left'), at);
    walk(steps, to.layer, to.x, at);
    return steps;
  }
  if (from.room) walk(steps, from.layer, doorX(from.room, 'left'), at);
  walk(steps, from.layer, LIFT_BOARD_X, at);
  steps.push({ kind: 'ride', from: from.layer, to: to.layer });
  at.x = LIFT_BOARD_X;
  if (to.room) walk(steps, to.layer, doorX(to.room, 'left'), at);
  walk(steps, to.layer, to.x, at);
  return steps;
}

/** Walking distance of a plan, px. */
export function walkLength(from: Spot, steps: readonly Step[]): number {
  let x = from.x;
  let total = 0;
  for (const s of steps) {
    if (s.kind !== 'walk') continue;
    total += Math.abs(s.x - x);
    x = s.x;
  }
  return total;
}

/** 'walk' while the lift is not crowded, 'fade' (skip the trip) when more than CROWD_LIMIT are travelling. */
export function commuteMode(travelling: number): 'walk' | 'fade' {
  return travelling >= CROWD_LIMIT ? 'fade' : 'walk';
}

// --- the lift car ---------------------------------------------------------------------------------------
export interface LiftRequest {
  id: string;
  from: number;
  to: number;
}

export type LiftEvent = { type: 'board' | 'alight'; id: string; layer: number };

export class LiftCar {
  /** Car position in layers (a fraction while moving). */
  pos: number;
  private waiting: LiftRequest[] = [];
  private onBoard: LiftRequest[] = [];
  private dwell = 0;
  private exchanged = false;

  constructor(startLayer = 0) {
    this.pos = startLayer;
  }

  /** A colonist standing at the lift on layer `from` who wants to go to `to`. */
  request(id: string, from: number, to: number): void {
    this.cancel(id);
    this.waiting.push({ id, from, to });
    this.exchanged = false;
  }

  /** Forget a rider (they left the colony, or their trip was replaced). */
  cancel(id: string): void {
    this.waiting = this.waiting.filter((r) => r.id !== id);
    this.onBoard = this.onBoard.filter((r) => r.id !== id);
  }

  riders(): readonly string[] {
    return this.onBoard.map((r) => r.id);
  }

  waitingCount(): number {
    return this.waiting.length;
  }

  /** True while the car moves or has anybody to carry. */
  get busy(): boolean {
    return this.waiting.length > 0 || this.onBoard.length > 0;
  }

  private target(): number | null {
    if (this.onBoard.length > 0) return this.onBoard[0]!.to;
    if (this.waiting.length > 0) return this.waiting[0]!.from;
    return null;
  }

  private exchange(events: LiftEvent[]): void {
    const layer = Math.round(this.pos);
    const stay: LiftRequest[] = [];
    for (const r of this.onBoard) {
      if (r.to === layer) events.push({ type: 'alight', id: r.id, layer });
      else stay.push(r);
    }
    this.onBoard = stay;
    const left: LiftRequest[] = [];
    let boarded = false;
    for (const r of this.waiting) {
      if (r.from === layer && this.onBoard.length < LIFT_CAPACITY) {
        this.onBoard.push(r);
        events.push({ type: 'board', id: r.id, layer });
        boarded = true;
      } else left.push(r);
    }
    this.waiting = left;
    if (events.length > 0 || boarded) this.dwell = LIFT_DWELL_MS;
  }

  /** Advance `dtMs`; returns who boarded and got off, in order. */
  update(dtMs: number): LiftEvent[] {
    const events: LiftEvent[] = [];
    let remaining = dtMs;
    for (let guard = 0; guard < 64 && remaining > 0; guard++) {
      if (this.dwell > 0) {
        const take = Math.min(this.dwell, remaining);
        this.dwell -= take;
        remaining -= take;
        continue;
      }
      if (Number.isInteger(this.pos) && !this.exchanged) {
        this.exchanged = true;
        const before = events.length;
        this.exchange(events);
        if (events.length > before) continue;
      }
      const target = this.target();
      if (target === null || target === this.pos) break;
      const dir = Math.sign(target - this.pos);
      const ms = ((Math.abs(target - this.pos) * LAYER_PITCH) / LIFT_SPEED) * 1000;
      const step = Math.min(remaining, ms);
      remaining -= step;
      if (step >= ms) {
        this.pos = target;
        this.exchanged = false;
      } else this.pos += (dir * (step / 1000) * LIFT_SPEED) / LAYER_PITCH;
    }
    return events;
  }
}
