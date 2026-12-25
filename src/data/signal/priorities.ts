/**
 * Production priorities (bible: "Production priorities"): ship-wide, five of them. Each pulls idle colonists toward a
 * family of rooms. Quiet (Act II's) sends them to dampening first.
 */
import type { PriorityId, RoomTypeId } from '../../shared/colony/types';

export const PRIORITY_IDS: readonly PriorityId[] = ['food', 'industry', 'war', 'science', 'quiet'];
/** The most priorities set at once. */
export const MAX_PRIORITIES = 3;

export const PRIORITY_ROOMS: Readonly<Record<PriorityId, readonly RoomTypeId[]>> = {
  food: ['hydroponics', 'mess_hall'],
  industry: ['mine_shaft', 'fabricator', 'foundry'],
  war: ['barracks', 'training_range', 'armory', 'point_defense', 'shield_array'],
  science: ['lab', 'medbay'],
  quiet: ['dampener_core'],
};
export const PRIORITY_FROM_ACT: Readonly<Record<PriorityId, number>> = {
  food: 1,
  industry: 1,
  war: 1,
  science: 1,
  quiet: 2,
};
