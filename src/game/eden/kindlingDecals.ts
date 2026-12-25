/**
 * The Kindling wreck marker and the beacon fix for the war table's 2D sources (the placeholder and the 3D bake's flat
 * jobs): both draw the P7 pixel art (src/game/pixel/ember/kindling.ts) scaled up by whole art px, so every art source
 * shows the same marker. A context with an identity transform, `s` px per nominal px, the whole frame drawn.
 */
import type { PixelBuffer } from '../pixel/buffer';
import { kindlingBeaconFix, kindlingWreckMarker } from '../pixel/ember/kindling';
import { ART } from '../pixel/eden/inks';
import { rgba } from '../pixel/palette';

type Ctx = CanvasRenderingContext2D;

function paintBuffer(g: Ctx, s: number, b: PixelBuffer): void {
  const k = ART * s;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      if (!c) continue;
      const [r, gg, bb, a] = rgba(c);
      g.fillStyle = `rgba(${r},${gg},${bb},${a / 255})`;
      g.fillRect(x * k, y * k, k, k);
    }
}

/** MODEL. Kindling `n`'s located wreck, beacon pulse frame `pulse`. */
export function paintKindlingWreck(g: Ctx, s: number, n: number, pulse: number): void {
  paintBuffer(g, s, kindlingWreckMarker(n, pulse));
}

/** DECAL. A heard beacon's fix. */
export function paintKindlingFix(g: Ctx, s: number): void {
  paintBuffer(g, s, kindlingBeaconFix());
}
