/**
 * P7 range drones: the Anvil range's Mote and Picket on training charges (live fire, M4j). No new rigs: the Mote and
 * Picket (`skitter`) atlases with one palette index remap applied at bake time (`bakeAtlas(kind, rangeDroneBake)`),
 * pearl to hazard yellow, the violet fins to gunmetal black, and the teal seams to the white of a UTSC stencil, so a
 * range drone reads at once as a painted training target and never as the real thing.
 */
import { rampSwap, type BakeOptions } from './atlas';
import { GUN, HAZARD, IVORY, PEARL, TEAL, VIOLET, type Ramp } from './palette';
import type { PixelUnitKind } from './units';

/** The kinds the range dresses as drones. */
export const RANGE_DRONE_KINDS = ['mote', 'skitter'] as const satisfies readonly PixelUnitKind[];

/** The hazard-yellow shell, darkest first (gunmetal in the deepest shade, a white glint on top). */
const RANGE_SHELL: Ramp = [
  GUN[1] as number,
  HAZARD[0] as number,
  HAZARD[1] as number,
  HAZARD[1] as number,
  HAZARD[2] as number,
  IVORY[5] as number,
];
/** The white stencil the teal seams become. */
const RANGE_STENCIL: Ramp = [
  IVORY[1] as number,
  IVORY[3] as number,
  IVORY[4] as number,
  IVORY[5] as number,
  IVORY[5] as number,
];

/** The index remap from an Aegis construct to a range drone. */
export const RANGE_DRONE_RECOLOUR: ReadonlyMap<number, number> = new Map([
  ...rampSwap(PEARL, RANGE_SHELL),
  ...rampSwap(VIOLET, GUN),
  ...rampSwap(TEAL, RANGE_STENCIL),
]);

/** Bake options for a range drone's atlas (cached apart from the real construct's). */
export const rangeDroneBake: BakeOptions = { recolour: RANGE_DRONE_RECOLOUR, variant: 'range' };
