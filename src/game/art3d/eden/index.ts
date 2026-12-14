/**
 * The 3D Eden art source: bakes every texture in `edenKeys` (terrain and models with the foundry, flat
 * pieces in 2D), caches them in IndexedDB under the 'eden' namespace (EDEN_ART_VERSION) and registers them
 * on the scene's texture manager.
 *
 * Texture pixels are the nominal frame size times `edenScale(dpr)` (1.25 / 1.5 / 2; the backdrop at most 1):
 * draw every texture at its nominal size (`setDisplaySize(frame.w, frame.h)`), never at its pixel size.
 */
import type Phaser from 'phaser';
import { cacheGet, cachePut } from '../cache';
import { Foundry, webglAvailable } from '../foundry';
import type { EdenArtSource } from '../../eden/art';
import { edenCacheKey, edenJobs, edenScale, type EdenJob } from './bake';
import { EdenMats } from './mats';

export interface EdenBakeReport {
  ms: number;
  images: number;
  fromCache: number;
  baked: number;
  scale: number;
}

/** Report of the last `load()`, for the dev overlay and the bake notes. */
export let lastEdenBake: EdenBakeReport | null = null;

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function register(
  tm: Phaser.Textures.TextureManager,
  job: EdenJob,
  canvas: HTMLCanvasElement,
): void {
  if (tm.exists(job.key)) tm.remove(job.key);
  tm.addCanvas(job.key, canvas);
}

export const eden3dArt: EdenArtSource = {
  baked: true,
  async load(scene, dpr) {
    if (!webglAvailable()) throw new Error('eden art: WebGL is not available');
    const t0 = performance.now();
    const tm = scene.textures;
    const scale = edenScale(dpr);
    const jobs = edenJobs();
    const cached = await Promise.all(jobs.map((j) => cacheGet(edenCacheKey(j, dpr))));
    const missing: EdenJob[] = [];
    jobs.forEach((j, i) => {
      const c = cached[i];
      if (c) register(tm, j, c);
      else missing.push(j);
    });
    if (missing.length) {
      const needGpu = missing.some((j) => j.gpu);
      const f = needGpu ? new Foundry() : null;
      const M = needGpu ? new EdenMats() : null;
      try {
        for (const j of missing) {
          await tick();
          const canvas = j.run(f, M, scale);
          register(tm, j, canvas);
          void cachePut(edenCacheKey(j, dpr), canvas);
        }
      } finally {
        M?.dispose();
        f?.dispose();
      }
    }
    lastEdenBake = {
      ms: performance.now() - t0,
      images: jobs.length,
      fromCache: jobs.length - missing.length,
      baked: missing.length,
      scale,
    };
  },
};

export { EDEN_ART_VERSION, edenJobs, edenScale } from './bake';
