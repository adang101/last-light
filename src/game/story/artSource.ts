/**
 * The story art source: registers the textures of the contract (./art) on a scene. The portraits and the night look are
 * made up front, every picture when it is shown. There is no 3D bake for story art, so the 3D build and the placeholder
 * build share this one source.
 */
import { makeCanvas } from '../art/draw';
import { callCardTextures } from '../calls/art';
import { addPixelTexture, ensurePixelTexture, loadPixelKey } from '../pixel/icons/textures';
import {
  actOneStoryTextures,
  actTwoStoryTextures,
  isLargeStoryArt,
  storyTextures,
  type StoryArtSource,
  type StoryTexture,
} from './art';
import { paintStoryKey } from './paint';

/** Story art is never painted at more than this many px per nominal px (the ending is screen-sized). */
const MAX_SCALE = 3;

/** Act I's painters, in a chunk of their own that `loadStoryArt` waits for. */
let actOne: typeof import('../pixel/story/actOneCards') | null = null;
async function loadActOne(): Promise<void> {
  // a chunk that cannot be had leaves the cards without their pictures, not the game without its colony
  actOne ??= await import('../pixel/story/actOneCards').catch(() => null);
}

/** Pixel art made only when shown: Act II's pictures and portraits, and the calls' cards (M4k). */
let onDemand: Map<string, number> | null = null;

function paintInto(scene: Phaser.Scene, tex: StoryTexture, dpr: number): void {
  // already painted (the Colony painted them, or this is a second visit): keep the texture
  if (scene.textures.exists(tex.key)) return;
  // P3: icons and portraits are pixel art (native size, NEAREST); the night look stays painted
  if (loadPixelKey(scene, tex.key, tex.w, dpr)) return;
  const s = Math.min(MAX_SCALE, Math.max(1, dpr));
  const canvas = makeCanvas(tex.w * s, tex.h * s);
  const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  paintStoryKey(g, s, tex.key);
  scene.textures.addCanvas(tex.key, canvas);
}

/**
 * Make sure a story texture is there before it is shown (every card and full screen, and Act II's portraits, are made on
 * demand, again after a release); true when it is. Act I's pictures need `loadStoryArt` to have finished.
 */
export function ensureStoryArt(scene: Phaser.Scene, key: string, dpr: number): boolean {
  onDemand ??= new Map([...actTwoStoryTextures(), ...callCardTextures()].map((t) => [t.key, t.w]));
  const w = onDemand.get(key);
  if (w !== undefined) return ensurePixelTexture(scene, key, w, dpr);
  if (!scene.textures.exists(key)) {
    const one = actOneStoryTextures().find((t) => t.key === key);
    const picture = one && actOne?.actOnePicture(key.split('.').pop()!);
    if (picture) addPixelTexture(scene, key, picture, one.w, dpr);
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
    await loadActOne();
  },
};

/** What the screens load up front: everything but the cards and full screens, which wait until they are shown. */
export const loadStoryArt = (scene: Phaser.Scene, dpr: number): Promise<void> =>
  storyArt.load(scene, dpr);
