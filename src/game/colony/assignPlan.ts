/**
 * Pure planning for the people half of M2d: which rooms a colonist can work in, which colonists could fill a
 * room's free workstation, and the roster rows. No Phaser and no rule changes: it only reads the state and
 * orders the choices the player is shown (the shared `assign` action still has the last word).
 */
import { getRoomDef } from '../../data/colony/rooms';
import { SKILL_IDS, isCrew, isStriking } from '../../shared/colony';
import type { Colonist, ColonyState, Room, SkillId } from '../../shared/colony';
import { fitFor, fullName, injuredLeft, jobText } from './colonyText';

/** A room a colonist could be sent to. */
export interface RoomCandidate {
  roomId: string;
  /** The colonist's contribution there (skill / 5, doubled by a matching trait), before morale. */
  fit: number;
  staffed: number;
  capacity: number;
  /** A trait doubles this colonist's contribution in this room. */
  doubled: boolean;
  /** They already work here. */
  current: boolean;
}

/** A colonist who could fill a free workstation in a room. */
export interface WorkerCandidate {
  colonistId: string;
  fit: number;
  doubled: boolean;
  locked: boolean;
  /** Unassigned right now. */
  free: boolean;
  /** Where they work now, if somewhere. */
  fromRoomId: string | null;
}

export type RosterSort = 'name' | 'job' | 'morale' | 'idle';
export const ROSTER_SORTS: readonly RosterSort[] = ['name', 'job', 'morale', 'idle'];

export interface RosterRow {
  colonistId: string;
  name: string;
  job: string;
  idle: boolean;
  striking: boolean;
  building: boolean;
  morale: number;
  best: { skill: SkillId; level: number };
  locked: boolean;
  /** Minutes still off the crew lists after a crash (0 when fit). */
  injuredMinutes: number;
}

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Colonists who work in the room (builders do not count against its workstations). */
export function staffedCount(state: ColonyState, roomId: string): number {
  return state.colonists.filter((c) => c.roomId === roomId && !c.building).length;
}

/** Does a trait of this colonist double their work in the room type? */
function doubledIn(c: Colonist, room: Room, fit: number): boolean {
  const def = getRoomDef(room.type);
  if (!def.skill) return false;
  return fit > c.skills[def.skill] / 5 + 1e-9;
}

const openRoom = (r: Room): boolean => !r.construction && getRoomDef(r.type).workersPerCell > 0;

/**
 * Rooms the colonist can work in: finished, taking workers, with a free workstation or already theirs.
 * Best fit first; ties go to the more understaffed room (lower filled share), then to the room id.
 * A builder cannot be assigned, so they get none.
 */
export function roomCandidates(state: ColonyState, colonistId: string): RoomCandidate[] {
  const c = state.colonists.find((x) => x.id === colonistId);
  if (!c || c.building) return [];
  const out: RoomCandidate[] = [];
  for (const room of state.rooms) {
    if (!openRoom(room)) continue;
    const capacity = getRoomDef(room.type).workersPerCell * room.cells;
    const staffed = staffedCount(state, room.id);
    const current = c.roomId === room.id;
    if (staffed >= capacity && !current) continue;
    const fit = fitFor(c, room.type);
    out.push({
      roomId: room.id,
      fit,
      staffed,
      capacity,
      doubled: doubledIn(c, room, fit),
      current,
    });
  }
  return out.sort(
    (p, q) =>
      q.fit - p.fit || p.staffed / p.capacity - q.staffed / q.capacity || byId(p.roomId, q.roomId),
  );
}

/**
 * Colonists who could fill a free workstation in the room, best fit first, unassigned ones ahead of
 * workers elsewhere at equal fit. Striking colonists and builders are left out; locked ones are listed
 * and marked (a lock only keeps auto-assign away). A full or unfinished room has no candidates.
 */
export function workerCandidates(state: ColonyState, roomId: string): WorkerCandidate[] {
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room || !openRoom(room)) return [];
  const capacity = getRoomDef(room.type).workersPerCell * room.cells;
  if (staffedCount(state, roomId) >= capacity) return [];
  const out: WorkerCandidate[] = [];
  for (const c of state.colonists) {
    if (!isCrew(state, c) || c.building || isStriking(c) || c.roomId === roomId) continue;
    const fit = fitFor(c, room.type);
    out.push({
      colonistId: c.id,
      fit,
      doubled: doubledIn(c, room, fit),
      locked: c.locked,
      free: c.roomId === null,
      fromRoomId: c.roomId,
    });
  }
  const order = new Map(state.colonists.map((c, i) => [c.id, i]));
  return out.sort(
    (p, q) =>
      q.fit - p.fit ||
      Number(q.free) - Number(p.free) ||
      (order.get(p.colonistId) as number) - (order.get(q.colonistId) as number),
  );
}

/** The colonist's highest skill (the first in skill order wins a tie). */
export function bestSkill(c: Colonist): { skill: SkillId; level: number } {
  let best: SkillId = SKILL_IDS[0]!;
  for (const id of SKILL_IDS) if (c.skills[id] > c.skills[best]) best = id;
  return { skill: best, level: c.skills[best] };
}

/** Every colonist as a roster row, ordered by `sort`. */
export function rosterRows(state: ColonyState, sort: RosterSort): RosterRow[] {
  const rows = state.colonists.map((c): RosterRow => ({
    colonistId: c.id,
    name: fullName(c),
    job: jobText(state, c),
    idle: c.roomId === null && isCrew(state, c) && !isStriking(c),
    striking: isStriking(c),
    building: c.building,
    morale: c.morale,
    best: bestSkill(c),
    locked: c.locked,
    injuredMinutes: injuredLeft(c, state.minute),
  }));
  const order = new Map(state.colonists.map((c, i) => [c.id, i]));
  const byName = (p: RosterRow, q: RosterRow): number =>
    p.name.localeCompare(q.name) ||
    (order.get(p.colonistId) as number) - (order.get(q.colonistId) as number);
  switch (sort) {
    case 'job':
      return rows.sort((p, q) => p.job.localeCompare(q.job) || byName(p, q));
    case 'morale':
      return rows.sort((p, q) => p.morale - q.morale || byName(p, q));
    case 'idle':
      return rows.sort(
        (p, q) =>
          Number(q.idle) - Number(p.idle) ||
          Number(q.striking) - Number(p.striking) ||
          byName(p, q),
      );
    default:
      return rows.sort(byName);
  }
}

/** How many colonists changed jobs between two states (for the auto-assign line). */
export function changedJobs(before: ColonyState, after: ColonyState): number {
  const was = new Map(before.colonists.map((c) => [c.id, c.roomId]));
  return after.colonists.filter((c) => was.get(c.id) !== c.roomId).length;
}
