import { describe, expect, it } from 'vitest';
import { gridToScreen, type Rotation } from '../../src/game/battle/iso';
import {
  ELEVATION,
  LEVEL_H,
  PX_PER_UNIT,
  boardTarget,
  cameraHorizontal,
  gridToModel,
  isoView,
  projectToWorldPx,
  yawForScreenFacing,
} from '../../src/game/art3d/camera';

const ROTS: Rotation[] = [0, 1, 2, 3];

describe('art3d camera math', () => {
  it('uses the elevation that gives a 2:1 diamond', () => {
    expect(ELEVATION).toBeCloseTo(Math.PI / 6, 10); // 30 degrees, not atan(1/2)
    expect(Math.sin(ELEVATION) / 1).toBeCloseTo(0.5, 10);
  });

  it('matches iso.gridToScreen for every rotation, tile corner and height', () => {
    for (const dims of [
      { w: 10, h: 10 },
      { w: 12, h: 7 },
    ]) {
      const target = boardTarget(dims);
      for (const rot of ROTS) {
        for (const [gx, gy, z] of [
          [0, 0, 0],
          [dims.w, 0, 0],
          [dims.w, dims.h, 0],
          [0, dims.h, 0],
          [3.5, 4.5, 0],
          [2.5, 6.5, 1],
          [7.25, 1.75, 0.4],
        ] as const) {
          const want = gridToScreen(gx, gy, z, rot, dims);
          const got = projectToWorldPx(gridToModel(gx, gy, z), rot, target);
          expect(got.x).toBeCloseTo(want.x, 6);
          expect(got.y).toBeCloseTo(want.y, 6);
        }
      }
    }
  });

  it('keeps the unit tile diamond at 64x32 px', () => {
    const o = { x: 0, y: 0, z: 0 };
    for (const rot of ROTS) {
      const pts = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([x, z]) => projectToWorldPx({ x: x as number, y: 0, z: z as number }, rot, o));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(64, 6);
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(32, 6);
    }
    expect(PX_PER_UNIT).toBeCloseTo(32 * Math.SQRT2, 10);
  });

  it('level height matches TILE_Z in screen pixels', () => {
    const p = projectToWorldPx({ x: 0, y: LEVEL_H, z: 0 }, 0, { x: 0, y: 0, z: 0 });
    expect(p.y).toBeCloseTo(-40, 6);
  });

  it('camera sits toward +x+z at rotation 0 and turns a quarter each step', () => {
    const c0 = cameraHorizontal(0);
    expect(c0.x).toBeCloseTo(Math.SQRT1_2);
    expect(c0.z).toBeCloseTo(Math.SQRT1_2);
    const seen = new Set(
      ROTS.map((r) => `${Math.sign(cameraHorizontal(r).x)},${Math.sign(cameraHorizontal(r).z)}`),
    );
    expect(seen.size).toBe(4);
  });

  it('builds a frustum for a world-pixel rectangle', () => {
    const v = isoView(0, { x: -64, y: -100, w: 128, h: 160 }, 2);
    expect(v.pixelW).toBe(256);
    expect(v.pixelH).toBe(320);
    expect((v.right - v.left) * PX_PER_UNIT).toBeCloseTo(128, 6);
    expect((v.top - v.bottom) * PX_PER_UNIT).toBeCloseTo(160, 6);
    expect(Math.hypot(v.offset.x, v.offset.y, v.offset.z)).toBeCloseTo(60, 6);
  });

  it('turns a model to face screen directions', () => {
    // Facing screen-down (toward the camera) at rotation 0 means looking along +x+z.
    const yaw = yawForScreenFacing(0, 1, 0);
    expect(Math.sin(yaw)).toBeCloseTo(Math.SQRT1_2, 6);
    expect(Math.cos(yaw)).toBeCloseTo(Math.SQRT1_2, 6);
  });
});
