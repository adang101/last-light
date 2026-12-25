/**
 * P4: the war table's default art source, pixel art (src/game/pixel/eden). Every contract key is drawn as an indexed
 * buffer at 1 art px = 2 nominal px and registered NEAREST-filtered; the scene shows the board at whole device
 * pixels per art pixel (EdenView snaps its zoom, `pixelZoomStep`). Board textures stay native size (the scene sizes
 * them with `setDisplaySize`); the UI-only frames (icons, glyphs, cards) are pre-upscaled by a whole number to about
 * their nominal size at the device pixel ratio, as the P3 icons are. Drawing all 134 keys takes ~0.3 s on a desktop,
 * so it runs in slices that yield to the frame loop.
 */
import type { EdenArtSource } from './art';
import { edenTextures, FRAMES } from './art';
import type { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { pieceArt } from '../pixel/eden/pieces';
import { ART } from '../pixel/eden/inks';
import { edenSwap, SWAPPED_KEYS } from '../pixel/eden/swap';
import { THEME } from '../ui/theme';
import { pixelFactor } from '../pixel/icons/index';

/** Phaser.Textures.FilterMode.NEAREST (a literal so the module stays light). */
const NEAREST = 1;
/** Longest a slice of drawing may run before it yields. */
const SLICE_MS = 12;

/** Nominal px per art px on the board. */
export const EDEN_ART_PX = ART;

/** The zoom step that keeps one art px a whole number of device px at this device pixel ratio. */
export function pixelZoomStep(dpr: number): number {
  return 1 / (EDEN_ART_PX * dpr);
}

const UI_FRAMES = new Set(['icon', 'glyph', 'card']);

function register(
  scene: Phaser.Scene,
  key: string,
  b: PixelBuffer,
  frame: string,
  dpr: number,
): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const f = FRAMES[frame as keyof typeof FRAMES];
  const scale = UI_FRAMES.has(frame) ? pixelFactor(b.w, f.w, dpr) : 1;
  scene.textures
    .addCanvas(key, toCanvas(b, scale, undefined, edenSwap(key, THEME)))
    ?.setFilter(NEAREST);
}

/** The palette option changed (M4h): register the overlays that carry a semantic colour again, and nothing else. */
export function refreshEdenOverlays(scene: Phaser.Scene, dpr: number): void {
  for (const t of edenTextures()) {
    const b = SWAPPED_KEYS.test(t.key) ? pieceArt(t.key) : null;
    if (b) register(scene, t.key, b, t.frame, dpr);
  }
}

export const pixelEdenArt: EdenArtSource = {
  baked: false,
  async load(scene, dpr) {
    let t0 = performance.now();
    for (const t of edenTextures()) {
      const b = pieceArt(t.key);
      if (b) register(scene, t.key, b, t.frame, dpr);
      if (performance.now() - t0 > SLICE_MS) {
        await new Promise((r) => setTimeout(r, 0));
        t0 = performance.now();
      }
    }
  },
};
