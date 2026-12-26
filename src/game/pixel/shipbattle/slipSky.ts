/**
 * What the Ember sees from inside slip nine, for the colony's cutaway (docs/prologue-script.md, step 1): stars, Steadfast
 * low behind them, and in front of both the dock's far wall with its ribs, gallery, stacked hull plates, tower and lamps.
 * Painted in the cutaway's own px as separate layers, so that the lamps can go out one after another and stars can be
 * taken away behind the dock; src/game/opening/OpeningSky.ts stacks and moves them. After the jump there is only the
 * dark (`darkTile`). DOM-free and deterministic; loaded with a dynamic import.
 *
 * World y as in src/game/pixel/ship/cells.ts: the hull's top edge is at 300, the hull ring's windows at 382 to 450.
 */
import { PixelBuffer } from '../buffer';
import {
  AMBER,
  FABRIC,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  SOIL,
  SPACE,
  STAR,
  WARM,
} from '../palette';
import { stencil } from '../ember/marks';
import { DARKER } from '../remap';
import { SPACE_TILE } from '../ship/space';
import { hash } from '../tiles';
import { tn, vnoise } from './sculpt';
import { slipLamp, slipTower, slipTruss } from './slip';

/** The hull's top edge, and the band of the ring's windows (world y). */
export const HULL_EDGE = 300;
export const RING = { y: 378, h: 78 } as const;
/** The dock repeats after this many px; a lamp hangs every LAMP_GAP, the first at LAMP_X. */
export const DOCK = { w: 704, h: 304 } as const;
export const LAMP_GAP = 88;
export const LAMP_X = 44;
/** Where the lamps' heads hang (world y of the lamp picture's top). */
const TRUSS_Y = 168;
const LAMP_Y = TRUSS_Y + 37;

export const STAR_TILE = { w: 512, h: 480 } as const;
/** The darkness that takes the stars: its left edge is ragged, the rest is empty sky. */
export const VEIL = { w: 768, h: 480, edge: 190 } as const;

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => n / 16);
/** The empty sky: every 4 px the same, so a veil laid on a multiple of 4 has no seam. */
const night = (x: number, y: number): number =>
  tn(SPACE, y + (B4[(x & 3) + ((y & 3) << 2)] as number) * 40 < 170 ? 0 : 1);

export function starTile(): PixelBuffer {
  const b = new PixelBuffer(STAR_TILE.w, STAR_TILE.h);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const s = hash(x, y, 41);
      b.px[y * b.w + x] = s < 0.011 ? tn(STAR, s < 0.0016 ? 2 : s < 0.0048 ? 1 : 0) : night(x, y);
    }
  // a few near ones, two px wide, so that their going is seen
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(hash(i, 1, 42) * (b.w - 2));
    const y = Math.floor(hash(i, 2, 42) * (b.h - 2));
    b.rect(x, y, 2, 2, tn(STAR, i % 3 ? 1 : 2));
  }
  return b;
}

/** Sky with nothing in it: opaque right of a ragged edge, with lone patches running ahead of it. */
export function starVeil(): PixelBuffer {
  const b = new PixelBuffer(VEIL.w, VEIL.h);
  for (let y = 0; y < b.h; y++) {
    const edge =
      VEIL.edge - 90 * vnoise(3, y, 62, 45) - 36 * vnoise(9, y, 19, 46) + 0.12 * (y - 200);
    for (let x = 0; x < b.w; x++)
      if (x > edge || (x > edge - 90 && vnoise(x, y, 30, 47) > 0.72))
        b.px[y * b.w + x] = night(x, y);
  }
  return b;
}

/** Steadfast `d` px under its limb: grey-brown country and dull sea at dusk, towns lit, roads strung between them. */
export function steadfastPixel(x: number, d: number, light: number, seed = 0): number {
  const v = Math.sqrt(Math.max(0, d)) * 9;
  const land = vnoise(x + seed, v, 74, 51) * 0.68 + vnoise(x + seed, v, 21, 52) * 0.32;
  const rough = vnoise(x + seed, v, 9, 53);
  const t =
    light * 2.5 + (rough - 0.5) * 0.9 + ((B4[(x & 3) + ((d & 3) << 2)] as number) - 0.5) * 0.7;
  if (land < 0.42) return tn(FABRIC, Math.min(1, t * 0.4));
  // towns: tight knots, and roads as strings of single lamps
  const town = vnoise(x + seed, v * 1.6, 38, 54) * 0.75 + vnoise(x + seed, v * 2.2, 11, 55) * 0.25;
  const q = hash(x, d, 56);
  if (town > 0.7 && q < Math.min(0.42, (town - 0.68) * 4))
    return q < 0.04 ? tn(ORANGE, 4) : tn(LAMP, q < 0.14 ? 2 : 1);
  if (d > 6 && Math.abs(vnoise(x + seed, v, 52, 57) - 0.5) < 0.011 && q < 0.3) return tn(WARM, 4);
  if (land < 0.44) return tn(WARM, Math.max(0, Math.min(2.4, t)));
  if (land > 0.62) return tn(ROCK, Math.min(2.6, t));
  return vnoise(x + seed, v, 33, 58) > 0.5
    ? tn(WARM, Math.min(2, t * 0.8))
    : tn(SOIL, Math.min(2.4, t));
}

/** Steadfast over the hull: a long flat arc. `w` is the colony's width, `h` reaches down to the hull. */
export function steadfastArc(w: number, h = 76): PixelBuffer {
  const b = new PixelBuffer(w, h);
  const r = w * 2.2;
  const cx = w * 0.46;
  for (let x = 0; x < w; x++) {
    const top = Math.round(8 + r - Math.sqrt(Math.max(0, r * r - (x - cx) ** 2)));
    // the last of the day lies on the left
    const day = 1 - x / w;
    for (let y = top; y < h; y++) {
      const d = y - top;
      b.px[y * w + x] =
        d === 0
          ? tn(day > 0.35 ? LAMP : WARM, day > 0.6 ? 2 : day > 0.35 ? 1 : 3)
          : d === 1
            ? tn(WARM, day > 0.35 ? 4 : 2)
            : steadfastPixel(x, d, 0.3 + day * 0.65);
    }
  }
  return b;
}

/** Steadfast in the ring's windows: the same country, its limb nearer the sill. */
export function steadfastBand(w: number): PixelBuffer {
  const b = new PixelBuffer(w, RING.h);
  for (let x = 0; x < w; x++) {
    const top = 46 + Math.round(3 * Math.sin(x / 210));
    for (let y = top; y < RING.h; y++)
      b.px[y * w + x] =
        y === top
          ? tn(LAMP, 1)
          : y === top + 1
            ? tn(WARM, 3)
            : steadfastPixel(x, y - top, 0.62, 400);
  }
  return b;
}

/** A heap of hull plates on a deck whose top is at `y`: slabs with a lit upper edge, grey or in primer. */
function plates(
  b: PixelBuffer,
  x: number,
  y: number,
  w: number,
  n: number,
  lit: boolean,
  s: number,
): void {
  const up = lit ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const h = 5;
    const yy = y - (i + 1) * h;
    const x0 = x + Math.floor(hash(i, s, 61) * 9) + i;
    const ww = w - Math.floor(hash(i, s, 62) * 16) - i;
    const ramp = hash(i, s, 63) < 0.42 ? RUST : ROCK;
    b.rect(x0, yy, ww, h, OUTLINE);
    b.rect(x0 + 1, yy + 1, ww - 2, h - 2, tn(ramp, 1 + up));
    b.hline(x0 + 1, x0 + ww - 2, yy, tn(ramp, 2 + up * 2));
    // blocks between them
    if (i % 2)
      for (const k of [0.2, 0.75]) b.rect(x0 + Math.round(ww * k), yy + h - 1, 6, 1, OUTLINE);
  }
}

/** One plate on its way to the hull, on two chains. */
function slung(b: PixelBuffer, x: number, y0: number, y: number, lit: boolean): void {
  const w = 74;
  const h = 40;
  for (const e of [10, w - 11])
    for (let k = y0; k < y; k++) b.set(x + e, k, tn(HULL, k % 3 ? 4 : 2));
  b.rect(x, y, w, h, OUTLINE);
  b.rect(x + 1, y + 1, w - 2, h - 2, tn(RUST, lit ? 3 : 1));
  b.hline(x + 1, x + w - 2, y + 1, tn(RUST, lit ? 4 : 2));
  b.vline(x + 1, y + 1, y + h - 2, tn(RUST, lit ? 4 : 2));
  b.rect(x + 1, y + h - 5, w - 2, 4, tn(RUST, lit ? 2 : 0));
  for (let i = 6; i < w - 4; i += 10) b.set(x + i, y + 4, tn(RUST, 0));
  stencil(b, '7-C', x + 24, y + 14, tn(IVORY, lit ? 4 : 1), 2);
}

/** The same thing with no lamp near it: a tone down. */
function dimmed(b: PixelBuffer): PixelBuffer {
  for (let i = 0; i < b.px.length; i++) b.px[i] = DARKER[b.px[i] as number] as number;
  return b;
}

/** The dock's upper wall behind the ship, one repeat of it, lit or with the power gone. */
export function dockWall(lit: boolean): PixelBuffer {
  const { w, h } = DOCK;
  const b = new PixelBuffer(w, h);
  const k = lit ? 1 : 0;
  // the ribs of the slip: heavy frames, stars between them
  for (let x = 0; x < w; x += 176) {
    const c = x + 88;
    for (let y = 0; y < h; y++) {
      const flare = y < 90 ? Math.round((90 - y) * 0.5) : 0;
      const x0 = c - 9 - flare;
      const x1 = c + 9 + flare;
      for (let i = x0; i <= x1; i++) {
        const e = i - x0;
        const web = e > 4 && x1 - i > 4;
        b.set(((i % w) + w) % w, y, i === x0 || i === x1 ? OUTLINE : web ? tn(HULL, y % 26 < 2 ? 2 + k : 1) : tn(HULL, e < 3 ? 3 + k : 2 + k)); // prettier-ignore
      }
    }
    // cross bracing to the next rib, thin
    b.line(c + 9, 150, c + 166, 262, tn(HULL, 1 + k));
    b.line(c + 166, 150, c + 9, 262, tn(HULL, 1 + k));
  }
  // the gallery along the wall, with its rail and what the yard has stacked on it
  const g = 276;
  for (let x = 20; x < w; x += 44) b.line(x, g + 6, x + 22, h - 1, tn(HULL, 2 + k));
  b.rect(0, g, w, 7, OUTLINE);
  b.rect(0, g + 1, w, 4, tn(HULL, 2 + k));
  b.hline(0, w - 1, g, tn(HULL, 4 + k));
  for (let x = 0; x < w; x++) if ((x >> 2) % 2) b.set(x, g + 5, tn(HAZARD, lit ? 1 : 0));
  for (let x = 6; x < w; x += 22) b.vline(x, g - 16, g - 1, tn(HAZARD, k));
  b.hline(0, w - 1, g - 16, tn(HAZARD, k));
  plates(b, 112, g, 96, 7, lit, 1);
  plates(b, 216, g, 62, 4, lit, 2);
  plates(b, 330, g, 80, 9, lit, 3);
  plates(b, 470, g, 104, 5, lit, 4);
  slung(b, 14, TRUSS_Y + 38, 222, lit);
  b.blit(lit ? slipTower() : dimmed(slipTower(false)), 584, 146);
  // the gantry, and its lamps
  const truss = lit ? slipTruss() : dimmed(slipTruss());
  for (let x = 0; x < w; x += 176) b.blit(truss, x, TRUSS_Y);
  const lamp = lit ? slipLamp(0) : dimmed(slipLamp(2));
  for (let x = LAMP_X; x < w; x += LAMP_GAP)
    for (let y = 0; y < lamp.h; y++)
      for (let i = 0; i < lamp.w; i++) {
        const c = lamp.px[y * lamp.w + i] as number;
        const X = x - 36 + i;
        if (c) b.set(((X % w) + w) % w, LAMP_Y + y, c);
      }
  return b;
}

/** The dock's lower wall as the ring's windows see it (RING.h tall), one repeat. */
export function dockBand(lit: boolean): PixelBuffer {
  const { w } = DOCK;
  const b = new PixelBuffer(w, RING.h);
  const k = lit ? 1 : 0;
  for (let x = 64; x < w; x += 176) {
    b.rect(x, 0, 13, RING.h, OUTLINE);
    b.rect(x + 1, 0, 11, RING.h, tn(HULL, 1 + k));
    b.rect(x + 1, 0, 3, RING.h, tn(HULL, 3 + k));
    for (let y = 8; y < RING.h; y += 14) b.set(x + 8, y, tn(HULL, 3 + k));
  }
  // a beam with lamps under it, a gallery below
  b.rect(0, 5, w, 7, OUTLINE);
  b.rect(0, 6, w, 5, tn(HULL, 2 + k));
  b.hline(0, w - 1, 6, tn(HULL, 4 + k));
  for (let x = LAMP_X; x < w; x += LAMP_GAP) {
    b.rect(x - 6, 12, 12, 4, OUTLINE);
    b.rect(x - 5, 12, 10, 3, tn(HAZARD, k));
    b.rect(x - 4, 15, 8, 2, lit ? tn(LAMP, 3) : tn(HULL, 1));
    if (lit)
      for (let y = 17; y < 58; y++) {
        const half = 4 + (y - 17) * 0.34;
        const step = y < 34 ? 2 : 4;
        for (let i = -Math.round(half); i <= half; i++)
          if ((i + y * (step === 2 ? 1 : 3) + 400) % step === 0 && (step === 2 || y % 2 === 0))
            b.set(x + i, y, tn(LAMP, 0));
      }
  }
  const g = 60;
  b.rect(0, g, w, 6, OUTLINE);
  b.rect(0, g + 1, w, 4, tn(HULL, 2 + k));
  b.hline(0, w - 1, g, tn(HULL, 4 + k));
  for (let x = 4; x < w; x += 18) b.vline(x, g - 13, g - 1, tn(HAZARD, k));
  b.hline(0, w - 1, g - 13, tn(HAZARD, k));
  for (let x = 12; x < w; x += 36) b.line(x, g + 6, x + 14, RING.h - 1, tn(HULL, 2 + k));
  plates(b, 88, g, 58, 5, lit, 6);
  plates(b, 290, g, 46, 7, lit, 7);
  plates(b, 430, g, 66, 4, lit, 8);
  plates(b, 604, g, 40, 6, lit, 9);
  return b;
}

/** The view from a room's window in the slip: the tile that takes the place of `spaceTile` (same size and horizon). */
export function slipWindowTile(lit: boolean): PixelBuffer {
  const { w, h, horizon } = SPACE_TILE;
  const b = new PixelBuffer(w, h);
  const k = lit ? 1 : 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = hash(x, y, 4);
      let c = s < 0.012 ? tn(STAR, s < 0.003 ? 2 : s < 0.007 ? 1 : 0) : tn(SPACE, 1);
      const d = y - horizon;
      if (d >= 0)
        c = d === 0 ? tn(LAMP, 1) : d === 1 ? tn(WARM, 3) : steadfastPixel(x, d, 0.6, 900);
      b.px[y * w + x] = c;
    }
  for (const x of [22, 150]) {
    b.rect(x, 0, 12, h, OUTLINE);
    b.rect(x + 1, 0, 10, h, tn(HULL, 1 + k));
    b.rect(x + 1, 0, 3, h, tn(HULL, 3 + k));
    for (let y = 6; y < h; y += 12) b.set(x + 7, y, tn(HULL, 3 + k));
  }
  for (const y of [62, 118]) {
    b.rect(0, y, w, 6, OUTLINE);
    b.rect(0, y + 1, w, 4, tn(HULL, 2 + k));
    b.hline(0, w - 1, y, tn(HULL, 4 + k));
  }
  for (let x = 8; x < w; x += 16) b.vline(x, 108, 117, tn(HAZARD, k));
  b.hline(0, w - 1, 108, tn(HAZARD, k));
  for (const x of [60, 92, 188, 220]) {
    b.rect(x - 4, 68, 8, 3, tn(HAZARD, k));
    b.rect(x - 3, 71, 6, 2, lit ? tn(LAMP, 3) : tn(HULL, 1));
    if (lit)
      for (let y = 73; y < 106; y++)
        for (let i = -3 - ((y - 73) >> 2); i <= 3 + ((y - 73) >> 2); i++)
          if ((i + y * 3 + 400) % (y < 86 ? 2 : 4) === 0) b.set(x + i, y, tn(LAMP, 0));
  }
  plates(b, 46, 118, 40, 5, lit, 11);
  plates(b, 176, 118, 52, 3, lit, 12);
  return b;
}

/** Between the stars: nothing, and on the glass a trace of the room's own lamps. */
export function darkWindowTile(): PixelBuffer {
  const { w, h } = SPACE_TILE;
  const b = new PixelBuffer(w, h);
  b.px.fill(tn(SPACE, 0));
  for (const x of [30, 158])
    for (let i = 0; i < 34; i++)
      for (let j = 0; j < 5; j++) if ((i + j) % 3 === 0) b.set(x + i + j * 2, 62 + i, tn(SPACE, 1));
  return b;
}

/** The ship's lamps on her own back, between the stars: pools of light along the hull's edge, and nothing beyond. */
export function hullGlow(w: number, h = 34): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let c = 150; c < w; c += 240)
    for (let y = 0; y < h; y++)
      for (let x = -64; x <= 64; x++) {
        const d = Math.hypot(x / 64, (h - y) / h);
        if (d > 1) continue;
        const v = (1 - d) * 1.6 + ((B4[(x & 3) + ((y & 3) << 2)] as number) - 0.5) * 0.9;
        if (v > 0.55) b.set(c + x, y, v > 1.25 ? tn(WARM, 0) : tn(SPACE, 2));
      }
  // the lamps themselves, on short stalks
  for (let c = 150; c < w; c += 240) {
    b.vline(c, h - 7, h - 1, tn(HULL, 4));
    b.rect(c - 2, h - 9, 5, 3, OUTLINE);
    b.rect(c - 1, h - 8, 3, 2, tn(LAMP, 3));
    b.set(c, h - 6, tn(AMBER, 2));
  }
  return b;
}
