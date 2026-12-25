/** DOM output for pixel buffers: whole-number nearest-neighbour upscaling only. */
import type { PixelBuffer } from './buffer';
import { PALETTE, rgba } from './palette';

/** Palette index to RGBA bytes. */
export type Swap = ReadonlyMap<number, readonly [number, number, number, number]>;

const LUT = PALETTE.map((_, i) => rgba(i));

/**
 * A canvas holding `b` at `scale` x (each pixel becomes a scale x scale block), its colours first passed through
 * `remap` (a palette-index lookup table, e.g. a light mood or the fog of war) when given. `swap` gives some indices a
 * colour from outside the palette: the accessibility palettes' semantic overlays only (eden/swap.ts).
 */
export function toCanvas(
  b: PixelBuffer,
  scale = 1,
  remap?: Uint8Array,
  swap?: Swap | null,
): HTMLCanvasElement {
  const s = Math.max(1, Math.round(scale));
  const c = document.createElement('canvas');
  c.width = b.w * s;
  c.height = b.h * s;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const img = g.createImageData(c.width, c.height);
  const d = img.data;
  const lut = swap ? LUT.map((col, i) => swap.get(i) ?? col) : LUT;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const i = b.px[((y / s) | 0) * b.w + ((x / s) | 0)] as number;
      const col = lut[remap ? (remap[i] as number) : i] as readonly number[];
      const o = (y * c.width + x) * 4;
      d[o] = col[0] as number;
      d[o + 1] = col[1] as number;
      d[o + 2] = col[2] as number;
      d[o + 3] = col[3] as number;
    }
  g.putImageData(img, 0, 0);
  c.style.imageRendering = 'pixelated';
  return c;
}
