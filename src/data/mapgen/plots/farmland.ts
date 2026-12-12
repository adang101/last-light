import { Rng } from '../../../shared/rng';
import { PlotCanvas, fillBlock } from '../../../shared/mapgen/plot';
import type { Blueprint, PlotDef, Side } from '../../../shared/mapgen/types';

const flags = (n: boolean, s: boolean, w: boolean, e: boolean): Record<Side, boolean> => ({
  n,
  s,
  w,
  e,
});

/**
 * A country road: a straight road with farmsteads on its north side (farmhouses, barns, a silo), a farm lane
 * running off it, and crop fields, paddocks and an orchard in the two rows behind, with a field track between.
 */
export const COUNTRY_ROAD: PlotDef = {
  id: 'country_road',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    c.road({ x: 0, y: 0, w: 4, h: 56 }, 'd'); // field track round the edge
    c.road({ x: 28, y: 0, w: 4, h: 36 }); // farm lane
    c.road({ x: 28, y: 36, w: 4, h: 20 }, 'd');
    c.road({ x: 4, y: 16, w: 52, h: 4 }); // the country road
    c.road({ x: 4, y: 36, w: 52, h: 4 }, 'd'); // field track
    const farmAndField = rng.chance(50);
    fillBlock(c, 'fw', { x: 4, y: 0, w: 24, h: 16 }, flags(false, true, true, true), ['zone:farm']);
    fillBlock(
      c,
      'fe',
      { x: 32, y: 0, w: 24, h: 16 },
      flags(false, true, true, false),
      farmAndField ? ['zone:farm', 'zone:field'] : ['zone:farm'],
    );
    fillBlock(c, 'mw', { x: 4, y: 20, w: 24, h: 16 }, flags(true, true, true, true), [
      'zone:field',
    ]);
    fillBlock(c, 'me', { x: 32, y: 20, w: 24, h: 16 }, flags(true, true, true, false), [
      'zone:field',
    ]);
    fillBlock(c, 'sw', { x: 4, y: 40, w: 24, h: 16 }, flags(true, false, true, true), [
      'zone:field',
      'lz-ok',
    ]);
    fillBlock(c, 'se', { x: 32, y: 40, w: 24, h: 16 }, flags(true, false, true, false), [
      'zone:field',
      'lz-ok',
    ]);
    return c.finish();
  },
};

/**
 * The field grid: a farm lane and a field track cut the basin into nine fields; an irrigation channel (hazard
 * water, two tiles wide) runs across the south with a bridge on the lane and one more at random; one block is
 * a farmstead, and the blocks along the channel may hold pump stations.
 */
export const FIELD_GRID: PlotDef = {
  id: 'field_grid',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    c.road({ x: 0, y: 0, w: 4, h: 56 }, 'd');
    c.road({ x: 28, y: 0, w: 4, h: 56 });
    c.road({ x: 4, y: 16, w: 52, h: 4 }, 'd');
    // The channel: banks of turf, water in the middle, planks where it is crossed.
    c.road({ x: 4, y: 36, w: 52, h: 4 }, 'g');
    c.terrain({ x: 0, y: 37, w: 56, h: 2 }, '~');
    c.surface({ x: 0, y: 37, w: 56, h: 2 }, 'g');
    const spare = rng.chance(50) ? rng.int(7, 21) : rng.int(35, 49);
    for (const bx of [28, spare]) {
      c.terrain({ x: bx, y: 37, w: bx === 28 ? 4 : 3, h: 2 }, '.');
      c.surface({ x: bx, y: 36, w: bx === 28 ? 4 : 3, h: 4 }, 'p');
    }
    const farmBlock = rng.int(0, 5);
    let k = 0;
    for (const [row, y] of [
      [0, 0],
      [1, 20],
      [2, 40],
    ] as const) {
      for (const [col, x] of [
        [0, 4],
        [1, 32],
      ] as const) {
        const tags = k === farmBlock ? ['zone:farm', 'zone:field'] : ['zone:field'];
        if (row >= 1) tags.push('zone:bank');
        if (row === 2) tags.push('lz-ok');
        fillBlock(
          c,
          `g${row}${col}`,
          { x, y, w: 24, h: 16 },
          flags(row > 0 || row === 0 ? row > 0 : false, row < 2, true, col === 0),
          tags,
        );
        k++;
      }
    }
    return c.finish();
  },
};
