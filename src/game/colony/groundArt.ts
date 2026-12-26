/**
 * M4e: the ground war's colony textures (src/game/colony/art.ts, `groundTextures`) come from the pixel art in every
 * colony art source, like the Signal's (./signalArt): the pixel source registers the overlays as they are and the
 * icons through P3 (`pixelArtFor`), the placeholder and the legacy 3D bake paint the same pixels into their canvas.
 */
import { PALETTE, TRANSPARENT } from '../pixel/palette';
import type { PixelBuffer } from '../pixel/buffer';
import {
  dropTube,
  hangarUnit,
  weaponsCharge,
  weaponsFire,
  type HangarUnit,
  type TubeState,
} from '../pixel/ship/groundwar';
import { hangarNumber } from '../pixel/ship/tallHangar';
import { groundIcon } from '../pixel/icons/groundIcons';
import { GROUND_ICON } from './art';

/** The pixel art of a ground war key (icons at their native 16 px), or null for any other key. */
export function groundPixelArt(key: string): PixelBuffer | null {
  let m: RegExpExecArray | null;
  if ((m = /^colony\.ground\.tube\.([a-z]+)\.(\d+)$/.exec(key)))
    return dropTube(m[1] as TubeState, Number(m[2]));
  if ((m = /^colony\.ground\.charge\.(\d+)\.(\d+)$/.exec(key)))
    return weaponsCharge(Number(m[1]), Number(m[2]));
  if ((m = /^colony\.ground\.fire\.(\d+)$/.exec(key))) return weaponsFire(Number(m[1]));
  if ((m = /^colony\.ground\.hangar\.([a-z_]+)$/.exec(key))) return hangarUnit(m[1] as HangarUnit);
  if ((m = /^colony\.ground\.hangarno\.(\d+)$/.exec(key))) return hangarNumber(m[1] as string);
  if ((m = /^colony\.icon\.ground\.([a-z_.]+)$/.exec(key))) return groundIcon(m[1] as string);
  return null;
}

/** Paint a ground war key into a 2D context scaled to nominal px; false for any other key. */
export function paintGroundKey(g: CanvasRenderingContext2D, key: string): boolean {
  const b = groundPixelArt(key);
  if (!b) return false;
  const k = key.startsWith('colony.icon.ground.') ? GROUND_ICON / b.w : 1;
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
