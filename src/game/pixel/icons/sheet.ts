/** Contact sheets for the P3 icons and portraits (the lab and the review previews): rows of buffers on a panel. */
import { PixelBuffer } from '../buffer';
import { HULL } from '../palette';

/** Lay rows of buffers out left to right, top to bottom, `gap` px apart, on a dark panel (HULL tone 1). */
export function contactSheet(
  rows: readonly (readonly PixelBuffer[])[],
  gap = 4,
  bg = HULL[1] as number,
): PixelBuffer {
  const w = Math.max(1, ...rows.map((r) => r.reduce((a, b) => a + b.w + gap, gap)));
  const h = rows.reduce((a, r) => a + Math.max(0, ...r.map((b) => b.h)) + gap, gap);
  const out = new PixelBuffer(w, h);
  out.rect(0, 0, w, h, bg);
  let y = gap;
  for (const r of rows) {
    let x = gap;
    for (const b of r) {
      out.blit(b, x, y);
      x += b.w + gap;
    }
    y += Math.max(0, ...r.map((b) => b.h)) + gap;
  }
  return out;
}

/** A buffer scaled up by a whole number (nearest neighbour). */
export function scaleUp(b: PixelBuffer, k: number): PixelBuffer {
  const out = new PixelBuffer(b.w * k, b.h * k);
  for (let y = 0; y < out.h; y++)
    for (let x = 0; x < out.w; x++)
      out.px[y * out.w + x] = b.px[((y / k) | 0) * b.w + ((x / k) | 0)] as number;
  return out;
}
