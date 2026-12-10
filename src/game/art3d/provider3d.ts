/**
 * The 3D art provider: owns the baked images, serves them to the renderer synchronously, and bakes
 * anything missing (a new rotation, a board after cover was destroyed) on demand with a short-lived
 * foundry that is disposed again when idle.
 */
import type Phaser from 'phaser';
import type { TileType } from '../../shared/battle';
import { groundBounds, type BlockArt, type GroundArt } from '../art/envArt';
import type { ArtProvider, Pose, ShieldArt, UnitArt } from '../art/provider';
import { facingIndex } from '../art/provider';
import { ART_KINDS, type ArtKind } from '../art/unitArt';
import type { GridDims, Rotation } from '../battle/iso';
import { OBJECT_FRAME, bakeGround, bakeObject, type ObjectImage } from './board';
import {
  FACINGS,
  DOWNED_FACINGS,
  FRAMES_PER_KIND,
  SHIELD_FRAME,
  atlasLayout,
  bakeShield,
  bakeUnitAtlas,
  type AtlasBuild,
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
import { alongOf, variantFor } from './shared';

export interface InitOptions {
  mapId: string;
  tiles: TileType[][];
  dims: GridDims;
  kinds: ArtKind[];
  dpr: number;
  /** Viewport in CSS px, used to pick the title key-art size class. */
  viewport?: { w: number; h: number };
  /** 0..1 */
  onProgress?: (frac: number) => void;
}

export interface BakeReport {
  ms: number;
  fromCache: number;
  baked: number;
  frames: number;
  /** Milliseconds per phase: units, shields, board, cover. */
  parts: Record<string, number>;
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

export class Provider3D implements ArtProvider {
  readonly mode = '3d' as const;
  readonly report: BakeReport = { ms: 0, fromCache: 0, baked: 0, frames: 0, parts: {} };
  private readonly shop = new Workshop();
  private readonly scale: number;
  private units = new Map<ArtKind, UnitArt>();
  private shields = new Map<'small' | 'tall', ShieldArt>();
  private grounds = new Map<string, GroundArt>();
  private objects = new Map<string, BlockArt>();
  private mapId: string;
  private pendingAim: { kind: ArtKind; build: AtlasBuild; key: string }[] = [];
  private aimReady = new Set<ArtKind>();

  constructor(
    private readonly game: Phaser.Game,
    opts: { mapId: string; dpr: number },
  ) {
    this.scale = bakeScale(opts.dpr);
    this.mapId = opts.mapId;
    this.dpr = opts.dpr;
  }
  private dpr: number;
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
      const { f, lib } = this.shop.get();
      const frames: Promise<void>[] = [];
      void frames;
      const sync = bakeUnitAtlasSync(f, lib, kind, this.scale);
      this.registerUnit(kind, sync, true);
      this.shop.releaseSoon();
      a = this.units.get(kind) as UnitArt;
    }
    return a;
  }

  shieldArt(kind: ArtKind): ShieldArt | null {
    return this.shields.get(shieldSize(kind)) ?? null;
  }

  ground(tiles: TileType[][], rot: Rotation, dims: GridDims): GroundArt {
    const sig = gridSignature(tiles);
    const k = `${sig}|${rot}`;
    let g = this.grounds.get(k);
    if (!g) {
      const { f, lib } = this.shop.get();
      const img = bakeGround(f, lib, tiles, rot, dims, this.scale);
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

  block(type: TileType, variant: number, x: number, y: number, rot: Rotation): BlockArt {
    const along = alongOf(x, y);
    const k = `${type}|${variant}|${along}|${rot}`;
    let b = this.objects.get(k);
    if (!b) {
      const { f, lib } = this.shop.get();
      b = toBlock(bakeObject(f, lib, type, variant, along, rot, this.scale));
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
    const sig = gridSignature(opts.tiles);

    // 1. Look in the cache for everything first (parallel).
    const unitKeys = new Map(
      kinds.map((k) => [k, artKey({ map: opts.mapId, dpr: opts.dpr, what: `unit:${k}` })]),
    );
    const sizes: ('small' | 'tall')[] = [...new Set(kinds.map(shieldSize))];
    const shieldKeys = new Map(
      sizes.map((s) => [s, artKey({ map: opts.mapId, dpr: opts.dpr, what: `shield:${s}` })]),
    );
    const groundKey = artKey({ map: opts.mapId, dpr: opts.dpr, what: `ground:${sig}:r0` });
    const covers = coverCombos(opts.tiles, 0);
    const objKeys = covers.map((c) =>
      artKey({ map: opts.mapId, dpr: opts.dpr, what: `obj:${c.type}:${c.variant}:${c.along}:r0` }),
    );
    const [unitHits, shieldHits, groundHit, objHits] = await Promise.all([
      Promise.all(kinds.map((k) => cacheGet(unitKeys.get(k) as string))),
      Promise.all(sizes.map((s) => cacheGet(shieldKeys.get(s) as string))),
      cacheGet(groundKey),
      Promise.all(objKeys.map((k) => cacheGet(k))),
    ]);

    const todoFrames =
      kinds.filter((_, i) => !unitHits[i]).length * FRAMES_PER_KIND +
      sizes.filter((_, i) => !shieldHits[i]).length +
      (groundHit ? 0 : 1) +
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
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i] as ArtKind;
      let atlas = unitHits[i] ?? null;
      if (atlas) this.report.fromCache++;
      else {
        const { f, lib } = this.shop.get();
        const build = await bakeUnitAtlas(f, lib, kind, this.scale, () => progress.step());
        atlas = build.info.canvas;
        this.report.baked++;
        this.report.frames += FRAMES_PER_KIND;
        this.pendingAim.push({ kind, build, key: unitKeys.get(kind) as string });
      }
      this.registerUnit(kind, atlas, !!unitHits[i]);
    }
    lap('units');
    // 3. Shields.
    for (let i = 0; i < sizes.length; i++) {
      const size = sizes[i] as 'small' | 'tall';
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
    // 4. Board rotation 0 + its cover sprites; other rotations are prebaked in the background.
    if (groundHit) {
      this.report.fromCache++;
      this.grounds.set(`${sig}|0`, groundFromCanvas(groundHit, opts.dims, 0));
    } else {
      const { f, lib } = this.shop.get();
      const img = bakeGround(f, lib, opts.tiles, 0, opts.dims, this.scale);
      this.grounds.set(`${sig}|0`, img);
      this.report.baked++;
      stores.push(cachePut(groundKey, img.canvas));
      await progress.step();
    }
    lap('ground');
    for (let i = 0; i < covers.length; i++) {
      const c = covers[i] as CoverCombo;
      const hit = objHits[i];
      const k = `${c.type}|${c.variant}|${c.along}|0`;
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
        const img = bakeObject(f, lib, c.type, c.variant, c.along, 0, this.scale);
        this.objects.set(k, toBlock(img));
        stores.push(cachePut(objKeys[i] as string, img.canvas));
        this.report.baked++;
        await progress.step();
      }
    }
    lap('cover');
    if (opts.viewport) {
      const cls = viewportClass(opts.viewport.w, opts.viewport.h);
      const key = artKey({ map: 'title', dpr: opts.dpr, what: `title:${cls}` });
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

  /** After boot: the aim rows, then the other board rotations, one item per tick. */
  private async finishInBackground(tiles: TileType[][], dims: GridDims): Promise<void> {
    this.shop.holds++;
    for (const p of this.pendingAim) {
      await p.build.bakeAim(() => tick());
      p.build.dispose();
      this.aimReady.add(p.kind);
      const tex = this.game.textures.get(`u3_${p.kind}`) as Phaser.Textures.CanvasTexture;
      tex.refresh();
      void cachePut(p.key, tex.getSourceImage() as HTMLCanvasElement);
    }
    this.pendingAim = [];
    await this.prebake(tiles, dims);
    this.shop.holds--;
    this.shop.releaseSoon(800);
  }

  /** Bake the other three rotations (board + cover) one item per tick while the player is busy. */
  private async prebake(tiles: TileType[][], dims: GridDims): Promise<void> {
    for (const rot of [1, 2, 3] as Rotation[]) {
      await tick();
      this.ground(tiles, rot, dims);
      for (const c of coverCombos(tiles, rot)) {
        await tick();
        this.block(c.type, c.variant, c.x, c.y, rot);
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

  private registerShield(size: 'small' | 'tall', c: HTMLCanvasElement): void {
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
    this.shop.dispose();
  }
}

interface CoverCombo {
  type: TileType;
  variant: number;
  along: boolean;
  x: number;
  y: number;
}

/** Distinct cover sprites a grid needs at one rotation. */
export function coverCombos(tiles: readonly (readonly TileType[])[], rot: number): CoverCombo[] {
  const seen = new Set<string>();
  const out: CoverCombo[] = [];
  void rot;
  for (let y = 0; y < tiles.length; y++) {
    const row = tiles[y] as readonly TileType[];
    for (let x = 0; x < row.length; x++) {
      const type = row[x] as TileType;
      if (type !== 'half' && type !== 'full' && type !== 'destructible') continue;
      const variant = variantFor(x, y);
      const along = alongOf(x, y);
      const k = `${type}|${variant}|${along}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ type, variant, along, x, y });
    }
  }
  return out;
}

function toBlock(o: ObjectImage): BlockArt {
  const s = o.canvas.width / OBJECT_FRAME.w;
  return { canvas: o.canvas, scale: s, ox: o.ox / o.scale, oy: o.oy / o.scale };
}

function groundFromCanvas(canvas: HTMLCanvasElement, dims: GridDims, rot: Rotation): GroundArt {
  // Rebuild the world-px origin exactly as the baker computed it.
  const gb = groundBounds(rot, dims, 1);
  return { canvas, scale: canvas.width / (gb.maxX - gb.minX), x: gb.minX, y: gb.minY };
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
  const p = new Provider3D(game, { mapId: opts.mapId, dpr: opts.dpr });
  await p.init(opts);
  return { provider: p, report: p.report };
}

export { ART_KINDS };
