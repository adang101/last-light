/**
 * Silverrun Basin parcels (bible: Biomes). Zone classes: `farm` (farmsteads along the road), `field` (crop
 * fields, orchards, paddocks, hedgerows) and `bank` (beside the irrigation channel: pump stations). Surfaces:
 * crop rows `f`, turf `g`, dust `d`, hard standing `p`. Hedges are full cover, fences and hay bales half cover.
 */
import type { ParcelDef } from '../../../shared/mapgen/types';
import { Stamp } from './paint';

const B = 'farmland';
const FARM = ['farm'];
const FIELD = ['field'];

/** A hedge: a line of full cover with gaps (so lanes stay open). */
function hedge(
  st: Stamp,
  x: number,
  y: number,
  len: number,
  vertical: boolean,
  gaps: number[],
): Stamp {
  for (let i = 0; i < len; i++) {
    if (gaps.includes(i)) continue;
    if (vertical) st.put(x, y + i, 'F');
    else st.put(x + i, y, 'F');
  }
  return st;
}
/** A fence: half cover with gaps. */
function fence(
  st: Stamp,
  x: number,
  y: number,
  len: number,
  vertical: boolean,
  gaps: number[],
): Stamp {
  for (let i = 0; i < len; i++) {
    if (gaps.includes(i)) continue;
    if (vertical) st.put(x, y + i, 'h');
    else st.put(x + i, y, 'h');
  }
  return st;
}

function farm(
  id: string,
  w: number,
  h: number,
  seed: number,
  draw: (st: Stamp) => void,
  opts: {
    zones?: readonly string[];
    weight?: number;
    kind?: 'building' | 'yard' | 'park' | 'wilds';
  } = {},
): ParcelDef {
  const st = new Stamp(w, h, seed, 'g');
  draw(st);
  return st.build({
    id,
    kind: opts.kind ?? 'yard',
    biome: B,
    zones: opts.zones ?? FARM,
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

// ---------- Farmsteads ----------

/** The farmhouse: a walk-in house of three rooms behind a hedge and a yard gate. */
export const FARMHOUSE = farm(
  'farmhouse',
  16,
  16,
  101,
  (st) => {
    st.surf(0, 0, 16, 16, 'g').surf(1, 8, 14, 7, 'p');
    st.building(
      2,
      2,
      11,
      7,
      [
        [7, 8],
        [12, 5],
      ],
      {
        windows: [
          [4, 2],
          [7, 2],
          [10, 2],
          [2, 5],
        ],
      },
    );
    st.rect(7, 3, 1, 3, 'F').rect(7, 7, 1, 1, 'F').rect(10, 4, 1, 4, 'F');
    st.put(10, 5, '.').put(7, 6, '.');
    st.mark(4, 5, 'T');
    st.mark(8, 4, '1', 2, 2);
    st.rect(1, 12, 5, 1, 'F');
    hedge(st, 9, 13, 6, false, [2, 3]);
    st.mark(13, 11, 'C');
    st.pod(14, 1, '3');
    st.pod(7, 12, '3');
    st.mark(0, 9, 's', 2, 2);
    st.clearEdge();
  },
  { kind: 'building', weight: 1.2 },
);

/** The barn: a big walk-in building stacked with hay, a cache in the loft end, double doors both ends. */
export const BARN_YARD = farm(
  'barn_yard',
  16,
  16,
  102,
  (st) => {
    st.surf(0, 0, 16, 16, 'd').surf(2, 3, 12, 9, 'p');
    st.building(
      2,
      3,
      12,
      9,
      [
        [7, 11],
        [8, 11],
        [7, 3],
        [8, 3],
      ],
      {
        windows: [
          [4, 3],
          [11, 3],
          [4, 11],
          [11, 11],
        ],
      },
    );
    st.rect(4, 5, 2, 1, 'h').rect(10, 5, 2, 1, 'h').rect(4, 8, 2, 1, 'h').rect(10, 8, 2, 1, 'h');
    st.mark(12, 6, 'C');
    st.mark(6, 6, '1', 3, 2);
    st.mark(5, 14, 'T');
    st.put(1, 13, 'h').put(14, 14, 'h').rect(11, 13, 2, 1, 'h');
    st.pod(11, 10, '3');
    st.pod(2, 14, '3');
    st.mark(1, 4, 's', 1, 4);
    st.clearEdge();
  },
  { kind: 'building', weight: 1.2 },
);

/** The silo: a tall landmark with a feed yard and a tractor shed's worth of cover round it. */
export const SILO_YARD = farm(
  'silo_yard',
  16,
  16,
  103,
  (st) => {
    st.surf(0, 0, 16, 16, 'd').surf(3, 3, 10, 10, 'p');
    st.rect(7, 5, 3, 3, 'F').put(6, 6, 'F').put(10, 6, 'F');
    st.mark(8, 8, 'L');
    st.rect(3, 4, 2, 2, 'F').rect(12, 10, 3, 2, 'F');
    st.rect(2, 10, 3, 1, 'h')
      .put(11, 3, 'h')
      .put(5, 12, 'h')
      .rect(10, 13, 3, 1, 'h')
      .put(13, 6, 'h');
    st.pod(12, 1, '3');
    st.pod(12, 14, '3');
    st.mark(13, 7, 'T');
    st.mark(1, 8, 's', 2, 3);
    st.clearEdge();
  },
  { weight: 1.2 },
);

/** The farmyard: a working yard where the squad can be extracted or hold out; machinery and feed troughs. */
export const FARMYARD = farm(
  'farmyard',
  16,
  16,
  104,
  (st) => {
    st.surf(0, 0, 16, 16, 'p');
    st.building(10, 1, 5, 5, [[12, 5]], {});
    st.rect(2, 4, 4, 2, 'F');
    st.rect(2, 11, 3, 2, 'F').rect(11, 9, 3, 1, 'h').rect(6, 2, 2, 1, 'h');
    st.mark(6, 7, 'E', 4, 3);
    st.mark(6, 13, 'X', 3, 2);
    st.rect(5, 6, 1, 1, 'h').put(10, 8, 'h').put(5, 11, 'h').put(12, 12, 'h');
    st.mark(2, 8, 'C');
    st.pod(13, 12, '3');
    st.pod(4, 1, '3');
    st.mark(0, 13, 's', 2, 2);
    st.clearEdge();
  },
  { weight: 1.2 },
);

export const FARM_SHED = farm(
  'farm_shed',
  8,
  16,
  105,
  (st) => {
    st.surf(0, 0, 8, 16, 'd').surf(1, 2, 6, 5, 'p');
    st.building(1, 2, 6, 5, [[3, 6]], { windows: [[4, 2]] });
    st.put(2, 3, 'h').put(5, 4, 'h');
    st.mark(3, 4, 'T');
    st.rect(1, 10, 3, 1, 'h').rect(5, 12, 2, 1, 'h');
    st.mark(5, 9, 'C');
    st.pod(4, 12, '3');
    st.mark(0, 8, 's', 2, 1);
    st.clearEdge();
  },
  { kind: 'building', weight: 1 },
);

export const HAY_YARD = farm(
  'hay_yard',
  8,
  8,
  106,
  (st) => {
    st.surf(0, 0, 8, 8, 'd');
    st.rect(1, 1, 2, 1, 'h')
      .rect(4, 2, 2, 1, 'h')
      .rect(2, 5, 3, 1, 'h')
      .put(6, 5, 'h')
      .put(6, 1, 'F');
    st.rect(1, 3, 1, 1, 'h');
    st.clearEdge();
  },
  { weight: 1 },
);

export const WELL_YARD = farm(
  'well_yard',
  8,
  8,
  107,
  (st) => {
    st.surf(0, 0, 8, 8, 'p').surf(1, 1, 6, 6, 'p');
    st.rect(3, 3, 2, 2, 'F');
    st.put(1, 5, 'h').put(6, 2, 'h').put(5, 6, 'h');
    st.clearEdge();
  },
  { weight: 0.8 },
);

// ---------- Fields ----------

function crops(
  id: string,
  w: number,
  h: number,
  seed: number,
  draw: (st: Stamp) => void,
  opts: { zones?: readonly string[]; weight?: number; kind?: 'wilds' | 'park' | 'yard' } = {},
): ParcelDef {
  const st = new Stamp(w, h, seed, 'f');
  draw(st);
  return st.build({
    id,
    kind: opts.kind ?? 'wilds',
    biome: B,
    zones: opts.zones ?? FIELD,
    ...(opts.weight ? { weight: opts.weight } : {}),
  });
}

/** Crop rows, hedged on two sides with gates; a hay bale or two for cover and a lane down the middle. */
export const CROP_FIELD_A = crops('crop_field_a', 16, 16, 111, (st) => {
  st.surf(0, 6, 16, 3, 'd');
  hedge(st, 0, 5, 13, false, [2, 3, 4, 9]);
  hedge(st, 12, 5, 11, true, [2, 3, 4, 8]);
  st.pod(4, 9, '3');
  st.pod(10, 5, '3');
  st.mark(2, 1, 'T');
  st.scatter('h', 6, { gap: 1 });
  st.mark(12, 1, 's', 3, 2);
  st.clearEdge();
  st.hedgeRing();
});

export const CROP_FIELD_B = crops('crop_field_b', 16, 16, 112, (st) => {
  hedge(st, 6, 0, 16, true, [1, 2, 3, 9, 10]);
  hedge(st, 0, 10, 6, false, [1, 2]);
  st.rect(10, 11, 2, 2, 'h');
  st.pod(3, 3, '3');
  st.pod(12, 6, '3');
  st.mark(3, 13, 'C');
  st.mark(11, 13, 'X', 3, 2);
  st.scatter('h', 6, { gap: 1 });
  st.clearEdge();
  st.hedgeRing();
});

/** Orchard: rows of trees (full cover) on a loose grid, grass under them. */
export const ORCHARD = crops(
  'orchard',
  16,
  16,
  113,
  (st) => {
    st.surf(0, 0, 16, 16, 'g');
    for (let y = 2; y < 15; y += 3)
      for (let x = 2; x < 15; x += 3) if ((x + y) % 2 === 0 || y === 8) st.put(x + (y % 2), y, 'F');
    st.pod(6, 6, '3');
    st.pod(12, 12, '3');
    st.mark(13, 3, 'C');
    st.mark(1, 8, 's', 1, 3);
    st.clearEdge();
    st.hedgeRing();
  },
  { kind: 'park', weight: 1.1 },
);

/** Paddock: a fenced pen with a feed trough and gates; animals long gone. */
export const PADDOCK = crops(
  'paddock',
  16,
  16,
  114,
  (st) => {
    st.surf(0, 0, 16, 16, 'g').surf(3, 3, 10, 10, 'd');
    fence(st, 3, 3, 10, false, [4, 5]);
    fence(st, 3, 12, 10, false, [7, 8]);
    fence(st, 3, 3, 10, true, [6, 7]);
    fence(st, 12, 3, 10, true, [2, 3]);
    st.rect(6, 6, 3, 1, 'F');
    st.mark(7, 8, 'E', 3, 2);
    st.pod(1, 1, '3');
    st.pod(14, 14, '3');
    st.mark(13, 8, 'C');
    st.mark(1, 6, 'X', 2, 2);
    st.clearEdge();
    st.hedgeRing();
  },
  { kind: 'yard', weight: 1 },
);

export const CROP_STRIP = crops('crop_strip', 8, 16, 115, (st) => {
  hedge(st, 0, 5, 8, false, [2, 3]);
  st.pod(4, 8, '3');
  st.scatter('h', 3, { gap: 1 });
  st.mark(1, 1, 'T');
  st.clearEdge();
  st.hedgeRing();
});

export const HEDGEROW_STRIP = crops('hedgerow_strip', 8, 16, 116, (st) => {
  st.surf(0, 0, 8, 16, 'g');
  hedge(st, 3, 0, 16, true, [3, 4, 9, 10]);
  hedge(st, 4, 7, 4, false, [1]);
  st.pod(6, 12, '3');
  st.mark(1, 6, 'L');
  st.clearEdge();
  st.hedgeRing();
});

export const PADDOCK_STRIP = crops(
  'paddock_strip',
  8,
  16,
  117,
  (st) => {
    st.surf(0, 0, 8, 16, 'g').surf(1, 2, 6, 12, 'd');
    fence(st, 1, 2, 6, false, [2, 3]);
    fence(st, 1, 13, 6, false, [3, 4]);
    fence(st, 1, 2, 12, true, [5, 6]);
    fence(st, 6, 2, 12, true, [8, 9]);
    st.mark(3, 6, 'E', 2, 3);
    st.put(3, 4, 'F');
    st.clearEdge();
  },
  { kind: 'yard' },
);

export const CROP_PLOT = crops('crop_plot', 8, 8, 118, (st) => {
  st.put(3, 3, 'h').put(6, 5, 'h').put(1, 6, 'h');
  st.clearEdge();
  st.hedgeRing();
});

export const HEDGE_PLOT = crops('hedge_plot', 8, 8, 119, (st) => {
  st.surf(0, 0, 8, 8, 'g');
  hedge(st, 1, 2, 6, false, [2, 3]);
  hedge(st, 5, 3, 4, true, [1]);
  st.clearEdge();
  st.hedgeRing();
});

export const HAYSTACK_PLOT = crops('haystack_plot', 8, 8, 120, (st) => {
  st.surf(0, 0, 8, 8, 'd');
  st.rect(2, 2, 2, 2, 'F').put(5, 5, 'h').put(5, 2, 'h').put(2, 6, 'h');
  st.clearEdge();
});

// ---------- Pump stations (beside the irrigation channel) ----------

/** Pump station: a small pump house with the control terminal, a tank and pipes. */
export const PUMP_STATION = farm(
  'pump_station',
  8,
  16,
  121,
  (st) => {
    st.surf(0, 0, 8, 16, 'g').surf(1, 3, 6, 6, 'p');
    st.building(1, 3, 6, 5, [[3, 7]], { windows: [[4, 3]] });
    st.mark(3, 5, 'T');
    st.rect(1, 11, 2, 2, 'F').put(5, 12, 'h').put(6, 10, 'h');
    st.pod(4, 13, '3');
    st.mark(6, 1, 'L');
    st.clearEdge();
  },
  { zones: ['bank'], kind: 'building', weight: 2.5 },
);

export const PUMP_HOUSE = farm(
  'pump_house',
  16,
  16,
  122,
  (st) => {
    st.surf(0, 0, 16, 16, 'g').surf(2, 2, 12, 8, 'p');
    st.building(
      2,
      2,
      8,
      6,
      [
        [5, 7],
        [9, 4],
      ],
      {
        windows: [
          [4, 2],
          [7, 2],
        ],
      },
    );
    st.rect(5, 3, 1, 2, 'F');
    st.mark(7, 4, 'T');
    st.mark(3, 4, '1', 2, 2);
    st.rect(11, 3, 3, 3, 'F');
    st.mark(12, 7, 'C');
    st.rect(2, 11, 3, 1, 'h').rect(8, 12, 3, 1, 'h').put(13, 11, 'h');
    st.pod(4, 10, '3');
    st.pod(12, 9, '3');
    st.clearEdge();
  },
  { zones: ['bank'], kind: 'building', weight: 2 },
);

// ---------- Landing pockets ----------

/** A field corner walled by hedges and a stone wall: one wide gap onto the lane. */
export const LZ_FIELD_CORNER = (() => {
  const st = new Stamp(16, 16, 131, 'g');
  st.rect(0, 0, 16, 16, 'F').rect(1, 1, 14, 14, '.').rect(1, 15, 14, 1, '.');
  st.surf(1, 1, 14, 15, 'd');
  st.mark(3, 3, 'Z', 8, 5);
  st.rect(3, 12, 3, 1, 'h').rect(10, 11, 3, 1, 'h').put(13, 4, 'h').put(2, 9, 'h');
  st.rect(1, 13, 2, 2, 'F').rect(13, 13, 2, 2, 'F');
  return st.build({ id: 'lz_field_corner', kind: 'lz', biome: B, zones: [] });
})();

export const LZ_FARM_LANE = (() => {
  const st = new Stamp(8, 16, 132, 'g');
  st.rect(0, 0, 8, 16, 'F').rect(1, 1, 6, 14, '.').rect(1, 15, 6, 1, '.');
  st.surf(1, 1, 6, 15, 'd');
  st.mark(1, 3, 'Z', 5, 4);
  st.put(6, 9, 'h').put(1, 10, 'h').put(4, 12, 'h').put(2, 13, 'h');
  return st.build({ id: 'lz_farm_lane', kind: 'lz', biome: B, zones: [] });
})();

export const FARMLAND_PARCELS: readonly ParcelDef[] = [
  FARMHOUSE,
  BARN_YARD,
  SILO_YARD,
  FARMYARD,
  FARM_SHED,
  HAY_YARD,
  WELL_YARD,
  CROP_FIELD_A,
  CROP_FIELD_B,
  ORCHARD,
  PADDOCK,
  CROP_STRIP,
  HEDGEROW_STRIP,
  PADDOCK_STRIP,
  CROP_PLOT,
  HEDGE_PLOT,
  HAYSTACK_PLOT,
  PUMP_STATION,
  PUMP_HOUSE,
  LZ_FIELD_CORNER,
  LZ_FARM_LANE,
];
