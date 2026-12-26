/**
 * Real-time ship battles (bible: M4k part 2): every number of the Ember's side. Time is in ticks of 100 ms. Health,
 * integrity and hazard strength are whole tenths (1000 is full), so the rules never add fractions.
 */
import { LIFT_BEFORE_COLUMN } from '../colony/shipGrid';
import type { RoomTypeId } from '../../shared/colony/types';
import type { PowerSystem, RoomRole, WeaponId } from '../../shared/shipbattle/types';

export const TICK_MS = 100;
/** A battle that is somehow still going ends here (the Ember pulls away). */
export const MAX_TICKS = 3000;
/** Orders a battle's log may hold, and the longest id an order may name. */
export const MAX_ORDERS = 2000;
export const MAX_ID_LENGTH = 32;
/** Idle crew who stand by as a damage party; the rest of the idle stay below. Those with posts all take part. */
export const SPARE_HANDS = 4;
/** People a battle takes at most. */
export const MAX_CREW = 40;
/** Rooms a battle takes at most: one for every cell of the ship, so that each room she has is in it. */
export const MAX_ROOMS = 144;

export const FULL = 1000;

/** What each room does in a fight; a room not named here is shelter. */
export const ROOM_ROLE: Readonly<Partial<Record<RoomTypeId, RoomRole>>> = {
  command_bunker: 'bridge',
  reactor: 'reactor',
  barracks: 'barracks',
  mine_shaft: 'salvage',
  medbay: 'medbay',
  lab: 'sensors',
  point_defense: 'point_defense',
};

/** Posts whose crew make the room's work better: a fixed number, plus one for each cell beyond the first. */
export const POSTS: Readonly<Record<RoomRole, number>> = {
  bridge: 2,
  reactor: 2,
  barracks: 3,
  salvage: 2,
  medbay: 2,
  sensors: 1,
  point_defense: 2,
  shelter: 0,
};
/** A room holds this many people for each cell, and this many more. */
export const ROOM_HOLDS_PER_CELL = 2;
export const ROOM_HOLDS_EXTRA = 3;
/** A wrecked room works again once it has been mended to this. */
export const WRECK_MENDED_AT = 300;
/** A damaged room at or below this integrity works at half. */
export const HALF_WORKING_AT = 500;

/** One person's worth at a post: skill / SKILL_NORM (doubled by a matching trait), kept in these bounds. */
export const SKILL_NORM = 5;
export const WORTH_MIN = 0.4;
export const WORTH_MAX = 2;

/** The Ember's hull, the same whatever is aboard: what her rooms give is what they do. */
export const HULL = 34;

/** Power pips: the ship's own cells, then each working Reactor by tier, size and staffing. */
export const PIPS_BASE = 2;
export const PIPS_BY_TIER: readonly [number, number, number] = [2, 3, 4];
export const PIPS_PER_EXTRA_CELL = 1;
export const PIPS_STAFFED = 1;
export const PIPS_MAX = 12;
export const SYSTEM_MAX: Readonly<Record<PowerSystem, number>> = {
  flak: 4,
  guns: 3,
  engines: 3,
  dawnbreaker: 3,
};
/** When the Reactor can no longer feed everything, pips are lost in this order. */
export const SHED_ORDER: readonly PowerSystem[] = ['dawnbreaker', 'engines', 'guns', 'flak'];
/** The pips the battle opens with, filled in this order up to these. */
export const START_POWER: readonly (readonly [PowerSystem, number])[] = [
  ['flak', 2],
  ['guns', 1],
  ['engines', 1],
  ['guns', 2],
  ['engines', 3],
  ['guns', 3],
  ['dawnbreaker', 3],
];

/** Flak: a layer for every two pips; one layer at a time rebuilds. */
export const FLAK_PIPS_PER_LAYER = 2;
export const FLAK_REBUILD_TICKS = 70;

/** Evasion in percent. */
export const EVASION_BASE = 5;
export const EVASION_PER_ENGINE_PIP = 8;
export const EVASION_PER_BRIDGE_WORTH = 7;
export const EVASION_MAX = 55;

/**
 * The jump drive's points a tick: the Bridge with nobody in it, each of up to two people there, each Engines pip; the
 * sum is then cut by the Reactor's damage (a wreck leaves `JUMP_REACTOR_FLOOR` percent).
 */
export const JUMP_BRIDGE_EMPTY = 2;
export const JUMP_PER_HAND = 3;
export const JUMP_HANDS = 2;
export const JUMP_PER_ENGINE_PIP = 3;
export const JUMP_REACTOR_FLOOR = 50;
/** Breaking off: ticks from the order to away. */
export const BREAK_OFF_TICKS = 80;

/** Charge points a tick before bonuses. */
export const CHARGE_PER_TICK = 10;
/** Barracks gun crews: percent faster per point of crew worth, and per tier above 1. */
export const GUN_CREW_PERCENT = 10;
export const BARRACKS_TIER_PERCENT = 10;

export interface EmberWeapon {
  id: WeaponId;
  kind: 'deck' | 'missile' | 'dawnbreaker';
  /** Guns pips needed before this mount has power (deck guns and missiles). */
  mount: number;
  /** Charge points to fire. */
  charge: number;
  flight: number;
  hull: number;
  /** Integrity off the struck room, and (the Dawnbreaker) off the next room in line. */
  room: number;
  line: number;
  ammo: number | null;
}

/** In the order the screen numbers them, 1 to 4. */
export const EMBER_WEAPONS: readonly EmberWeapon[] = [
  { id: 'gun_port', kind: 'deck', mount: 1, charge: 900, flight: 30, hull: 1, room: 220, line: 0, ammo: null },
  { id: 'gun_star', kind: 'deck', mount: 2, charge: 900, flight: 30, hull: 1, room: 220, line: 0, ammo: null },
  { id: 'missiles', kind: 'missile', mount: 3, charge: 1600, flight: 45, hull: 3, room: 380, line: 0, ammo: 8 },
  // Charged by its own pips: CHARGE_PER_TICK for each.
  { id: 'dawnbreaker', kind: 'dawnbreaker', mount: 0, charge: 18000, flight: 15, hull: 6, room: 1000, line: 500, ammo: null },
]; // prettier-ignore

/** Point Defense: percent for each shot at an incoming missile or pod, by tier; a crew's worth buys more shots. */
export const PD_SHOT_PERCENT: readonly [number, number, number] = [25, 35, 45];
export const PD_SHOTS_PER_WORTH = 1;

/** Damage control: points a tick per crew worth (by tier), what the bay does with nobody in it, and a hull's points. */
export const SALVAGE_RATE: readonly [number, number, number] = [10, 14, 18];
export const SALVAGE_IDLE_WORTH = 1;
export const SALVAGE_POINTS_PER_HULL = 14400;

/** Healing, tenths of health a tick: in a Medbay (plus per crew worth), and lying anywhere else. */
export const MEDBAY_HEAL: readonly [number, number, number] = [3, 4, 5];
export const MEDBAY_HEAL_PER_WORTH = 2;
export const DOWN_HEAL = 1;
/** A person at 0 is carried off; they are up again at this health. */
export const UP_AGAIN_AT = 400;
/** Ending a battle below this health is an injury, as is having gone down. */
export const INJURED_BELOW = 500;

/** Walking, in hundredths of a cell (or of a deck in the lift or on a ladder) a tick. */
export const WALK_PER_TICK = 16;
export const LIFT_PER_TICK = 10;
export const CARRY_WALK_PER_TICK = 8;
/**
 * Positions along a deck are hundredths of a cell from the aft edge. The lift's bulkhead between columns 9 and 10 is a
 * cell wide, the lift in its middle. The ladder beside the breech's forward end stands this far into column 13.
 */
export const BULKHEAD_PX = 100;
export const LIFT_X = LIFT_BEFORE_COLUMN * 100 + BULKHEAD_PX / 2;
export const LADDER_IN_PX = 7;

/** Enemy hits on the Ember. */
export const FIRE_START = 500;
export const FIRE_GROW = 2;
export const FIRE_ANSWER = 7;
export const FIRE_INTEGRITY = 3;
export const FIRE_HARM = 3;
export const FIRE_SPREAD_TICKS = 150;
export const BREACH_START = 500;
export const BREACH_ANSWER = 6;
export const BREACH_HARM = 3;
export const BOARD_START = 800;
export const BOARD_ANSWER = 6;
export const BOARD_HARM = 4;
export const BOARD_INTEGRITY = 2;
export const BOARD_ADVANCE_TICKS = 150;
/** Soldiers aboard fight boarders at this multiple (as in the vault). */
export const SOLDIER_BOARD_MULT = 1.5;
/** Venting a room: what it does a tick to fire, boarders and people. */
export const VENT_FIRE = 30;
export const VENT_BOARDERS = 5;
export const VENT_HARM = 8;
/** Mending: integrity a tick per crew worth in a room with nothing to fight. */
export const REPAIR_RATE = 0.5;

/** Only this many hands count at one job in a room: the best of them. */
export const HANDS = 3;
/** The answer order sends at most this many. */
export const ANSWER_SEND = 3;

/** The Kindling wing: at full strength it slows the enemy's charging by this percent. */
export const WING_SIZE = 16;
export const WING_SLOW_PERCENT = 50;
/** An enemy whose drive is wrecked falls behind: everything it has charges at this percent. */
export const DRIVE_LOST_PERCENT = 60;
