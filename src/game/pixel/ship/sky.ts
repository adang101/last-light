/**
 * What lies behind the Ember in the colony view: the stars, and Eden, a great cap of it with the day coming in from the
 * upper left and the night under it. Both are far off, so they are painted for the screen, not for the ship's world
 * (src/game/colony/ColonySky.ts places them). DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, IVORY, PLANET, SCREEN, SPACE, STAR } from '../palette';
import { hash } from '../tiles';
import { tn } from './box';
import { vnoise } from './space';

/** The stars repeat after this many px both ways; the dark between them is even, so no seam shows. */
export const STAR_FIELD = 512;
export function starField(): PixelBuffer {
  const n = STAR_FIELD;
  const b = new PixelBuffer(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const s = hash(x, y, 4);
      b.px[y * n + x] = s < 0.0058 ? tn(STAR, s < 0.0009 ? 2 : s < 0.0026 ? 1 : 0) : tn(SPACE, 0);
    }
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(hash(i, 5, 42) * (n - 2));
    const y = Math.floor(hash(i, 6, 42) * (n - 2));
    b.rect(x, y, 2, 2, tn(STAR, i % 3 ? 1 : 2));
  }
  return b;
}

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);

/**
 * Eden `e` px under its limb: the same seas, country and cloud as in the windows (./space.ts `edenPixel`), but looked down
 * on, so everything is larger, and pressed flat only near the limb. The night takes the clouds too. A picture that shows her
 * smaller asks for places further apart than its px (`px`, `py`: the px itself, for the grain).
 */
export function country(x: number, y: number, e: number, light: number, px = x, py = y): number {
  const v = e < 36 ? 12 * Math.sqrt(e) : 36 + e;
  const bend = vnoise(x, v, 120, 71) * 60;
  const land =
    vnoise(x + bend, v, 150, 72) * 0.58 +
    vnoise(x + bend, v, 47, 73) * 0.27 +
    vnoise(x, v, 13, 74) * 0.15;
  const cloud =
    vnoise(x + v * 0.5, v * 2.1 + bend, 84, 75) * 0.6 +
    vnoise(x + v * 0.4, v * 2.4, 27, 76) * 0.28 +
    vnoise(x, v * 1.8, 8, 77) * 0.12;
  const lv = light * 4 + (B4[(px & 3) + ((py & 3) << 2)] as number) * 0.6;
  const t = Math.max(0, Math.min(3, Math.floor(lv)));
  if (cloud > 0.62) return tn(IVORY, t === 0 ? 0 : t + (cloud > 0.68 ? 2 : 1));
  if (land > 0.53) return tn(PLANET, t + (land > 0.6 || t === 0 ? 0 : 1));
  return tn(ACCENT, t);
}

/** Clear px over the highest point of the limb. */
export const LIMB_TOP = 4;
/** The limb falls away to both sides of this share of the width. */
const CREST = 0.6;
/** Eden's cap, `w` by `h`, its highest point LIMB_TOP px down. In steps: it is most of a screen. */
export function* edenCap(w: number, h: number): Generator<void, PixelBuffer> {
  const b = new PixelBuffer(w, h);
  const cx = w * CREST;
  const r = Math.max(w * 1.05, h * 1.4);
  const cy = LIMB_TOP + r;
  const reach = Math.max(230, h * 0.86);
  for (let y = LIMB_TOP; y < h; y++) {
    const half = Math.sqrt(Math.max(0, r * r - (cy - y) ** 2));
    const x0 = Math.max(0, Math.ceil(cx - half));
    const x1 = Math.min(w - 1, Math.floor(cx + half));
    for (let x = x0; x <= x1; x++) {
      const e = r - Math.hypot(x - cx, y - cy);
      const lit = 0.98 - (x / w) * 0.62 - e / reach;
      b.px[y * w + x] =
        e < 1.5 ? tn(SCREEN, x > w * 0.86 ? 2 : 3) : e < 3 ? tn(PLANET, 4) : country(x, y, e, lit);
    }
    if (y % 16 === 0) yield;
  }
  return b;
}
