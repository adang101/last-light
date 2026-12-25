/**
 * The story art source: paints every texture of the contract (./art) in Canvas 2D at the device pixel
 * ratio and registers it on the scene. There is no 3D bake for story art, so the 3D build and the
 * placeholder build share this one source. Cheap: about 40 canvases, painted on load.
 */
import { makeCanvas } from '../art/draw';
import { callCardTextures } from '../calls/art';
import { ensurePixelTexture, loadPixelKey } from '../pixel/icons/textures';
import {
  actTwoStoryTextures,
  isLargeStoryArt,
  storyTextures,
  type StoryArtSource,
  type StoryTexture,
} from './art';
import { paintStoryKey } from './paint';

/** Story art is never painted at more than this many px per nominal px (the ending is screen-sized). */
const MAX_SCALE = 3;

/** Pixel art made only when shown: Act II's pictures and portraits, and the calls' cards (M4k). */
let onDemand: Map<string, number> | null = null;

function paintInto(scene: Phaser.Scene, tex: StoryTexture, dpr: number): void {
  // already painted (the Colony painted them, or this is a second visit): keep the texture
  if (scene.textures.exists(tex.key)) return;
  // P3: icons and portraits are pixel art (native size, NEAREST); frames, meters and cards stay painted
  if (loadPixelKey(scene, tex.key, tex.w, dpr)) return;
  const s = Math.min(MAX_SCALE, Math.max(1, dpr));
  const canvas = makeCanvas(tex.w * s, tex.h * s);
  const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  paintStoryKey(g, s, tex.key);
  scene.textures.addCanvas(tex.key, canvas);
}

/**
 * Make sure a story texture is there before it is shown (Act II's, the calls' cards, and every card and full screen, are made on
 * demand, again after a release); true when it is.
 */
export function ensureStoryArt(scene: Phaser.Scene, key: string, dpr: number): boolean {
  onDemand ??= new Map([...actTwoStoryTextures(), ...callCardTextures()].map((t) => [t.key, t.w]));
  const w = onDemand.get(key);
  if (w !== undefined) return ensurePixelTexture(scene, key, w, dpr);
  if (!scene.textures.exists(key)) {
    const tex = storyTextures().find((t) => t.key === key);
    if (tex) paintInto(scene, tex, dpr);
  }
  return scene.textures.exists(key);
}

/** Give a card's or a full screen's memory back. Call it once nothing on screen draws it; others are left alone. */
export function releaseStoryArt(scene: Phaser.Scene, key: string): void {
  if (isLargeStoryArt(key) && scene.textures.exists(key)) scene.textures.remove(key);
}

export const storyArt: StoryArtSource = {
  async load(scene, dpr) {
    for (const tex of storyTextures()) paintInto(scene, tex, dpr);
  },
};

/** What the screens load up front: everything but the cards and full screens, which wait until they are shown. */
export async function loadStoryArt(scene: Phaser.Scene, dpr: number): Promise<void> {
  for (const tex of storyTextures()) if (!isLargeStoryArt(tex.key)) paintInto(scene, tex, dpr);
}
