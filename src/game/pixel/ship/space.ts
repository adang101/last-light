/**
 * P6: what the ship's windows look out on, as a tiling parallax layer: space with a few star tones, a faint band of
 * nebula, and Eden's limb low down (the planet's day side, cloud bands, the thin bright atmosphere line). The colony
 * draws it behind every room's window holes, offset by the camera scroll times a factor, so it moves against the
 * rooms (bible: "Ship rooms should still have a depth effect"). It tiles horizontally; vertically the view is clamped
 * to the tile (see SPACE_TILE).
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, AMBER, IVORY, PLANET, SCREEN, SPACE, STAR } from '../palette';
import { hash } from '../tiles';
import { tn } from './box';

/** The tile: SPACE_TILE.w wraps horizontally; Eden's horizon sits at SPACE_TILE.horizon. */
export const SPACE_TILE = { w: 256, h: 160, horizon: 112 } as const;

/** Smooth value noise in [0, 1) on a `cell` px lattice; wraps every `period` px in x when given. */
function vnoise(x: number, y: number, cell: number, seed: number, period = 0): number {
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const sx = gx - x0;
  const sy = gy - y0;
  const fx = sx * sx * (3 - 2 * sx);
  const fy = sy * sy * (3 - 2 * sy);
  const n = period ? Math.max(1, Math.round(period / cell)) : 0;
  const h = (i: number, j: number) => hash(n ? ((i % n) + n) % n : i, j, seed);
  const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * fx;
  const c = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * fx;
  return a + (c - a) * fy;
}

const BAYER = [0, 0.5, 0.75, 0.25];

/**
 * A pixel of Eden's surface seen at the limb: `d` px below the limb line, `light` 0 (night) to 1 (full day).
 * Oceans, green continents and long cloud bands, foreshortened toward the limb; the light steps in hard tones with
 * a 2x2 ordered dither on the seams, and the night side keeps a few amber settlement lights.
 */
export function edenPixel(x: number, d: number, light: number, period = 0): number {
  const v = Math.sqrt(Math.max(0, d)) * 9; // foreshortening: bands squeeze toward the limb
  const land = vnoise(x, v, 40, 31, period) * 0.7 + vnoise(x, v, 13, 32, period) * 0.3;
  const cloud = vnoise(x, v * 2.2, 26, 33, period) * 0.75 + vnoise(x, v * 3, 7, 34, period) * 0.25;
  const lv =
    Math.max(0, Math.min(0.999, light)) * 4 + (BAYER[(x & 1) + ((d & 1) << 1)]! - 0.5) * 0.7;
  const t = Math.max(0, Math.min(3, Math.floor(lv)));
  if (cloud > 0.67) return IVORY[Math.min(5, t + 2)] as number;
  if (land > 0.52) {
    if (t === 0 && hash(x, d, 23) < 0.02) return AMBER[1] as number;
    return PLANET[Math.min(4, t + (land > 0.66 ? 0 : 1))] as number;
  }
  return ACCENT[Math.min(4, t)] as number;
}

export function spaceTile(): PixelBuffer {
  const { w, h, horizon } = SPACE_TILE;
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // the horizon bulges a little (a big planet) and repeats seamlessly with the tile
      const hy =
        horizon -
        Math.round(6 * Math.sin((x / w) * Math.PI * 2) + 3 * Math.sin((x / w) * Math.PI * 6));
      if (y >= hy) {
        const d = y - hy;
        if (d === 0) {
          b.set(x, y, tn(SCREEN, 3));
          continue;
        }
        if (d === 1) {
          b.set(x, y, tn(PLANET, 4));
          continue;
        }
        b.set(x, y, edenPixel(x, d, 0.85 - d / 70, w));
        continue;
      }
      // space: darker toward the top, a faint nebula band
      const band = Math.abs(y - 40 - 10 * Math.sin((x / w) * Math.PI * 2));
      let c = y < 28 ? tn(SPACE, 0) : y > hy - 10 ? tn(SPACE, 2) : tn(SPACE, 1);
      if (band < 6 && hash(x >> 1, y >> 1, 8) < 0.5) c = tn(SPACE, 2);
      b.set(x, y, c);
      const s = hash(x, y, 4);
      if (s < 0.012) b.set(x, y, tn(STAR, s < 0.003 ? 2 : s < 0.007 ? 1 : 0));
    }
  return b;
}

/** Fill a buffer's transparent window holes with the space tile at an offset (previews and the lab). */
export function fillWindows(
  base: PixelBuffer,
  windows: readonly { x: number; y: number; w: number; h: number }[],
  tile: PixelBuffer,
  ox = 0,
  oy = 30,
): void {
  for (const r of windows)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        if (base.get(x, y) !== 0) continue;
        const u = (((x + ox) % tile.w) + tile.w) % tile.w;
        const v = Math.max(0, Math.min(tile.h - 1, y - r.y + oy));
        base.set(x, y, tile.get(u, v));
      }
}
