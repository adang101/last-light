/**
 * The battle effects art source: paints every texture of the contract (./fxArt) in Canvas 2D at the device pixel
 * ratio and registers it on the scene. Shared by the 3D build and the placeholder build (no 3D bake).
 */
import { makeCanvas } from '../art/draw';
import { loadPixelKey } from '../pixel/icons/textures';
import { battleFxTextures, type BattleFxArtSource } from './fxArt';
import { paintBattleFxKey } from './fxPaint';

/** Effects are never painted at more than this many px per nominal px (the dome and splash are big). */
const MAX_SCALE = 2;

export const battleFxArt: BattleFxArtSource = {
  async load(scene, dpr) {
    const s = Math.min(MAX_SCALE, Math.max(1, dpr));
    for (const t of battleFxTextures()) {
      if (scene.textures.exists(t.key)) continue;
      // P3: icons and portraits are pixel art (native size, NEAREST); frames, meters and cards stay painted
      if (loadPixelKey(scene, t.key, t.w, dpr)) continue;
      const canvas = makeCanvas(t.w * s, t.h * s);
      const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      paintBattleFxKey(g, s, t.key);
      scene.textures.addCanvas(t.key, canvas);
    }
  },
};
