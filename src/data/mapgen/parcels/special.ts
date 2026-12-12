import { parcel } from './dsl';

/** Landmarks, the Vael pylon field and the landing pockets. Marker letters are explained in dsl.ts. */

export const WATER_TOWER = parcel({
  id: 'water_tower',
  kind: 'yard',
  entrances: 'nesw',
  weight: 0.7,
  rows: [
    'hhh..hhh', //
    'h.F..F.h',
    'h..3...h',
    '...L....',
    '........',
    'h......h',
    'h.F..F.h',
    'hhh..hhh',
  ],
});

export const CRASHED_SHIP = parcel({
  id: 'crashed_ship',
  kind: 'wilds',
  entrances: 'nesw',
  buildings: [[3, 3, 10, 7]],
  weight: 0.7,
  rows: [
    '................', //
    '..s..........h..',
    '.....h..........',
    '...FFhFFFFhFF...',
    '...F........F...',
    '...F..T.....F...',
    '...F..hh.......L',
    '...F...1..C..F..',
    '...F........F...',
    '...FFhF..FhFF...',
    '................',
    '.h...~~.........',
    '.....~~..3..hh..',
    '..s.............',
    '...........s....',
    '................',
  ],
});

export const VAEL_PYLON = parcel({
  id: 'vael_pylon',
  kind: 'vael',
  entrances: 'nesw',
  weight: 0.6,
  rows: [
    '................', //
    '..F..........F..',
    '.....h....h.....',
    '................',
    '.....^^^^^^.....',
    '.....^^^^^^.....',
    '.F...^^PP^^...F.',
    '.....^^PP^^.....',
    '.....^^^^^^.....',
    '.....^^^^^^.....',
    '................',
    '..F..h....h..F..',
    '.......3........',
    '...s........s...',
    '................',
    '................',
  ],
});

export const LZ_BIG = parcel({
  id: 'lz_big',
  kind: 'lz',
  entrances: 'es',
  rows: [
    'FFFFFFFFFFFFFFFF', //
    'F..............F',
    'F..............F',
    'F..ZZZZZZZ....hF',
    'F..ZZZZZZZ.....F',
    'F..ZZZZZZZ......',
    'F..ZZZZZZZ......',
    'F..ZZZZZZZ....h.',
    'F...............',
    'F..............F',
    'F..............F',
    'F..............F',
    'F..hhh....hhh...',
    'F...............',
    'F..............h',
    'F...............',
  ],
});

export const LZ_WIDE = parcel({
  id: 'lz_wide',
  kind: 'lz',
  entrances: 'es',
  rows: [
    'FFFFFFFFFFFFFFFF', //
    'F..............F',
    'F.ZZZZZZZ.....hF',
    'F.ZZZZZZZ.......',
    'F.ZZZZZZZ.......',
    'F.ZZZZZZZ.....hF',
    'F..............F',
    'F..hh.hh...hh...',
  ],
});

export const LZ_SMALL = parcel({
  id: 'lz_small',
  kind: 'lz',
  entrances: 'es',
  rows: [
    'FFFFFFFF', //
    'F......F',
    'F.ZZZZ..',
    'F.ZZZZ..',
    'F.ZZZZ.F',
    'F......F',
    'Fhh..hh.',
    'F.......',
  ],
});

export const LZ_TALL = parcel({
  id: 'lz_tall',
  kind: 'lz',
  entrances: 'es',
  rows: [
    'FFFFFFFF', //
    'F......F',
    'F.ZZZZ.F',
    'F.ZZZZ.F',
    'F.ZZZZ..',
    'F.ZZZZ..',
    'F.ZZZZ.F',
    'F......F',
    'Fh....hF',
    'F.......',
    'F...hh..',
    'F.......',
    'F..h....',
    'F.......',
    'Fh....h.',
    'F.......',
  ],
});
