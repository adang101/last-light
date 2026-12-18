/**
 * An indexed pixel buffer: one palette index a pixel, 0 = transparent. Everything in the pixel style
 * test is painted into these at 1x and only ever upscaled by whole numbers with nearest-neighbour
 * sampling, so every pixel stays crisp. DOM-free (tests run it in node); see canvas.ts for output.
 */
import { OUTLINE, TRANSPARENT } from './palette';

export class PixelBuffer {
  readonly px: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Uint8Array(w * h);
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return TRANSPARENT;
    return this.px[y * this.w + x] as number;
  }

  set(x: number, y: number, c: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }

  hline(x0: number, x1: number, y: number, c: number): void {
    for (let i = Math.min(x0, x1); i <= Math.max(x0, x1); i++) this.set(i, y, c);
  }

  vline(x: number, y0: number, y1: number, c: number): void {
    for (let j = Math.min(y0, y1); j <= Math.max(y0, y1); j++) this.set(x, j, c);
  }

  /** Bresenham line (no anti-aliasing). */
  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Copy `src` onto this buffer at (x, y); transparent source pixels are skipped. */
  blit(src: PixelBuffer, x: number, y: number, flipX = false): void {
    for (let j = 0; j < src.h; j++)
      for (let i = 0; i < src.w; i++) {
        const c = src.px[j * src.w + (flipX ? src.w - 1 - i : i)] as number;
        if (c !== TRANSPARENT) this.set(x + i, y + j, c);
      }
  }

  /** Bounding box of the opaque pixels, or null when empty. */
  bounds(): { x0: number; y0: number; x1: number; y1: number } | null {
    let x0 = this.w;
    let y0 = this.h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (this.px[y * this.w + x] !== TRANSPARENT) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }

  /** Distinct palette indices used (transparent excluded). */
  colours(): Set<number> {
    const s = new Set<number>();
    for (const c of this.px) if (c !== TRANSPARENT) s.add(c);
    return s;
  }
}

/** Grow a 1 px outline around every opaque pixel (4-neighbour), in `colour`. */
export function outline(b: PixelBuffer, colour = OUTLINE): void {
  const add: number[] = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y) !== TRANSPARENT) continue;
      if (
        b.get(x - 1, y) !== TRANSPARENT ||
        b.get(x + 1, y) !== TRANSPARENT ||
        b.get(x, y - 1) !== TRANSPARENT ||
        b.get(x, y + 1) !== TRANSPARENT
      )
        add.push(y * b.w + x);
    }
  for (const i of add) b.px[i] = colour;
}

/**
 * A hand-authored pixel grid: rows of characters, each mapped to a palette index by `key`
 * ('.' and ' ' are transparent). All rows must have the same length.
 */
export interface Grid {
  rows: readonly string[];
  key: Readonly<Record<string, number>>;
}

export function gridSize(g: Grid): { w: number; h: number } {
  return { w: g.rows[0]?.length ?? 0, h: g.rows.length };
}

export function stamp(b: PixelBuffer, g: Grid, x: number, y: number, flipX = false): void {
  const { w } = gridSize(g);
  g.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[flipX ? w - 1 - i : i] as string;
      if (ch === '.' || ch === ' ') continue;
      const c = g.key[ch];
      if (c !== undefined) b.set(x + i, y + j, c);
    }
  });
}
