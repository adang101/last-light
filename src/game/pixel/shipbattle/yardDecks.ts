/**
 * The Ember's lower decks while she is still in the slip: frames up, no plate on them, the yard's things standing where
 * rooms will be. Whatever is behind her shows between the frames (the pictures are open there). `lit`: under the yard's
 * work lamps; else the power is gone and only the red ones burn. Nothing in them is burned or broken: what a sealed deck
 * looks like after she has been hit is `rockCell` (../ship/cells.ts).
 */
import { SHIP_DECKS } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  DECK,
  FLASH,
  HAZARD,
  HULL,
  LAMP,
  OLIVE,
  ORANGE,
  OUTLINE,
  RUST,
  SHADOW,
  SUIT,
  type Ramp,
} from '../palette';
import { CELL_H, CELL_W, fillPoly, tn } from '../ship/box';
import { LIFT_W } from '../ship/cells';
import { hash } from '../tiles';
import { drum, plates } from './slipSky';

/** What stands on a deck: a drum of cable, plate and a welder's screen, a trestle and a plate on its chains, a ladder. */
const LOADS = 4;
/** Each load on a deck that has some of its plate, and on one with none. */
export const YARD_CELLS = LOADS * 2;
/** Her two lowest decks have no plate at all. */
export const isBareDeck = (layer: number): boolean => layer >= SHIP_DECKS - 2;
/** Which picture a sealed cell of hers has in the slip. */
export function yardVariant(layer: number, col: number): number {
  // never the same load twice running, along a deck or down the ship
  return ((col * 3 + layer * 2 + (col >> 2) + LOADS) % LOADS) + (isBareDeck(layer) ? LOADS : 0);
}

/** The room box's lines, in a cell. */
const [L, R, T, B] = [12, CELL_W - 13, 0, CELL_H - 4];
const [BL, BR, BT, BB] = [38, CELL_W - 39, 18, 106];

/** An upright of her frame: a girder seen from the front, a hole through its web every so often. */
function upright(
  b: PixelBuffer,
  x: number,
  y0: number,
  y1: number,
  w: number,
  k: number,
  ramp: Ramp = HULL,
): void {
  // prettier-ignore
  b.rect(x - 1, y0, w + 2, y1 - y0, OUTLINE);
  b.rect(x, y0, w, y1 - y0, tn(ramp, 1 + k));
  b.vline(x, y0, y1 - 1, tn(ramp, Math.min(3 + k, ramp.length - 1)));
  if (w < 5) return;
  b.vline(x + w - 1, y0, y1 - 1, tn(ramp, k));
  for (let y = y0 + 7; y < y1 - 6; y += 14) b.rect(x + 2, y, w - 4, 6, OUTLINE);
}
function beam(b: PixelBuffer, x0: number, x1: number, y: number, h: number, k: number): void {
  b.rect(x0, y - 1, x1 - x0, h + 2, OUTLINE);
  b.rect(x0, y, x1 - x0, h, tn(HULL, 1 + k));
  b.hline(x0, x1 - 1, y, tn(HULL, 3 + k));
}

/** A lamp's light on what is already there: hard bands, thinner outward. It does not light empty space. */
function spill(
  b: PixelBuffer,
  cx: number,
  cy: number,
  r: number,
  inner: number,
  outer: number,
): void {
  // prettier-ignore
  for (let y = Math.max(0, cy - r); y <= Math.min(b.h - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(b.w - 1, cx + r); x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.2);
      const was = b.get(x, y);
      if (d > r || was === 0 || was === OUTLINE) continue;
      if (d < r * 0.45 ? (x + y) % 2 === 0 && y % 2 === 0 : y % 2 === 0 && (x + y) % 4 === 0) b.set(x, y, d < r * 0.45 ? inner : outer); // prettier-ignore
    }
}

/** The glow round a lamp itself, hard banded, on the frames and before the dark between them: it is seen from far off. */
function halo(
  b: PixelBuffer,
  cx: number,
  cy: number,
  r: number,
  inner: number,
  outer: number,
): void {
  // prettier-ignore
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y * 1.25);
      if (d > r || (d > r * 0.6 && (cx + x + cy + y) % 2)) continue;
      b.set(cx + x, cy + y, d > r * 0.5 ? outer : inner);
    }
}

/** What is outside is a long way back: it lies in the deck's own shadow, so that the frames and the lamps come first. */
function shade(b: PixelBuffer): PixelBuffer {
  for (let i = 0; i < b.px.length; i++) if (b.px[i] === 0) b.px[i] = SHADOW;
  return b;
}

/** A caged bulb on its cable; with the power gone, dead. */
function bulb(b: PixelBuffer, x: number, y: number, lit: boolean): void {
  if (lit) halo(b, x, y + 3, 7, tn(LAMP, 0), tn(LAMP, 0));
  b.vline(x, y - 4, y - 1, OUTLINE);
  b.rect(x - 2, y, 5, 6, OUTLINE);
  b.rect(x - 1, y, 3, 5, lit ? tn(LAMP, 2) : tn(HULL, 3));
  if (lit) b.rect(x, y + 1, 1, 3, tn(LAMP, 3));
}

/** The emergency lamp over a frame: it burns only when nothing else does. */
function alarm(b: PixelBuffer, x: number, y: number, on: boolean, strong = true): void {
  if (on) halo(b, x, y + 1, strong ? 15 : 9, tn(ALERT, 1), tn(ALERT, 0));
  b.rect(x - 4, y - 1, 9, 6, OUTLINE);
  b.rect(x - 3, y, 7, 4, on ? tn(ALERT, 1) : tn(HULL, 2));
  if (on) b.rect(x - 2, y + 1, 4, 2, tn(ALERT, 2));
}

/** A lamp on three legs, turned on the work to its right. */
function standLamp(b: PixelBuffer, x: number, floor: number, lit: boolean): void {
  const k = lit ? 1 : 0;
  b.line(x, floor - 34, x - 7, floor, OUTLINE);
  b.line(x, floor - 34, x + 7, floor, OUTLINE);
  b.line(x + 1, floor - 34, x + 6, floor - 1, tn(HAZARD, k));
  b.vline(x, floor - 40, floor - 4, tn(HAZARD, k));
  b.rect(x - 6, floor - 52, 14, 13, OUTLINE);
  b.rect(x - 5, floor - 51, 12, 11, tn(HAZARD, k));
  b.rect(x - 2, floor - 49, 8, 7, lit ? tn(LAMP, 2) : tn(HULL, 1));
  if (lit) b.rect(x, floor - 48, 5, 5, tn(LAMP, 3));
}

/** A welder's screen: a curtain on a frame. With somebody behind it, the arc shows round its edge. */
function screen(b: PixelBuffer, x: number, floor: number, lit: boolean): void {
  const [w, h] = [36, 46];
  const y = floor - h;
  if (lit) {
    b.rect(x + w - 3, y + 14, 8, 18, tn(FLASH, 1));
    b.rect(x + w - 2, y + 18, 5, 9, tn(FLASH, 3));
    for (const [i, j] of [
      [8, 11],
      [11, 17],
      [9, 34],
      [13, 28],
      [6, 39],
    ] as const)
      // prettier-ignore
      b.set(x + w - 2 + i, y + j, tn(FLASH, 2));
  }
  b.rect(x, y, w, h - 5, OUTLINE);
  for (let i = 1; i < w - 1; i++) {
    const fold = i % 7;
    b.vline(x + i, y + 3, y + h - 8, tn(ORANGE, (fold < 2 ? 2 : fold < 5 ? 1 : 0) + (lit && i > w - 13 ? 1 : 0))); // prettier-ignore
  }
  b.rect(x - 1, y, w + 2, 3, tn(HULL, lit ? 5 : 3));
  for (const e of [x, x + w - 2]) b.rect(e, y, 2, h, tn(HULL, lit ? 4 : 2));
  for (const e of [x - 3, x + w - 5]) b.rect(e, floor - 1, 8, 2, OUTLINE);
}

/** Two trestles with planks over them, and what a fitter left there. */
function trestle(b: PixelBuffer, x: number, floor: number, k: number): void {
  for (const e of [x + 6, x + 44]) {
    b.line(e, floor - 21, e - 5, floor, tn(HAZARD, k));
    b.line(e + 1, floor - 21, e + 6, floor, tn(HAZARD, k));
    b.hline(e - 3, e + 4, floor - 8, tn(HAZARD, 0));
  }
  b.rect(x, floor - 25, 54, 5, OUTLINE);
  b.rect(x + 1, floor - 24, 52, 3, tn(RUST, 2 + k));
  b.hline(x + 1, x + 52, floor - 24, tn(RUST, 3 + k));
  b.rect(x + 9, floor - 33, 15, 8, OUTLINE);
  b.rect(x + 10, floor - 32, 13, 7, tn(ORANGE, 1 + k));
  b.hline(x + 10, x + 22, floor - 32, tn(ORANGE, 2 + k));
  b.rect(x + 34, floor - 29, 11, 4, tn(SUIT, 2));
}

/** A plate for the back of this very bay, on its chains, still in primer. */
function hanging(b: PixelBuffer, x: number, y: number, w: number, h: number, k: number): void {
  for (const e of [x + 5, x + w - 6])
    for (let i = 6; i < y; i++) b.set(e, i, tn(HULL, i % 3 ? 4 : 2));
  b.rect(x, y, w, h, OUTLINE);
  b.rect(x + 1, y + 1, w - 2, h - 2, tn(RUST, 2 + k));
  b.hline(x + 1, x + w - 2, y + 1, tn(RUST, 3 + k));
  b.vline(x + 1, y + 1, y + h - 2, tn(RUST, 3 + k));
  b.rect(x + 1, y + h - 4, w - 2, 3, tn(RUST, 1 + k));
}

export function yardCell(v: number, lit: boolean): PixelBuffer {
  const b = new PixelBuffer(CELL_W, CELL_H);
  const k = lit ? 1 : 0;
  const bare = v >= LOADS;
  const load = v % LOADS;
  const mid = (BL + BR) >> 1;

  // the back: ribs with nothing between them, or plate as far as the yard has come
  const ribs = [BL, BL + 33, BL + 66, BR - 5];
  if (!bare)
    for (const [i, shut] of [
      load === 0 || load === 2,
      load === 2,
      load === 1 || load === 3,
    ].entries()) {
      if (!shut) continue;
      const [x0, x1] = [ribs[i]! + 5, ribs[i + 1]!];
      const top = i === 0 && load === 0 ? BT + 40 : BT;
      const primer = hash(i, v, 71) < 0.5;
      b.rect(x0, top, x1 - x0, BB - top, tn(primer ? RUST : HULL, 1 + k));
      b.hline(x0, x1 - 1, top, tn(primer ? RUST : HULL, 3 + k));
      for (let y = top + 22; y < BB; y += 24) b.hline(x0, x1 - 1, y, tn(primer ? RUST : HULL, k));
    }
  beam(b, BL, BR, BT, 4, k);
  beam(b, BL, BR, BT + 41, 3, k);
  beam(b, BL, BR, BB - 4, 4, k);
  if (bare) {
    const at = [1, 0, 2, 1][load]!;
    b.line(ribs[at]! + 5, BB - 5, ribs[at + 1]! - 1, BT + 45, tn(HULL, 2 + k));
    b.line(ribs[at]! + 5, BT + 45, ribs[at + 1]! - 1, BB - 5, tn(HULL, 2 + k));
  }
  for (const x of ribs) upright(b, x, BT, BB, 5, k + 1);
  // a rail along the open side, so that nobody steps out
  if (bare || load !== 2) {
    b.hline(BL, BR, BB - 24, tn(HAZARD, k));
    b.hline(BL, BR, BB - 14, tn(HAZARD, 0));
  }

  // the sides, in depth: two bare ribs and their stringers
  for (const s of [0, 1]) {
    const X = (z: number): number => Math.round(s ? BR + (R - BR) * z : BL - (BL - L) * z);
    const top = (z: number): number => Math.round(BT * (1 - z));
    const foot = (z: number): number => Math.round(BB + (B - BB) * z);
    for (const q of [0.3, 0.62]) {
      const y = (z: number): number => Math.round(top(z) + (foot(z) - top(z)) * q);
      b.line(X(0), y(0), X(1), y(1), tn(HULL, 3 + k));
      b.line(X(0), y(0) + 1, X(1), y(1) + 1, tn(HULL, 1 + k));
    }
    upright(b, X(0.45) - 2, top(0.45), foot(0.45), 4, k);
  }

  // overhead: the beams the deck above rests on, and the yard's cable along them
  for (const z of [0.4, 0.8]) {
    const x0 = Math.round(BL - (BL - L) * z);
    beam(b, x0, CELL_W - 1 - x0, Math.round(BT * (1 - z)), 3, k);
  }
  for (const x of [BL, mid, BR])
    b.line(x, BT, mid + Math.round((x - mid) * 1.5), T, tn(HULL, 2 + k));

  // the deck: planks over its joists, a few not down yet
  fillPoly(b, [[BL, BB], [BR + 1, BB], [R + 1, B], [L, B]], tn(DECK, 1 + k)); // prettier-ignore
  for (const [i, y] of [BB, BB + 6, BB + 13, BB + 20].entries()) {
    const out = Math.round(((y - BB) / (B - BB)) * (BL - L));
    b.hline(BL - out, BR + out, y, i ? tn(DECK, k) : tn(DECK, 3 + k));
    for (let n = 0; n < 5; n++) {
      const x = BL - out + 9 + Math.floor(hash(n, i + v * 5, 72) * (BR - BL + out * 2 - 20));
      b.vline(x, y + 1, y + 5, tn(DECK, k));
    }
  }
  const hole = [96, 44, 62, 104][load]!;
  b.rect(hole, BB + 14, 24, 6, bare ? 0 : OUTLINE);
  b.hline(hole, hole + 23, BB + 14, OUTLINE);
  b.vline(hole + 11, BB + 14, BB + 19, tn(HULL, 2 + k));

  // what the yard has standing here
  const floor = BB + 12;
  if (load === 0) {
    standLamp(b, 48, floor + 4, lit);
    const [big, small] = [drum(17, lit), drum(12, lit)];
    b.blit(small, 118, floor - small.h);
    b.blit(big, 84, floor + 4 - big.h);
    b.line(82, floor + 3, 62, floor + 8, OUTLINE);
    b.line(82, floor + 2, 62, floor + 7, tn(AMBER, 0));
  } else if (load === 1) {
    plates(b, 30, floor + 5, 58, 6, lit, 31 + v);
    screen(b, 98, floor + 4, lit);
  } else if (load === 3) {
    // a ladder to the deck above, and a coil of hose somebody will trip over
    for (const e of [58, 70]) b.rect(e, 0, 2, floor, tn(HAZARD, k));
    for (let y = 5; y < floor - 2; y += 7) b.hline(60, 69, y, tn(HAZARD, k));
    for (const [r, c] of [
      [11, 0],
      [9, 2 + k],
      [6, 1],
      [4, 2 + k],
    ] as const)
      // prettier-ignore
      for (let x = -r; x <= r; x++)
        for (let y = -r; y <= r; y++)
          if (Math.hypot(x, y * 2.4) <= r) b.set(112 + x, floor + y, c ? tn(ORANGE, c - 1) : OUTLINE);
  } else {
    hanging(b, 100, 34, 34, 30, k);
    trestle(b, 34, floor + 5, k);
    plates(b, 104, floor + 5, 40, 3, lit, 40 + v);
  }

  // the frame this cell ends with: girders where the bulkheads will be
  b.rect(0, 0, CELL_W, 4, OUTLINE);
  b.rect(0, 0, CELL_W, 3, tn(HULL, 1 + k));
  for (const x of [3, CELL_W - 10]) upright(b, x, 0, CELL_H - 4, 7, k + 1);
  b.rect(0, CELL_H - 5, CELL_W, 5, OUTLINE);
  b.rect(0, CELL_H - 4, CELL_W, 3, tn(HULL, 2 + k));
  b.hline(0, CELL_W - 1, CELL_H - 5, tn(OLIVE, 2 + k));

  // the yard's lamps on their cable, and the red one for when they fail
  let px = 10;
  for (const x of [46, 88, 130, 166]) {
    for (let i = px; i <= x; i++) {
      const s = (i - px) / (x - px);
      b.set(i, 6 + Math.round(16 * s * (1 - s)), OUTLINE);
    }
    px = x;
  }
  for (const x of [46, 88, 130]) {
    bulb(b, x, 10, lit);
    if (lit) spill(b, x, 14, 22, tn(LAMP, 1), tn(LAMP, 0));
  }
  if (lit && load === 0) spill(b, 62, floor - 32, 26, tn(LAMP, 1), tn(LAMP, 0));
  const red = load === 1 ? 40 : 136;
  // not every one of them is as strong: no wall of the same red eyes
  if (!lit && load % 3) spill(b, red, 30, 30, tn(ALERT, 1), tn(ALERT, 0));
  else if (!lit) spill(b, red, 30, 15, tn(ALERT, 0), tn(ALERT, 0));
  alarm(b, red, 26, !lit, load % 3 > 0);
  return shade(b);
}

/** The lift's shaft where the lift does not go yet: its rails between bare frames, a ladder, and no car. */
export function yardShaft(lit: boolean): PixelBuffer {
  const b = new PixelBuffer(LIFT_W, CELL_H);
  const k = lit ? 1 : 0;
  for (const y of [4, 48, 92]) beam(b, 8, LIFT_W - 8, y, 4, k);
  b.line(16, 91, LIFT_W - 17, 53, tn(HULL, 2 + k));
  b.line(16, 53, LIFT_W - 17, 91, tn(HULL, 2 + k));
  for (const x of [22, LIFT_W - 26]) upright(b, x, 0, CELL_H, 4, k);
  for (const x of [3, LIFT_W - 10]) upright(b, x, 0, CELL_H, 7, k);
  for (const x of [48, 62]) b.vline(x, 0, CELL_H - 1, tn(HAZARD, k));
  for (let y = 3; y < CELL_H; y += 7) b.hline(49, 61, y, tn(HAZARD, k));
  // a board over the drop, so that no one walks in
  b.rect(0, CELL_H - 30, LIFT_W, 9, OUTLINE);
  for (let x = 0; x < LIFT_W; x++)
    for (let y = 1; y < 8; y++)
      b.set(x, CELL_H - 30 + y, (x + y) % 16 < 8 ? tn(HAZARD, k) : tn(SUIT, 1));
  bulb(b, 82, 12, lit);
  if (lit) spill(b, 82, 16, 26, tn(LAMP, 1), tn(LAMP, 0));
  else spill(b, 34, 18, 20, tn(ALERT, 1), tn(ALERT, 0));
  alarm(b, 34, 12, !lit);
  return shade(b);
}
