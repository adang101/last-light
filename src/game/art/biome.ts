import { toArtBiome, type ArtBiome } from '../art3d/shared';

export type { ArtBiome } from '../art3d/shared';

/** The art theme the battle is baked in. Set once at boot, before any bake or sky draw. */
let current: ArtBiome = 'outskirts';

export function setArtBiome(b: ArtBiome): void {
  current = b;
}

export function getArtBiome(): ArtBiome {
  return current;
}

/**
 * The art theme of a map: `MapDef.biome` (absent = outskirts). In dev builds `?biomeArt=canyon|farmland|vael_site`
 * re-themes any map, to look at a biome before its content exists.
 */
export function resolveArtBiome(map: { biome?: string }, search = ''): ArtBiome {
  if (import.meta.env.DEV) {
    const o = new URLSearchParams(search).get('biomeArt');
    if (o) return toArtBiome(o);
  }
  return toArtBiome(map.biome);
}

/** Bake-cache map id: the outskirts keep the plain id, other themes get a suffix so sprites never collide. */
export function biomeMapId(mapId: string, b: ArtBiome): string {
  return b === 'outskirts' ? mapId : `${mapId}#${b}`;
}
