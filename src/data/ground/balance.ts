/**
 * The ground war's numbers (M4e; bible: "Support options", "Mission modifiers", "Cinders", the Drop Bay, Weapons Deck and
 * Hangar rows of the building catalog). Minutes are whole server minutes. Text: `support.*`, `modifier.*`, `event.*`.
 */

/** Weapons Deck Charge held by tier, refilling 1 every `CHARGE_REFILL_MINUTES` while the Deck is staffed. */
export const CHARGE_CAP: readonly [number, number, number] = [3, 4, 5];
export const CHARGE_REFILL_MINUTES = 6 * 60;

/** Orbital strike and Cinder reinforcements each add this many points to an auto mission's chance (bible: +10%). */
export const ORBITAL_CHANCE = 10;
export const REINFORCE_CHANCE = 10;
/** Detection spikes are in `data/signal/balance.ts` (`SPIKES.orbital_strike` 4, `SPIKES.cinder_drop` 3). */

/** Medevac heals a wounded soldier this much faster on a failed mission (a share of the usual time). */
export const MEDEVAC_HEAL_FACTOR = 0.5;

/** The Cinder course in the Drop Bay: 12 hours, the soldier keeps their class. */
export const CINDER_COURSE_MINUTES = 12 * 60;
/** Cinder drops a rolling day allows by Drop Bay tier. */
export const DROPS_PER_DAY: readonly [number, number, number] = [1, 2, 3];
/** The drop itself replaces the dropship's descent and the ground walk. */
export const DROP_MINUTES = 15;
/** A drop team carries this many fewer rounds in each weapon, and has one more AP on the landing turn. */
export const DROP_AMMO_PENALTY = 1;
export const DROP_LANDING_AP = 1;
/** Sgt. Hale is the first Cinder (the named soldier's id). */
export const HALE_NAMED = 'hale';

/** Hangar: vehicles and drones held by tier, repair time of a support unit a failed mission damaged. */
export const HANGAR_CAPACITY: readonly [number, number, number] = [2, 4, 6];
export const SUPPORT_REPAIR_MINUTES = 90;
/** A Timed mission fought by hand pays its bonus when it is won by the end of this turn. */
export const TIMED_BONUS_TURNS = 12;
/** An orbital strike fired before Take Command: what each unit of the strongest pod loses (shield first, never below 1 HP). */
export const ORBITAL_STRIKE_DAMAGE = 6;
/** Alloys a Medevac flight costs, paid when it is called, wounded or not. */
export const MEDEVAC_ALLOYS = 40;
/** The Mule hauls the squad's kit: this much less ground travel. */
export const MULE_TRAVEL_FACTOR = 0.8;

/** Support units a squad can bring, by the mission's `supportId`, and the armory item that is spent on the sortie. */
export const SUPPORT_GEAR: Readonly<Record<string, string>> = {
  drone: 'recon_drone',
  turret_kit: 'turret_kit',
  mule: 'mule',
  bulldog: 'bulldog',
};
/** Vehicles are made at the Fabricator once a Hangar stands (the bible's Hangar builds them). */
export const VEHICLE_GEAR: readonly string[] = ['mule', 'bulldog'];

/** In battle: a recon drone shows pods this far (tiles) from any soldier; the Mule and Bulldog never move but hold the line. */
export const DRONE_RANGE = 12;
export const MULE_HP = 20;
export const MULE_ARMOR = 1;
export const MULE_DAMAGE: readonly [number, number] = [3, 5];
export const BULLDOG_HP = 35;
export const BULLDOG_ARMOR = 3;
export const BULLDOG_DAMAGE: readonly [number, number] = [4, 6];
export const TURRET_KIT_TURRETS = 2;
export const TURRET_KIT_DAMAGE: readonly [number, number] = [3, 4];

/** A counterattack's warning lets Cinders drop in; they join the hex's garrison at their full strength. */
export const DEFENSE_DROP_MAX = 5;
