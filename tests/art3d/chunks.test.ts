import { describe, expect, it } from 'vitest';
import { CHUNK_TILES, planChunks } from '../../src/game/art3d/shared';

describe('planChunks', () => {
  it('covers the map exactly with chunks no larger than the cap', () => {
    for (const [w, h] of [
      [10, 10],
      [24, 24],
      [8, 8],
      [33, 17],
    ] as const) {
      const cs = planChunks(w, h);
      let area = 0;
      for (const c of cs) {
        expect(c.x1 - c.x0).toBeLessThanOrEqual(CHUNK_TILES);
        expect(c.y1 - c.y0).toBeLessThanOrEqual(CHUNK_TILES);
        area += (c.x1 - c.x0) * (c.y1 - c.y0);
      }
      expect(area).toBe(w * h);
    }
  });
});
