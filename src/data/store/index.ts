/**
 * The store and rewarded ads (M4i): numbers only. Cryo-stock is the only premium currency; nothing here wins the
 * ground war.
 */

/** The switch's default. The server owns the real value (see `ServerStore`). */
export const STORE_ENABLED_DEFAULT = false;

/** A speed-up costs 1 Cryo-stock for every started block of this many minutes it removes. */
export const SPEED_MINUTES_PER_CRYO = 15;
/** A timer's length can be cut to this share of its full length, never below. */
export const SPEED_FLOOR_DIVISOR = 4;
/** The most Cryo-stock one speed-up action may name (a shape limit, not a price). */
export const SPEED_MAX_CRYO = 100_000;

/** A bought speed-up must be this fresh at the server, in minutes: nothing bought acts while the player is away. */
export const SPEED_MAX_AGE_MINUTES = 5;

/** A rewarded ad gives this much Cryo-stock ... */
export const AD_CRYO = 5;
/** ... or takes this many minutes off one timer, ... */
export const AD_SPEED_MINUTES = 30;
/** ... never more than this share of what is left (1 / divisor). */
export const AD_SPEED_DIVISOR = 2;
/** Rewarded ads a player can take per server (UTC) day. The database's check constraint repeats it. */
export const AD_DAILY_CAP = 5;
/** No ad is offered in the story's first hour (the first session). */
export const AD_FIRST_SESSION_MINUTES = 60;

/**
 * A pack of Cryo-stock. It has no price: prices are the owner's open question, and a price will belong to the payment
 * provider's catalog. `id` is the product id a verified receipt names; the amount granted is always read from here.
 */
export interface CryoPack {
  id: string;
  nameKey: string;
  cryo: number;
  /** No longer for sale. It stays listed, so a late receipt for it is still granted. */
  retired?: boolean;
}

/** Nothing is for sale until packs are configured. */
export const CRYO_PACKS: readonly CryoPack[] = [];
