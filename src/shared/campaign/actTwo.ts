/**
 * Act II's door (M4a). The story proper (chapters 5 to 8) comes in M4b onwards; this is only the switch that moves a
 * finished Act I colony into Act II, so the research gates, the Detection count and the tests have a state to stand on.
 */
import { EDEN_ACT_TWO_ROOMS, GROUND_WAR_ROOMS } from '../../data/colony/balance';
import type { ColonyState } from '../colony/types';
import { growBoard } from '../eden/regions';
import { ensureSignal } from '../signal/state';
import { activateVigil, unlockRoom } from '../vault/selectors';
import { hasFlag } from './state';

export const ACT_TWO_VIGIL_ID = 'v2';
export const ACT_TWO_FIRST_CHAPTER = 5;

/** Act I is complete and Act II has not started. */
export function canStartActTwo(s: ColonyState): boolean {
  const c = s.campaign;
  return (
    c.mode === 'story' && c.phase === 'complete' && c.act === 1 && hasFlag(c, 'act_1_complete')
  );
}

/**
 * Begin Act II on a finished Act I colony: the act counters move on, a second Vigil appears overhead, and the story
 * waits at chapter 5. Returns false (and changes nothing) when Act I is not done or Act II already began.
 */
export function startActTwo(s: ColonyState, now: number): boolean {
  if (!canStartActTwo(s)) return false;
  const c = s.campaign;
  c.act = 2;
  c.chapter = ACT_TWO_FIRST_CHAPTER;
  c.chapterStartedAt = now;
  if (!c.flags.includes('act_2_started')) c.flags.push('act_2_started');
  s.aegis.act = 2;
  activateVigil(s, ACT_TWO_VIGIL_ID, now);
  // The Signal begins (M4d): Detection at 0 with its grace day, and the Dampener Core opens for building.
  ensureSignal(s, now);
  unlockRoom(s, 'dampener_core');
  // The ground war's rooms (M4e).
  for (const gate of GROUND_WAR_ROOMS) unlockRoom(s, gate);
  // Eden grows (M4f): the new regions, their wrecks, and Act II's two rooms.
  growBoard(s);
  for (const gate of EDEN_ACT_TWO_ROOMS) unlockRoom(s, gate);
  return true;
}
