/**
 * The ground war's war-table pieces (M4e) for the 2D sources (the placeholder and the 3D bake's flat jobs): the Aegis
 * pylon, the destroyed Foundry, the orbital strike and the Cinder drop are drawn from the pixel art
 * (src/game/pixel/eden/ground.ts) scaled up by whole art px, so every art source shows the same pieces. A context
 * with an identity transform, `s` px per nominal px, the whole frame drawn.
 */
import { pieceArt } from '../pixel/eden/pieces';
import { ART } from '../pixel/eden/inks';
import { rgba } from '../pixel/palette';

type Ctx = CanvasRenderingContext2D;

/** True for a key these painters draw. */
export const isGroundPiece = (key: string): boolean =>
  key.startsWith('eden.ground.') || key === 'eden.feature.pylon';

/** Paint a ground war piece; false for any other key. */
export const paintGroundPiece = (g: Ctx, s: number, key: string): boolean =>
  isGroundPiece(key) && paintPixelPiece(g, s, key);

/** Paint any contract key's pixel art, scaled up by whole art px; false when there is none. */
export function paintPixelPiece(g: Ctx, s: number, key: string): boolean {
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
