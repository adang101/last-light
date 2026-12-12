/**
 * Ashfall Canyon parcels (bible: Biomes). Zone classes: `floor` (canyon floor and side pockets), `wash` (the
 * dry wash between two mesas, also takes the small floor stamps), `mesa` (high-ground shelves with ramps) and
 * `cliff` (rock mass with a walkable fringe on one side). Surfaces are mostly bare rock `r` with dust `d`.
 */
import type { ParcelDef } from '../../../shared/mapgen/types';
import { Stamp } from './paint';

const B = 'canyon';
const FLOOR = ['floor'];
const FLOOR_WASH = ['floor', 'wash'];

/** Dust drifts over the bare rock. */
function dust(st: Stamp, n: number): Stamp {
  for (let i = 0; i < n; i++)
    st.surfEllipse(
      st.rng.int(0, st.w - 1),
      st.rng.int(0, st.h - 1),
      st.rng.int(2, 4),
      st.rng.int(2, 3),
      'd',
    );
  return st;
}

/** Boulders (full cover blobs) and loose rock (half cover) on the floor. */
function boulders(
  id: string,
  w: number,
  h: number,
  seed: number,
  big: number,
  small: number,
  opts: {
    pods?: [number, number][];
    zones?: readonly string[];
    weight?: number;
    dust?: number;
    marks?: (st: Stamp) => void;
  } = {},
): ParcelDef {
  const st = dust(new Stamp(w, h, seed, 'r'), opts.dust ?? 3);
  for (const [x, y] of opts.pods ?? []) st.pod(x, y, '2');
  for (let i = 0; i < big; i++) {
    const rx = st.rng.int(1, 2);
    const ry = st.rng.int(1, 2);
    st.blob(st.rng.int(2, w - 3), st.rng.int(2, h - 3), rx + 0.6, ry + 0.4, 'F', 0.25);
  }
  st.scatter('h', small, { gap: 1 });
  st.clearEdge();
  opts.marks?.(st);
  return st.build({
    id,
    kind: 'wilds',
    biome: B,
    zones: opts.zones ?? FLOOR_WASH,
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

export const CANYON_BOULDERS_A = boulders('canyon_boulders_a', 8, 8, 1, 2, 3);
export const CANYON_BOULDERS_B = boulders('canyon_boulders_b', 8, 8, 2, 3, 2, { dust: 2 });

export const CANYON_SCRUB = (() => {
  const st = dust(new Stamp(8, 8, 3, 'r'), 4);
  st.surfEllipse(3, 4, 3, 2, 'g').surfEllipse(6, 2, 1.5, 1.5, 'g');
  st.mark(1, 1, 's', 3, 2);
  st.scatter('h', 3, { gap: 1 });
  st.blob(5.5, 5.5, 1.3, 1.1, 'F', 0.2);
  st.clearEdge();
  return st.build({ id: 'canyon_scrub', kind: 'wilds', biome: B, zones: FLOOR_WASH, weight: 0.8 });
})();

export const CANYON_OUTCROP = (() => {
  const st = dust(new Stamp(8, 8, 4, 'r'), 2);
  st.blob(3.5, 3.5, 2.3, 2, 'F', 0.3);
  st.mark(3, 3, 'L');
  st.scatter('h', 3, { gap: 1 });
  st.clearEdge();
  return st.build({ id: 'canyon_outcrop', kind: 'wilds', biome: B, zones: FLOOR_WASH });
})();

export const CANYON_BOULDER_FIELD = boulders('canyon_boulder_field', 8, 16, 5, 4, 5, {
  pods: [[4, 11]],
  zones: FLOOR_WASH,
  marks: (st) => st.mark(4, 3, 'T').mark(1, 5, 'E', 2, 2),
});

export const CANYON_SCRUB_FLATS = (() => {
  const st = dust(new Stamp(8, 16, 6, 'r'), 5);
  st.surfEllipse(4, 5, 3.5, 3, 'g').surfEllipse(3, 12, 3, 2, 'g');
  st.blob(2.5, 3, 1.6, 1.6, 'F', 0.25).blob(5.5, 10, 1.6, 1.8, 'F', 0.25);
  st.pod(4, 8, '2');
  st.mark(5, 13, 'C');
  st.mark(1, 13, 'X', 2, 2);
  st.scatter('h', 6, { gap: 1 });
  st.mark(1, 4, 's', 3, 2);
  st.clearEdge();
  return st.build({ id: 'canyon_scrub_flats', kind: 'wilds', biome: B, zones: FLOOR_WASH });
})();

/** A pair of tents, a container office and a work lamp: the small miners' camp. Walk-in container. */
export const MINERS_CAMP_SMALL = (() => {
  const st = new Stamp(8, 16, 7, 'd');
  st.surf(0, 0, 8, 16, 'r').surfEllipse(4, 8, 4, 6, 'd');
  st.building(1, 2, 6, 5, [[3, 6]], { windows: [[4, 2]], floor: 'd' });
  st.put(2, 3, 'h').put(5, 3, 'h');
  st.mark(3, 4, 'T');
  st.mark(4, 4, '1', 2, 1);
  st.building(1, 10, 3, 4, [[2, 10]], { floor: 'd' });
  st.rect(5, 11, 2, 1, 'h').put(6, 13, 'h');
  st.pod(5, 9, '2');
  st.mark(6, 7, 's');
  st.clearEdge();
  return st.build({ id: 'miners_camp_small', kind: 'yard', biome: B, zones: FLOOR });
})();

export const CANYON_BOULDER_FIELD_BIG = boulders('canyon_boulder_field_big', 16, 16, 8, 8, 9, {
  pods: [
    [4, 11],
    [12, 4],
  ],
  zones: FLOOR,
  dust: 5,
  marks: (st) => st.mark(8, 9, 'X', 2, 2).mark(8, 2, 'L'),
});

/** The wrecked lander: a hull to fight through, a terminal inside and a tail fin to navigate by. */
export const WRECKED_LANDER = (() => {
  const st = dust(new Stamp(16, 16, 9, 'r'), 4);
  // Hull: a long walk-in building, doorways on the long sides and at the broken nose.
  st.building(
    3,
    3,
    10,
    7,
    [
      [7, 3],
      [3, 6],
      [12, 6],
      [7, 9],
    ],
    {
      windows: [
        [5, 3],
        [9, 3],
        [5, 9],
        [9, 9],
      ],
      floor: 'd',
    },
  );
  st.put(7, 5, 'F').put(8, 5, 'F').put(7, 7, 'h').put(9, 7, 'h');
  st.mark(5, 6, 'T');
  st.mark(10, 6, '1', 2, 1);
  // Tail fin and scorched debris.
  st.rect(14, 5, 1, 4, 'F');
  st.mark(14, 6, 'L');
  st.rect(1, 12, 2, 1, 'h').put(5, 12, 'h').put(11, 13, 'h').rect(13, 12, 2, 1, 'h');
  st.pod(3, 13, '2');
  st.pod(11, 1, '2');
  st.mark(8, 12, 'C');
  st.mark(0, 8, 's', 2, 2);
  st.clearEdge();
  return st.build({ id: 'wrecked_lander', kind: 'wilds', biome: B, zones: FLOOR, weight: 1.2 });
})();

/** The miners' camp: office, tents, ore carts and a rope-off yard to defend. */
export const MINERS_CAMP = (() => {
  const st = new Stamp(16, 16, 10, 'd');
  st.surf(0, 0, 16, 16, 'r').surfEllipse(8, 8, 7, 7, 'd');
  st.building(
    1,
    1,
    7,
    5,
    [
      [4, 5],
      [7, 3],
    ],
    {
      windows: [
        [3, 1],
        [5, 1],
      ],
      floor: 'd',
    },
  );
  st.mark(2, 3, 'T');
  st.mark(5, 3, '1', 1, 2);
  st.building(11, 1, 4, 4, [[12, 4]], { floor: 'd' });
  st.building(11, 10, 4, 4, [[11, 11]], { floor: 'd' });
  st.rect(2, 9, 4, 2, 'F').rect(2, 12, 3, 1, 'h');
  st.mark(8, 7, 'E', 3, 3);
  st.rect(7, 6, 1, 1, 'h').rect(11, 8, 1, 1, 'h').put(7, 11, 'h');
  st.mark(13, 7, 'C');
  st.mark(8, 13, 'X', 3, 2);
  st.pod(4, 8, '3');
  st.pod(9, 1, '2');
  st.mark(0, 12, 's', 2, 3);
  st.clearEdge('nesw');
  return st.build({ id: 'miners_camp', kind: 'yard', biome: B, zones: FLOOR, weight: 1.1 });
})();

/** Standing spires: a landmark you can see across the canyon. */
export const CANYON_ROCK_GARDEN = (() => {
  const st = dust(new Stamp(16, 16, 11, 'r'), 5);
  st.blob(7.5, 7.5, 2.2, 3, 'F', 0.15);
  st.mark(8, 6, 'L');
  st.blob(3, 3, 1.5, 1.5, 'F', 0.2)
    .blob(12.5, 12, 1.8, 1.4, 'F', 0.2)
    .blob(12, 3.5, 1.2, 1.6, 'F', 0.2);
  st.pod(3, 11, '2');
  st.pod(12, 8, '2');
  st.mark(5, 14, 'T');
  st.scatter('h', 9, { gap: 1 });
  st.mark(1, 6, 's', 2, 2);
  st.clearEdge();
  return st.build({ id: 'canyon_rock_garden', kind: 'wilds', biome: B, zones: FLOOR });
})();

/** Dry washes: a gravel bed with rock lips on the banks; the bed runs along the long axis. */
export const DRY_WASH_STRIP = (() => {
  const st = new Stamp(8, 16, 12, 'r');
  st.surf(1, 0, 6, 16, 'd');
  st.cliff('w', 1, 1).cliff('e', 1, 1);
  st.blob(4, 5, 1.5, 1.4, 'h', 0.3).blob(3.5, 11, 1.4, 1.6, 'F', 0.3);
  st.pod(4, 8, '2');
  st.scatter('h', 4, { gap: 1 });
  st.clearEdge('ns');
  return st.build({
    id: 'dry_wash_strip',
    kind: 'wilds',
    biome: B,
    zones: ['wash'],
    strict: true,
    weight: 1.5,
  });
})();

export const DRY_WASH_WIDE = (() => {
  const st = new Stamp(16, 16, 13, 'r');
  st.surf(0, 4, 16, 8, 'd');
  st.cliff('n', 2, 1).cliff('s', 2, 1);
  st.blob(4, 8, 2, 1.2, 'F', 0.3).blob(11, 7, 1.6, 1.4, 'F', 0.3).blob(8, 9.5, 1.2, 1, 'h', 0.3);
  st.pod(3, 6, '2');
  st.pod(13, 9, '2');
  st.mark(8, 6, 'C');
  st.mark(1, 11, 'E', 2, 2);
  st.scatter('h', 6, { gap: 1, region: [0, 4, 16, 8] });
  st.clearEdge();
  return st.build({ id: 'dry_wash_wide', kind: 'wilds', biome: B, zones: ['wash'], weight: 1.2 });
})();

// ---------- Corridors: the winding floor itself (walled on the sides that lead nowhere) ----------

/** Walled canyon floor: `open` lists the sides left open ('n' 'e' 's' 'w'); the rest are cliff. */
function corridor(
  id: string,
  w: number,
  h: number,
  seed: number,
  open: string,
  opts: {
    wall?: number;
    boulders?: number;
    pods?: [number, number][];
    marks?: (st: Stamp) => void;
    weight?: number;
  } = {},
): ParcelDef {
  const st = dust(new Stamp(w, h, seed, 'r'), 3);
  const wall = opts.wall ?? 2;
  for (const side of ['n', 'e', 's', 'w'] as const)
    if (!open.includes(side)) st.cliff(side, wall, 1);
  for (const [x, y] of opts.pods ?? []) st.pod(x, y, '2');
  opts.marks?.(st);
  st.scatter('h', Math.round((w * h) / 20), { gap: 1 });
  for (let i = 0; i < (opts.boulders ?? 1); i++)
    st.blob(st.rng.int(3, w - 4), st.rng.int(3, h - 4), 1.4, 1.2, 'F', 0.3);
  st.clearEdge(open);
  return st.build({
    id,
    kind: 'wilds',
    biome: B,
    zones: FLOOR_WASH,
    strict: true,
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

export const CANYON_PASS = corridor('canyon_pass', 8, 8, 30, 'ns', { weight: 1.6 });
export const CANYON_BEND = corridor('canyon_bend', 8, 8, 31, 'ne', { weight: 1.6 });
export const CANYON_NOOK = corridor('canyon_nook', 8, 8, 32, 'n', {
  weight: 1.2,
  boulders: 0,
  marks: (st) => st.mark(3, 5, 'C'),
});
export const CANYON_GORGE = corridor('canyon_gorge', 8, 16, 33, 'ns', {
  weight: 1.6,
  boulders: 2,
  pods: [[4, 8]],
});
export const CANYON_GORGE_CAMP = corridor('canyon_gorge_camp', 8, 16, 34, 'ns', {
  weight: 1.2,
  boulders: 1,
  marks: (st) => st.mark(4, 12, 'T').mark(2, 4, 'E', 3, 2),
});

// ---------- Mesas: raised ground reached by ramps ----------

/**
 * Mesa shelf: a plateau (`^`) ringed by cliff (`F`), reached by `ramps` (high-ground tiles running down through
 * the cliff face) to a flat foot along the south edge; the generator turns the foot to face the canyon floor.
 */
function mesa(
  id: string,
  w: number,
  h: number,
  seed: number,
  opts: {
    ramps: number[];
    cover?: number;
    pods?: [number, number][];
    marks?: (st: Stamp) => void;
    weight?: number;
  },
): ParcelDef {
  const st = new Stamp(w, h, seed, 'r');
  const top = h - 4;
  st.rect(0, 0, w, h, 'F');
  st.rect(1, 1, w - 2, top, '^');
  st.rect(1, h - 1, w - 2, 1, '.');
  for (const rx of opts.ramps) st.rect(rx, top, 2, h - 1 - top, '^');
  for (const [x, y] of opts.pods ?? [])
    st.mark(x - 1, y - 1, '2', 3, 3).reserve(x - 2, y - 2, 5, 5);
  opts.marks?.(st);
  for (let i = 0; i < (opts.cover ?? 5); i++)
    st.scatter(i % 3 === 0 ? 'F' : 'h', 1, { gap: 1, region: [1, 1, w - 2, top] });
  st.surf(1, 3, w - 2, h - 4, 'd').surf(1, 1, w - 2, 2, 'r');
  return st.build({
    id,
    kind: 'wilds',
    biome: B,
    zones: ['mesa'],
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

export const MESA_KNOB = mesa('mesa_knob', 8, 8, 14, {
  ramps: [3],
  cover: 1,
  weight: 0.8,
  marks: (st) => st.mark(5, 2, 'L'),
});
export const MESA_SHELF_LONG = mesa('mesa_shelf_long', 16, 8, 24, {
  ramps: [6],
  cover: 3,
  weight: 0.9,
});
export const MESA_SHELF = mesa('mesa_shelf', 8, 16, 15, {
  ramps: [3],
  cover: 4,
  pods: [[4, 5]],
  marks: (st) => st.mark(4, 10, 'L'),
});
export const MESA_SHELF_WIDE = mesa('mesa_shelf_wide', 16, 16, 16, {
  ramps: [3, 11],
  cover: 9,
  pods: [[6, 5]],
  marks: (st) => st.mark(12, 4, 'C'),
});
export const MESA_BUTTE = mesa('mesa_butte', 16, 16, 17, {
  ramps: [7],
  cover: 6,
  weight: 1.2,
  pods: [
    [4, 8],
    [12, 5],
  ],
  marks: (st) => {
    st.rect(7, 3, 2, 2, 'F');
    st.mark(8, 6, 'T');
    st.mark(8, 1, 'L');
  },
});

// ---------- Cliffs: rock mass with a walkable fringe on one side (turned to face the floor) ----------

function cliffWall(
  id: string,
  w: number,
  h: number,
  seed: number,
  depth: number,
  notch = false,
  weight?: number,
): ParcelDef {
  const st = new Stamp(w, h, seed, 'r');
  st.cliff('n', depth, 1);
  st.surf(0, depth, w, h - depth, 'd');
  st.surf(0, 0, w, depth, 'r');
  st.rect(0, h - 2, w, 2, '.');
  st.scatter('h', Math.round(w / 4), { region: [0, depth + 1, w, h - depth - 2], gap: 1 });
  if (notch) st.rect(w >> 1, depth - 2, 2, 3, '.');
  return st.build({ id, kind: 'wilds', biome: B, zones: ['cliff'], ...(weight ? { weight } : {}) });
}
export const CLIFF_WALL_A = cliffWall('cliff_wall_a', 8, 8, 18, 5);
export const CLIFF_WALL_B = cliffWall('cliff_wall_b', 8, 8, 19, 5, true);
export const CLIFF_WALL_C = cliffWall('cliff_wall_c', 8, 16, 20, 11);
export const CLIFF_WALL_D = cliffWall('cliff_wall_d', 8, 16, 21, 10, true);
export const CLIFF_WALL_E = cliffWall('cliff_wall_e', 16, 8, 25, 5);
export const CLIFF_WALL_F = cliffWall('cliff_wall_f', 16, 8, 26, 5, true);

// ---------- Landing pockets ----------

/** Landing pocket: walled in, one wide mouth along the south side (the generator turns it to face the canyon). */
export const LZ_CANYON_POCKET = (() => {
  const st = new Stamp(16, 16, 22, 'r');
  st.rect(0, 0, 16, 16, 'F').rect(1, 1, 14, 14, '.').rect(1, 15, 14, 1, '.');
  st.mark(3, 3, 'Z', 8, 5);
  st.surf(1, 1, 14, 15, 'd');
  st.rect(12, 2, 2, 1, 'h').put(2, 10, 'h').put(13, 12, 'h').put(5, 11, 'h');
  st.blob(13, 6, 1.4, 1.6, 'F', 0.2);
  st.rect(1, 13, 3, 2, 'F').rect(12, 13, 3, 2, 'F');
  return st.build({ id: 'lz_canyon_pocket', kind: 'lz', biome: B, zones: [] });
})();

export const LZ_CANYON_LEDGE = (() => {
  const st = new Stamp(8, 16, 23, 'r');
  st.rect(0, 0, 8, 16, 'F').rect(1, 1, 6, 14, '.').rect(1, 15, 6, 1, '.');
  st.mark(1, 3, 'Z', 5, 4);
  st.surf(1, 1, 6, 15, 'd');
  st.put(6, 9, 'h').put(1, 10, 'h').put(5, 12, 'h').put(2, 13, 'h');
  st.rect(5, 7, 2, 1, 'F');
  return st.build({ id: 'lz_canyon_ledge', kind: 'lz', biome: B, zones: [] });
})();

export const CANYON_PARCELS: readonly ParcelDef[] = [
  CANYON_PASS,
  CANYON_BEND,
  CANYON_NOOK,
  CANYON_GORGE,
  CANYON_GORGE_CAMP,
  CANYON_BOULDERS_A,
  CANYON_BOULDERS_B,
  CANYON_SCRUB,
  CANYON_OUTCROP,
  CANYON_BOULDER_FIELD,
  CANYON_SCRUB_FLATS,
  MINERS_CAMP_SMALL,
  CANYON_BOULDER_FIELD_BIG,
  WRECKED_LANDER,
  MINERS_CAMP,
  CANYON_ROCK_GARDEN,
  DRY_WASH_STRIP,
  DRY_WASH_WIDE,
  MESA_KNOB,
  MESA_SHELF,
  MESA_SHELF_LONG,
  MESA_SHELF_WIDE,
  MESA_BUTTE,
  CLIFF_WALL_A,
  CLIFF_WALL_B,
  CLIFF_WALL_C,
  CLIFF_WALL_D,
  CLIFF_WALL_E,
  CLIFF_WALL_F,
  LZ_CANYON_POCKET,
  LZ_CANYON_LEDGE,
];
