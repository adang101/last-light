/**
 * The soldiers' art source: paints every texture of the contract (./art) in Canvas 2D at the device pixel ratio and
 * registers it on the scene. No 3D bake: the 3D build and the placeholder build share this one source, like the
 * research art. About 260 small canvases, painted on load.
 */
import { makeCanvas } from '../art/draw';
import { loadPixelKey } from '../pixel/icons/textures';
import { soldierTextures, type SoldierArtSource } from './art';
import { paintSoldierKey } from './paint';

/** Soldier art is never painted at more than this many px per nominal px. */
const MAX_SCALE = 3;

export const soldierArt: SoldierArtSource = {
  async load(scene, dpr) {
    const s = Math.min(MAX_SCALE, Math.max(1, dpr));
    for (const t of soldierTextures()) {
      // already painted (an earlier scene painted them): keep the texture
      if (scene.textures.exists(t.key)) continue;
      // P3: icons and portraits are pixel art (native size, NEAREST); frames, meters and cards stay painted
      if (loadPixelKey(scene, t.key, t.w, dpr)) continue;
      const canvas = makeCanvas(t.w * s, t.h * s);
      const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      paintSoldierKey(g, s, t.key);
      scene.textures.addCanvas(t.key, canvas);
    }
  },
};
