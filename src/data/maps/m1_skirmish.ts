import type { MapDef } from '../../shared/battle/types';
import { defineMap } from './ascii';

/**
 * M1 skirmish, 24x24 (legend in src/data/maps/ascii.ts). The squad drops into a walled landing pocket
 * in the south-west corner; everything else is fog. Six pods, none visible from the pocket:
 *
 *  - Wrecked colony (west-centre): two walk-in prefab buildings (doorways, windows, crates inside) on a
 *    crate-lined street. Dormant Motes inside the west building.
 *  - Graveyard (north-west): wrecked vehicles, a hazard seep. Dormant Motes among the wrecks.
 *  - Ash flat (south-east): open, sparse crates, dangerous to cross. A Mote patrol loops across it.
 *  - Ridge (east-centre): high-ground plateau with ramps on the south face; a Warden and Skitter hold the top.
 *  - Monolith field (north-east): Vael pillars, energy pools, high-ground daises. A Warden and Skitter guard the
 *    middle, a swarm of Motes sits at the far north edge.
 */
export const M1_SKIRMISH: MapDef = defineMap({
  id: 'm1_skirmish',
  nameKey: 'map.m1_skirmish.name',
  mood: 'day',
  rows: [
    '..........F.M.Mh.^^^....',
    '..h....F..h..FM....F.h..',
    '...F.h...hF.h.h.F..K...h',
    'h...h.h.F....h...WF.~F..',
    '.F.M.M.h~..h..F.~~.h~.^.',
    '...hMF..~.F..~.h.F...^^.',
    '..F...h.h.F.F...h.~.F...',
    'hFFhF..FFhF..FhF..hFhFhF',
    '............Fh..........',
    '.FFhF.h.FhFFh..F^^hh^F.F',
    '.FMMF..DF..FF.h^F^^^^^F.',
    '.F.M.......h.h.^^hWh^h.F',
    '.h.hFh..Fh.FF.h^^^^KF^F.',
    '.F.FF..hFF.Fhh.^^^^^^F.F',
    '.....D..FF.FF.FhF..hFhF.',
    '.h..F.h....h............',
    '.D.h.h..Fh.....h..~.h...',
    '..h.......h..h......D...',
    'FhF..FhFF.....D......h..',
    '.______.h..h...F.h......',
    '._h__h_.....F......F.Mh.',
    '._SSSS_.......h.....MM..',
    '.__h__h.h.h.~......h.F..',
    '........F.......h.......',
  ],
  buildings: [
    { x: 1, y: 9, w: 4, h: 5 },
    { x: 8, y: 9, w: 4, h: 5 },
  ],
  surfaces: [
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp....gggggggggg',
    'pppppp=ppp..............',
    '========================',
    '......=.......pppppppppp',
    '......=.......pppppppppp',
    '......=.......pppppppppp',
    '......=.......pppppppppp',
    '......=.......pppppppppp',
    '......=.......pppppppppp',
    '========================',
    '========================',
    '......=...dddddddddddddd',
    '......=...dddddddddddddd',
    '.ppppppp..dddddddddddddd',
    '.ppppppp..dddddddddddddd',
    '.ppppppp..dddddddddddddd',
    '.ppppppp..dddddddddddddd',
    '..........dddddddddddddd',
  ],
  patrols: [
    {
      at: { x: 21, y: 20 },
      waypoints: [
        { x: 21, y: 19 },
        { x: 16, y: 21 },
        { x: 15, y: 17 },
        { x: 21, y: 16 },
      ],
    },
  ],
});
