import { parcel } from './dsl';

/** Open parcels: yards, car parks, plazas, ruins, graveyards, parks. Marker letters are explained in dsl.ts. */

export const YARD_SCRAP = parcel({
  id: 'yard_scrap',
  kind: 'yard',
  entrances: 'nesw',
  rows: [
    'h.......', //
    '..ss..h.',
    '..ss....',
    '....3...',
    '.h......',
    '...hh...',
    '......s.',
    '........',
  ],
});

export const YARD_GARDEN = parcel({
  id: 'yard_garden',
  kind: 'yard',
  entrances: 'nes',
  weight: 0.8,
  rows: [
    'hhh..hhh', //
    'h.......',
    'h.hh..h.',
    'h.......',
    'h.hh..h.',
    'h...3...',
    'h.......',
    'hhh..hhh',
  ],
  surfaces: [
    'dddddddd', //
    'gggggggg',
    'gggggggg',
    'gggggggg',
    'gggggggg',
    'gggggggg',
    'gggggggg',
    'dddddddd',
  ],
});

export const YARD_CONTAINERS = parcel({
  id: 'yard_containers',
  kind: 'yard',
  entrances: 'nesw',
  rows: [
    '....s...........', //
    '.FFFF...FFFF.FF.',
    '.FFFF...FFFF.FF.',
    '.....XXX..h.....',
    '..3..XXX........',
    '.FFFF.FFFF..h...',
    '.FFFF.FFFF......',
    '................',
  ],
});

export const YARD_SANDBAG = parcel({
  id: 'yard_sandbag',
  kind: 'yard',
  entrances: 'nesw',
  weight: 0.8,
  rows: [
    '................', //
    '................',
    '..hhhh....hhhh..',
    '..h..........h..',
    '..h...EEE....h..',
    '..h...EEE....h..',
    '..h...EEE....h..',
    '..h..........h..',
    '..hhhh....hhhh..',
    '................',
    '....3.......3...',
    '...h..hh..h.....',
    '......C.........',
    '..s.........s...',
    '................',
    '................',
  ],
});

export const CARPARK_SMALL = parcel({
  id: 'carpark_small',
  kind: 'carpark',
  entrances: 'nesw',
  rows: [
    '................', //
    '.hh..hh..hh..hh.',
    '......XXXX......',
    '..3...XXXX......',
    '......XXXX......',
    '.hh..hh..hh..hh.',
    '................',
    '...s........s...',
  ],
});

export const CARPARK_BIG = parcel({
  id: 'carpark_big',
  kind: 'carpark',
  entrances: 'nesw',
  rows: [
    '................', //
    '.hh.hh.hh.hh.hh.',
    '................',
    '.hh.hh.hh.hh.hh.',
    '................',
    '..3.............',
    '......XXXX......',
    '......XXXX......',
    '......XXXX....F.',
    '................',
    '.hh.hh.hh.hh.hh.',
    '................',
    '.hh.hh.FF.hh.hh.',
    '................',
    '..s.........s...',
    '................',
  ],
});

export const PLAZA_FOUNTAIN = parcel({
  id: 'plaza_fountain',
  kind: 'plaza',
  entrances: 'nesw',
  rows: [
    '................', //
    '..hh........hh..',
    '................',
    '.............2..',
    '................',
    '.......L........',
    '......hhhh......',
    '......hFFh......',
    '..2...hFFh......',
    '......hhhh......',
    '..........EEE...',
    '..........EEE...',
    '..........EEE...',
    '................',
    '..hh........hh..',
    '................',
  ],
});

export const PLAZA_MARKET = parcel({
  id: 'plaza_market',
  kind: 'plaza',
  entrances: 'nesw',
  rows: [
    '................', //
    '.hhh..hhh..hhh..',
    '................',
    '...2............',
    '.FF..........FF.',
    '.FF..........FF.',
    '................',
    '......EEE.......',
    '......EEE.......',
    '......EEE.......',
    '................',
    '.FF..........FF.',
    '.FF....L.....FF.',
    '............2...',
    '.hhh..hhh..hhh..',
    '................',
  ],
});

export const RUIN_SMALL = parcel({
  id: 'ruin_small',
  kind: 'ruin',
  entrances: 'nesw',
  rows: [
    '.FFFh...', //
    '.F......',
    '.F...hh.',
    '.h......',
    '....ss..',
    '.hh.ss..',
    '......F.',
    '...3..F.',
  ],
});

export const RUIN_WAREHOUSE = parcel({
  id: 'ruin_warehouse',
  kind: 'ruin',
  entrances: 'nesw',
  rows: [
    'FFFF..hFFF..hFFF', //
    'F..............F',
    'F..hh....ss...hF',
    'h......FF.ss....',
    '.......F....hh..',
    'F..3..........hF',
    'F..hh....FF....F',
    'FFF...hFFFF..FFF',
  ],
});

export const RUIN_COURT = parcel({
  id: 'ruin_court',
  kind: 'ruin',
  entrances: 'nesw',
  weight: 0.9,
  rows: [
    'FFFFhFF...FFFhFF', //
    'F..............F',
    'F..FFFF....hh..h',
    'h..F.......s...F',
    '...F....ss.....F',
    'F..F.......3...F',
    'F..............F',
    'F....hh.....FF.F',
    'h........C.....F',
    'F..FF...........',
    'F....EEE.......F',
    'F....EEE.hhh..hF',
    'F....EEE.......F',
    'F..3..........FF',
    'F..............F',
    'FFF..hFFFF...FFF',
  ],
});

export const GRAVEYARD_BIG = parcel({
  id: 'graveyard_big',
  kind: 'graveyard',
  entrances: 'nesw',
  buildings: [[0, 0, 8, 8]],
  rows: [
    'FFFhhFFF........', //
    'F...F..F...h.h..',
    'F.C.F..F........',
    'F...F..F...h.h..',
    'F......F........',
    'F......F...h.h..',
    'F......F........',
    'FFF..FFF...h.h..',
    '................',
    '.h.h.h.h..h.h.h.',
    '................',
    '.h.h.h.h..h.h.h.',
    '.3...EEE....~~..',
    '.h.h.EEE..h.h...',
    '.....EEE........',
    '..s......s......',
  ],
});

export const GRAVEYARD_STRIP = parcel({
  id: 'graveyard_strip',
  kind: 'graveyard',
  entrances: 'nesw',
  rows: [
    'FF..hhFF', //
    '........',
    '.h.h.h..',
    '........',
    '.h.h.h..',
    '..3.....',
    '.h.h.h..',
    '........',
    '.h.h.h..',
    '......~~',
    '.h.h.h..',
    '........',
    '.h.h.h..',
    '..s.....',
    '.h.h.h..',
    '........',
  ],
});

export const PARK_SMALL = parcel({
  id: 'park_small',
  kind: 'park',
  entrances: 'nesw',
  rows: [
    '..F.....', //
    '.....h..',
    '.F.EEE.F',
    '...EEE..',
    '.h.EEE..',
    '..ss.3..',
    '..F...h.',
    '.......F',
  ],
});

export const PARK_LONG = parcel({
  id: 'park_long',
  kind: 'park',
  entrances: 'nesw',
  rows: [
    '..F.......F.....', //
    '.......hh.......',
    '.h..ss..XXX.F...',
    '.....ss.XXX.3...',
    '.F..........h...',
    '...hh....ss.....',
    '.......F...ss..F',
    '..F.............',
  ],
});
