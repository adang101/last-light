/** K3: one way to draw fire, for every fire of the ship battle: a row of leaning tongues in four hard tones. DOM-free. */
import type { PixelBuffer } from '../buffer';
import { EMBER, FLASH, HULL } from '../palette';
import { hash } from '../tiles';
import { tn, vnoise } from './sculpt';

export interface FlameSpec {
  x0: number;
  x1: number;
  /** The floor under column x, or null where nothing burns. */
  foot: (x: number) => number | null;
  /** Height of the tallest tongues, px. */
  tall: number;
  frame: number;
  frames: number;
  seed?: number;
  /** Width of a tongue at its foot (default: from the height). */
  wide?: number;
}

/** Paint tongues of fire; it loops over `frames`. */
export function flames(b: PixelBuffer, o: FlameSpec): void {
  const seed = o.seed ?? 0;
  const wide = o.wide ?? Math.max(7, o.tall * 0.42);
  const n = Math.max(2, Math.round((o.x1 - o.x0) / (wide * 0.55)));
  const ph = (o.frame / o.frames) * Math.PI * 2;
  const heat = new Float32Array(b.w * b.h);
  for (let i = 0; i <= n; i++) {
    const cx = o.x0 + ((o.x1 - o.x0) * (i + (hash(i, seed, 1) - 0.5) * 0.6)) / n;
    const own = hash(i, seed, 2);
    const p = ph * (own > 0.6 ? 2 : 1) + own * 20;
    const L = o.tall * (0.5 + 0.34 * hash(i, seed, 3) + 0.16 * Math.sin(p));
    const r = wide * (0.42 + 0.2 * hash(i, seed, 4));
    const lean = 0.14 * o.tall * Math.sin(p + 1.4);
    const f0 = o.foot(Math.round(cx));
    if (f0 === null) continue;
    for (let y = Math.floor(f0 - L); y <= f0 + 1; y++) {
      const k = (f0 - y) / L;
      if (k > 1) continue;
      // a tongue: full at the foot, waisted, drawn out to a tip that leans
      const half = r * (1 - k) ** 0.62 * (1 + 0.24 * Math.sin(k * 7 - p));
      const mid = cx + lean * k * k + 1.5 * Math.sin(k * 5 - p) * k;
      for (let x = Math.ceil(mid - half); x <= mid + half; x++) {
        const foot = o.foot(x);
        if (foot === null || y > foot || x < 0 || x >= b.w || y < 0) continue;
        const v = (1 - k * 0.86) * (1 - 0.55 * (Math.abs(x - mid) / Math.max(1, half)) ** 2);
        const j = y * b.w + x;
        if (v > (heat[j] as number)) heat[j] = v;
      }
    }
  }
  for (let j = 0; j < heat.length; j++) {
    const v = heat[j] as number;
    if (v <= 0) continue;
    b.px[j] =
      v > 0.76 ? tn(FLASH, 3) : v > 0.54 ? tn(FLASH, 2) : v > 0.3 ? tn(EMBER, 3) : tn(EMBER, 2);
  }
  // sparks riding up
  const m = Math.max(3, Math.round((o.x1 - o.x0) / 12));
  for (let i = 0; i < m; i++) {
    const x = Math.round(o.x0 + hash(i, seed, 5) * (o.x1 - o.x0) + 3 * Math.sin(ph + i));
    const f = o.foot(x);
    if (f === null) continue;
    const up = (hash(i, seed, 6) + o.frame / o.frames) % 1;
    const y = Math.round(f - o.tall * (0.5 + up * 0.9));
    b.set(x, y, up > 0.7 ? tn(EMBER, 2) : tn(FLASH, 2));
  }
}

/** A roll of smoke: dark puffs with a lit upper left, climbing and thinning over the loop. */
export function smoke(
  b: PixelBuffer,
  cx: number,
  y0: number,
  o: {
    rise: number;
    r: number;
    n: number;
    frame: number;
    frames: number;
    seed?: number;
    drift?: number;
  },
): void {
  const seed = o.seed ?? 0;
  // the puffs are one surface: every px belongs to the puff that stands highest there, and is lit by that puff's slope
  const top = new Float32Array(b.w * b.h);
  const tone = new Uint8Array(b.w * b.h);
  for (let i = 0; i < o.n; i++) {
    const t = (i / o.n + o.frame / o.frames / o.n + hash(i, seed, 11) * 0.02) % 1;
    const x = cx + (hash(i, seed, 12) - 0.5) * o.r * 1.6 + (o.drift ?? 0) * t;
    const y = y0 - o.rise * t;
    const r = o.r * (0.55 + 0.7 * t) * (t > 0.8 ? 1.9 - t * 1.15 : 1);
    for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(b.h - 1, y + r); j++)
      for (let k = Math.max(0, Math.ceil(x - r)); k <= Math.min(b.w - 1, x + r); k++) {
        const dx = (k - x) / r;
        const dy = (j - y) / r;
        const n = vnoise(k + i * 17, j + i * 29 + o.frame, Math.max(3, r * 0.45), seed + 14) - 0.5;
        const d = dx * dx + dy * dy + n * 0.55;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d) * r + n * r * 0.5 + 0.01;
        const at = j * b.w + k;
        if (z <= (top[at] as number)) continue;
        top[at] = z;
        const lit = -dx * 0.5 - dy * 0.75 + (z / r) * 0.35 + n * 0.9;
        tone[at] = tn(HULL, lit > 0.36 ? 5 : lit > -0.1 ? 4 : 3);
      }
  }
  for (let at = 0; at < tone.length; at++) if (tone[at]) b.px[at] = tone[at] as number;
}
