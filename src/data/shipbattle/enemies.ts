/**
 * The hostile ships (bible: M4k part 2 and 3). Each is data: hull, rooms in a line (the Dawnbreaker's line runs along
 * it), weapons, a repair party and a few behaviours. Times are ticks, integrity is in tenths.
 */
import type { EnemyId, EnemyRoomKind, PowerSystem } from '../../shared/shipbattle/types';

export interface EnemyWeaponDef {
  id: string;
  /** A deck shot (Flak stops it) or a missile (Point Defense may). */
  kind: 'deck' | 'missile';
  /** The room it fires from: wrecked, it neither charges nor fires. */
  from: EnemyRoomKind;
  charge: number;
  /** The warning: ticks between firing and landing. */
  flight: number;
  hull: number;
  room: number;
  harm: number;
  firePercent: number;
  breachPercent: number;
}

export interface EnemyDef {
  id: EnemyId;
  nameKey: string;
  hull: number;
  evasion: number;
  /** Screen layers (each stops one deck shot) and the ticks one takes to come back. */
  screen: number;
  screenRebuild: number;
  /** Percent chance to shoot down an incoming missile. */
  pointDefense: number;
  rooms: readonly EnemyRoomKind[];
  weapons: readonly EnemyWeaponDef[];
  /** Integrity a tick the repair party gives back, and the ticks it takes to reach another room. */
  repair: number;
  repairTravel: number;
  behaviours: {
    /** Below this percent of hull it goes for the Bridge and Reactor. */
    retargetBelow?: number;
    /** Below this percent of hull it runs one screen layer more. */
    screenSurgeBelow?: number;
    /** A boarding pod every so often, from the bays. */
    boarders?: { first: number; every: number; flight: number };
  };
  /** Jump drive points to spool (the escape, or the end of a long fight). */
  jump: number;
  /** Does outlasting it count as a win? */
  survive: boolean;
  canBreakOff: boolean;
  salvage: number;
  /** The Ember opens with this share of her hull, in percent. */
  emberHull: number;
  /** A story fight: the Ember's rooms are left at least this whole, and her hull cannot fall below this. */
  keepRoomsAt: number;
  hullFloor: number;
  /** The fixed end of the ambush. */
  script?: {
    /** The wing is launched by itself at this tick if the player has not. */
    launchAt: number;
    /** Each tick the swarm wears the wing: this much, and this much more while the bays work. */
    wear: number;
    wearBays: number;
    /** The wear that costs a craft. */
    craftWear: number;
    /** The Dawnbreaker fires by itself when this few craft are left and it has not. */
    fireAtCraft: number;
    /** The wing breaks at this many; the lances follow after `warning` ticks. */
    breakAtCraft: number;
    warning: number;
    /** The wing breaks by this tick whatever is left. */
    breakBy: number;
  };
  /** Percent of the Ember's room damage this hull takes. */
  roomDamage: number;
  /** How the fight opens, where it is not the ordinary way. */
  opening?: {
    /** Pips at the start, filled in this order up to these (the rest wait for the player). */
    power?: readonly (readonly [PowerSystem, number])[];
    /** Only this many are on the Bridge; the others posted there are still in Quarters. */
    bridgeHands?: number;
    /** The Reactor starts at this integrity. */
    reactor?: number;
    /** The enemy arrives with its weapons this charged, in percent: the first shot is not long coming. */
    enemyCharged?: number;
    /** The Dawnbreaker starts this charged, in percent. */
    dawnCharged?: number;
  };
  /** Kindling craft the Ember has in this fight. */
  wing: number;
  wingLossEvery: number;
}

const ORDINARY_ROOMS: readonly EnemyRoomKind[] = ['screen', 'guns', 'core', 'drive', 'bays'];

export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  // The escape: hold until the jump drive spools. Sinking it takes a good ship and a good captain.
  pale_cutter: {
    id: 'pale_cutter',
    nameKey: 'shipbattle.enemy.pale_cutter',
    hull: 66,
    evasion: 20,
    screen: 1,
    screenRebuild: 200,
    pointDefense: 25,
    rooms: ORDINARY_ROOMS,
    weapons: [
      { id: 'shard_fore', kind: 'deck', from: 'guns', charge: 169, flight: 40, hull: 1, room: 220, harm: 110, firePercent: 22, breachPercent: 10 },
      { id: 'shard_aft', kind: 'deck', from: 'guns', charge: 221, flight: 40, hull: 1, room: 220, harm: 110, firePercent: 22, breachPercent: 10 },
      { id: 'cold_spine', kind: 'missile', from: 'bays', charge: 378, flight: 55, hull: 1, room: 320, harm: 200, firePercent: 20, breachPercent: 40 },
    ],
    repair: 2,
    repairTravel: 30,
    behaviours: { retargetBelow: 60, screenSurgeBelow: 70 },
    jump: 18500,
    survive: true,
    canBreakOff: false,
    salvage: 0,
    emberHull: 50,
    keepRoomsAt: 400,
    hullFloor: 2,
    roomDamage: 150,
    opening: { power: [['flak', 2], ['guns', 1], ['engines', 1]], bridgeHands: 1, reactor: 700, enemyCharged: 50 },
    wing: 0,
    wingLossEvery: 0,
  },
  // The ambush over Eden: the wing breaks and three lances follow, whatever the player does.
  aegis_vigil: {
    id: 'aegis_vigil',
    nameKey: 'shipbattle.enemy.aegis_vigil',
    hull: 60,
    evasion: 0,
    screen: 1,
    screenRebuild: 180,
    pointDefense: 30,
    rooms: ORDINARY_ROOMS,
    weapons: [
      { id: 'swarm_left', kind: 'deck', from: 'bays', charge: 50, flight: 35, hull: 1, room: 180, harm: 90, firePercent: 18, breachPercent: 8 },
      { id: 'swarm_right', kind: 'deck', from: 'bays', charge: 66, flight: 35, hull: 1, room: 180, harm: 90, firePercent: 18, breachPercent: 8 },
      { id: 'vigil_gun', kind: 'deck', from: 'guns', charge: 99, flight: 45, hull: 1, room: 260, harm: 130, firePercent: 25, breachPercent: 15 },
    ],
    repair: 6,
    repairTravel: 20,
    behaviours: {},
    jump: 1_000_000,
    survive: false,
    canBreakOff: false,
    salvage: 0,
    emberHull: 100,
    keepRoomsAt: 400,
    hullFloor: 4,
    script: { launchAt: 450, wear: 6, wearBays: 4, craftWear: 750, fireAtCraft: 6, breakAtCraft: 2, warning: 60, breakBy: 1900 },
    roomDamage: 100,
    opening: { power: [['flak', 2], ['guns', 1], ['engines', 1]], dawnCharged: 50 },
    wing: 16,
    wingLossEvery: 0,
  },
  // An ordinary raider: the general case.
  aegis_harrier: {
    id: 'aegis_harrier',
    nameKey: 'shipbattle.enemy.aegis_harrier',
    hull: 54,
    evasion: 12,
    screen: 2,
    screenRebuild: 320,
    pointDefense: 20,
    rooms: ORDINARY_ROOMS,
    weapons: [
      { id: 'pulse_left', kind: 'deck', from: 'guns', charge: 72, flight: 35, hull: 2, room: 240, harm: 120, firePercent: 24, breachPercent: 10 },
      { id: 'pulse_right', kind: 'deck', from: 'guns', charge: 98, flight: 35, hull: 2, room: 240, harm: 120, firePercent: 24, breachPercent: 10 },
      { id: 'harrier_dart', kind: 'missile', from: 'bays', charge: 157, flight: 50, hull: 4, room: 360, harm: 220, firePercent: 40, breachPercent: 25 },
    ],
    repair: 3,
    repairTravel: 40,
    behaviours: {
      retargetBelow: 50,
      screenSurgeBelow: 45,
      boarders: { first: 500, every: 700, flight: 70 },
    },
    jump: 40000,
    survive: false,
    canBreakOff: true,
    salvage: 15,
    emberHull: 100,
    keepRoomsAt: 0,
    hullFloor: 0,
    roomDamage: 100,
    wing: 0,
    wingLossEvery: 250,
  },
}; // prettier-ignore
