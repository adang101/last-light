/**
 * The Cryo Bay's standard wake (M4f): 25 Cryo-stock thaws 5, 6 or 7 sleepers (by tier) in an hour. It is paid for
 * only when there are beds for all of them. Who wakes comes from the campaign seed and the minute it was ordered.
 */
import { THAW_MINUTES, WAKE_COST_CRYO, WAKE_COUNT } from '../../data/eden/cryo';
import { freeBeds, nextColonistNo } from '../campaign/people';
import { autoAssignColonists } from '../colony/autoassign';
import { generateColonists } from '../colony/colonists';
import type { ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { Rng, seedFromString } from '../rng';

/** How many colonists one standard wake brings at the Cryo Bay's tier. */
export const wakeSize = (s: Pick<ColonyState, 'military'>): number =>
  WAKE_COUNT[s.military.hull.cryo_bay.tier - 1] as number;

/** Why a standard wake cannot be ordered now, or null. */
export function wakeRefusal(s: ColonyState): ColonyErrorKey | null {
  if (s.military.hull.cryo_bay.thawing) return 'colony.error.cryo_busy';
  if (freeBeds(s) < wakeSize(s)) return 'colony.error.cryo_no_beds';
  if (s.resources.cryo < WAKE_COST_CRYO) return 'colony.error.cannot_afford';
  return null;
}

/** Order the wake (the rules checked it): pay now, the sleepers are up in an hour. */
export function orderWake(s: ColonyState, now: number): void {
  s.resources.cryo -= WAKE_COST_CRYO;
  s.military.hull.cryo_bay.thawing = {
    count: wakeSize(s),
    remaining: THAW_MINUTES,
    startedAt: now,
  };
}

/** One minute of thawing. Returns true when colonists joined the crew. */
export function stepCryo(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const bay = s.military.hull.cryo_bay;
  const thaw = bay.thawing;
  if (!thaw) return false;
  thaw.remaining -= 1;
  if (thaw.remaining > 0) return false;
  delete bay.thawing;
  const rng = new Rng(seedFromString(`${s.seed}:cryo:${thaw.startedAt}`));
  const fresh = generateColonists(rng, thaw.count, nextColonistNo(s));
  s.colonists.push(...fresh);
  autoAssignColonists(s, new Set(fresh.map((c) => c.id)));
  events.push({ type: 'wake_done', minute: now, n: fresh.length });
  return true;
}
