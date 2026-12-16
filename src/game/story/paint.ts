/** Paints any texture of the story contract (./art) by key: the one painter behind `storyArt`. */
import {
  storyKeys,
  storyTextures,
  type ChapterCard,
  type PortraitExpression,
  type StoryCast,
  type StoryTexture,
} from './art';
import { paintChapterCard } from './cards';
import { ENDING_PAINTERS } from './ending';
import { paintPortrait } from './portraits';

type Ctx = CanvasRenderingContext2D;

const FLAT: Readonly<Record<string, (g: Ctx) => void>> = {
  [storyKeys.ending]: ENDING_PAINTERS.ending,
  [storyKeys.pulseRing]: ENDING_PAINTERS.pulseRing,
  [storyKeys.nightGrade]: ENDING_PAINTERS.nightGrade,
  [storyKeys.nightFlare]: ENDING_PAINTERS.nightFlare,
  [storyKeys.nightBeam]: ENDING_PAINTERS.nightBeam,
};

/**
 * Draws the texture `key` onto a context with an identity transform, at `s` px per nominal px. Returns
 * false for a key outside the contract (nothing is drawn).
 */
export function paintStoryKey(g: Ctx, s: number, key: string): boolean {
  const parts = key.split('.');
  if (key.startsWith('story.portrait.')) {
    paintPortrait(g, s, parts[2] as StoryCast, parts[3] as PortraitExpression);
    return true;
  }
  if (key.startsWith('story.chapter.')) {
    paintChapterCard(g, s, Number(parts[2]) as ChapterCard);
    return true;
  }
  const flat = FLAT[key];
  if (!flat) return false;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  flat(g);
  g.restore();
  return true;
}

/** The texture of the contract under `key`, if any. */
export function storyTexture(key: string): StoryTexture | undefined {
  return storyTextures().find((t) => t.key === key);
}
