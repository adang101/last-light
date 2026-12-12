import { Rng } from '../../../shared/rng';
import { PlotCanvas, fillBlock } from '../../../shared/mapgen/plot';
import type { PlotDef, Side } from '../../../shared/mapgen/types';

/** Block sizes in 8-tile units along an axis (three blocks, two roads). At most one 3 per axis pairing. */
const PATTERNS: readonly (readonly number[])[] = [
  [2, 2, 2],
  [2, 2, 2],
  [1, 2, 3],
  [1, 3, 2],
  [2, 1, 3],
  [2, 3, 1],
  [3, 1, 2],
  [3, 2, 1],
];
/** Widths of the two roads along an axis (they always sum to 8, so blocks stay multiples of 8). */
const ROAD_WIDTHS: readonly (readonly [number, number])[] = [
  [4, 4],
  [4, 4],
  [3, 5],
  [5, 3],
];

/**
 * A city-block grid: two avenues each way (3-5 wide), nine blocks of one to three 8-tile units, each tiled
 * into 8x8 .. 16x16 zones. The centre block is tagged `centre`.
 */
export const CITY_GRID: PlotDef = {
  id: 'city_grid',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    const colsPat = rng.pick(PATTERNS);
    let rows = rng.pick(PATTERNS);
    // A 3x3-unit block would leave its middle zone without road access.
    if (colsPat.includes(3) && rows.includes(3)) rows = [2, 2, 2];
    const cw = ROAD_WIDTHS[rng.int(0, ROAD_WIDTHS.length - 1)] as readonly [number, number];
    const rw = ROAD_WIDTHS[rng.int(0, ROAD_WIDTHS.length - 1)] as readonly [number, number];

    const xs: number[] = [];
    const ys: number[] = [];
    let x = 0;
    let y = 0;
    for (let i = 0; i < 3; i++) {
      xs.push(x);
      x += (colsPat[i] as number) * 8 + (cw[i] ?? 0);
      ys.push(y);
      y += (rows[i] as number) * 8 + (rw[i] ?? 0);
    }
    for (let i = 0; i < 2; i++) {
      c.road({ x: (xs[i + 1] as number) - (cw[i] as number), y: 0, w: cw[i] as number, h: 56 });
      c.road({ x: 0, y: (ys[i + 1] as number) - (rw[i] as number), w: 56, h: rw[i] as number });
    }
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        const roads: Record<Side, boolean> = { n: j > 0, s: j < 2, w: i > 0, e: i < 2 };
        fillBlock(
          c,
          `b${i}${j}_`,
          {
            x: xs[i] as number,
            y: ys[j] as number,
            w: (colsPat[i] as number) * 8,
            h: (rows[j] as number) * 8,
          },
          roads,
          i === 1 && j === 1 ? ['centre'] : [],
        );
      }
    }
    return c.finish();
  },
};
