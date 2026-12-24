/**
 * The story art source: paints every texture of the contract (./art) in Canvas 2D at the device pixel
 * ratio and registers it on the scene. There is no 3D bake for story art, so the 3D build and the
 * placeholder build share this one source. Cheap: about 40 canvases, painted on load.
 */
import { makeCanvas } from '../art/draw';
import { ensurePixelTexture, loadPixelKey } from '../pixel/icons/textures';
import { actTwoStoryTextures, storyTextures, type StoryArtSource } from './art';
import { paintStoryKey } from './paint';

/** Story art is never painted at more than this many px per nominal px (the ending is screen-sized). */
const MAX_SCALE = 3;

let actTwoWidth: Map<string, number> | null = null;

/** Make sure a story texture is there before it is shown (Act II's are made on demand); true when it is. */
export function ensureStoryArt(scene: Phaser.Scene, key: string, dpr: number): boolean {
  actTwoWidth ??= new Map(actTwoStoryTextures().map((t) => [t.key, t.w]));
  const w = actTwoWidth.get(key);
  return w === undefined ? scene.textures.exists(key) : ensurePixelTexture(scene, key, w, dpr);
}

export const storyArt: StoryArtSource = {
  async load(scene, dpr) {
    const s = Math.min(MAX_SCALE, Math.max(1, dpr));
    for (const t of storyTextures()) {
      // already painted (the Colony painted them, or this is a second visit): keep the texture
      if (scene.textures.exists(t.key)) continue;
      // P3: icons and portraits are pixel art (native size, NEAREST); frames, meters and cards stay painted
      if (loadPixelKey(scene, t.key, t.w, dpr)) continue;
      const canvas = makeCanvas(t.w * s, t.h * s);
      const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      paintStoryKey(g, s, t.key);
      scene.textures.addCanvas(t.key, canvas);
    }
  },
};
