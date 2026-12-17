import type { HoldSacrifice, ResourceId, RoomTypeId } from '../../shared/colony/types';

/**
 * Act I campaign balance (bible: "Campaign in five acts", "Campaign chapters and the map of Eden"; slice M3e part 2).
 * The campaign rules read every number from here. Minutes are whole server minutes.
 */

/** The Vigil that strikes the Ember in the prologue, and how long it waits before its first pass (it is a lance a day or two after). */
export const VIGIL_ID = 'v1';
export const VIGIL_GRACE_MINUTES = 12 * 60;

/**
 * The prologue's three struck rooms, in the order the Bridge picks when nobody chooses: Hydroponics first (the crew
 * eat before anything else). The Barracks does not exist yet, so Quarters stand in for it.
 */
export const PROLOGUE_ROOMS: readonly RoomTypeId[] = ['hydroponics', 'reactor', 'quarters'];

/** The story opens with the Ember's emergency lockers broken out: this many extra rations, so a new player who walks away is not Hungry for a full day. */
export const STORY_START_RATIONS = 300;

/** What each lost room costs the ship on top of the wreck itself (applied once, when the prologue ends). */
export const WEAKNESS: Readonly<
  Record<string, { resource?: [ResourceId, number]; morale?: number }>
> = {
  reactor: { morale: -5 },
  hydroponics: { resource: ['rations', -60] },
  quarters: { morale: -10 },
};

/**
 * Damage control: a prologue wreck nobody has begun to repair is repaired by the ship's own crew once the player has
 * been away this long since the chapter began (a new player who leaves is never starved or left in the dark). Reactor
 * first, then Hydroponics, then Quarters, one at a time, for the usual Alloys.
 */
export const DAMAGE_CONTROL_MINUTES = 4 * 60;
export const DAMAGE_CONTROL_ORDER: readonly RoomTypeId[] = ['reactor', 'hydroponics', 'quarters'];

/** Chapter 2: the share of crew places that must be filled for "fill every room". */
export const STAFFED_SHARE = 0.8;
/** Chapter 2: crewed improvements on Eden. */
export const CREWED_NEEDED = 3;

/** Sergeant Hale: how long she is out when she would have died in Act I (three days). */
export const HALE_GRAVE_MINUTES = 3 * 24 * 60;
/** The pod survivor who comes with her. */
export const POD_SURVIVORS = 1;

/** Events: the gap between two events (seeded between these), and how long an unanswered one waits before it takes its safe choice. */
export const EVENT_GAP_MINUTES: readonly [number, number] = [6 * 60, 12 * 60];
export const EVENT_AUTO_MINUTES = 24 * 60;
/** The first event comes this long after chapter 1 begins. */
export const EVENT_FIRST_MINUTES = 8 * 60;

/** The story wake: 50 sleepers, thawing in batches while the ship has beds. */
export const WAKE_TOTAL = 50;
export const WAKE_BATCH = 10;
export const WAKE_BATCH_MINUTES = 6 * 60;
export const WAKE_CRYO_COST = 25;
/** "Needed" colonists have +2 on their two best skills; "volunteers" start in good heart and take a loyal streak. */
export const WAKE_SKILL_BONUS = 2;
export const WAKE_NEEDED_MORALE = 55;
export const WAKE_VOLUNTEER_MORALE = 85;
export const WAKE_VOLUNTEER_TRAIT = 'loyal';

/**
 * Hold the Landfall: the night runs in online minutes. Three waves land on the Landfall Base: two of tier 2 and, last,
 * a surge of tier 4 that only a sacrifice can turn (`hold_final`). Each wave warns like any counterattack.
 */
export interface HoldWave {
  /** Online minutes into the night when it is launched. */
  at: number;
  tier: number;
  story: 'hold' | 'hold_final';
}
export const HOLD_WAVES: readonly HoldWave[] = [
  { at: 10, tier: 2, story: 'hold' },
  { at: 40, tier: 2, story: 'hold' },
  { at: 70, tier: 4, story: 'hold_final' },
];
/** What any one sacrifice adds to the Landfall Base's garrison for the night. */
export const HOLD_SACRIFICE_BONUS = 260;
export const HOLD_SACRIFICES: readonly HoldSacrifice[] = ['rearguard', 'kill_zone', 'overclock'];
/** Sacrifices open from this wave on (the night has to be going badly before it can be given something). */
export const HOLD_SACRIFICE_FROM_WAVE = 2;
/** The rearguard soldier is out this long (three days); never dead. */
export const REARGUARD_MINUTES = 3 * 24 * 60;

/** Colonists living at the Landfall Base before the first drone pack comes for it (Chapter 1). */
export const FIRST_LIGHT_POP = 4;
