import type { ClassId, RankId } from '../../shared/types';
import type {
  Doctrine,
  FeatureId,
  IntelLevel,
  MissionKind,
  MissionOutcome,
  StockId,
  TerrainId,
} from '../../shared/colony/types';

/**
 * Mission and squad balance (bible: "Military structure, classes and customization", "Squad deployment and
 * mission resolution", "Auto-resolve and manual play"; slice M3c part 1). The mission rules read every number
 * from here. Minutes are whole server minutes.
 */

/** Rank ladder up to Captain (Major and above are story-only). Levels are the formula's 1 to 6. */
export const RANK_LEVEL: Readonly<Record<RankId, number>> = {
  recruit: 1,
  private: 2,
  corporal: 3,
  sergeant: 4,
  lieutenant: 5,
  captain: 6,
  major: 7,
};
/** Total XP a soldier needs for each rank a mission can earn (Recruit is 0). First pass; the bible gives no XP table. */
export const RANK_XP: readonly (readonly [RankId, number])[] = [
  ['recruit', 0],
  ['private', 100],
  ['corporal', 250],
  ['sergeant', 500],
  ['lieutenant', 900],
  ['captain', 1500],
];

/** Soldier strength = class base + 10 x rank level + 8 x weapon mark + 8 x armor mark; wounded counts half. */
export const CLASS_BASE: Readonly<Record<ClassId, number>> = {
  rifleman: 20,
  marksman: 20,
  heavy: 24,
  engineer: 16,
  medic: 16,
  scout: 18,
};
export const STRENGTH_PER_RANK_LEVEL = 10;
export const STRENGTH_PER_WEAPON_MARK = 8;
export const STRENGTH_PER_ARMOR_MARK = 8;
export const WOUNDED_STRENGTH_FACTOR = 0.5;
/** A new soldier's gear: no gear system exists yet, so every soldier carries mark 1. */
export const START_WEAPON_MARK = 1;
export const START_ARMOR_MARK = 1;

/** Support units (bible: drone or turret kit 10, Mule 20, Bulldog 30, Walker suit 35, Ironclad 50). */
export const SUPPORT_STRENGTH: Readonly<Record<string, number>> = {
  drone: 10,
  turret_kit: 10,
  mule: 20,
  bulldog: 30,
  walker_suit: 35,
  ironclad: 50,
};

/** Roster and squads. Barracks upgrades (later) raise the roster; Bridge upgrades raise the squads. */
export const ROSTER_MAX = 8;
export const MIN_SQUAD = 4;
export const MAX_SQUAD = 5;
export const MAX_ACTIVE_MISSIONS = 1;

/** Travel. Minutes to cross one hex by terrain; a Road on the hex divides it by `ROAD_SPEEDUP` (rounded up). */
export const TERRAIN_TRAVEL_MINUTES: Readonly<Record<TerrainId, number>> = {
  flats: 8,
  coast: 10,
  forest: 14,
  canyon: 12,
  glass: 10,
  ash: 10,
  mountains: 22,
};
export const ROAD_SPEEDUP = 2;
/**
 * The dropship leg between the Ember and the ground, each way. A Landing Pad on the departure settlement's land
 * halves it (bible: "squad travel from the ship -50% to this region"). With no settlement the squad flies down on
 * the next shuttle run and lands on the landing hex.
 */
export const DESCENT_MINUTES = 30;
export const DESCENT_PAD_FACTOR = 0.5;

/** How long each mission takes on the ground (bible: Scout 5-30 min, Gather 30 min-4 h, Capture 1-4 h, Assault 2-6 h). */
export const MISSION_MINUTES: Readonly<Record<MissionKind, number>> = {
  scout: 15,
  gather: 90,
  capture: 120,
  assault: 240,
  // M4e: a Sabotage takes 1 to 3 hours on Auto (the bible's range; 2 hours between).
  sabotage: 120,
  // M4j: a Kindling recovery takes 1 to 2 hours (the bible's range, 90 minutes between), a pod pickup 30 minutes.
  recovery: 90,
  pickup: 30,
};

/** Doctrines. Silent and Overwhelming force arrive with the Signal in Act II. */
export interface DoctrineDef {
  /** Added to the success chance, in points. */
  chance: number;
  loot: number;
  duration: number;
}
export const DOCTRINES: Readonly<Record<Doctrine, DoctrineDef>> = {
  cautious: { chance: 10, loot: 0.75, duration: 1.5 },
  standard: { chance: 0, loot: 1, duration: 1 },
  aggressive: { chance: -5, loot: 1.25, duration: 0.75 },
  // Act II (M4d): Silent adds no Signature spike but may be noticed on landing (then it is Standard); Overwhelming force
  // is +15% to succeed and makes three times the spike.
  silent: { chance: 0, loot: 1, duration: 1 },
  overwhelming: { chance: 15, loot: 1, duration: 1 },
};
/** The doctrines the player may choose from Act I, and the two that arrive with the Signal. */
export const SIGNAL_DOCTRINES: readonly Doctrine[] = ['silent', 'overwhelming'];

/** Intel (bible: None +0, Partial +10, Full +20 success points). Full intel lasts 24 hours after a scouting. */
export const INTEL_BONUS: Readonly<Record<IntelLevel, number>> = { none: 0, partial: 10, full: 20 };
export const INTEL_FULL_MINUTES = 24 * 60;

/** Success chance (percent): 50 + 100 x (margin - 1) + modifiers, clamped. */
export const CHANCE_BASE = 50;
export const CHANCE_PER_MARGIN = 100;
export const CHANCE_MIN = 5;
export const CHANCE_MAX = 95;
/** Story missions never go better than this on Auto (the boss: lower still), so the story is played, not rolled past. */
export const STORY_CHANCE_MAX = 75;
export const STORY_BOSS_CHANCE_MAX = 50;
/**
 * Aegis Alert: minus this many points per tier above 1. The Alert is built in M3d; until then the tier is the
 * Act I start (`ALERT_TIER_PLACEHOLDER`), read through `alertTier` in shared/missions/alert.ts (the hook).
 */
export const ALERT_PENALTY_PER_TIER = 5;
export const ALERT_TIER_PLACEHOLDER = 1;

/** The roll lands this far under the chance for each success grade, or this far over for a partial success. */
export const CLEAN_MARGIN = 40;
export const SUCCESS_MARGIN = 20;
export const PARTIAL_OVER = 15;

/** Each soldier's chance (percent) of being injured or killed, by outcome. */
export const CASUALTIES: Readonly<Record<MissionOutcome, { injury: number; death: number }>> = {
  clean: { injury: 0, death: 0 },
  success: { injury: 15, death: 0 },
  hard: { injury: 35, death: 5 },
  partial: { injury: 40, death: 5 },
  failure: { injury: 50, death: 12 },
};
/** A Medic in the squad halves the death chance; each armor mark lowers it by this many more points. */
export const MEDIC_DEATH_FACTOR = 0.5;
export const ARMOR_DEATH_POINTS = 1;
/**
 * Auto-resolve deaths are for a player who is online (bible: "nobody dies to something they could not answer").
 * The simulation does not model "online" (it runs the same offline or on), so it never kills: a soldier who
 * would have died is injured instead. The draws are the same either way, so the rolls never change.
 */
export const AUTO_RESOLVE_DEATHS = false;
/** Recovery from a wound, from the minute the squad is back. The Medbay is not in the room catalog yet, so this is a plain timer. */
export const WOUND_RECOVERY_MINUTES = 120;

/** Rewards. */
export const AUTO_LOOT_FACTOR = 0.9;
export const AUTO_XP_FACTOR = 0.8;
export const PARTIAL_LOOT_FACTOR = 0.5;
export const PARTIAL_XP_FACTOR = 0.5;
export const FAILURE_XP_FACTOR = 0.25;
/** Precursor salvage (M4a) rides with the loot: Gather 5, Capture 15, Assault 20 (Sabotage 25 in M4e), a boss 60. */
export const LOOT: Readonly<Record<MissionKind, Partial<Record<StockId, number>>>> = {
  scout: { data: 15 },
  gather: { alloys: 80, rations: 60, salvage: 5 },
  capture: { alloys: 100, data: 40, salvage: 15 },
  assault: { alloys: 200, data: 50, salvage: 20 },
  // M4e: a Sabotage pays 100 Alloys and 25 Precursor salvage.
  sabotage: { alloys: 100, salvage: 25 },
  // A Kindling recovery's goods come from the wreck (its hull, black box and load; see shared/kindlings), a pickup's from the pods.
  recovery: {},
  pickup: {},
};
export const BOSS_SALVAGE = 60;
/** Extra Data when a Ruin is captured (its one-time lore file). */
export const RUIN_CAPTURE_DATA = 60;
/** Mission XP (bible: Scout 20, Gather 25, Kindling recovery 40, Capture 60, Assault 100), plus `KILL_XP` per kill on a hand-played battle. */
export const MISSION_XP: Readonly<Record<MissionKind, number>> = {
  scout: 20,
  gather: 25,
  capture: 60,
  assault: 100,
  // M4e: a Sabotage is worth 80 XP (between a Capture and an Assault).
  sabotage: 60,
  // M4j: the old Rescue's 40 becomes the Kindling recovery's; a pod pickup is a short errand.
  recovery: 40,
  pickup: 10,
};
export const KILL_XP = 10;

/** Scouting reveals the hexes within this distance of the target (half-way: 1). */
export const SCOUT_REVEAL_RADIUS = 2;
export const SCOUT_PARTIAL_REVEAL_RADIUS = 1;

/**
 * A hand-played mission waits at contact this long for `openBattle`; then it is fought on Cautious as if it had been
 * an auto mission (it works for `TIMEOUT_DURATION_FACTOR` x the kind's minutes from contact, so it is never faster).
 */
export const MANUAL_WAIT_MINUTES = 60;
export const TIMEOUT_DURATION_FACTOR = 1.5;
/** A battle report is accepted only this long after `openBattle` (a real battle takes longer than a click). */
export const MIN_BATTLE_MINUTES = 5;
/** An opened battle left unreported this long auto-resolves on Cautious (no deaths). */
export const BATTLE_MAX_MINUTES = 24 * 60;
/** Hand-played battle map, in tiles (bible: about 56 by 56 and up). */
export const BATTLE_MAP_SIZE = 56;

/** Targets. Capture takes these Aegis nodes (and Ruins); Assault clears these structures; Sabotage destroys these. */
export const CAPTURE_FEATURES: readonly FeatureId[] = [
  'relay',
  'dampener',
  'vault',
  'uplink',
  'ruin',
];
export const ASSAULT_FEATURES: readonly FeatureId[] = ['stronghold'];
/** Sabotage destroys a Foundry or a pylon (a Castellan from Act III); an Assault clears a stronghold. */
export const SABOTAGE_FEATURES: readonly FeatureId[] = ['foundry', 'pylon'];

/**
 * The longest action log the server replays for a hand-played result (a long battle is about 600 actions, 30 KB), and
 * the most actions it replays in one request: an edge function has about 2 s of CPU, and a replay costs under 1 ms an
 * action.
 */
export const MAX_LOG_ACTIONS = 1_500;
export const MAX_LOG_BYTES = 100_000;
export const MAX_REPLAY_ACTIONS = 1_800;
/**
 * The time one request may spend replaying, whatever the actions cost. Past it the reports left are taken as unproven:
 * a request killed for its CPU would be sent again for ever, and the player's save would never sync.
 */
export const MAX_REPLAY_MS = 900;

/**
 * Hand-played battles (bible: "The field a squad meets"): the share of the garrison's strength that is on the map when
 * the player takes command; the rest is away. Auto-resolve's formula counts the whole garrison and is not changed by it.
 * Calls have garrisons of their own and the Plough and the Long Convoy are set pieces: none of them is cut.
 */
export const HAND_FIELD: Readonly<Record<MissionKind | 'defense' | 'story' | 'boss', number>> = {
  scout: 0.72,
  gather: 0.45,
  capture: 0.36,
  assault: 0.225,
  sabotage: 0.315,
  recovery: 1,
  pickup: 1,
  defense: 0.75,
  /** A story mission's own share, whatever its kind: its garrison is smaller than a hex's, and it must stay a set piece. */
  story: 0.65,
  /** Kel-Vas's site: the share of the escort. The boss is never taken off the field. */
  boss: 0.35,
};
/** Act I's squads are greener against smaller garrisons: where one share cannot serve both acts, Act I has its own. */
export const HAND_FIELD_ACT_ONE: Partial<typeof HAND_FIELD> = {
  gather: 0.55,
  // Act I's counterattack is small: any cut leaves it won nine times in ten.
  defense: 1,
};
/**
 * An Elite presence's Castellan is always met. This much of its value comes out of the share of the rest (which is never
 * cut below `floor` of the plain share), and by hand it hits no harder than a Sentinel (its own 6 to 9 is more than a
 * squad of five survives): the fight stays a harder one than a plain draw, not another fight altogether.
 */
export const HAND_FIELD_ELITE: {
  counted: number;
  floor: number;
  damage: readonly [number, number];
} = { counted: 1, floor: 0.4, damage: [3, 5] };
/** Scouting helps a hand-played mission: what is left of the share at this intel. */
export const HAND_FIELD_INTEL: Readonly<Record<IntelLevel, number>> = {
  none: 1,
  partial: 0.9,
  full: 0.8,
};

/**
 * Kel-Vas as a squad under command fights him (the codex's and the engine's own numbers are 4 to 6 damage and 6 Motes).
 * Auto-resolve weighs him by his value alone, so neither figure is in its odds.
 */
export const KEL_VAS_HAND: { damage: readonly [number, number]; motes: number } = {
  damage: [2, 4],
  motes: 4,
};
