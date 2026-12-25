/** Is anything earning Alloys? Read by the colony tip and by the shuttle's salvage rebuild. */
import { getImprovementDef } from '../../data/eden/improvements';
import { REBUILD_ALLOYS } from '../../data/eden/shuttle';
import type { ColonyState } from '../colony/types';
import { crewOf, edenIndex } from './rules';

/** No Mine Shaft aboard (standing or going up), and no Mine on Eden crewed or being built. */
export function nothingMining(s: ColonyState): boolean {
  if (s.rooms.some((r) => r.type === 'mine_shaft')) return false;
  const index = edenIndex(s.eden);
  return !s.eden.settlements.some(
    (st) =>
      st.job?.improvement === 'mine' ||
      [...crewOf(s, st)].some((key) => index.get(key)?.improvement === 'mine'),
  );
}

/** Fewer Alloys than a Mine on Eden costs: too few to start earning more that way. */
export const belowAMine = (alloys: number): boolean => alloys < getImprovementDef('mine').cost;

/**
 * In the story, the full rebuild of a shot-down shuttle must not strand a ship that nothing is mining for: when paying
 * it would leave less than a Mine costs, the salvage rebuild is offered as well.
 */
export const rebuildWouldStrand = (s: ColonyState): boolean =>
  s.campaign.mode === 'story' &&
  nothingMining(s) &&
  belowAMine(s.resources.alloys - REBUILD_ALLOYS);
