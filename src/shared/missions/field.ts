import type { Mission } from '../colony/types';

/** Everyone a mission has in the field: the squad, then the Cinders who dropped in as reinforcements. */
export const fieldIds = (m: Pick<Mission, 'soldierIds' | 'support'>): string[] => [
  ...new Set([...m.soldierIds, ...(m.support?.reinforce ?? [])]),
];
