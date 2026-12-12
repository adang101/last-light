/**
 * Plot stage helpers. A plot template draws roads and returns the zones the parcel stage fills.
 *
 * Templates are written in a canonical orientation through a `PlotCanvas`, which applies a random symmetry
 * (transpose / flip) on the way out, so one template gives up to eight different skeletons. Zones are always
 * multiples of 8 in their long sides so the parcel library (8x8, 8x16, 16x8, 16x16) fits exactly.
 */
import { Rng } from '../rng';
import { createBlueprint, fillSurface, setTile } from './blueprint';
import type { Blueprint, MapGenParams, PlotDef, Side, Zone } from './types';

export interface UnitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class PlotCanvas {
  private readonly road_: Uint8Array;
  private readonly zones_: Zone[] = [];
  private readonly transpose: boolean;
  private readonly flipX: boolean;
  private readonly flipY: boolean;

  constructor(
    readonly bp: Blueprint,
    readonly rng: Rng,
    symmetry = true,
  ) {
    this.road_ = new Uint8Array(bp.width * bp.height);
    const square = bp.width === bp.height;
    this.transpose = symmetry && square && rng.chance(50);
    this.flipX = symmetry && rng.chance(50);
    this.flipY = symmetry && rng.chance(50);
  }

  /** Canonical rect -> map rect. */
  private map(r: UnitRect): UnitRect {
    let { x, y, w, h } = r;
    if (this.transpose) [x, y, w, h] = [y, x, h, w];
    if (this.flipX) x = this.bp.width - x - w;
    if (this.flipY) y = this.bp.height - y - h;
    return { x, y, w, h };
  }

  /** Lay a road / path strip (open ground with the road surface). */
  road(r: UnitRect, surface = '='): void {
    const m = this.map(r);
    fillSurface(this.bp, m, surface);
    for (let y = m.y; y < m.y + m.h; y++)
      for (let x = m.x; x < m.x + m.w; x++) this.road_[y * this.bp.width + x] = 1;
  }

  /** Set the terrain character of a rect (plots that cut passages out of solid rock, flood channels...). */
  terrain(r: UnitRect, ch: string): void {
    const m = this.map(r);
    for (let y = m.y; y < m.y + m.h; y++)
      for (let x = m.x; x < m.x + m.w; x++) setTile(this.bp, x, y, ch);
  }

  /** Paint a non-road surface (fringe dust etc.) without making it count as road. */
  surface(r: UnitRect, ch: string): void {
    fillSurface(this.bp, this.map(r), ch);
  }

  zone(id: string, r: UnitRect, tags: readonly string[] = []): Zone {
    const m = this.map(r);
    const z: Zone = { id, ...m, roadSides: [], tags: [...tags] };
    this.zones_.push(z);
    return z;
  }

  isRoad(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.bp.width && y < this.bp.height
      ? this.road_[y * this.bp.width + x] === 1
      : false;
  }

  /** Resolve road sides (and edge tags) once all roads are laid. */
  finish(): Zone[] {
    const { width, height } = this.bp;
    return this.zones_.map((z) => {
      const sides: Side[] = [];
      const frac = (cells: [number, number][]) =>
        cells.filter(([x, y]) => this.isRoad(x, y)).length / cells.length;
      const row = (y: number) =>
        Array.from({ length: z.w }, (_, i): [number, number] => [z.x + i, y]);
      const col = (x: number) =>
        Array.from({ length: z.h }, (_, i): [number, number] => [x, z.y + i]);
      if (frac(row(z.y - 1)) >= 0.5) sides.push('n');
      if (frac(col(z.x + z.w)) >= 0.5) sides.push('e');
      if (frac(row(z.y + z.h)) >= 0.5) sides.push('s');
      if (frac(col(z.x - 1)) >= 0.5) sides.push('w');
      const tags = [...z.tags];
      if (z.x === 0) tags.push('edge:w');
      if (z.y === 0) tags.push('edge:n');
      if (z.x + z.w === width) tags.push('edge:e');
      if (z.y + z.h === height) tags.push('edge:s');
      return { ...z, roadSides: sides, tags };
    });
  }
}

/**
 * Randomly tile a block of `uw` x `uh` 8-tile units with zones of 1x1, 1x2, 2x1 or 2x2 units.
 * `ok(zone)` rejects tilings with a zone that has no road access; falls back to full-span strips.
 */
export function tileBlock(
  rng: Rng,
  uw: number,
  uh: number,
  ok: (r: UnitRect) => boolean,
): UnitRect[] {
  const shapes: [number, number, number][] = [
    [2, 2, 5],
    [2, 1, 3],
    [1, 2, 3],
    [1, 1, 2],
  ];
  for (let attempt = 0; attempt < 40; attempt++) {
    const used = Array.from({ length: uh }, () => Array<boolean>(uw).fill(false));
    const out: UnitRect[] = [];
    let good = true;
    for (let cy = 0; cy < uh && good; cy++) {
      for (let cx = 0; cx < uw && good; cx++) {
        if (used[cy]?.[cx]) continue;
        const fits = shapes.filter(([w, h]) => {
          for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++)
              if (cx + i >= uw || cy + j >= uh || used[cy + j]?.[cx + i]) return false;
          return true;
        });
        const total = fits.reduce((s, f) => s + f[2], 0);
        let roll = rng.int(1, total);
        let pick = fits[0] as [number, number, number];
        for (const f of fits) {
          roll -= f[2];
          if (roll <= 0) {
            pick = f;
            break;
          }
        }
        for (let j = 0; j < pick[1]; j++)
          for (let i = 0; i < pick[0]; i++) (used[cy + j] as boolean[])[cx + i] = true;
        const r = { x: cx, y: cy, w: pick[0], h: pick[1] };
        if (!ok(r)) good = false;
        out.push(r);
      }
    }
    if (good) return out;
  }
  // Fallback: strips spanning the short dimension.
  const out: UnitRect[] = [];
  if (uh <= uw) {
    for (let cx = 0; cx < uw;) {
      const w = Math.min(2, uw - cx);
      out.push({ x: cx, y: 0, w, h: uh });
      cx += w;
    }
  } else {
    for (let cy = 0; cy < uh;) {
      const h = Math.min(2, uh - cy);
      out.push({ x: 0, y: cy, w: uw, h });
      cy += h;
    }
  }
  return out;
}

/**
 * Pick the landing-zone zone: an edge zone on one of the plot's `lzSides` (preferring ones tagged `lz-ok`)
 * that is big enough for a landing pocket. Adds the `lz` tag.
 */
export function designateLz(zones: Zone[], lzSides: readonly Side[], rng: Rng): Zone[] {
  const onSide = (z: Zone) => lzSides.some((s) => z.tags.includes(`edge:${s}`));
  let cands = zones.filter((z) => onSide(z) && z.w * z.h >= 128 && z.roadSides.length > 0);
  const preferred = cands.filter((z) => z.tags.includes('lz-ok'));
  if (preferred.length > 0) cands = preferred;
  if (cands.length === 0)
    cands = zones.filter((z) => onSide(z) && z.w * z.h >= 64 && z.roadSides.length > 0);
  if (cands.length === 0) throw new Error('plot has no zone for the landing zone');
  const pick = rng.pick(cands);
  return zones.map((z) => (z === pick ? { ...z, tags: [...z.tags, 'lz'] } : z));
}

/** Run a plot template: fresh blueprint, roads, zones, landing-zone zone. */
export function runPlot(
  plot: PlotDef,
  params: MapGenParams,
  seed: number,
  mood: Blueprint['mood'],
): Blueprint {
  const bp = createBlueprint(params, plot.width, plot.height, mood);
  const zones = plot.layout(bp, seed);
  const rng = new Rng(seed ^ 0x51ed270b);
  bp.zones = designateLz(zones, plot.lzSides, rng);
  return bp;
}

/**
 * Tile a block (canonical tile rect, multiples of 8) into zones. `roads` says which block sides border a
 * road, so only tilings where every zone has road access are kept.
 */
export function fillBlock(
  c: PlotCanvas,
  id: string,
  rect: UnitRect,
  roads: Readonly<Record<Side, boolean>>,
  tags: readonly string[] = [],
): Zone[] {
  const uw = rect.w / 8;
  const uh = rect.h / 8;
  const touches = (r: UnitRect) =>
    (roads.n && r.y === 0) ||
    (roads.w && r.x === 0) ||
    (roads.e && r.x + r.w === uw) ||
    (roads.s && r.y + r.h === uh);
  const units = tileBlock(c.rng, uw, uh, touches);
  return units.map((u, i) =>
    c.zone(`${id}${i}`, { x: rect.x + u.x * 8, y: rect.y + u.y * 8, w: u.w * 8, h: u.h * 8 }, tags),
  );
}
