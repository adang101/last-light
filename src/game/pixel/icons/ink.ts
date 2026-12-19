/**
 * P3: the hand-authored pixel grid kit for icons and portrait parts. An icon is drawn as rows of material letters
 * on a char canvas (several grids stamped into one, so shading sees the whole figure), then inked: every letter is
 * a material ramp, shaded by rule with the style's fixed light (bible: "Pixel art direction", upper left): a pixel
 * whose upper or left neighbour is another material catches the lit tone, one whose lower or right neighbour is
 * another material drops to the shadow tone, the rest sit on the base tone. Upper case is the same material at its
 * brightest tone, unshaded (glints, emissives). `#` is the shared outline colour (inner lines), `.` and space are
 * transparent. Finally a 1 px OUTLINE is grown round the silhouette. DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  BILE,
  BONE,
  CHARCOAL,
  CRATE,
  DUSTER,
  FLASH,
  GOLD,
  GRASS,
  GREEN,
  GUN,
  HAZARD,
  IVORY,
  KHAKI,
  OLIVE_PLATE,
  ORANGE,
  OUTLINE,
  PEARL,
  RED,
  ROCK,
  RUST,
  SINEW,
  SOIL,
  SUIT,
  TEAL,
  TRANSPARENT,
  VIOLET,
  VISOR,
  WOOD,
  type Ramp,
} from '../palette';

/** A material: a ramp (shaded by rule) or one fixed palette index (never shaded). */
export type Material = Ramp | number;
export type Legend = Readonly<Record<string, Material>>;

/**
 * The shared legend. `a` is the icon's accent (its tree, class or kind colour), given when inking; `x` a second
 * accent. Letters are chosen to read in the grids: s steel, w white, k dark suit, g gun metal, r red, e green, y
 * gold, o orange, c cyan, b blue, t teal, p pearl, v violet, n brown leather, f flesh-free bone, l leaf, d dirt,
 * m amber, h hazard ochre, i ivory crate khaki, z rock, u rust, q bile, j sinew, f flash.
 */
export const LEGEND: Legend = {
  s: ARMOR,
  w: IVORY,
  k: SUIT,
  g: GUN,
  r: RED,
  e: GREEN,
  y: GOLD,
  o: ORANGE,
  c: VISOR,
  b: ACCENT,
  t: TEAL,
  p: PEARL,
  v: VIOLET,
  n: DUSTER,
  l: GRASS,
  d: SOIL,
  m: AMBER,
  h: HAZARD,
  i: KHAKI,
  z: ROCK,
  u: RUST,
  q: BILE,
  j: SINEW,
  f: FLASH,
  2: BONE,
  3: CRATE,
  4: WOOD,
  5: CHARCOAL,
  6: OLIVE_PLATE,
  7: ALERT,
};

/** A grid of material characters; all rows the same length. */
export type Rows = readonly string[];

/** A char canvas: grids are stamped into it, then it is inked into a PixelBuffer. */
export class Sketch {
  readonly c: string[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.c = new Array<string>(w * h).fill('.');
  }

  get(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return '.';
    return this.c[y * this.w + x] as string;
  }

  set(x: number, y: number, ch: string): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y * this.w + x] = ch;
    return this;
  }

  /** Stamp `rows` with its top-left at (x, y); `.` and space leave what is under them. Flip with `flipX`. */
  put(rows: Rows, x = 0, y = 0, flipX = false): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[flipX ? row.length - 1 - i : i] as string;
        if (ch !== '.' && ch !== ' ') this.set(x + i, y + j, ch);
      }
    });
    return this;
  }

  /** Stamp `rows` centred on the canvas (rounded toward the upper left), shifted by (dx, dy). */
  centre(rows: Rows, dx = 0, dy = 0): this {
    const w = Math.max(0, ...rows.map((r) => r.length));
    return this.put(
      rows,
      Math.floor((this.w - w) / 2) + dx,
      Math.floor((this.h - rows.length) / 2) + dy,
    );
  }

  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, ch);
    return this;
  }

  /** Bresenham line in one material. */
  line(x0: number, y0: number, x1: number, y1: number, ch: string): this {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, ch);
      if (x0 === x1 && y0 === y1) return this;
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

  /** A filled disc (pixel centres inside radius r of (cx, cy), half-pixel centres allowed). */
  disc(cx: number, cy: number, r: number, ch: string): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.25) this.set(x, y, ch);
    return this;
  }

  /** A 1 px ring of radius r (pixels whose centre lies within half a pixel of the circle). */
  ring(cx: number, cy: number, r: number, ch: string, gaps?: (a: number) => boolean): this {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - r) > 0.5) continue;
        if (gaps?.(Math.atan2(y - cy, x - cx))) continue;
        this.set(x, y, ch);
      }
    return this;
  }

  /** Replace one material by another everywhere. */
  swap(from: string, to: string): this {
    for (let i = 0; i < this.c.length; i++) if (this.c[i] === from) this.c[i] = to;
    return this;
  }
}

const lower = (ch: string): string => ch.toLowerCase();
const isUpper = (ch: string): boolean => ch !== ch.toLowerCase();

/** The base tone of a ramp of n tones (a little above the middle: icons sit on dark panels). */
export function baseTone(n: number, bright = true): number {
  return bright ? Math.max(1, n - 2) : Math.max(1, Math.min(n - 1, Math.floor((n - 1) * 0.6)));
}

export interface InkOptions {
  /** The accent ramp for `a` (and `A`). */
  accent?: Ramp;
  /** The second accent for `x`. */
  accent2?: Ramp;
  /** Extra or overriding legend entries. */
  legend?: Legend;
  /** Grow the 1 px outline (default true). */
  outline?: boolean;
  /** Shift every ramp's base tone (e.g. -1 for a dimmer figure). */
  bias?: number;
  /** Base tone: `bright` (default; the second lightest tone, icons on dark panels) or `mid` (a little above middle). */
  base?: 'bright' | 'mid';
  /**
   * Override a shaded pixel's tone: given the pixel, its character and the rule's tone, return the tone to use
   * (portraits light faces and hair as volumes this way). Not called for fixed colours or upper case.
   */
  tone?: (x: number, y: number, ch: string, rule: number, n: number) => number;
}

/** Ink a sketch: shade each material by rule, then outline. */
export function ink(sk: Sketch, o: InkOptions = {}): PixelBuffer {
  const legend: Record<string, Material> = { ...LEGEND, ...o.legend };
  if (o.accent) legend.a = o.accent;
  if (o.accent2) legend.x = o.accent2;
  const b = new PixelBuffer(sk.w, sk.h);
  const bias = o.bias ?? 0;
  for (let y = 0; y < sk.h; y++)
    for (let x = 0; x < sk.w; x++) {
      const ch = sk.get(x, y);
      if (ch === '.' || ch === ' ') continue;
      if (ch === '#') {
        b.set(x, y, OUTLINE);
        continue;
      }
      const m = legend[lower(ch)];
      if (m === undefined) continue;
      if (typeof m === 'number') {
        b.set(x, y, m);
        continue;
      }
      const n = m.length;
      if (isUpper(ch)) {
        b.set(x, y, m[n - 1] as number);
        continue;
      }
      const me = lower(ch);
      const other = (cx: number, cy: number) => lower(sk.get(cx, cy)) !== me;
      let t = baseTone(n, o.base !== 'mid') + bias;
      if (other(x, y - 1) || other(x - 1, y)) t += 1;
      if (other(x, y + 1) || other(x + 1, y)) t -= 1;
      if (o.tone) t = o.tone(x, y, ch, t, n);
      b.set(x, y, m[Math.max(1, Math.min(n - 1, t))] as number);
    }
  if (o.outline !== false) outline(b, OUTLINE);
  return b;
}

/** Sketch, stamp and ink in one: `rows` centred on a size x size canvas. */
export function inkRows(size: number, rows: Rows, o: InkOptions = {}): PixelBuffer {
  return ink(new Sketch(size, size).centre(rows), o);
}

/** A stable 32-bit hash of a buffer's pixels (tests use it to prove icons differ). */
export function pixelHash(b: PixelBuffer): number {
  let h = 0x811c9dc5 ^ b.w ^ (b.h << 8);
  for (const c of b.px) h = Math.imul(h ^ c, 0x01000193) >>> 0;
  return h >>> 0;
}

/** Overlay `src` on `dst` at (x, y) (transparent pixels skipped). */
export function over(dst: PixelBuffer, src: PixelBuffer, x: number, y: number): PixelBuffer {
  dst.blit(src, x, y);
  return dst;
}

export { TRANSPARENT };
