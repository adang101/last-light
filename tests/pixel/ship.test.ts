import { describe, expect, it } from 'vitest';
import { ROOMS, getRoomDef } from '../../src/data/colony/rooms';
import {
  CELL_H,
  COLONIST_H,
  COLONIST_W,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  roomArtTiers,
} from '../../src/game/colony/art';
import { colonyKeys } from '../../src/game/colony/art';
import { ZOOM_LEVELS, pixelZoomLevels } from '../../src/game/colony/layout';
import { pixelColonyKey } from '../../src/game/colony/pixelArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import {
  OUTFITS,
  colonistFrameNames as shipFrames,
  colonistLook,
  colonistSheet,
} from '../../src/game/pixel/ship/colonist';
import { shipRoom, type ShipRoomType } from '../../src/game/pixel/ship/rooms';
import { SPACE_TILE, spaceTile } from '../../src/game/pixel/ship/space';
import type { Tier } from '../../src/shared/colony/types';

// the Hangar is three decks tall and painted apart (tests/pixel/groundwar.test.ts)
const BOXED = ROOMS.filter((def) => def.id !== 'hangar');
const variants = BOXED.flatMap((def) =>
  roomArtTiers(def).flatMap((tier) =>
    Array.from({ length: def.maxCells - def.minCells + 1 }, (_, i) => ({
      type: def.id as ShipRoomType,
      tier: tier as Tier,
      cells: def.minCells + i,
    })),
  ),
);

describe('P6 ship pixel art', () => {
  it('paints every room type, tier and width at the contract size, with windows and a foreground', () => {
    expect(variants.length).toBeGreaterThanOrEqual(80);
    for (const { type, tier, cells } of variants) {
      const name = `${type}.${tier}.${cells}`;
      const a = shipRoom(type, tier, cells);
      const w = cells * 176 + 2 * ROOM_PAD_X;
      const h = CELL_H + ROOM_PAD_TOP;
      expect([a.base.w, a.base.h], name).toEqual([w, h]);
      expect([a.fg.w, a.fg.h], name).toEqual([w, h]);
      expect(
        a.base.px.every((c) => c < PALETTE.length),
        name,
      ).toBe(true);
      for (const r of a.windows) {
        expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, name).toBe(true);
        // a window is a hole (between its mullions): the starfield shows through it
        let open = 0;
        for (let y = r.y; y < r.y + r.h; y++)
          for (let x = r.x; x < r.x + r.w; x++) if (a.base.get(x, y) === TRANSPARENT) open++;
        expect(open, name).toBeGreaterThan(r.w * r.h * 0.5);
      }
    }
  }, 60_000);

  it('is deterministic, and every tier and room type reads differently', () => {
    const hashOf = (type: ShipRoomType, tier: Tier, cells: number) =>
      pixelHash(shipRoom(type, tier, cells).base);
    for (const def of BOXED) {
      const cells = def.minCells;
      const type = def.id as ShipRoomType;
      const tiers = roomArtTiers(getRoomDef(def.id));
      expect(hashOf(type, tiers[0]!, cells)).toBe(hashOf(type, tiers[0]!, cells));
      const byTier = new Set(tiers.map((t) => hashOf(type, t, cells)));
      expect(byTier.size, def.id).toBe(tiers.length);
    }
    const two = BOXED.filter((d) => d.minCells <= 2 && d.maxCells >= 2);
    const byType = new Set(two.map((d) => hashOf(d.id as ShipRoomType, 2, 2)));
    expect(byType.size).toBe(two.length);
  }, 60_000);

  it('paints every cutaway, overlay and effect key at its contract size', () => {
    const covered =
      /^colony\.(cell|slab|backdrop|lift|construction|repair|wrecked|fx|shield|lab\.active|vigil|memorial|signal|ground|region)/;
    for (const spec of placeholderSpecs()) {
      if (spec.kind === 'room') continue;
      // the scene has the ship herself and her ring's wall for these
      if (spec.key === colonyKeys.backdrop || spec.key === colonyKeys.liftHead) continue;
      const b = pixelColonyKey(spec.key);
      if (!covered.test(spec.key)) {
        expect(b, spec.key).toBeNull();
        continue;
      }
      expect(b, spec.key).not.toBeNull();
      expect([b!.w, b!.h], spec.key).toEqual([spec.w, spec.h]);
    }
  }, 60_000);

  it('tiles the window starfield seamlessly', () => {
    const t = spaceTile();
    expect([t.w, t.h]).toEqual([SPACE_TILE.w, SPACE_TILE.h]);
    // the horizon row matches across the wrap
    let same = 0;
    for (let y = 0; y < t.h; y++) if (t.get(0, y) === t.get(t.w - 1, y)) same++;
    expect(same).toBeGreaterThan(t.h * 0.5);
  });

  it('draws a colonist sheet per outfit with the contract frames, from the shared face seeds', () => {
    const frames = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'work0', 'work1'];
    expect(shipFrames()).toEqual(frames);
    const seen = new Set<number>();
    for (const outfit of OUTFITS) {
      const s = colonistSheet(colonistLook('c-7', outfit));
      expect([s.w, s.h], outfit).toEqual([COLONIST_W * frames.length, COLONIST_H]);
      expect(pixelHash(s)).toBe(pixelHash(colonistSheet(colonistLook('c-7', outfit))));
      seen.add(pixelHash(s));
    }
    expect(seen.size).toBe(OUTFITS.length);
    const a = pixelHash(colonistSheet(colonistLook('c-1', 'jumpsuit')));
    const b = pixelHash(colonistSheet(colonistLook('c-2', 'jumpsuit')));
    expect(a).not.toBe(b);
  }, 60_000);

  it('snaps the zoom levels to whole device px per art px', () => {
    expect(pixelZoomLevels(2)).toEqual([0.5, 1, 1.5]);
    for (const dpr of [1, 1.5, 2, 3]) {
      const l = pixelZoomLevels(dpr);
      expect(l).toHaveLength(ZOOM_LEVELS.length);
      for (let i = 0; i < l.length; i++) {
        expect(Number.isInteger(Math.round(l[i]! * dpr * 1e6) / 1e6), `${dpr}`).toBe(true);
        if (i > 0) expect(l[i]!).toBeGreaterThan(l[i - 1]!);
      }
    }
  });
});
