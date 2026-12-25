import type { MapDef } from '../../shared/battle/types';
import { defineMap } from './ascii';

/**
 * The Anvil range (M4j; bible: "Trials: live fire"): Steadfast's training ground, the one hand-made map smaller than
 * 56 by 56 that the story plays (32 by 20). Sgt. Hale's range drones are Motes (`M`) and Pickets (`K`) on training
 * charges: a downed Marine is tagged out and never hurt (see `liveFireOutcome`). The squad of three drops into the
 * south-west pocket; three drone pods sit 11 to 24 tiles off, among half cover, crates and a high-ground berm.
 * Legend in src/data/maps/ascii.ts. Not part of `MAPS`: it is a range, not a mission map.
 */
export const ANVIL_RANGE: MapDef = defineMap({
  id: 'anvil_range',
  nameKey: 'map.anvil_range.name',
  mood: 'day',
  rows: [
    '................................',
    '................................',
    '................................',
    '.......D...MM...^^^.............',
    '...........M....^^^...FF........',
    '.........F......................',
    '.............hh............KK...',
    '............................M...',
    '.....hhhh.......................',
    '....................F.....F.....',
    '............D.......F...hhhhh...',
    '...F..........FF................',
    '...F............MM..............',
    '................M........D......',
    '........hhhhh...................',
    '..................hhhhh......~~.',
    '.............................~..',
    '.h....h...hh....................',
    '..SSSS..........................',
    '..____..........................',
  ],
});
