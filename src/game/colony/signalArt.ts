/**
 * M4d: the Signal's colony textures (src/game/colony/art.ts, `signalTextures`) come from the pixel art in every colony
 * art source, like the ship defense textures (./defenseArt): the pixel source registers the overlays as they are and
 * the icons through P3 (`pixelArtFor`), the placeholder and the legacy 3D bake paint the same pixels into their canvas.
 */
import { PALETTE, TRANSPARENT } from '../pixel/palette';
import type { PixelBuffer } from '../pixel/buffer';
import { commsActive, coreActive, type CommsMode } from '../pixel/ship/signal';
import { signalIcon } from '../pixel/icons/signalIcons';
import { SIGNAL_ICON } from './art';

/** The pixel art of a Signal key (icons at their native 16 px), or null for any other key. */
export function signalPixelArt(key: string): PixelBuffer | null {
  let m: RegExpExecArray | null;
  if ((m = /^colony\.signal\.core\.(\d+)$/.exec(key))) return coreActive(Number(m[1]));
  if ((m = /^colony\.signal\.comms\.(broadcast|tight)\.(\d+)$/.exec(key)))
    return commsActive(m[1] as CommsMode, Number(m[2]));
  if ((m = /^colony\.icon\.signal\.([a-z_.]+)$/.exec(key))) return signalIcon(m[1] as string);
  return null;
}

/** Paint a Signal key into a 2D context scaled to nominal px; false for any other key. */
export function paintSignalKey(g: CanvasRenderingContext2D, key: string): boolean {
  const b = signalPixelArt(key);
  if (!b) return false;
  const k = key.startsWith('colony.icon.signal.') ? SIGNAL_ICON / b.w : 1;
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
