/** Makes the Store's textures (./art) when a screen shows them, and lets the large ones go again. */
import { ensurePixelTexture } from '../pixel/icons/textures';
import { storeKeys, storeTextures } from './art';

/** Make sure a Store texture is there before it is shown; true when it is. */
export function ensureStoreArt(scene: Phaser.Scene, key: string, dpr: number): boolean {
  const tex = storeTextures().find((t) => t.key === key);
  return tex !== undefined && ensurePixelTexture(scene, key, tex.w, dpr);
}

/** The Store sheet closed: drop the header and the packs. The two small icons stay (timers use them). */
export function releaseStoreArt(scene: Phaser.Scene): void {
  for (const { key } of storeTextures())
    if (key !== storeKeys.speed && key !== storeKeys.ad && scene.textures.exists(key))
      scene.textures.remove(key);
}
