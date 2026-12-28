/**
 * K3: the jump, as the picture needs it: the drive spools, the space round the ship is drawn into her, she goes long and is
 * gone, and what is left is one flash and a ring. `jumpAt(ms)` is the whole timeline, pure; `jumpFrame` paints the rift
 * that opens at her bow. Reduced motion: the ship stands, one still of the ring, then the dark (`JUMP_STILL_MS`).
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, IVORY, STAR, VISOR } from '../palette';
import { hash } from '../tiles';
import { tn } from './sculpt';

export const JUMP = { spool: 2400, draw: 700, go: 220, flash: 180, ring: 900 } as const;
export const JUMP_MS = JUMP.spool + JUMP.draw + JUMP.go + JUMP.flash + JUMP.ring;
export const JUMP_STILL_MS = 1200;

export interface JumpMoment {
  phase: 'spool' | 'draw' | 'go' | 'flash' | 'ring' | 'done';
  /** 0..1 inside the phase. */
  k: number;
  /** Stage of the spool in her bells (`emberSpool`), 0 none. */
  spool: 0 | 1 | 2 | 3 | 4;
  /** Which `jumpFrame` stands at the bow, or null. */
  rift: number | null;
  /** The ship's own offset, px (whole), and whether she is still here. */
  dx: number;
  ship: boolean;
  /** The whole screen is this colour for the moment, or null. Never with reduced motion. */
  white: boolean;
}

export function jumpAt(ms: number, reduced = false): JumpMoment {
  if (reduced)
    return {
      phase: ms < JUMP_STILL_MS ? 'ring' : 'done',
      k: 0,
      spool: 0,
      rift: ms < JUMP_STILL_MS ? 6 : null,
      dx: 0,
      ship: false,
      white: false,
    };
  let t = Math.max(0, ms);
  if (t < JUMP.spool) {
    const k = t / JUMP.spool;
    return {
      phase: 'spool',
      k,
      spool: (1 + Math.min(3, Math.floor(k * 4))) as 1 | 2 | 3 | 4,
      rift: null,
      dx: 0,
      ship: true,
      white: false,
    };
  }
  t -= JUMP.spool;
  if (t < JUMP.draw) {
    const k = t / JUMP.draw;
    // she is pulled back a little first, as a breath
    return {
      phase: 'draw',
      k,
      spool: 4,
      rift: Math.min(4, Math.floor(k * 5)),
      dx: -Math.round(10 * Math.sin(k * Math.PI)),
      ship: true,
      white: false,
    };
  }
  t -= JUMP.draw;
  if (t < JUMP.go) {
    const k = t / JUMP.go;
    return {
      phase: 'go',
      k,
      spool: 0,
      rift: 4,
      dx: Math.round(1400 * k * k),
      ship: true,
      white: false,
    };
  }
  t -= JUMP.go;
  if (t < JUMP.flash)
    return {
      phase: 'flash',
      k: t / JUMP.flash,
      spool: 0,
      rift: 5,
      dx: 0,
      ship: false,
      white: t < JUMP.flash / 2,
    };
  t -= JUMP.flash;
  if (t < JUMP.ring) {
    const k = t / JUMP.ring;
    return {
      phase: 'ring',
      k,
      spool: 0,
      rift: 6 + Math.min(3, Math.floor(k * 4)),
      dx: 0,
      ship: false,
      white: false,
    };
  }
  return { phase: 'done', k: 1, spool: 0, rift: null, dx: 0, ship: false, white: false };
}

export const JUMP_FRAMES = 10;
export const RIFT = { w: 180, h: 260, ax: 90, ay: 130 } as const;
/** 0-4 the rift opening, 5 the flash, 6-9 the ring that is left. */
export function jumpFrame(frame: number): PixelBuffer {
  const { w, h, ax, ay } = RIFT;
  const b = new PixelBuffer(w, h);
  if (frame < 6) {
    const open = frame === 5 ? 1.15 : (frame + 1) / 5;
    const rx = 4 + 26 * open * open;
    const ry = 24 + 88 * open;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = (x - ax) / rx;
        const dy = (y - ay) / ry;
        const d =
          Math.abs(dx) ** 1.1 +
          Math.abs(dy) ** 1.6 +
          0.09 * Math.sin(y * 0.22 + frame) * (frame === 5 ? 0 : 1);
        if (d < 0.5) b.set(x, y, tn(IVORY, 5));
        else if (d < 0.74) b.set(x, y, tn(VISOR, 4));
        else if (d < 0.9) b.set(x, y, tn(ACCENT, 4));
        else if (d < 1) b.set(x, y, tn(ACCENT, 3));
      }
    // the dark drawn into it, in long threads
    for (let i = 0; i < 46; i++) {
      const y0 = hash(i, 1, 610) * h;
      const side = i % 2 ? 1 : -1;
      const k = (hash(i, 2, 610) + frame * 0.23) % 1;
      const far = 88 * (1 - k);
      const L = 8 + 20 * k;
      for (let j = 0; j < L; j++) {
        const d = far + j;
        if (d < rx * 0.7 || d > 88) continue;
        const y = ay + (y0 - ay) * (0.45 + 0.55 * (d / 88));
        b.set(
          Math.round(ax + side * d),
          Math.round(y),
          j < 3 ? tn(IVORY, 5) : j < 10 ? tn(STAR, 1) : tn(ACCENT, 2),
        );
      }
    }
  } else {
    const k = (frame - 5) / 5;
    const rx = 16 + 70 * k;
    const ry = 40 + 88 * k;
    for (let a = 0; a < Math.PI * 2; a += 0.008) {
      const seg = Math.floor(a * 9);
      if (hash(seg, 1, 611) < k * 0.85) continue;
      const thick = Math.max(1, Math.round((1 - k) * 5));
      for (let q = 0; q < thick; q++)
        b.set(
          Math.round(ax + Math.cos(a) * (rx - q)),
          Math.round(ay + Math.sin(a) * (ry - q)),
          q === 0 ? tn(ACCENT, 3) : q < 3 ? tn(VISOR, 4) : tn(IVORY, 5),
        );
    }
    for (let i = 0; i < 18; i++) {
      const a = hash(i, 3, 611) * 6.28;
      const d = hash(i, 4, 611) * 0.9;
      if (hash(i, 5, 611) > k)
        b.set(
          Math.round(ax + Math.cos(a) * rx * d),
          Math.round(ay + Math.sin(a) * ry * d),
          tn(STAR, 2),
        );
    }
  }
  return b;
}
