/**
 * What is outside the ship while the opening runs, read from the campaign alone, so that a colony loaded in any step has
 * the right sky at once: slip nine over Steadfast, the dark between the stars after the jump, and Eden (null: the colony's
 * own backdrop) from the fight over it on. No Phaser; drawn by ./OpeningSky.ts.
 */
import type { CampaignState } from '../../shared/colony';

export interface SkyState {
  place: 'slip' | 'dark';
  /** The dock's power is on. In `slip:1` it goes when the page that says so is closed (`waiting`). */
  lamps: boolean;
  /** The Pale have been seen: stars go out along one edge. */
  fall: boolean;
}

export function openingSky(
  c: Pick<CampaignState, 'mode' | 'opening'>,
  waiting = false,
): SkyState | null {
  const op = c.opening;
  if (!op) return c.mode === 'unstarted' ? { place: 'slip', lamps: true, fall: false } : null;
  if (op.step === 'slip')
    return { place: 'slip', lamps: op.stage === 0 || (op.stage === 1 && waiting), fall: false };
  if (op.step === 'escape') return { place: 'slip', lamps: false, fall: true };
  // she comes out of the jump over Eden with the page that shows it, and the fight follows at once
  if (op.step === 'eden') return { place: 'dark', lamps: false, fall: false };
  return null;
}

/** How many of a row of lamps still burn `ms` after the power went: the far end goes first. */
export const LAMP_ROW_MS = 170;
export const lampsLeft = (n: number, ms: number, reduced: boolean): number =>
  ms < 0 ? n : reduced ? 0 : Math.max(0, n - 1 - Math.floor(ms / LAMP_ROW_MS));
