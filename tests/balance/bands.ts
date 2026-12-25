/**
 * The bands the M4 balance report holds the game to, each with where the bible asks for it. The report prints them
 * beside what it measures, and `tests/balance/drift.test.ts` holds a few seeds of each to them.
 */
export interface Band {
  least: number;
  most: number;
  from: string;
}

const band = (least: number, most: number, from: string): Band => ({ least, most, from });

/** Sessions to finish each act: the gates (every seed, and the median). */
export const ACT_SESSIONS = {
  act1: { every: band(1, 20, 'M3e gate'), median: band(15, 17, 'M3e gate') },
  act2: { every: band(1, 32, 'M4g gate'), median: band(21, 26, 'M4g gate') },
} as const;

/** Calls by hand, each kind over its twists (bible: M4k, "the aim of most pairings in 55 to 80"). */
export const CALL_HAND = band(55, 80, 'M4k');

/** The Plough by the squad that goes (bible: "The Plough in the engine"; `tests/campaign/plough.test.ts`). */
export const PLOUGH = {
  recruits: band(0, 9, 'plough.test'),
  recruits_mk2: band(20, 100, 'plough.test'),
  unprepared: band(35, 55, 'plough.test'),
  prepared: band(60, 85, 'plough.test'),
  mk3: band(86, 100, 'plough.test'),
} as const;

/** Kel-Vas by hand (bible: "Battles by hand"): the squad the Act I player brings, and the same five well prepared. */
export const KEL_VAS = band(45, 65, 'hand play');
export const KEL_VAS_PREPARED = band(65, 85, 'hand play');

/** An ordinary mission by hand where Auto offers 85% or more (bible: "Battles by hand"). */
export const PLAIN_HAND = band(55, 80, 'hand play');
/** An assault: about in line with Auto, never under this in Act I. */
export const ASSAULT_HAND = band(15, 55, 'hand play');

/** Auto on a call never passes the cap (bible: M4k). */
export const CALL_AUTO = band(0, 90, 'M4k cap');

/** Half the width of a 95% interval for a rate in percent over `n` trials. */
export const margin = (percent: number, n: number): number => {
  const p = Math.min(0.95, Math.max(0.05, percent / 100));
  return Math.round(196 * Math.sqrt((p * (1 - p)) / Math.max(1, n)));
};

/** Outside its band by more than the margin. */
export const outside = (percent: number, n: number, b: Band): boolean =>
  percent + margin(percent, n) < b.least || percent - margin(percent, n) > b.most;
