/**
 * Helpers for plots laid out on the 7x7 grid of 8-tile units (canyons, glass flats): cells get a class, runs of
 * cells of one class are merged into zones, and zones are linked to their passable neighbours so the parcel
 * stage knows which side to open.
 */
import type { Rng } from '../../../shared/rng';
import type { PlotCanvas, UnitRect } from '../../../shared/mapgen/plot';
import type { Side, Zone } from '../../../shared/mapgen/types';

export const GRID = 7;

/** [width, height, weight] in units. */
export type Shape = readonly [number, number, number];

/** Rows of cell classes, `cells[y][x]`. */
export type CellGrid = string[][];

export function newGrid(fill: string): CellGrid {
  return Array.from({ length: GRID }, () => Array<string>(GRID).fill(fill));
}

export const inGrid = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID;

export const NEIGHBOURS4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function touches(grid: CellGrid, x: number, y: number, classes: readonly string[]): boolean {
  return NEIGHBOURS4.some(([dx, dy]) => classes.includes(grid[y + dy]?.[x + dx] ?? ''));
}

/**
 * Merge the cells of one class into rectangles of the allowed shapes (greedy, reading order, weighted draw).
 * A cell no shape fits becomes 1x1 (so every class needs an 8x8 parcel, or its plot never leaves one alone).
 */
export function tileClass(
  rng: Rng,
  grid: CellGrid,
  cls: string,
  shapes: readonly Shape[],
  taken: boolean[][] = Array.from({ length: GRID }, () => Array<boolean>(GRID).fill(false)),
): UnitRect[] {
  const out: UnitRect[] = [];
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      if (grid[y]?.[x] !== cls || taken[y]?.[x]) continue;
      const fits = shapes.filter(([w, h]) => {
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++)
            if (!inGrid(x + i, y + j) || grid[y + j]?.[x + i] !== cls || taken[y + j]?.[x + i])
              return false;
        return true;
      });
      let pick: Shape = [1, 1, 1];
      if (fits.length > 0) {
        let roll = rng.next() * fits.reduce((s, f) => s + f[2], 0);
        pick = fits[fits.length - 1] as Shape;
        for (const f of fits) {
          roll -= f[2];
          if (roll < 0) {
            pick = f;
            break;
          }
        }
      }
      for (let j = 0; j < pick[1]; j++)
        for (let i = 0; i < pick[0]; i++) (taken[y + j] as boolean[])[x + i] = true;
      out.push({ x: x * 8, y: y * 8, w: pick[0] * 8, h: pick[1] * 8 });
    }
  return out;
}

/**
 * Give every zone the sides that open onto a neighbour it must connect to: a side qualifies when at least half
 * of it faces zones for which `opensTo(zone, neighbour)` holds. Run after `PlotCanvas.finish()`, in map space.
 */
export function linkZones(
  zones: readonly Zone[],
  opensTo: (z: Zone, neighbour: Zone) => boolean,
): Zone[] {
  const overlap = (a0: number, a1: number, b0: number, b1: number) =>
    Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  return zones.map((z) => {
    const sides: Side[] = [];
    for (const [side, len] of [
      ['n', z.w],
      ['e', z.h],
      ['s', z.w],
      ['w', z.h],
    ] as const) {
      let faced = 0;
      for (const o of zones) {
        if (o === z || !opensTo(z, o)) continue;
        if (side === 'n' && o.y + o.h === z.y) faced += overlap(z.x, z.x + z.w, o.x, o.x + o.w);
        if (side === 's' && o.y === z.y + z.h) faced += overlap(z.x, z.x + z.w, o.x, o.x + o.w);
        if (side === 'w' && o.x + o.w === z.x) faced += overlap(z.y, z.y + z.h, o.y, o.y + o.h);
        if (side === 'e' && o.x === z.x + z.w) faced += overlap(z.y, z.y + z.h, o.y, o.y + o.h);
      }
      if (faced * 2 >= len) sides.push(side);
    }
    return { ...z, roadSides: sides };
  });
}

/** The zone class a plot gave a zone (`zone:<class>` tag). */
export function zoneClass(z: Pick<Zone, 'tags'>): string {
  return z.tags.find((t) => t.startsWith('zone:'))?.slice(5) ?? '';
}

/** Solid rock everywhere (terrain `F`, surface `r`): the canvas a canyon plot carves its passages from. */
export function fillRock(c: PlotCanvas): void {
  const all: UnitRect = { x: 0, y: 0, w: c.bp.width, h: c.bp.height };
  c.terrain(all, 'F');
  c.surface(all, 'r');
}
