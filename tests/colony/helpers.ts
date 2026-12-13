/** Shared test helpers for the colony rules. */
import { createColony } from '../../src/shared/colony/state';
import { applyAction } from '../../src/shared/colony/actions';
import type {
  ColonyAction,
  ColonyState,
  Colonist,
  Room,
  RoomTypeId,
  SkillId,
} from '../../src/shared/colony/types';
import { SKILL_IDS } from '../../src/shared/colony/types';

/** Every colonist: all skills 5 (contribution exactly 1), no specialist trait, morale 60. */
export function uniformColony(seed = 1, minute = 0): ColonyState {
  const s = createColony(seed, minute);
  s.colonists = s.colonists.map((c) => ({
    ...c,
    skills: Object.fromEntries(SKILL_IDS.map((k) => [k, 5])) as Record<SkillId, number>,
    traits: ['haunted', 'night_owl', 'optimist'],
    roomId: null, // createColony staffs the start rooms; tests staff by hand
  }));
  return s;
}

export function roomOf(s: ColonyState, type: RoomTypeId, n = 0): Room {
  const r = s.rooms.filter((x) => x.type === type)[n];
  if (!r) throw new Error(`no ${type} #${n}`);
  return r;
}

export function colonist(s: ColonyState, id: string): Colonist {
  const c = s.colonists.find((x) => x.id === id);
  if (!c) throw new Error(`no colonist ${id}`);
  return c;
}

/** Assign the first idle colonists to fill `type`'s room #n (no time passes). */
export function staff(s: ColonyState, type: RoomTypeId, n = 0, count?: number): ColonyState {
  const room = roomOf(s, type, n);
  const want = count ?? (type === 'mess_hall' ? 2 : 2) * room.cells;
  let state = s;
  let done = 0;
  for (const c of s.colonists) {
    if (done >= want) break;
    if (c.roomId !== null) continue;
    const r = applyAction(
      state,
      { type: 'assign', colonistId: c.id, roomId: room.id },
      state.minute,
    );
    if (!r.ok) throw new Error(`staff failed: ${r.error}`);
    state = r.state;
    done++;
  }
  return state;
}

/** A running start colony: reactor and hydroponics staffed. */
export function runningColony(seed = 1, minute = 0): ColonyState {
  return staff(staff(uniformColony(seed, minute), 'reactor'), 'hydroponics');
}

export function act(s: ColonyState, action: ColonyAction, minute = s.minute) {
  return applyAction(s, action, minute);
}

export function addRoom(
  s: ColonyState,
  type: RoomTypeId,
  layer: number,
  x: number,
  cells: number,
  extra: Partial<Room> = {},
): Room {
  const room: Room = {
    id: `r${s.nextId++}`,
    type,
    layer,
    x,
    cells,
    tier: 1,
    tray: 0,
    powered: true,
    ...extra,
  };
  s.rooms.push(room);
  return room;
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}
