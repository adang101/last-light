/**
 * What a room's sign plate and production bar show (pure, no Phaser): its number among rooms of its type,
 * one pip per workstation, a status light and how full the tray is.
 */
import { powerOfRuntime } from '../../shared/colony/power';
import { isWrecked } from '../../shared/vault/rooms';
import { slotsOf } from '../../data/colony/rooms';
import { TRAY_HOURS } from '../../data/colony/balance';
import { buildRuntime, fullRatePerHour, trayResource } from '../../shared/colony/core';
import type { RoomRt } from '../../shared/colony/core';
import type { ColonyState, ResourceId, Room } from '../../shared/colony/types';

export type Light = 'green' | 'amber' | 'red';

export interface RoomStatus {
  /** 1-based number among the rooms of the same type, in room-id order. */
  number: number;
  /** Workstations of the room and how many are staffed. */
  pips: { total: number; staffed: number };
  /** Green running, amber idle (nobody working) or tray full, red unpowered, down or wrecked. */
  light: Light;
  /** The resource of the room's tray, if it has one. */
  resource: ResourceId | undefined;
  /** 0..1 progress towards a full tray; null for rooms with no tray. */
  fill: number | null;
  trayFull: boolean;
}

const byId = (a: Room, b: Room) =>
  a.id.length === b.id.length ? (a.id < b.id ? -1 : 1) : a.id.length - b.id.length;

/** Room number by type, in room-id order (ids grow with `nextId`, so the order is the build order). */
export function roomNumbers(rooms: readonly Room[]): Map<string, number> {
  const count = new Map<string, number>();
  const out = new Map<string, number>();
  for (const r of [...rooms].sort(byId)) {
    const n = (count.get(r.type) ?? 0) + 1;
    count.set(r.type, n);
    out.set(r.id, n);
  }
  return out;
}

/** Maximum hours of output a tray holds, in `TRAY_HOURS`. */
export function trayCap(rt: RoomRt): number {
  return fullRatePerHour(rt) * TRAY_HOURS;
}

export function statusOf(rt: RoomRt, number: number, shut = false): RoomStatus {
  const { room, def } = rt;
  const total = slotsOf(def, room.cells);
  const staffed = Math.min(total, rt.workers.length);
  const resource = trayResource(def);
  const cap = trayCap(rt);
  const hasTray = resource !== undefined;
  const trayFull = hasTray && cap > 0 && room.tray >= cap - 1e-6;
  let light: Light = 'green';
  // a room that is burned out, or has an incident in it, does nothing: never green, staffed or not
  // `powered` is as of the last simulated step; `shut` is what the power there is now would turn off
  if (!room.powered || shut || room.down || isWrecked(room)) light = 'red';
  else if (total > 0 && staffed === 0) light = 'amber';
  else if (trayFull) light = 'amber';
  let fill: number | null = null;
  if (hasTray) fill = !room.powered || cap <= 0 ? 0 : Math.min(1, Math.max(0, room.tray / cap));
  return { number, pips: { total, staffed }, light, resource, fill, trayFull };
}

/** Status of every finished room, keyed by room id. */
export function roomStatuses(state: ColonyState): Map<string, RoomStatus> {
  const numbers = roomNumbers(state.rooms);
  const out = new Map<string, RoomStatus>();
  const runtime = buildRuntime(state);
  const shut = new Set(powerOfRuntime(runtime).shutdown);
  for (const rt of runtime) {
    if (rt.room.construction) continue;
    out.set(rt.room.id, statusOf(rt, numbers.get(rt.room.id) as number, shut.has(rt.room.id)));
  }
  return out;
}

/** The sign text: code and a two-digit number, for example HAB-01. */
export function signText(code: string, number: number): string {
  return `${code}-${String(number).padStart(2, '0')}`;
}
