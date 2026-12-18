import type { FeatureId } from '../../shared/colony/types';

/**
 * Aegis balance (bible: "Footprint and the Aegis Alert", "Garrisons and the edge", Economy: Footprint). The Alert,
 * counterattack and garrison rules read every number from here so a balance change is one edit.
 */

/** Footprint (recomputed on every change). */
export const FOOTPRINT_SETTLEMENT = 6; // a settlement's centre and its ring
export const FOOTPRINT_HELD_HEX = 2; // other held hex (an improvement beyond a ring)
export const FOOTPRINT_NODE: Readonly<Partial<Record<FeatureId, number>>> = {
  relay: 3,
  dampener: 3,
  vault: 4,
  uplink: 5,
}; // a captured node counts instead of the held-hex 2; a Ruin counts nothing
export const FOOTPRINT_SOLDIERS_PER_POINT = 2; // +1 per 2 soldiers on the roster
export const FOOTPRINT_DESTROYED_FOUNDRY = 4; // the Aegis remembers
/** A held hex is part of a settlement's ring when it is this close to the centre. */
export const FOOTPRINT_RING_RADIUS = 1;

/** The Alert tiers: the lowest Footprint of each (tier 1 starts at 0). */
export const TIER_FROM: readonly number[] = [0, 20, 45, 80, 130];
export const TIER_NAME_KEYS: readonly string[] = [
  'aegis.tier.1',
  'aegis.tier.2',
  'aegis.tier.3',
  'aegis.tier.4',
  'aegis.tier.5',
];
/** The Alert can fall by at most one tier per this many minutes (two days). */
export const TIER_FALL_MINUTES = 2 * 24 * 60;

/** The highest tier each act allows (Act I 2, Act II 3, Act III 4, later acts 5). Pressure is Footprint beyond it. */
export const ACT_TIER_CAP: readonly number[] = [2, 3, 4, 5, 5];
/** Pressure: every this many points of Footprint above the cap's range adds one extra counterattack a day. */
export const PRESSURE_PER_EXTRA_ATTACK = 10;

/** Counterattack every (minutes) by tier 1 to 5: 24, 12, 8, 6 and 4 hours. */
export const CADENCE_MINUTES: readonly number[] = [24 * 60, 12 * 60, 8 * 60, 6 * 60, 4 * 60];
/** Online means the game is open or was open in the last this many minutes. */
export const ONLINE_MINUTES = 30;
/** For a shot-down shuttle's deaths, online means an action or heartbeat in the last this many minutes. */
export const ONLINE_STRICT_MINUTES = 5;
/** The warning before a force lands, and what a finished Sensor Mast adds to it. */
export const WARNING_MINUTES = 30;
export const SENSOR_MAST_WARNING_MINUTES = 20;

/**
 * The force a counterattack brings, by tier, following the bible's escalation table (Alert 2: Lancers and Skiffs join
 * counterattacks; 3: Bulwarks appear; 4: Breakers join and a Castellan commands; 5: a full assault group). Pods and
 * units are battle enemy ids; their values are in `ENEMY_VALUE`. A Bulwark is always a pair: two
 * `colossus` units in one pod, each worth half the pair's 45.
 */
export const ATTACK_POD: readonly string[] = ['mote', 'mote', 'skitter'];
export const ATTACK_LANCERS: readonly string[] = ['sentry', 'skiff'];
export const ATTACK_BULWARKS: readonly string[] = ['colossus', 'colossus'];
export const ATTACK_BREAKER: readonly string[] = ['walker'];
export const ATTACK_CASTELLAN: readonly string[] = ['hierarch'];
export const ATTACK_FORCE: readonly (readonly (readonly string[])[])[] = [
  [ATTACK_POD],
  [ATTACK_POD, ATTACK_LANCERS],
  [ATTACK_POD, ATTACK_POD, ATTACK_BULWARKS],
  [ATTACK_POD, ATTACK_POD, ATTACK_POD, ATTACK_BREAKER, ATTACK_CASTELLAN],
  [
    ATTACK_POD,
    ATTACK_POD,
    ATTACK_POD,
    ATTACK_POD,
    ATTACK_BREAKER,
    ATTACK_BULWARKS,
    ATTACK_BULWARKS,
    ATTACK_CASTELLAN,
  ],
];

/**
 * A counterattack's strength is its pods' value times this (the Aegis fields its garrison units a little harder
 * than the mission formula's table): tuned with the garrison below so that a first-timer with two stationed
 * soldiers and a few Walls loses about a hex a week, and one who does nothing three to four.
 */
export const ATTACK_FORCE_SCALE = 1.3;

/** Garrison strength (the squad strength scale) of the land. */
export const MILITIA_BASE = 20; // every settlement's own people hold its land
export const MILITIA_PER_COLONIST = 5;
/**
 * Stationed soldiers count in full on the settlement centre and its ring (within `STATION_FULL_RADIUS`), at
 * `STATION_FAR_FACTOR` at the next ring out (`STATION_HALF_RADIUS`) and not at all beyond.
 */
export const STATION_FULL_RADIUS = 1;
export const STATION_HALF_RADIUS = 2;
export const STATION_FAR_FACTOR = 0.5;
/** A newly stationed soldier counts toward the garrison only after this many minutes (the walk out). */
export const STATION_ARRIVE_MINUTES = 60;
/** A finished Wall, and a crewed Turret Nest (bible: Garrison +3 and +4.5, one point being 10 strength). */
export const WALL_GARRISON = 30;
export const TURRET_NEST_GARRISON = 45;
/** Local pressure: each Foundry within `FOUNDRY_REACH` hexes adds `FOUNDRY_PRESSURE_STEP` per hex of closeness. */
export const FOUNDRY_REACH = 4;
export const FOUNDRY_PRESSURE_STEP = 0.1;
/** Defenders know their ground: the odds count as Partial intel. */
export const DEFENSE_INTEL = 'partial' as const;
/** A hand-played defense waits this long at contact before the garrison fights it on its own. */
export const DEFENSE_WAIT_MINUTES = 60;
/** An opened defense battle that nobody finishes is fought by the garrison after this long (not the 24 hours of a mission). */
export const DEFENSE_OPEN_MAX_MINUTES = 120;
/** The least a hand-played defense can take: this plus `DEFENSE_MIN_PER_UNIT` per unit in the force, at most the cap. */
export const DEFENSE_MIN_BASE = 5;
export const DEFENSE_MIN_PER_UNIT = 2;
export const DEFENSE_MIN_MAX = 20;
/** The defense's XP for a soldier who survives (auto-resolve pays the usual 80%), plus the kills. */
export const DEFENSE_XP = 50;

/** Contested: online minutes the player has to raise the hex's garrison to the attack's strength. */
export const CONTESTED_MINUTES = 180;
/** A garrison of this many strength-points per unit of the attack that took the hex is enough to keep it. */
export const CONTESTED_HOLD_FACTOR = 1;

/**
 * The per-tier changes to the Aegis's units (bible: the escalation table), applied when a battle is built from a
 * garrison or a counterattack: Sentinels gain shield from tier 2, Lancers start cloaked from tier 3, and every unit
 * has +20% HP at tier 5.
 */
export const TIER_WARDEN_SHIELD = 2;
export const TIER_WARDEN_SHIELD_FROM = 2;
export const TIER_LANCER_CLOAK_FROM = 3;
export const TIER_HP_FROM = 5;
export const TIER_HP_MULT = 1.2;
