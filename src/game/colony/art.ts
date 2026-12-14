/**
 * The seam between the colony view and its art (bible: "M2 plan", slice M2c). The colony scene only
 * ever draws Phaser textures under the keys below; a `ColonyArtSource` makes them. The 3D source
 * (src/game/art3d/colony) bakes them with the foundry; the placeholder source draws flat shapes so the
 * scene works before the bake lands, without WebGL, and in tests.
 *
 * Layout (screen pixels at zoom 1, before DPR): the colony is a side-on cutaway with a slight 3/4 tilt.
 * Every cell is CELL_W x CELL_H. Layers (the decks of the *Ember*) are stacked with a SLAB_H deck floor
 * (ribbed steel, a girder, cable trays) between them. Layer 0 is the hull ring, the outermost deck; the
 * backdrop (the outer hull against space, Eden turning below) sits above it.
 *
 * World x (bible: "Colony look and feel", slice M2c2): [0, LIFT_W) is the lift shaft column, the 10-cell
 * grid starts at GRID_X0 = LIFT_W, and SIDE_MARGIN_R of sealed hull closes the right edge. The lift is
 * scenery only: it takes no cell and the rules never see it.
 */
import type { ResourceId, RoomTypeId, Tier } from '../../shared/colony/types';

/** One cell of the cutaway in screen pixels at zoom 1. */
export const CELL_W = 176;
export const CELL_H = 136;
/** Deck floor between two layers: ribbed steel, a girder and cable trays (about a third of a room's height). */
export const SLAB_H = 44;
/** The lift shaft column on the left of the grid, and where the grid starts. */
export const LIFT_W = 112;
export const GRID_X0 = LIFT_W;
/** Sealed hull to the right of the grid. */
export const SIDE_MARGIN_R = 56;
/** The lift car (drawn inside the shaft; its floor lines up with a layer's floor when stopped). */
export const LIFT_CAR_W = 88;
export const LIFT_CAR_H = 104;
/**
 * The lift housing over the lift column: the landing inside the hull ring and the armoured winch house on
 * the outer hull. LIFT_W x LIFT_HEAD_H, drawn with its bottom-left at (0, layerTop(0) + CELL_H); it rises
 * CELL_H through the hull ring and a further ~114 px above it.
 */
export const LIFT_HEAD_H = 250;
/**
 * Rooms sit in bays: inside its texture a room's module is inset BAY_INSET from each end, so two
 * neighbouring rooms are separated by 2 x BAY_INSET of bulkhead with a pressure door. Cells of
 * one (merged) room stay one continuous module.
 */
export const BAY_INSET = 12;
/** Sealed-hull texture variants (the `rock` keys), picked per cell by `rockVariant`. */
export const ROCK_VARIANTS = 3;
/**
 * How far the room art reaches beyond its cells: the 3/4 tilt shows a strip of the ceiling slab above
 * and the room's side walls. Room textures are (cells * CELL_W + 2 * ROOM_PAD_X) x (CELL_H + ROOM_PAD_TOP)
 * and are drawn with their origin at the cell area's top-left, offset by (-ROOM_PAD_X, -ROOM_PAD_TOP).
 */
export const ROOM_PAD_X = 0;
export const ROOM_PAD_TOP = 12;
/** Backdrop above the hull ring (the outer hull, space and Eden), full grid width. */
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
  /** Sealed, unrestored hull below the restored decks and in the side margins: variant 0..ROCK_VARIANTS-1. */
  rock: (variant: number) => `colony.cell.rock.${variant}`,
  /** An empty, excavated cell where a room can be built. */
  empty: 'colony.cell.empty',
  /** An empty hull-ring cell: a deck floor at the bottom, transparent above it (the backdrop's windows show). */
  surface: 'colony.cell.surface',
  /** The steel deck floor between layers, one cell wide (tiled). */
  slab: 'colony.slab',
  /**
   * Space, Eden and the outer hull, with the hull ring's inner wall and its windows in the lower CELL_H band:
   * (LIFT_W + grid + SIDE_MARGIN_R) x (BACKDROP_H + CELL_H), drawn from world y 0, so it also shows behind the
   * hull ring (`surface` is transparent above its deck floor).
   */
  backdrop: 'colony.backdrop',
  /**
   * One storey of the lift shaft below the hull ring, LIFT_W x LAYER_PITCH: the top SLAB_H crosses a deck, the
   * rest is the layer. Storey k (k >= 1) is drawn from y = layerTop(k) - SLAB_H, down to the deepest open layer.
   */
  liftShaft: 'colony.lift.shaft',
  /** The lift machinery bay (the shaft's pit) below the deepest open layer: LIFT_W x SLAB_H. */
  liftPit: 'colony.lift.pit',
  /** The lift car, LIFT_CAR_W x LIFT_CAR_H; riders are drawn on top of it. */
  liftCar: 'colony.lift.car',
  /** The lift housing (hull-ring landing and the winch house on the outer hull), LIFT_W x LIFT_HEAD_H. */
  liftHead: 'colony.lift.head',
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

/** Stable sealed-hull variant for a cell (world column index, layer), so it never visibly repeats in a row. */
export function rockVariant(layer: number, col: number): number {
  const h = Math.imul(layer * 73856093 + col * 19349663 + 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (h >>> 7) % ROCK_VARIANTS;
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
