import { describe, expect, it } from 'vitest';
import {
  BOARDER_FRAMES,
  BOARDERS_ATTACK,
  BOARDERS_IDLE,
  DEFENSE_ICON,
  DEFENSE_ICONS,
  FLAK_FRAMES,
  FLAK_H,
  FLAK_W,
  FX_H,
  FX_W,
  KILL_FRAMES,
  KILL_H,
  KILL_W,
  MEMORIAL_FILL,
  MEMORIAL_STEPS,
  MEMORIAL_WALL,
  SKIFF_ANCHOR,
  SKIFF_FRAMES,
  SKIFF_H,
  SKIFF_W,
  colonyKeys,
  defenseTextures,
  memorialStep,
} from '../../src/game/colony/art';
import { defensePixelArt, paintDefenseKey } from '../../src/game/colony/defenseArt';
import { pixelColonyKey, pixelColonyKeys, colonistPixelKey } from '../../src/game/colony/pixelArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { colonyJobs } from '../../src/game/art3d/colony/bake';
import { edenKeys, edenTextures } from '../../src/game/eden/art';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { runOrderIcon } from '../../src/game/pixel/eden/ui';
import { OUTLINE, PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import { colonistLook, colonistSheet } from '../../src/game/pixel/ship/colonist';
import * as D from '../../src/game/pixel/ship/defense';
import { MEMORIAL_PLATES, shipRoom } from '../../src/game/pixel/ship/rooms';
import { WORLD_W } from '../../src/game/colony/layout';

describe('M4c ship defense art', () => {
  it('lists every defense texture once, and the pixel art paints each at its contract size', () => {
    const tex = defenseTextures();
    const keys = tex.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(
      MEMORIAL_STEPS +
        BOARDER_FRAMES +
        SKIFF_FRAMES +
        FLAK_FRAMES +
        KILL_FRAMES +
        DEFENSE_ICONS.length,
    );
    const size = new Map(tex.map((t) => [t.key, [t.w, t.h]]));
    expect(size.get(colonyKeys.boarders(0))).toEqual([FX_W, FX_H]);
    expect(size.get(colonyKeys.skiff(0))).toEqual([SKIFF_W, SKIFF_H]);
    expect(size.get(colonyKeys.flak(0))).toEqual([FLAK_W, FLAK_H]);
    expect(size.get(colonyKeys.skiffDown(0))).toEqual([KILL_W, KILL_H]);
    for (const t of tex) {
      const b = defensePixelArt(t.key);
      expect(b, t.key).not.toBeNull();
      const icon = t.key.startsWith('colony.icon.defense.');
      expect([b!.w, b!.h], t.key).toEqual(icon ? [16, 16] : [t.w, t.h]);
      expect(
        b!.px.every((c) => c < PALETTE.length),
        t.key,
      ).toBe(true);
      // the pixel source registers the overlays as they are; the icons go through P3 (painted, then replaced)
      if (icon) {
        expect(pixelColonyKey(t.key, WORLD_W), t.key).toBeNull();
        expect(pixelArtFor(t.key), t.key).not.toBeNull();
      } else expect(pixelColonyKey(t.key, WORLD_W), t.key).not.toBeNull();
    }
    const eager = new Set(pixelColonyKeys());
    for (const k of keys) expect(eager.has(k), k).toBe(true);
  }, 60_000);

  it('is painted by the placeholder and the 3D bake from the same pixels', () => {
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    const jobs = new Set(colonyJobs().map((j) => j.key));
    let rects = 0;
    const ctx = {
      fillStyle: '',
      fillRect: () => rects++,
      clearRect: () => undefined,
    } as unknown as CanvasRenderingContext2D;
    for (const t of defenseTextures()) {
      expect(specs.has(t.key), t.key).toBe(true);
      expect(jobs.has(t.key), t.key).toBe(true);
      expect(paintDefenseKey(ctx, t.key), t.key).toBe(true);
    }
    expect(rects).toBeGreaterThan(1000);
    expect(paintDefenseKey(ctx, 'colony.fx.fire.0')).toBe(false);
  }, 60_000);

  it('keeps the Memorial Wall in the Chapel and fills it step by step', () => {
    expect(MEMORIAL_FILL).toEqual(D.MEMORIAL_FILL);
    const M = MEMORIAL_PLATES;
    expect(MEMORIAL_FILL[MEMORIAL_FILL.length - 1]).toBe(M.cols * M.rows);
    // the plates sit inside the wall's rect
    expect(M.x).toBeGreaterThan(MEMORIAL_WALL.x);
    expect(M.y).toBeGreaterThan(MEMORIAL_WALL.y);
    expect(M.x + (M.cols - 1) * M.dx + M.w).toBeLessThan(MEMORIAL_WALL.x + MEMORIAL_WALL.w);
    expect(M.y + (M.rows - 1) * M.dy + M.h).toBeLessThan(MEMORIAL_WALL.y + MEMORIAL_WALL.h);
    // the wall's frame is the outline at its corner, in every tier
    for (const tier of [1, 2, 3]) {
      const room = shipRoom('chapel', tier, 1).base;
      expect(room.get(MEMORIAL_WALL.x, MEMORIAL_WALL.y + 10), `${tier}`).toBe(OUTLINE);
      expect(room.get(MEMORIAL_WALL.x + MEMORIAL_WALL.w - 1, MEMORIAL_WALL.y + 10)).toBe(OUTLINE);
    }
    expect(memorialStep(0)).toBe(0);
    expect(memorialStep(1)).toBe(1);
    expect(memorialStep(7)).toBe(MEMORIAL_FILL.indexOf(6));
    expect(memorialStep(999)).toBe(MEMORIAL_STEPS - 1);
    let last = -1;
    for (let s = 0; s < MEMORIAL_STEPS; s++) {
      const lit = [...D.memorial(s).px].filter((c) => c !== TRANSPARENT).length;
      expect(lit, `step ${s}`).toBeGreaterThan(last);
      last = lit;
    }
  }, 60_000);

  it('draws the boarders, the Skiff and flak frames distinct, with idle and attack loops', () => {
    expect([...BOARDERS_IDLE, ...BOARDERS_ATTACK].sort()).toEqual([0, 1, 2, 3]);
    const distinct = (bs: number[]) => expect(new Set(bs).size).toBe(bs.length);
    distinct(Array.from({ length: BOARDER_FRAMES }, (_, f) => pixelHash(D.boarders(f))));
    distinct(Array.from({ length: SKIFF_FRAMES }, (_, f) => pixelHash(D.skiff(f))));
    distinct(Array.from({ length: FLAK_FRAMES }, (_, f) => pixelHash(D.flak(f))));
    distinct(Array.from({ length: KILL_FRAMES }, (_, f) => pixelHash(D.skiffDown(f))));
    // the Skiff's nose is on its anchor (the breach glow is lit there)
    expect(D.skiff(0).get(SKIFF_ANCHOR.x, SKIFF_ANCHOR.y)).not.toBe(TRANSPARENT);
  }, 60_000);

  it('has a distinct 16 px icon per id, outlined', () => {
    const hashes = DEFENSE_ICONS.map((id) => pixelHash(pixelArtFor(colonyKeys.defenseIcon(id))!));
    expect(new Set(hashes).size).toBe(DEFENSE_ICONS.length);
    expect(DEFENSE_ICON).toBe(32);
    // Covering fire has its own run-order icon now (it borrowed Chaff's)
    expect(pixelHash(runOrderIcon('covering'))).not.toBe(pixelHash(runOrderIcon('chaff')));
  });

  it('adds Covering fire over the shuttle to the Eden contract', () => {
    const frames = new Map(edenTextures().map((t) => [t.key, t.frame]));
    expect(frames.get(edenKeys.covering(0))).toBe('shuttle');
    expect(frames.get(edenKeys.covering(1))).toBe('shuttle');
  });

  it('gives armed crew their own sheet (same frames), keyed apart', () => {
    const plain = colonistSheet(colonistLook('c-9', 'jumpsuit'));
    const armed = colonistSheet(colonistLook('c-9', 'jumpsuit', undefined, true));
    expect([armed.w, armed.h]).toEqual([plain.w, plain.h]);
    expect(pixelHash(armed)).not.toBe(pixelHash(plain));
    expect(colonistPixelKey('c-9', 'jumpsuit', true)).not.toBe(colonistPixelKey('c-9', 'jumpsuit'));
  }, 60_000);
});
