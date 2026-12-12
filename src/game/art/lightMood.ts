import type { LightMood } from '../../shared/battle/types';

/** The lighting mood the battle is baked in. Set once at boot, before any bake or sky draw. */
let current: LightMood = 'day';

export function setLightMood(m: LightMood): void {
  current = m;
}

export function getLightMood(): LightMood {
  return current;
}

/** Bake-cache map id: day keeps the plain id, other moods get a suffix so sprites never collide. */
export function moodMapId(mapId: string, m: LightMood): string {
  return m === 'day' ? mapId : `${mapId}@${m}`;
}
