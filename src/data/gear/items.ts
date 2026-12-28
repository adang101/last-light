import type { ClassId } from '../../shared/types';
import type { WeaponDef } from '../../shared/types';
import { WEAPONS } from '../weapons';

/**
 * Gear (bible: "Weapons, armor, gadgets, vehicles and crafting", M4 numbers: Soldiers). Gear is crafted, never rolled:
 * weapons and armor in three marks, gadgets, utility items and attachments in one, and the support units the Hangar
 * will carry. Everything sits in one shared armory (a count per item and mark); a soldier carries what they are given
 * and a mark feeds the mission formula. Text: `gear.<id>.name` and `.desc`.
 */

export type GearKind =
  'weapon' | 'armor' | 'gadget' | 'utility' | 'attachment' | 'support' | 'craft';

/** Which crafting room makes it: weapons, gadgets, drones and turret kits at the Fabricator, armor at the Foundry. */
export type CraftRoom = 'fabricator' | 'foundry';

export interface GearDef {
  id: string;
  kind: GearKind;
  nameKey: string;
  descKey: string;
  /** Marks it comes in: 3 for weapons and armor, otherwise 1. */
  marks: 1 | 3;
  /** Classes that can carry it (`any`: all six). */
  classes: readonly ClassId[] | 'any';
  /** A weapon only a branch may carry (the SG-4 Breacher, the RL-3 Hammer). */
  branch?: string;
  room: CraftRoom;
  /** The slice that gives it a battle effect; until then it cannot be crafted (`craftRefusal`). */
  later?: string;
}

const ALL = 'any' as const;

const weapon = (id: string, branch?: string): GearDef => {
  const w = WEAPONS.find((x) => x.id === id) as WeaponDef;
  return {
    id,
    kind: 'weapon',
    nameKey: w.nameKey,
    descKey: w.notesKey,
    marks: 3,
    classes: w.classes,
    room: 'fabricator',
    ...(branch ? { branch } : {}),
  };
};

const armor = (id: 'light' | 'medium' | 'heavy', classes: readonly ClassId[]): GearDef => ({
  id,
  kind: 'armor',
  nameKey: `armor.${id}.name`,
  descKey: `armor.${id}.name`,
  marks: 3,
  classes,
  room: 'foundry',
});

const small = (
  id: string,
  kind: GearKind,
  room: CraftRoom = 'fabricator',
  later?: string,
): GearDef => ({
  id,
  kind,
  nameKey: `gear.${id}.name`,
  descKey: `gear.${id}.desc`,
  marks: 1,
  classes: ALL,
  room,
  ...(later ? { later } : {}),
});

/**
 * Gadgets and the two utility items that act as abilities have no battle effect yet (the bible gives them to the
 * ground war's slice, M4e, with the support units), so the Fabricator does not make them until then.
 */
const NO_EFFECT_YET = 'M4e';

export const GEAR: readonly GearDef[] = [
  weapon('cr7'),
  weapon('br9'),
  weapon('smg12'),
  weapon('sg4', 'breacher'),
  weapon('dmr11'),
  weapon('am50'),
  weapon('hmg6'),
  weapon('rl3', 'demolisher'),
  armor('light', ['scout', 'medic']),
  armor('medium', ['rifleman', 'marksman', 'engineer']),
  armor('heavy', ['heavy']),
  ...[
    'frag_grenade',
    'emp_grenade',
    'smoke_grenade',
    'flashbang',
    'medkit',
    'combat_stim',
    'drop_wall',
    'shield_dome',
    'grapple_line',
    'pulse_sensor',
    'repulsor',
    'thruster_pack',
  ].map((id) => small(id, 'gadget', 'fabricator', NO_EFFECT_YET)),
  small('ammo_pouch', 'utility'),
  small('plating', 'utility'),
  small('trauma_kit', 'utility', 'fabricator', NO_EFFECT_YET),
  small('comms_unit', 'utility', 'fabricator', NO_EFFECT_YET),
  ...['scope', 'extended_mag', 'stock', 'laser_sight', 'suppressor'].map((id) =>
    small(id, 'attachment'),
  ),
  // M4e: the support units. The drone and the turret kit come from the Fabricator, the Mule and the Bulldog from the
  // Fabricator once a Hangar stands; all four are held (and repaired) by the Hangar.
  small('recon_drone', 'support'),
  small('turret_kit', 'support'),
  small('mule', 'support'),
  small('bulldog', 'support'),
  // K8: built at the Fabricator, but they go to a Hangar's berth, never to the armory
  small('flint', 'craft'),
  small('lantern', 'craft'),
];

export const getGear = (id: string): GearDef | undefined => GEAR.find((g) => g.id === id);

/** Armory stock and crafting queues name an item and its mark as `id@mark`. */
export const gearKey = (id: string, mark: number): string => `${id}@${mark}`;
export function parseGearKey(key: string): { id: string; mark: number } | null {
  const [id, m] = key.split('@');
  const mark = Number(m);
  if (!id || !Number.isInteger(mark) || mark < 1 || mark > 3) return null;
  const def = getGear(id);
  return def && mark <= def.marks ? { id, mark } : null;
}

/** What a mark costs to craft (bible: Mk I 100 A / 30 min; Mk II 300 A, 10 S, 2 h; Mk III 800 A, 40 S, 4 h). */
export interface CraftCost {
  alloys: number;
  salvage: number;
  minutes: number;
}
export const MARK_COST: Readonly<Record<1 | 2 | 3, CraftCost>> = {
  1: { alloys: 100, salvage: 0, minutes: 30 },
  2: { alloys: 300, salvage: 10, minutes: 120 },
  3: { alloys: 800, salvage: 40, minutes: 240 },
};
/** Gadgets and utility items: 50 A and 20 minutes. Attachments: 80 A and 30 minutes. Drones and turret kits: 150 A. */
export const SMALL_COST: Readonly<
  Record<'gadget' | 'utility' | 'attachment' | 'support' | 'craft', CraftCost>
> = {
  gadget: { alloys: 50, salvage: 0, minutes: 20 },
  utility: { alloys: 50, salvage: 0, minutes: 20 },
  attachment: { alloys: 80, salvage: 0, minutes: 30 },
  support: { alloys: 150, salvage: 0, minutes: 30 },
  // Flints and Lanterns have their own prices below.
  craft: { alloys: 300, salvage: 10, minutes: 120 },
};

/** The vehicles cost more than a drone or a kit (bible: the Mule and the Bulldog are the Hangar's own work). */
export const VEHICLE_COST: Readonly<Record<string, CraftCost>> = {
  mule: { alloys: 400, salvage: 0, minutes: 60 },
  bulldog: { alloys: 800, salvage: 20, minutes: 120 },
  flint: { alloys: 300, salvage: 10, minutes: 120 },
  lantern: { alloys: 500, salvage: 20, minutes: 180 },
};

export function craftCost(id: string, mark: number): CraftCost | null {
  const def = getGear(id);
  if (!def || mark < 1 || mark > def.marks) return null;
  const vehicle = VEHICLE_COST[id];
  if (vehicle) return vehicle;
  if (def.kind === 'weapon' || def.kind === 'armor') return MARK_COST[mark as 1 | 2 | 3];
  return SMALL_COST[def.kind];
}

/** The research node each mark above I needs: Ballistics for weapons, Body Armor for armor. */
export const MARK_RESEARCH: Readonly<Record<'weapon' | 'armor', readonly [string, string]>> = {
  weapon: ['ballistics_i', 'ballistics_ii'],
  armor: ['body_armor_i', 'body_armor_ii'],
};

/**
 * What a mark adds in battle, by mark (Mk I, II, III). Hand-played battles are tuned so gear helps without breaking the
 * bands (tests/battle/gearBalance.test.ts): a squad in all Mk II gear wins at most 65% (competent) and 15% (careless) of
 * M1 skirmishes, in all Mk III gear at most 80% and 30%. One point of HP or damage moves a 4 to 6 HP soldier's fight more than any aim bonus, so marks give aim and armor only, and armor
 * comes at Mk III. Retuned in the M4b review (measured with the six-class squads over seeds 1 to 48: none 39.6%, Mk II 52%,
 * Mk III 77% for the competent bot; careless 0% and 0%).
 */
export const WEAPON_MARK_DAMAGE: readonly [number, number, number] = [0, 0, 0];
export const WEAPON_MARK_AIM: readonly [number, number, number] = [0, 2, 4];
export const ARMOR_MARK_ARMOR: readonly [number, number, number] = [0, 0, 1];
export const ARMOR_MARK_HP: readonly [number, number, number] = [0, 0, 0];

/** Attachments (Armory, 1 to 3 slots): what each adds to a soldier in battle. */
export interface AttachmentEffect {
  aim?: number;
  crit?: number;
  ammo?: number;
  damage?: number;
}
export const ATTACHMENT_EFFECT: Readonly<Record<string, AttachmentEffect>> = {
  scope: { aim: 3 },
  extended_mag: { ammo: 1 },
  stock: { crit: 4 },
  laser_sight: { aim: 1, crit: 3 },
  suppressor: { damage: -1 },
};

/** Utility items: what each adds to a soldier in battle (Trauma kit and Comms unit act as abilities in a later slice). */
export interface UtilityEffect {
  ammo?: number;
  armor?: number;
  /** +Will to allies within 4 tiles. */
  commsWill?: number;
}
export const UTILITY_EFFECT: Readonly<Record<string, UtilityEffect>> = {
  ammo_pouch: { ammo: 1 },
  plating: { armor: 1 },
  trauma_kit: {},
  comms_unit: { commsWill: 5 },
};

/** The Armory's attachment slots by tier. */
export const ATTACHMENT_SLOTS: readonly [number, number, number] = [1, 2, 3];
