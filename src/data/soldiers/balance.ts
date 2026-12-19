/**
 * Soldiers: readiness, ranks, training, squads and the military rooms (bible: "Military structure, classes and
 * customization", Room catalog, M4 numbers: Soldiers). The rules in `shared/soldiers` read every number from here.
 * Minutes are whole server minutes.
 */
import type { PerTier } from '../../shared/colony/types';

/** Fatigue after a mission: half the time on target, kept between these (minutes). */
export const FATIGUE_FACTOR = 0.5;
export const FATIGUE_MIN = 30;
export const FATIGUE_MAX = 120;
/** The Barracks speeds recovery by these shares by tier (so a tier 3 Barracks recovers twice as fast). */
export const BARRACKS_RECOVERY: PerTier = [0.25, 0.5, 1];
/** The Barracks raises the roster cap from `ROSTER_MAX` by this much by tier. */
export const BARRACKS_ROSTER: PerTier = [8, 16, 24];

/** The Training Range gives this much XP an hour to each trainee, by tier, and holds this many trainees per cell. */
export const TRAINING_XP_PER_HOUR: PerTier = [10, 20, 30];
export const TRAINEES_PER_CELL = 2;
/** Training never takes a soldier past this rank (it stops at Sergeant's XP). */
export const TRAINING_MAX_RANK = 'sergeant' as const;

/** Respec: 50 Data per rank level, and the soldier is off the roster for 12 hours. */
export const RESPEC_DATA_PER_LEVEL = 50;
export const RESPEC_MINUTES = 12 * 60;

/** Squads in the field: the Bridge's tier (1 / 2 / 3), one more with a Captain on the roster, at most 4. */
export const BRIDGE_SQUADS: PerTier = [1, 2, 3];
export const CAPTAIN_SQUAD_BONUS = 1;
export const MAX_SQUADS = 4;

/** Squad presets: how many a colony keeps. */
export const PRESET_SLOTS = 3;

/** From this act a squad needs a leader of at least this rank level (Corporal). */
export const LEADER_FROM_ACT = 2;
export const LEADER_RANK_LEVEL = 3;

/** Mission XP the bible adds to the table in `data/missions/balance.ts`: Rescue 40 and Sabotage 60 (M4e's missions); Defense is 50 in `data/aegis/balance.ts`. */
export const RESCUE_XP = 40;
export const SABOTAGE_XP = 60;
/** Answering a boarding party gives each crew member or soldier who fought this much. */
export const BOARDING_XP = 10;

/** Forward Recon (a Pathfinder Scout in the squad): the success points Auto gains. */
export const FORWARD_RECON_AUTO_POINTS = 5;

/** Fixed rooms (the Bridge, the Shuttle Bay, the Cryo Bay) are upgraded on their sheets: tier 2 and tier 3. */
export const FIXED_UPGRADE_ALLOYS: readonly [number, number] = [500, 1500];
export const FIXED_TIER3_SALVAGE = 20;
export const FIXED_UPGRADE_MINUTES: readonly [number, number] = [120, 8 * 60];
export type HullRoomId = 'shuttle_bay' | 'cryo_bay';
export const HULL_ROOMS: readonly HullRoomId[] = ['shuttle_bay', 'cryo_bay'];

/** Crafting queues a Fabricator or Foundry runs at once, by tier (1 / 2 / 3). */
export const CRAFT_QUEUES: PerTier = [1, 2, 3];
/** Items waiting in a room's queue besides those being made. */
export const CRAFT_WAITING = 4;
/** The most of one item and mark the shared armory holds. */
export const ARMORY_STACK_MAX = 20;
/** The Armory's tier needed to craft Mk II (1) and Mk III (2). */
export const MK2_ARMORY_TIER = 1;
export const MK3_ARMORY_TIER = 2;
/** The Foundry turns salvage into Alloys: 1 S makes 5 A. */
export const SALVAGE_TO_ALLOYS = 5;
