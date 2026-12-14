/** Shared, Phaser-free data and save types. Display text is always a string KEY (see src/i18n). */

export type StringKey = string;

export type ClassId = 'rifleman' | 'marksman' | 'heavy' | 'engineer' | 'medic' | 'scout';

export type RankId =
  'recruit' | 'private' | 'corporal' | 'sergeant' | 'lieutenant' | 'captain' | 'major';

export interface RankDef {
  id: RankId;
  nameKey: StringKey;
  roleKey: StringKey;
  unlocksKey: StringKey;
}

export interface BranchDef {
  id: string;
  nameKey: StringKey;
  descKey: StringKey;
}

export interface ClassDef {
  id: ClassId;
  nameKey: StringKey;
  roleKey: StringKey;
  /** Two specializations, chosen at Sergeant. */
  branches: [BranchDef, BranchDef];
  /** Default armor for the class. */
  armorId: ArmorId;
}

/** A soldier instance (player data; names are user-entered, not string keys). */
export interface Soldier {
  id: string;
  callsign: string;
  classId: ClassId;
  rank: RankId;
  xp: number;
  branchId?: string;
  traitKeys: StringKey[];
}

export type DamageType = 'kinetic' | 'energy' | 'explosive';
export type WeaponRange = 'short' | 'medium' | 'medium_long' | 'long' | 'very_long' | 'melee';
export type Range2 = readonly [min: number, max: number];

export interface WeaponDef {
  id: string;
  nameKey: StringKey;
  notesKey: StringKey;
  /** Classes that can carry it, or 'any'. Empty with `requires` set means a special program. */
  classes: readonly ClassId[] | 'any';
  /** Unlock condition not expressed by class: research, branch or elite program. */
  requires?: 'breacher' | 'salvage_research' | 'vanguard';
  damage: Range2;
  range: WeaponRange;
  /** Shots per mission; null = unlimited or not applicable (melee). */
  ammo: number | null;
  type: DamageType;
}

export type ArmorId = 'light' | 'medium' | 'heavy' | 'skyfall' | 'powered';

export interface ArmorDef {
  id: ArmorId;
  nameKey: StringKey;
  notesKey?: StringKey;
  classes: readonly (ClassId | 'skyfall' | 'vanguard')[];
  armor: number;
  mobility: number;
  hp: number;
}

/** `vael` is the Grid (the precursors' automated constructs); the id is kept from the first draft. */
export type Faction = 'vael' | 'harvester';
export type Act = 1 | 2 | 3 | 4 | 5;

export interface EnemyDef {
  id: string;
  faction: Faction;
  nameKey: StringKey;
  /** Grid tier 1-4; Harvester units have none. */
  tier?: 1 | 2 | 3 | 4;
  firstSeenAct: Act;
  /** null = not applicable or varies. */
  hp: number | null;
  shield: number | null;
  armor: number | null;
  attack: { nameKey: StringKey; damage: Range2 | null };
  behaviorKey: StringKey;
  counterKey: StringKey;
}

export interface BossDef {
  id: string;
  nameKey: StringKey;
  act: Act;
  mechanicKey: StringKey;
}

/** One of three campaign slots per account. `data` is opaque to the backend. */
export interface SaveGame {
  slot: number;
  version: number;
  /** Server time (ms since epoch) of the last write. */
  updatedAt: number;
  data: unknown;
}

export interface UserSession {
  userId: string;
  isGuest: boolean;
}
