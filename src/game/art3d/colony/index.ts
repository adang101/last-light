/**
 * The 3D colony art source: bakes every texture in `colonyKeys` with the foundry (cached in IndexedDB under
 * the 'colony' namespace) and registers them on the scene's texture manager.
 *
 * Texture pixels are the nominal layout size times `colonyScale(dpr)` (1.5 / 2 / 2.5): draw every texture
 * at its nominal size (e.g. `setDisplaySize(w, h)` or `setScale(1 / scale)`), not at its pixel size.
 */
import type Phaser from 'phaser';
import { cacheGet, cachePut } from '../cache';
import { Foundry, webglAvailable } from '../foundry';
import type { ColonyArtSource } from '../../colony/art';
import { colonyCacheKey, colonyJobs, colonyScale, type ColonyJob } from './bake';
import { Mats } from './mats';

export interface ColonyBakeReport {
  ms: number;
  images: number;
  fromCache: number;
  baked: number;
  scale: number;
}

/** Report of the last `load()`, for the dev overlay and the bake notes. */
export let lastColonyBake: ColonyBakeReport | null = null;

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function register(
  tm: Phaser.Textures.TextureManager,
  job: ColonyJob,
  canvas: HTMLCanvasElement,
): void {
  if (tm.exists(job.key)) tm.remove(job.key);
  const tex = tm.addCanvas(job.key, canvas);
  if (tex && job.frames) {
    const n = job.frames.names.length;
    const fw = canvas.width / n;
    job.frames.names.forEach((name, i) => tex.add(name, 0, i * fw, 0, fw, canvas.height));
  }
}

export const colony3dArt: ColonyArtSource = {
  baked: true,
  async load(scene, dpr) {
    if (!webglAvailable()) throw new Error('colony art: WebGL is not available');
    const t0 = performance.now();
    const tm = scene.textures;
    const scale = colonyScale(dpr);
    const jobs = colonyJobs();
    const cached = await Promise.all(jobs.map((j) => cacheGet(colonyCacheKey(j, dpr))));
    const missing: ColonyJob[] = [];
    jobs.forEach((j, i) => {
      const c = cached[i];
      if (c) register(tm, j, c);
      else missing.push(j);
    });
    if (missing.length) {
      const f = new Foundry();
      const M = new Mats();
      try {
        for (const j of missing) {
          await tick();
          const canvas = j.run(f, M, scale);
          register(tm, j, canvas);
          void cachePut(colonyCacheKey(j, dpr), canvas);
        }
      } finally {
        M.dispose();
        f.dispose();
      }
    }
    lastColonyBake = {
      ms: performance.now() - t0,
      images: jobs.length,
      fromCache: jobs.length - missing.length,
      baked: missing.length,
      scale,
    };
  },
};

export { colonyScale, colonyJobs } from './bake';
export { TRAY_ICON } from './icons';
