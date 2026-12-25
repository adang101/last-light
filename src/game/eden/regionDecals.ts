/**
 * The Act II regions' war-table pieces (M4f) the act's story pieces (M4g) and the calls from Eden
 * (M4k) for the 2D sources (the placeholder and the 3D bake's flat jobs). The
 * pieces with no other drawing (the probe wreck, a captured Uplink, the road loop, the restoration decals, the second
 * shuttle and its upgrade icon) are the pixel art (src/game/pixel/eden/regions.ts) scaled up by whole art px. The
 * regional looks and the broad river keep each source's own style: they fall back to the terrain and river they dress
 * (`baseKey`).
 */
import type { TerrainId } from '../../shared/colony/types';
import { edenKeys, type TerrainLook } from './art';
import { paintPixelPiece } from './groundDecals';

type Ctx = CanvasRenderingContext2D;

const PIECES = new Set<string>([
  edenKeys.feature('probe'),
  edenKeys.uplinkSilent,
  edenKeys.roadLoop,
  edenKeys.restorable,
  edenKeys.shuttleSecond,
  edenKeys.upgrade('second_shuttle'),
]);

/** True for a key these painters draw. */
export const isRegionPiece = (key: string): boolean =>
  PIECES.has(key) ||
  key.startsWith('eden.restore.work.') ||
  key.startsWith('eden.act2.') ||
  key.startsWith('eden.call.');

/** Paint a region piece; false for any other key. */
export const paintRegionPiece = (g: Ctx, s: number, key: string): boolean =>
  isRegionPiece(key) && paintPixelPiece(g, s, key);

/** The terrain each regional look dresses. */
export const LOOK_TERRAIN: Readonly<Record<TerrainLook, TerrainId>> = {
  farmland: 'flats',
  meadow: 'flats',
  fused: 'glass',
  rim: 'canyon',
  restored: 'flats',
};
