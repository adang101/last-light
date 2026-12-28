/**
 * Merge rule: a newly built room that finishes next to a complete room of the same type, tier and layer
 * joins it when the combined width stays within the type's `maxCells`. It first tries the left neighbour, then
 * the right one, so a room built in a gap can join both. The surviving room keeps its id, tray and workers (the
 * absorbed room's tray and workers move over). While the new cells are built, the neighbour keeps producing
 * unchanged; the new cells only count once construction is done.
 */
import { getRoomDef } from '../../data/colony/rooms';
import { straddlesLift } from './grid';
import type { ColonyState, Room } from './types';

function canJoin(a: Room, b: Room): boolean {
  if (a.type !== b.type || a.tier !== b.tier || a.layer !== b.layer) return false;
  if (a.construction || b.construction) return false;
  const def = getRoomDef(a.type);
  if (def.fixed || a.cells + b.cells > def.maxCells) return false;
  // Never through the lift's bulkhead. (Both halves already stand in open cells, so no closed section is crossed.)
  return !straddlesLift(Math.min(a.x, b.x), a.cells + b.cells);
}

function absorb(state: ColonyState, keep: Room, gone: Room): void {
  keep.x = Math.min(keep.x, gone.x);
  keep.cells += gone.cells;
  keep.tray += gone.tray;
  for (const c of state.colonists) if (c.roomId === gone.id) c.roomId = keep.id;
  state.rooms.splice(state.rooms.indexOf(gone), 1);
}

/** Merge the finished room `id` with its neighbours; returns the id of the surviving room. */
export function mergeFinished(state: ColonyState, id: string): string {
  let room = state.rooms.find((r) => r.id === id);
  if (!room) return id;
  const left = state.rooms.find((r) => r.layer === room!.layer && r.x + r.cells === room!.x);
  if (left && canJoin(left, room)) {
    absorb(state, left, room);
    room = left;
  }
  const right = state.rooms.find((r) => r.layer === room!.layer && r.x === room!.x + room!.cells);
  if (right && canJoin(room, right)) absorb(state, room, right);
  return room.id;
}
