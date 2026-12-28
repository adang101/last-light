/**
 * Shared helpers of the colony rules: the per-room runtime view (who works where, how fast), power draw,
 * storage caps and beds. Pure functions of the state; no clock, no DOM.
 */
import { getRoomDef, slotsOf, pricedCells } from '../../data/colony/rooms';
import {
  BASE_STORAGE_CAP,
  CRYO_CAP,
  DEEP_EXTRA_POWER,
  DEEP_LAYER,
  MERGE_BONUS_PER_CELL,
  MORALE_LOW,
  MORALE_LOW_FACTOR,
  MORALE_STRIKE,
  POWER_PER_CELL,
  SALVAGE_CAP,
} from '../../data/colony/balance';
import { rationsMult } from '../research/effects';
import { workerContribution } from './colonists';
import type { Colonist, ColonyState, ResourceId, Room, RoomDef, StockId } from './types';

export interface RoomRt {
  room: Room;
  def: RoomDef;
  /** Colonists working here (not building). */
  workers: Colonist[];
  /** `workerContribution` of each worker, same order (skills never change, so it is cached). */
  contrib: number[];
  /** Research's say on this room's output (Hydroponics II: Rations +10%); absent: 1. */
  mult?: number;
}

/** A colonist below MORALE_STRIKE is on strike: no work, no building. */
export function isStriking(c: Colonist): boolean {
  return c.morale < MORALE_STRIKE;
}

/** 1, MORALE_LOW_FACTOR below MORALE_LOW, 0 below MORALE_STRIKE. */
export function moraleFactor(morale: number): number {
  if (morale < MORALE_STRIKE) return 0;
  if (morale < MORALE_LOW) return MORALE_LOW_FACTOR;
  return 1;
}

export function buildRuntime(
  state: Pick<ColonyState, 'rooms' | 'colonists'> & Partial<Pick<ColonyState, 'research'>>,
): RoomRt[] {
  const rations = rationsMult(state);
  const byRoom = new Map<string, Colonist[]>();
  for (const c of state.colonists) {
    if (c.roomId === null || c.building) continue;
    const list = byRoom.get(c.roomId);
    if (list) list.push(c);
    else byRoom.set(c.roomId, [c]);
  }
  return state.rooms.map((room) => {
    const def = getRoomDef(room.type);
    const workers = byRoom.get(room.id) ?? [];
    const rt: RoomRt = {
      room,
      def,
      workers,
      contrib: workers.map((w) => workerContribution(w, def)),
    };
    if (rations !== 1 && def.produces?.resource === 'rations') rt.mult = rations;
    return rt;
  });
}

/**
 * Output per hour of a complete room at its current staffing and morale, ignoring power:
 * `perCellPerHour[tier] x cells x (1 + MERGE_BONUS x (cells - 1)) x sum(contribution x moraleFactor) / capacity`.
 */
export function fullRatePerHour(rt: RoomRt): number {
  const { room, def } = rt;
  if (!def.produces || room.construction || room.down) return 0; // an incident or a wreck takes it offline
  const capacity = slotsOf(def, room.cells);
  if (capacity <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < rt.workers.length; i++) {
    sum += (rt.contrib[i] as number) * moraleFactor((rt.workers[i] as Colonist).morale);
  }
  const base = def.produces.perCellPerHour[room.tier - 1] as number;
  return (
    (base * room.cells * (1 + MERGE_BONUS_PER_CELL * (room.cells - 1)) * sum * (rt.mult ?? 1)) /
    capacity
  );
}

/** Power drawn per hour by a room: 0 while under construction or upgrade, or for rooms that draw none. */
export function powerDraw(room: Room, def: RoomDef): number {
  if (!def.drawsPower || room.construction || room.down) return 0;
  return (
    pricedCells(def, room.cells) *
    (POWER_PER_CELL + (room.layer > DEEP_LAYER ? DEEP_EXTRA_POWER : 0))
  );
}

/** Rooms whose effects (beds, storage) still count: complete, or being upgraded from tier 1. */
export function isStanding(room: Room): boolean {
  return !room.construction || room.construction.kind === 'upgrade';
}

export function bedCount(rooms: readonly Room[]): number {
  let beds = 0;
  for (const r of rooms) {
    const def = getRoomDef(r.type);
    if (def.bedsPerCell && isStanding(r)) beds += def.bedsPerCell[r.tier - 1]! * r.cells;
  }
  return beds;
}

export function storageCap(rooms: readonly Room[], resource: StockId): number {
  if (resource === 'cryo') return CRYO_CAP;
  if (resource === 'salvage') return SALVAGE_CAP;
  let cap = BASE_STORAGE_CAP;
  for (const r of rooms) {
    const def = getRoomDef(r.type);
    if (def.storagePerCell && isStanding(r)) cap += def.storagePerCell[r.tier - 1]! * r.cells;
  }
  return cap;
}

/** The resource a room's tray holds, or undefined for rooms that make none (or only power). */
export function trayResource(def: RoomDef): ResourceId | undefined {
  const p = def.produces;
  return p && p.resource !== 'power' ? p.resource : undefined;
}
