import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHAPTER_CARD,
  CHAPTER_CARDS,
  ENDING,
  ENDING_CORE,
  ENDING_TEXT,
  LANDFALL_NIGHT,
  PORTRAIT,
  PORTRAIT_EXPRESSIONS,
  STORY_CAST,
  TITLE_BAND,
  storyKeys,
  storyTextures,
} from '../../src/game/story/art';
import { paintStoryKey } from '../../src/game/story/paint';
import { CAST_SPECS } from '../../src/game/story/portraits';
import { storyArt } from '../../src/game/story/artSource';
import { isLightMood } from '../../src/shared/battle/mood';
import { hashLog, recorder } from '../chibi/recorder';

/** The recorder with gradients that accept colour stops. */
function ctx2d() {
  const r = recorder();
  const grad = () => ({ addColorStop: () => undefined });
  const ctx = new Proxy(r.ctx as unknown as Record<string, unknown>, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return grad;
      return (t as Record<string, unknown>)[prop];
    },
    set(t, prop: string, v) {
      (t as Record<string, unknown>)[prop] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log: r.log };
}

describe('story art contract (M3e)', () => {
  it('lists every portrait, card, the ending and the night look once', () => {
    const keys = storyTextures().map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(
      STORY_CAST.length * PORTRAIT_EXPRESSIONS.length + CHAPTER_CARDS.length + 5,
    );
    for (const who of STORY_CAST)
      for (const e of PORTRAIT_EXPRESSIONS) expect(keys).toContain(storyKeys.portrait(who, e));
    expect(STORY_CAST).toEqual(['wren', 'hale', 'okafor_reyes', 'takeda', 'moreau']);
    // The prologue plus chapters 1 to 4 (and the finale).
    expect(CHAPTER_CARDS).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('leaves room for the UI text inside each frame', () => {
    expect(TITLE_BAND.x + TITLE_BAND.w).toBeLessThanOrEqual(CHAPTER_CARD.w);
    expect(TITLE_BAND.y + TITLE_BAND.h).toBeLessThanOrEqual(CHAPTER_CARD.h);
    expect(ENDING_TEXT.x + ENDING_TEXT.w).toBeLessThanOrEqual(ENDING.w);
    expect(ENDING_TEXT.y + ENDING_TEXT.h).toBeLessThan(ENDING_CORE.y);
    expect(PORTRAIT.h).toBeGreaterThanOrEqual(PORTRAIT.w);
  });

  it('paints every texture, deterministically, and expressions differ', () => {
    const hashes = new Map<string, number>();
    for (const t of storyTextures()) {
      const a = ctx2d();
      expect(paintStoryKey(a.ctx, 1, t.key), t.key).toBe(true);
      expect(a.log.length, t.key).toBeGreaterThan(3);
      const b = ctx2d();
      paintStoryKey(b.ctx, 1, t.key);
      expect(hashLog(b.log), t.key).toBe(hashLog(a.log));
      hashes.set(t.key, hashLog(a.log));
    }
    for (const who of STORY_CAST) {
      const set = new Set(PORTRAIT_EXPRESSIONS.map((e) => hashes.get(storyKeys.portrait(who, e))));
      expect(set.size, who).toBe(PORTRAIT_EXPRESSIONS.length);
    }
    expect(paintStoryKey(ctx2d().ctx, 1, 'story.nope')).toBe(false);
  });

  it('gives every human of the cast a look of their own', () => {
    const looks = Object.values(CAST_SPECS).map((s) => `${s.hair}|${s.skin}|${s.outfit.layer}`);
    expect(new Set(looks).size).toBe(looks.length);
  });

  it('describes Hold the Landfall night as a battle mood and tints', () => {
    expect(isLightMood(LANDFALL_NIGHT.battleMood)).toBe(true);
    expect(LANDFALL_NIGHT.battleMood).toBe('night');
    expect(LANDFALL_NIGHT.gradeAlpha).toBeGreaterThan(0);
    expect(LANDFALL_NIGHT.gradeAlpha).toBeLessThanOrEqual(1);
  });

  describe('load', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('registers every key on the scene at the device pixel ratio', async () => {
      const { ctx } = ctx2d();
      const made: { width: number; height: number }[] = [];
      vi.stubGlobal('document', {
        createElement: () => {
          const c = { width: 0, height: 0, getContext: () => ctx };
          made.push(c);
          return c;
        },
      });
      const added = new Set<string>();
      const scene = {
        textures: {
          exists: (k: string) => added.has(k),
          remove: (k: string) => added.delete(k),
          addCanvas: (k: string) => added.add(k),
        },
      };
      await storyArt.load(scene as never, 2);
      for (const t of storyTextures()) expect(added.has(t.key), t.key).toBe(true);
      expect(made[0]).toMatchObject({ width: PORTRAIT.w * 2, height: PORTRAIT.h * 2 });
      await storyArt.load(scene as never, 2);
      expect(added.size).toBe(storyTextures().length);
    });
  });
});
