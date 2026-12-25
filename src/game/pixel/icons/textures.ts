/**
 * P3 pixel art as Phaser textures. A buffer is upscaled by a whole number (nearest neighbour) to about the size the
 * painted art had (nominal size x device pixel ratio), so screens that size by texture (`setScale(1 / DPR)`) keep
 * working, and the texture is NEAREST-filtered, so a whole-number display scale stays crisp.
 */
import type { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { pixelArtFor, pixelFactor, pixelIconsWanted } from './index';

/** Phaser.Textures.FilterMode.NEAREST (a literal: this module must not load Phaser, tests import it in node). */
const NEAREST = 1;

/** Pixel icons are on in a browser unless the URL opts out; headless (node) callers keep the painted art. */
function wanted(): boolean {
  return typeof location !== 'undefined' && pixelIconsWanted(location.search);
}

/** Register `b` under `key` (replacing what is there), upscaled for a `nominalW` CSS px wide display. */
export function addPixelTexture(
  scene: Phaser.Scene,
  key: string,
  b: PixelBuffer,
  nominalW: number,
  dpr: number,
): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.addCanvas(key, toCanvas(b, pixelFactor(b.w, nominalW, dpr)));
  tex?.setFilter(NEAREST);
}

/**
 * For an art source's load loop: when the key has pixel art (and pixel icons are wanted), register it and return
 * true; the source paints the key otherwise.
 */
export function loadPixelKey(
  scene: Phaser.Scene,
  key: string,
  nominalW: number,
  dpr: number,
): boolean {
  if (!wanted()) return false;
  const b = pixelArtFor(key);
  if (!b) return false;
  addPixelTexture(scene, key, b, nominalW, dpr);
  return true;
}

/** Whether `loadPixelKey` draws this key. */
export const isPixelKey = (key: string): boolean => wanted() && pixelArtFor(key) !== null;

/** Replace already registered keys with their pixel art (the colony's baked stock, tray and incident icons). */
export function replaceWithPixel(
  scene: Phaser.Scene,
  keys: readonly { key: string; w: number }[],
  dpr: number,
): number {
  if (!wanted()) return 0;
  let n = 0;
  for (const { key, w } of keys) {
    const b = pixelArtFor(key);
    if (!b) continue;
    addPixelTexture(scene, key, b, w, dpr);
    n++;
  }
  return n;
}

/**
 * Make an on-demand pixel texture (a soldier's bust) if it is not registered yet; true when the key exists after.
 * Keys with no pixel art are left alone.
 */
export function ensurePixelTexture(
  scene: Phaser.Scene,
  key: string,
  nominalW: number,
  dpr: number,
): boolean {
  if (scene.textures.exists(key)) return true;
  const b = pixelArtFor(key);
  if (!b) return false;
  addPixelTexture(scene, key, b, nominalW, dpr);
  return true;
}
