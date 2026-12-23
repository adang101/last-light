import type { KindlingPlace } from '../../shared/colony/types';

/**
 * The Kindlings (bible: "The Kindlings: the lost wing"): sixteen swarm craft, K-01 to K-16, each with a name in the
 * UTSC's tradition of vows and memories. Names live in the locale file (`kindling.name.N`); this file is the
 * numbers, the region recipe and the story's fixed places.
 */
export const WING_SIZE = 16;

export const kindlingId = (no: number): string => `K-${String(no).padStart(2, '0')}`;
export const kindlingNo = (id: string): number => Number(/^K-(\d{2})$/.exec(id)?.[1] ?? 0);
export const kindlingNameKey = (no: number): string => `kindling.name.${no}`;
export const placeNameKey = (place: KindlingPlace): string => `kindling.place.${place}`;

/** The region recipe: how many Kindlings fell where, and which numbers the story fixes there (the rest is seeded). */
export interface PlaceRecipe {
  place: KindlingPlace;
  count: number;
  fixed: readonly number[];
}
export const RECIPE: readonly PlaceRecipe[] = [
  { place: 'aboard', count: 2, fixed: [1, 2] },
  { place: 'ashfall_canyon', count: 5, fixed: [3] },
  { place: 'silverrun_basin', count: 4, fixed: [7] },
  { place: 'glass_flats', count: 4, fixed: [12] },
  { place: 'shardspine_mountains', count: 1, fixed: [16] },
];

/** The places that have a wreck on the ground (everything but the hangar pair). */
export const DOWN_PLACES: readonly KindlingPlace[] = RECIPE.filter((r) => r.place !== 'aboard').map(
  (r) => r.place,
);

/** Whose beacon is heard from the start: Ashfall's (the crew watched them fall). The rest wait for the story. */
export const HEARD_FROM_START: readonly KindlingPlace[] = ['ashfall_canyon'];

/**
 * The chapter (of Act II or later) in which a place's beacons are heard: Wren starts listening in chapter 5 for
 * Silverrun and the Glass Flats, and the Shardspine's wing leader is silent until chapter 12.
 */
export const HEARD_AT_CHAPTER: Readonly<Partial<Record<KindlingPlace, number>>> = {
  silverrun_basin: 5,
  glass_flats: 5,
  shardspine_mountains: 12,
};

/** Story wrecks (bible: story crews): Hale rides K-03, a sealed courier case K-07, K-12 is the story's taken crew, K-16 is the wing leader. */
export const STORY_WRECKS: Readonly<
  Record<number, { story: 'hale' | 'courier_case' | 'taken_story' | 'oast'; pilotRating?: number }>
> = {
  3: { story: 'hale', pilotRating: 3 },
  7: { story: 'courier_case' },
  12: { story: 'taken_story' },
  16: { story: 'oast', pilotRating: 3 },
};

/** The Kindling that carries Sgt. Hale (chapter 2's story recovery). */
export const HALE_KINDLING = 3;
/** The Kindling whose crew the Aegis took, whatever the seed (the story's). */
export const STORY_TAKEN = 12;
