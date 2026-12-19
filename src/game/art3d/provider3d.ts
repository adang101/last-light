/**
 * The 3D art provider: owns the baked images, serves them to the renderer synchronously, and bakes
 * anything missing (a new rotation, a board after cover was destroyed) on demand with a short-lived
 * foundry that is disposed again when idle.
 */
import type Phaser from 'phaser';
import { buildingRoles, type BuildingDef, type TileType } from '../../shared/battle';
import type { BlockArt, GroundArt } from '../art/envArt';
import type { ArtProvider, Pose, ShieldArt, UnitArt } from '../art/provider';
import type { ShieldSize } from './hero/shield';
import { facingIndex } from '../art/provider';
import { ART_KINDS, type ArtKind } from '../art/unitArt';
import type { GridDims, Rotation } from '../battle/iso';
import { OBJECT_FRAME, bakeGround, bakeGroundChunk, bakeObject, type ObjectImage } from './board';
import { chunkCentre, chunkFootprint, type GroundChunk, type GroundChunkSet } from '../art/chunks';
import { gridToScreen } from '../battle/iso';
import { PX_PER_UNIT_V } from './camera';
import { SLAB_DEPTH } from './models/terrain';
import {
  FACINGS,
  DOWNED_FACINGS,
  FRAMES_PER_KIND,
  SHIELD_FRAME,
  atlasLayout,
  bakeShield,
  bakeUnitAtlas,
  bakeUnitAtlasSync,
  shieldSize,
  tick,
} from './bake';
import {
  artKey,
  bakeScale,
  cacheGet,
  cachePrune,
  cachePut,
  gridSignature,
  viewportClass,
} from './cache';
import { bakeTitle } from './title3d';
import { Foundry, webglAvailable } from './foundry';
import { MaterialLib } from './materials';
import { UNIT_FRAME } from './stage';
import {
  alongOf,
  buildingTag,
  chunkSignature,
  planChunks,
  resolveSurfaces,
  roofTag,
  surfaceSignature,
  variantFor,
  type ArtBiome,
  type ChunkRect,
  type Surface,
} from './shared';

export interface InitOptions {
  mapId: string;
  /** Art theme (`MapDef.biome`); absent = outskirts. The caller already folds it into `mapId` for the cache. */
  biome?: ArtBiome;
  tiles: TileType[][];
  /** The map's art-only ground overlay (`MapDef.surfaces`). */
  surfaces?: readonly string[];
  /** The map's art-only walk-in building footprints (`MapDef.buildings`). */
  buildings?: readonly BuildingDef[];
  dims: GridDims;
  /** Unit kinds on the map: they size the shield bubbles (and are baked as 3D figures unless `units` is false). */
  kinds: ArtKind[];
  /** False when the units are drawn by something else (the pixel atlases): no figure bake. Default true. */
  units?: boolean;
  dpr: number;
  /** Tile the squad starts near: chunks around it bake first. */
  focus?: { x: number; y: number };
  /** Viewport in CSS px, used to pick the title key-art size class. */
  viewport?: { w: number; h: number };
  /** 0..1 */
  onProgress?: (frac: number) => void;
  /** Polled between bake steps; when it returns true the bake throws so the caller can fall back. */
  cancelled?: () => boolean;
}

export interface BakeReport {
  ms: number;
  fromCache: number;
  baked: number;
  frames: number;
  /** Milliseconds per phase: units, shields, board, cover. */
  parts: Record<string, number>;
  /** Ground chunks baked (not read from the cache) so far. */
  chunks?: number;
}

/** A foundry + material library that is created on demand and torn down after a quiet period. */
class Workshop {
  private foundry: Foundry | null = null;
  private lib: MaterialLib | null = null;
  private timer = 0;
  /** While > 0 the foundry stays alive (background bakes in flight). */
  holds = 0;
  get(): { f: Foundry; lib: MaterialLib } {
    clearTimeout(this.timer);
    this.foundry ??= new Foundry();
    this.lib ??= new MaterialLib();
    return { f: this.foundry, lib: this.lib };
  }
  releaseSoon(ms = 2500): void {
    clearTimeout(this.timer);
    if (this.holds > 0) return;
    this.timer = window.setTimeout(() => this.dispose(), ms);
  }
  dispose(): void {
    clearTimeout(this.timer);
    this.lib?.dispose();
    this.foundry?.dispose();
    this.lib = null;
    this.foundry = null;
  }
  get alive(): boolean {
    return this.foundry !== null;
  }
}

/** Chunks baked before the game opens, however big the map. */
const BOOT_CHUNKS = 2;

export class Provider3D implements ArtProvider {
  readonly mode = '3d' as const;
  readonly report: BakeReport = { ms: 0, fromCache: 0, baked: 0, frames: 0, parts: {} };
  private readonly shop = new Workshop();
  private readonly scale: number;
  private units = new Map<ArtKind, UnitArt>();
  private shields = new Map<ShieldSize, ShieldArt>();
  private grounds = new Map<string, GroundArt>();
  private objects = new Map<string, BlockArt>();
  private mapId: string;
  private aimReady = new Set<ArtKind>();
  /** Baked ground chunks by `rot|chunk signature`, least recently used first. */
  private chunkArt = new Map<string, GroundArt>();
  private focusTile: { x: number; y: number } | null = null;
  private chunkSets: ChunkSet[] = [];
  /** Ground surface of every tile, resolved once so the look is stable when cover is destroyed. */
  surf: Surface[][] = [];
  /** Tile grid the art was initialised with (decides which full-cover tiles are objects, see art3d/shared.ts). */
  tiles: readonly (readonly TileType[])[] = [];

  constructor(
    private readonly game: Phaser.Game,
    opts: { mapId: string; dpr: number; biome?: ArtBiome },
  ) {
    this.biome = opts.biome ?? 'outskirts';
    this.scale = bakeScale(opts.dpr);
    this.mapId = opts.mapId;
    this.dpr = opts.dpr;
  }
  private dpr: number;
  /** Art theme of the battle: decides tags, models and ground materials. */
  readonly biome: ArtBiome;
  private titleArt: HTMLCanvasElement | null = null;

  /** The baked title key art (a fixed-size render per viewport class; callers cover-fit it). */
  title(): HTMLCanvasElement | null {
    return this.titleArt;
  }

  // ---------------------------------------------------------------- ArtProvider

  unitArt(kind: ArtKind): UnitArt {
    let a = this.units.get(kind);
    if (!a) {
      // A kind that was not in the boot bake (e.g. an Engineer in a saved squad): bake it now.
      const sync = bakeUnitAtlasSync(kind, this.scale);
      this.registerUnit(kind, sync, true);
      a = this.units.get(kind) as UnitArt;
    }
    return a;
  }

  shieldArt(kind: ArtKind): ShieldArt | null {
    return this.shields.get(shieldSize(kind)) ?? null;
  }

  /** The resolved surface grid for a tile grid of the map's size (falls back to resolving it). */
  surfFor(tiles: readonly (readonly TileType[])[]): Surface[][] {
    if (this.surf.length === tiles.length && this.surf[0]?.length === tiles[0]?.length)
      return this.surf;
    return resolveSurfaces(tiles, null, null, this.biome);
  }

  ground(tiles: TileType[][], rot: Rotation, dims: GridDims): GroundArt {
    const sig = gridSignature(tiles);
    const k = `${sig}|${rot}`;
    let g = this.grounds.get(k);
    if (!g) {
      const { f, lib } = this.shop.get();
      const img = bakeGround(f, lib, tiles, rot, dims, this.scale, this.surfFor(tiles), this.biome);
      g = img;
      this.grounds.set(k, g);
      this.shop.releaseSoon();
      void cachePut(
        artKey({ map: this.mapId, dpr: this.dpr, what: `ground:${sig}:r${rot}` }),
        img.canvas,
      );
    }
    return g;
  }

  /**
   * The ground as chunks of at most 8x8 tiles. Each chunk is looked up in memory, then the persistent
   * cache, then baked, one per tick, nearest the camera first; the renderer shows each as it lands.
   */
  groundChunks(tiles: TileType[][], rot: Rotation, dims: GridDims): GroundChunkSet {
    const plan = planChunks(dims.w, dims.h);
    // Large maps keep only the current rotation's chunks in memory.
    if (plan.length > 12) {
      for (const old of this.chunkSets) if (old.rot !== rot) old.dispose();
      this.chunkSets = this.chunkSets.filter((c) => c.rot === rot);
    }
    const set = new ChunkSet(this, tiles, rot, dims, plan);
    this.chunkSets.push(set);
    const f = this.focusTile ?? { x: dims.w / 2, y: dims.h / 2 };
    set.focus(chunkCentreOfTile(rot, dims, f));
    set.start();
    return set;
  }

  /** Internal: chunk image lookup / insert with an LRU cap. */
  chunkGet(key: string): GroundArt | null {
    const a = this.chunkArt.get(key);
    if (a) {
      this.chunkArt.delete(key);
      this.chunkArt.set(key, a);
    }
    return a ?? null;
  }
  chunkPut(key: string, art: GroundArt): void {
    this.chunkArt.set(key, art);
    while (this.chunkArt.size > 40) {
      const first = this.chunkArt.keys().next().value as string;
      this.chunkArt.delete(first);
    }
  }
  /** Bake one chunk synchronously (cache first is async, so callers try `chunkFromCache` before). */
  bakeChunk(
    tiles: TileType[][],
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
    key: string,
  ): GroundArt {
    const { f, lib } = this.shop.get();
    const img = bakeGroundChunk(
      f,
      lib,
      tiles,
      rot,
      dims,
      this.scale,
      c,
      this.surfFor(tiles),
      this.biome,
    );
    this.chunkPut(key, img);
    this.report.chunks = (this.report.chunks ?? 0) + 1;
    void cachePut(artKey({ map: this.mapId, dpr: this.dpr, what: `gchunk:${key}` }), img.canvas);
    return img;
  }
  async chunkFromCache(
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
    key: string,
  ): Promise<GroundArt | null> {
    const hit = await cacheGet(artKey({ map: this.mapId, dpr: this.dpr, what: `gchunk:${key}` }));
    if (!hit) return null;
    const fp = chunkFootprint(rot, dims, c, SLAB_DEPTH * PX_PER_UNIT_V + 2);
    const art = { canvas: hit, scale: hit.width / fp.rect.w, x: fp.rect.x, y: fp.rect.y };
    this.chunkPut(key, art);
    this.report.fromCache++;
    return art;
  }
  get workshop(): Workshop {
    return this.shop;
  }

  block(type: TileType, variant: number, x: number, y: number, rot: Rotation): BlockArt {
    const along = alongOf(x, y);
    const road = this.surf[y]?.[x] === 'road';
    const tag = buildingTag(this.surf, type, x, y, this.tiles, this.biome);
    return this.piece(type, variant, along, road, tag, rot);
  }

  /** A walk-in building's roof layer sprite for a tile (null outside buildings). */
  roof(x: number, y: number, rot: Rotation): BlockArt | null {
    const tag = roofTag(this.surf, x, y);
    return tag ? this.piece('full', 0, false, false, tag, rot) : null;
  }

  /** Art tag of a tile's cover sprite ('' for ordinary cover), for the renderer's texture keys. */
  blockTag(type: TileType, x: number, y: number): string {
    return buildingTag(this.surf, type, x, y, this.tiles, this.biome);
  }

  private piece(
    type: TileType,
    variant: number,
    along: boolean,
    road: boolean,
    tag: string,
    rot: Rotation,
  ): BlockArt {
    // Building pieces are the same for every variant and tile axis.
    const plain = tag !== '' && tag !== 'c';
    const v = plain ? 0 : variant;
    const a = plain ? false : along;
    const k = `${type}|${v}|${a}|${road}|${tag}|${rot}`;
    let b = this.objects.get(k);
    if (!b) {
      const { f, lib } = this.shop.get();
      b = toBlock(bakeObject(f, lib, type, v, a, rot, this.scale, road, tag, this.biome));
      this.objects.set(k, b);
      this.shop.releaseSoon();
    }
    return b;
  }

  // ---------------------------------------------------------------- boot

  async init(opts: InitOptions): Promise<void> {
    const t0 = performance.now();
    void cachePrune();
    const kinds = opts.kinds;
    const progress = new Progress(opts.onProgress);

    // 1. Look in the cache for everything first (parallel).
    const unitKinds = opts.units === false ? [] : kinds;
    const unitKeys = new Map(
      unitKinds.map((k) => [k, artKey({ map: opts.mapId, dpr: opts.dpr, what: `unit2d12:${k}` })]),
    );
    const sizes: ShieldSize[] = [...new Set(kinds.map(shieldSize))];
    const shieldKeys = new Map(
      sizes.map((s) => [s, artKey({ map: opts.mapId, dpr: opts.dpr, what: `shield:${s}` })]),
    );
    this.tiles = opts.tiles;
    this.surf = resolveSurfaces(
      opts.tiles,
      opts.surfaces,
      opts.buildings ? buildingRoles(opts.tiles, opts.buildings) : null,
      this.biome,
    );
    const covers = coverCombos(opts.tiles, 0, this.surf, this.biome);
    const objKeys = covers.map((c) =>
      artKey({
        map: opts.mapId,
        dpr: opts.dpr,
        what: `obj:${c.type}:${c.variant}:${c.along}:${c.road}:${c.tag}:r0`,
      }),
    );
    const [unitHits, shieldHits, objHits] = await Promise.all([
      Promise.all(unitKinds.map((k) => cacheGet(unitKeys.get(k) as string))),
      Promise.all(sizes.map((s) => cacheGet(shieldKeys.get(s) as string))),
      Promise.all(objKeys.map((k) => cacheGet(k))),
    ]);

    const todoFrames =
      unitKinds.filter((_, i) => !unitHits[i]).length * FRAMES_PER_KIND +
      sizes.filter((_, i) => !shieldHits[i]).length +
      Math.min(BOOT_CHUNKS, planChunks(opts.dims.w, opts.dims.h).length) +
      objHits.filter((h) => !h).length;
    progress.total = Math.max(1, todoFrames);
    progress.report();

    const stores: Promise<void>[] = [];
    let tp = performance.now();
    const lap = (k: string) => {
      const n = performance.now();
      this.report.parts[k] = Math.round(n - tp);
      tp = n;
    };
    // 2. Units.
    for (let i = 0; i < unitKinds.length; i++) {
      if (opts.cancelled?.()) throw new Error('3D bake cancelled');
      const kind = unitKinds[i] as ArtKind;
      let atlas = unitHits[i] ?? null;
      if (atlas) this.report.fromCache++;
      else {
        const build = await bakeUnitAtlas(kind, this.scale, () => progress.step());
        atlas = build.info.canvas;
        this.report.baked++;
        this.report.frames += FRAMES_PER_KIND;
        stores.push(cachePut(unitKeys.get(kind) as string, atlas));
      }
      // The 2D figures bake all rows at once, so the aim and downed frames are ready at boot.
      this.registerUnit(kind, atlas, true);
    }
    lap('units');
    // 3. Shields.
    for (let i = 0; i < sizes.length; i++) {
      const size = sizes[i] as ShieldSize;
      let c = shieldHits[i] ?? null;
      if (c) this.report.fromCache++;
      else {
        const { f } = this.shop.get();
        c = bakeShield(f, size, this.scale);
        this.report.baked++;
        stores.push(cachePut(shieldKeys.get(size) as string, c));
        await progress.step();
      }
      this.registerShield(size, c);
    }
    lap('shields');
    // 4. Board: only the chunks around the squad's start bake before the game opens (bounded by
    //    BOOT_CHUNKS whatever the map size); the rest follow in the background, nearest first.
    this.focusTile = opts.focus ?? { x: opts.dims.w / 2, y: opts.dims.h / 2 };
    const bootSet = this.groundChunks(opts.tiles, 0, opts.dims) as ChunkSet;
    await bootSet.bakeNearest(BOOT_CHUNKS, () => progress.step());
    this.report.baked += Math.min(BOOT_CHUNKS, bootSet.chunks.length);
    lap('ground');
    for (let i = 0; i < covers.length; i++) {
      const c = covers[i] as CoverCombo;
      const hit = objHits[i];
      const k = `${c.type}|${c.variant}|${c.along}|${c.road}|${c.tag}|0`;
      if (hit) {
        this.report.fromCache++;
        this.objects.set(
          k,
          toBlock({
            canvas: hit,
            scale: this.scale,
            ox: -OBJECT_FRAME.x * this.scale,
            oy: -OBJECT_FRAME.y * this.scale,
          }),
        );
      } else {
        const { f, lib } = this.shop.get();
        const img = bakeObject(
          f,
          lib,
          c.type,
          c.variant,
          c.along,
          0,
          this.scale,
          c.road,
          c.tag,
          this.biome,
        );
        this.objects.set(k, toBlock(img));
        stores.push(cachePut(objKeys[i] as string, img.canvas));
        this.report.baked++;
        await progress.step();
      }
    }
    lap('cover');
    if (opts.viewport) {
      const cls = viewportClass(opts.viewport.w, opts.viewport.h);
      const key = artKey({ map: 'title', dpr: opts.dpr, what: `title2d12:${cls}` });
      const hit = await cacheGet(key);
      if (hit) {
        this.titleArt = hit;
        this.report.fromCache++;
      } else {
        const { f, lib } = this.shop.get();
        this.titleArt = bakeTitle(f, lib, cls);
        this.report.baked++;
        stores.push(cachePut(key, this.titleArt));
      }
      lap('title');
    }
    this.report.ms = performance.now() - t0;
    void Promise.all(stores);
    window.setTimeout(() => void this.finishInBackground(opts.tiles, opts.dims), 400);
  }

  /** After boot: the other board rotations, one item per tick. */
  private async finishInBackground(tiles: TileType[][], dims: GridDims): Promise<void> {
    this.shop.holds++;
    await this.prebake(tiles, dims);
    this.shop.holds--;
    this.shop.releaseSoon(800);
  }

  /**
   * Small boards bake the other three rotations (chunks, then cover) while the player is busy; big
   * boards bake a rotation's chunks only when the camera turns to it (nearest the view first).
   */
  private async prebake(tiles: TileType[][], dims: GridDims): Promise<void> {
    const small = planChunks(dims.w, dims.h).length <= 4;
    for (const rot of [1, 2, 3] as Rotation[]) {
      await tick();
      if (small) {
        const set = this.groundChunks(tiles, rot, dims) as ChunkSet;
        await set.whenDone();
      }
      for (const c of coverCombos(tiles, rot, this.surf, this.biome)) {
        await tick();
        this.piece(c.type, c.variant, c.along, c.road, c.tag, rot);
      }
    }
  }

  // ---------------------------------------------------------------- registration

  private registerUnit(kind: ArtKind, atlas: HTMLCanvasElement, aimReady: boolean): void {
    if (aimReady) this.aimReady.add(kind);
    const key = `u3_${kind}`;
    const tm = this.game.textures;
    if (tm.exists(key)) tm.remove(key);
    const tex = tm.addCanvas(key, atlas) as Phaser.Textures.CanvasTexture;
    const lay = atlasLayout(this.scale);
    const fw = atlas.width / FACINGS;
    const fh = atlas.height / 3;
    void lay;
    for (let i = 0; i < FACINGS; i++) {
      tex.add(`idle_${i}`, 0, i * fw, 0, fw, fh);
      tex.add(`aim_${i}`, 0, i * fw, fh, fw, fh);
    }
    for (let i = 0; i < DOWNED_FACINGS; i++) tex.add(`downed_${i}`, 0, i * fw, fh * 2, fw, fh);
    const s = fw / UNIT_FRAME.w;
    this.units.set(kind, {
      key,
      frame: (pose: Pose, vx, vy, rot) => {
        const idx = facingIndex(vx, vy, rot);
        // Until the background bake has filled the downed and aim rows, show the idle frame.
        if (pose !== 'idle' && !this.aimReady.has(kind)) return `idle_${idx}`;
        return pose === 'downed'
          ? `downed_${Math.round(idx / 2) % DOWNED_FACINGS}`
          : `${pose}_${idx}`;
      },
      originX: -UNIT_FRAME.x / UNIT_FRAME.w,
      originY: -UNIT_FRAME.y / UNIT_FRAME.h,
      scale: 1 / s,
      baked: true,
    });
  }

  private registerShield(size: ShieldSize, c: HTMLCanvasElement): void {
    const key = `sh3_${size}`;
    const tm = this.game.textures;
    if (tm.exists(key)) tm.remove(key);
    tm.addCanvas(key, c);
    this.shields.set(size, {
      key,
      originX: -SHIELD_FRAME.x / SHIELD_FRAME.w,
      originY: -SHIELD_FRAME.y / SHIELD_FRAME.h,
      scale: SHIELD_FRAME.w / c.width,
    });
  }

  /** Stored frame width in world px per baked px (for tests and reports). */
  get bakeScaleUsed(): number {
    return this.scale;
  }

  dispose(): void {
    for (const c of this.chunkSets) c.dispose();
    this.chunkSets = [];
    this.shop.dispose();
  }
}

interface CoverCombo {
  type: TileType;
  variant: number;
  along: boolean;
  road: boolean;
  /** Walk-in building piece tag ('' for ordinary cover; see art3d/shared.ts). */
  tag: string;
  x: number;
  y: number;
}

/** Distinct cover sprites a grid needs at one rotation. */
export function coverCombos(
  tiles: readonly (readonly TileType[])[],
  rot: number,
  surf: readonly (readonly Surface[])[] = [],
  biome: ArtBiome = 'outskirts',
): CoverCombo[] {
  const seen = new Set<string>();
  const out: CoverCombo[] = [];
  void rot;
  for (let y = 0; y < tiles.length; y++) {
    const row = tiles[y] as readonly TileType[];
    for (let x = 0; x < row.length; x++) {
      const type = row[x] as TileType;
      const roof = roofTag(surf, x, y);
      if (roof && !seen.has(roof)) {
        seen.add(roof);
        out.push({ type: 'full', variant: 0, along: false, road: false, tag: roof, x, y });
      }
      if (type !== 'half' && type !== 'full' && type !== 'destructible') continue;
      const tag = buildingTag(surf, type, x, y, tiles, biome);
      const variant = tag && tag !== 'c' ? 0 : variantFor(x, y);
      const along = tag && tag !== 'c' ? false : alongOf(x, y);
      const road = surf[y]?.[x] === 'road';
      const k = `${type}|${variant}|${along}|${road}|${tag}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ type, variant, along, road, tag, x, y });
    }
  }
  return out;
}

function toBlock(o: ObjectImage): BlockArt {
  const s = o.canvas.width / OBJECT_FRAME.w;
  return { canvas: o.canvas, scale: s, ox: o.ox / o.scale, oy: o.oy / o.scale };
}

class Progress {
  done = 0;
  total = 1;
  private last = performance.now();
  constructor(private readonly cb?: (f: number) => void) {}
  report(): void {
    this.cb?.(Math.min(1, this.done / this.total));
  }
  async step(): Promise<void> {
    this.done++;
    this.report();
    if (performance.now() - this.last > 60) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      this.last = performance.now();
    }
  }
}

export async function init3d(
  game: Phaser.Game,
  opts: InitOptions,
): Promise<{ provider: Provider3D; report: BakeReport } | null> {
  if (!webglAvailable()) return null;
  const p = new Provider3D(game, {
    mapId: opts.mapId,
    dpr: opts.dpr,
    ...(opts.biome ? { biome: opts.biome } : {}),
  });
  await p.init(opts);
  return { provider: p, report: p.report };
}

/**
 * Only the title key art (the battle board is pixel art since P2, so the boot no longer bakes a board): from the
 * persistent cache when it is there, else rendered once with a short-lived foundry that is disposed right after.
 */
export async function bakeTitleArt(opts: {
  dpr: number;
  viewport: { w: number; h: number };
}): Promise<HTMLCanvasElement | null> {
  if (!webglAvailable()) return null;
  const cls = viewportClass(opts.viewport.w, opts.viewport.h);
  const key = artKey({ map: 'title', dpr: opts.dpr, what: `title2d12:${cls}` });
  const hit = await cacheGet(key);
  if (hit) return hit;
  const shop = new Workshop();
  try {
    const { f, lib } = shop.get();
    const art = bakeTitle(f, lib, cls);
    await cachePut(key, art);
    return art;
  } finally {
    shop.dispose();
  }
}

export { ART_KINDS };

function chunkCentreOfTile(
  rot: Rotation,
  dims: GridDims,
  t: { x: number; y: number },
): { x: number; y: number } {
  return gridToScreen(t.x + 0.5, t.y + 0.5, 0, rot, dims);
}

/** One rotation's chunk images for one grid; fills in lazily, nearest the camera first. */
class ChunkSet implements GroundChunkSet {
  readonly chunks: GroundChunk[];
  private readonly keys: string[];
  private readonly plan: ChunkRect[];
  private readonly listeners = new Set<(c: GroundChunk) => void>();
  private centre = { x: 0, y: 0 };
  private timer = 0;
  private running = false;
  private disposed = false;
  /** Chunks whose bake threw: skipped so one bad chunk can never stall the queue or hang waiters. */
  private failed = new Set<number>();
  private waiters: (() => void)[] = [];

  constructor(
    private readonly p: Provider3D,
    private readonly tiles: TileType[][],
    readonly rot: Rotation,
    private readonly dims: GridDims,
    plan: ChunkRect[],
  ) {
    this.plan = plan;
    this.chunks = plan.map((c) => ({ ...c, id: `${c.cx},${c.cy}`, art: null }));
    const surf = p.surfFor(tiles);
    this.keys = plan.map((c) => `${rot}|${chunkSignature(tiles, c)}|${surfaceSignature(surf, c)}`);
  }

  focus(pt: { x: number; y: number }): void {
    this.centre = pt;
  }
  want(pt: { x: number; y: number }): void {
    this.centre = pt;
    if (this.pending().length > 0) this.schedule();
  }
  onReady(cb: (c: GroundChunk) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
    this.finish();
  }

  /** Hand over everything already in memory; queue the rest. */
  start(): void {
    for (let i = 0; i < this.chunks.length; i++) {
      const art = this.p.chunkGet(this.keys[i] as string);
      if (art) (this.chunks[i] as GroundChunk).art = art;
    }
    if (this.pending().length > 0) this.schedule();
  }

  private pending(): number[] {
    const out: number[] = [];
    this.chunks.forEach((c, i) => {
      if (!c.art && !this.failed.has(i)) out.push(i);
    });
    const d = (i: number) => {
      const q = chunkCentre(this.rot, this.dims, this.plan[i] as ChunkRect);
      return Math.hypot(q.x - this.centre.x, q.y - this.centre.y);
    };
    return out.sort((a, b) => d(a) - d(b));
  }

  /** Bake the nearest `n` chunks now (boot): memory, then cache, then render. */
  async bakeNearest(n: number, step?: () => Promise<void>): Promise<void> {
    for (const i of this.pending().slice(0, n)) {
      await this.resolve(i, true);
      await step?.();
    }
  }

  private async resolve(i: number, emit: boolean): Promise<void> {
    const c = this.chunks[i] as GroundChunk;
    if (c.art || this.disposed) return;
    const key = this.keys[i] as string;
    const plan = this.plan[i] as ChunkRect;
    let art: GroundArt | null;
    try {
      art = this.p.chunkGet(key) ?? (await this.p.chunkFromCache(this.rot, this.dims, plan, key));
      if (!art) art = this.p.bakeChunk(this.tiles, this.rot, this.dims, plan, key);
    } catch (err) {
      console.warn('[art3d] ground chunk bake failed', err);
      this.failed.add(i);
      return;
    }
    c.art = art;
    if (emit) for (const cb of this.listeners) cb(c);
  }

  private schedule(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.p.workshop.holds++;
    const tickOnce = async (): Promise<void> => {
      const next = this.pending()[0];
      if (next === undefined || this.disposed) {
        this.running = false;
        this.p.workshop.holds--;
        this.p.workshop.releaseSoon(800);
        this.finish();
        return;
      }
      await this.resolve(next, true);
      this.timer = window.setTimeout(() => void tickOnce(), 0);
    };
    this.timer = window.setTimeout(() => void tickOnce(), 0);
  }

  whenDone(): Promise<void> {
    if (this.pending().length === 0 || this.disposed) return Promise.resolve();
    this.schedule();
    return new Promise((r) => this.waiters.push(r));
  }
  private finish(): void {
    const w = this.waiters;
    this.waiters = [];
    for (const r of w) r();
  }
}
