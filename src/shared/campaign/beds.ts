import { bedCount } from '../colony/core';
import type { ColonyState } from '../colony/types';
import { housingOf } from '../eden/rules';

/** Beds in all: the ship's Quarters and every settlement's housing. */
export const bedCountOf = (s: Pick<ColonyState, 'rooms' | 'eden' | 'research'>): number =>
  bedCount(s.rooms) + s.eden.settlements.reduce((n, st) => n + housingOf(s, st), 0);
