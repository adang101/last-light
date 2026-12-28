import { describe, expect, it } from 'vitest';
import { MAX_LAYERS } from '../../src/data/colony/balance';
import { SHIP_COLUMNS } from '../../src/data/colony/shipGrid';
import {
  BACKDROP_H,
  BAY_INSET,
  CELL_H,
  CELL_W,
  GRID_X0,
  LIFT_CAR_H,
  LIFT_W,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SIDE_MARGIN_R,
  SLAB_H,
} from '../../src/game/colony/art';
import {
  LAYER_PITCH,
  WORLD_H,
  WORLD_W,
  ZOOM_LEVELS,
  cellAt,
  cellRect,
  centerOn,
  clampView,
  doorX,
  floorY,
  liftRect,
  liftStopY,
  layerTop,
  nearestZoomIndex,
  roomArtRect,
  roomRect,
  screenToWorld,
  slabRect,
  stepZoomIndex,
  worldToScreen,
  zoomAround,
  BULKHEAD_W,
  BULKHEAD_X,
  LIFT_X,
  columnX,
} from '../../src/game/colony/layout';
import type { View, Viewport } from '../../src/game/colony/layout';

const vp: Viewport = { x: 0, y: 50, w: 800, h: 600 };

describe('colony layout', () => {
  it('stacks the backdrop, the surface row and the layers with slabs between', () => {
    expect(layerTop(0)).toBe(BACKDROP_H);
    expect(layerTop(1)).toBe(BACKDROP_H + CELL_H + SLAB_H);
    expect(LAYER_PITCH).toBe(CELL_H + SLAB_H);
    expect(slabRect(0, 2)).toEqual({
      x: GRID_X0 + 2 * CELL_W,
      y: BACKDROP_H + CELL_H,
      w: CELL_W,
      h: SLAB_H,
    });
    expect(slabRect(0, 0).y + SLAB_H).toBe(layerTop(1));
    expect(GRID_X0).toBe(0);
    // 24 columns and the bulkhead, which is as wide as one
    expect(WORLD_W).toBe(25 * CELL_W + SIDE_MARGIN_R);
    expect(WORLD_H).toBeGreaterThan(layerTop(MAX_LAYERS) + CELL_H);
  });

  it('places cells and rooms', () => {
    expect(cellRect(2, 3)).toEqual({
      x: GRID_X0 + 3 * CELL_W,
      y: layerTop(2),
      w: CELL_W,
      h: CELL_H,
    });
    const room = { layer: 1, x: 2, cells: 3, type: 'quarters' as const };
    expect(roomRect(room)).toEqual({
      x: GRID_X0 + 2 * CELL_W,
      y: layerTop(1),
      w: 3 * CELL_W,
      h: CELL_H,
    });
    const art = roomArtRect(room);
    expect(art.x).toBe(GRID_X0 + 2 * CELL_W - ROOM_PAD_X);
    expect(art.y).toBe(layerTop(1) - ROOM_PAD_TOP);
    expect(art.w).toBe(3 * CELL_W + 2 * ROOM_PAD_X);
    expect(art.h).toBe(CELL_H + ROOM_PAD_TOP);
  });

  it('maps world points to cells and back, rejecting slabs and the backdrop', () => {
    for (const [layer, x] of [
      [0, 0],
      [1, 4],
      [MAX_LAYERS, SHIP_COLUMNS - 3],
    ] as const) {
      const r = cellRect(layer, x);
      expect(cellAt(r.x + 1, r.y + 1)).toEqual({ layer, x });
      expect(cellAt(r.x + r.w - 1, r.y + r.h - 1)).toEqual({ layer, x });
    }
    expect(cellAt(10, 10)).toBeNull(); // backdrop
    expect(cellAt(10, layerTop(1) - 5)).toBeNull(); // slab
    expect(cellAt(-1, layerTop(1) + 5)).toBeNull();
    expect(cellAt(WORLD_W, layerTop(1) + 5)).toBeNull();
    expect(cellAt(LIFT_X + LIFT_W / 2, layerTop(1) + 5)).toBeNull(); // over the lift
    expect(cellAt(BULKHEAD_X + 4, layerTop(1) + 5)).toBeNull(); // the bulkhead beside it
    expect(cellAt(WORLD_W - 5, layerTop(1) + 5)).toBeNull(); // the rock margin
    const gun = cellRect(3, 15);
    expect(cellAt(gun.x + 5, gun.y + 5)).toBeNull(); // the barrel
    const bow = cellRect(0, 22);
    expect(cellAt(bow.x + 5, bow.y + 5)).toBeNull(); // the cut corner
    expect(columnX(9) + CELL_W).toBe(BULKHEAD_X);
    expect(columnX(10)).toBe(BULKHEAD_X + BULKHEAD_W);
    expect(cellAt(GRID_X0, layerTop(1) + 5)).toEqual({ layer: 1, x: 0 });
    expect(cellAt(10, WORLD_H + 100)).toBeNull();
  });

  it('places the lift, its stops and the bulkhead doors', () => {
    expect(liftRect(2)).toEqual({ x: LIFT_X, y: layerTop(2), w: LIFT_W, h: CELL_H });
    // the shaft is in the middle of a bulkhead one cell wide
    expect(LIFT_X - BULKHEAD_X).toBe((CELL_W - LIFT_W) / 2);
    // the car's floor meets the layer's floor line at every stop
    for (const layer of [0, 1, MAX_LAYERS]) {
      expect(liftStopY(layer) + LIFT_CAR_H).toBe(layerTop(layer) + CELL_H);
      expect(floorY(layer)).toBeLessThan(liftStopY(layer) + LIFT_CAR_H);
    }
    const room = { type: 'quarters' as const, layer: 1, x: 2, cells: 2 };
    const r = roomRect(room);
    expect(doorX(room, 'left')).toBe(r.x + BAY_INSET);
    expect(doorX(room, 'right')).toBe(r.x + r.w - BAY_INSET);
  });

  it('converts between world and screen', () => {
    const view: View = { scrollX: 120, scrollY: 340, zoom: 0.8 };
    const s = worldToScreen(view, vp, 500, 900);
    expect(s).toEqual({ x: (500 - 120) * 0.8, y: 50 + (900 - 340) * 0.8 });
    const w = screenToWorld(view, vp, s.x, s.y);
    expect(w.x).toBeCloseTo(500);
    expect(w.y).toBeCloseTo(900);
  });

  it('clamps to the colony bounds and centres a world smaller than the view', () => {
    const big = clampView({ scrollX: -500, scrollY: -500, zoom: 1.25 }, vp);
    expect(big.scrollX).toBe(0);
    expect(big.scrollY).toBe(0);
    const far = clampView({ scrollX: 1e6, scrollY: 1e6, zoom: 1.25 }, vp);
    expect(far.scrollX).toBeCloseTo(WORLD_W - vp.w / 1.25);
    expect(far.scrollY).toBeCloseTo(WORLD_H - vp.h / 1.25);
    // zoomed out so the whole width fits: centred, not scrollable
    const small = clampView({ scrollX: 300, scrollY: 0, zoom: 0.2 }, { ...vp, w: 1000 });
    expect(small.scrollX).toBeCloseTo(-(1000 / 0.2 - WORLD_W) / 2);
  });

  it('keeps the point under the cursor fixed while zooming', () => {
    const view: View = { scrollX: 200, scrollY: 400, zoom: 0.8 };
    const before = screenToWorld(view, vp, 300, 250);
    const next = zoomAround(view, vp, 1.25, 300, 250);
    const after = screenToWorld(next, vp, 300, 250);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.zoom).toBe(1.25);
  });

  it('centres on a point', () => {
    const view = centerOn({ scrollX: 0, scrollY: 0, zoom: 1.25 }, vp, 800, 900);
    const c = screenToWorld(view, vp, vp.x + vp.w / 2, vp.y + vp.h / 2);
    expect(c.x).toBeCloseTo(800);
    expect(c.y).toBeCloseTo(900);
  });

  it('has 3 snapping zoom levels', () => {
    expect(ZOOM_LEVELS).toHaveLength(3);
    expect(nearestZoomIndex(0.55)).toBe(0);
    expect(nearestZoomIndex(0.7)).toBe(1);
    expect(nearestZoomIndex(5)).toBe(2);
    expect(stepZoomIndex(1, 1)).toBe(2);
    expect(stepZoomIndex(2, 1)).toBe(2);
    expect(stepZoomIndex(0, -1)).toBe(0);
    expect(stepZoomIndex(1, -3)).toBe(0);
  });
});
