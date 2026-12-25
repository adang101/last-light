/**
 * M4f: the Act II regions' colony textures (src/game/colony/art.ts, `regionTextures`) come from the pixel art in every
 * colony art source, like the ground war's (./groundArt).
 */
import { PALETTE, TRANSPARENT } from '../pixel/palette';
import type { PixelBuffer } from '../pixel/buffer';
import { cryoModule, shuttleBay, vaultSurge, type CryoState } from '../pixel/ship/regions';
import { regionIcon } from '../pixel/icons/regionIcons';
import { REGION_ICON } from './art';

/** The pixel art of an Act II region key (icons at their native 16 px), or null for any other key. */
export function regionPixelArt(key: string): PixelBuffer | null {
  let m: RegExpExecArray | null;
  if ((m = /^colony\.region\.vault\.(\d+)$/.exec(key))) return vaultSurge(Number(m[1]));
  if ((m = /^colony\.region\.cryo\.(\d)\.(idle|thaw)\.(\d+)$/.exec(key)))
    return cryoModule(Number(m[1]), m[2] as CryoState, Number(m[3]));
  if ((m = /^colony\.region\.bay\.(\d)\.(home|lost)$/.exec(key)))
    return shuttleBay(Number(m[1]), m[2] === 'home');
  if ((m = /^colony\.icon\.region\.([a-z_.]+)$/.exec(key))) return regionIcon(m[1] as string);
  return null;
}

/** Paint an Act II region key into a 2D context scaled to nominal px; false for any other key. */
export function paintRegionKey(g: CanvasRenderingContext2D, key: string): boolean {
  const b = regionPixelArt(key);
  if (!b) return false;
  const k = key.startsWith('colony.icon.region.') ? REGION_ICON / b.w : 1;
  g.clearRect(0, 0, b.w * k, b.h * k);
  for (let y = 0; y < b.h; y++) {
    let x = 0;
    while (x < b.w) {
      const c = b.px[y * b.w + x] as number;
      let e = x + 1;
      while (e < b.w && b.px[y * b.w + e] === c) e++;
      if (c !== TRANSPARENT) {
        g.fillStyle = PALETTE[c] as string;
        g.fillRect(x * k, y * k, (e - x) * k, k);
      }
      x = e;
    }
  }
  return true;
}
