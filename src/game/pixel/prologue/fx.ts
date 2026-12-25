/**
 * P7: the plot strip's effects (bible: The plot strip), all emissive, no alpha:
 *   volley      a tracer streak and its head (the contacts' fire on the Ember; the frigate's drill rounds in orange),
 *               2 frames, drawn travelling left (from the contacts to the Ember);
 *   lance       a Vigil lance: a tileable teal beam segment with a white core, 2 frames, and its hot impact;
 *   dawnbreaker the Ember's spinal gun: the muzzle flare and a tileable ember-orange beam, 3 frames (ignite, full,
 *               fading), drawn travelling right;
 *   brace       power to the hull: a hex-lattice shimmer that fits over the strip's 96 px Ember, 2 frames;
 *   hit         a strike flash on a hull, 4 frames (flash, fireball, breakup, smoke).
 * DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  EMBER,
  FLASH,
  IVORY,
  ORANGE,
  ROCK,
  SPACE as SPACE_RAMP,
  STAR,
  TEAL,
  VISOR,
} from '../palette';
import { hash } from '../tiles';
import { tn } from './kit';

export const VOLLEY_FRAMES = 2;
export type VolleyKind = 'drill' | 'live';

/** A tracer streak (24 x 5) travelling left: a bright head, a tapering tail. */
export function volleyTracer(kind: VolleyKind, frame = 0): PixelBuffer {
  const b = new PixelBuffer(24, 5);
  const head = kind === 'drill' ? ORANGE : FLASH;
  const x0 = frame ? 1 : 0;
  for (let i = 0; i < 20; i++) {
    const x = x0 + 2 + i;
    const t = i / 20;
    if (t > 0.7 && (i + frame) % 2) continue;
    b.set(x, 2, t < 0.15 ? tn(IVORY, 5) : t < 0.45 ? tn(head, 3) : tn(head, 1));
    if (t < 0.3) {
      b.set(x, 1, tn(head, 2));
      b.set(x, 3, tn(head, 2));
    }
  }
  b.set(x0 + 1, 2, tn(IVORY, 5));
  b.set(x0, 2, tn(head, 3));
  return b;
}

export const LANCE_FRAMES = 2;
/** One 32 x 9 tile of a Vigil lance (repeat it along x): a teal sheath round a white core, crawling motes. */
export function lanceBeam(frame = 0): PixelBuffer {
  const b = new PixelBuffer(32, 9);
  for (let x = 0; x < 32; x++) {
    const wob = Math.round(Math.sin(((x + frame * 8) / 32) * Math.PI * 4) * 0.6);
    b.set(x, 4, tn(TEAL, 4));
    b.set(x, 3 + wob, tn(TEAL, 3));
    b.set(x, 5 + wob, tn(TEAL, 3));
    if ((x + frame * 3) % 4 !== 0) {
      b.set(x, 2 + wob, tn(TEAL, 2));
      b.set(x, 6 + wob, tn(TEAL, 2));
    }
    if (hash(x, frame, 33) < 0.18) b.set(x, hash(x, frame, 34) < 0.5 ? 0 : 8, tn(TEAL, 3));
  }
  return b;
}

/** A lance's impact on a hull (16 x 16): a teal-white burst. */
export function lanceImpact(frame = 0): PixelBuffer {
  const b = new PixelBuffer(16, 16);
  const r = frame ? 7 : 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + frame * 0.3;
    const len = r - (i % 2) * 2;
    for (let j = 1; j <= len; j++)
      b.set(
        8 + Math.round(Math.cos(a) * j),
        8 + Math.round(Math.sin(a) * j),
        j < 3 ? tn(TEAL, 4) : tn(TEAL, 2 + (j < len - 1 ? 1 : 0)),
      );
  }
  b.rect(7, 7, 2, 2, tn(IVORY, 5));
  return b;
}

export const DAWNBREAKER_FRAMES = 3;
/** One 32 x 11 tile of the Dawnbreaker's beam (repeat along x), frame 0 ignite, 1 full, 2 fading. */
export function dawnbreakerBeam(frame = 1): PixelBuffer {
  const b = new PixelBuffer(32, 11);
  const half = frame === 1 ? 4 : frame === 0 ? 2 : 1;
  for (let x = 0; x < 32; x++)
    for (let d = -half - 1; d <= half + 1; d++) {
      const a = Math.abs(d);
      let c: number;
      if (a === 0) c = tn(IVORY, 5);
      else if (a <= half * 0.4 + 0.5) c = tn(FLASH, 3);
      else if (a <= half) c = tn(EMBER, a === half ? 3 : 4);
      else {
        if (hash(x, d + frame * 7, 41) < 0.5) continue;
        c = tn(EMBER, 2);
      }
      if (frame === 2 && (x + d) % 3 === 0 && a > 0) continue;
      b.set(x, 5 + d, c);
    }
  return b;
}

/** The Dawnbreaker's muzzle flare between the jaws (20 x 20, centred), per beam frame. */
export function dawnbreakerFlare(frame = 1): PixelBuffer {
  const b = new PixelBuffer(20, 20);
  const r = frame === 1 ? 9 : frame === 0 ? 6 : 4;
  for (let y = 0; y < 20; y++)
    for (let x = 0; x < 20; x++) {
      const dx = x - 9.5;
      const dy = y - 9.5;
      const d = Math.hypot(dx, dy * 1.4);
      const spike = Math.abs(dy) < 1 || Math.abs(dx) < 0.6;
      if (d < r * 0.3) b.set(x, y, tn(IVORY, 5));
      else if (d < r * 0.6) b.set(x, y, tn(FLASH, 3));
      else if (d < r * 0.8 && (x + y) % 2 === 0) b.set(x, y, tn(EMBER, 3));
      else if (spike && d < r * 1.1) b.set(x, y, tn(FLASH, 2));
    }
  return b;
}

export const BRACE_FRAMES = 2;
export const BRACE_SIZE = { w: 124, h: 44 } as const;
/**
 * Brace: power to the hull, a shimmer of hex lattice over the strip's 96 px Ember (124 x 44; centre it on the Ember's
 * hull). Lattice nodes only, so the ship shows through.
 */
export function braceShield(frame = 0): PixelBuffer {
  const { w, h } = BRACE_SIZE;
  const b = new PixelBuffer(w, h);
  const cx = w / 2;
  const cy = h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - cx) / (w / 2 - 1), (y + 0.5 - cy) / (h / 2 - 1));
      if (d > 1) continue;
      if (d > 0.93) {
        if ((x + y + frame * 2) % 4 < 3) b.set(x, y, x < cx ? tn(VISOR, 3) : tn(VISOR, 2));
        continue;
      }
      // the lattice: hex rows 6 px apart, offset every other row
      const row = Math.floor(y / 6);
      const hx = (x + (row % 2) * 4 + frame * 2) % 8;
      const hy = y % 6;
      if (hy === 0 && hx < 4 && d > 0.55) b.set(x, y, tn(ACCENT, 4));
      else if (hx === 0 && hy < 4 && d > 0.7) b.set(x, y, tn(ACCENT, 3));
    }
  return b;
}

export const HIT_FRAMES = 4;
/** A strike on a hull (24 x 24): 0 the flash, 1 the fireball, 2 breaking up with debris, 3 a smoke puff. */
export function hitFlash(frame = 0): PixelBuffer {
  const b = new PixelBuffer(24, 24);
  const c = 11.5;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const n = hash(x >> 1, y >> 1, 60 + frame) * 2.2;
      const d = Math.hypot(x - c, y - c) + n;
      if (frame === 0) {
        if (d < 3) b.set(x, y, tn(IVORY, 5));
        else if (d < 5) b.set(x, y, tn(FLASH, 3));
        else if ((Math.abs(x - c) < 0.8 || Math.abs(y - c) < 0.8) && d < 10)
          b.set(x, y, tn(FLASH, 2));
      } else if (frame === 1) {
        if (d < 3.5) b.set(x, y, tn(FLASH, 3));
        else if (d < 6) b.set(x, y, tn(FLASH, 2));
        else if (d < 8) b.set(x, y, tn(EMBER, 3));
        else if (d < 9) b.set(x, y, tn(EMBER, 2));
      } else if (frame === 2) {
        if (d < 4 && d > 2) b.set(x, y, tn(EMBER, 3));
        else if (d < 8 && d > 5 && hash(x, y, 63) < 0.4) b.set(x, y, tn(EMBER, 1));
        else if (d < 7 && d > 4) b.set(x, y, tn(ROCK, 2));
      } else if (d < 7 && d > 2 && hash(x >> 1, y >> 1, 64) < 0.6)
        b.set(x, y, d < 4 ? tn(ROCK, 3) : tn(ROCK, 2));
    }
  if (frame === 2)
    for (let i = 0; i < 6; i++) {
      const a = hash(i, 1, 65) * Math.PI * 2;
      b.set(Math.round(c + Math.cos(a) * 10), Math.round(c + Math.sin(a) * 10), tn(FLASH, 2));
    }
  return b;
}

/** A starfield band for the strip, tileable along x (160 x 56): sparse stars and faint range ticks along the foot. */
export function stripBand(): PixelBuffer {
  const w = 160;
  const h = 56;
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b.set(x, y, tn(SPACE_RAMP, 1));
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i, 1, 81) * w);
    const y = Math.floor(hash(i, 2, 81) * (h - 6));
    const t = hash(i, 3, 81);
    b.set(x, y, t < 0.75 ? tn(STAR, 0) : t < 0.95 ? tn(STAR, 1) : tn(STAR, 2));
  }
  // range ticks: every 20 px a short tick, every 80 a long one, on a faint baseline
  for (let x = 0; x < w; x++) if (x % 2 === 0) b.set(x, h - 2, tn(SPACE_RAMP, 3));
  for (let x = 0; x < w; x += 20) {
    const long = x % 80 === 0;
    for (let y = h - (long ? 6 : 4); y < h - 2; y++) b.set(x, y, long ? tn(STAR, 1) : tn(STAR, 0));
  }
  return b;
}
