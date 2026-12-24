/**
 * Ground-war parcels (M4e): the Aegis pylon (or Foundry core) a Sabotage blows, and the holding pen a Rescue opens.
 * Both are 16x8 stamps (they also fit 8x16 zones turned), listed once per biome with that biome's zone classes, and
 * only used by a map whose mission asks for their POI (`onlyForPoi`), so no other map changes. Each also supplies a
 * landmark and a cache so the map keeps the sockets every map needs.
 *
 *   core:  `P` the pylon's core (a 2x2 socket, ringed by full cover), `3` the pods that guard it, `L` a landmark.
 *   pen:   `R` the holding pen's cage (a 2x2 socket), `3` the pods that guard it, `L` a landmark.
 * Both carry a `C` crate on the north side.
 */
import type { BiomeId, ParcelDef } from '../../../shared/mapgen/types';
import { parcel } from './dsl';

const CORE_ROWS: readonly string[] = [
  '................', //
  '.33.h...C..h.33.',
  '..hh..F..F..hh..',
  '.33..F.PP.F.....',
  '.....F.PP.F..33.',
  '..hh..F..F..hh..',
  '.33.h......h..L.',
  '................',
];

const PEN_ROWS: readonly string[] = [
  '................', //
  '.33.h...C..h.33.',
  '..hh.FFFFFF.hh..',
  '.33..F.RR.F.....',
  '.....F.RR.F..33.',
  '..hh.FF..FF.hh..',
  '.33.h......h..L.',
  '................',
];

/** The scorched ground round a core (art only; `x` swaps in fused glass on a Vael site). */
function scorch(mark: string): string[] {
  return [
    '................',
    '................',
    '.....' + mark.repeat(6) + '.....',
    '....' + mark.repeat(8) + '....',
    '....' + mark.repeat(8) + '....',
    '.....' + mark.repeat(6) + '.....',
    '................',
    '................',
  ];
}

function stamp(
  id: string,
  rows: readonly string[],
  poi: 'pylon' | 'captive',
  biome: BiomeId,
  opts: { kind: 'yard' | 'wilds'; zones?: readonly string[]; weight: number; mark: string },
): ParcelDef {
  const def = parcel({
    id: `${id}_${biome}`,
    kind: opts.kind,
    entrances: 'nesw',
    biomes: [biome],
    ...(opts.zones ? { zones: opts.zones } : {}),
    weight: opts.weight,
    surfaces: scorch(opts.mark),
    rows,
  });
  return { ...def, onlyForPoi: poi };
}

const PLACES: readonly [
  BiomeId,
  { kind: 'yard' | 'wilds'; zones?: readonly string[]; weight: number; mark: string },
][] = [
  ['outskirts', { kind: 'yard', weight: 14, mark: 'd' }],
  ['canyon', { kind: 'wilds', zones: ['floor', 'wash'], weight: 14, mark: 'd' }],
  ['farmland', { kind: 'wilds', zones: ['field', 'farm'], weight: 6, mark: 'd' }],
  ['vael_site', { kind: 'yard', zones: ['field', 'camp'], weight: 6, mark: 'x' }],
];

/** The Aegis pylon or Foundry core a Sabotage destroys. */
export const SABOTAGE_CORES: readonly ParcelDef[] = PLACES.map(([b, o]) =>
  stamp('aegis_core', CORE_ROWS, 'pylon', b, o),
);
/** The holding pen a Rescue opens: the crew held at an Aegis site. */
export const RESCUE_PENS: readonly ParcelDef[] = PLACES.map(([b, o]) =>
  stamp('holding_pen', PEN_ROWS, 'captive', b, o),
);
