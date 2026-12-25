import type { IncidentKind, PerTier, ShipUpgradeId, SkillId } from '../../shared/colony/types';

/**
 * Vault incident balance (bible: "Ship defense: vault incidents"). The vault rules read every number from here.
 */

/** A room's integrity at full health, and what a Vigil lance takes off it. */
export const MAX_INTEGRITY = 100;
export const LANCE_DAMAGE = 50;
/** Crew patch a damaged room (no incident, above 0) back up at this much per hour. */
export const PATCH_PER_HOUR = 20;

/** A room holds its normal crew plus this many responders during an incident. */
export const MAX_RESPONDERS = 4;
/** Offline, the Bridge sends up to this many idle crew (or Barracks soldiers) to each incident. */
export const AUTO_RESPONDERS = 2;
/** The Bridge bonus is the sum of the Bridge crew's Command, in percent, up to this. */
export const BRIDGE_BONUS_CAP = 30;
/** Answer contribution: skill / this, doubled by a matching trait (same as work). */
export const ANSWER_SKILL_NORM = 5;
export const ANSWER_TRAIT_MULT = 2;
/** Armed crew fight boarders at this multiple (the Armory arms them, M4c; soldiers aboard are always armed). */
export const ARMED_BOARDER_MULT = 1.5;

export interface IncidentDef {
  kind: IncidentKind;
  strength: number;
  /** The skill that answers it. */
  skill: SkillId;
  /** Integrity lost per minute while it burns. */
  integrityPerMinute: number;
  /** Chance (percent) per crew member in the room per minute to be injured. */
  injuryPercent: number;
  /** Minutes after which it spreads to a neighbouring room (fire) or becomes a fire (surge); 0: never. */
  spreadAfter: number;
}

export const INCIDENTS: Readonly<Record<IncidentKind, IncidentDef>> = {
  fire: {
    kind: 'fire',
    strength: 10,
    skill: 'engineering',
    integrityPerMinute: 5,
    injuryPercent: 2,
    spreadAfter: 10,
  },
  breach: {
    kind: 'breach',
    strength: 8,
    skill: 'engineering',
    integrityPerMinute: 0,
    injuryPercent: 0,
    spreadAfter: 0,
  },
  surge: {
    kind: 'surge',
    strength: 6,
    skill: 'engineering',
    integrityPerMinute: 0,
    injuryPercent: 0,
    spreadAfter: 5,
  },
  // Later acts: the types and numbers exist, nothing triggers them yet.
  boarding: {
    kind: 'boarding',
    strength: 18,
    skill: 'combat',
    integrityPerMinute: 4,
    injuryPercent: 5,
    spreadAfter: 0,
  },
  lamprey: {
    kind: 'lamprey',
    strength: 30,
    skill: 'combat',
    integrityPerMinute: 4,
    injuryPercent: 10,
    spreadAfter: 0,
  },
  probe: {
    kind: 'probe',
    strength: 12,
    skill: 'engineering',
    integrityPerMinute: 0,
    injuryPercent: 0,
    spreadAfter: 0,
  },
};

/** Repair: this share of the room's tier 1 build cost in Alloys, and this many minutes of one crew member's work. */
export const REPAIR_COST_SHARE = 0.25;
export const REPAIR_MINUTES = 30;
/** A room is back at this integrity once repaired. */
export const REPAIRED_INTEGRITY = 100;

/** Overclock (bible: "Collecting and overclocking"): one hour of the room's output at once, at a risk, then a long cooldown. */
export const OVERCLOCK_RISK_PERCENT = 25;
export const OVERCLOCK_COOLDOWN_MINUTES = 8 * 60;
export const OVERCLOCK_HOURS = 1;

/** Vigil lances: one pass per period; the chance is a base plus a share per Aegis Alert tier. */
export const PASS_MINUTES = 8 * 60;
export const LANCE_BASE_PERCENT = 10;
export const LANCE_PER_TIER_PERCENT = 5;

/** Injury: 2 hours to heal anywhere; a patient in a Medbay bed heals faster (never slower than that base). */
export const INJURY_BASE_MINUTES = 120;

/** Medbay: patients treated at once per cell, and the healing speed bonus, by tier. */
export const MEDBAY_CAPACITY_PER_CELL: readonly [number, number, number] = [1, 2, 3];
export const MEDBAY_SPEED_BONUS: readonly [number, number, number] = [0.25, 0.5, 0.75];

/** Shield Array: charges held per room by tier, and the staffed minutes for one to return. */
export const SHIELD_CHARGES: readonly [number, number, number] = [1, 2, 3];
export const SHIELD_RECHARGE_MINUTES = 4 * 60;

/** Sensor Suite: warning before a lance lands, by tier, in minutes. */
export const SENSOR_WARNING_MINUTES: readonly [number, number, number] = [10, 20, 30];

/**
 * The prologue's three strikes (bible: "Prologue: The Last Burn"): each room takes the lance's damage and a big
 * fire; only the room the crew are sent to is held, the rest burn to Wrecked. When nobody chooses within
 * `PROLOGUE_AUTO_MINUTES`, the Bridge sends the crew to the first room in the list.
 */
export const PROLOGUE_FIRE_STRENGTH = 30;
export const PROLOGUE_AUTO_MINUTES = 3;

/**
 * Defensive rooms and boardings (M4c; bible: "Defensive rooms", "Incident kinds", "Injury and death").
 */

/** Point Defense: the percent of boarding craft it stops at full crew, by tier (scaled by staffing). */
export const POINT_DEFENSE_STOP: PerTier = [20, 35, 50];
/** Covering fire: the Point Defense rooms are offline (they stop nothing) this long after a run flies with it. */
export const COVERING_FIRE_MINUTES = 30;

/** The Armory arms this many crew by tier while at least one crew member works there. */
export const ARMORY_ARMS: PerTier = [4, 8, 12];
/** Injury chance (percent a minute) of armed crew against boarders, instead of the incident's own. */
export const ARMED_INJURY_PERCENT = 3;
/** A boarder injury is a death this often (percent), only while the player is here, and never in Act I. */
export const BOARDER_DEATH_PERCENT = 20;
/** Lampreys hurt twice as often. */
export const LAMPREY_INJURY_MULT = 2;

/** Skiff boardings: they begin with Act II's chapter 7. The share of counterattacks that board, by Alert tier 1 to 5. */
export const BOARDING_FROM_CHAPTER = 7;
export const BOARDING_SHARE_PERCENT: readonly number[] = [0, 10, 15, 20, 25];
/** A defeated boarding party leaves this much Precursor salvage. */
export const BOARDING_SALVAGE = 5;
/** Boarders cut into the next room toward the Bridge after nobody has fought them this long (20 with Pressure doors). */
export const BOARDERS_UNFOUGHT_MINUTES = 10;
export const PRESSURE_DOORS_MINUTES = 20;

/** Ship upgrades bought on the Ship status sheet: the Alloys and the research node that opens each. */
export const SHIP_UPGRADES: Readonly<Record<ShipUpgradeId, { cost: number; node: string }>> = {
  pressure_doors: { cost: 300, node: 'damage_control' },
};

/** The Chapel lifts every ship colonist's morale by this much (by tier) when somebody is lost. */
export const CHAPEL_MORALE: PerTier = [3, 6, 9];

/**
 * Open question "The Vigil over the Landfall": when the +15% interception for a run under `v1` starts in Act I.
 * `chapter3`: once the story has opened the Shield Array (chapter 3, with the Countermeasure pods); `from_start`: always;
 * `never`: not in Act I (Act II and later always apply it). The most conservative reading that still makes the
 * Vigil real in Act I is the default.
 */
export type VigilInterceptPolicy = 'from_start' | 'chapter3' | 'never';
export const VIGIL_INTERCEPT_ACT1: VigilInterceptPolicy = 'chapter3';

/** The Precursor Vault (M4f): the chance a day (percent) that something in it wakes, as a power surge in its room. */
export const REACTIVATION_PERCENT = 2;
