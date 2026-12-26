/** Room-level helpers of the vault rules (M3e): integrity, the hull ring, neighbours on a deck, the crew in a room. */
import { MAX_INTEGRITY } from '../../data/vault/balance';
import { getRoomDef, takesCrew } from '../../data/colony/rooms';
import { isAboard } from '../colony/colonists';
import { isStriking } from '../colony/core';
import { beside, roomRect } from '../colony/grid';
import type { Colonist, ColonyState, Incident, Room } from '../colony/types';

export const integrityOf = (r: Pick<Room, 'integrity'>): number => r.integrity ?? MAX_INTEGRITY;
export const isWrecked = (r: Pick<Room, 'integrity'>): boolean => integrityOf(r) <= 0;
/** The surface row is the hull ring: a lance there also opens the hull. */
export const isHullRing = (r: Pick<Room, 'layer'>): boolean => r.layer === 0;

export const isInjured = (c: Pick<Colonist, 'injuredUntil'>, now: number): boolean =>
  (c.injuredUntil ?? 0) > now;

/** Rooms next to `room` on any deck it stands on, through the bulkhead, left first (by position). */
export function neighboursOnDeck(s: Pick<ColonyState, 'rooms'>, room: Room): Room[] {
  const own = roomRect(room);
  return s.rooms
    .filter((r) => r.id !== room.id && beside(roomRect(r), own))
    .sort((a, b) => a.x - b.x || a.layer - b.layer);
}

export const incidentsIn = (s: Pick<ColonyState, 'vault'>, roomId: string): Incident[] =>
  s.vault.incidents.filter((i) => i.roomId === roomId);

/** Colonists working in a room (not building it), well and not on strike: the crew who answer at once. */
export function crewIn(s: ColonyState, roomId: string, now: number): Colonist[] {
  return s.colonists.filter(
    (c) =>
      c.roomId === roomId && !c.building && !isInjured(c, now) && !isStriking(c) && isAboard(s, c),
  );
}

/** Colonists sent to answer the room's incidents. */
export function respondersIn(s: ColonyState, roomId: string): Colonist[] {
  const ids = new Set(s.vault.responders.filter((r) => r.roomId === roomId).map((r) => r.id));
  return s.colonists.filter((c) => ids.has(c.id));
}

/** Is the room staffed: at least one worker in it, or it takes none. */
export function isCrewed(s: ColonyState, room: Room, now: number): boolean {
  if (!takesCrew(getRoomDef(room.type))) return true;
  return crewIn(s, room.id, now).length > 0;
}
