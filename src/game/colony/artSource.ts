/**
 * Picks the colony art: the 3D bake when WebGL is available and it loads, the flat placeholder
 * otherwise. The 3D module is found with a glob, so the build and the tests work whether or not it exists.
 */
import type { ColonyArtSource } from './art';
import { placeholderColonyArt } from './placeholderArt';

type Loader = () => Promise<{ colony3dArt?: ColonyArtSource }>;

const loaders = import.meta.glob<{ colony3dArt?: ColonyArtSource }>('../art3d/colony/index.ts');

/** Longest the 3D bake may take before the placeholder is used instead. */
export const BAKE_TIMEOUT_MS = 90_000;

export interface ArtChoice {
  webgl: boolean;
  /** The page's query string: `?art=2d` forces the placeholder. */
  search: string;
  loaders?: readonly Loader[];
}

/** The art source to try first. Never throws. */
export async function chooseColonyArt(choice: ArtChoice): Promise<ColonyArtSource> {
  if (!choice.webgl || new URLSearchParams(choice.search).get('art') === '2d') {
    return placeholderColonyArt;
  }
  const list = choice.loaders ?? (Object.values(loaders) as Loader[]);
  for (const load of list) {
    try {
      const mod = await load();
      if (mod.colony3dArt) return mod.colony3dArt;
    } catch (err) {
      console.warn('[colony] the 3D colony art is unavailable, using the placeholder', err);
    }
  }
  return placeholderColonyArt;
}

/** Load a source's textures; on any failure (or a hang) load the placeholder instead. */
export async function loadColonyArt(
  scene: Phaser.Scene,
  dpr: number,
  source: ColonyArtSource,
  timeoutMs = BAKE_TIMEOUT_MS,
): Promise<ColonyArtSource> {
  if (source === placeholderColonyArt) {
    await source.load(scene, dpr);
    return source;
  }
  try {
    let timer = 0;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('3D colony bake timed out')), timeoutMs);
    });
    await Promise.race([source.load(scene, dpr), timeout]).finally(() => clearTimeout(timer));
    return source;
  } catch (err) {
    console.warn('[colony] 3D colony art failed, using the placeholder', err);
    await placeholderColonyArt.load(scene, dpr);
    return placeholderColonyArt;
  }
}
