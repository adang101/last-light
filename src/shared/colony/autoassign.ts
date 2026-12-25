/** Auto-assign, shared by the action and by `createColony` (the starting colony is staffed). */
import { getRoomDef, slotsOf, takesCrew } from '../../data/colony/rooms';
import { priorityPull } from '../signal/priorities';
import { isWrecked } from '../vault/rooms';
import { onTheRoad, workerContribution } from './colonists';
import { moraleFactor } from './core';
import type { Colonist, ColonyState, Room, RoomDef } from './types';

/** Value of a colonist in a room for planning: contribution at their current morale. */
function fit(c: Colonist, def: RoomDef): number {
  return workerContribution(c, def) * moraleFactor(c.morale);
}

/** Rooms that take workers, most important first: never-shut rooms, then by descending shutdownOrder. */
function priorityRooms(s: ColonyState): Room[] {
  const rank = (r: Room): number => getRoomDef(r.type).shutdownOrder ?? Infinity;
  return s.rooms
    .filter((r) => !r.construction && !isWrecked(r) && takesCrew(getRoomDef(r.type)))
    .sort(
      (x, y) =>
        // The Bridge (M3e) takes whoever is left: it never outranks the rooms that make power, food and alloys.
        Number(x.type === 'command_bunker') - Number(y.type === 'command_bunker') ||
        // The production priorities (M4d) reorder the rooms that can be shut down; the never-shut ones stay first.
        Number(rank(y) === Infinity) - Number(rank(x) === Infinity) ||
        priorityPull(s, y.type) - priorityPull(s, x.type) ||
        rank(y) - rank(x) ||
        (x.id < y.id ? -1 : 1),
    );
}

/**
 * Auto-assign. Pool: colonists who are not locked, not builders, not in a room under construction, not living on
 * Eden and not waiting in the Shuttle Bay (and, with `only`, named in it: a shuttle run uses this to seat the
 * colonists who just came back, touching nobody else); everyone else keeps their seat (locked colonists and the like take slots away from the room).
 *  1. Rebalance: rooms in priority order (never-shut rooms first, then Hydroponics, Mess Hall, Mine Shaft, Lab),
 *     each takes the pool colonists with the best fit (contribution x morale factor). Ties go to colonists
 *     already in that room, then to colonist order. Pool colonists left over become idle.
 *  2. Fill only: nobody who works moves; idle pool colonists fill free slots in the same priority order.
 * The plan with the higher total fit wins; a tie goes to fill only (fewer moves). Since fill only never
 * lowers the total, a run never makes the colony worse than it was.
 */
export function autoAssignColonists(s: ColonyState, only?: ReadonlySet<string>): void {
  const rooms = priorityRooms(s);
  const underConstruction = new Set(s.rooms.filter((r) => r.construction).map((r) => r.id));
  const waiting = new Set(s.eden.shuttle.down);
  const responding = new Set(s.vault.responders.map((r) => r.id));
  const pool = s.colonists.filter(
    (c) =>
      (only === undefined || only.has(c.id)) &&
      !c.locked &&
      !c.building &&
      !onTheRoad(c) &&
      (c.injuredUntil ?? 0) <= s.minute &&
      c.settlementId === null &&
      !c.soldier?.active &&
      !waiting.has(c.id) &&
      !responding.has(c.id) &&
      !(c.roomId !== null && underConstruction.has(c.roomId)),
  );
  const inPool = new Set(pool.map((c) => c.id));
  const order = new Map(s.colonists.map((c, i) => [c.id, i]));
  const defOf = (r: Room): RoomDef => getRoomDef(r.type);

  const plan = (rebalance: boolean): Map<string, string | null> => {
    const result = new Map<string, string | null>(pool.map((c) => [c.id, c.roomId]));
    const movable = rebalance ? pool : pool.filter((c) => c.roomId === null);
    const free = new Map<string, number>();
    for (const r of rooms) {
      const staying = s.colonists.filter(
        (c) => c.roomId === r.id && !c.building && !(rebalance && inPool.has(c.id)),
      ).length;
      free.set(r.id, Math.max(0, slotsOf(defOf(r), r.cells) - staying));
    }
    if (rebalance) for (const c of pool) result.set(c.id, null);
    const taken = new Set<string>();
    for (const r of rooms) {
      const def = defOf(r);
      let slots = free.get(r.id) as number;
      const ranked = movable
        .filter((c) => !taken.has(c.id))
        .sort(
          (p, q) =>
            fit(q, def) - fit(p, def) ||
            Number(q.roomId === r.id) - Number(p.roomId === r.id) ||
            (order.get(p.id) as number) - (order.get(q.id) as number),
        );
      for (const c of ranked) {
        if (slots <= 0) break;
        result.set(c.id, r.id);
        taken.add(c.id);
        slots--;
      }
    }
    return result;
  };

  const score = (target: Map<string, string | null>): number => {
    let total = 0;
    for (const c of s.colonists) {
      if (c.building) continue;
      const roomId = inPool.has(c.id) ? (target.get(c.id) ?? null) : c.roomId;
      const room = roomId === null ? undefined : s.rooms.find((r) => r.id === roomId);
      if (room && !room.construction) total += fit(c, defOf(room));
    }
    return total;
  };

  const fillOnly = plan(false);
  const rebalanced = plan(true);
  const chosen = score(rebalanced) > score(fillOnly) ? rebalanced : fillOnly;
  for (const c of s.colonists) if (chosen.has(c.id)) c.roomId = chosen.get(c.id) as string | null;
}
