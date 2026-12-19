/**
 * M4c: the ship defense textures (src/game/colony/art.ts, `defenseTextures`) come from the pixel art in every colony
 * art source. The pixel source registers the buffers as they are (1 art px = 1 nominal px; the icons are upscaled by
 * `replaceWithPixel`); the placeholder and the legacy 3D bake paint the same pixels into their canvas here, so
 * `?art=2d` and `?art=3d` show the same boarders, Skiff, flak, Memorial Wall and icons.
 */
import { PALETTE, TRANSPARENT } from '../pixel/palette';
import type { PixelBuffer } from '../pixel/buffer';
import { boarders, flak, memorial, skiff, skiffDown } from '../pixel/ship/defense';
import { defenseIcon } from '../pixel/icons/defenseIcons';
import { DEFENSE_ICON } from './art';

/** The pixel art of a ship defense key (icons at their native 16 px), or null for any other key. */
export function defensePixelArt(key: string): PixelBuffer | null {
  const m =
    /^colony\.(memorial|fx\.boarders|fx\.skiff|fx\.flak|fx\.skiffdown|icon\.defense)\.([a-z_0-9]+)$/.exec(
      key,
    );
  if (!m) return null;
  const n = Number(m[2]);
  switch (m[1]) {
    case 'memorial':
      return memorial(n);
    case 'fx.boarders':
      return boarders(n);
    case 'fx.skiff':
      return skiff(n);
    case 'fx.flak':
      return flak(n);
    case 'fx.skiffdown':
      return skiffDown(n);
    default:
      return defenseIcon(m[2] as string);
  }
}

/** Paint a ship defense key into a 2D context scaled to nominal px; false for any other key. */
export function paintDefenseKey(g: CanvasRenderingContext2D, key: string): boolean {
  const b = defensePixelArt(key);
  if (!b) return false;
  const k = key.startsWith('colony.icon.defense.') ? DEFENSE_ICON / b.w : 1;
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
