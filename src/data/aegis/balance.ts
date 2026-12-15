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
/** The warning before a force lands, and what a finished Sensor Mast adds to it. */
export const WARNING_MINUTES = 30;
export const SENSOR_MAST_WARNING_MINUTES = 20;

/**
 * The force a counterattack brings, by tier (bible: 1 pod; 2 pods; 2 pods and a heavy; 3 pods, a heavy and a
 * Castellan; a full assault group). Pods and units are M1 enemy ids; their values are in `ENEMY_VALUE`.
 */
export const ATTACK_POD: readonly string[] = ['mote', 'mote', 'skitter'];
export const ATTACK_HEAVY = 'walker';
export const ATTACK_CASTELLAN = 'colossus';
export const ATTACK_FORCE: readonly (readonly (readonly string[])[])[] = [
  [ATTACK_POD],
  [ATTACK_POD, ATTACK_POD],
  [ATTACK_POD, ATTACK_POD, [ATTACK_HEAVY]],
  [ATTACK_POD, ATTACK_POD, ATTACK_POD, [ATTACK_HEAVY], [ATTACK_CASTELLAN]],
  [
    ATTACK_POD,
    ATTACK_POD,
    ATTACK_POD,
    ATTACK_POD,
    [ATTACK_HEAVY],
    [ATTACK_HEAVY],
    [ATTACK_CASTELLAN],
    ['hierarch'],
  ],
];

/** Garrison strength (the squad strength scale) of the land. */
export const MILITIA_BASE = 10; // every settlement's own people hold its land
export const MILITIA_PER_COLONIST = 3;
/** Stationed soldiers count in full within this many hexes of the settlement centre, and at half beyond. */
export const STATION_RADIUS = 2;
export const STATION_FAR_FACTOR = 0.5;
/** A finished Wall, and a crewed Turret Nest (bible: Garrison +2 and +3, one point being 10 strength). */
export const WALL_GARRISON = 20;
export const TURRET_NEST_GARRISON = 30;
/** Local pressure: each Foundry within `FOUNDRY_REACH` hexes adds `FOUNDRY_PRESSURE_STEP` per hex of closeness. */
export const FOUNDRY_REACH = 4;
export const FOUNDRY_PRESSURE_STEP = 0.1;
/** Defenders know their ground: the odds count as Partial intel. */
export const DEFENSE_INTEL = 'partial' as const;
/** A hand-played defense waits this long at contact before the garrison fights it on its own. */
export const DEFENSE_WAIT_MINUTES = 60;
/** The defense's XP for a soldier who survives (auto-resolve pays the usual 80%), plus the kills. */
export const DEFENSE_XP = 30;

/** Contested: online minutes the player has to raise the hex's garrison to the attack's strength. */
export const CONTESTED_MINUTES = 180;
/** A garrison of this many strength-points per unit of the attack that took the hex is enough to keep it. */
export const CONTESTED_HOLD_FACTOR = 1;
