/** Production priorities (bible: "Production priorities"): which rooms idle colonists drift toward first. */
import { PRIORITY_FROM_ACT, PRIORITY_ROOMS } from '../../data/signal/priorities';
import type { ColonyState, RoomTypeId } from '../colony/types';
import { actOfState } from './state';

/**
 * How strongly the colony's priorities pull idle colonists to a room type: the first priority pulls hardest. 0 for a room
 * no priority names. Quiet counts only from Act II, whatever a save says.
 */
export function priorityPull(
  s: Pick<ColonyState, 'priorities' | 'aegis'>,
  type: RoomTypeId,
): number {
  const list = s.priorities;
  if (!list || list.length === 0) return 0;
  const act = actOfState(s);
  for (let i = 0; i < list.length; i++) {
    const id = list[i]!;
    if (act < PRIORITY_FROM_ACT[id]) continue;
    if (PRIORITY_ROOMS[id].includes(type)) return list.length - i;
  }
  return 0;
}
