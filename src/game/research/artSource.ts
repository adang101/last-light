/**
 * The research art source: paints every texture of the contract (./art) in Canvas 2D at the device pixel ratio and
 * registers it on the scene. Like the story's, there is no 3D bake: the 3D build and the placeholder build share
 * this one source. Cheap: about 90 small canvases, painted on load.
 */
import { makeCanvas } from '../art/draw';
import { loadPixelKey } from '../pixel/icons/textures';
import { researchTextures, type ResearchArtSource } from './art';
import { paintResearchKey } from './paint';

/** Research art is never painted at more than this many px per nominal px. */
const MAX_SCALE = 3;

export const researchArt: ResearchArtSource = {
  async load(scene, dpr) {
    const s = Math.min(MAX_SCALE, Math.max(1, dpr));
    for (const t of researchTextures()) {
      // already painted (an earlier scene painted them): keep the texture
      if (scene.textures.exists(t.key)) continue;
      // P3: icons and portraits are pixel art (native size, NEAREST); frames, meters and cards stay painted
      if (loadPixelKey(scene, t.key, t.w, dpr)) continue;
      const canvas = makeCanvas(t.w * s, t.h * s);
      const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      paintResearchKey(g, s, t.key);
      scene.textures.addCanvas(t.key, canvas);
    }
  },
};
