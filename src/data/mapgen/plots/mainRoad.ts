import { Rng } from '../../../shared/rng';
import { PlotCanvas, fillBlock } from '../../../shared/mapgen/plot';
import type { PlotDef, Side } from '../../../shared/mapgen/types';

/**
 * A main road through the outskirts: a 4-wide main road and back lane cut the map into a town row, a centre
 * row with the plaza at the cross street, and a yard row at the edge of town; a dusty track runs round the
 * fringe. The cross street meets the main road at the plaza. Written in one orientation and flipped or
 * transposed at random.
 */
export const MAIN_ROAD: PlotDef = {
  id: 'main_road',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    // Fringe track (x 0-3), cross street (x 28-31), main road (y 16-19), back lane (y 36-39).
    c.road({ x: 0, y: 0, w: 4, h: 56 }, 'd');
    c.road({ x: 28, y: 0, w: 4, h: 56 });
    c.road({ x: 4, y: 16, w: 52, h: 4 });
    c.road({ x: 4, y: 36, w: 52, h: 4 });

    const flags = (n: boolean, s: boolean, w: boolean, e: boolean): Record<Side, boolean> => ({
      n,
      s,
      w,
      e,
    });
    // Town row (north of the main road).
    fillBlock(c, 'tw', { x: 4, y: 0, w: 24, h: 16 }, flags(false, true, true, true), ['town']);
    fillBlock(c, 'te', { x: 32, y: 0, w: 24, h: 16 }, flags(false, true, true, false), ['town']);
    // Centre row: the plaza sits at the crossing; its neighbour block takes the remaining 8 columns.
    c.zone('plaza', { x: 12, y: 20, w: 16, h: 16 }, ['plaza', 'centre']);
    fillBlock(c, 'cw', { x: 4, y: 20, w: 8, h: 16 }, flags(true, true, true, false), ['town']);
    fillBlock(c, 'ce', { x: 32, y: 20, w: 24, h: 16 }, flags(true, true, true, false), ['town']);
    // Yard row (south of the back lane).
    fillBlock(c, 'yw', { x: 4, y: 40, w: 24, h: 16 }, flags(true, false, true, true), [
      'yard',
      'lz-ok',
    ]);
    fillBlock(c, 'ye', { x: 32, y: 40, w: 24, h: 16 }, flags(true, false, true, false), [
      'yard',
      'lz-ok',
    ]);
    return c.finish();
  },
};
