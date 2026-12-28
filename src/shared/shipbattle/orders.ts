/**
 * The orders. Each is checked in full before anything changes: a refused order leaves the state exactly as it was.
 * Orders are read as untrusted data, so a server can pass a client's log straight in.
 */
import {
  ANSWER_SEND,
  EMBER_WEAPONS,
  LIFT_PER_TICK,
  MAX_ID_LENGTH,
  SYSTEM_MAX,
  WALK_PER_TICK,
} from '../../data/shipbattle/balance';
import { hasSpaceFor, launchShipWing, startBreakOff } from './engine';
import {
  availablePips,
  bridgeState,
  enemyDef,
  livePower,
  roomById,
  nextLeg,
  roomSpot,
  supply,
  supplyLosses,
} from './ship';
import { POWER_SYSTEMS } from './types';
import type {
  BattleEvent,
  Order,
  OrderError,
  OrderErrorKey,
  PersonState,
  PowerSystem,
  RoomState,
  ShipBattleState,
  WeaponId,
} from './types';

export type OrderResult = { ok: true; events: BattleEvent[] } | { error: OrderErrorKey };

const isId = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

/** Untrusted data as an order with only its own fields, or null. */
export function parseOrder(value: unknown): Order | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  switch (o.type) {
    case 'move':
      return isId(o.personId) && isId(o.roomId)
        ? { type: 'move', personId: o.personId, roomId: o.roomId }
        : null;
    case 'power':
      return isId(o.system) && typeof o.pips === 'number'
        ? { type: 'power', system: o.system as PowerSystem, pips: o.pips }
        : null;
    case 'aim':
      return isId(o.weapon) && (o.room === null || typeof o.room === 'number')
        ? { type: 'aim', weapon: o.weapon as WeaponId, room: o.room }
        : null;
    case 'hold':
      return isId(o.weapon) && typeof o.held === 'boolean'
        ? { type: 'hold', weapon: o.weapon as WeaponId, held: o.held }
        : null;
    case 'vent':
      return isId(o.roomId) && typeof o.open === 'boolean'
        ? { type: 'vent', roomId: o.roomId, open: o.open }
        : null;
    case 'answer':
      return isId(o.roomId) ? { type: 'answer', roomId: o.roomId } : null;
    case 'wing':
      return { type: 'wing' };
    case 'break_off':
      return { type: 'break_off' };
    default:
      return null;
  }
}

const hasHazard = (r: RoomState): boolean => r.fire > 0 || r.breach > 0 || r.boarders > 0;

/** Ticks a person would take to walk to a room. */
export function walkTicks(p: Pick<PersonState, 'px' | 'py'>, room: RoomState): number {
  const spot = roomSpot(room);
  const at = { px: p.px, py: p.py };
  let ticks = 0;
  for (let leg = nextLeg(at, spot); leg; leg = nextLeg(at, spot)) {
    const step = leg.climbs ? LIFT_PER_TICK : WALK_PER_TICK;
    ticks += Math.ceil(Math.abs(at[leg.axis] - leg.to) / step);
    at[leg.axis] = leg.to;
  }
  return ticks;
}

/** Who the answer order would send: the nearest fit people not already dealing with something. */
function answerers(s: ShipBattleState, room: RoomState): PersonState[] {
  const space = ANSWER_SEND - s.crew.filter((p) => p.roomId === room.id && !p.down).length;
  return s.crew
    .filter((p) => {
      if (p.down || p.roomId === room.id) return false;
      const own = roomById(s, p.roomId);
      return !own || !hasHazard(own);
    })
    .map((p) => ({ p, t: walkTicks(p, room) }))
    .sort((a, b) => a.t - b.t || (a.p.id < b.p.id ? -1 : 1))
    .slice(0, Math.max(0, space))
    .map((x) => x.p);
}

/** Why an order cannot be given now, or what giving it does. */
function prepare(s: ShipBattleState, o: Order): OrderError | (() => void) {
  switch (o.type) {
    case 'move': {
      const p = s.crew.find((x) => x.id === o.personId);
      if (!p) return 'unknown_person';
      const room = roomById(s, o.roomId);
      if (!room) return 'unknown_room';
      if (p.down) return 'person_down';
      if (p.roomId === room.id) return 'already_there';
      if (!hasSpaceFor(s, room)) return 'room_full';
      return () => {
        p.roomId = room.id;
      };
    }
    case 'power': {
      if (!POWER_SYSTEMS.includes(o.system)) return 'bad_system';
      if (!isCount(o.pips) || o.pips < 0 || o.pips > SYSTEM_MAX[o.system]) return 'bad_pips';
      const live = livePower(s);
      if (o.pips === live[o.system] && o.pips === s.power[o.system]) return 'no_change';
      const others = POWER_SYSTEMS.reduce((n, k) => n + (k === o.system ? 0 : live[k]), 0);
      if (others + o.pips > availablePips(s)) return 'no_pips';
      return () => {
        s.power = { ...live, [o.system]: o.pips };
      };
    }
    case 'aim': {
      const w = s.weapons.find((x) => x.id === o.weapon);
      if (!w) return 'unknown_weapon';
      if (o.room !== null && (!isCount(o.room) || o.room < 0 || o.room >= s.enemy.rooms.length))
        return 'unknown_target';
      if (w.target === o.room) return 'no_change';
      return () => {
        w.target = o.room;
      };
    }
    case 'hold': {
      const w = s.weapons.find((x) => x.id === o.weapon);
      if (!w || !EMBER_WEAPONS.some((d) => d.id === o.weapon)) return 'unknown_weapon';
      if (w.held === o.held) return 'no_change';
      return () => {
        w.held = o.held;
      };
    }
    case 'wing':
      if (s.wingAboard <= 0) return 'no_wing';
      if (s.wingAt !== null) return 'wing_out';
      return () => launchShipWing(s);
    case 'vent': {
      const room = roomById(s, o.roomId);
      if (!room) return 'unknown_room';
      if (room.venting === o.open) return 'no_change';
      return () => {
        room.venting = o.open;
        s.events.push({ type: 'vent', roomId: room.id, open: o.open });
      };
    }
    case 'answer': {
      const room = roomById(s, o.roomId);
      if (!room) return 'unknown_room';
      if (!hasHazard(room)) return 'nothing_to_answer';
      const send = answerers(s, room);
      if (send.length === 0 || !hasSpaceFor(s, room)) return 'nobody_free';
      return () => {
        for (const p of send) if (hasSpaceFor(s, room)) p.roomId = room.id;
      };
    }
    case 'break_off':
      if (!enemyDef(s).canBreakOff) return 'no_break_off';
      if (s.breakOffAt !== null) return 'breaking_off';
      if (bridgeState(s) === 'wrecked') return 'bridge_wrecked';
      return () => startBreakOff(s);
    default:
      return 'bad_order';
  }
}

/** The key of the reason an order would be refused now, or null when it can be given. */
export function orderError(s: ShipBattleState, order: unknown): OrderErrorKey | null {
  if (s.result !== null) return 'shipbattle.error.over';
  const parsed = parseOrder(order);
  if (!parsed) return 'shipbattle.error.bad_order';
  const prepared = prepare(s, parsed);
  return typeof prepared === 'string' ? `shipbattle.error.${prepared}` : null;
}

/** Give an order at the current tick (the battle may be paused). Returns what it did at once. */
export function giveOrder(s: ShipBattleState, order: unknown): OrderResult {
  if (s.result !== null) return { error: 'shipbattle.error.over' };
  const parsed = parseOrder(order);
  if (!parsed) return { error: 'shipbattle.error.bad_order' };
  const prepared = prepare(s, parsed);
  if (typeof prepared === 'string') return { error: `shipbattle.error.${prepared}` };
  const before = s.events.length;
  const was = supply(s);
  prepared();
  // what the player takes from one system to give another is no loss
  if (parsed.type !== 'power') supplyLosses(s, was);
  return { ok: true, events: s.events.slice(before) };
}
