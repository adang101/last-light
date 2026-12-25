import { describe, expect, it } from 'vitest';
import { SENTINEL_CELL, SENTINEL_FRAMES, sentinelFrame } from '../../src/game/pixel/aegis';
import { gridSize, type PixelBuffer } from '../../src/game/pixel/buffer';
import { PALETTE } from '../../src/game/pixel/palette';
import { ROOM_H, ROOM_STAMPS, quartersRoom } from '../../src/game/pixel/room';
import {
  FACINGS,
  MARINE_CELL,
  SOLDIER_FRAMES,
  SOLDIER_POSES,
  UNIT_ANCHOR,
  soldierFrame,
} from '../../src/game/pixel/soldier';
import { GROUND_STAMPS, TILE_H, TILE_W, paintGround } from '../../src/game/pixel/tiles';
import { TILE_H as ISO_H, TILE_W as ISO_W } from '../../src/game/battle/iso';
import { CELL_W as COLONY_CELL_W, ROOM_H as COLONY_ROOM_H } from '../../src/game/colony/art';

function validIndices(b: PixelBuffer): boolean {
  return b.px.every((c) => c < PALETTE.length);
}

describe('pixel style test art', () => {
  it('matches the battle tile and colony room footprints', () => {
    expect([TILE_W, TILE_H]).toEqual([ISO_W, ISO_H]);
    expect(ROOM_H).toBe(COLONY_ROOM_H);
    expect(quartersRoom(2).w).toBe(2 * COLONY_CELL_W);
  });

  it('hand-authored grids are rectangular and map every glyph to a palette index', () => {
    for (const g of [...GROUND_STAMPS, ...ROOM_STAMPS]) {
      const { w } = gridSize(g);
      for (const r of g.rows) {
        expect(r.length).toBe(w);
        for (const ch of r)
          if (ch !== '.' && ch !== ' ') expect(g.key[ch]).toBeLessThan(PALETTE.length);
      }
    }
  });

  it('rifleman frames: every facing and pose, ~55 px tall standing, feet on the anchor', () => {
    for (const pose of SOLDIER_POSES)
      for (const f of FACINGS) {
        const b = soldierFrame(f, pose, 0);
        expect([b.w, b.h]).toEqual([MARINE_CELL.w, MARINE_CELL.h]);
        expect(validIndices(b)).toBe(true);
        const bb = b.bounds();
        expect(bb).not.toBeNull();
        if (!bb) continue;
        const h = bb.y1 - bb.y0 + 1;
        if (pose === 'downed') expect(h).toBeLessThan(42);
        else {
          expect(h).toBeGreaterThanOrEqual(48);
          expect(h).toBeLessThanOrEqual(60);
          expect(Math.abs(bb.y1 - UNIT_ANCHOR.y)).toBeLessThanOrEqual(8);
        }
        // Inside the cell with a transparent margin.
        expect(bb.x0).toBeGreaterThan(0);
        expect(bb.x1).toBeLessThan(MARINE_CELL.w - 1);
        expect(bb.y0).toBeGreaterThan(0);
      }
    expect(SOLDIER_FRAMES.idle).toBe(4);
  });

  it('palettes stay limited', () => {
    const s = new Set<number>();
    for (const pose of SOLDIER_POSES)
      for (const f of FACINGS) for (const c of soldierFrame(f, pose, 0).colours()) s.add(c);
    expect(s.size).toBeLessThanOrEqual(38);
    const a = new Set<number>();
    for (let fr = 0; fr < SENTINEL_FRAMES; fr++)
      for (const c of sentinelFrame('SE', fr).colours()) a.add(c);
    expect(a.size).toBeLessThanOrEqual(20);
  });

  it('sentinel, ground and room buffers hold only palette indices', () => {
    const s = sentinelFrame('SW', 1);
    expect([s.w, s.h]).toEqual([SENTINEL_CELL.w, SENTINEL_CELL.h]);
    expect(validIndices(s)).toBe(true);
    expect(validIndices(paintGround(3).buf)).toBe(true);
    expect(validIndices(quartersRoom(1))).toBe(true);
  });
});
