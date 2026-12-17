/**
 * Picks Eden's art: the 3D bake when WebGL is available and it loads, the flat placeholder otherwise
 * (mirrors src/game/colony/artSource.ts). The 3D module is found with a glob, so the build and the tests
 * work whether or not it exists.
 */
import type { EdenArtSource } from './art';
import { placeholderEdenArt } from './placeholderArt';

type Loader = () => Promise<{ eden3dArt?: EdenArtSource }>;

const loaders = import.meta.glob<{ eden3dArt?: EdenArtSource }>('../art3d/eden/index.ts');

/** Longest the 3D bake may take before the placeholder is used instead. */
export const EDEN_BAKE_TIMEOUT_MS = 60_000;

export interface EdenArtChoice {
  webgl: boolean;
  /** The page's query string: `?art=2d` forces the placeholder. */
  search: string;
  loaders?: readonly Loader[];
}

/** The art source to try first. Never throws. */
export async function chooseEdenArt(choice: EdenArtChoice): Promise<EdenArtSource> {
  if (!choice.webgl || new URLSearchParams(choice.search).get('art') === '2d') {
    return placeholderEdenArt;
  }
  const list = choice.loaders ?? (Object.values(loaders) as Loader[]);
  for (const load of list) {
    try {
      const mod = await load();
      if (mod.eden3dArt) return mod.eden3dArt;
    } catch (err) {
      console.warn('[eden] the 3D Eden art is unavailable, using the placeholder', err);
    }
  }
  return placeholderEdenArt;
}

/**
 * What each game's texture manager already holds. The manager belongs to the game, not the scene, so a scene restart
 * must not bake or register the art again: removing a texture destroys it, and anything still showing it would then
 * draw a dead texture on every frame.
 */
const loadedInto = new WeakMap<object, EdenArtSource>();

/** Load a source's textures; on any failure (or a hang) load the placeholder instead. */
export async function loadEdenArt(
  scene: Phaser.Scene,
  dpr: number,
  source: EdenArtSource,
  timeoutMs = EDEN_BAKE_TIMEOUT_MS,
): Promise<EdenArtSource> {
  const held = loadedInto.get(scene.textures);
  if (held) return held;
  const done = await loadFresh(scene, dpr, source, timeoutMs);
  loadedInto.set(scene.textures, done);
  return done;
}

async function loadFresh(
  scene: Phaser.Scene,
  dpr: number,
  source: EdenArtSource,
  timeoutMs: number,
): Promise<EdenArtSource> {
  if (source === placeholderEdenArt) {
    await source.load(scene, dpr);
    return source;
  }
  try {
    let timer = 0;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('3D Eden bake timed out')), timeoutMs);
    });
    await Promise.race([source.load(scene, dpr), timeout]).finally(() => clearTimeout(timer));
    return source;
  } catch (err) {
    console.warn('[eden] 3D Eden art failed, using the placeholder', err);
    await placeholderEdenArt.load(scene, dpr);
    return placeholderEdenArt;
  }
}
