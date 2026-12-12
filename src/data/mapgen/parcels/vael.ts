/**
 * The Glass Flats parcels (bible: Biomes): an ordered precursor site, not a scatter of loose cover. Every
 * parcel is a designed piece with a vocabulary of its own:
 *
 *   monolith  `F` slabs in aligned rows with regular gaps          pylon pair  two `F` posts flanking a path
 *   shards    `h` clumps (plus shapes, arcs) set deliberately      ring wall   `F` posts joined by `h` runs
 *   dais      `^` plinth with open ramps                           pool        `~` set in a paved plaza
 *   causeway  paved (`p`) strip between rails of posts and `h`     node        the central landmark tower
 *
 * Zone classes: the rings plot asks for position-specific pieces (`in_n`.. the ring wall bands, `inc_nw`..
 * the ring corners, `axo_n`.. the outer gates), each baked from one canonical drawing by `around()`; fields,
 * outer corners, causeway runs and the like are orientation-free. Neighbouring parcels meet at open rims so the
 * site always connects; pylon posts stand on a rim only where it faces a paved causeway.
 * Surfaces: fused glass `x`, paved `p` for causeways and plazas, dust `d` round pools and at the human camps.
 */
import { transformParcel } from '../../../shared/mapgen/blueprint';
import type { Rotation } from '../../../shared/mapgen/blueprint';
import type { ParcelDef } from '../../../shared/mapgen/types';
import { Stamp } from './paint';

const B = 'vael_site';

function vael(
  id: string,
  w: number,
  h: number,
  seed: number,
  draw: (st: Stamp) => void,
  opts: { zones: readonly string[]; weight?: number; kind?: 'vael' | 'yard' },
): ParcelDef {
  const st = new Stamp(w, h, seed, 'x');
  draw(st);
  return st.build({
    id,
    kind: opts.kind ?? 'vael',
    biome: B,
    zones: opts.zones,
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

/** Bake one quarter-turn orientation of a canonical piece into its own fixed parcel (north, east, south, west). */
function around(def: ParcelDef, rot: Rotation, id: string, zone: string): ParcelDef {
  const v = transformParcel(def, rot, false);
  return {
    ...def,
    id,
    rows: v.rows,
    ...(v.surfaces ? { surfaces: v.surfaces } : {}),
    entrances: v.entrances,
    sockets: v.sockets,
    zones: [zone],
    fixedOrientation: true,
  };
}
const SIDES = ['n', 'e', 's', 'w'] as const;
function fourWays(def: ParcelDef, prefix: string, ids = def.id): ParcelDef[] {
  return SIDES.map((s, i) => around(def, i as Rotation, `${ids}_${s}`, `${prefix}_${s}`));
}
const CORNERS = ['nw', 'ne', 'se', 'sw'] as const;
function fourCorners(def: ParcelDef, prefix: string): ParcelDef[] {
  return CORNERS.map((c, i) => around(def, i as Rotation, `${def.id}_${c}`, `${prefix}_${c}`));
}

// ---------- Drawing vocabulary ----------

/** A rect and its mirror images across both axes of the stamp. */
function quad(st: Stamp, x: number, y: number, w: number, h: number, ch: string): void {
  const X = st.w - x - w;
  const Y = st.h - y - h;
  st.rect(x, y, w, h, ch).rect(X, y, w, h, ch).rect(x, Y, w, h, ch).rect(X, Y, w, h, ch);
}
/** Shard clump: a plus of half-cover tiles centred on (cx, cy). */
function plus(st: Stamp, cx: number, cy: number): void {
  st.put(cx, cy, 'h')
    .put(cx - 1, cy, 'h')
    .put(cx + 1, cy, 'h')
    .put(cx, cy - 1, 'h');
  st.put(cx, cy + 1, 'h');
}
/** Shard pair on a diagonal (a fallen crystal). */
function slant(st: Stamp, x: number, y: number, dx: 1 | -1 = 1): void {
  st.put(x, y, 'h').put(x + dx, y + 1, 'h');
}
/** A pylon pair flanking a path: posts `len` tall, `gap` apart. Horizontal path when `along` is 'x'. */
function pylonPair(
  st: Stamp,
  x: number,
  y: number,
  gap: number,
  len: number,
  along: 'x' | 'y' = 'y',
): void {
  if (along === 'y') st.rect(x, y, 1, len, 'F').rect(x + gap + 1, y, 1, len, 'F');
  else st.rect(x, y, len, 1, 'F').rect(x, y + gap + 1, len, 1, 'F');
}

// ---------- The central node ----------

/**
 * The central node: a hollow Vael tower (2x2 shrine, one door south) where the four paved causeways meet,
 * pylon pairs flanking each arm, a monolith at each corner, pools in two quadrants and a clearing for a pod
 * in the other two. Symmetric, so any orientation reads the same.
 */
export const VAEL_NODE = vael(
  'vael_node',
  16,
  16,
  231,
  (st) => {
    st.surf(6, 0, 4, 16, 'p').surf(0, 6, 16, 4, 'p').surfEllipse(7.5, 7.5, 6.5, 6.5, 'p');
    st.pod(4, 4, '2').pod(11, 11, '2');
    st.rect(6, 6, 4, 4, 'F').rect(7, 7, 2, 2, '.').rect(7, 9, 2, 1, '.');
    st.mark(7, 7, 'L', 2, 2).mark(7, 11, 'T').mark(12, 8, 'C');
    quad(st, 1, 1, 2, 2, 'F');
    pylonPair(st, 5, 1, 4, 2);
    st.rect(5, 13, 1, 2, 'F').rect(10, 13, 1, 2, 'F');
    st.rect(1, 5, 2, 1, 'F').rect(1, 10, 2, 1, 'F').rect(13, 5, 2, 1, 'F').rect(13, 10, 2, 1, 'F');
    st.blob(12.2, 3.6, 1.7, 1.7, '~', 0.05).blob(3.4, 11.8, 1.7, 1.7, '~', 0.05);
    st.surfEllipse(12.2, 3.6, 3, 3, 'd').surfEllipse(3.4, 11.8, 3, 3, 'd');
    st.surfEllipse(12.2, 3.6, 2.2, 2.2, 'x').surfEllipse(3.4, 11.8, 2.2, 2.2, 'x');
    st.clearEdge();
    st.rect(1, 6, 1, 1, '.');
  },
  { zones: ['core'] },
);

/** Alternate node: the tower stands on a dais ringed by shard clumps; two pods in the corners. */
export const VAEL_NODE_DAIS = vael(
  'vael_node_dais',
  16,
  16,
  232,
  (st) => {
    st.surf(6, 0, 4, 16, 'p').surf(0, 6, 16, 4, 'p').surfEllipse(7.5, 7.5, 6.5, 6.5, 'p');
    st.pod(3, 3, '2').pod(12, 12, '2');
    st.rect(5, 5, 6, 6, '^').rect(6, 6, 4, 4, 'F').rect(7, 7, 2, 2, '.').rect(7, 9, 2, 1, '.');
    st.mark(7, 7, 'L', 2, 2).mark(7, 11, 'T').mark(12, 7, 'C');
    plus(st, 12, 3);
    plus(st, 3, 12);
    st.rect(4, 2, 1, 2, 'F').rect(11, 2, 1, 2, 'F').rect(4, 12, 1, 2, 'F').rect(11, 12, 1, 2, 'F');
    st.rect(2, 4, 2, 1, 'F').rect(2, 11, 2, 1, 'F').rect(12, 4, 2, 1, 'F').rect(12, 11, 2, 1, 'F');
    st.clearEdge();
  },
  { zones: ['core'] },
);

// ---------- The ring wall (inner ring) ----------

/**
 * One side of the ring wall, drawn for the north side (outward is up, the paved causeway ring lies above, the
 * node below). The wall runs along row 3 as `F` ends and `h` runs, broken by a four-wide gate flanked by
 * tall pylon posts where the radial causeway passes, and by two narrow breaks near the corners.
 */
function wallBand(id: string, variant: 0 | 1): ParcelDef {
  return vael(
    id,
    16,
    8,
    300 + variant,
    (st) => {
      st.surf(6, 0, 4, 8, 'p');
      // The wall: F at the ends of each run, h between, gate at 6..9, breaks at 0..1 and 14..15.
      const wall = variant === 0 ? 'FhhF....FhhF' : 'FhhF....FhhF';
      const start = 2;
      st.put(0, 3, 'F').put(1, 3, 'h').put(14, 3, 'h').put(15, 3, 'F');
      [...wall].forEach((c, i) => {
        if (c !== '.') st.put(start + i, 3, c);
      });
      // Tall gate posts and the outer pair flanking the radial path.

      st.rect(5, 0, 1, 2, 'F').rect(10, 0, 1, 2, 'F');
      if (variant === 0) {
        // Inside the wall: shard arcs either side of the path.
        plus(st, 2, 5);
        plus(st, 13, 5);
      } else {
        st.put(3, 5, 'h').put(2, 6, 'h').put(1, 5, 'h').put(12, 5, 'h').put(13, 6, 'h');
        st.put(14, 5, 'h');
        st.rect(1, 1, 2, 1, 'F').rect(13, 1, 2, 1, 'F');
      }
      st.clearEdge();
      st.put(5, 0, 'F').put(5, 1, 'F').put(10, 0, 'F').put(10, 1, 'F');
      st.put(0, 3, 'F').put(15, 3, 'F');
    },
    { zones: ['in_band'], weight: 1 },
  );
}
const WALL_BAND_A = wallBand('wall_band_a', 0);
const WALL_BAND_B = wallBand('wall_band_b', 1);

/**
 * A corner of the ring wall (north-west drawn): a squat tower where the wall turns, arms of `F`/`h` running
 * east and south to the breaks beside the bands, and a shard clump inside the ring.
 */
const WALL_CORNER = vael(
  'wall_corner',
  8,
  8,
  310,
  (st) => {
    st.rect(2, 2, 2, 2, 'F');
    st.put(4, 3, 'F');
    st.put(3, 4, 'F');
    st.mark(5, 5, 'L');
    st.put(6, 5, 'h').put(5, 6, 'h');
    st.clearEdge();
    st.put(7, 3, 'F').put(3, 7, 'F');
  },
  { zones: ['in_corner'] },
);

// ---------- Outer ring ----------

/** The outer gate (north drawn, outward up): the radial causeway meets the map edge between two pylon pairs. */
const OUTER_GATE = vael(
  'outer_gate',
  8,
  8,
  320,
  (st) => {
    st.surf(2, 0, 4, 8, 'p');
    pylonPair(st, 1, 1, 4, 3);
    st.put(0, 6, 'h').put(7, 6, 'h').put(0, 5, 'h').put(7, 5, 'h');
    st.rect(1, 6, 1, 1, 'h').rect(6, 6, 1, 1, 'h');
    st.clearEdge();
  },
  { zones: ['axo'] },
);

const OUTER_GATE_B = vael(
  'outer_gate_b',
  8,
  8,
  321,
  (st) => {
    st.surf(2, 0, 4, 8, 'p');
    st.rect(1, 0, 1, 2, 'F').rect(6, 0, 1, 2, 'F');
    st.rect(1, 3, 1, 2, 'F').rect(6, 3, 1, 2, 'F');
    st.put(0, 7, 'h').put(7, 7, 'h');
    st.clearEdge();
    st.put(1, 0, 'F').put(6, 0, 'F');
  },
  { zones: ['axo'] },
);

/** Outer corners: an obelisk ringed by shards, or a clearing with four corner posts. */
export const OBELISK = vael(
  'obelisk',
  8,
  8,
  321,
  (st) => {
    st.rect(3, 3, 2, 2, 'F').put(2, 2, 'h').put(5, 2, 'h').put(2, 5, 'h').put(5, 5, 'h');
    st.mark(3, 5, 'L');
    st.clearEdge();
  },
  { zones: ['outc'], weight: 1 },
);

export const CORNER_CLEARING = vael(
  'corner_clearing',
  8,
  8,
  322,
  (st) => {
    st.pod(4, 4, '2');
    quad(st, 1, 1, 1, 2, 'F');
    st.clearEdge();
  },
  { zones: ['outc'], weight: 1.2 },
);

// ---------- Fields (16x8, any orientation) ----------

/** Rows of 2-wide monoliths, aligned columns with regular gaps; the back row staggered half a step. */
export const COLONNADE = vael(
  'colonnade',
  16,
  8,
  330,
  (st) => {
    for (const x of [1, 5, 9, 13]) st.rect(x, 1, 2, 1, 'F');
    for (const x of [3, 7, 11]) st.rect(x, 6, 2, 1, 'F');
    st.surf(0, 3, 16, 2, 'p');
    plus(st, 8, 4);
    st.mark(2, 3, 'C');
    st.clearEdge();
  },
  { zones: ['field'] },
);

/** A paved avenue between pylon pairs, with a clearing in the middle. */
export const AVENUE = vael(
  'avenue',
  16,
  8,
  331,
  (st) => {
    st.surf(0, 3, 16, 2, 'p').surf(6, 2, 4, 4, 'p');
    st.pod(8, 4, '2');
    for (const x of [2, 5, 10, 13]) st.rect(x, 1, 1, 2, 'F').rect(x, 5, 1, 2, 'F');
    st.clearEdge();
  },
  { zones: ['field'], weight: 1.2 },
);

/** Three crystal clumps in a triangle, each a deliberate plus of shards. */
export const SHARD_GARDEN = vael(
  'shard_garden',
  16,
  8,
  332,
  (st) => {
    plus(st, 3, 2);
    plus(st, 12, 2);
    plus(st, 8, 5);
    slant(st, 6, 1);
    slant(st, 10, 1, -1);
    st.rect(1, 5, 1, 2, 'F').rect(14, 5, 1, 2, 'F');
    st.mark(7, 3, 'E', 2, 1);
    st.clearEdge();
  },
  { zones: ['field'] },
);

/** An energy pool set in a paved plaza, a post at each end and shard arcs along the long sides. */
export const POOL_PLAZA = vael(
  'pool_plaza',
  16,
  8,
  333,
  (st) => {
    st.surf(3, 1, 10, 6, 'p');
    st.blob(7.5, 3.5, 3.2, 1.6, '~', 0.05);
    st.surfEllipse(7.5, 3.5, 4.6, 2.6, 'd');
    st.rect(2, 2, 1, 4, 'F').rect(13, 2, 1, 4, 'F');
    st.put(5, 0, 'h').put(6, 0, 'h').put(9, 7, 'h').put(10, 7, 'h');
    st.put(5, 7, 'h').put(6, 7, 'h').put(9, 0, 'h').put(10, 0, 'h');
    st.mark(7, 6, 'E', 2, 1);
    st.clearEdge();
  },
  { zones: ['field'] },
);

/** A low dais with a ramp at each end, flanked by post pairs. */
export const DAIS_FIELD = vael(
  'dais_field',
  16,
  8,
  334,
  (st) => {
    st.rect(4, 2, 8, 4, '^').surf(4, 2, 8, 4, 'p');
    st.rect(4, 1, 1, 1, 'F').rect(11, 1, 1, 1, 'F').rect(4, 6, 1, 1, 'F').rect(11, 6, 1, 1, 'F');
    for (const x of [6, 7, 8, 9]) st.put(x, 1, 'h').put(x, 6, 'h');
    st.mark(7, 3, 'T', 2, 1);
    st.pod(2, 4, '2').pod(13, 4, '2');
    st.clearEdge();
  },
  { zones: ['field'], weight: 1.1 },
);

// ---------- Plazas (16x16, any orientation): used by the causeway plot ----------

/** A circle of eight monoliths round a pool: the inner ring of the old rites. */
export const MONOLITH_CIRCLE = vael(
  'monolith_circle',
  16,
  16,
  340,
  (st) => {
    st.surfEllipse(7.5, 7.5, 6.5, 6.5, 'p');
    st.pod(2, 2, '2').pod(13, 13, '2');
    quad(st, 10, 1, 2, 2, 'F');
    quad(st, 13, 4, 2, 2, 'F');
    st.rect(6, 6, 4, 4, '.');
    st.blob(7.5, 7.5, 1.9, 1.9, '~', 0.05);
    st.mark(7, 4, 'C');
    st.mark(8, 12, 'T');
    st.clearEdge();
  },
  { zones: ['plaza'], weight: 1.2 },
);

/** A big pool in a paved plaza with pylon pairs along two sides and a clump of shards in each corner. */
export const POOL_COURT = vael(
  'pool_court',
  16,
  16,
  341,
  (st) => {
    st.surfEllipse(7.5, 7.5, 7, 7, 'p');
    st.blob(7.5, 7.5, 3.6, 3.6, '~', 0.08);
    st.surfEllipse(7.5, 7.5, 5, 5, 'd');
    st.surfEllipse(7.5, 7.5, 3.4, 3.4, 'x');
    st.pod(3, 3, '2').pod(12, 12, '2');
    for (const y of [2, 12]) pylonPair(st, 5, y, 4, 2);
    for (const x of [2, 12]) pylonPair(st, x, 5, 4, 2, 'x');
    plus(st, 13, 3);
    plus(st, 2, 13);
    st.mark(7, 1, 'E', 2, 1);
    st.mark(12, 8, 'T');
    st.clearEdge();
  },
  { zones: ['plaza'], weight: 1.1 },
);

/** A raised plinth with ramps on four sides, corner posts and shard clumps at its feet. */
export const DAIS_PLAZA = vael(
  'dais_plaza',
  16,
  16,
  342,
  (st) => {
    st.surfEllipse(7.5, 7.5, 7, 7, 'p');
    st.pod(2, 2, '2').pod(13, 13, '2');
    st.rect(4, 4, 8, 8, '^');
    for (const [x, y] of [
      [4, 4],
      [11, 4],
      [4, 11],
      [11, 11],
    ] as const)
      st.put(x, y, 'F');
    for (const x of [6, 7, 8, 9]) st.put(x, 4, 'h').put(x, 11, 'h');
    st.mark(7, 7, 'T', 2, 2);
    st.mark(7, 9, 'L');
    plus(st, 13, 2);
    plus(st, 2, 13);
    st.clearEdge();
  },
  { zones: ['plaza'] },
);

// ---------- Causeway (the causeway plot) ----------

/**
 * A walled causeway run (8x16, any orientation; drawn along x): a four-wide paved strip between rails of
 * `F` posts and `h` runs, with a crossing every so often where the rails open between taller posts.
 */
function run(id: string, seed: number, raised: boolean, crossing: boolean): ParcelDef {
  return vael(
    id,
    16,
    8,
    seed,
    (st) => {
      st.surf(0, 2, 16, 4, 'p');
      if (raised) st.rect(0, 2, 16, 4, '^');
      for (let x = 0; x < 16; x++) {
        const post = x % 4 === 1;
        st.put(x, 1, post ? 'F' : 'h').put(x, 6, post ? 'F' : 'h');
      }
      if (crossing) {
        for (let x = 6; x <= 9; x++) st.put(x, 1, '.').put(x, 6, '.');
        st.rect(5, 0, 1, 2, 'F')
          .rect(10, 0, 1, 2, 'F')
          .rect(5, 6, 1, 2, 'F')
          .rect(10, 6, 1, 2, 'F');
        st.surf(6, 0, 4, 8, 'p');
      }
      if (raised) for (let y = 2; y < 6; y++) st.put(0, y, '.').put(15, y, '.');
      st.clearEdge();
      if (!crossing) {
        // Keep the rails open at the rim of the run where it meets its neighbours.
        st.put(0, 1, 'F').put(0, 6, 'F');
      }
    },
    { zones: ['cw_run'] },
  );
}
export const CAUSEWAY_FLAT = run('causeway_flat', 350, false, false);
export const CAUSEWAY_GATE = run('causeway_gate', 351, false, true);
export const CAUSEWAY_RAISED = run('causeway_raised', 352, true, false);
export const CAUSEWAY_RAISED_GATE = run('causeway_raised_gate', 353, true, true);

/** The causeway hub (8x8): a raised dais across the strip, a tower of posts at each corner, a landmark at its heart. */
export const CAUSEWAY_HUB = vael(
  'causeway_hub',
  8,
  8,
  355,
  (st) => {
    st.surf(0, 2, 8, 4, 'p').surf(2, 0, 4, 8, 'p');
    st.rect(2, 2, 4, 4, '^');
    st.rect(2, 2, 1, 1, 'F').rect(5, 2, 1, 1, 'F').rect(2, 5, 1, 1, 'F').rect(5, 5, 1, 1, 'F');
    st.mark(3, 3, 'L', 2, 2);
    st.rect(0, 0, 2, 2, 'F').rect(6, 0, 2, 2, 'F').rect(0, 6, 2, 2, 'F').rect(6, 6, 2, 2, 'F');
    st.clearEdge();
  },
  { zones: ['cw_hub'] },
);

/** The two ends of the causeway (8x8): a gatehouse of paired pylons where the strip meets the rim. */
export const CAUSEWAY_HEAD = vael(
  'causeway_head',
  8,
  8,
  356,
  (st) => {
    st.surf(0, 2, 8, 4, 'p');
    st.rect(1, 1, 1, 1, 'F').rect(1, 6, 1, 1, 'F').rect(5, 1, 1, 1, 'F').rect(5, 6, 1, 1, 'F');
    st.rect(2, 1, 2, 1, 'h').rect(2, 6, 2, 1, 'h').rect(6, 1, 1, 1, 'h').rect(6, 6, 1, 1, 'h');
    st.rect(0, 0, 1, 2, 'F').rect(0, 6, 1, 2, 'F');
    st.clearEdge();
    st.put(0, 0, 'F').put(0, 1, 'F').put(0, 6, 'F').put(0, 7, 'F');
  },
  { zones: ['cw_head'] },
);

// ---------- Human salvage camps ----------

function camp(
  id: string,
  w: number,
  h: number,
  seed: number,
  draw: (st: Stamp) => void,
  weight = 1,
): ParcelDef {
  return vael(
    id,
    w,
    h,
    seed,
    (st) => {
      st.surf(0, 0, w, h, 'd');
      draw(st);
      st.clearEdge();
    },
    { zones: ['camp'], kind: 'yard', weight },
  );
}

export const SALVAGE_CAMP = camp(
  'salvage_camp',
  16,
  16,
  251,
  (st) => {
    st.building(
      1,
      1,
      7,
      5,
      [
        [4, 5],
        [7, 3],
      ],
      { windows: [[3, 1]], floor: 'd' },
    );
    st.put(4, 3, 'F');
    st.mark(2, 3, 'T');
    st.mark(5, 2, '1', 2, 1);
    st.rect(11, 2, 3, 2, 'F').rect(11, 5, 2, 1, 'h');
    st.rect(2, 10, 4, 2, 'F').rect(2, 13, 2, 1, 'h');
    st.mark(8, 8, 'E', 3, 3);
    st.mark(13, 12, 'X', 2, 2);
    st.mark(7, 13, 'C');
    st.rect(6, 7, 1, 1, 'h').put(11, 8, 'h').put(5, 9, 'h');
    st.pod(12, 8, '3');
    st.pod(4, 8, '3');
  },
  1.3,
);

export const SALVAGE_STRIP = camp(
  'salvage_strip',
  8,
  16,
  252,
  (st) => {
    st.building(1, 2, 6, 5, [[3, 6]], { windows: [[4, 2]], floor: 'd' });
    st.mark(3, 4, 'T');
    st.rect(1, 10, 3, 2, 'F').put(5, 11, 'h').put(5, 9, 'h');
    st.mark(5, 13, 'X', 2, 2);
    st.pod(4, 9, '3');
  },
  1.1,
);

export const SALVAGE_STACK = camp('salvage_stack', 8, 8, 253, (st) => {
  st.rect(1, 1, 3, 2, 'F').rect(5, 4, 2, 3, 'F').put(2, 5, 'h').put(6, 1, 'h');
  st.mark(2, 3, 'C');
});

// ---------- Landing pockets ----------

export const LZ_SALVAGE = (() => {
  const st = new Stamp(16, 16, 261, 'd');
  st.rect(0, 0, 16, 16, 'F').rect(1, 1, 14, 14, '.').rect(1, 15, 14, 1, '.');
  st.surf(1, 1, 14, 15, 'd');
  st.mark(3, 3, 'Z', 8, 5);
  st.rect(1, 13, 3, 2, 'F').rect(12, 13, 3, 2, 'F').rect(11, 2, 3, 2, 'F');
  st.put(2, 9, 'h').put(13, 8, 'h').put(7, 11, 'h').put(5, 12, 'h');
  return st.build({ id: 'lz_salvage', kind: 'lz', biome: B, zones: [] });
})();

export const LZ_SALVAGE_WIDE = (() => {
  const st = new Stamp(8, 16, 262, 'd');
  st.rect(0, 0, 8, 16, 'F').rect(1, 1, 6, 14, '.').rect(1, 15, 6, 1, '.');
  st.surf(1, 1, 6, 15, 'd');
  st.mark(1, 3, 'Z', 5, 4);
  st.put(6, 9, 'h').put(1, 10, 'h').put(5, 12, 'h').put(2, 13, 'h').rect(5, 7, 2, 1, 'F');
  return st.build({ id: 'lz_salvage_wide', kind: 'lz', biome: B, zones: [] });
})();

export const VAEL_PARCELS: readonly ParcelDef[] = [
  VAEL_NODE,
  VAEL_NODE_DAIS,
  ...[WALL_BAND_A, WALL_BAND_B].flatMap((d) => fourWays(d, 'in')),
  ...fourCorners(WALL_CORNER, 'inc'),
  ...fourWays(OUTER_GATE, 'axo'),
  ...fourWays(OUTER_GATE_B, 'axo'),
  OBELISK,
  CORNER_CLEARING,
  COLONNADE,
  AVENUE,
  SHARD_GARDEN,
  POOL_PLAZA,
  DAIS_FIELD,
  MONOLITH_CIRCLE,
  POOL_COURT,
  DAIS_PLAZA,
  CAUSEWAY_FLAT,
  CAUSEWAY_GATE,
  CAUSEWAY_RAISED,
  CAUSEWAY_RAISED_GATE,
  CAUSEWAY_HUB,
  CAUSEWAY_HEAD,
  SALVAGE_CAMP,
  SALVAGE_STRIP,
  SALVAGE_STACK,
  LZ_SALVAGE,
  LZ_SALVAGE_WIDE,
];
