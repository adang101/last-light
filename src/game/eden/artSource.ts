/**
 * Picks Eden's art: pixel art by default (P4, ./pixelArt); `?art=3d` keeps the legacy 3D bake when WebGL is
 * available and it loads, `?art=2d` (or no WebGL for the 3D bake) the flat placeholder. The 3D module is found with
 * a glob, so the build and the tests work whether or not it exists.
 */
import type { EdenArtSource } from './art';
import { placeholderEdenArt } from './placeholderArt';
import { THEME } from '../ui/theme';
import { pixelEdenArt, refreshEdenOverlays } from './pixelArt';

type Loader = () => Promise<{ eden3dArt?: EdenArtSource }>;

const loaders = import.meta.glob<{ eden3dArt?: EdenArtSource }>('../art3d/eden/index.ts');

/** Longest the 3D bake may take before the placeholder is used instead. The pixel art only paints, however slowly. */
export const EDEN_BAKE_TIMEOUT_MS = 60_000;

export interface EdenArtChoice {
  webgl: boolean;
  /** The page's query string: `?art=2d` forces the placeholder. */
  search: string;
  loaders?: readonly Loader[];
}

/** The art source to try first. Never throws. */
export async function chooseEdenArt(choice: EdenArtChoice): Promise<EdenArtSource> {
  const art = new URLSearchParams(choice.search).get('art');
  if (art === '2d') return placeholderEdenArt;
  if (art !== '3d') return pixelEdenArt;
  if (!choice.webgl) return placeholderEdenArt;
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
/** The load under way into each manager. */
const loading = new WeakMap<object, Promise<EdenArtSource>>();
/** The colour-blind palette each manager's overlays were registered in (M4h). */
const paletteOf = new WeakMap<object, string>();

/** Load a source's textures; on any failure (or a hang) load the placeholder instead. */
export async function loadEdenArt(
  scene: Phaser.Scene,
  dpr: number,
  source: EdenArtSource,
  timeoutMs = EDEN_BAKE_TIMEOUT_MS,
): Promise<EdenArtSource> {
  const held = loadedInto.get(scene.textures);
  if (held) {
    // painted over in place: the top bar's Alert chip may already show one of them
    if (held === pixelEdenArt && paletteOf.get(scene.textures) !== THEME.palette) {
      refreshEdenOverlays(scene, dpr);
      paletteOf.set(scene.textures, THEME.palette);
    }
    return held;
  }
  // a scene started again while the first is still at it waits for the same load
  const under = loading.get(scene.textures);
  if (under) return under;
  const palette = THEME.palette;
  const load = loadFresh(scene, dpr, source, timeoutMs).then((done) => {
    paletteOf.set(scene.textures, palette);
    loadedInto.set(scene.textures, done);
    return done;
  });
  loading.set(scene.textures, load);
  try {
    return await load;
  } finally {
    loading.delete(scene.textures);
  }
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
    if (!source.baked) {
      await source.load(scene, dpr);
      return source;
    }
    let timer = 0;
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('Eden art timed out')), timeoutMs);
    });
    await Promise.race([source.load(scene, dpr), timeout]).finally(() => clearTimeout(timer));
    return source;
  } catch (err) {
    console.warn('[eden] Eden art failed, using the placeholder', err);
    await placeholderEdenArt.load(scene, dpr);
    return placeholderEdenArt;
  }
}

/** True when this game's war table is the pixel art (the view then snaps its zoom and positions to art pixels). */
export function isPixelEden(scene: Phaser.Scene): boolean {
  return loadedInto.get(scene.textures) === pixelEdenArt;
}
