/**
 * What lies round the Ember in slip nine, for the colony's view of her (docs/prologue-script.md, step 1): Steadfast low
 * behind her, and between them the dock: its far wall with gallery, stacked hull plates, tower and lamps, its ribs
 * going on over and under her, the arms that hold her. Painted as separate layers, so that the lamps can go out one after
 * another and stars can be taken away behind the dock; src/game/opening/OpeningSky.ts stacks and moves them. After the
 * jump there is only the dark (`darkWindowTile`). DOM-free and deterministic; loaded with a dynamic import.
 *
 * The far wall is painted from its own top; the hull ring's windows are at world y 382 to 450.
 */
import { PixelBuffer } from '../buffer';
import {
  AMBER,
  FABRIC,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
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
import { LIMB_TOP } from '../ship/sky';
import { SPACE_TILE } from '../ship/space';
import { hash } from '../tiles';
import { tn, vnoise } from './sculpt';
import { slipLamp, slipTower, slipTruss } from './slip';

/** The band of the ring's windows (world y). */
export const RING = { y: 378, h: 78 } as const;
/** The dock repeats after this many px; a lamp hangs every LAMP_GAP, the first at LAMP_X. */
export const DOCK = { w: 704, h: 304 } as const;
export const LAMP_GAP = 88;
export const LAMP_X = 44;
/** Where the lamps' heads hang (world y of the lamp picture's top). */
const TRUSS_Y = 168;
const LAMP_Y = TRUSS_Y + 37;

/** The darkness that takes the stars: its left edge, this deep, is ragged; the rest is empty sky. */
export const VEIL_EDGE = 190;

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => n / 16);

/** Sky with nothing in it: opaque right of a ragged edge, with lone patches running ahead of it. */
export function starVeil(w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < b.h; y++) {
    const edge =
      VEIL_EDGE - 90 * vnoise(3, y, 62, 45) - 36 * vnoise(9, y, 19, 46) + 0.05 * (y - h / 2);
    for (let x = 0; x < b.w; x++)
      if (x > edge || (x > edge - 90 && vnoise(x, y, 30, 47) > 0.72))
        b.px[y * b.w + x] = tn(SPACE, 0);
  }
  return b;
}

/** Steadfast `d` px under its limb: grey-brown country and dull sea at dusk, towns lit, roads strung between them. */
export function steadfastPixel(x: number, d: number, light: number, seed = 0): number {
  // pressed flat at the limb, looked down on further in
  const v = d < 20 ? Math.sqrt(Math.max(0, d)) * 9 : 20 + d;
  const land = vnoise(x + seed, v, 90, 51) * 0.68 + vnoise(x + seed, v, 21, 52) * 0.32;
  const rough = vnoise(x + seed, v, 9, 53);
  const t =
    light * 2.5 + (rough - 0.5) * 0.9 + ((B4[(x & 3) + ((d & 3) << 2)] as number) - 0.5) * 0.7;
  if (land < 0.42) return tn(FABRIC, Math.min(1, t * 0.4));
  // towns: tight knots, and roads as strings of single lamps
  const town = vnoise(x + seed, v * 1.6, 38, 54) * 0.75 + vnoise(x + seed, v * 2.2, 11, 55) * 0.25;
  const q = hash(x, d, 56);
  if (town > 0.73 && q < Math.min(0.36, (town - 0.71) * 4))
    return q < 0.04 ? tn(ORANGE, 4) : tn(LAMP, q < 0.14 ? 2 : 1);
  if (d > 6 && Math.abs(vnoise(x + seed, v, 52, 57) - 0.5) < 0.011 && q < 0.3) return tn(WARM, 4);
  if (land < 0.44) return tn(WARM, Math.max(0, Math.min(2.4, t)));
  if (land > 0.62) return tn(ROCK, Math.min(2.6, t));
  return vnoise(x + seed, v, 33, 58) > 0.5
    ? tn(WARM, Math.min(2, t * 0.8))
    : tn(SOIL, Math.min(2.4, t));
}

/** Steadfast behind her: a cap for the whole screen, as `edenCap` is (../ship/sky.ts), the last of the day on its left. */
export function* steadfastCap(w: number, h: number): Generator<void, PixelBuffer> {
  const b = new PixelBuffer(w, h);
  const cx = w * 0.42;
  const r = Math.max(w * 1.5, h * 1.7);
  const cy = LIMB_TOP + r;
  for (let y = LIMB_TOP; y < h; y++) {
    const half = Math.sqrt(Math.max(0, r * r - (cy - y) ** 2));
    for (
      let x = Math.max(0, Math.ceil(cx - half));
      x <= Math.min(w - 1, Math.floor(cx + half));
      x++
    ) {
      const d = Math.floor(r - Math.hypot(x - cx, y - cy));
      const day = 1 - x / w;
      b.px[y * w + x] =
        d < 1
          ? tn(day > 0.35 ? LAMP : WARM, day > 0.6 ? 2 : day > 0.35 ? 1 : 3)
          : d < 2
            ? tn(WARM, day > 0.35 ? 4 : 2)
            : steadfastPixel(x, d, Math.max(0.04, 0.12 + day * 0.72 - d / (h * 0.7)));
    }
    if (y % 12 === 0) yield;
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
export function plates(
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

/**
 * What stands about in the dock once each, or never twice alike: the repeating walls carry nothing that the eye could
 * count (one tower with the slip's number, not five). `x` in the world, `y` from the far wall's top.
 */
export interface Prop {
  id: string;
  x: number;
  y: number;
  paint: (lit: boolean) => PixelBuffer;
}
const GALLERY = 276;
/** A cable drum on its stand, `r` px. */
export function drum(r: number, lit: boolean): PixelBuffer {
  const b = new PixelBuffer(r * 2 + 6, r * 2 + 4);
  const k = lit ? 1 : 0;
  const c = r + 2;
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 0.3) continue;
      const rim = d > r - 3;
      b.set(c + x, c + y - 1, d > r - 0.8 ? OUTLINE : rim ? tn(HAZARD, x + y < 0 ? 1 + k : k) : d < 4 ? tn(HULL, 1) : tn(RUST, (Math.round(d) % 3 ? 1 : 2) + (x + y < 0 ? k : 0))); // prettier-ignore
    }
  b.rect(c - r + 2, r * 2 - 1, r * 2 - 3, 4, OUTLINE);
  b.rect(c - r + 3, r * 2, r * 2 - 5, 2, tn(HULL, 2 + k));
  return b;
}
/** The dock foreman's cabin, hung from the gantry: a lit pane or two, a ladder down to the gallery. */
function cabin(lit: boolean): PixelBuffer {
  const b = new PixelBuffer(96, 108);
  const k = lit ? 1 : 0;
  b.rect(0, 6, 96, 48, OUTLINE);
  b.rect(1, 7, 94, 46, tn(OLIVE, 1 + k));
  b.rect(1, 7, 94, 4, tn(OLIVE, 3 + k));
  b.rect(1, 47, 94, 6, tn(OLIVE, 1));
  for (const [i, x] of [8, 30, 52].entries()) {
    b.rect(x, 17, 19, 18, OUTLINE);
    b.rect(x + 1, 18, 17, 16, lit ? tn(LAMP, i === 1 ? 1 : 2) : tn(HULL, 0));
    b.rect(x + 1, 28, 17, 6, lit ? tn(WARM, 3) : tn(HULL, 0));
  }
  // somebody is in
  if (lit) b.rect(38, 23, 5, 11, tn(HULL, 1));
  b.rect(76, 17, 13, 36, OUTLINE);
  b.rect(77, 18, 11, 34, tn(HULL, 2 + k));
  for (let x = 0; x < 96; x += 8) b.rect(x, 53, 4, 2, tn(HAZARD, 1 + k));
  for (const x of [10, 84]) b.rect(x, 0, 3, 6, tn(HULL, 3 + k));
  for (const x of [78, 86]) b.vline(x, 55, 107, tn(HAZARD, k));
  for (let y = 58; y < 108; y += 5) b.hline(78, 86, y, tn(HAZARD, 1 + k));
  return b;
}
const stack =
  (w: number, n: number, seed: number) =>
  (lit: boolean): PixelBuffer => {
    const b = new PixelBuffer(w + 14, n * 5);
    plates(b, 0, n * 5, w, n, lit, seed);
    return b;
  };
const hoist =
  (long: number) =>
  (lit: boolean): PixelBuffer => {
    // prettier-ignore
    const b = new PixelBuffer(76, long + 42);
    slung(b, 0, 0, long, lit);
    return b;
  };
/** A frame's number on its column. */
const mark =
  (n: number) =>
  (lit: boolean): PixelBuffer => {
    // prettier-ignore
    const b = new PixelBuffer(30, 16);
    b.rect(0, 0, 30, 16, OUTLINE);
    b.rect(1, 1, 28, 14, tn(HAZARD, lit ? 1 : 0));
    stencil(b, String(n).padStart(2, '0'), 8, 3, lit ? tn(IVORY, 4) : OUTLINE, 2);
    return b;
  };
const heap = (x: number, w: number, n: number, seed: number): Prop => ({ id: `heap.${x}`, x, y: GALLERY - n * 5, paint: stack(w, n, seed) }); // prettier-ignore
const reel = (x: number, r: number): Prop => ({ id: `drum.${x}`, x, y: GALLERY - r * 2 - 3, paint: (lit) => drum(r, lit) }); // prettier-ignore
export const DOCK_PROPS: readonly Prop[] = [
  { id: 'tower', x: 2130, y: 146, paint: (lit) => (lit ? slipTower() : dimmed(slipTower(false))) },
  { id: 'cabin', x: -560, y: TRUSS_Y + 26, paint: cabin },
  { id: 'hoist.a', x: 330, y: TRUSS_Y + 38, paint: hoist(8) },
  { id: 'hoist.b', x: 3060, y: TRUSS_Y + 38, paint: hoist(30) },
  heap(-1720, 96, 7, 1),
  heap(-1330, 62, 4, 2),
  heap(-820, 104, 5, 4),
  heap(-270, 80, 9, 3),
  heap(-160, 58, 3, 12),
  heap(1690, 88, 6, 14),
  heap(1810, 52, 9, 15),
  heap(2420, 110, 4, 16),
  heap(2790, 70, 8, 17),
  heap(3290, 92, 3, 18),
  heap(3890, 100, 10, 19),
  heap(4010, 60, 5, 20),
  heap(4470, 84, 6, 21),
  heap(5010, 96, 8, 22),
  reel(-1080, 17),
  reel(-1036, 13),
  reel(1950, 15),
  reel(2670, 19),
  reel(3680, 14),
  reel(3716, 18),
  reel(4760, 16),
  // the frames' numbers, on the columns
  ...Array.from({ length: 15 }, (_, i) => ({
    id: `mark.${i}`,
    x: 440 - 15 + (i - 3) * DOCK.w,
    y: 96,
    paint: mark(i + 1),
  })),
];

/** The dock's upper wall behind the ship, one repeat of it, lit or with the power gone. */
export function dockWall(lit: boolean): PixelBuffer {
  const { w, h } = DOCK;
  const b = new PixelBuffer(w, h);
  const k = lit ? 1 : 0;
  // the ribs of the slip: heavy frames, stars between them
  for (let x = 0; x < w; x += 176) {
    const c = x + 88;
    for (let y = 0; y < h; y++) {
      const x0 = c - 9;
      const x1 = c + 9;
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
  column(b, k);
  // the gallery along the wall, with its rail and what the yard has stacked on it
  const g = GALLERY;
  for (let x = 20; x < w; x += 44) b.line(x, g + 6, x + 22, h - 1, tn(HULL, 2 + k));
  b.rect(0, g, w, 7, OUTLINE);
  b.rect(0, g + 1, w, 4, tn(HULL, 2 + k));
  b.hline(0, w - 1, g, tn(HULL, 4 + k));
  for (let x = 0; x < w; x++) if ((x >> 2) % 2) b.set(x, g + 5, tn(HAZARD, lit ? 1 : 0));
  for (let x = 6; x < w; x += 22) b.vline(x, g - 16, g - 1, tn(HAZARD, k));
  b.hline(0, w - 1, g - 16, tn(HAZARD, k));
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

/** One of the slip's great columns, a repeat apart: they carry the dock when all of it is seen small. */
function column(b: PixelBuffer, k: number): void {
  const c = 440;
  b.rect(c - 27, 0, 54, b.h, OUTLINE);
  b.rect(c - 26, 0, 52, b.h, tn(HULL, 1 + k));
  b.rect(c - 26, 0, 9, b.h, tn(HULL, 3 + k));
  b.rect(c - 16, 0, 2, b.h, tn(HULL, 0));
  b.rect(c + 15, 0, 2, b.h, tn(HULL, 0));
  b.rect(c + 17, 0, 9, b.h, tn(HULL, 2));
  for (let y = 24; y < b.h; y += 60) {
    b.rect(c - 12, y, 24, 34, tn(HULL, 0));
    b.rect(c - 12, y, 24, 2, tn(HULL, 2 + k));
  }
}

/** The deck she stands over, and turned the gantry's top: keel blocks on a floor with lamps along its edge. */
export const DECK = { h: 132, floor: 48 } as const;
export function dockDeck(lit: boolean, blocks: boolean): PixelBuffer {
  const { w } = DOCK;
  const { h, floor } = DECK;
  const b = new PixelBuffer(w, h);
  const k = lit ? 1 : 0;
  if (blocks)
    for (let x = 0; x < w; x += 176) {
      const c = x + 176;
      for (let i = 0; i < 3; i++) {
        const half = 30 - i * 7;
        b.rect(c - half, floor - 16 * (i + 1), half * 2, 16, OUTLINE);
        b.rect(c - half + 1, floor - 16 * (i + 1) + 1, half * 2 - 2, 14, tn(HULL, 1 + k));
        b.rect(c - half + 1, floor - 16 * (i + 1) + 1, half * 2 - 2, 3, tn(HULL, 3 + k));
      }
    }
  b.rect(0, floor, w, h - floor, OUTLINE);
  b.rect(0, floor + 1, w, 22, tn(HULL, 2 + k));
  b.rect(0, floor + 1, w, 4, tn(HULL, 4 + k));
  for (let x = 0; x < w; x++)
    if (((x + 4) >> 3) % 2) b.rect(x, floor + 14, 1, 6, tn(HAZARD, lit ? 2 : 0));
  b.rect(0, floor + 24, w, 46, tn(HULL, 1));
  for (let x = 0; x < w; x += 88) {
    b.line(x, floor + 26, x + 44, floor + 68, tn(HULL, 2 + k));
    b.line(x + 1, floor + 26, x + 45, floor + 68, tn(HULL, 2 + k));
    b.line(x + 44, floor + 68, x + 87, floor + 26, tn(HULL, 2 + k));
    b.rect(x + 34, floor + 34, 20, 9, lit ? tn(LAMP, 3) : tn(HULL, 0));
  }
  b.rect(0, floor + 70, w, 12, tn(HULL, 2 + k));
  b.rect(0, floor + 70, w, 3, tn(HULL, 3 + k));
  return b;
}

/** The dock over and under the far wall: its ribs going on, tied by beams, a walk with lamps now and then. One repeat. */
export function dockRibs(lit: boolean): PixelBuffer {
  const { w, h } = DOCK;
  const b = new PixelBuffer(w, h);
  const k = lit ? 1 : 0;
  for (let x = 0; x < w; x += 176) {
    const c = x + 88;
    b.line(c + 9, 20, c + 166, 140, tn(HULL, k));
    b.line(c + 166, 20, c + 9, 140, tn(HULL, k));
    b.rect(c - 9, 0, 19, h, OUTLINE);
    b.rect(c - 8, 0, 17, h, tn(HULL, 1));
    b.rect(c - 8, 0, 4, h, tn(HULL, 3 + k));
    b.rect(c + 6, 0, 3, h, tn(HULL, 2 + k));
    for (let y = 8; y < h; y += 26) b.rect(c - 4, y, 10, 2, tn(HULL, 2 + k));
  }
  column(b, k);
  // the beam that ties them, and under it the walk
  b.rect(0, 150, w, 16, OUTLINE);
  b.rect(0, 151, w, 14, tn(HULL, 1 + k));
  b.rect(0, 151, w, 3, tn(HULL, 3 + k));
  for (let x = 10; x < w; x += 22) b.rect(x, 157, 9, 5, tn(HULL, 0));
  for (let x = LAMP_X; x < w; x += LAMP_GAP * 2) {
    b.rect(x - 7, 166, 14, 4, OUTLINE);
    b.rect(x - 6, 166, 12, 3, tn(HAZARD, k));
    b.rect(x - 5, 169, 10, 2, lit ? tn(LAMP, 3) : tn(HULL, 1));
    if (lit)
      for (let y = 171; y < 224; y++) {
        const half = 5 + (y - 171) * 0.34;
        for (let i = -Math.round(half); i <= half; i++)
          if ((i + y * 3 + 400) % (y < 190 ? 2 : 4) === 0) b.set(x + i, y, tn(LAMP, 0));
      }
  }
  return b;
}

/** An arm of the dock, one repeat of its lattice: it comes down from over her and ends in a clamp (slip.ts `slipClamp`). */
export const ARM = { w: 34, h: 40 } as const;
export function dockArm(): PixelBuffer {
  const { w, h } = ARM;
  const b = new PixelBuffer(w, h);
  b.line(6, 0, w - 7, h - 1, tn(HULL, 3));
  b.line(w - 7, 0, 6, h - 1, tn(HULL, 3));
  for (const x of [0, w - 8]) {
    b.rect(x, 0, 8, h, OUTLINE);
    b.rect(x + 1, 0, 6, h, tn(HULL, 3));
    b.rect(x + 1, 0, 2, h, tn(HULL, 5));
  }
  b.rect(7, 0, w - 14, 4, tn(HAZARD, 1));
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

/** One of the ship's lamps on her own back, between the stars: a pool of light over the hull's edge, and nothing beyond. */
export const GLOW = { w: 130, h: 34 } as const;
export function hullGlow(): PixelBuffer {
  const { w, h } = GLOW;
  const b = new PixelBuffer(w, h);
  const c = w >> 1;
  for (let y = 0; y < h; y++)
    for (let x = -64; x <= 64; x++) {
      const d = Math.hypot(x / 64, (h - y) / h);
      if (d > 1) continue;
      const v = (1 - d) * 1.6 + ((B4[(x & 3) + ((y & 3) << 2)] as number) - 0.5) * 0.9;
      if (v > 0.55) b.set(c + x, y, v > 1.25 ? tn(WARM, 0) : tn(SPACE, 2));
    }
  // the lamp itself, on a short stalk
  b.vline(c, h - 7, h - 1, tn(HULL, 4));
  b.rect(c - 2, h - 9, 5, 3, OUTLINE);
  b.rect(c - 1, h - 8, 3, 2, tn(LAMP, 3));
  b.set(c, h - 6, tn(AMBER, 2));
  return b;
}
