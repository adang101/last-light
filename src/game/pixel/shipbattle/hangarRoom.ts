/**
 * The room round the hangar deck: what makes the board of the opening's ground fight the inside of a ship instead of a slab
 * in the open. Four sides, each painted flat as somebody standing on the deck sees it, left to right, then slanted onto the
 * two back edges of the board for the camera's turn: the outer hull with the great door, the hole and the stars in it; the
 * ship's side with the control room's lit window; the cargo lift; the racks and the empty cradle. Under the two near edges
 * the deck is cut through: plate, beams, pipes, and down into the dark. DOM-free; painted a side at a time.
 */
import { hash } from '../tiles';
import { PixelBuffer } from '../buffer';
import { stencil, stencilWidth } from '../ember/marks';
import { FACE_W, SKIRT_PX } from '../ground';
import {
  ALERT,
  AMBER,
  CHARCOAL,
  DECK,
  EMBER,
  GREEN,
  HAZARD,
  HULL,
  LAMP,
  OLIVE,
  OUTLINE,
  RUST,
  SCREEN,
  SPACE,
  STAR,
  type Ramp,
} from '../palette';
import { tn, vnoise } from './sculpt';

/** How high the walls stand over the deck, in board px (a wall of cover is about 56). */
export const WALL_H = 168;
/** How far the cut goes down below the deck's edge. */
export const UNDER_H = 112;
const TILE = 32;

export type Side = 'door' | 'side' | 'lift' | 'racks';

/** The side of the room along each back edge, by the camera's turn: [left, right]. */
export const BACK_EDGES: readonly (readonly [Side, Side])[] = [
  ['side', 'door'],
  ['lift', 'side'],
  ['racks', 'lift'],
  ['door', 'racks'],
];

export interface RoomPlan {
  /** Tiles along x and y. */
  w: number;
  h: number;
  door: { x0: number; x1: number };
  hole: { x0: number; x1: number };
}

export const sideLength = (side: Side, plan: RoomPlan): number =>
  (side === 'door' || side === 'lift' ? plan.w : plan.h) * TILE;

const RAMPS: readonly Ramp[] = [HULL, OLIVE, CHARCOAL, HAZARD, RUST, DECK];
type Stuff = 0 | 1 | 2 | 3 | 4 | 5;
const STEEL = 0;
const FRAME = 1;
const BLACK = 2;
const YELLOW = 3;
const PIPE = 4;
const PLATE = 5;

/** One side, before it is lit: what each pixel is made of and how light that is, or a colour that glows by itself. */
class Elevation {
  readonly stuff: Uint8Array;
  readonly tone: Float32Array;
  readonly glow: Uint8Array;
  readonly light: Float32Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.stuff = new Uint8Array(w * h);
    this.tone = new Float32Array(w * h);
    this.glow = new Uint8Array(w * h);
    this.light = new Float32Array(w * h);
  }

  /** A filled block: `x` along the side, `z` up from the deck. */
  rect(x: number, z: number, w: number, h: number, stuff: Stuff, tone: number): void {
    for (let j = Math.max(0, z); j < Math.min(this.h, z + h); j++)
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
        const k = j * this.w + i;
        this.stuff[k] = stuff;
        this.tone[k] = tone;
        this.glow[k] = 0;
      }
  }

  /** A raised plate: light along its top and left, dark along its foot and right. */
  plate(x: number, z: number, w: number, h: number, stuff: Stuff, tone: number): void {
    this.rect(x, z, w, h, stuff, tone);
    this.rect(x, z + h - 1, w, 1, stuff, tone + 1);
    this.rect(x, z, 1, h, stuff, tone + 1);
    this.rect(x, z, w, 1, stuff, tone - 1);
    this.rect(x + w - 1, z, 1, h, stuff, tone - 1);
  }

  shine(x: number, z: number, w: number, h: number, colour: number): void {
    for (let j = z; j < z + h; j++)
      for (let i = x; i < x + w; i++)
        if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.glow[j * this.w + i] = colour;
  }

  /** A pool of light round (x, z), wider down the wall than up it. */
  pool(x: number, z: number, rx: number, down: number, up: number, k: number): void {
    for (let j = Math.max(0, z - down); j < Math.min(this.h, z + up); j++)
      for (let i = Math.max(0, x - rx); i < Math.min(this.w, x + rx); i++) {
        const dz = (j - z) / (j < z ? down : up);
        const spread = j < z ? 0.45 + 0.55 * Math.min(1, -dz * 2.2) : 1;
        const d = Math.hypot((i - x) / (rx * spread), dz);
        if (d < 1) (this.light[j * this.w + i] as number) += k * (1 - d);
      }
  }

  /** Letters in paint, `k` px to a font pixel. */
  mark(text: string, x: number, z: number, k: number, stuff: Stuff, tone: number): void {
    const b = new PixelBuffer(stencilWidth(text, k), 5 * k);
    stencil(b, text, 0, 0, 1, k);
    for (let j = 0; j < b.h; j++)
      for (let i = 0; i < b.w; i++)
        if (b.get(i, j) && hash(x + i, j, 71) > 0.12) {
          const at = (z + b.h - 1 - j) * this.w + x + i;
          this.stuff[at] = stuff;
          this.tone[at] = tone;
        }
  }

  /** Warning stripes. */
  stripes(x: number, z: number, w: number, h: number): void {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const on = Math.floor((x + i + z + j) / 7) % 2 === 0;
        this.rect(x + i, z + j, 1, 1, on ? YELLOW : BLACK, on ? 0.9 : 1);
      }
  }

  /** Lit and in colours, top row first. `shade`: 1 on the side that faces the light, less on the other. */
  paint(shade: number): PixelBuffer {
    const b = new PixelBuffer(this.w, this.h);
    for (let z = 0; z < this.h; z++) {
      // the lamps hang below the roof: above them the wall goes up into the dark
      const dark = z < 96 ? 0 : (z - 96) / (this.h - 96);
      for (let x = 0; x < this.w; x++) {
        const k = z * this.w + x;
        const y = this.h - 1 - z;
        const glow = this.glow[k] as number;
        if (glow) {
          b.px[y * this.w + x] = glow;
          continue;
        }
        const ramp = RAMPS[this.stuff[k] as number] as Ramp;
        const lit = (this.tone[k] as number) * shade + (this.light[k] as number) - dark * 4.2;
        const step = (x + y) % 2 ? 0.12 : -0.12;
        b.px[y * this.w + x] = lit < -0.9 ? OUTLINE : tn(ramp, lit + step);
      }
    }
    return b;
  }
}

/** Plates, seams and rivets: the wall every side starts from. */
function bulkhead(e: Elevation, seed: number): void {
  for (let z = 0; z < e.h; z++)
    for (let x = 0; x < e.w; x++) {
      const row = Math.floor(z / 42);
      const px = (x + (row % 2) * 32) % 64;
      const pz = z % 42;
      let t = 1.35 + (vnoise(x, z, 22, seed) - 0.5) * 0.9;
      t += (hash(Math.floor((x + (row % 2) * 32) / 64), row, seed) - 0.5) * 0.7;
      if (px === 0 || pz === 0) t = 0;
      else if (px === 1 || pz === 41) t += 0.8;
      else if ((px === 5 || px === 59) && (pz === 5 || pz === 36)) t += 1.3;
      const k = z * e.w + x;
      e.tone[k] = t;
    }
}

/** A frame of the hull: a deep olive rib with a foot, from the deck up into the dark. */
function rib(e: Elevation, x: number): void {
  e.rect(x - 11, 0, 2, e.h, STEEL, 0);
  e.plate(x - 9, 0, 18, e.h, FRAME, 1.9);
  e.rect(x - 4, 0, 8, e.h, FRAME, 1.1);
  e.rect(x - 4, 0, 1, e.h, FRAME, 0.2);
  e.rect(x + 9, 0, 3, e.h, STEEL, 0);
  for (let z = 14; z < e.h; z += 21) e.rect(x - 7, z, 2, 2, FRAME, 3);
  for (let i = 0; i < 12; i++) e.rect(x - 9 - (12 - i) / 2, i, 18 + (12 - i), 1, FRAME, 1.7);
  e.plate(x - 12, 118, 24, 7, FRAME, 2.3);
}

/** A work lamp under its hood, and its light on the wall. */
function lamp(e: Elevation, x: number, z: number, k = 2.1): void {
  e.pool(x, z, 58, 96, 12, k);
  e.rect(x - 9, z + 3, 18, 3, STEEL, 0.4);
  e.shine(x - 7, z, 14, 3, LAMP[2] as number);
  e.shine(x - 7, z, 14, 1, LAMP[1] as number);
}

function pipes(e: Elevation, z: number, x0 = 0, x1 = e.w): void {
  for (const [at, h, stuff, t] of [
    [z, 5, PIPE, 1.6],
    [z + 8, 3, STEEL, 2],
  ] as const) {
    e.rect(x0, at - 1, x1 - x0, 1, STEEL, 0);
    e.rect(x0, at, x1 - x0, h, stuff, t);
    e.rect(x0, at + h - 1, x1 - x0, 1, stuff, t + 1.2);
    e.rect(x0, at, x1 - x0, 1, stuff, t - 1);
  }
  for (let x = x0 + 26; x < x1; x += 64) e.plate(x, z - 2, 5, 14, STEEL, 2.4);
}

/** A small hatch for people, its lamp over it: green, it holds; red, it does not. */
function hatch(e: Elevation, x: number, holds: boolean): void {
  e.plate(x - 21, 0, 42, 70, STEEL, 2.4);
  e.rect(x - 16, 0, 32, 64, STEEL, 0);
  e.plate(x - 14, 0, 28, 61, STEEL, 1.6);
  e.plate(x - 9, 34, 18, 18, STEEL, 2.1);
  e.rect(x - 9, 14, 18, 2, STEEL, 0.4);
  e.rect(x + 8, 24, 3, 8, FRAME, 3.2);
  e.shine(x - 5, 73, 10, 3, (holds ? GREEN[3] : ALERT[1]) as number);
  e.pool(x, 73, 20, 14, 10, 0.9);
}

function doorSide(plan: RoomPlan): Elevation {
  const e = new Elevation(plan.w * TILE, WALL_H);
  bulkhead(e, 11);
  const x0 = plan.door.x0 * TILE;
  const x1 = Math.min(e.w, (plan.door.x1 + 1) * TILE);
  const mid = ((plan.hole.x0 + plan.hole.x1 + 1) * TILE) / 2;
  for (let x = 64; x < x0 - 40; x += 128) rib(e, x);
  pipes(e, 100, 0, x0 - 24);
  e.mark('DECK 4', 92, 74, 3, FRAME, 3.6);
  e.mark('KEEP CLEAR', x0 - 158, 78, 2, YELLOW, 1);
  for (let x = 128; x < x0 - 64; x += 128) lamp(e, x, 92);

  // the great door: a frame, a lintel with its track, two leaves of heavy ribs
  const top = 136;
  e.rect(x0, 0, x1 - x0, top, STEEL, 0.2);
  for (let x = x0; x < x1; x++) {
    const leaf = (((x - mid) % 40) + 40) % 40;
    for (let z = 0; z < top - 6; z++) {
      const beam = z % 44;
      let t = leaf < 3 ? 0.1 : leaf < 5 ? 3.1 : leaf > 36 ? 0.8 : 2;
      if (beam < 7) t = beam === 6 ? 3.6 : beam === 0 ? 0.3 : 2.7;
      t += (vnoise(x, z, 17, 5) - 0.5) * 0.9;
      e.rect(x, z, 1, 1, STEEL, t);
    }
  }
  e.rect(mid - 1, 0, 3, top - 6, STEEL, 0);
  e.rect(mid + 2, 0, 1, top - 6, STEEL, 3.4);
  e.mark('EMBER', x0 + 34, 92, 6, FRAME, 3.5);
  e.mark('02', x1 - 96, 92, 6, FRAME, 3.5);
  e.plate(x0 - 24, 0, 24, top + 14, FRAME, 2.1);
  e.stripes(x0 - 9, 0, 8, top);
  if (x1 < e.w) e.stripes(x1, 0, 8, top);
  e.plate(x0 - 24, top, x1 - x0 + 24, 16, FRAME, 2.6);
  e.stripes(x0, top - 7, x1 - x0, 7);
  for (let x = x0 + 40; x < x1; x += 80) {
    e.pool(x, top - 8, 46, 84, 8, 1.5);
    e.shine(x - 5, top + 4, 10, 4, AMBER[1] as number);
    e.shine(x - 3, top + 5, 6, 2, AMBER[2] as number);
  }

  // the hole: cut round and neat, its edge still hot, and outside it nothing
  const r = ((plan.hole.x1 - plan.hole.x0 + 1) * TILE) / 2 + 2;
  const hz = 40;
  for (let z = 0; z < Math.min(e.h, hz + r + 26); z++)
    for (let x = mid - r - 26; x < mid + r + 26; x++) {
      if (x < 0 || x >= e.w) continue;
      const d = Math.hypot(x - mid, z - hz) - r;
      const k = z * e.w + x;
      if (d < 0) {
        const s = hash(x, z, 91);
        const far = s > 0.9965 ? STAR[2] : s > 0.989 ? STAR[1] : s > 0.976 ? STAR[0] : SPACE[0];
        e.glow[k] = far as number;
      } else if (d < 2) e.glow[k] = (z > hz + 8 ? EMBER[3] : EMBER[2]) as number;
      else if (d < 4) e.glow[k] = EMBER[1] as number;
      else {
        // soot, and the plates blued by the heat
        const soot = 1 - (d - 4) / (15 + 9 * vnoise(x, z, 9, 3));
        if (soot > 0) {
          e.stuff[k] = BLACK;
          (e.tone[k] as number) -= soot * 2.4;
          (e.light[k] as number) -= soot * 1.4;
        }
      }
    }
  return e;
}

function shipSide(plan: RoomPlan): Elevation {
  const e = new Elevation(plan.h * TILE, WALL_H);
  bulkhead(e, 23);
  for (let x = 64; x < e.w; x += 128) rib(e, x);
  pipes(e, 100);
  // the control room looks down on the deck: the one warm window left
  const x = e.w / 2 - 86;
  e.plate(x - 8, 66, 188, 50, FRAME, 2.2);
  e.rect(x - 2, 72, 176, 36, STEEL, 0);
  for (let n = 0; n < 5; n++) {
    const at = x + n * 35;
    e.shine(at, 74, 31, 32, LAMP[0] as number);
    e.shine(at, 90, 31, 14, LAMP[1] as number);
    e.shine(at + 2, 102, 27, 2, LAMP[2] as number);
    e.shine(at, 74, 31, 5, SCREEN[1] as number);
    e.shine(at + 6 + n * 3, 79, 9, 3, SCREEN[2] as number);
  }
  e.pool(x + 86, 72, 118, 46, 20, 1.6);
  e.mark('CONTROL', x + 58, 119, 2, FRAME, 4);
  hatch(e, 128, true);
  hatch(e, e.w - 128, true);
  lamp(e, 128, 92, 1.6);
  lamp(e, e.w - 128, 92, 1.6);
  return e;
}

function liftSide(plan: RoomPlan): Elevation {
  const e = new Elevation(plan.w * TILE, WALL_H);
  bulkhead(e, 37);
  for (let x = 64; x < e.w; x += 128) rib(e, x);
  pipes(e, 112);
  // the cargo lift, its gate down
  const x = 5 * 128 + 80;
  e.plate(x - 20, 0, 200, 112, FRAME, 2.2);
  e.stripes(x - 10, 0, 8, 102);
  e.stripes(x + 162, 0, 8, 102);
  e.stripes(x - 10, 96, 180, 8);
  e.rect(x, 0, 160, 96, STEEL, 0);
  for (let z = 0; z < 96; z++) {
    const s = z % 12;
    e.rect(x + 2, z, 156, 1, STEEL, s === 11 ? 3.2 : s === 0 ? 0.2 : 1.9);
  }
  e.mark('LIFT 1', x + 38, 44, 4, YELLOW, 1);
  e.shine(x + 72, 106, 16, 3, AMBER[1] as number);
  e.pool(x + 80, 104, 90, 90, 14, 1.9);
  // stores along the wall: lockers, and nets of cargo made fast
  for (const [at, n] of [
    [96, 5],
    [352, 6],
  ] as const)
    for (let i = 0; i < n; i++) {
      e.plate(at + i * 20, 0, 19, 58, i % 3 === 1 ? FRAME : STEEL, 2.2);
      e.rect(at + i * 20 + 5, 46, 9, 1, STEEL, 0.3);
      e.rect(at + i * 20 + 5, 43, 9, 1, STEEL, 0.3);
      e.rect(at + i * 20 + 14, 26, 2, 6, STEEL, 4);
    }
  hatch(e, 256, true);
  lamp(e, 128, 96);
  lamp(e, 384, 96);
  lamp(e, 576, 96, 1.6);
  hatch(e, 960 - 12, false);
  return e;
}

function rackSide(plan: RoomPlan): Elevation {
  const e = new Elevation(plan.h * TILE, WALL_H);
  bulkhead(e, 53);
  for (let x = 64; x < e.w; x += 128) rib(e, x);
  pipes(e, 104);
  // the cradle K-03 left empty: two arms, a clamp each, and nothing in them
  const x = 330;
  e.rect(x, 0, 176, 92, STEEL, 0.3);
  e.plate(x - 6, 88, 188, 9, FRAME, 2.5);
  for (const at of [x + 22, x + 130]) {
    e.plate(at, 30, 24, 58, STEEL, 2.3);
    e.plate(at - 8, 22, 40, 9, YELLOW, 1);
    e.rect(at + 6, 36, 12, 46, STEEL, 0.6);
  }
  e.mark('K-03', x + 58, 60, 4, FRAME, 3.8);
  lamp(e, x + 88, 84, 1.7);
  // shelves
  for (const at of [92, 208]) {
    if (at === 208) hatch(e, 256, true);
    else {
      e.rect(at - 6, 0, 78, 88, STEEL, 0.3);
      for (const z of [0, 28, 56]) {
        e.plate(at - 8, z + 24, 82, 4, FRAME, 2.6);
        for (let i = 0; i < 4; i++) {
          const h = 10 + Math.floor(hash(i, z, 8) * 11);
          const s = hash(i, z, 9);
          e.plate(at - 3 + i * 18, z, 16, h, s > 0.7 ? PIPE : s > 0.4 ? FRAME : STEEL, 2.2);
        }
      }
    }
  }
  lamp(e, 128, 100);
  return e;
}

/** A side of the room before it is lit for the camera's turn. */
export function roomSide(side: Side, plan: RoomPlan): (shade: number) => PixelBuffer {
  const e = { door: doorSide, side: shipSide, lift: liftSide, racks: rackSide }[side](plan);
  // where the room is cut open for the camera, the wall's own thickness shows
  for (const [x, w] of [
    [0, 7],
    [e.w - 7, 7],
  ] as const) {
    for (let z = 0; z < e.h; z++)
      e.rect(x, z, w, 1, PLATE, (z % 42 === 0 ? 1.5 : 3.6) + Math.max(0, (z - 96) / 24));
    e.rect(x === 0 ? w - 1 : x, 0, 1, e.h, PLATE, 0);
  }
  return (shade) => e.paint(shade);
}

/**
 * A flat picture slanted along an edge of the board: `up` for one that rises to the right (the left back edge, the right
 * near edge). `b`'s foot (or its top, for what hangs under the deck) lies along the edge.
 */
export function slant(b: PixelBuffer, up: boolean): PixelBuffer {
  const out = new PixelBuffer(b.w, b.h + Math.ceil(b.w / 2));
  for (let x = 0; x < b.w; x++) {
    const dy = (up ? b.w - 1 - x : x) >> 1;
    for (let y = 0; y < b.h; y++) out.px[(y + dy) * out.w + x] = b.px[y * b.w + x] as number;
  }
  return out;
}

/** What the cut shows below the deck's edge: beams, pipes, a lamp or two far down, and then nothing. */
export function underDeck(length: number, lit: boolean): PixelBuffer {
  const e = new Elevation(length, UNDER_H);
  for (let z = 0; z < UNDER_H; z++) {
    const d = UNDER_H - 1 - z;
    for (let x = 0; x < length; x++) {
      const k = z * length + x;
      const bay = x % 96;
      let t = 0.35 + (vnoise(x, z, 14, 61) - 0.5) * 0.5;
      e.stuff[k] = STEEL;
      if (bay < 14) {
        e.stuff[k] = FRAME;
        t = bay < 2 ? 2.8 : bay > 11 ? 0.6 : 1.5;
      } else if (d >= 14 && d < 21) {
        e.stuff[k] = PIPE;
        t = d === 14 ? 2.7 : d === 20 ? 0.5 : 1.7;
      } else if (d >= 27 && d < 31) t = d === 27 ? 3.4 : 1.8;
      else if (d >= 56 && d < 66) t = d === 56 ? 3.2 : d > 63 ? 0.4 : 2;
      e.tone[k] = t * (lit ? 1 : 0.75) - (d / UNDER_H) * 3.4;
    }
  }
  const b = new PixelBuffer(length, UNDER_H);
  for (let d = 0; d < UNDER_H; d++)
    for (let x = 0; x < length; x++) {
      const k = (UNDER_H - 1 - d) * length + x;
      const t = e.tone[k] as number;
      // the last of it goes in a coarse weave, so it ends in the dark and not at a line
      const gone = (d - 62) / (UNDER_H - 62);
      const weave = ((x & 1) * 2 + (d & 1) * 3 + ((x >> 1) & 1) * 1.5) / 6.5;
      if (gone > 0 && weave < gone * 1.15) continue;
      b.px[d * length + x] =
        t < -0.8 ? OUTLINE : tn(RAMPS[e.stuff[k] as number] as Ramp, t + (((x + d) % 2) - 0.5) / 4);
    }
  for (let x = 60; x < length; x += 288) {
    b.rect(x, 40, 5, 2, AMBER[1] as number);
    b.rect(x, 42, 5, 1, AMBER[0] as number);
  }
  return b;
}

/** The deck's own edge, in place of the ground's: a worn lip, warning paint, the thickness of the plate, its bolts. */
export function deckEdge(left: boolean): PixelBuffer {
  const b = new PixelBuffer(FACE_W, SKIRT_PX);
  const k = left ? 0 : -1;
  for (let s = 0; s < FACE_W; s++)
    for (let d = 0; d < SKIRT_PX; d++) {
      let c: number;
      const worn = hash(s >> 1, d >> 1, 44) > 0.86;
      if (d < 2) c = tn(DECK, (d === 0 ? 4 : 3) + k);
      else if (d < 9)
        c =
          Math.floor((left ? s - d + 64 : s + d) / 8) % 2 === 0
            ? worn
              ? tn(DECK, 2)
              : tn(HAZARD, left ? 1 : 0)
            : tn(CHARCOAL, worn ? 2 : 1);
      else if (d === 9) c = OUTLINE;
      else if (d < 21) {
        const joint = s === 0 || s === 32;
        const bolt = (s % 32 === 7 || s % 32 === 25) && (d === 14 || d === 15);
        c = tn(HULL, (joint ? 0 : bolt ? 4.6 : d === 10 ? 4 : 2.7) + k);
      } else if (d < 23) c = tn(HULL, 1 + k);
      else c = OUTLINE;
      b.px[d * FACE_W + s] = c;
    }
  return b;
}

/**
 * The dark the room lies in: far frames and decks of the ship, one tone off black, a few lamps. It stands still behind the
 * board, so there is nothing in it to look at.
 */
export function shipDark(w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  b.rect(0, 0, w, h, OUTLINE);
  // frames and decks at uneven distances: a hold going back, not a grid
  for (let x = 24, n = 0; x < w; x += 58 + Math.floor(hash(n, 4, 7) * 110), n++) {
    const wide = 5 + Math.floor(hash(n, 5, 7) * 9);
    b.rect(x, 0, wide, h, HULL[0] as number);
    if (wide > 9) b.rect(x, 0, 1, h, HULL[1] as number);
  }
  for (let y = 34, n = 0; y < h; y += 70 + Math.floor(hash(n, 6, 7) * 60), n++) {
    b.rect(0, y, w, 4, HULL[0] as number);
    const from = Math.floor(hash(n, 8, 7) * w);
    b.rect(from, y, Math.floor(w * 0.4), 1, HULL[1] as number);
    // the lamps of one passage, going away
    for (let i = 0; i < 4; i++)
      if (hash(n, i, 9) > 0.45)
        b.rect((from + i * 26) % w, y + 9, 2, 1, (n % 2 ? LAMP[0] : AMBER[0]) as number);
  }
  return b;
}
