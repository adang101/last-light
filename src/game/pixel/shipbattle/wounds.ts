/** K3: battle damage on a big hull: the dark behind a room's lip, and shells broken open. DOM-free. */
import type { PixelBuffer } from '../buffer';
import { OUTLINE, SPACE, TRANSPARENT, type Ramp } from '../palette';
import { hash } from '../tiles';
import { LIP, inOpening, type RoomSpot } from './rooms';
import { tn, vnoise } from './sculpt';

/** Where a hull opens as it is hurt: x, y, size, and the stage it appears at. */
export type Wound = readonly [x: number, y: number, r: number, stage: number];

/** The hull behind a room's lip: dark, so a gap never shows through. */
export function recess(b: PixelBuffer, r: RoomSpot): void {
  for (let y = -LIP; y < r.h + LIP; y++)
    for (let x = -LIP; x < r.w + LIP; x++)
      if (inOpening(r, x, y, 1)) b.set(r.x + x, r.y + y, OUTLINE);
}

/** Every wound of `stage`, each growing as the later stages come. */
export function holes(
  b: PixelBuffer,
  wounds: readonly Wound[],
  stage: number,
  o: { shell: Ramp; inside: Ramp; glint?: Ramp },
): void {
  for (const [cx, cy, r0, at] of wounds) {
    if (stage < at) continue;
    const r = r0 + (stage - at) * 3;
    const seed = cx * 7 + cy;
    for (let y = cy - r * 2; y <= cy + r * 2; y++)
      for (let x = cx - r * 2; x <= cx + r * 2; x++) {
        if (b.get(x, y) === TRANSPARENT) continue;
        const rr = r * (0.45 + 0.95 * vnoise(x + seed, y, 6, 8));
        const d = Math.hypot(x - cx, (y - cy) * 1.1);
        if (d < rr - 2) {
          // the frame inside: struts across the dark
          const strut = (x + y * 2 + seed) % 19 < 2 || (x * 3 - y + seed) % 31 < 3;
          b.set(x, y, strut ? tn(o.inside, 1) : tn(SPACE, 0));
          if (o.glint && hash(x, y, seed) < 0.02) b.set(x, y, tn(o.glint, 2));
        } else if (d < rr - 1) b.set(x, y, tn(o.inside, 1));
        else if (d < rr) b.set(x, y, OUTLINE);
        else if (d < rr + 1.3 && y > cy) b.set(x, y, tn(o.shell, 5));
      }
    for (let k = 0; k < 3; k++) {
      let a = hash(k, seed, 5) * Math.PI * 2;
      let x = cx + Math.cos(a) * r * 0.8;
      let y = cy + Math.sin(a) * r * 0.8;
      for (let i = 0; i < r * 2.4; i++) {
        a += (hash(i >> 1, k, seed) - 0.5) * 1.1;
        x += Math.cos(a);
        y += Math.sin(a);
        const X = Math.round(x);
        const Y = Math.round(y);
        if (o.shell.includes(b.get(X, Y))) b.set(X, Y, tn(o.shell, 0));
      }
    }
  }
}
