/**
 * The battle board as pixel art (bible "Pixel art direction", P2): loads the board's tile sets and serves the
 * ground, cover, walls and roofs to the renderer through the ArtProvider seam.
 *
 * The sets are baked at build time (`npm run build:pixel` -> public/pixel/tiles/<set>.png + .json, ~150 KB for
 * all six) and decoded back into palette indices here, because the board is composed and recoloured in index
 * space: ground chunks are put together from the surface textures for the camera rotation (pixel/board.ts), the
 * light mood is a palette swap (dusk a tone down, night two, emissives kept) and the fog of war darkens hidden
 * tiles by a further remap, never with an alpha overlay. If a set's file is missing or stale (art changed, files
 * not rebuilt) it is baked in the browser instead (0.2 to 2 s a set), so development never shows stale art.
 *
 * Every image is native size (scale 1) and the renderer draws it NEAREST-filtered at an integer zoom.
 */
import type { BuildingDef, LightMood, TileType } from '../../shared/battle';
import { Art2D, type ArtProvider, type ShieldArt, type UnitArt } from '../art/provider';
import { chunkCentre, chunkFootprint, type GroundChunk, type GroundChunkSet } from '../art/chunks';
import type { BlockArt, GroundArt } from '../art/envArt';
import type { ArtKind } from '../art/unitArt';
import { chunkSignature, planChunks, type ArtBiome, type ChunkRect } from '../art3d/shared';
import { PixelBoard, type PieceRef } from '../pixel/board';
import type { BoardTheme } from '../pixel/boardThemes';
import type { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { decodeIndexedPng } from '../pixel/png';
import { moodTable } from '../pixel/remap';
import {
  PIXEL_TILES_VERSION,
  PIXEL_TILE_DIR,
  bakeTileSet,
  setsForTheme,
  type BoardThemeId,
  type TileAtlas,
  type TileAtlasFile,
  type TileSet,
} from '../pixel/tileAtlas';
import type { GridDims, Rotation } from './iso';

/** Px the chunk images reach below the board (its edge) and above it (raised high ground). */
const SKIRT_DOWN = 26;
const RAISE_UP = 18;
/** Chunks composed at once when a set is first asked for (the ones around the camera); the rest follow. */
const SYNC_CHUNKS = 6;
/** Time slice per frame for composing the rest in the background. */
const SLICE_MS = 10;

const sets = new Map<TileSet, TileAtlas>();
const loading = new Map<TileSet, Promise<TileAtlas>>();

async function fromFiles(set: TileSet): Promise<TileAtlas | null> {
  try {
    const base = `${import.meta.env.BASE_URL}${PIXEL_TILE_DIR}${set}`;
    const res = await fetch(`${base}.json`);
    if (!res.ok) return null;
    const file = (await res.json()) as TileAtlasFile;
    if (file.version !== PIXEL_TILES_VERSION || file.set !== set) return null;
    const png = await fetch(`${base}.png`);
    if (!png.ok) return null;
    const sheet = await decodeIndexedPng(new Uint8Array(await png.arrayBuffer()));
    if (sheet.w !== file.w || sheet.h !== file.h) return null;
    return { file, sheet };
  } catch {
    return null; // missing file (the dev server answers with index.html), a bad one, or no DecompressionStream
  }
}

/** A tile set, from its file or baked here. Shared between callers; kept for the session. */
export function loadTileSet(set: TileSet): Promise<TileAtlas> {
  const have = sets.get(set);
  if (have) return Promise.resolve(have);
  let p = loading.get(set);
  if (!p) {
    p = (async () => {
      let a = await fromFiles(set);
      if (!a) {
        console.warn(
          `[pixel] no current tile file for ${set}, baking it (run npm run build:pixel)`,
        );
        await new Promise((r) => setTimeout(r, 0));
        a = bakeTileSet(set);
      }
      sets.set(set, a);
      return a;
    })().finally(() => loading.delete(set));
    loading.set(set, p);
  }
  return p;
}

/** Everything the provider needs to know about the map. */
export interface PixelBoardMap {
  tiles: readonly (readonly TileType[])[];
  biome: ArtBiome;
  mood: LightMood;
  surfaces?: readonly string[] | null;
  buildings?: readonly BuildingDef[] | null;
  /** P7: a theme over the biome (the Kindling crash site, the Anvil range) and the tile sets it needs. */
  theme?: { id: BoardThemeId; def: BoardTheme } | null;
}

interface Composed {
  buf: PixelBuffer;
  tile: Int32Array;
  rect: { x: number; y: number; w: number; h: number };
  art: GroundArt;
}

/** Title key art, baked once per session by the boot (the board itself has none). */
let titleArt: HTMLCanvasElement | null = null;
export function setPixelTitleArt(c: HTMLCanvasElement | null): void {
  titleArt = c;
}

/** The pixel board's ArtProvider. Units come from pixelUnits.ts; shields use the 2D bubble. */
export class PixelBoardArt implements ArtProvider {
  readonly mode = 'pixel' as const;
  readonly board: PixelBoard;
  private readonly lut: Uint8Array;
  private readonly fallback = new Art2D();
  /** Composed ground chunks by rotation and tile signature (rotating back, or a resumed battle, is free). */
  private readonly composed = new Map<string, Composed>();
  /** One canvas per distinct piece (the renderer keys roof textures by canvas). */
  private readonly pieces = new Map<string, BlockArt | null>();
  /** Ms spent composing ground so far (reported with the load timing). */
  composeMs = 0;

  constructor(
    atlases: readonly TileAtlas[],
    private readonly map: PixelBoardMap,
  ) {
    this.board = new PixelBoard(
      atlases,
      map.tiles,
      map.biome,
      map.surfaces,
      map.buildings,
      map.theme?.def ?? null,
    );
    this.lut = moodTable(map.mood);
  }

  title(): HTMLCanvasElement | null {
    return titleArt;
  }

  unitArt(kind: ArtKind): UnitArt {
    return this.fallback.unitArt(kind);
  }

  shieldArt(): ShieldArt | null {
    return null;
  }

  // ---------------------------------------------------------------- ground

  /** Compose (or reuse) one chunk's ground. */
  chunk(
    tiles: readonly (readonly TileType[])[],
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
  ): Composed {
    const key = `${rot}|${chunkSignature(tiles, c)}`;
    let got = this.composed.get(key);
    if (!got) {
      const t0 = performance.now();
      const fp = chunkFootprint(rot, dims, c, SKIRT_DOWN);
      const rect = { x: fp.rect.x, y: fp.rect.y - RAISE_UP, w: fp.rect.w, h: fp.rect.h + RAISE_UP };
      const { buf, tile } = this.board.composeChunk(tiles, rot, dims, c, rect);
      got = {
        buf,
        tile,
        rect,
        art: { canvas: toCanvas(buf, 1, this.lut), scale: 1, x: rect.x, y: rect.y },
      };
      this.composed.set(key, got);
      this.composeMs += performance.now() - t0;
    }
    return got;
  }

  ground(tiles: TileType[][], rot: Rotation, dims: GridDims): GroundArt {
    return this.chunk(tiles, rot, dims, { cx: 0, cy: 0, x0: 0, y0: 0, x1: dims.w, y1: dims.h }).art;
  }

  groundChunks(tiles: TileType[][], rot: Rotation, dims: GridDims): GroundChunkSet {
    return new PixelChunkSet(this, tiles, rot, dims);
  }

  /** A chunk image with the tiles the squad cannot see darkened (a palette remap of the composed chunk). */
  fogChunk(
    tiles: readonly (readonly TileType[])[],
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
    visible: readonly (readonly boolean[])[],
  ): HTMLCanvasElement {
    const got = this.chunk(tiles, rot, dims, c);
    const fogged = PixelBoard.fog(got.buf, got.tile, visible, dims.w);
    return toCanvas(fogged, 1, this.lut);
  }

  // ---------------------------------------------------------------- pieces

  private ref(type: TileType, x: number, y: number, rot: Rotation): PieceRef | null {
    return this.board.pieceFor(type, x, y, rot);
  }

  private art(ref: PieceRef | null): BlockArt | null {
    if (!ref) return null;
    const key = this.refKey(ref);
    let a = this.pieces.get(key);
    if (a === undefined) {
      const s = this.board.render(ref);
      a = s ? { canvas: toCanvas(s.buf, 1, this.lut), scale: 1, ox: s.ax, oy: s.ay } : null;
      this.pieces.set(key, a);
    }
    return a;
  }

  private refKey(ref: PieceRef): string {
    return `${ref.frame}${ref.extra ? `+${ref.extra.frame}` : ''}`;
  }

  /** Texture key of a tile's cover sprite: one texture per distinct piece and light mood. */
  blockKey(type: TileType, x: number, y: number, rot: Rotation): string {
    const ref = this.ref(type, x, y, rot);
    return `pxb${PIXEL_TILES_VERSION}_${this.map.mood}_${ref ? this.refKey(ref) : `none_${type}`}`;
  }

  block(
    type: TileType,
    variant: number,
    x: number,
    y: number,
    rot: Rotation,
    height: number,
  ): BlockArt {
    return (
      this.art(this.ref(type, x, y, rot)) ?? this.fallback.block(type, variant, x, y, rot, height)
    );
  }

  prop(frame: string): BlockArt | null {
    return this.art({ frame });
  }

  propKey(frame: string): string {
    return `pxp${PIXEL_TILES_VERSION}_${this.map.mood}_${frame}`;
  }

  roof(x: number, y: number, rot: Rotation): BlockArt | null {
    return this.art(this.board.roofFor(x, y, rot));
  }
}

/** Ground chunks composed around the camera first, the rest in short slices between frames. */
class PixelChunkSet implements GroundChunkSet {
  readonly chunks: GroundChunk[];
  private readonly listeners = new Set<(c: GroundChunk) => void>();
  private centre: { x: number; y: number } | null = null;
  private timer = 0;
  private disposed = false;
  private first = true;

  constructor(
    private readonly p: PixelBoardArt,
    private readonly tiles: TileType[][],
    private readonly rot: Rotation,
    private readonly dims: GridDims,
  ) {
    this.chunks = planChunks(dims.w, dims.h).map((c) => ({
      ...c,
      id: `${c.cx},${c.cy}`,
      art: null,
    }));
  }

  private pending(): GroundChunk[] {
    const at = this.centre ?? { x: 0, y: 0 };
    const d = (c: GroundChunk): number => {
      const q = chunkCentre(this.rot, this.dims, c);
      return Math.hypot(q.x - at.x, q.y - at.y);
    };
    return this.chunks.filter((c) => !c.art).sort((a, b) => d(a) - d(b));
  }

  private make(c: GroundChunk, emit: boolean): void {
    c.art = this.p.chunk(this.tiles, this.rot, this.dims, c).art;
    if (emit) for (const cb of this.listeners) cb(c);
  }

  want(centre: { x: number; y: number }): void {
    this.centre = centre;
    if (this.first) {
      // The chunks around the camera exist before the first frame; the renderer draws them in redrawBoard.
      this.first = false;
      for (const c of this.pending().slice(0, SYNC_CHUNKS)) this.make(c, false);
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.timer || this.disposed) return;
    if (!this.chunks.some((c) => !c.art)) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      const t0 = performance.now();
      for (const c of this.pending()) {
        if (this.disposed) return;
        this.make(c, true);
        if (performance.now() - t0 > SLICE_MS) break;
      }
      this.schedule();
    }, 16);
  }

  onReady(cb: (c: GroundChunk) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.timer = 0;
    this.listeners.clear();
  }
}

/** Load the sets a biome needs and build its provider. Resolves with the time it took. */
export async function preparePixelBoard(
  map: PixelBoardMap,
): Promise<{ provider: PixelBoardArt; ms: number }> {
  const t0 = performance.now();
  const atlases = await Promise.all(
    setsForTheme(map.biome, map.theme?.id ?? null).map(loadTileSet),
  );
  return { provider: new PixelBoardArt(atlases, map), ms: performance.now() - t0 };
}
