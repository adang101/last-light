/** Creating and copying the hangars' craft (free of rules, so the colony state can import it). */
import { KINDLING_NUMBERS } from '../../data/hangar/balance';
import type { HangarState } from '../colony/types';

export const newHangar = (): HangarState => ({
  craft: [],
  kindlings: KINDLING_NUMBERS.map((no) => ({
    no,
    status: 'wreck',
    post: 'stood_down',
    pilot: null,
    until: 0,
  })),
});

export const cloneHangar = (h: HangarState): HangarState => ({
  craft: h.craft.map((c) => ({ ...c })),
  kindlings: h.kindlings.map((k) => ({ ...k })),
});
