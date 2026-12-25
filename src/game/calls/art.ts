/**
 * M4k: the call card's illustration (contract). One scene per archetype, 180 x 60 art px (CALL_CARD at 2 nominal px
 * each: a phone's sheet width by a third as tall), painted in the call's own region and time of day
 * (src/game/pixel/story/callCards.ts), so two calls of one kind seldom look alike. No picture carries words.
 *
 * A picture is made when a card shows it and let go when the card closes, through the story's own art source:
 *   const key = callCardKey(call.archetype, region, callTime(call.n));
 *   ensureStoryArt(scene, key, DPR);  scene.add.image(x, y, key).setScale(pixelCardScale(k, DPR));
 *   ... releaseStoryArt(scene, key);
 */
import { ARCHETYPES, type ArchetypeId } from '../../data/calls';
import type { RegionId } from '../../shared/colony/types';

/** Nominal px of the picture; `pixelCardScale` (src/game/story/art.ts) keeps its art px whole. */
export const CALL_CARD = { w: 360, h: 120 } as const;
export const CALL_REGIONS: readonly RegionId[] = [
  'ashfall_canyon',
  'silverrun_basin',
  'glass_flats',
];
export const CALL_TIMES = ['day', 'dusk', 'night'] as const;
export type CallTime = (typeof CALL_TIMES)[number];

export const callCardKey = (id: ArchetypeId, region: RegionId, time: CallTime): string =>
  `story.call.${id}.${region}.${time}`;

/**
 * The time of day a card shows. The rules keep no clock, so it is only a look: stable for a call, and the next call
 * of the same kind gets another (`n`, the call's running number).
 */
export const callTime = (n: number): CallTime =>
  CALL_TIMES[((Math.trunc(n) % CALL_TIMES.length) + CALL_TIMES.length) % CALL_TIMES.length]!;

/** Every card with its nominal size (never loaded up front). */
export function callCardTextures(): { key: string; w: number; h: number }[] {
  return ARCHETYPES.flatMap(({ id }) =>
    CALL_REGIONS.filter((r) => id !== 'storm_salvage' || r === 'glass_flats').flatMap((r) =>
      CALL_TIMES.map((t) => ({ key: callCardKey(id, r, t), ...CALL_CARD })),
    ),
  );
}
