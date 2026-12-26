import type { MapDef } from '../../shared/battle/types';
import { defineMap } from './ascii';

/**
 * The hangar deck (M4k part 3, docs/prologue-script.md step 4): the Ember's own hangar with a neat round hole cut in the
 * outer door, hand made on the Anvil range's pattern and size class (32 by 20). Three Marines start in the south-west corner
 * against Motes (`M`) and Pickets (`K`, the rules' `skitter`), and the deck teaches in the order the script does:
 *
 *   move       ten open tiles between the start and the first crates, with nothing that can see them
 *   cover      low crates across the way, a tile or two short of where the first lone Mote can be seen
 *   flank      the loader and the crates by it hide the second pod from the west only: a lane runs round the south
 *   overwatch  the last pod comes in from the hole through the gap between K-01 and the crates
 *
 * The burnt K-01 and K-02, three tiles each, break the sight lines. Legend in src/data/maps/ascii.ts; what stands where is
 * in HANGAR_SITES, which the board theme draws from. Not part of `MAPS`: it is the story's, not a mission map.
 */
export const HANGAR_DECK: MapDef = defineMap({
  id: 'hangar_deck',
  nameKey: 'map.hangar_deck.name',
  mood: 'dusk',
  rows: [
    'FFFFFFFFFFFFFFFFFFFFFFF...FFFFFF',
    'F......D........................',
    'F..........F................hh..',
    'F....hh....F...........MM..h....',
    'F.......................K....D..',
    'F.............FFF...............',
    'F......D..h.....................',
    'F.........h.......h.hh......FF..',
    'F...................hFMK........',
    'F..hhh..............hh..........',
    'F........F......................',
    'F........F......D......hhh......',
    'F........F..FF..................',
    'F..................F............',
    'F....hh........M...F......D.....',
    'F...........F.hh................',
    'F.hh...hh...F........hh...hh....',
    'F...............................',
    'FSSSS......hh......D............',
    'F____...........................',
  ],
});

/** What the tiles of the hangar are, for the board (art only; the rules read the map alone). */
export const HANGAR_SITES = {
  /** The hole in the outer door: its open tiles, on row 0. */
  hole: { x0: 23, x1: 25, y: 0 },
  /** The outer door's panels either side of it. */
  door: { x0: 17, x1: 31 },
  /** The wrecked Kindlings, tail to nose. */
  boats: [
    { n: 1, x: 14, y: 5, along: 'x' },
    { n: 2, x: 9, y: 10, along: 'y' },
  ],
  /** The loader: its body, and the forks on the tile west of it with their load. */
  loader: { x: 21, y: 8 },
  /** The launch rails, along the deck to the door. */
  rails: [23, 25],
  /** Where the cut disc of door fell, scorched. */
  scorch: { x: 24, y: 1, r: 3 },
} as const;
