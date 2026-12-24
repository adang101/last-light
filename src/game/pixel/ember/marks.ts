/**
 * P7: the UTSC's markings for the Ember and its Kindlings. A 3 x 5 stencil font (hull numbers, deck numbers, the
 * ship's name) and the Undying Flame, the UTSC insignia: an open ring broken at the top, an upright flame-shaped blade
 * rising through the gap, over a short bar (bible: Pixel art direction, The Ember). Original: no eagle, wings,
 * globe or star field. DOM-free and deterministic.
 */
import { PixelBuffer, stamp, type Grid } from '../buffer';
import { EMBER, IVORY, ORANGE, OUTLINE, type Ramp } from '../palette';

export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

/**
 * The stencil font: 3 x 5 cells, a stencil gap in the round letters (stencils have bridges). N and M are 4 wide: a
 * 3 px N cannot show its diagonal and reads as a D or an arch.
 */
const FONT: Readonly<Record<string, readonly string[]>> = {
  A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'],
  B: ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'],
  C: ['.xx', 'x..', 'x..', 'x..', '.xx'],
  D: ['xx.', 'x.x', 'x.x', 'x.x', 'xx.'],
  E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'],
  F: ['xxx', 'x..', 'xx.', 'x..', 'x..'],
  H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  I: ['xxx', '.x.', '.x.', '.x.', 'xxx'],
  K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'],
  M: ['x..x', 'xxxx', 'x.xx', 'x..x', 'x..x'],
  N: ['x..x', 'xx.x', 'x.xx', 'x..x', 'x..x'],
  O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  P: ['xx.', 'x.x', 'xx.', 'x..', 'x..'],
  R: ['xx.', 'x.x', 'xx.', 'x.x', 'x.x'],
  S: ['.xx', 'x..', '.x.', '..x', 'xx.'],
  T: ['xxx', '.x.', '.x.', '.x.', '.x.'],
  U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'],
  V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'],
  G: ['.xx', 'x..', 'x.x', 'x.x', '.xx'],
  L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
  W: ['x.x', 'x.x', 'x.x', 'xxx', 'x.x'],
  Y: ['x.x', 'x.x', '.x.', '.x.', '.x.'],
  '-': ['...', '...', 'xxx', '...', '...'],
  '0': ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  '1': ['.x.', 'xx.', '.x.', '.x.', 'xxx'],
  '2': ['xx.', '..x', '.x.', 'x..', 'xxx'],
  '3': ['xx.', '..x', '.x.', '..x', 'xx.'],
  '4': ['x.x', 'x.x', 'xxx', '..x', '..x'],
  '5': ['xxx', 'x..', 'xx.', '..x', 'xx.'],
  '6': ['.xx', 'x..', 'xxx', 'x.x', 'xxx'],
  '7': ['xxx', '..x', '.x.', '.x.', '.x.'],
  '8': ['xxx', 'x.x', '.x.', 'x.x', 'xxx'],
  '9': ['xxx', 'x.x', 'xxx', '..x', 'xx.'],
};

/** A narrow 2 x 4 figure set, for numbers on very small craft (a Kindling's tail and nose). */
const MICRO: Readonly<Record<string, readonly string[]>> = {
  '0': ['xx', 'xx', 'xx', 'xx'],
  '1': ['.x', 'xx', '.x', '.x'],
  '2': ['xx', '.x', 'x.', 'xx'],
  '3': ['xx', '.x', 'xx', 'xx'],
  '4': ['x.', 'xx', '.x', '.x'],
  '5': ['xx', 'x.', '.x', 'xx'],
  '6': ['x.', 'xx', 'xx', 'xx'],
  '7': ['xx', '.x', '.x', '.x'],
  '8': ['xx', 'xx', 'x.', 'xx'],
  '9': ['xx', 'xx', '.x', '.x'],
};

/** Every hand-authored glyph (checked by tests/pixel: rows of one length). */
export const MARK_GLYPHS: readonly Grid[] = [
  ...Object.values(FONT).map((rows) => ({ rows, key: { x: OUTLINE } })),
  ...Object.values(MICRO).map((rows) => ({ rows, key: { x: OUTLINE } })),
];

/** A glyph's width in font cells (3, or 4 for N and M; unknown characters take a 3-cell gap). */
const glyphW = (ch: string): number => FONT[ch]?.[0]?.length ?? 3;

/** The width in px of `s` in the stencil font at `k` x (3 or 4 px a glyph, 1 px between). */
export function stencilWidth(s: string, k = 1): number {
  let w = 0;
  for (const ch of s) w += (glyphW(ch) + 1) * k;
  return Math.max(0, w - k);
}

/** Stencil `s` at (x, y) in colour `c`, each font pixel `k` px square. Unknown characters leave a gap. */
export function stencil(b: PixelBuffer, s: string, x: number, y: number, c: number, k = 1): void {
  for (const ch of s) {
    const g = FONT[ch];
    if (g)
      g.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === 'x') b.rect(x + i * k, y + j * k, k, k, c);
      });
    x += (glyphW(ch) + 1) * k;
  }
}

/** A number in the narrow 2 x 4 figures (`digits` only), 1 px apart. Returns the width. */
export function micro(b: PixelBuffer, digits: string, x: number, y: number, c: number): number {
  let w = 0;
  for (const ch of digits) {
    const g = MICRO[ch];
    if (g) stamp(b, { rows: g, key: { x: c } }, x + w, y);
    w += 3;
  }
  return w - 1;
}

export interface RingOpt {
  /** The ring and bar (default white stencil). */
  ring?: number;
  /** The blade's lit and shade tones (default ember orange). */
  blade?: number;
  bladeDark?: number;
  /** A dark disc behind the mark (for plate it would otherwise vanish into). */
  backing?: number;
}

/**
 * The Undying Flame at `size` px (odd sizes from 7 read best; 15 is the reference size), its top-left at (x, y).
 * Below 11 px the ring is 1 px thick, from 11 px 2 px; the blade is 1 px below 11 px, else 3 px with a shaded side.
 */
export function undyingFlame(
  b: PixelBuffer,
  x: number,
  y: number,
  size: number,
  o: RingOpt = {},
): void {
  const ringC = o.ring ?? tn(IVORY, 5);
  const blade = o.blade ?? tn(ORANGE, 4);
  const bladeDark = o.bladeDark ?? tn(EMBER, 2);
  const n = Math.max(7, Math.round(size));
  const big = n >= 11;
  const cx = (n - 1) / 2;
  // the ring sits in the upper part, the bar under it
  const barH = big ? 2 : 1;
  const ringD = n - barH - 1;
  const r = (ringD - 1) / 2;
  const cy = r;
  const th = big ? 1.6 : 0.9;
  const gap = big ? 2.6 : 1.6;
  if (o.backing !== undefined)
    for (let j = -1; j <= n; j++)
      for (let i = -1; i <= n; i++)
        if (Math.hypot(i - cx, j - cy) <= r + 1.5) b.set(x + i, y + j, o.backing);
  for (let j = 0; j < ringD; j++)
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(i - cx, j - cy);
      if (d > r + 0.5 || d < r + 0.5 - th) continue;
      if (j < cy && Math.abs(i - cx) < gap) continue; // broken at the top
      b.set(x + i, y + j, ringC);
    }
  // the bar
  const bw = Math.max(3, Math.round(n * 0.55));
  const bx = Math.round(cx - (bw - 1) / 2);
  b.rect(x + bx, y + n - barH, bw, barH, ringC);
  // the blade: from just above the bar's gap up through the ring's gap, a flame point at the top
  const top = 0;
  const bot = Math.round(cy + r * 0.55);
  const mid = Math.round(cx);
  for (let j = top; j <= bot; j++) {
    const k = (j - top) / Math.max(1, bot - top);
    const half = big ? (k < 0.18 ? 0 : 1) : 0;
    for (let i = -half; i <= half; i++) b.set(x + mid + i, y + j, i > 0 ? bladeDark : blade);
  }
  if (big) {
    // a flame flick on the lit side near the tip
    b.set(x + mid - 1, y + Math.round(bot * 0.35), blade);
  }
}
