import type { MapDef } from '../../shared/battle/types';
import { M1_SKIRMISH } from './m1_skirmish';
import { M1_SKIRMISH_SMALL } from './m1_skirmish_small';
import { ANVIL_RANGE } from './anvil_range';
import { HANGAR_DECK } from './hangar_deck';

export const MAPS: readonly MapDef[] = [M1_SKIRMISH, M1_SKIRMISH_SMALL];
export { M1_SKIRMISH, M1_SKIRMISH_SMALL, ANVIL_RANGE, HANGAR_DECK };
