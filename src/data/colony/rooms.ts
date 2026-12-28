/**
 * The room types (bible: "Building catalog" and "M2 plan: colony prototype"). Tier 3 (M4a) is the catalog's third
 * value and needs research (see `tier3Lock` in `shared/research/rules.ts`). Numbers are first-pass and tuned in M2.
 */
import type { RoomDef, RoomTypeId } from '../../shared/colony/types';
import { HANGAR_COLUMNS, HANGAR_DECKS } from './shipGrid';

const room = (def: Omit<RoomDef, 'nameKey' | 'descKey'>): RoomDef => ({
  ...def,
  nameKey: `room.${def.id}.name`,
  descKey: `room.${def.id}.desc`,
});

/** The cells a room is priced as (see `RoomDef.priced`). */
export const pricedCells = (def: RoomDef, cells: number): number => def.priced ?? cells;

/** Note: every `cost` here is per cell (a 2-cell Mess Hall costs 2 x 150 to build). */
export const ROOMS: readonly RoomDef[] = [
  // The Bridge takes two Command posts whatever its size (M3e): their Command skills are the Bridge bonus.
  room({
    id: 'command_bunker',
    skill: 'command',
    workersPerCell: 0,
    crewSlots: 2,
    minCells: 3,
    maxCells: 3,
    cost: 0,
    drawsPower: true,
    fixed: true,
  }),
  room({
    id: 'quarters',
    workersPerCell: 0,
    minCells: 1,
    maxCells: 3,
    cost: 100,
    bedsPerCell: [8, 12, 16],
    drawsPower: true,
  }),
  room({
    id: 'mess_hall',
    skill: 'command',
    workersPerCell: 2,
    minCells: 2,
    maxCells: 2,
    cost: 150,
    moraleBonus: [5, 10, 15],
    drawsPower: true,
    shutdownOrder: 3,
  }),
  room({
    id: 'reactor',
    skill: 'engineering',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 3,
    cost: 120,
    produces: { resource: 'power', perCellPerHour: [40, 90, 150] },
    drawsPower: false,
  }),
  room({
    id: 'hydroponics',
    skill: 'agriculture',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 3,
    cost: 100,
    produces: { resource: 'rations', perCellPerHour: [60, 140, 240] },
    drawsPower: true,
    shutdownOrder: 4,
  }),
  room({
    id: 'mine_shaft',
    skill: 'engineering',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 3,
    cost: 150,
    produces: { resource: 'alloys', perCellPerHour: [40, 100, 180] },
    drawsPower: true,
    shutdownOrder: 2,
  }),
  room({
    id: 'lab',
    skill: 'medicine',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 3,
    cost: 150,
    produces: { resource: 'data', perCellPerHour: [20, 45, 80] },
    drawsPower: true,
    shutdownOrder: 1,
  }),
  room({
    id: 'storage_depot',
    workersPerCell: 0,
    minCells: 1,
    maxCells: 1,
    cost: 80,
    storagePerCell: [500, 1200, 2500],
    drawsPower: false,
  }),
  // M3e: the rooms that answer incidents. The Medbay heals the injured (tier 1: 1 patient per cell; tier 2: 2, 25%
  // faster), the Shield Array holds charges that each block one Vigil lance, the Sensor Suite warns before a lance.
  // The last two stay locked until the campaign opens them (`vault.unlocks`, bible: Act I table).
  room({
    id: 'medbay',
    skill: 'medicine',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 3,
    cost: 200,
    drawsPower: true,
    shutdownOrder: 5,
  }),
  room({
    id: 'shield_array',
    skill: 'engineering',
    workersPerCell: 1,
    minCells: 2,
    maxCells: 2,
    cost: 150,
    drawsPower: true,
    shutdownOrder: 0,
    gate: 'shield_array',
  }),
  room({
    id: 'sensor_suite',
    skill: 'engineering',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 1,
    cost: 150,
    drawsPower: true,
    shutdownOrder: 0,
    gate: 'sensor_suite',
  }),
  // M4b: the military and craft rooms. None takes crew: they work whenever they are finished, powered and not
  // offline. Barracks: roster cap and fatigue recovery; Training Range: XP an hour; Armory: attachment slots and
  // Mk II / Mk III crafting; Fabricator: weapons, gadgets, drones and turret kits (1 / 2 / 3 queues); Foundry (the
  // catalog's armor workshop): armor, and 1 salvage into 5 Alloys.
  room({
    id: 'barracks',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 150,
    drawsPower: true,
    shutdownOrder: 6,
  }),
  room({
    id: 'training_range',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 200,
    drawsPower: true,
    shutdownOrder: 1,
  }),
  room({
    id: 'armory',
    skill: 'combat',
    workersPerCell: 1,
    minCells: 2,
    maxCells: 2,
    cost: 200,
    drawsPower: true,
    shutdownOrder: 4,
  }),
  room({
    id: 'fabricator',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 300,
    drawsPower: true,
    shutdownOrder: 2,
  }),
  room({
    id: 'foundry',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 250,
    drawsPower: true,
    shutdownOrder: 2,
  }),
  // M4c: Point Defense (hull ring; Combat crew stop boarding craft and give the shuttle Covering fire; it opens with
  // chapter 4) and the Chapel (holds the Memorial Wall; no crew).
  room({
    id: 'point_defense',
    skill: 'combat',
    workersPerCell: 2,
    minCells: 1,
    maxCells: 2,
    cost: 200,
    drawsPower: true,
    shutdownOrder: 0,
    gate: 'point_defense',
  }),
  room({
    id: 'chapel',
    workersPerCell: 0,
    minCells: 1,
    maxCells: 1,
    cost: 120,
    drawsPower: true,
    shutdownOrder: 7,
  }),
  // M4d: the Signal's rooms. The Dampener Core (Act II; Engineers on its two posts) takes Signature off the ship; the
  // Comms Array adds 2 unless it is set to tight-beam (its mid-mission events come with M4e).
  room({
    id: 'dampener_core',
    skill: 'engineering',
    workersPerCell: 1,
    minCells: 2,
    maxCells: 2,
    cost: 250,
    drawsPower: true,
    shutdownOrder: 3,
    gate: 'dampener_core',
  }),
  room({
    id: 'comms_array',
    workersPerCell: 0,
    minCells: 1,
    maxCells: 1,
    cost: 200,
    drawsPower: true,
    shutdownOrder: 6,
  }),
  // M4e: the ground war's rooms (Act II). The Drop Bay sits on the hull ring (Cinder drops 1 / 2 / 3 a day), the Weapons
  // Deck stores the Charge for orbital strikes while staffed, the Hangar holds the support units and repairs them.
  room({
    id: 'drop_bay',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 400,
    drawsPower: true,
    shutdownOrder: 5,
    gate: 'drop_bay',
    hullRing: true,
  }),
  room({
    id: 'weapons_deck',
    skill: 'combat',
    workersPerCell: 1,
    minCells: 2,
    maxCells: 2,
    cost: 300,
    drawsPower: true,
    shutdownOrder: 5,
    gate: 'weapons_deck',
  }),
  room({
    id: 'hangar',
    skill: 'engineering',
    workersPerCell: 0,
    minCells: HANGAR_COLUMNS,
    maxCells: HANGAR_COLUMNS,
    decks: HANGAR_DECKS,
    priced: 2, // one great space: it costs, builds, draws and is repaired as two cells, whatever its size
    cost: 350,
    drawsPower: true,
    shutdownOrder: 6,
    gate: 'hangar',
  }),
  // M4f: Act II's two rooms. The Rec Deck lifts morale on top of the Mess Hall (no crew; its tier 3 trauma treatment
  // waits for a trauma system). The Precursor Vault opens Precursor Engineering's tier 2 and now and then wakes something.
  room({
    id: 'rec_deck',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 250,
    moraleBonus: [5, 10, 15],
    drawsPower: true,
    shutdownOrder: 6,
    gate: 'rec_deck',
  }),
  room({
    id: 'precursor_vault',
    workersPerCell: 0,
    minCells: 2,
    maxCells: 2,
    cost: 400,
    salvage: 50,
    drawsPower: true,
    shutdownOrder: 5,
    gate: 'precursor_vault_room',
  }),
];

/** Crew places in a room of `cells` cells: the Bridge's fixed posts, else the workers per cell times the cells. */
export const slotsOf = (
  def: Pick<RoomDef, 'workersPerCell' | 'crewSlots'>,
  cells: number,
): number => def.crewSlots ?? def.workersPerCell * cells;

/** Does the room take crew at all? */
export const takesCrew = (def: Pick<RoomDef, 'workersPerCell' | 'crewSlots'>): boolean =>
  slotsOf(def, 1) > 0;

export function getRoomDef(id: RoomTypeId): RoomDef {
  const def = ROOMS.find((r) => r.id === id);
  if (!def) throw new Error(`unknown room type "${id}"`);
  return def;
}
