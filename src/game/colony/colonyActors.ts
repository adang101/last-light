/**
 * Where each colonist stands (pure, no Phaser): workers in their room, builders at their construction, idle
 * colonists in the Command Bunker or Quarters. The scene animates colonists inside these plans.
 */
import { isStriking } from '../../shared/colony';
import type { Colonist, ColonyState, Room } from '../../shared/colony';
import { hash2 } from '../art/draw';
import { COLONIST_W } from './art';
import { WORLD_W, roomRect } from './layout';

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

const MARGIN = COLONIST_W / 2 + 6;
/** Room types colonists without a job spend their time in. */
const IDLE_HOMES: readonly Room['type'][] = ['command_bunker', 'quarters'];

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

/** The plan of every colonist (keyed by colonist id). */
export function planActors(state: ColonyState): Map<string, ActorPlan> {
  const rooms = new Map(state.rooms.map((r) => [r.id, r]));
  const homes = state.rooms.filter(
    (r) => IDLE_HOMES.includes(r.type) && (!r.construction || r.construction.kind === 'upgrade'),
  );
  const out = new Map<string, ActorPlan>();
  for (const c of state.colonists) out.set(c.id, planOne(c, rooms, homes));
  return out;
}

function planOne(c: Colonist, rooms: Map<string, Room>, homes: Room[]): ActorPlan {
  const depth = unit(c.id, 1);
  const room = c.roomId ? rooms.get(c.roomId) : undefined;
  if (room && c.building) {
    // A builder stands at the scaffold, spread along it by id.
    const { x0, x1 } = rangeIn(room);
    const x = x0 + (x1 - x0) * (0.2 + 0.6 * unit(c.id, 2));
    return {
      roomId: room.id,
      layer: room.layer,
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
    return { roomId: room.id, layer: room.layer, x0, x1, depth, active: working, wander: true };
  }
  const home = homes.length > 0 ? homes[Math.floor(unit(c.id, 3) * homes.length)]! : undefined;
  if (home) {
    const { x0, x1 } = rangeIn(home);
    return { roomId: home.id, layer: home.layer, x0, x1, depth, active: false, wander: true };
  }
  return {
    roomId: null,
    layer: 0,
    x0: MARGIN,
    x1: WORLD_W - MARGIN,
    depth,
    active: false,
    wander: true,
  };
}
