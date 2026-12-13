/**
 * The seam between the colony view and its art (bible: "M2 plan", slice M2c). The colony scene only
 * ever draws Phaser textures under the keys below; a `ColonyArtSource` makes them. The 3D source
 * (src/game/art3d/colony) bakes them with the foundry; the placeholder source draws flat shapes so the
 * scene works before the bake lands, without WebGL, and in tests.
 *
 * Layout (screen pixels at zoom 1, before DPR): the colony is a side-on cutaway with a slight 3/4 tilt.
 * Every cell is CELL_W x CELL_H. Layers are stacked with a SLAB_H rock slab between them. Layer 0 is the
 * surface row; the backdrop (canyon wall and sky) sits above it.
 */
import type { ResourceId, RoomTypeId, Tier } from '../../shared/colony/types';

/** One cell of the cutaway in screen pixels at zoom 1. */
export const CELL_W = 160;
export const CELL_H = 120;
/** Rock slab between two layers. */
export const SLAB_H = 20;
/**
 * How far the room art reaches beyond its cells: the 3/4 tilt shows a strip of the ceiling slab above
 * and the room's side walls. Room textures are (cells * CELL_W + 2 * ROOM_PAD_X) x (CELL_H + ROOM_PAD_TOP)
 * and are drawn with their origin at the cell area's top-left, offset by (-ROOM_PAD_X, -ROOM_PAD_TOP).
 */
export const ROOM_PAD_X = 8;
export const ROOM_PAD_TOP = 12;
/** Backdrop above the surface row (canyon rim and sky), full grid width. */
export const BACKDROP_H = 360;

/** Colonist frame in screen pixels at zoom 1; the feet are at (COLONIST_W / 2, COLONIST_H). */
export const COLONIST_W = 48;
export const COLONIST_H = 72;
/** Distinct colonist looks (outfit colours, hair, helmet or none). */
export const COLONIST_VARIANTS = 8;
export type ColonistPose = 'idle' | 'walk' | 'work';
export const COLONIST_FRAMES: Readonly<Record<ColonistPose, number>> = {
  idle: 2,
  walk: 4,
  work: 2,
};

/** Texture keys. Rooms: one per type, tier and width (1..3 cells; fixed-width rooms only their own). */
export const colonyKeys = {
  room: (type: RoomTypeId, tier: Tier, cells: number) => `colony.room.${type}.${tier}.${cells}`,
  /** Scaffolding drawn over a room under construction or upgrade, sized like a room of that width. */
  construction: (cells: number) => `colony.construction.${cells}`,
  /** Solid rock in an open layer's empty cell (diggable look) and below the open layers. */
  rock: 'colony.cell.rock',
  /** An empty, excavated cell where a room can be built. */
  empty: 'colony.cell.empty',
  /** Ground strip of the surface row (an empty surface cell). */
  surface: 'colony.cell.surface',
  /** The rock slab between layers, one cell wide (tiled). */
  slab: 'colony.slab',
  backdrop: 'colony.backdrop',
  /** Spritesheet per variant; frame names `${pose}${index}` (e.g. walk2), facing right. Flip for left. */
  colonist: (variant: number) => `colony.colonist.${variant}`,
  /** Small icon floating above a room whose tray holds something. */
  tray: (resource: ResourceId) => `colony.tray.${resource}`,
} as const;

export interface ColonyArtSource {
  /** Registers every texture above on the scene's texture manager (at the given device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
  /** True for the 3D bake: frames carry their own lighting and shadows. */
  readonly baked: boolean;
}

/** Stable look for a colonist: the same colonist always gets the same variant. */
export function colonistVariant(colonistId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < colonistId.length; i++) {
    h ^= colonistId.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % COLONIST_VARIANTS;
}
