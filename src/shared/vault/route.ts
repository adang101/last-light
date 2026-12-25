/**
 * How boarders move through the ship (M4c): the decks form a graph (neighbours through a bulkhead on a deck, and the
 * rooms above and below that overlap), and unfought boarders cut into the neighbour nearest the Bridge.
 */
import { BOARDERS_UNFOUGHT_MINUTES, PRESSURE_DOORS_MINUTES } from '../../data/vault/balance';
import type { ColonyEvent, ColonyState, Incident, Room } from '../colony/types';

const numeric = (id: string): number => Number(id.slice(1));

/** What the decks' graph needs of a room (a ship battle's rooms have it too). */
export type Footprint = Pick<Room, 'id' | 'type' | 'layer' | 'x' | 'cells'>;

/** Rooms that can be reached from a room: the neighbours on its deck, and the rooms above and below that overlap it. */
export function linked<R extends Footprint>(s: { rooms: readonly R[] }, room: Footprint): R[] {
  return s.rooms.filter((r) => {
    if (r.id === room.id) return false;
    const overlap = r.x < room.x + room.cells && room.x < r.x + r.cells;
    if (r.layer === room.layer) return r.x + r.cells === room.x || room.x + room.cells === r.x;
    return Math.abs(r.layer - room.layer) === 1 && overlap;
  });
}

/** Steps from each room to the Bridge through the ship's decks (the Bridge is 0). Rooms with no way there are absent. */
export function distanceToBridge(s: { rooms: readonly Footprint[] }): Map<string, number> {
  const dist = new Map<string, number>();
  const bridge = s.rooms.find((r) => r.type === 'command_bunker');
  if (!bridge) return dist;
  dist.set(bridge.id, 0);
  let frontier: Footprint[] = [bridge];
  while (frontier.length > 0) {
    const next: Footprint[] = [];
    for (const r of frontier) {
      for (const n of linked(s, r)) {
        if (dist.has(n.id)) continue;
        dist.set(n.id, (dist.get(r.id) as number) + 1);
        next.push(n);
      }
    }
    frontier = next;
  }
  return dist;
}

/** The room boarders in `room` cut into next: the linked room nearest the Bridge (ties by id), or none when they are at it. */
export function nextTowardBridge<R extends Footprint>(
  s: { rooms: readonly R[] },
  room: Footprint,
): R | undefined {
  const dist = distanceToBridge(s);
  const here = dist.get(room.id);
  if (here === undefined || here === 0) return undefined;
  return linked<R>(s, room)
    .filter((r) => (dist.get(r.id) ?? Infinity) < here)
    .sort(
      (a, b) =>
        (dist.get(a.id) as number) - (dist.get(b.id) as number) || numeric(a.id) - numeric(b.id),
    )[0];
}

/**
 * The boarders of `incident` cut through the bulkhead into the next room toward the Bridge (they keep their remaining
 * strength). Returns false when they are already at the Bridge, or no way leads there: they stay where they are.
 */
export function advanceBoarders(
  s: ColonyState,
  incident: Incident,
  now: number,
  events: ColonyEvent[],
): boolean {
  const room = s.rooms.find((r) => r.id === incident.roomId);
  if (!room) return false;
  const next = nextTowardBridge(s, room);
  if (!next) return false;
  incident.roomId = next.id;
  incident.fought = now;
  next.down = true;
  events.push({ type: 'boarders_advanced', minute: now, fromRoomId: room.id, roomId: next.id });
  return true;
}

/** The minutes unfought boarders (and a fire) wait before spreading: 10, or 20 with the Pressure doors. */
export const unfoughtMinutes = (s: Pick<ColonyState, 'vault'>): number =>
  s.vault.pressureDoors ? PRESSURE_DOORS_MINUTES : BOARDERS_UNFOUGHT_MINUTES;
