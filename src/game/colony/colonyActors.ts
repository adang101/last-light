/**
 * Where each colonist stands (pure, no Phaser): workers in their room, builders at their construction, idle
 * colonists in the Command Bunker or Quarters. The scene animates colonists inside these plans.
 */
import { isAboard, isStriking } from '../../shared/colony';
import type { Colonist, ColonyState, Room } from '../../shared/colony';
import { hash2 } from '../art/draw';
import { BAY_INSET, COLONIST_W, GRID_X0 } from './art';
import { AFT_W, floorDeck, roomRect } from './layout';

export interface ActorPlan {
  roomId: string | null;
  layer: number;
  /** Walking range of the colonist's x (their centre), world px. */
  x0: number;
  x1: number;
  /** 0..1 band of the floor, front to back, so a crowd does not stand in one line. */
  depth: number;
  /** Doing real work: uses the work pose between wanders. False: idle pose only. */
  active: boolean;
  /** Free to wander inside the range. Builders stand at their construction. */
  wander: boolean;
}

const MARGIN = COLONIST_W / 2 + 6 + BAY_INSET;
/** Where colonists without a job hang out: Quarters and the Mess Hall first, then the Command Bunker. */
const IDLE_PRIMARY: readonly Room['type'][] = ['quarters', 'mess_hall'];
const IDLE_OVERFLOW: readonly Room['type'][] = ['command_bunker'];
/** Idle colonists a cell holds before the next room is preferred. */
export const IDLE_PER_CELL = 3;

/** A stable 0..1 number per colonist and salt. */
export function unit(id: string, salt: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return hash2(h, salt);
}

function rangeIn(room: Room): { x0: number; x1: number } {
  const r = roomRect(room);
  return { x0: r.x + MARGIN, x1: r.x + r.w - MARGIN };
}

const standing = (r: Room) => !r.construction || r.construction.kind === 'upgrade';

/**
 * Which room each idle colonist hangs out in: spread over Quarters and the Mess Hall by free space, the
 * Command Bunker once those are full. `prev` (the last assignment) keeps people where they are, so one
 * more idle colonist does not shuffle everybody.
 */
export function assignIdleHomes(
  state: ColonyState,
  prev?: ReadonlyMap<string, string>,
): Map<string, string> {
  const idle = state.colonists
    .filter((c) => c.roomId === null && isAboard(state, c))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const out = new Map<string, string>();
  const pool = (types: readonly Room['type'][]) =>
    state.rooms
      .filter((r) => types.includes(r.type) && standing(r))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
  const primary = pool(IDLE_PRIMARY);
  const overflow = pool(IDLE_OVERFLOW);
  const all = [...primary, ...overflow];
  if (all.length === 0) return out;
  const load = new Map<string, number>(all.map((r) => [r.id, 0]));
  const free = (r: Room) => r.cells * IDLE_PER_CELL - (load.get(r.id) as number);
  const keep: string[] = [];
  for (const c of idle) {
    const home = prev?.get(c.id);
    if (home !== undefined && load.has(home) && free(all.find((r) => r.id === home) as Room) > 0) {
      out.set(c.id, home);
      load.set(home, (load.get(home) as number) + 1);
    } else keep.push(c.id);
  }
  const best = (rooms: Room[]): Room | undefined => {
    let top: Room | undefined;
    for (const r of rooms) if (free(r) > 0 && (!top || free(r) > free(top))) top = r;
    return top;
  };
  for (const id of keep) {
    let r = best(primary) ?? best(overflow);
    if (!r) {
      // everything is full: the room with the most space per cell
      r = all.reduce((a, b) => (free(b) / b.cells > free(a) / a.cells ? b : a));
    }
    out.set(id, r.id);
    load.set(r.id, (load.get(r.id) as number) + 1);
  }
  return out;
}

/** The plan of every colonist (keyed by colonist id). */
export function planActors(
  state: ColonyState,
  prevIdleHomes?: ReadonlyMap<string, string>,
): Map<string, ActorPlan> {
  const rooms = new Map(state.rooms.map((r) => [r.id, r]));
  const homes = assignIdleHomes(state, prevIdleHomes);
  // M3e: crew sent to an incident stand in the struck room and work at it.
  const answering = new Map(state.vault.responders.map((r) => [r.id, r.roomId]));
  const out = new Map<string, ActorPlan>();
  // Colonists on Eden or queued in the Shuttle Bay are not aboard: no plan, so no actor.
  for (const c of state.colonists) {
    if (isAboard(state, c)) out.set(c.id, planOne(c, rooms, homes, answering.get(c.id)));
  }
  return out;
}

function planOne(
  c: Colonist,
  rooms: Map<string, Room>,
  homes: Map<string, string>,
  answering?: string,
): ActorPlan {
  const depth = unit(c.id, 1);
  const struck = answering !== undefined ? rooms.get(answering) : undefined;
  if (struck && c.roomId === null) {
    const { x0, x1 } = rangeIn(struck);
    return {
      roomId: struck.id,
      layer: floorDeck(struck),
      x0,
      x1,
      depth,
      active: true,
      wander: true,
    };
  }
  const room = c.roomId ? rooms.get(c.roomId) : undefined;
  if (room && c.building) {
    // A builder stands at the scaffold, spread along it by id.
    const { x0, x1 } = rangeIn(room);
    const x = x0 + (x1 - x0) * (0.2 + 0.6 * unit(c.id, 2));
    return {
      roomId: room.id,
      layer: floorDeck(room),
      x0: x,
      x1: x,
      depth,
      active: !isStriking(c),
      wander: false,
    };
  }
  if (room) {
    const { x0, x1 } = rangeIn(room);
    const working = !isStriking(c) && room.powered && !room.construction;
    return {
      roomId: room.id,
      layer: floorDeck(room),
      x0,
      x1,
      depth,
      active: working,
      wander: true,
    };
  }
  const homeId = homes.get(c.id);
  const home = homeId === undefined ? undefined : rooms.get(homeId);
  if (home) {
    const { x0, x1 } = rangeIn(home);
    return { roomId: home.id, layer: floorDeck(home), x0, x1, depth, active: false, wander: true };
  }
  return {
    roomId: null,
    layer: 0,
    x0: GRID_X0 + MARGIN,
    x1: GRID_X0 + AFT_W - MARGIN,
    depth,
    active: false,
    wander: true,
  };
}
