/**
 * Calls from Eden (M4k; bible: "Calls (M4k)"): every number of the draw and of the terms that is not one archetype's
 * own. The rules in `src/shared/calls` read them from here.
 */

const HOUR = 60;
const DAY = 24 * HOUR;

/** Calls begin with this Act I chapter (and go on through every later chapter and act). */
export const CALLS_FROM_CHAPTER = 3;
/** Minutes from one draw's opening to the next draw. With `CALL_MAX_OPEN` standing, the draw waits for a place. */
export const CALL_GAP: readonly [number, number] = [18 * HOUR, 30 * HOUR];
/** Minutes after calls first become possible before the first one, on top of the chapter's quiet. */
export const CALL_FIRST_DELAY: readonly [number, number] = [0, 6 * HOUR];
/** Minutes a call stays open. */
export const CALL_OPEN: readonly [number, number] = [20 * HOUR, 36 * HOUR];
/** No call opens this soon after a chapter begins. */
export const CALL_CHAPTER_QUIET = 12 * HOUR;
/** A colony untouched this long draws no new calls until its player is back. */
export const CALL_UNTOUCHED = 2 * DAY;
/** At most this many calls stand at once. */
export const CALL_MAX_OPEN = 2;
/** The chance (percent) a draw opens two calls together. */
export const CALL_PAIR_PERCENT = 100 / 3;
/** The least hexes between the two calls of a pair. */
export const CALL_PAIR_DISTANCE = 5;
/** A call's hex lies this many hexes from the nearest settlement (or the landing hex). */
export const CALL_HEX_RANGE: readonly [number, number] = [2, 7];
/** The chance (percent) a call, once won, leaves a lead. */
export const CALL_LEAD_PERCENT = 20;
/** Minutes after winning before the lead's call opens ("within two days"). */
export const CALL_LEAD_DELAY: readonly [number, number] = [4 * HOUR, 40 * HOUR];
export const CALL_CHAIN_MAX = 3;
/** A lead's call pays this much more. */
export const CALL_LEAD_PAY = 1.25;
/** The chance (percent) a call in Act II rolls a modifier (never more than one). */
export const CALL_MODIFIER_PERCENT = 50;
/**
 * What a call's guards weigh on auto-resolve, by act, before the archetype's and the twist's own weights: a call is not
 * judged by the general garrison sum, which finds its light patrols a walkover. Set so the act's sensible squad (Act I:
 * five Privates in Mk I, S 276; Act II: five Sergeants in Mk II, S 456) gets about 72 unscouted at Alert tier 2 on a call
 * whose weights are 1, near what the same fights come to by hand.
 */
export const CALL_GUARD_WEIGHT: Readonly<Record<1 | 2, number>> = { 1: 217, 2: 359 };
/** No squad does better than this on a call on auto. */
export const CALL_CHANCE_MAX = 90;
/** A partial success pays this share of the terms. */
export const CALL_PARTIAL_PAY = 0.5;
/** A call that closes while the player is away takes its consequence at this strength. */
export const CALL_AWAY_STRENGTH = 0.5;
/** A squad with no dropship walks home: this many times the walk out, plus the climb back to the ship. */
export const CALL_WALK_FACTOR = 3;
export const CALL_WALK_MINUTES = 60;
/** A squad that walked home rests this many times as long. */
export const CALL_WALK_FATIGUE = 2;
/** A guest who fell on the way is hurt this long (auto-resolve never kills). */
export const CALL_GUEST_INJURY = 8 * HOUR;
/** The guest fights as an untrained rifleman. */
export const CALL_GUEST_MARK = 1;
/** Gear a storm can bare: one of these, when a call's pay says gear. */
export const CALL_GEAR: readonly string[] = ['ammo_pouch', 'plating'];
/** A rare trait one person of a cut-off crew carries: the room specialists. */
export const CALL_RARE_TRAITS: readonly string[] = [
  'steady_hands',
  'born_farmer',
  'tunnel_rat',
  'sharp_mind',
  'camp_cook',
];
