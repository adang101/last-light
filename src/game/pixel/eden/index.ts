/**
 * P4: the Eden war table in pixel art. `edenPixelArt()` draws every key of the Eden art contract
 * (src/game/eden/art.ts) as an indexed buffer at 1 art px = 2 nominal px, in the frames of `AF`. The browser loads
 * them from the prebuilt sheet (public/pixel/eden/, `npm run build:pixel`) or, when that is missing or stale, draws
 * them itself (src/game/eden/pixelArt.ts). DOM-free and deterministic.
 */
import { edenTextures, type EdenFrameName } from '../../eden/art';
import type { PixelBuffer } from '../buffer';
import { AF } from './inks';
import { pieceArt } from './pieces';

/** Bump when any war-table art changes (the prebuilt sheet is checked against it). */
export const PIXEL_EDEN_VERSION = 4;

/** The art-px size of a contract frame. */
export const artFrame = (f: EdenFrameName): { w: number; h: number } => AF[f];

/** Every contract key's pixel art, in the contract's order. */
export function edenPixelArt(): Map<string, PixelBuffer> {
  const out = new Map<string, PixelBuffer>();
  for (const t of edenTextures()) {
    const b = pieceArt(t.key);
    if (b) out.set(t.key, b);
  }
  return out;
}
