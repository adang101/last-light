/** Paints the portraits and the night look of the story contract (./art) by key, for `storyArt`. */
import { storyKeys, type PortraitExpression, type StoryCast } from './art';
import { NIGHT_PAINTERS } from './night';
import { paintPortrait } from './portraits';

type Ctx = CanvasRenderingContext2D;

const FLAT: Readonly<Record<string, (g: Ctx) => void>> = {
  [storyKeys.nightGrade]: NIGHT_PAINTERS.nightGrade,
  [storyKeys.nightFlare]: NIGHT_PAINTERS.nightFlare,
  [storyKeys.nightBeam]: NIGHT_PAINTERS.nightBeam,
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
  const flat = FLAT[key];
  if (!flat) return false;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  flat(g);
  g.restore();
  return true;
}
