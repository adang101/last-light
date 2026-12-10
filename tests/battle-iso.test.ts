import { describe, expect, it } from 'vitest';
import {
  boardBounds,
  depthOf,
  fitScale,
  gridToScreen,
  pickTile,
  rotatePoint,
  rotateVector,
  screenToGrid,
  stepRotation,
  tileDiamond,
  unrotatePoint,
  type Rotation,
} from '../src/game/battle/iso';

const ROTS: Rotation[] = [0, 1, 2, 3];
const dims = { w: 10, h: 10 };

describe('iso projection', () => {
  it('rotatePoint and unrotatePoint round trip, also for non-square grids', () => {
    for (const d of [dims, { w: 14, h: 8 }]) {
      for (const r of ROTS) {
        const p = { x: 3.25, y: 6.5 };
        const back = unrotatePoint(rotatePoint(p, r, d), r, d);
        expect(back.x).toBeCloseTo(p.x);
        expect(back.y).toBeCloseTo(p.y);
      }
    }
  });

  it('four quarter turns are the identity', () => {
    let r: Rotation = 0;
    for (let i = 0; i < 4; i++) r = stepRotation(r, 1);
    expect(r).toBe(0);
    expect(stepRotation(0, -1)).toBe(3);
  });

  it('rotation 0 puts (0,0) at the top and (w,h) at the bottom', () => {
    const top = gridToScreen(0, 0, 0, 0, dims);
    const bottom = gridToScreen(10, 10, 0, 0, dims);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeLessThan(bottom.y);
    expect(gridToScreen(10, 0, 0, 0, dims).x).toBeGreaterThan(0);
  });

  it('the grid centre is the screen origin for every rotation', () => {
    for (const r of ROTS) {
      const c = gridToScreen(5, 5, 0, r, dims);
      expect(c.x).toBeCloseTo(0);
      expect(c.y).toBeCloseTo(0);
    }
  });

  it('screenToGrid inverts gridToScreen at any height and rotation', () => {
    for (const r of ROTS) {
      for (const z of [0, 0.5, 1]) {
        const s = gridToScreen(2.3, 7.8, z, r, dims);
        const g = screenToGrid(s.x, s.y, z, r, dims);
        expect(g.x).toBeCloseTo(2.3);
        expect(g.y).toBeCloseTo(7.8);
      }
    }
  });

  it('rotateVector matches rotatePoint on differences', () => {
    for (const r of ROTS) {
      const a = rotatePoint({ x: 4, y: 4 }, r, dims);
      const b = rotatePoint({ x: 5, y: 4 }, r, dims);
      const v = rotateVector({ x: 1, y: 0 }, r);
      expect(b.x - a.x).toBeCloseTo(v.x);
      expect(b.y - a.y).toBeCloseTo(v.y);
    }
  });

  it('nearer tiles have a larger depth key', () => {
    for (const r of ROTS) {
      const here = depthOf(4.5, 4.5, r, dims);
      const nearer = rotatePoint({ x: 4.5, y: 4.5 }, r, dims);
      // Step one tile toward the viewer (+x and +y in the rotated frame) and map back.
      const back = unrotatePoint({ x: nearer.x + 1, y: nearer.y + 1 }, r, dims);
      expect(depthOf(back.x, back.y, r, dims)).toBeGreaterThan(here);
    }
  });

  it('tileDiamond returns top, right, bottom, left', () => {
    for (const r of ROTS) {
      const [t, ri, b, l] = tileDiamond(3, 4, 0, r, dims);
      expect(t.y).toBeLessThan(ri.y + 1e-9);
      expect(b.y).toBeGreaterThan(ri.y - 1e-9);
      expect(l.x).toBeLessThan(ri.x);
      expect(b.y - t.y).toBeCloseTo(32);
    }
  });

  it('pickTile finds the tile under every tile centre, in every rotation', () => {
    for (const r of ROTS) {
      for (const [x, y] of [
        [0, 0],
        [9, 9],
        [3, 6],
        [9, 0],
        [0, 9],
      ] as const) {
        const s = gridToScreen(x + 0.5, y + 0.5, 0, r, dims);
        expect(pickTile(s.x, s.y, r, dims, () => 0)).toEqual({ x, y });
      }
    }
  });

  it('pickTile prefers a raised tile in front over the ground behind it', () => {
    // Tile (5,5) is a full wall; clicking its top face picks it even though ground tiles overlap there.
    const heightOf = (x: number, y: number) => (x === 5 && y === 5 ? 1 : 0);
    const top = gridToScreen(5.5, 5.5, 1, 0, dims);
    expect(pickTile(top.x, top.y, 0, dims, heightOf)).toEqual({ x: 5, y: 5 });
  });

  it('pickTile returns null outside the board', () => {
    expect(pickTile(5000, 5000, 0, dims, () => 0)).toBeNull();
  });

  it('fitScale shrinks to fit a portrait phone and the grid always fits', () => {
    const b = boardBounds(0, dims);
    const phone = fitScale(b, 390, 560);
    const wide = fitScale(b, 1280, 600);
    expect((b.maxX - b.minX) * phone).toBeLessThanOrEqual(390);
    expect((b.maxY - b.minY) * wide).toBeLessThanOrEqual(600);
    expect(phone).toBeLessThan(wide);
  });
});
