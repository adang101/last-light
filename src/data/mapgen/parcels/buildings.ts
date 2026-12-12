import { parcel } from './dsl';

/**
 * Walk-in buildings and solid blocks of the colony outskirts. Walk-in: perimeter `F` wall, `h` window, `.`
 * doorway; inside, `F` inner walls with doorway gaps and `h` crates. Marker letters are explained in dsl.ts.
 */

export const B_SHOP = parcel({
  id: 'b_shop',
  kind: 'building',
  entrances: 'se',
  buildings: [[0, 0, 8, 8]],
  rows: [
    'FFhFFhFF', //
    'F..F...F',
    'F..F.T.F',
    'F......F',
    'FF.FFF.F',
    'Fh.hh..F',
    'F...1...',
    'FFh..hFF',
  ],
});

export const B_RELAY = parcel({
  id: 'b_relay',
  kind: 'building',
  entrances: 'sw',
  buildings: [[0, 0, 8, 8]],
  weight: 0.8,
  rows: [
    'FFFhhFFF', //
    'Fh....hF',
    'F..T...F',
    '.......F',
    'F.hFFh.F',
    'F...1..F',
    'Fh....hF',
    'FFF..FFF',
  ],
});

export const B_CLINIC = parcel({
  id: 'b_clinic',
  kind: 'building',
  entrances: 'wes',
  buildings: [[0, 0, 16, 8]],
  rows: [
    'FFhFFFhFFFhFFFhF', //
    'F...F...F...F..F',
    'F.R.F...F.h.F..F',
    'F...F...F..TF..F',
    'FF.FFF.FFF.FF.FF',
    'F...hh.1hh.....F',
    '................',
    'FFh..hFFFFh..hFF',
  ],
});

export const B_WAREHOUSE_A = parcel({
  id: 'b_warehouse_a',
  kind: 'building',
  entrances: 'ws',
  buildings: [[0, 0, 16, 16]],
  rows: [
    'FFFFhFFFFFFFhFFF', //
    'F........F.....F',
    'F........F...T.F',
    'F.hh.hh..F.....F',
    'F..............F',
    'F.hh.hh..F.h...F',
    'F........FFF.FFF',
    'F......L.......F',
    'F.hhh..hh..hhh.F',
    '.......1.......F',
    'F..............F',
    'F.hhh..hh..hhh.F',
    'F..............F',
    'F.C.........1..F',
    'F..............F',
    'FFhF..FFFhF..hFF',
  ],
});

export const B_WAREHOUSE_B = parcel({
  id: 'b_warehouse_b',
  kind: 'building',
  entrances: 'wes',
  buildings: [[0, 0, 16, 8]],
  rows: [
    'FFFhFFFFFFFFhFFF', //
    'F....F.........F',
    'F.T..F..hh..hh.F',
    'F....F.........F',
    'FF.FFF.........F',
    'F.......h..h...F',
    '.......1........',
    'FFFh..FFFFFF..hF',
  ],
});

export const B_DEPOT = parcel({
  id: 'b_depot',
  kind: 'building',
  entrances: 'wes',
  buildings: [[0, 0, 16, 16]],
  rows: [
    'FFFFFhFFFFFFhFFF', //
    'F..............F',
    'F.hh....hh..FF.F',
    'F.hh....hh..FF.F',
    'F..............F',
    '.......1........',
    'F..hh......hh..F',
    'F..............F',
    'F..............F',
    'FF.FFFFF.FFFF.FF',
    'F....F.....F...F',
    'F.T..F..1..F...F',
    'F....F.....F...F',
    'FF.FFFFF.FFFF.FF',
    'F............C.F',
    'FFhF..FFFFFF..hF',
  ],
});

export const B_APARTMENTS = parcel({
  id: 'b_apartments',
  kind: 'building',
  entrances: 'sw',
  buildings: [[0, 0, 8, 16]],
  rows: [
    'FFhFFhFF', //
    'F..F...F',
    'Fh.F..hF',
    'F......F',
    'FF.FFFFF',
    'F......F',
    '....1..F',
    'FFFFF.FF',
    'F..F...F',
    'Fh.F.T.F',
    'F......F',
    'FF.FFFFF',
    'F..F...F',
    'F..F.h.F',
    'F......F',
    'FFh..hFF',
  ],
});

export const B_OFFICE = parcel({
  id: 'b_office',
  kind: 'building',
  entrances: 'wes',
  buildings: [[0, 0, 16, 8]],
  rows: [
    'FhhFFhhFFhhFFhhF', //
    'F....F.....F...F',
    'F.hh.F.....F.T.F',
    'F....F.....F...F',
    'FF.FFFFF.FFFF.FF',
    'F..hh....hh....F',
    '.......1........',
    'FFFhh.FFFF.hhFFF',
  ],
});

export const B_WORKSHOP = parcel({
  id: 'b_workshop',
  kind: 'building',
  entrances: 'sw',
  buildings: [[0, 0, 8, 16]],
  rows: [
    'FFhFFhFF', //
    'F......F',
    'F.hh...F',
    'F.hh...F',
    'F......F',
    '.......F',
    'F......F',
    'F...hh.F',
    'F..1hh.F',
    'F......F',
    'FFF.FFFF',
    'F...F..F',
    'F.C.F.TF',
    'F...F..F',
    'F......F',
    'FFh..hFF',
  ],
});

export const B_HALL = parcel({
  id: 'b_hall',
  kind: 'building',
  entrances: 'sw',
  buildings: [[0, 0, 16, 16]],
  weight: 0.9,
  rows: [
    'FFFFhFFhhFFhFFFF', //
    'F...F......F...F',
    'F.C.F..hh..F.T.F',
    'F...F......F...F',
    'FF.FF......FF.FF',
    'F..............F',
    'F.hhh......hhh.F',
    'F.hhh......hhh.F',
    'F..............F',
    'F.hhh......hhh.F',
    'F.hhh..1...hhh.F',
    'F.hhh......hhh.F',
    'F..............F',
    '.......L.......F',
    'F..............F',
    'FFhFFF..FFFFhFFF',
  ],
});

export const B_HOUSE_YARD = parcel({
  id: 'b_house_yard',
  kind: 'building',
  entrances: 'nes',
  buildings: [[0, 0, 8, 8]],
  rows: [
    'FFhFFhFF........', //
    'F..F...F.ss.....',
    'F..F.T.F.ss..h..',
    'F......F........',
    'FF.FFF.F....3...',
    'Fh.hh..F.h......',
    'F...1...........',
    'FFh..hFF....hh..',
  ],
});

// ---------- Solid blocks (roofed masses without interiors) ----------

export const SOLID_DOCK = parcel({
  id: 'solid_dock',
  kind: 'building',
  entrances: 's',
  weight: 0.7,
  rows: [
    'FFFFFFFF', //
    'FFFFFFFF',
    'FFFFFFFF',
    'FFFFFFFF',
    'FFFFFFFF',
    'FFFFFFFF',
    'FF2..hFF',
    'FF....FF',
  ],
});

export const SOLID_ARCADE = parcel({
  id: 'solid_arcade',
  kind: 'building',
  entrances: 's',
  weight: 0.7,
  rows: [
    'FFFFFFFFFFFFFFFF', //
    'FFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFFFFFFFFFFFFFF',
    'FFFF........FFFF',
    'FFF..2h...h....F',
  ],
});

export const SOLID_ALLEY = parcel({
  id: 'solid_alley',
  kind: 'building',
  entrances: 'ns',
  weight: 0.8,
  rows: [
    'FFFFFFF..FFFFFFF', //
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFFh.FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF.2FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF.hFFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
    'FFFFFFF..FFFFFFF',
  ],
});
