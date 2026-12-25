import type { RunOrder, ShuttleUpgradeId } from '../../shared/colony/types';

/**
 * Shuttle interception balance (bible: "The shuttle run": interception, run orders, outcomes, transport upgrades).
 */

/** Base chance by Alert tier 1 to 5. */
export const INTERCEPT_BASE: readonly number[] = [5, 10, 15, 20, 25];
export const INTERCEPT_VIGIL = 15; // landing region under an active Vigil
export const INTERCEPT_PASSENGERS = 5; // the run carries colonists or a settler team
export const INTERCEPT_DARK = -10; // the Ember runs dark (Act III)
export const INTERCEPT_CHAFF_AFTER = 5; // the run after a Chaff screen
export const INTERCEPT_MIN = 2;
export const INTERCEPT_MAX = 60;

/** Run orders: the chance change, the Alloys paid at takeoff and the effect on the next run. */
export interface RunOrderDef {
  chance: number;
  cost: number;
}
export const RUN_ORDERS: Readonly<Record<RunOrder, RunOrderDef>> = {
  standard: { chance: 0, cost: 0 },
  burn: { chance: -5, cost: 30 },
  chaff: { chance: -10, cost: 20 },
  // Covering fire (M4c): free, but needs a staffed Point Defense room, which then stops nothing for 30 minutes.
  covering: { chance: -8, cost: 0 },
};

/** What an interception does: the odds of Evaded, Damaged and Shot down (the rest). */
export const OUTCOME_EVADED = 0.4;
export const OUTCOME_DAMAGED = 0.45;
/** A damaged run loses between these shares of its cargo and its next run is this many minutes late. */
export const DAMAGE_CARGO_MIN = 0.25;
export const DAMAGE_CARGO_MAX = 0.5;
export const REPAIR_MINUTES = 60;
/** A new shuttle after a shot down: Alloys, and the build time before it can fly. */
export const REBUILD_ALLOYS = 300;
export const REBUILD_MINUTES = 6 * 60;
/** The slow way, offered while Alloys are under `REBUILD_ALLOYS`: strip the wreck for parts. */
export const SALVAGE_REBUILD_ALLOYS = 100;
export const SALVAGE_REBUILD_MINUTES = 12 * 60;
/** Online, a colonist aboard a shot-down shuttle also has this chance (percent) to die. Offline: injury only. */
export const SHOT_DOWN_DEATH_PERCENT = 10;
/** Hurt passengers are off the crew lists for this long (the Medbay arrives with the vault incidents). */
export const INJURY_MINUTES = 120;

export interface ShuttleUpgradeDef {
  id: ShuttleUpgradeId;
  nameKey: string;
  descKey: string;
  /** Alloys. */
  cost: number;
  /** Precursor salvage on top (none can be paid before nodes make it). */
  salvage?: number;
  /** Interception chance change, in points. */
  chance?: number;
  /** Steps the rolled outcome moves toward Evaded. */
  steps?: number;
  /** A Shot down becomes Damaged (once per run). */
  armor?: boolean;
  /** A Damaged run keeps all its cargo. */
  keepsCargo?: boolean;
  /** Where it comes from: 'start', 'act1' or research (not in M3: locked). */
  unlock: 'start' | 'act1' | 'research';
}

export const SHUTTLE_UPGRADES: readonly ShuttleUpgradeDef[] = [
  {
    id: 'armor_plating',
    nameKey: 'eden.upgrade.armor_plating',
    descKey: 'eden.upgrade.armor_plating.desc',
    cost: 200,
    armor: true,
    unlock: 'start',
  },
  {
    id: 'countermeasure_pods',
    nameKey: 'eden.upgrade.countermeasure_pods',
    descKey: 'eden.upgrade.countermeasure_pods.desc',
    cost: 250,
    chance: -5,
    steps: 1,
    unlock: 'act1',
  },
  {
    id: 'tail_turret',
    nameKey: 'eden.upgrade.tail_turret',
    descKey: 'eden.upgrade.tail_turret.desc',
    cost: 400,
    steps: 1,
    unlock: 'research',
  },
  {
    id: 'escort_drone',
    nameKey: 'eden.upgrade.escort_drone',
    descKey: 'eden.upgrade.escort_drone.desc',
    cost: 300,
    salvage: 20,
    chance: -5,
    keepsCargo: true,
    unlock: 'research',
  },
  {
    id: 'baffled_hull',
    nameKey: 'eden.upgrade.baffled_hull',
    descKey: 'eden.upgrade.baffled_hull.desc',
    cost: 500,
    salvage: 30,
    chance: -10,
    unlock: 'research',
  },
  // M4f: a second hull on the same schedule, 90 minutes apart; it rolls, breaks and is rebuilt on its own.
  {
    id: 'second_shuttle',
    nameKey: 'eden.upgrade.second_shuttle',
    descKey: 'eden.upgrade.second_shuttle.desc',
    cost: 600,
    unlock: 'research',
  },
];

export const SHUTTLE_UPGRADE_IDS: readonly ShuttleUpgradeId[] = SHUTTLE_UPGRADES.map((u) => u.id);

export function getUpgradeDef(id: ShuttleUpgradeId): ShuttleUpgradeDef {
  const def = SHUTTLE_UPGRADES.find((u) => u.id === id);
  if (!def) throw new Error(`unknown shuttle upgrade ${id}`);
  return def;
}
