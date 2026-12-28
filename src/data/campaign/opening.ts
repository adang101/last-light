/** Numbers of the opening, The Last Burn (bible: M4k part 3). */
import type { ClassId } from '../../shared/types';

/** The three Marines of the hangar deck, in spawn order: two riflemen and a heavy. */
export const HANGAR_CLASSES: readonly ClassId[] = ['rifleman', 'rifleman', 'heavy'];
/**
 * The classes the three join the roster with afterwards: chapter 1 starts with a Marksman, as it always has (the Act I
 * and II missions are balanced on that squad).
 */
export const ROSTER_CLASSES: readonly ClassId[] = ['rifleman', 'marksman', 'heavy'];

/**
 * The number the first of the three lances takes among the vault's incidents. Incidents roll by their number, and
 * the opening has always used this many before the lances: chapter 1 begins from the same place.
 */
export const OPENING_LANCE_ID = 12;
/** ... and the minute of the opening's sub-clock they strike at. */
export const OPENING_LANCE_MINUTE = 17;

/**
 * The hull the Ember brings over Eden. The escape leaves about 12 of 34 and a jump lasts an hour and a half
 * (docs/story-facts.md): the crew patch what they can reach, and no more.
 */
export const EDEN_START_HULL = 24;

/** At Steadfast, with the hull this low the drive catches early (the cutter's own floor). */
export const ESCAPE_CATCH_HULL = 2;

/** What a battle may leave on the ship: no room below this (0 to 100), and no more than this many hurt. */
export const OPENING_ROOM_FLOOR = 70;
export const OPENING_MAX_INJURED = 3;

/**
 * Over Eden the wing breaks when the Dawnbreaker has fired, the Vigil is this far down (percent of hull), or at this
 * tick, whichever is first; from then on a craft falls every `every` ticks.
 */
export const EDEN_COLLAPSE = { every: 12, hullPercent: 50, byTick: 1800 } as const;
