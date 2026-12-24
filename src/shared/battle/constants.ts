/**
 * Every number the battle rules use. Tuned against docs/design-bible.md ("Tactical battle rules").
 *
 * Rounding rules (all deterministic, integer-safe):
 *  - Multipliers (crit x1.5, kinetic x0.5 vs shields, energy x2 vs shields / x0.75 vs health) are
 *    applied with "round half up": floor(x + 0.5).
 *  - Armor is subtracted BEFORE type multipliers, with a floor of 1.
 *  - Damage that spills over a shield is converted back to raw points before it hits health.
 */
import type { ClassId, DamageType, WeaponRange } from '../types';

export const GRID_SIZE = 10;
export const AP_PER_TURN = 2;
export const VISION_RANGE = 8;

// ---- Pods, noise and exploration ----
/** How far a Vael unit sees a soldier (tiles); a pod that sees one wakes up. */
export const ENEMY_VISION_RANGE = 8;
/** A soldier's shot wakes every sleeping or patrolling pod with a unit within this many tiles. */
export const POD_NOISE_RADIUS = 6;
/** Enemy decisions only consider soldiers within this many tiles (Chebyshev); farther ones are approached cheaply. */
export const AI_SEARCH_RADIUS = 14;

// ---- Movement ----
/** Movement costs are stored doubled so a diagonal (1.5) stays an integer. */
export const COST_ORTHOGONAL = 2;
export const COST_DIAGONAL = 3;
export const DASH_MULTIPLIER = 2;
export const MOBILITY_BASE = 5;
export const SMG_MOBILITY_BONUS = 1;

// ---- Hit chance ----
export const HIT_MIN = 5;
export const HIT_MAX = 95;
export const COVER_HALF = 20;
export const COVER_FULL = 40;
export const HUNKER_COVER_MULTIPLIER = 2;
export const HIGH_GROUND_BONUS = 10;
export const FLANK_CRIT_BONUS = 25;
export const GRIT_THRESHOLD = 60;
export const GRIT_BONUS = 10;
/** A roll that misses by this many points or fewer is a graze: half damage, never a crit (65% shot: rolls 66-75). */
export const GRAZE_BAND = 10;
/** Graze damage multiplier on the weapon roll (rounded down, minimum MIN_DAMAGE). */
export const GRAZE_DAMAGE_MULT = 0.5;
/** Reaction shots (overwatch) take this aim modifier and can never crit, for soldiers and enemies alike. */
export const OVERWATCH_AIM_PENALTY = -15;

/**
 * Range modifier. Each weapon range class has an ideal band in tiles (inside it: 0). Closer than the
 * band costs RANGE_CLOSE_PENALTY per tile, farther costs RANGE_FAR_PENALTY per tile.
 */
export const RANGE_BANDS: Record<WeaponRange, { min: number; max: number }> = {
  short: { min: 1, max: 4 },
  medium: { min: 2, max: 7 },
  medium_long: { min: 3, max: 9 },
  long: { min: 4, max: 12 },
  very_long: { min: 5, max: 14 },
  melee: { min: 1, max: 1 },
};
export const RANGE_CLOSE_PENALTY = 4;
export const RANGE_FAR_PENALTY = 5;

// ---- Damage ----
export const CRIT_MULTIPLIER = 1.5;
export const MIN_DAMAGE = 1;
export const KINETIC_SHIELD_MULT = 0.5;
export const ENERGY_SHIELD_MULT = 2;
export const ENERGY_HEALTH_MULT = 0.75;
export const EXPLOSIVE_ARMOR_STRIP = 1;
export const SHIELD_RECHARGE = 3;
/** Rounds a broken Vael shield stays down (bible: Shield-broken). */
export const SHIELD_BROKEN_TURNS = 2;
export const MOTE_BURST_DAMAGE = 1;
export const HAZARD_DAMAGE = 1;

// ---- Soldiers ----
/** Soldier HP = base + armor HP bonus (Rifleman 6, Marksman 6, Heavy 8, Medic 4). Deliberately low: battles are lost by attrition. */
export const SOLDIER_BASE_HP = 4;
export const SOLDIER_BASE_DEFENSE = 0;
export const SOLDIER_BASE_CRIT = 5;

export interface ClassStats {
  aim: number;
  will: number;
  crit: number;
  /** Added to MOBILITY_BASE on top of armor and weapon bonuses. */
  mobilityMod: number;
  defaultWeaponId: string;
  medkits: number;
}

export const CLASS_STATS: Partial<Record<ClassId, ClassStats>> = {
  rifleman: { aim: 82, will: 70, crit: 5, mobilityMod: 0, defaultWeaponId: 'cr7', medkits: 0 },
  marksman: { aim: 92, will: 60, crit: 15, mobilityMod: 0, defaultWeaponId: 'dmr11', medkits: 0 },
  heavy: { aim: 77, will: 75, crit: 5, mobilityMod: 0, defaultWeaponId: 'hmg6', medkits: 0 },
  medic: { aim: 72, will: 70, crit: 5, mobilityMod: -1, defaultWeaponId: 'smg12', medkits: 2 },
  engineer: { aim: 74, will: 70, crit: 5, mobilityMod: 0, defaultWeaponId: 'cr7', medkits: 0 },
  scout: { aim: 80, will: 65, crit: 10, mobilityMod: 1, defaultWeaponId: 'br9', medkits: 0 },
};

// ---- Enemies (hp/shield/armor/damage come from src/data/enemies.ts) ----
export interface EnemyStats {
  aim: number;
  defense: number;
  mobility: number;
  crit: number;
  range: WeaponRange;
  damageType: DamageType;
}

export const ENEMY_STATS: Record<string, EnemyStats> = {
  mote: { aim: 65, defense: 10, mobility: 7, crit: 0, range: 'short', damageType: 'energy' },
  skitter: { aim: 75, defense: 5, mobility: 6, crit: 5, range: 'medium', damageType: 'energy' },
  warden: { aim: 80, defense: 0, mobility: 4, crit: 5, range: 'medium', damageType: 'energy' },
  kel_vas: {
    aim: 85,
    defense: 5,
    mobility: 4,
    crit: 5,
    range: 'medium_long',
    damageType: 'energy',
  },
};

export const M4B_ENEMY_STATS: Record<string, EnemyStats> = {
  sentry: {
    aim: 80,
    defense: 5,
    mobility: 4,
    crit: 5,
    range: 'medium_long',
    damageType: 'kinetic',
  },
  stalker: { aim: 85, defense: 10, mobility: 6, crit: 15, range: 'melee', damageType: 'kinetic' },
  colossus: { aim: 70, defense: 0, mobility: 3, crit: 0, range: 'short', damageType: 'kinetic' },
  walker: { aim: 75, defense: 0, mobility: 3, crit: 5, range: 'long', damageType: 'explosive' },
  skiff: { aim: 75, defense: 5, mobility: 0, crit: 0, range: 'medium', damageType: 'energy' },
  // The Plough (M4g) is run by its own rules (plough.ts): these are its numbers as a target.
  plough_core: {
    aim: 80,
    defense: 0,
    mobility: 0,
    crit: 0,
    range: 'very_long',
    damageType: 'explosive',
  },
  plough_leg: { aim: 0, defense: 0, mobility: 0, crit: 0, range: 'melee', damageType: 'kinetic' },
  hierarch: {
    aim: 85,
    defense: 5,
    mobility: 3,
    crit: 10,
    range: 'medium_long',
    damageType: 'energy',
  },
};
Object.assign(ENEMY_STATS, M4B_ENEMY_STATS);

/** Kel-Vas (Act I boss): the Motes he calls at half health, and how close a soldier must be to see him cloaked. */
export const KEL_VAS_MOTES = 6;
export const CLOAK_SIGHT_RANGE = 3;

// ---- Statuses ----
export const BLEED_OUT_TURNS = 3;
export const REVIVE_HP = 1;
export const STABILIZE_HP = 2;
export const MEDKIT_HEAL = 4;
export const MEDKIT_RANGE = 3;
export const PANIC_RADIUS = 6;

// ---- Enemy AI weights ----
export const AI = {
  /** Points per missing soldier HP when choosing a target. */
  weakPerMissingHp: 6,
  /** Bonus when the shot could kill (or down) the target. */
  killBonus: 25,
  flankedBonus: 30,
  /** Target stands with no cover against the shooter's tile. */
  exposedBonus: 30,
  /** Target was already hit this enemy phase: finish the job (focus fire). */
  focusBonus: 35,
  /** Warden positional terms. */
  wardenFullCover: 30,
  wardenHalfCover: 15,
  wardenFlank: 30,
  wardenPartnerPerTile: 3,
  /** Self-preservation for every enemy: cover at the firing tile (Wardens use the larger terms above). */
  selfFullCover: 12,
  selfHalfCover: 6,
  /** Points per point of expected soldier damage aimed at a tile (incoming fire). */
  exposurePerDamage: 9,
  /** Points per overwatching soldier that would see the move, scaled by its hit chance (0..1). */
  overwatchPenalty: 55,
  /** Motes are expendable swarmers and fear overwatch less. */
  moteOverwatchScale: 0.4,
  /** Turn after which the overwatch fear starts to fade, so a stand-off cannot last forever. */
  overwatchFadeTurn: 5,
  /** Advance scoring (no shot available). */
  advancePerTile: 6,
  advanceFullCover: 14,
  advanceHalfCover: 7,
  /** Advance: bonus for a tile that flanks a soldier it cannot yet shoot. */
  advanceFlank: 16,
  /** Scamper (free move on waking): points for full / half cover against the soldiers, per tile of ground given up, per damage of incoming fire. */
  scamperFullCover: 16,
  scamperHalfCover: 8,
  scamperGroundPenalty: 1.2,
  scamperExposure: 4,
} as const;

// ---- Defense fortifications (see fortify.ts) ----
/** A Wall's arc of cover sits this far (in tiles) from the middle of the landing zone, on the side of the pods. */
export const WALL_ARC_RADIUS = 4;
/** Half the angle a single Wall covers, in radians (60 degrees each side); more Walls widen it. */
export const WALL_HALF_ARC = Math.PI / 3;

// ---- Abilities and the M4b units (see modifiers.ts, abilities.ts) ----
/** A Scout sees this far (every other soldier VISION_RANGE). */
export const SCOUT_VISION_RANGE = 11;
export const SUPPRESS_AIM = -25;
/** Steady Aim: the next shot, if the Marksman does not move first. */
export const STEADY_AIM_BONUS = 15;
export const STEADY_AIM_CRIT = 10;
/** Deadeye: the next shot at -15 aim and +50% damage. */
export const DEADEYE_AIM = -15;
export const DEADEYE_DAMAGE_MULT = 1.5;
/** Spotter's Eye: a shot at what only an ally sees. */
export const SPOTTERS_EYE_AIM = -10;
/** Spotter (aura): allies within this many tiles aim better at targets the Marksman sees. */
export const SPOTTER_AIM = 10;
export const SPOTTER_RANGE = 6;
/** Hail of Bullets: one shot that cannot miss or graze (3 ammo). */
export const HAIL_AMMO = 3;
/** Kill Zone: an overwatch that fires at up to this many movers. */
export const KILL_ZONE_SHOTS = 3;
/** Ghost Strike: a certain crit from outside every enemy's sight. */
export const GHOST_CRIT = 100;
export const COORDINATED_AIM = 15;
export const COORDINATED_CRIT = 10;
export const RALLY_AIM = 10;
export const FALL_BACK_DEFENSE = 20;
export const FALL_BACK_MOBILITY = 2;
/** Suppressing Cone: its length in tiles, and the half-angle's cosine (about 45 degrees). */
export const CONE_LENGTH = 3;
export const CONE_COS = 0.7;
/** Shield Dome: a 3x3 that blocks every shot into it for one enemy phase; placed within 6 tiles in sight. */
export const DOME_RADIUS = 1;
export const DOME_TURNS = 1;
export const DOME_RANGE = 6;
export const FIELD_TURRET_HP = 6;
/** Turrets a Fabricator builds per battle (a plain Engineer builds one with Field Turret). */
export const FABRICATOR_TURRETS = 2;
export const FIELD_TURRET_RANGE = 3;
/** Repair Cover: rebuild a destroyed cover tile within this many tiles (next to the Engineer). */
export const REPAIR_RANGE = 1;
export const SCAN_RANGE = 6;
export const REMOTE_REVIVE_RANGE = 4;
export const SHIELD_BREAK_TURNS = 2;
/** Passive and aura numbers. */
export const SHREDDER_STRIP = 1;
export const HOLD_LINE_ARMOR = 1;
export const FLANKER_CRIT = 20;
/** Medkits: Field Triage heals 1 more, a Field Surgeon's heal 6. */
export const TRIAGE_HEAL = 1;
export const SURGEON_HEAL = 6;
/** Field Care: allies within this many tiles bleed out this many turns later. */
export const FIELD_CARE_RANGE = 4;
export const FIELD_CARE_TURNS = 1;
/** The Bulwark pair: the back takes double damage; when a partner falls the other gains this much AP each turn. */
export const BULWARK_BACK_MULT = 2;
export const BULWARK_ENRAGED_AP = 1;
export const AURA_BONUS: Record<
  string,
  {
    aim?: number;
    crit?: number;
    defense?: number;
    mobility?: number;
    range: number;
    /** Only these units (by `defId`) gain it. */
    only?: string;
  }
> = {
  steady: { aim: 5, range: 4 },
  anchor: { defense: 10, range: 2 },
  tinker: { aim: 10, range: 4, only: 'turret' },
  pathfinding: { mobility: 1, range: 4 },
};
/** Lancer: a frontal shot sees armor +2 (kinetic only). Cosine of the front half-angle (about 50 degrees). */
export const LANCER_FRONT_ARMOR = 2;
export const FRONT_COS = 0.64;
export const BREAKER_SPLASH = 2;
/** The Plough (M4g): legs down before the core can be hit, the radius of its 3 by 3 area, how far its mortar reaches,
 * how close it walks and how many tiles a turn. */
export const PLOUGH_LEGS_TO_OPEN = 2;
export const PLOUGH_AREA = 1;
export const PLOUGH_REACH = 20;
export const PLOUGH_CLOSE = 7;
export const PLOUGH_STEPS = 3;
export const BREAKER_LEGS_AT = 0.5;
export const CASTELLAN_AURA_AIM = 15;
export const CASTELLAN_AURA_RANGE = 6;
/** Skiff and Castellan: Motes called every `every` rounds, up to `waves` times, `count` at a time. */
export const CALLERS: Record<string, { every: number; waves: number; count: number }> = {
  skiff: { every: 3, waves: 3, count: 3 },
  hierarch: { every: 3, waves: 3, count: 2 },
};

/** Turns of Interact a hack takes (1 with Node Hacking). */
export const HACK_TURNS = 2;
