import type { LightMood, MapDef } from './types';

const MOODS: readonly LightMood[] = ['day', 'dusk', 'night'];

export function isLightMood(v: unknown): v is LightMood {
  return typeof v === 'string' && (MOODS as readonly string[]).includes(v);
}

/** The mood a map is baked in: a valid `?mood=` override wins (debug), else the map's own, else day. */
export function resolveMood(map: Pick<MapDef, 'mood'>, search = ''): LightMood {
  const q = new URLSearchParams(search).get('mood');
  if (isLightMood(q)) return q;
  return map.mood ?? 'day';
}
