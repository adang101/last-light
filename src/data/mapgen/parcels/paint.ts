/**
 * Stamp painter: builds a parcel from drawing operations instead of a hand-typed grid, so the larger biome
 * parcels (canyon rock, crop fields, pylon fields) stay readable and every variant is deterministic. A `Stamp`
 * is a terrain grid plus a surface grid; `build()` seals unreachable pockets, derives the entrances and hands
 * the rows to the usual `parcel()` helper (marker letters are explained in dsl.ts).
 */
import { Rng } from '../../../shared/rng';
import type { ParcelDef, ParcelKind } from '../../../shared/mapgen/types';
import { parcel } from './dsl';

const SOLID = 'hFD';
type Rect = readonly [number, number, number, number];

export interface BuildSpec {
  id: string;
  kind: ParcelKind;
  biome: string;
  zones: readonly string[];
  weight?: number;
  strict?: boolean;
}

export class Stamp {
  readonly t: string[][];
  readonly s: string[][];
  readonly rng: Rng;
  private readonly keep: boolean[][];
  private readonly footprints: [number, number, number, number][] = [];

  constructor(
    readonly w: number,
    readonly h: number,
    seed: number,
    surface = 'd',
  ) {
    this.rng = new Rng(seed * 7919 + 13);
    this.t = Array.from({ length: h }, () => Array<string>(w).fill('.'));
    this.s = Array.from({ length: h }, () => Array<string>(w).fill(surface));
    this.keep = Array.from({ length: h }, () => Array<boolean>(w).fill(false));
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x: number, y: number): string {
    return this.t[y]?.[x] ?? 'F';
  }
  solid(x: number, y: number): boolean {
    return !this.inside(x, y) || SOLID.includes(this.get(x, y));
  }
  put(x: number, y: number, ch: string): this {
    if (this.inside(x, y)) (this.t[y] as string[])[x] = ch;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.put(i, j, ch);
    return this;
  }
  surf(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (this.inside(i, j)) (this.s[j] as string[])[i] = ch;
    return this;
  }
  surfEllipse(cx: number, cy: number, rx: number, ry: number, ch: string): this {
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++)
        if (((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) (this.s[j] as string[])[i] = ch;
    return this;
  }
  /** Surface of every tile currently holding `ch` (e.g. paint the surface under all crop rows). */
  surfWhere(ch: string, surface: string): this {
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++)
        if (this.get(i, j) === ch) (this.s[j] as string[])[i] = surface;
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, ch: string): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++)
      this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch);
    return this;
  }
  /** Rim of a rectangle. */
  frame(x: number, y: number, w: number, h: number, ch: string): this {
    for (let i = x; i < x + w; i++) this.put(i, y, ch).put(i, y + h - 1, ch);
    for (let j = y; j < y + h; j++) this.put(x, j, ch).put(x + w - 1, j, ch);
    return this;
  }
  /** Filled ellipse, with a ragged edge when `rough` > 0 (only over tiles accepted by `over`). */
  blob(cx: number, cy: number, rx: number, ry: number, ch: string, rough = 0.15, over = '.'): this {
    for (let j = Math.floor(cy - ry - 1); j <= Math.ceil(cy + ry + 1); j++)
      for (let i = Math.floor(cx - rx - 1); i <= Math.ceil(cx + rx + 1); i++) {
        if (!this.inside(i, j) || !over.includes(this.get(i, j)) || this.keep[j]?.[i]) continue;
        const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2;
        if (d <= 1 - rough * this.rng.next()) this.put(i, j, ch);
      }
    return this;
  }
  /**
   * Fill from one side with a ragged boundary: the solid mass is `depth` tiles deep (+/- jitter) on `side`,
   * the rest stays open fringe. The boundary wanders by at most one tile per step.
   */
  cliff(side: 'n' | 'e' | 's' | 'w', depth: number, jitter = 1, ch = 'F'): this {
    const along = side === 'n' || side === 's' ? this.w : this.h;
    const across = side === 'n' || side === 's' ? this.h : this.w;
    let d = depth;
    for (let a = 0; a < along; a++) {
      d = Math.max(1, Math.min(across - 2, d + this.rng.int(-jitter, jitter)));
      if (Math.abs(d - depth) > jitter + 1) d = depth;
      for (let k = 0; k < d; k++) {
        const x = side === 'w' ? k : side === 'e' ? this.w - 1 - k : a;
        const y = side === 'n' ? k : side === 's' ? this.h - 1 - k : a;
        this.put(x, y, ch);
      }
    }
    return this;
  }
  /** Open the outermost ring of tiles on the given sides (neighbouring parcels then always connect). */
  clearEdge(sides = 'nesw'): this {
    const x0 = sides.includes('w') ? 0 : 1;
    const x1 = sides.includes('e') ? this.w - 1 : this.w - 2;
    const y0 = sides.includes('n') ? 0 : 1;
    const y1 = sides.includes('s') ? this.h - 1 : this.h - 2;
    for (let i = x0; i <= x1; i++) {
      if (sides.includes('n') && !this.inFootprint(i, 0)) this.put(i, 0, '.');
      if (sides.includes('s') && !this.inFootprint(i, this.h - 1)) this.put(i, this.h - 1, '.');
    }
    for (let j = y0; j <= y1; j++) {
      if (sides.includes('w') && !this.inFootprint(0, j)) this.put(0, j, '.');
      if (sides.includes('e') && !this.inFootprint(this.w - 1, j)) this.put(this.w - 1, j, '.');
    }
    return this;
  }
  /**
   * A hedge (or wall) round the stamp with one gap of `gap` tiles per side, at a random place off the corners.
   * Draw it last: it replaces whatever stands on the rim, except building walls and markers.
   */
  hedgeRing(sides = 'nesw', gap = 3, ch = 'F'): this {
    for (const side of ['n', 'e', 's', 'w'] as const) {
      if (!sides.includes(side)) continue;
      const len = side === 'n' || side === 's' ? this.w : this.h;
      const g0 = this.rng.int(1, len - gap - 1);
      for (let i = 0; i < len; i++) {
        if (i >= g0 && i < g0 + gap) continue;
        const x = side === 'w' ? 0 : side === 'e' ? this.w - 1 : i;
        const y = side === 'n' ? 0 : side === 's' ? this.h - 1 : i;
        if (!this.inFootprint(x, y) && '.'.includes(this.get(x, y))) this.put(x, y, ch);
      }
    }
    return this;
  }
  /** Reserve tiles so later random scatter/blobs leave them alone. */
  reserve(x: number, y: number, w: number, h: number): this {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (this.inside(i, j)) (this.keep[j] as boolean[])[i] = true;
    return this;
  }
  /** Marker letter(s); the tiles become open ground (a marker is never solid). */
  mark(x: number, y: number, ch: string, w = 1, h = 1): this {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        if (!this.inside(i, j)) throw new Error(`mark ${ch} at ${i},${j} is outside the stamp`);
        this.put(i, j, ch);
      }
    return this.reserve(x - 1, y - 1, w + 2, h + 2);
  }
  /** A pod socket: clears a 5x5 patch of loose cover round (cx, cy) first (not building walls). */
  pod(cx: number, cy: number, tag: '1' | '2' | '3' = '2'): this {
    if (tag !== '1')
      for (let j = cy - 2; j <= cy + 2; j++)
        for (let i = cx - 2; i <= cx + 2; i++)
          if (this.inside(i, j) && !this.inFootprint(i, j)) this.put(i, j, '.');
    return this.mark(cx - 1, cy - 1, tag, 3, 3).reserve(cx - 2, cy - 2, 5, 5);
  }
  reserved(x: number, y: number): boolean {
    return this.keep[y]?.[x] ?? false;
  }
  /** True when any of the eight neighbours of (x, y) is solid. */
  solidAround(x: number, y: number): boolean {
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) if ((i || j) && this.solid(x + i, y + j)) return true;
    return false;
  }
  inFootprint(x: number, y: number): boolean {
    return this.footprints.some(
      ([bx, by, bw, bh]) => x >= bx && y >= by && x < bx + bw && y < by + bh,
    );
  }
  /**
   * Scatter `n` single-tile objects on open ground, each with `gap` clear tiles round it (so they never
   * pinch a lane shut). `region` limits the area, `margin` keeps the parcel edge clear for neighbours.
   */
  scatter(
    ch: string,
    n: number,
    opts: { region?: Rect; gap?: number; margin?: number } = {},
  ): this {
    const [rx, ry, rw, rh] = opts.region ?? [0, 0, this.w, this.h];
    const gap = opts.gap ?? 1;
    const margin = opts.margin ?? 1;
    let placed = 0;
    for (let tries = 0; tries < n * 40 && placed < n; tries++) {
      const x = this.rng.int(rx, rx + rw - 1);
      const y = this.rng.int(ry, ry + rh - 1);
      if (x < margin || y < margin || x >= this.w - margin || y >= this.h - margin) continue;
      if (this.get(x, y) !== '.' || this.keep[y]?.[x] || this.inFootprint(x, y)) continue;
      let clear = true;
      for (let j = -gap; j <= gap && clear; j++)
        for (let i = -gap; i <= gap; i++) if ((i || j) && this.solid(x + i, y + j)) clear = false;
      if (!clear) continue;
      this.put(x, y, ch);
      placed++;
    }
    return this;
  }
  /**
   * A walk-in building: wall ring `F` (corners always), `h` windows, doorways `.`, floor surface inside.
   * `doors` are tile positions on the ring. The footprint is recorded for the parcel.
   */
  building(
    x: number,
    y: number,
    w: number,
    h: number,
    doors: readonly (readonly [number, number])[],
    opts: { windows?: readonly (readonly [number, number])[]; floor?: string; wall?: string } = {},
  ): this {
    this.rect(x, y, w, h, '.').frame(x, y, w, h, opts.wall ?? 'F');
    for (const [dx, dy] of doors) this.put(dx, dy, '.');
    for (const [wx, wy] of opts.windows ?? []) this.put(wx, wy, 'h');
    this.surf(x, y, w, h, opts.floor ?? 'p');
    this.footprints.push([x, y, w, h]);
    return this.reserve(x, y, w, h);
  }
  /**
   * Make the stamp one walkable area: a pocket holding a marker is joined to the main area by cutting the
   * shortest corridor through the rock (never through a building wall); any other pocket is filled in.
   */
  seal(): this {
    const MARKERS = 'TCRPYXELZs123';
    for (let round = 0; round < 12; round++) {
      const comps = this.components();
      if (comps.length <= 1) return this;
      const main = comps.reduce(
        (a, c) => (c.length > a.length ? c : a),
        comps[0] as [number, number][],
      );
      const stray = comps.find(
        (c) => c !== main && c.some(([x, y]) => MARKERS.includes(this.get(x, y))),
      );
      if (!stray) {
        for (const comp of comps) if (comp !== main) for (const [x, y] of comp) this.put(x, y, 'F');
        return this;
      }
      const inMain = new Set(main.map(([x, y]) => y * this.w + x));
      const prev = new Map<number, number>();
      const queue: number[] = stray.map(([x, y]) => y * this.w + x);
      for (const q of queue) prev.set(q, -1);
      let hit = -1;
      for (let i = 0; i < queue.length && hit < 0; i++) {
        const cur = queue[i] as number;
        const cx = cur % this.w;
        const cy = (cur - cx) / this.w;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!this.inside(nx, ny) || this.inFootprint(nx, ny)) continue;
          const ni = ny * this.w + nx;
          if (prev.has(ni)) continue;
          prev.set(ni, cur);
          if (inMain.has(ni)) {
            hit = ni;
            break;
          }
          queue.push(ni);
        }
      }
      if (hit < 0) throw new Error('stamp has a marker pocket that cannot be connected');
      for (let at = prev.get(hit) as number; at >= 0; at = prev.get(at) as number)
        this.put(at % this.w, Math.floor(at / this.w), '.');
    }
    return this;
  }
  private components(): [number, number][][] {
    const seen = Array.from({ length: this.h }, () => Array<boolean>(this.w).fill(false));
    const comps: [number, number][][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.solid(x, y) || (seen[y] as boolean[])[x]) continue;
        const comp: [number, number][] = [[x, y]];
        (seen[y] as boolean[])[x] = true;
        for (let q = 0; q < comp.length; q++) {
          const [cx, cy] = comp[q] as [number, number];
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (this.solid(nx, ny) || (seen[ny] as boolean[])[nx]) continue;
            (seen[ny] as boolean[])[nx] = true;
            comp.push([nx, ny]);
          }
        }
        comps.push(comp);
      }
    return comps;
  }
  /** Share of walkable tiles (for authoring checks). */
  openShare(): number {
    let open = 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.solid(x, y)) open++;
    return open / (this.w * this.h);
  }

  build(spec: BuildSpec): ParcelDef {
    this.seal();
    const rows = this.t.map((r) => r.join(''));
    const open = (x: number, y: number) => !this.solid(x, y);
    let entrances = '';
    if (rows[0]?.split('').some((_, x) => open(x, 0))) entrances += 'n';
    if (rows.some((_, y) => open(this.w - 1, y))) entrances += 'e';
    if (rows[0]?.split('').some((_, x) => open(x, this.h - 1))) entrances += 's';
    if (rows.some((_, y) => open(0, y))) entrances += 'w';
    return parcel({
      id: spec.id,
      kind: spec.kind,
      rows,
      surfaces: this.s.map((r) => r.join('')),
      entrances,
      biomes: [spec.biome],
      zones: spec.zones,
      ...(spec.strict ? { strict: true } : {}),
      ...(this.footprints.length > 0 ? { buildings: this.footprints } : {}),
      ...(spec.weight !== undefined ? { weight: spec.weight } : {}),
    });
  }
}
