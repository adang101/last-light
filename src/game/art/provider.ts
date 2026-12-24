/**
 * The single seam between the game and its art. Everything that shows a unit, a cover object or the
 * ground asks the active ArtProvider: the pixel board (battle/pixelBoard.ts, the default since P2 of the
 * pixel art direction), the pre-rendered 3D one (art3d, `?art=3d`) or the original procedural 2D one
 * (`?art=2d`, and the fallback when the others fail).
 */
import type { TileType } from '../../shared/battle';
import { rotateVector, type GridDims, type Rotation } from '../battle/iso';
import { renderBlock, renderGround, type BlockArt, type GroundArt } from './envArt';
import { sliceGround, type ChunkRect, type GroundChunkSet } from './chunks';
import {
  ANCHOR_X,
  ANCHOR_Y,
  FRAME_H,
  FRAME_W,
  UNIT_SCALE,
  facingFromScreen,
  unitTextureKey,
  type ArtKind,
} from './unitArt';

export type Pose = 'idle' | 'aim' | 'downed';

/** How to draw a unit kind. */
export interface UnitArt {
  key: string;
  /** Frame name for a pose and a facing given as a grid vector in the CURRENT camera rotation frame. */
  frame(pose: Pose, vx: number, vy: number, rot: Rotation): string;
  /** Normalised origin of the feet inside a frame. */
  originX: number;
  originY: number;
  /** Display scale (1 / bake pixels per world pixel). */
  scale: number;
  /** 3D frames carry their own cast shadow and a downed pose; 2D needs a shadow image and a rotation. */
  baked: boolean;
}

export interface ShieldArt {
  key: string;
  originX: number;
  originY: number;
  scale: number;
}

export interface ArtProvider {
  /** 'pixel' art is native size and must be drawn NEAREST-filtered. */
  readonly mode: '2d' | '3d' | 'pixel';
  /** Free what the provider holds (the 3D one's GPU resources); called when another provider replaces it. */
  dispose?(): void;
  /** Pre-rendered title key art, when the provider has one. */
  title?(): HTMLCanvasElement | null;
  unitArt(kind: ArtKind): UnitArt;
  shieldArt(kind: ArtKind): ShieldArt | null;
  /** Ground layer for a grid and rotation (sync; may bake on demand). */
  ground(
    tiles: TileType[][],
    rot: Rotation,
    dims: GridDims,
    heightOf: (t: TileType) => number,
  ): GroundArt;
  /**
   * Ground as chunks (at most ~8x8 tiles each, lazily baked, near the camera first). Optional: the
   * renderer uses `groundChunks()` below, which falls back to slicing `ground()`.
   */
  groundChunks?(
    tiles: TileType[][],
    rot: Rotation,
    dims: GridDims,
    heightOf: (t: TileType) => number,
  ): GroundChunkSet;
  /** Cover object sprite for a tile. */
  block(
    type: TileType,
    variant: number,
    x: number,
    y: number,
    rot: Rotation,
    height: number,
  ): BlockArt;
  /**
   * Texture key of a tile's cover sprite (tiles that share a key share a texture). Without it the renderer keys
   * by type, variant, axis, building tag and rotation.
   */
  blockKey?(type: TileType, x: number, y: number, rot: Rotation): string;
  /**
   * A ground chunk with the tiles the squad cannot see darkened. Without it the renderer paints the fog over
   * the chunk's image itself.
   */
  fogChunk?(
    tiles: readonly (readonly TileType[])[],
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
    visible: readonly (readonly boolean[])[],
  ): HTMLCanvasElement;
  /** Art tag of a tile's cover sprite when it is part of a walk-in building ('' otherwise). 3D art only. */
  blockTag?(type: TileType, x: number, y: number): string;
  /** A free-standing sprite by its frame name (the Kindling crash site's objective sprites). Pixel art only. */
  prop?(frame: string): BlockArt | null;
  /** Texture key of a `prop` sprite (sprites that share a key share a texture). */
  propKey?(frame: string): string;
  /** Roof layer sprite of a walk-in building tile (null outside buildings). Not in the 2D art. */
  roof?(x: number, y: number, rot: Rotation): BlockArt | null;
}

/** Index 0..7 of a facing: 0 = toward the camera, then clockwise on screen (SW, W, NW, ...). */
export function facingIndex(vx: number, vy: number, rot: Rotation): number {
  const u = rotateVector({ x: vx, y: vy }, rot);
  const right = (u.x - u.y) / Math.SQRT2;
  const toward = (u.x + u.y) / Math.SQRT2;
  const theta = Math.atan2(toward, right); // 90 degrees = down the screen
  const steps = Math.round((theta - Math.PI / 2) / (Math.PI / 4));
  return ((steps % 8) + 8) % 8;
}

// ---------------------------------------------------------------------------------------------
// 2D fallback
// ---------------------------------------------------------------------------------------------

export class Art2D implements ArtProvider {
  readonly mode = '2d' as const;
  unitArt(kind: ArtKind): UnitArt {
    return {
      key: unitTextureKey(kind),
      frame: (_pose, vx, vy, rot) => {
        const v = rotateVector({ x: vx, y: vy }, rot);
        return `f${facingFromScreen((v.x - v.y) * 2, v.x + v.y)}`;
      },
      originX: ANCHOR_X / FRAME_W,
      originY: ANCHOR_Y / FRAME_H,
      scale: 1 / UNIT_SCALE,
      baked: false,
    };
  }
  shieldArt(): ShieldArt | null {
    return null;
  }
  ground(
    tiles: TileType[][],
    rot: Rotation,
    dims: GridDims,
    heightOf: (t: TileType) => number,
  ): GroundArt {
    return renderGround(tiles, rot, dims, heightOf);
  }
  block(
    type: TileType,
    variant: number,
    _x: number,
    _y: number,
    _rot: Rotation,
    height: number,
  ): BlockArt {
    return renderBlock(type, variant, height);
  }
}

/** The ground of a grid as chunks, whichever provider is active. */
export function groundChunks(
  tiles: TileType[][],
  rot: Rotation,
  dims: GridDims,
  heightOf: (t: TileType) => number,
): GroundChunkSet {
  const p = getArt();
  if (p.groundChunks) return p.groundChunks(tiles, rot, dims, heightOf);
  return sliceGround(p.ground(tiles, rot, dims, heightOf), rot, dims, 26);
}

let active: ArtProvider = new Art2D();

export function getArt(): ArtProvider {
  return active;
}

/** Install the art in use. The one it replaces is disposed (a mission battle bakes a new map's art every time). */
export function setArt(p: ArtProvider): void {
  if (active !== p) active.dispose?.();
  active = p;
}
