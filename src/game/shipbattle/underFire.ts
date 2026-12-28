/**
 * What somebody on their feet does while the ship is under fire (no Phaser): brace where a shot is about to land, and
 * with no post to hold, hurry across the room, take cover, and look out. Each has their own beat, so a room never
 * moves as one.
 */
export type Bearing = 'brace' | 'hurry' | 'cover' | 'watch' | null;

export const BEAT_MS = 3200;
export const HURRY_MS = 1000;
export const COVER_MS = 2300;
/** A warning this close (ticks) sends everybody in the room down; those at a post hold on until the last second. */
export const BRACE_IDLE = 40;
export const BRACE_POSTED = 12;

export function bearing(o: {
  /** Ticks until a shot lands in their room, or null. */
  warned: number | null;
  posted: boolean;
  /** Shots are coming, or one has just landed. */
  underFire: boolean;
  time: number;
  /** Their own offset into the beat. */
  seed: number;
}): Bearing {
  if (o.warned !== null && o.warned <= (o.posted ? BRACE_POSTED : BRACE_IDLE)) return 'brace';
  if (o.posted || !o.underFire) return null;
  const at = (o.time + o.seed * 571) % BEAT_MS;
  return at < HURRY_MS ? 'hurry' : at < COVER_MS ? 'cover' : 'watch';
}
