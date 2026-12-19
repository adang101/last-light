/**
 * Read models for the ship defense screens (M4c): the Ship status sheet (defensive rooms and their readiness, shield
 * charges, each Vigil's next pass), boarders on a room's sheet, Covering fire on the shuttle strip, and the Memorial
 * Wall. Pure functions of the state; nothing here changes it.
 */
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import {
  PASS_MINUTES,
  SHIELD_CHARGES,
  SHIELD_RECHARGE_MINUTES,
  SHIP_UPGRADES,
} from '../../data/vault/balance';
import { landingRegion } from '../eden/shuttle';
import { hasNode } from '../research/effects';
import type {
  ColonyState,
  FallenEntry,
  Incident,
  PendingStrike,
  RegionId,
  Room,
  RoomTypeId,
} from '../colony/types';
import { boardersIn, boardingShare, boardingsOpen } from './boarding';
import {
  armedIds,
  armoryCapacity,
  coveringCooling,
  coveringReady,
  hasChapel,
  pointDefenseStop,
  staffing,
} from './defense';
import { crewIn } from './rooms';
import { nextTowardBridge, unfoughtMinutes } from './route';
import { sensorLead, shieldCapacity } from './step';
import { passMinute } from './state';

/** The rooms that defend the ship: they appear on the Ship status sheet whether built or not. */
export const DEFENSIVE_ROOMS: readonly RoomTypeId[] = [
  'command_bunker',
  'point_defense',
  'shield_array',
  'armory',
  'sensor_suite',
  'medbay',
  'chapel',
];

/** Why a defensive room is doing nothing, or `ready`. */
export type Readiness = 'ready' | 'unstaffed' | 'offline' | 'building' | 'cooling' | 'unpowered';

export interface DefensiveRoomView {
  roomId: string;
  type: RoomTypeId;
  tier: number;
  readiness: Readiness;
  /** Crew at their posts and the places they fill. */
  crew: number;
  slots: number;
  /** 0 to 1: how full the crew is (what scales Point Defense). */
  staffing: number;
}

function readinessOf(s: ColonyState, r: Room): Readiness {
  if (r.construction) return 'building';
  if (r.down) return 'offline';
  if (!r.powered) return 'unpowered';
  if (r.type === 'point_defense' && coveringCooling(s, s.minute)) return 'cooling';
  const slots = slotsOf(getRoomDef(r.type), r.cells);
  if (slots > 0 && crewIn(s, r.id, s.minute).length === 0) return 'unstaffed';
  if (r.type === 'armory' && armoryCapacity(s) === 0) return 'unstaffed';
  return 'ready';
}

export function defensiveRooms(s: ColonyState): DefensiveRoomView[] {
  const out: DefensiveRoomView[] = [];
  for (const type of DEFENSIVE_ROOMS) {
    for (const r of s.rooms) {
      if (r.type !== type) continue;
      out.push({
        roomId: r.id,
        type,
        tier: r.tier,
        readiness: readinessOf(s, r),
        crew: crewIn(s, r.id, s.minute).length,
        slots: slotsOf(getRoomDef(type), r.cells),
        staffing: staffing(s, r, s.minute),
      });
    }
  }
  return out;
}

export interface ShieldView {
  charges: number;
  /** What the staffed Shield Arrays hold at most. */
  capacity: number;
  /** Staffed minutes towards the next charge, and the minutes one takes. */
  progress: number;
  rechargeMinutes: number;
  /** Minutes until the next charge returns at the current staffing; null when full or nobody staffs the array. */
  minutesToNext: number | null;
  /** The most the built arrays could hold with every one staffed (their tiers added up). */
  built: number;
}

export function shieldView(s: ColonyState): ShieldView {
  const capacity = shieldCapacity(s);
  const full = s.vault.shield.charges >= capacity;
  let built = 0;
  for (const r of s.rooms) {
    if (r.type === 'shield_array' && !r.construction) built += SHIELD_CHARGES[r.tier - 1] as number;
  }
  return {
    charges: s.vault.shield.charges,
    capacity,
    progress: s.vault.shield.progress,
    rechargeMinutes: SHIELD_RECHARGE_MINUTES,
    minutesToNext:
      capacity === 0 || full ? null : SHIELD_RECHARGE_MINUTES - s.vault.shield.progress,
    built,
  };
}

export interface VigilView {
  id: string;
  region: RegionId;
  active: boolean;
  /** The minute of its next pass (the lance roll), the 8-hour window it falls in, and when the Sensor Suite warns. */
  nextPassAt: number;
  windowStart: number;
  windowEnd: number;
  warnAt: number;
  /** A lance already on its way from this Vigil: the room and when it lands. */
  pending: { roomId: string; strikeAt: number } | null;
  /** Shuttle runs landing under it are +15% to be intercepted (the landing region is this one). */
  overLanding: boolean;
}

/** Each Vigil overhead with its next pass; a silenced one is listed as inactive with no pass. */
export function vigilSchedule(s: ColonyState): VigilView[] {
  const lead = sensorLead(s);
  return s.vault.vigils.map((v) => {
    const at = passMinute(s.seed, v.id, v.nextPass);
    const pending: PendingStrike | undefined = s.vault.pending
      .filter((p) => p.vigilId === v.id)
      .sort((a, b) => a.strikeAt - b.strikeAt)[0];
    return {
      id: v.id,
      region: v.region,
      active: v.active,
      nextPassAt: at,
      windowStart: Math.floor(at / PASS_MINUTES) * PASS_MINUTES,
      windowEnd: (Math.floor(at / PASS_MINUTES) + 1) * PASS_MINUTES,
      warnAt: at - lead,
      pending: pending ? { roomId: pending.roomId, strikeAt: pending.strikeAt } : null,
      overLanding: v.active && v.region === landingRegion(s),
    };
  });
}

export interface CoveringView {
  /** A staffed Point Defense room can give the next run Covering fire now. */
  ready: boolean;
  /** The rooms are offline after a run that flew with it, until this minute (null: not cooling). */
  cooldownUntil: number | null;
  /** The player chose it for the next run. */
  chosen: boolean;
  /** What it takes off the next run's interception chance, in points. */
  chance: number;
}

export function coveringFireView(s: ColonyState): CoveringView {
  return {
    ready: coveringReady(s),
    cooldownUntil: coveringCooling(s, s.minute) ? s.vault.coveringUntil : null,
    chosen: s.eden.shuttle.order === 'covering',
    chance: -8,
  };
}

export interface ShipStatusView {
  rooms: DefensiveRoomView[];
  shield: ShieldView;
  /** Minutes of warning the Sensor Suite gives before a lance (0 without one). */
  warningMinutes: number;
  vigils: VigilView[];
  /** The percent of boarding craft Point Defense stops right now. */
  pointDefenseStop: number;
  covering: CoveringView;
  /** Crew the Armory arms, and how many are armed (soldiers aboard included). */
  armory: { capacity: number; armed: number };
  boardings: { open: boolean; sharePercent: number; active: number };
  pressureDoors: { owned: boolean; cost: number; unlocked: boolean };
  memorial: { available: boolean; fallen: number };
}

export function shipStatus(s: ColonyState): ShipStatusView {
  const doors = SHIP_UPGRADES.pressure_doors;
  return {
    rooms: defensiveRooms(s),
    shield: shieldView(s),
    warningMinutes: sensorLead(s),
    vigils: vigilSchedule(s),
    pointDefenseStop: pointDefenseStop(s),
    covering: coveringFireView(s),
    armory: { capacity: armoryCapacity(s), armed: armedIds(s).size },
    boardings: {
      open: boardingsOpen(s),
      sharePercent: boardingShare(s),
      active: s.vault.incidents.filter((i) => i.kind === 'boarding').length,
    },
    pressureDoors: {
      owned: s.vault.pressureDoors,
      cost: doors.cost,
      unlocked: hasNode(s, doors.node),
    },
    memorial: { available: hasChapel(s), fallen: s.vault.fallen.length },
  };
}

export interface BoardersView {
  incidentId: string;
  roomId: string;
  strength: number;
  max: number;
  /** Crew answering in the room, split by whether the Armory (or the soldier's own kit) arms them. */
  armed: string[];
  unarmed: string[];
  /** The last minute the crew fought them, and when they cut through (null: they are at the Bridge). */
  cutsThroughAt: number | null;
}

/** The boarding parties in a room, with who is fighting them armed and unarmed. */
export function boardersInRoom(s: ColonyState, roomId: string): BoardersView[] {
  const armed = armedIds(s);
  const here = new Set<string>();
  for (const c of crewIn(s, roomId, s.minute)) here.add(c.id);
  for (const r of s.vault.responders) if (r.roomId === roomId) here.add(r.id);
  const ids = [...here].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const wait = unfoughtMinutes(s);
  const here0 = s.rooms.find((r) => r.id === roomId);
  return boardersIn(s, roomId).map((i: Incident) => ({
    incidentId: i.id,
    roomId,
    strength: i.strength,
    max: i.max,
    armed: ids.filter((id) => armed.has(id)),
    unarmed: ids.filter((id) => !armed.has(id)),
    cutsThroughAt: here0 && nextTowardBridge(s, here0) ? (i.fought ?? i.startedAt) + wait : null,
  }));
}

export interface MemorialView {
  /** Is there a standing Chapel to visit the wall in. */
  available: boolean;
  /** Newest first. */
  entries: FallenEntry[];
}

export function memorialWall(s: Pick<ColonyState, 'vault' | 'rooms'>): MemorialView {
  return { available: hasChapel(s), entries: [...s.vault.fallen].reverse() };
}
