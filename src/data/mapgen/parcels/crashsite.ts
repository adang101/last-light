/**
 * Crash-site parcels (Kindling recovery): a Kindling's wreck in its scorched furrow. The hull lies east-west, a gouge of
 * rubble running in from the west edge; `W` is the cockpit tile where the black box is pulled, `3` the scavengers' pod
 * socket beside it, and `C` a cargo crate (so the parcel also supplies the landmark and cache sockets every
 * map needs). One stamp, 16x8 (it also fits 8x16 zones turned), listed once per biome with that biome's zone
 * classes. A map for the recovery asks the parcel stage for two wreck sockets, so this parcel is favoured until it
 * has them.
 */
import type { BiomeId, ParcelDef } from '../../../shared/mapgen/types';
import { parcel } from './dsl';

const ROWS: readonly string[] = [
  '................', //
  '.s..h......h....',
  '..hh.FFFFh....s.',
  '......FFFFFW....',
  '......FFFFF.3...',
  '..hh.FFFFh......',
  '.h.........h.sC.',
  '................',
];

/** The furrow: scorched ground from the west edge to the hull (art only; `fused` swaps in glass on a Vael site). */
function furrow(mark: string): string[] {
  return [
    '................',
    '..' + mark.repeat(4) + '..........',
    '.' + mark.repeat(8) + '.......',
    mark.repeat(12) + '....',
    mark.repeat(12) + '....',
    '.' + mark.repeat(8) + '.......',
    '..' + mark.repeat(4) + '..........',
    '................',
  ];
}

function site(
  biome: BiomeId,
  opts: {
    kind: 'yard' | 'wilds';
    zones?: readonly string[];
    weight: number;
    mark: string;
  },
): ParcelDef {
  const def = parcel({
    id: `crash_site_${biome}`,
    kind: opts.kind,
    entrances: 'nesw',
    biomes: [biome],
    ...(opts.zones ? { zones: opts.zones } : {}),
    weight: opts.weight,
    surfaces: furrow(opts.mark),
    rows: ROWS,
  });
  return { ...def, onlyForPoi: 'wreck' };
}

export const CRASH_SITES: readonly ParcelDef[] = [
  site('outskirts', { kind: 'yard', weight: 14, mark: 'd' }),
  site('canyon', { kind: 'wilds', zones: ['floor', 'wash'], weight: 14, mark: 'd' }),
  site('farmland', { kind: 'wilds', zones: ['field', 'farm'], weight: 5, mark: 'd' }),
  site('vael_site', { kind: 'yard', zones: ['field', 'camp'], weight: 6, mark: 'x' }),
];
