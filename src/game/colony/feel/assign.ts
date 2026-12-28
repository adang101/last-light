/**
 * What a carried person would add to each room, and the drop itself (M4k). It only dry-runs the existing `assign`
 * action: dropping on a full room is a swap with its weakest worker, made of assigns.
 */
import { getRoomDef, slotsOf, takesCrew } from '../../../data/colony/rooms';
import {
  applyAction,
  buildRuntime,
  fullRatePerHour,
  moraleFactor,
  workerContribution,
} from '../../../shared/colony';
import type { Colonist, ColonyAction, ColonyState, Room } from '../../../shared/colony';

export interface DropPlan {
  roomId: string;
  /** The actions to run, in order. Empty when they already work there. */
  actions: ColonyAction[];
  /** Who makes way. */
  swapId: string | null;
  /** Change in the room's output per hour; null when the room makes nothing. */
  gain: number | null;
  resource: string | null;
}

/** The worker who adds least there; a pinned (locked) one only when everyone is pinned. */
export function weakestWorker(state: ColonyState, room: Room): Colonist | null {
  const def = getRoomDef(room.type);
  const workers = state.colonists.filter((c) => c.roomId === room.id && !c.building);
  const free = workers.filter((c) => !c.locked);
  let best: Colonist | null = null;
  let low = Infinity;
  for (const c of free.length > 0 ? free : workers) {
    const v = workerContribution(c, def) * moraleFactor(c.morale);
    if (v < low || (v === low && best !== null && c.id < best.id)) {
      low = v;
      best = c;
    }
  }
  return best;
}

/** Run actions on a copy; the state after them, or null when one is refused. */
function dryRun(state: ColonyState, actions: readonly ColonyAction[]): ColonyState | null {
  let s = state;
  for (const a of actions) {
    const res = applyAction(s, a, s.minute);
    if (!res.ok) return null;
    s = res.state;
  }
  return s;
}

const rateIn = (state: ColonyState, roomId: string): number => {
  const rt = buildRuntime(state).find((r) => r.room.id === roomId);
  return rt ? fullRatePerHour(rt) : 0;
};

/** How this person would join this room, or null when the room cannot take them. */
export function dropPlan(state: ColonyState, colonistId: string, room: Room): DropPlan | null {
  const person = state.colonists.find((c) => c.id === colonistId);
  if (!person || person.building) return null;
  const def = getRoomDef(room.type);
  if (room.construction || !takesCrew(def)) return null;
  const resource = def.produces?.resource ?? null;
  if (person.roomId === room.id) {
    return { roomId: room.id, actions: [], swapId: null, gain: resource ? 0 : null, resource };
  }
  let actions: ColonyAction[] = [{ type: 'assign', colonistId, roomId: room.id }];
  let swapId: string | null = null;
  let after = dryRun(state, actions);
  if (!after) {
    const staffed = state.colonists.filter((c) => c.roomId === room.id && !c.building).length;
    if (staffed < slotsOf(def, room.cells)) return null;
    const out = weakestWorker(state, room);
    if (!out) return null;
    swapId = out.id;
    actions = [
      { type: 'assign', colonistId: out.id, roomId: null },
      { type: 'assign', colonistId, roomId: room.id },
    ];
    after = dryRun(state, actions);
    if (!after) return null;
    // a true swap: the one who makes way takes the newcomer's old post, when it can still use them
    if (person.roomId !== null) {
      const back: ColonyAction = { type: 'assign', colonistId: out.id, roomId: person.roomId };
      if (dryRun(after, [back])) actions.push(back);
    }
  }
  const gain = resource ? rateIn(after, room.id) - rateIn(state, room.id) : null;
  return { roomId: room.id, actions, swapId, gain, resource };
}
