/**
 * What goes on behind the fight out of slip nine, small and far off: the Cradle with its lamps on or out, the fleet going
 * over, and the glare of a lamp shown twice. (Steadfast itself: `steadfastGround` in ./worlds.ts.) DOM-free.
 */
import { PixelBuffer, outline } from '../buffer';
import { emberSide } from '../ember/side';
import { ACCENT, HAZARD, HULL, IVORY, LAMP, OUTLINE, ROCK, STAR, WARM } from '../palette';
import { hash } from '../tiles';
import { tn } from './sculpt';

/** The Cradle seen from outside: a long comb of slips on a spine. `lit`: its lamps are on. */
export const CRADLE = { w: 156, h: 50 } as const;
export function cradleFar(lit: boolean): PixelBuffer {
  const { w, h } = CRADLE;
  const b = new PixelBuffer(w, h);
  b.rect(4, 12, w - 8, 5, tn(HULL, 3));
  b.hline(4, w - 5, 12, tn(HULL, 5));
  b.hline(4, w - 5, 16, tn(HULL, 1));
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 17;
    // a slip: two legs, a rail between them, and in most of them nothing
    b.rect(x, 17, 3, 26, tn(HULL, 2));
    b.vline(x, 17, 42, tn(HULL, 4));
    b.hline(x, x + 13, 36, tn(HULL, 3));
    b.line(x + 3, 18, x + 13, 28, tn(HULL, 1));
    if (hash(i, 1, 970) < 0.4) {
      b.rect(x + 4, 25, 9, 5, tn(ROCK, 1));
      b.hline(x + 4, x + 12, 25, tn(ROCK, 2));
    }
    b.rect(x + 1, 43, 1, 4, tn(HULL, 2));
  }
  b.rect(66, 2, 22, 10, tn(HULL, 2));
  b.hline(66, 87, 2, tn(HULL, 4));
  b.vline(77, 0, 2, tn(HULL, 4));
  outline(b, OUTLINE);
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 17;
    b.set(x + 7, 18, tn(HAZARD, lit ? 2 : 0));
    if (!lit) continue;
    b.rect(x + 6, 19, 3, 1, tn(IVORY, 5));
    for (let y = 20; y < 35; y++)
      for (let d = -((y - 14) >> 2); d <= (y - 14) >> 2; d++)
        if ((x + d + y) % 2 === 0) b.set(x + 7 + d, y, tn(WARM, y < 26 ? 4 : 3));
    b.set(x + 1, 47, tn(LAMP, 2));
  }
  if (lit)
    for (let x = 68; x < 87; x += 2) {
      b.set(x, 5, tn(LAMP, 2));
      if (hash(x, 2, 971) < 0.6) b.set(x, 8, tn(LAMP, 2));
    }
  return b;
}

/** Ships of the line, bow to the right, lamps lit: 0 a cruiser of the Ember's own yard, 1 a frigate, 2 a picket. */
export const FLEET_LOOKS = 3;
export function warship(look: number): PixelBuffer {
  if (look === 0) return emberSide(64, { charge: 0, docked: 16 }).buf;
  const n = look === 1 ? 34 : 20;
  const b = new PixelBuffer(n + 10, look === 1 ? 15 : 10);
  const mid = look === 1 ? 9 : 6;
  for (let x = 0; x < n; x++) {
    const k = x / n;
    const half = Math.round((look === 1 ? 4 : 2.6) * (k < 0.25 ? 1 : 1 - (k - 0.25) ** 1.4));
    b.vline(7 + x, mid - half, mid + half - (k > 0.3 ? 1 : 0), tn(ROCK, 2));
    b.set(7 + x, mid - half, tn(ROCK, 4));
    b.set(7 + x, mid + half - (k > 0.3 ? 1 : 0), tn(ROCK, 1));
    if (x % 3 === 1 && k < 0.8) b.set(7 + x, mid, tn(LAMP, 2));
  }
  const t = look === 1 ? 4 : 2;
  b.rect(12, mid - t - (look === 1 ? 4 : 2), look === 1 ? 7 : 4, t, tn(ROCK, 3));
  b.hline(12, look === 1 ? 18 : 15, mid - t - (look === 1 ? 3 : 1), tn(LAMP, 3));
  outline(b, OUTLINE);
  for (let x = 0; x < 6; x++) {
    b.set(6 - x, mid - 1, tn(x < 3 ? STAR : ACCENT, x < 3 ? 2 : 3));
    if (x < 4) b.set(6 - x, mid + 1, tn(x < 2 ? STAR : ACCENT, x < 2 ? 2 : 3));
  }
  return b;
}

/** A lamp shown on purpose: a hard little star of light. */
export function lampGlare(): PixelBuffer {
  const b = new PixelBuffer(33, 33);
  for (let i = -16; i <= 16; i++) {
    const a = Math.abs(i);
    if (a > 5 && i % 2) continue;
    b.set(16 + i, 16, tn(LAMP, a < 8 ? 3 : 2));
    if (a < 12) b.set(16, 16 + i, tn(LAMP, a < 6 ? 3 : 2));
  }
  for (let y = -6; y <= 6; y++)
    for (let x = -6; x <= 6; x++) {
      const d = Math.hypot(x, y);
      if (d < 3.2) b.set(16 + x, 16 + y, tn(IVORY, 5));
      else if (d < 6.2 && (x + y) % 2 === 0) b.set(16 + x, 16 + y, tn(LAMP, 3));
    }
  return b;
}
