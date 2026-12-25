import type { Mission } from '../colony/types';

/** Everyone a mission has in the field: the squad, the Cinders who dropped in as reinforcements, and a call's guest. */
export const fieldIds = (m: Pick<Mission, 'soldierIds' | 'support' | 'guestId'>): string[] => [
  ...new Set([
    ...m.soldierIds,
    ...(m.support?.reinforce ?? []),
    ...(m.guestId === undefined ? [] : [m.guestId]),
  ]),
];
