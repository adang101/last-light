/** The store's state and grant types (M4i). */

/**
 * What the colony carries about the store. Absent until the server first switches the store on, so a colony with the
 * store off is exactly the colony it was before. The server rewrites it on every sync; a client cannot upload state.
 */
export interface StoreState {
  /** The server's switch: present only while the store is open. */
  on?: true;
  /** A purchase verifier is configured. */
  buy?: true;
  /** An ad verifier is configured. */
  adsOn?: true;
  /** Rewarded ads verified on server day `day` (for the screens; the database holds the cap). */
  ads?: { day: number; used: number };
  /** Grant ids already applied that the server may not have marked yet: what makes a grant land once. */
  applied?: string[];
}

/** A verified purchase or ad view waiting to reach the colony. */
export interface Grant {
  id: string;
  kind: 'cryo' | 'ad_speed';
  /** Cryo-stock to add (`cryo`). */
  cryo: number;
  /** The timer an ad's speed-up was asked for (`ad_speed`). */
  timer?: string;
}

/** A speed-up's record on a timer that is kept as an end minute (healing, repairs, rebuilds). Never mutated. */
export interface SpeedLedger {
  /** The timer's full length in minutes, fixed at its first speed-up. */
  full: number;
  /** Minutes speed-ups have removed so far. */
  removed: number;
  /** The end minute it was left at. A later end minute is a new timer (a new injury). */
  until: number;
}
