/**
 * The Signal's war-table pieces (M4d) for the 2D sources (the placeholder and the 3D bake's flat jobs): the Signature
 * pulses, the quiet washes and edges, the Pylon's field, the recon sweep and craft, and the Dampener Pylon's model are
 * drawn from the pixel art (src/game/pixel/eden/signal.ts, ./models) scaled up by whole art px, so every art source
 * shows the same Signal. A context with an identity transform, `s` px per nominal px, the whole frame drawn.
 */
import { pieceArt } from '../pixel/eden/pieces';
import { ART } from '../pixel/eden/inks';
import { rgba } from '../pixel/palette';

type Ctx = CanvasRenderingContext2D;

/** True for a key these painters draw. */
export const isSignalPiece = (key: string): boolean =>
  key.startsWith('eden.signal.') ||
  key.startsWith('eden.sweep.') ||
  key.startsWith('eden.recon.') ||
  key === 'eden.improvement.dampener_pylon';

/** Paint a Signal piece; false for any other key. */
export function paintSignalPiece(g: Ctx, s: number, key: string): boolean {
  if (!isSignalPiece(key)) return false;
  const b = pieceArt(key);
  if (!b) return false;
  const k = ART * s;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      if (!c) continue;
      const [r, gg, bb, a] = rgba(c);
      g.fillStyle = `rgba(${r},${gg},${bb},${a / 255})`;
      g.fillRect(x * k, y * k, k, k);
    }
  return true;
}
