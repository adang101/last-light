/**
 * The P2 pixel battle board, DOM-free: which baked piece stands on each tile, and the ground of any chunk of the
 * board composed pixel for pixel from the baked textures (tileAtlas.ts) for a camera rotation.
 *
 * The ground is painted in the camera's rotated grid at 1x: each pixel takes its tile's surface texture (natural
 * surfaces fray into each other along noisy borders, paved ones keep crisp edges with a dark kerb line), then
 * world-anchored detail stamps, a faint tile grid on natural ground, the contact shadows of cover, hazard tiles,
 * raised high ground (a top 16 px up with lit left and shaded right side faces), and the board's edge. A tile-id
 * buffer goes with every chunk so the fog of war can darken exactly the hidden tiles (a palette remap, remap.ts).
 *
 * Cover, building walls, roofs and biome runs are separate sprites (the renderer depth-sorts them with the units);
 * `pieceFor` mirrors the 3D board's choices (art3d/shared.ts buildingTag) so maps look the same in kind.
 */
import { PixelBuffer, stamp } from './buffer';
import {
  FACE_W,
  HIGH_PX,
  PATCH_H,
  PATCH_W,
  SKIRT_PX,
  patchIndex,
  type FaceStyle,
  type HazardStyle,
  type SurfaceTex,
} from './ground';
import { rotateMask, runVariants, type PropKind, type RunKind } from './boardProps';
import { frameBuffer, type TileAtlas } from './tileAtlas';
import { DARKER, FOGGED } from './remap';
import type { BoardTheme } from './boardThemes';
import { OUTLINE, TRANSPARENT } from './palette';
import { GROUND_STAMPS, hash } from './tiles';
import {
  alongOf,
  buildingTag,
  isSolidBlock,
  resolveSurfaces,
  roofTag,
  tileHash,
  variantFor,
  type ArtBiome,
  type ChunkRect,
  type Surface,
} from '../art3d/shared';
import { buildingRoles, type BuildingDef, type TileType } from '../../shared/battle';
import { rotatePoint, unrotatePoint, type GridDims, type Rotation } from '../battle/iso';

/** A piece on a tile: an atlas frame name and the rotation the renderer keys it by. */
export interface PieceRef {
  /** Atlas frame (`p:...` or `r:...`). */
  frame: string;
  /** A second frame drawn on top (rooftop clutter), if any. */
  extra?: { frame: string; dy: number };
}

const SOFT = new Set<SurfaceTex>([
  'dust',
  'dust_canyon',
  'turf',
  'rock',
  'field_u',
  'field_v',
  'glass',
]);

interface BiomeLook {
  high: { top: SurfaceTex; face: FaceStyle };
  skirt: FaceStyle;
  hazard: (x: number, y: number) => HazardStyle;
}

const LOOK: Record<ArtBiome, BiomeLook> = {
  outskirts: {
    high: { top: 'high_plinth', face: 'plinth' },
    skirt: 'earth',
    hazard: (x, y) => (tileHash(x, y, 4) > 0.5 ? 'fire' : 'energy'),
  },
  canyon: {
    high: { top: 'high_mesa', face: 'mesa' },
    skirt: 'earth',
    hazard: (x, y) => (tileHash(x, y, 4) > 0.5 ? 'fire' : 'energy'),
  },
  farmland: { high: { top: 'high_bank', face: 'bank' }, skirt: 'earth', hazard: () => 'ditch' },
  vael_site: {
    high: { top: 'high_dais', face: 'dais' },
    skirt: 'glassrock',
    hazard: () => 'energy',
  },
};

/** Surfaces with a direction (furrows, launch rails, painted walkways) and their picture for the odd rotations. */
const ACROSS: Partial<Record<SurfaceTex, SurfaceTex>> = {
  field_u: 'field_v',
  deck_rail: 'deck_rail_v',
  deck_walk: 'deck_walk_v',
};

/** The pixel board of one map: its atlases, surfaces and buildings. */
export class PixelBoard {
  readonly surf: Surface[][];
  private readonly frames = new Map<
    string,
    { a: TileAtlas; f: [number, number, number, number, number, number] }
  >();
  private readonly mat: 'h' | 'a';

  constructor(
    atlases: readonly TileAtlas[],
    readonly tiles: readonly (readonly TileType[])[],
    readonly biome: ArtBiome,
    overlay?: readonly string[] | null,
    buildings?: readonly BuildingDef[] | null,
    /** A P7 theme over the biome (boardThemes.ts: the crash site, the Anvil range). */
    private readonly theme?: BoardTheme | null,
  ) {
    for (const a of atlases)
      for (const [k, f] of Object.entries(a.file.frames)) this.frames.set(k, { a, f });
    const roles =
      buildings && buildings.length ? buildingRoles(tiles as TileType[][], buildings) : null;
    this.surf = resolveSurfaces(tiles, overlay ?? null, roles, biome);
    this.mat = biome === 'vael_site' ? 'a' : 'h';
  }

  has(frame: string): boolean {
    return this.frames.has(frame);
  }

  /** A frame's pixels and anchor (a copy). */
  frame(name: string): { buf: PixelBuffer; ax: number; ay: number } | null {
    const e = this.frames.get(name);
    return e ? frameBuffer(e.a, name) : null;
  }

  // ------------------------------------------------------------------ pieces

  /** The piece standing on a cover tile for a camera rotation, or null. */
  pieceFor(type: TileType, x: number, y: number, rot: Rotation): PieceRef | null {
    if (type !== 'half' && type !== 'full' && type !== 'destructible') return null;
    const themed = this.theme?.piece?.(type, x, y, rot);
    if (themed) return themed;
    const tag = buildingTag(this.surf, type, x, y, this.tiles, this.biome);
    const prop = (k: PropKind, along = false): PieceRef => ({
      frame: `p:${k}:${(rot + (along ? 1 : 0)) % 4}`,
    });
    const run = (k: RunKind, mask: number, v = 0): PieceRef => ({
      frame: `r:${k}:${rotateMask(mask, rot)}:${v % runVariants(k)}`,
    });
    const along = alongOf(x, y);
    const c0 = tag.charAt(0);
    const num = Number.parseInt(tag.slice(1), 10) || 0;
    if (c0 === 'w') return run(`${this.mat}_wall`, num);
    if (c0 === 'n') return run(`${this.mat}_window`, num);
    if (c0 === 'i') return run(`${this.mat}_inner`, num);
    if (tag === 'c') return prop(variantFor(x, y) % 2 ? 'btable' : 'bcrate', along);
    if (c0 === 'F' || c0 === 'H') {
      const mask = Number.parseInt(tag.charAt(1), 16);
      const style = tag.charAt(2);
      const v = Number.parseInt(tag.charAt(3), 10) || 0;
      if (this.biome === 'canyon')
        return c0 === 'F'
          ? mask === 0
            ? prop('outcrop', along)
            : run('cliff', mask, v % 2)
          : prop(v % 2 ? 'boulders_b' : 'boulders', along);
      if (this.biome === 'farmland') {
        if (c0 === 'F') return run(style === 'a' ? 'hedge' : 'stonewall', mask, v % 2);
        if (style === 'c') return prop('bales', along);
        return run(style === 'a' ? 'fence' : 'drystone', mask);
      }
      if (this.biome === 'vael_site')
        return c0 === 'F'
          ? mask === 0
            ? prop('pylon')
            : run('vwall', mask)
          : mask === 0
            ? prop('shards', along)
            : run('vlow', mask);
    }
    if (c0 === 'o') {
      const kind = Number.parseInt(tag.charAt(1), 10);
      const a = tag.endsWith('a');
      const k: PropKind[] = [
        'blockwall',
        'container',
        'cratepile',
        'generator',
        'tank',
        'van',
        'truck',
        'container_b',
      ];
      return prop(k[kind] ?? 'cratepile', a);
    }
    const v = variantFor(x, y);
    const road = this.surf[y]?.[x] === 'road';
    if (type === 'destructible') return prop(v % 2 ? 'barrels_b' : 'barrels', along);
    if (type === 'half')
      return road
        ? prop(v === 0 ? 'barrier' : 'car', along)
        : prop((['sandbags', 'crates', 'lowblocks'] as const)[v] ?? 'sandbags', along);
    // A full tile in a solid block: the module mass, joined with its full neighbours.
    if (isSolidBlock(this.tiles, this.surf, x, y) || this.has('r:block:0:0')) {
      const f = (xx: number, yy: number): number =>
        this.tiles[yy]?.[xx] === 'full' &&
        !['floor', 'wall', 'inner', 'window'].includes(this.surf[yy]?.[xx] ?? '')
          ? 1
          : 0;
      const mask = f(x, y - 1) | (f(x + 1, y) << 1) | (f(x, y + 1) << 2) | (f(x - 1, y) << 3);
      if (this.has('r:block:0:0')) return run('block', mask);
    }
    return prop('cratepile', along);
  }

  /** The roof piece of a walk-in building tile (null outside buildings). */
  roofFor(x: number, y: number, rot: Rotation): PieceRef | null {
    const tag = roofTag(this.surf, x, y);
    if (!tag) return null;
    const mask = Number.parseInt(tag.slice(1), 10) || 0;
    const door = tag.includes('d');
    const ref: PieceRef = {
      frame: `r:${this.mat}_${door ? 'roofdoor' : 'roof'}:${rotateMask(mask, rot)}:0`,
    };
    const k = Number.parseInt(/k(\d)/.exec(tag)?.[1] ?? '0', 10);
    if (k && this.mat === 'h')
      ref.extra = { frame: `p:${k % 2 ? 'vent' : 'acunit'}:${(rot + k) % 4}`, dy: -60 };
    return ref;
  }

  /** A piece's pixels (the roof with its clutter merged in), anchored at the tile centre. */
  render(ref: PieceRef): { buf: PixelBuffer; ax: number; ay: number } | null {
    const base = this.frame(ref.frame);
    if (!base || !ref.extra) return base;
    const top = this.frame(ref.extra.frame);
    if (!top) return base;
    // Grow the buffer if the clutter pokes out above the roof.
    const ox = Math.max(0, top.ax - base.ax);
    const oy = Math.max(0, top.ay - ref.extra.dy - base.ay);
    const w = Math.max(base.buf.w + ox, ox + base.ax - top.ax + top.buf.w);
    const h = base.buf.h + oy;
    const out = new PixelBuffer(w, h);
    out.blit(base.buf, ox, oy);
    out.blit(top.buf, ox + base.ax - top.ax, oy + base.ay + ref.extra.dy - top.ay);
    return { buf: out, ax: base.ax + ox, ay: base.ay + oy };
  }

  // ------------------------------------------------------------------ ground

  private surfTex(x: number, y: number): SurfaceTex {
    const themed = this.theme?.surface?.(x, y);
    if (themed) return themed;
    const s = this.surf[y]?.[x] ?? 'dust';
    switch (s) {
      case 'road':
        return 'road';
      case 'walk':
        return 'walk';
      case 'lot':
        return this.biome === 'vael_site' ? 'lot_vael' : 'lot';
      case 'dust':
        return this.biome === 'canyon' ? 'dust_canyon' : 'dust';
      case 'turf':
        return 'turf';
      case 'rock':
        return 'rock';
      case 'glass':
        return 'glass';
      case 'field':
        return 'field_u';
      default:
        return this.biome === 'vael_site' ? 'floor_vael' : 'floor';
    }
  }

  /**
   * Compose the ground of chunk `c` for rotation `rot`. `rect` is the world-pixel rectangle the image covers
   * (integers). Returns the indexed image and, per pixel, the index (y * w + x) of the tile it shows (-1 none).
   */
  composeChunk(
    tiles: readonly (readonly TileType[])[],
    rot: Rotation,
    dims: GridDims,
    c: ChunkRect,
    rect: { x: number; y: number; w: number; h: number },
  ): { buf: PixelBuffer; tile: Int32Array } {
    const W = rect.w;
    const H = rect.h;
    const buf = new PixelBuffer(W, H);
    const tileOf = new Int32Array(W * H).fill(-1);
    const sid = new Int16Array(W * H).fill(-1);
    const rd = rot % 2 === 0 ? dims : { w: dims.h, h: dims.w };
    // World pixel -> texture space (rotated grid point (0, 0) at the origin).
    const offX = (rd.w - rd.h) * 16;
    const offY = (rd.w + rd.h) * 8;
    const tex = new Map<SurfaceTex, Uint8Array>();
    const patch = (t: SurfaceTex): Uint8Array => {
      let p = tex.get(t);
      if (!p) {
        p = this.frame(`s:${t}`)?.buf.px ?? new Uint8Array(PATCH_W * PATCH_H);
        tex.set(t, p);
      }
      return p;
    };
    const texIds = new Map<SurfaceTex, number>();
    const texId = (t: SurfaceTex): number => {
      let i = texIds.get(t);
      if (i === undefined) texIds.set(t, (i = texIds.size));
      return i;
    };
    const inBoard = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < dims.w && y < dims.h;
    const typeAt = (x: number, y: number): TileType | null =>
      inBoard(x, y) ? (tiles[y]?.[x] ?? null) : null;
    const fieldTex = (t: SurfaceTex): SurfaceTex => (rot % 2 === 1 ? (ACROSS[t] ?? t) : t);
    const hz = new Map<string, PixelBuffer | null>();
    const look = LOOK[this.biome];

    // 1. Flat ground.
    for (let j = 0; j < H; j++) {
      const Y = rect.y + j;
      for (let i = 0; i < W; i++) {
        const X = rect.x + i;
        const xt = X + offX;
        const yt = Y + offY;
        // Rotated grid point of the pixel centre, then the world point.
        const u = (yt + 0.5) / 32 + (xt + 0.5) / 64;
        const v = (yt + 0.5) / 32 - (xt + 0.5) / 64;
        const w = unrotatePoint({ x: u, y: v }, rot, dims);
        const tx = Math.floor(w.x);
        const ty = Math.floor(w.y);
        if (tx < c.x0 || ty < c.y0 || tx >= c.x1 || ty >= c.y1) continue;
        let t = this.surfTex(tx, ty);
        if (SOFT.has(t)) {
          const jx = (smooth(w.x * 2.2, w.y * 2.2, 5) - 0.5) * 0.5;
          const jy = (smooth(w.x * 2.2, w.y * 2.2, 9) - 0.5) * 0.5;
          const sx = Math.floor(w.x + jx);
          const sy = Math.floor(w.y + jy);
          if (inBoard(sx, sy)) {
            const t1 = this.surfTex(sx, sy);
            if (SOFT.has(t1)) t = t1;
          }
        }
        t = fieldTex(t);
        const k = j * W + i;
        let col = patch(t)[patchIndex(xt, yt)] as number;
        if (typeAt(tx, ty) === 'hazard') {
          const style = look.hazard(tx, ty);
          const v2 = tileHash(tx, ty, 6) > 0.5 ? 1 : 0;
          const key = `${style}:${v2}`;
          if (!hz.has(key)) hz.set(key, this.frame(`z:${key}`)?.buf ?? null);
          const hb = hz.get(key);
          if (hb) {
            // The rotated tile's top corner, in texture space.
            const r0 = rotTopCorner(tx, ty, rot, dims);
            const topX = (r0.x - r0.y) * 32;
            const topY = (r0.x + r0.y) * 16;
            const hcol = hb.get(xt - topX + 32, yt - topY);
            if (hcol !== TRANSPARENT) col = hcol;
          }
        }
        buf.px[k] = col;
        tileOf[k] = ty * dims.w + tx;
        sid[k] = texId(t);
      }
    }
    const isSoftId = new Set([...texIds].filter(([t]) => SOFT.has(t)).map(([, i]) => i));
    // 2. Kerb lines where paved ground meets another surface, a faint grid on natural ground.
    const kerb: number[] = [];
    const grid: number[] = [];
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        const s = sid[k] as number;
        if (s < 0) continue;
        const r = i + 1 < W ? k + 1 : -1;
        const d = j + 1 < H ? k + W : -1;
        const differs = (n: number): boolean => n >= 0 && (sid[n] as number) >= 0 && sid[n] !== s;
        if (!isSoftId.has(s) && (differs(r) || differs(d) || differs(k - 1) || differs(k - W)))
          kerb.push(k);
        else if (
          isSoftId.has(s) &&
          ((r >= 0 && tileOf[r] !== tileOf[k] && tileOf[r] !== -1) ||
            (d >= 0 && tileOf[d] !== tileOf[k] && tileOf[d] !== -1))
        )
          if ((((rect.x + i) >> 1) & 1) === 0) grid.push(k);
      }
    for (const k of kerb) buf.px[k] = DARKER[buf.px[k] as number] as number;
    for (const k of grid) buf.px[k] = DARKER[buf.px[k] as number] as number;

    // World pixel of a continuous world grid point, relative to the rect.
    const toRect = (gx: number, gy: number): { x: number; y: number } => {
      const p = rotatePoint({ x: gx, y: gy }, rot, dims);
      return {
        x: Math.round((p.x - p.y) * 32 - offX - rect.x),
        y: Math.round((p.x + p.y) * 16 - offY - rect.y),
      };
    };
    // 3. Detail stamps (world-anchored): tufts on turf, pebbles on dust, cracks on rock and asphalt.
    for (let ty = c.y0; ty < c.y1; ty++)
      for (let tx = c.x0; tx < c.x1; tx++) {
        const type = typeAt(tx, ty);
        if (type !== 'open') continue;
        const t = this.surfTex(tx, ty);
        for (let n = 0; n < 2; n++) {
          const h = tileHash(tx, ty, 50 + n);
          const pick =
            t === 'turf' || t === 'field_u'
              ? h < 0.7
                ? h < 0.35
                  ? 0
                  : 1
                : -1
              : t === 'dust' || t === 'dust_canyon'
                ? h < 0.55
                  ? h < 0.2
                    ? 3
                    : 2
                  : -1
                : t === 'rock' || t === 'road'
                  ? h < 0.35
                    ? 4
                    : -1
                  : -1;
          if (pick < 0) continue;
          const p = toRect(
            tx + 0.2 + tileHash(tx, ty, 60 + n) * 0.6,
            ty + 0.2 + tileHash(tx, ty, 70 + n) * 0.6,
          );
          const g = GROUND_STAMPS[pick];
          if (!g) continue;
          const tmp = new PixelBuffer(g.rows[0]?.length ?? 0, g.rows.length);
          stamp(tmp, g, 0, 0, tileHash(tx, ty, 80 + n) > 0.5);
          for (let yy = 0; yy < tmp.h; yy++)
            for (let xx = 0; xx < tmp.w; xx++) {
              const cc = tmp.get(xx, yy);
              const X = p.x + xx - 2;
              const Y = p.y + yy - 1;
              if (cc === TRANSPARENT || X < 0 || Y < 0 || X >= W || Y >= H) continue;
              if (tileOf[Y * W + X] !== ty * dims.w + tx) continue;
              buf.px[Y * W + X] = cc;
            }
        }
      }
    // 4. Contact shadows of cover: a darker oval under each object, leaning right (light from the upper left).
    for (let ty = c.y0 - 1; ty <= c.y1; ty++)
      for (let tx = c.x0 - 1; tx <= c.x1; tx++) {
        const type = typeAt(tx, ty);
        if (type !== 'half' && type !== 'full' && type !== 'destructible') continue;
        const s = this.surf[ty]?.[tx];
        if (s === 'wall' || s === 'window' || s === 'inner') continue;
        const ctr = toRect(tx + 0.5, ty + 0.5);
        const rx = type === 'half' ? 24 : 29;
        const ry = rx / 2;
        const cx = ctr.x + 5;
        const cy = ctr.y + 1;
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
          for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
            if (x < 0 || y < 0 || x >= W || y >= H) continue;
            const dx = (x + 0.5 - cx) / rx;
            const dy = (y + 0.5 - cy) / ry;
            if (dx * dx + dy * dy > 1) continue;
            const k = y * W + x;
            if (tileOf[k] < 0) continue;
            buf.px[k] = DARKER[buf.px[k] as number] as number;
          }
      }

    // 5. High ground and the board's edge, back to front in the camera frame.
    const raised: { tx: number; ty: number; ru: number; rv: number }[] = [];
    for (let ty = c.y0; ty < c.y1; ty++)
      for (let tx = c.x0; tx < c.x1; tx++) {
        const r = rotTopCorner(tx, ty, rot, dims);
        raised.push({ tx, ty, ru: r.x, rv: r.y });
      }
    raised.sort((a, b) => a.ru + a.rv - (b.ru + b.rv) || a.ru - b.ru);
    const isHighR = (ru: number, rv: number): boolean => {
      if (ru < 0 || rv < 0 || ru >= rd.w || rv >= rd.h) return false;
      const w = unrotatePoint({ x: ru + 0.5, y: rv + 0.5 }, rot, dims);
      return typeAt(Math.floor(w.x), Math.floor(w.y)) === 'high';
    };
    const P = (u: number, v: number): { x: number; y: number } => ({
      x: (u - v) * 32 - offX - rect.x,
      y: (u + v) * 16 - offY - rect.y,
    });
    const face = (name: string): PixelBuffer | null => this.frame(name)?.buf ?? null;
    const faces = {
      hl: face(`f:${look.high.face}:l:${HIGH_PX}`),
      hr: face(`f:${look.high.face}:r:${HIGH_PX}`),
      sl: this.theme?.edge?.l ?? face(`f:${look.skirt}:l:${SKIRT_PX}`),
      sr: this.theme?.edge?.r ?? face(`f:${look.skirt}:r:${SKIRT_PX}`),
    };
    const highTop = patch(look.high.top);
    const put = (x: number, y: number, col: number, tile: number): void => {
      if (x < 0 || y < 0 || x >= W || y >= H || col === TRANSPARENT) return;
      buf.px[y * W + x] = col;
      tileOf[y * W + x] = tile;
    };
    /** A face hanging under the edge from a to b (screen, b.x > a.x), `depth` px tall, lifted by `lift`. */
    const drawFace = (
      a: { x: number; y: number },
      b: { x: number; y: number },
      fb: PixelBuffer | null,
      depth: number,
      lift: number,
      tile: number,
    ): void => {
      if (!fb) return;
      const slope = (b.y - a.y) / (b.x - a.x);
      for (let x = a.x; x < b.x; x++) {
        const top = a.y + Math.floor((x - a.x) * slope + (slope > 0 ? 0.5 : 0)) - lift;
        const s = (((x + rect.x + offX) % FACE_W) + FACE_W) % FACE_W;
        for (let d = 0; d < depth; d++) put(x, top + d, fb.get(s, d), tile);
      }
    };
    for (const r of raised) {
      const tile = r.ty * dims.w + r.tx;
      const L = P(r.ru, r.rv + 1);
      const B = P(r.ru + 1, r.rv + 1);
      const Rr = P(r.ru + 1, r.rv);
      const T0 = P(r.ru, r.rv);
      // The board's edge under the two front edges of the map.
      if (r.rv === rd.h - 1) drawFace(L, B, faces.sl, SKIRT_PX, 0, tile);
      if (r.ru === rd.w - 1) drawFace(B, Rr, faces.sr, SKIRT_PX, 0, tile);
      if (typeAt(r.tx, r.ty) !== 'high') continue;
      if (!isHighR(r.ru, r.rv + 1)) drawFace(L, B, faces.hl, HIGH_PX, HIGH_PX, tile);
      if (!isHighR(r.ru + 1, r.rv)) drawFace(B, Rr, faces.hr, HIGH_PX, HIGH_PX, tile);
      // The raised top: the tile's diamond, 16 px up.
      for (let y = T0.y - HIGH_PX; y < B.y - HIGH_PX; y++)
        for (let x = L.x; x < Rr.x; x++) {
          const xt = x + rect.x + offX;
          const yt = y + HIGH_PX + rect.y + offY;
          const u = (yt + 0.5) / 32 + (xt + 0.5) / 64;
          const v = (yt + 0.5) / 32 - (xt + 0.5) / 64;
          if (Math.floor(u) !== r.ru || Math.floor(v) !== r.rv) continue;
          put(x, y, highTop[patchIndex(xt, yt)] as number, tile);
        }
      // An outline along the back edges that face lower ground.
      const back = (a: { x: number; y: number }, b: { x: number; y: number }): void => {
        const slope = (b.y - a.y) / (b.x - a.x);
        for (let x = a.x; x < b.x; x++) {
          const y = a.y + Math.floor((x - a.x) * slope + (slope > 0 ? 0.5 : 0)) - HIGH_PX - 1;
          if (y >= 0 && y < H && x >= 0 && x < W && buf.px[y * W + x] !== TRANSPARENT)
            put(x, y, OUTLINE, tile);
        }
      };
      if (!isHighR(r.ru - 1, r.rv)) back(L, T0);
      if (!isHighR(r.ru, r.rv - 1)) back(T0, Rr);
    }
    return { buf, tile: tileOf };
  }

  /** A chunk image with the tiles the squad cannot see darkened (fog of war). */
  static fog(
    buf: PixelBuffer,
    tile: Int32Array,
    visible: readonly (readonly boolean[])[],
    w: number,
  ): PixelBuffer {
    const out = new PixelBuffer(buf.w, buf.h);
    for (let k = 0; k < buf.px.length; k++) {
      const c = buf.px[k] as number;
      const t = tile[k] as number;
      const hidden = t >= 0 && !(visible[Math.floor(t / w)]?.[t % w] ?? true);
      out.px[k] = hidden ? (FOGGED[c] as number) : c;
    }
    return out;
  }
}

/** The rotated-frame tile (top corner) of world tile (x, y). */
function rotTopCorner(
  x: number,
  y: number,
  rot: Rotation,
  dims: GridDims,
): { x: number; y: number } {
  const p = rotatePoint({ x: x + 0.5, y: y + 0.5 }, rot, dims);
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/** Smooth value noise in world grid space (border jitter between natural surfaces). */
function smooth(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const s = (t: number): number => t * t * (3 - 2 * t);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  const u = s(xf);
  const v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
