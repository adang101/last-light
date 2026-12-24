/**
 * M4d: the Signal's room overlays in the cutaway, transparent but for their pieces and sized like their rooms, drawn
 * over the room texture like the Lab's research holo (`labActive`):
 *   coreActive(frame)        the Dampener Core at work (two cells): ripples of the ship's noise closing in on the
 *                            column and swallowed by it, the heart lit and a pulse running down it, the stations'
 *                            scopes showing the noise and its inverse cancelling to a flat line. Loop CORE_FRAMES.
 *   commsActive(mode, frame) the Comms Array on the air (one cell): `broadcast` throws wide arcs into space from the
 *                            dish and lights the amber lamp; `tight` sends one narrow beam with packets running up it
 *                            and lights the green lamp. Loop COMMS_FRAMES.
 * Positions come from the rooms (`DAMPENER`, `COMMS` in ./rooms). DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, AMBER, FLASH, GREEN, SCREEN, VISOR } from '../palette';
import { CELL_W, ROOM_H, tn } from './box';
import { COMMS, DAMPENER } from './rooms';

export const CORE_FRAMES = 4;
export const COMMS_FRAMES = 3;
export const COMMS_MODES = ['broadcast', 'tight'] as const;
export type CommsMode = (typeof COMMS_MODES)[number];

/** The Dampener Core at work, frame 0..CORE_FRAMES-1 (a two-cell overlay). */
export function coreActive(frame: number): PixelBuffer {
  const f = ((frame % CORE_FRAMES) + CORE_FRAMES) % CORE_FRAMES;
  const b = new PixelBuffer(2 * CELL_W, ROOM_H);
  const D = DAMPENER;
  const cx = D.cx;
  const cy = Math.round((D.heartTop + D.heartBottom) / 2);
  // ripples closing in: three dashed ellipses, each a step smaller every frame, kept off the column
  for (let k = 0; k < 3; k++) {
    const r = 74 - k * 20 - f * 5;
    if (r < 36) continue;
    const ry = r * 0.42;
    const n = Math.ceil(r * 7);
    const c = k === 2 ? tn(ACCENT, 4) : tn(ACCENT, 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.floor((a * r) / 4) % 2) continue; // dashes
      const x = Math.round(cx + Math.cos(a) * r);
      const y = Math.round(cy + Math.sin(a) * ry);
      if (Math.abs(x - cx) < 34) continue;
      b.set(x, y, c);
    }
  }
  // the heart lit: a brighter core with a pulse travelling down it
  const hw = D.heartHw;
  for (let y = D.heartTop; y <= D.heartBottom; y++) {
    const band = Math.floor((y - D.heartTop - f * 6) / 6);
    const hot = ((band % 4) + 4) % 4 === 0;
    for (let x = cx - 3; x < cx + 3; x++) b.set(x, y, hot ? tn(VISOR, 3) : tn(ACCENT, 4));
  }
  b.rect(cx - hw + 2, D.heartBottom - 3, 2 * hw - 4, 2, tn(ACCENT, 4));
  // the scopes: noise and inverse, phase moving, and the flat green sum between them
  D.scopes.forEach((s, i) => {
    b.rect(s.x, s.y, s.w, s.h, tn(SCREEN, 1));
    const mid = s.y + (s.h >> 1);
    for (let x = 1; x < s.w - 1; x++) {
      const a = Math.round(Math.sin((x + f * 3 + i * 5) * 0.55) * s.h * 0.32);
      b.set(s.x + x, mid - a, tn(AMBER, 2));
      b.set(s.x + x, mid + a, tn(SCREEN, 3));
    }
    b.hline(s.x + 1, s.x + s.w - 2, mid, tn(GREEN, 4));
    b.set(s.x, s.y, tn(SCREEN, 3));
  });
  return b;
}

/** The Comms Array on the air, `broadcast` or `tight` beam, frame 0..COMMS_FRAMES-1 (a one-cell overlay). */
export function commsActive(mode: CommsMode, frame: number): PixelBuffer {
  const f = ((frame % COMMS_FRAMES) + COMMS_FRAMES) % COMMS_FRAMES;
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const { emitter: e, window: w, lamps } = COMMS;
  const inWin = (x: number, y: number) =>
    x > w.x && x < w.x + w.w - 1 && y > w.y && y < w.y + w.h - 1;
  if (mode === 'broadcast') {
    // wide arcs into space, out of the dish's mouth (up and to the left), marching outward
    for (let k = 0; k < 3; k++) {
      const r = 8 + f * 6 + k * 18;
      const n = Math.ceil(r * 6);
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * 0.8 + (i / n) * Math.PI * 0.75;
        const x = Math.round(e.x + Math.cos(a) * r);
        const y = Math.round(e.y + Math.sin(a) * r);
        if (!inWin(x, y)) continue;
        b.set(x, y, k === 0 ? tn(VISOR, 4) : tn(VISOR, 3 - (k >> 1)));
      }
    }
    b.rect(lamps.x, lamps.y, 3, 3, tn(AMBER, 2));
    b.set(lamps.x + 1, lamps.y + 1, tn(FLASH, 3));
  } else {
    // one narrow beam to the top-left of the window, packets of light running up it
    const x1 = w.x + 6;
    const y1 = w.y + 1;
    const n = Math.max(Math.abs(x1 - e.x), Math.abs(y1 - e.y));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(e.x + ((x1 - e.x) * i) / n);
      const y = Math.round(e.y + ((y1 - e.y) * i) / n);
      if (!inWin(x, y) && i > 2) continue;
      const packet = (i + n - f * 4) % 12 < 3;
      b.set(x, y, packet ? tn(VISOR, 4) : tn(GREEN, 4));
      if (inWin(x, y + 1)) b.set(x, y + 1, tn(GREEN, 2));
    }
    b.rect(lamps.x + 7, lamps.y, 3, 3, tn(GREEN, 4));
  }
  b.rect(e.x - 1, e.y - 1, 3, 3, mode === 'tight' ? tn(GREEN, 4) : tn(VISOR, 4));
  return b;
}
