/**
 * Colonists commuting (bible: "Colony look and feel", pure, no Phaser). When the rules move a colonist to another room
 * the view only shows the trip: walk to the room's door, along the deck to the lift amidships, ride the car, walk to the
 * new room. The gun is never walked through: forward of the lift, the breech fills columns 10 to 12 of the decks above
 * and below the barrel, so those decks are reached from the lift one deck further out and by a ladder beside the
 * breech's forward end. `planCommute` lays out the path; `LiftCar` is the one car shared by everybody (queue, 4 riders
 * at a time, doors pause 0.3 s).
 */
import { GUN_BARREL, GUN_BREECH } from '../../data/colony/shipGrid';
import { BAY_INSET } from './art';
import { LAYER_PITCH, LIFT_BOARD_X, columnX, doorX, roomRect, type Footprint } from './layout';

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

/** The ladder beside the forward end of the breech. */
export const LADDER_X = columnX(GUN_BARREL.x) + BAY_INSET;

export type RoomSpan = Footprint;

/** A place on the layer map: world x, the layer, and the room there if any (null on open ground). */
export interface Spot {
  layer: number;
  x: number;
  room: RoomSpan | null;
}

export type Step =
  | { kind: 'walk'; layer: number; x: number }
  | { kind: 'ride'; from: number; to: number }
  | { kind: 'climb'; from: number; to: number };

/** Add a walk, skipping one that goes nowhere. */
function walk(steps: Step[], layer: number, x: number, at: { x: number }): void {
  if (Math.abs(x - at.x) < 1) return;
  steps.push({ kind: 'walk', layer, x });
  at.x = x;
}

/** Is this place cut off from the lift on its own deck: forward of the breech, on a deck the breech fills. */
export function behindBreech(layer: number, x: number): boolean {
  const beside = layer >= GUN_BREECH.deck && layer < GUN_BREECH.deck + GUN_BREECH.decks;
  return beside && x >= columnX(GUN_BARREL.x);
}

/** The deck that leads round the breech: the one just above it, or just below. */
const roundDeck = (layer: number): number =>
  layer < GUN_BARREL.deck ? GUN_BREECH.deck - 1 : GUN_BREECH.deck + GUN_BREECH.decks;

/** The door of a room that faces a world x. */
const doorToward = (room: RoomSpan, x: number): number =>
  doorX(room, x < roomRect(room).x + roomRect(room).w / 2 ? 'left' : 'right');

/**
 * The trip from one spot to another. Out of the room's door toward where the colonist is going, round the breech by the
 * ladder where it is in the way, to the lift when the deck changes, and in at the new room's door. Empty when there is
 * nowhere to go.
 */
export function planCommute(from: Spot, to: Spot): Step[] {
  const steps: Step[] = [];
  const at = { x: from.x };
  const out = behindBreech(from.layer, from.x);
  const inward = behindBreech(to.layer, to.x);
  // both behind the breech on one deck: along it
  const direct = from.layer === to.layer && out === inward;
  const exit = out && !direct ? roundDeck(from.layer) : from.layer;
  const enter = inward && !direct ? roundDeck(to.layer) : to.layer;
  const same = from.layer === to.layer && from.room && to.room && from.room.x === to.room.x;
  const first = out && !direct ? LADDER_X : exit !== enter ? LIFT_BOARD_X : to.x;
  if (!same && from.room) walk(steps, from.layer, doorToward(from.room, first), at);
  if (exit !== from.layer) {
    walk(steps, from.layer, LADDER_X, at);
    steps.push({ kind: 'climb', from: from.layer, to: exit });
  }
  if (exit !== enter) {
    walk(steps, exit, LIFT_BOARD_X, at);
    steps.push({ kind: 'ride', from: exit, to: enter });
    at.x = LIFT_BOARD_X;
  }
  if (enter !== to.layer) {
    walk(steps, enter, LADDER_X, at);
    steps.push({ kind: 'climb', from: enter, to: to.layer });
  }
  if (!same && to.room) walk(steps, to.layer, doorToward(to.room, at.x), at);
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
