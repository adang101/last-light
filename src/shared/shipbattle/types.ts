/** The shapes of a ship battle. A state is plain JSON: it can be copied, stored and compared. */
import type { RoomTypeId, Tier } from '../colony/types';

export type EnemyId = 'pale_cutter' | 'aegis_vigil' | 'aegis_harrier';
export type EnemyRoomKind = 'guns' | 'core' | 'screen' | 'drive' | 'bays';
export type RoomRole =
  | 'bridge'
  | 'reactor'
  | 'barracks'
  | 'salvage'
  | 'medbay'
  | 'sensors'
  | 'point_defense'
  | 'shelter';
export const POWER_SYSTEMS = ['flak', 'guns', 'engines', 'dawnbreaker'] as const;
export type PowerSystem = (typeof POWER_SYSTEMS)[number];
export type WeaponId = 'gun_port' | 'gun_star' | 'missiles' | 'dawnbreaker';
/** `won`: sunk. `escaped`: the jump drive spooled. `ambush`: the story's fixed end. */
export type BattleResultId = 'won' | 'escaped' | 'broke_off' | 'lost' | 'ambush';

/** A person's worth at each kind of work, fixed at setup. */
export interface Worth {
  command: number;
  engineering: number;
  combat: number;
  medicine: number;
}

export interface SetupRoom {
  id: string;
  type: RoomTypeId;
  role: RoomRole;
  tier: Tier;
  layer: number;
  x: number;
  cells: number;
  /** 0 to 1000 as the battle opens. */
  integrity: number;
}

export interface SetupPerson {
  id: string;
  givenKey: string;
  familyKey: string;
  roomId: string;
  soldier: boolean;
  worth: Worth;
  /** A named character of the story (`hale`), who has their own face. */
  named?: string;
}

export interface ShipBattleSetup {
  enemy: EnemyId;
  rooms: SetupRoom[];
  crew: SetupPerson[];
  hull: number;
  hullMax: number;
  /** Kindling craft aboard. */
  wing: number;
  /** A story's forced end to the wing: see `EDEN_COLLAPSE`. */
  collapse?: WingCollapse;
  /** A story escape: with the hull down to this, the drive catches and she is gone. */
  catchAtHull?: number;
}

export interface WingCollapse {
  every: number;
  hullPercent: number;
  byTick: number;
}

export type Hazard = 'fire' | 'breach' | 'boarders';

export interface RoomState extends SetupRoom {
  startIntegrity: number;
  /** At 0 integrity, and until mended part of the way: it does nothing. */
  wrecked: boolean;
  /** Strength of each hazard, 0: none. */
  fire: number;
  breach: number;
  boarders: number;
  /** Ticks the fire has had nobody fighting it, and the boarders nobody facing them. */
  fireAlone: number;
  boardersAlone: number;
  venting: boolean;
}

export interface PersonState extends SetupPerson {
  health: number;
  /** Hundredths of a cell, and hundredths of a deck: where they are now. `roomId` is where they are going or are. */
  px: number;
  py: number;
  down: boolean;
  /** Went down at least once. */
  hurt: boolean;
}

export interface WeaponState {
  id: WeaponId;
  charge: number;
  /** Enemy room index, or null: it holds its charge. */
  target: number | null;
  held: boolean;
  ammo: number | null;
}

export interface EnemyRoomState {
  kind: EnemyRoomKind;
  integrity: number;
  /** At 0, and until mended part of the way: what it does is gone. */
  wrecked: boolean;
}

export interface EnemyWeaponState {
  id: string;
  charge: number;
  /** The Ember room the next shot is for, chosen when charging starts. */
  target: string;
}

export interface Shot {
  id: number;
  side: 'ember' | 'enemy';
  kind: 'deck' | 'missile' | 'dawnbreaker' | 'pod';
  /** The weapon that fired it ('pod' for a boarding pod). */
  weapon: string;
  /** An Ember room id, or an enemy room index as text. */
  target: string;
  fired: number;
  lands: number;
}

export type BattleEvent =
  | { type: 'shot_fired'; shot: number; side: Shot['side']; kind: Shot['kind']; target: string }
  | {
      type: 'shot_stopped';
      shot: number;
      by: 'flak' | 'screen' | 'point_defense' | 'evasion';
      side: Shot['side'];
      weapon: string;
      target: string;
    }
  | { type: 'shot_hit'; shot: number; side: Shot['side']; target: string; weapon: string }
  /** The Reactor can feed less than it did, and systems have gone short. */
  | { type: 'power_lost'; pips: number; left: number }
  /** The jump drive spools slower than it did, and why. */
  | { type: 'drive_slowed'; rate: number; was: number; cause: 'bridge' | 'reactor' | 'engines' }
  | { type: 'hazard_started'; hazard: Hazard; roomId: string }
  | { type: 'hazard_ended'; hazard: Hazard; roomId: string }
  | { type: 'room_wrecked'; roomId: string }
  | { type: 'room_mended'; roomId: string }
  | { type: 'enemy_room_wrecked'; room: number }
  | { type: 'enemy_room_mended'; room: number }
  | { type: 'crew_down'; personId: string }
  | { type: 'crew_up'; personId: string }
  | { type: 'vent'; roomId: string; open: boolean }
  | { type: 'screen_surge' }
  | { type: 'retarget' }
  | { type: 'wing_launched'; craft: number }
  | { type: 'craft_lost'; craft: number }
  | { type: 'breaking_off' }
  | { type: 'lance_warning'; roomIds: string[] }
  | { type: 'ended'; result: BattleResultId };

export interface ShipBattleState {
  enemyId: EnemyId;
  tick: number;
  rng: number;
  result: BattleResultId | null;
  rooms: RoomState[];
  crew: PersonState[];
  hull: number;
  hullMax: number;
  /** Damage control's points towards the next hull. */
  mendPoints: number;
  power: Record<PowerSystem, number>;
  flakLayers: number;
  flakCharge: number;
  weapons: WeaponState[];
  jump: number;
  breakOffAt: number | null;
  wingAboard: number;
  wing: number;
  wingAt: number | null;
  /** Wear on the craft that will be lost next (the scripted fight). */
  wingWear: number;
  collapse?: WingCollapse;
  catchAtHull?: number;
  dawnShots: number;
  lancesAt: number | null;
  lanceRooms: string[];
  enemy: {
    hull: number;
    rooms: EnemyRoomState[];
    weapons: EnemyWeaponState[];
    screen: number;
    screenCharge: number;
    /** The room the repair party is in or going to, and the tick it gets there. */
    repairRoom: number;
    repairArrives: number;
    boardersAt: number | null;
    retargeted: boolean;
    surged: boolean;
  };
  shots: Shot[];
  nextShot: number;
  /** What happened in the last tick (and in orders given since). */
  events: BattleEvent[];
}

export type Order =
  | { type: 'move'; personId: string; roomId: string }
  | { type: 'power'; system: PowerSystem; pips: number }
  | { type: 'aim'; weapon: WeaponId; room: number | null }
  | { type: 'hold'; weapon: WeaponId; held: boolean }
  | { type: 'wing' }
  | { type: 'vent'; roomId: string; open: boolean }
  | { type: 'answer'; roomId: string }
  | { type: 'break_off' };

export type LoggedOrder = readonly [tick: number, order: Order];

export const ORDER_ERRORS = [
  'over',
  'bad_order',
  'unknown_person',
  'unknown_room',
  'person_down',
  'already_there',
  'room_full',
  'bad_system',
  'bad_pips',
  'no_pips',
  'unknown_weapon',
  'unknown_target',
  'no_change',
  'no_wing',
  'wing_out',
  'nothing_to_answer',
  'nobody_free',
  'no_break_off',
  'bridge_wrecked',
  'breaking_off',
] as const;
export type OrderError = (typeof ORDER_ERRORS)[number];
export type OrderErrorKey = `shipbattle.error.${OrderError}`;
