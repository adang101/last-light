/**
 * K3: what stands between the ships. The Ember's Flak is a wall of small bursts hung in space, one arc for each layer; the
 * Aegis screen is a lattice of light; the Pale has a skin, dark and thin, that shows only where it is stretched. Each
 * layer is one tall crescent (concave toward its owner) in five looks: whole, two idle beats, then breaking in four frames.
 * Drawn for a ship that faces right; the scene flips the enemy's. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { BONE, EMBER, FLASH, HULL, IVORY, STAR, TEAL } from '../palette';
import { hash } from '../tiles';
import { tn } from './sculpt';

export const SCREEN_KINDS = ['flak', 'lattice', 'skin'] as const;
export type ScreenKind = (typeof SCREEN_KINDS)[number];

/** 0..3 idle (loop, 160 ms), 4..8 breaking (70 ms, once). Reduced motion: 0 stands, then gone. */
export const SCREEN_IDLE = 4;
export const SCREEN_BREAK = 5;
export const SCREEN_FRAMES = SCREEN_IDLE + SCREEN_BREAK;
export const SCREEN_IDLE_MS = 160;
export const SCREEN_BREAK_MS = 70;
/** Width of a layer's picture, and how far apart layers are hung. */
export const SCREEN_W = 72;
export const SCREEN_GAP = 16;

/** A layer `h` px tall. The crescent's middle is at x = 48. */
export function screenLayer(kind: ScreenKind, h: number, frame: number, layer = 0): PixelBuffer {
  const b = new PixelBuffer(SCREEN_W, h);
  const brk = frame >= SCREEN_IDLE ? frame - SCREEN_IDLE + 1 : 0;
  const k = brk / SCREEN_BREAK;
  const seed = 500 + layer * 31;
  const at = (t: number): number => 48 - 40 * (2 * t - 1) ** 2;
  const gone = (key: number): boolean => brk > 0 && hash(key, layer, seed + 9) < k * k * 1.15;
  if (kind === 'flak') {
    const n = Math.round(h / 11);
    for (let i = 0; i < n; i++) {
      if (gone(i)) continue;
      const t = (i + 0.5) / n;
      const x = Math.round(at(t) + (hash(i, 1, seed) - 0.5) * 9 - brk * 2);
      const y = Math.round(t * h + (hash(i, 2, seed) - 0.5) * 4 + brk * brk * 0.8);
      // each burst has its own clock: flash, puff, puff thinning
      const c = brk ? 3 : (frame + Math.floor(hash(i, 3, seed) * 4)) % 4;
      if (c === 0) {
        for (let d = -4; d <= 4; d++) {
          b.set(x + d, y, tn(Math.abs(d) < 2 ? IVORY : FLASH, Math.abs(d) < 2 ? 5 : 2));
          b.set(x, y + d, tn(Math.abs(d) < 2 ? IVORY : FLASH, Math.abs(d) < 2 ? 5 : 2));
        }
        b.rect(x - 1, y - 1, 3, 3, tn(FLASH, 3));
        for (const [dx, dy] of [
          [-3, -3],
          [3, 3],
          [3, -3],
          [-3, 3],
        ] as const)
          b.set(x + dx, y + dy, tn(EMBER, 3));
      } else {
        const r = c === 1 ? 4 : c === 2 ? 5 : 4;
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.hypot(dx, dy) > r + 0.3 || (c === 3 && hash(x + dx, y + dy, seed) < 0.45))
              continue;
            b.set(x + dx, y + dy, tn(HULL, dx + dy < -r * 0.5 ? 6 : dx + dy < r * 0.5 ? 5 : 4));
          }
        if (c === 1) b.rect(x - 1, y - 1, 2, 2, tn(EMBER, 3));
      }
    }
  } else if (kind === 'lattice') {
    // hexagon ribs on the crescent; a ripple of light climbs them
    const cell = 12;
    for (let y = 0; y < h; y++) {
      const mid = at(y / h);
      const row = Math.floor(y / cell);
      if (gone(row)) continue;
      const slip = brk ? Math.round((hash(row, 4, seed) - 0.3) * brk * 6) : 0;
      const ph = y % cell;
      const lit = (row + frame) % 4 === 0;
      const edge = ph < 3 ? ph : ph > 8 ? 11 - ph : 3;
      for (const [o, c] of [
        [-6 + (3 - edge), 3],
        [0, 4],
        [6 - (3 - edge), 3],
      ] as const) {
        const x = Math.round(mid + o * (row % 2 ? 1 : 0.7)) + slip;
        b.set(x, y, tn(TEAL, lit ? 4 : c));
        b.set(x + 1, y, tn(TEAL, lit ? 4 : 2));
      }
      if (ph === 0)
        for (let d = -5; d <= 5; d++) b.set(Math.round(mid + d) + slip, y, tn(TEAL, lit ? 4 : 2));
      if (ph === 6) b.rect(Math.round(mid) - 1 + slip, y - 1, 4, 3, tn(IVORY, 5));
    }
  } else {
    // the skin: a dark film, pulled into folds, with cold light along the stretched edge
    for (let y = 0; y < h; y++) {
      const t = y / h;
      const mid = at(t) + 1.4 * Math.sin(t * 17 + (frame % 4) * (Math.PI / 2) + layer);
      if (brk && hash(y >> 2, layer, seed) < k * 0.9) continue;
      const pull = brk * 3 * Math.sin(t * 9 + layer);
      for (let d = 0; d < 13; d++) {
        const x = Math.round(mid - d + pull);
        const fold = Math.sin(d * 1.1 + t * 26) > 0.72;
        if (d === 0) b.set(x, y, tn(BONE, Math.sin(t * 40 + (frame % 4) * 1.57) > 0.3 ? 5 : 4));
        else if (d === 1) b.set(x, y, tn(BONE, 3));
        else if (fold || d < 4) b.set(x, y, tn(BONE, fold ? 1 : 0));
      }
      if (hash(y, layer, seed + 2) < 0.03) b.set(Math.round(mid) + 2, y, tn(STAR, 2));
    }
  }
  return b;
}
