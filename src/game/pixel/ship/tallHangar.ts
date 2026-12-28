/**
 * The Hangar as the 24 by 7 ship has it (bible: "The rooms follow the ship: 24 by 7 round the gun"): four cells long, two
 * decks tall, one open space, as a frigate lies. A great door in the back wall, the hangar's number beside a crane under the
 * roof, galleries and ladders at both ends. What it holds stands on berths: four along the floor, two more on a
 * gantry over it at tier 3 (`berthsAt`, `stow`). A Kindling takes the floor from end to end, in her dock (`hangarFitting`);
 * the craft are pictures of their own (./hangarCraft.ts).
 * The same space is scenery twice: as the yard fitted it for the wing, two levels of racks by two deep, and as the fight
 * over Eden left it. DOM-free and deterministic.
 */
import { HANGAR_COLUMNS, HANGAR_DECKS } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import { ALERT, AMBER, DECK, GREEN, HAZARD, HULL, IVORY, LAMP, OLIVE, ORANGE, OUTLINE, RUST, SCREEN } from '../palette'; // prettier-ignore
import { stencil, stencilWidth, tn } from '../ember/marks';
import { shiftTable } from '../remap';
import { hash } from '../tiles';
import { CELL_H, CELL_W, ROOM_PAD_TOP as PAD_TOP } from './box';
import { SLAB_H } from './cells';
import { FRIGATE } from './frigate';
import { DOCK, parkedFlint, parkedKindling, parkedLantern, parkedUnit, type Craft, type KindlingState } from './hangarCraft'; // prettier-ignore
import type { HangarUnit } from './groundwar';
import type { ShipRoomArt } from './rooms';

const W = HANGAR_COLUMNS * CELL_W;
const H = (HANGAR_DECKS - 1) * (CELL_H + SLAB_H) + CELL_H;
/** The picture's size, and where things stand in it. */
export const TALL_HANGAR = {
  w: W,
  h: H,
  /** The floor a crew's feet and a craft's legs rest on. */
  floor: H - 9,
  /** The galleries' floors, at the deck lines, and how far they reach in from each side. */
  galleries: [CELL_H + 14],
  reach: 46,
  /** What craft stand on: the floor, and the gantry over its forward part, from `gantry[0]` to `gantry[1]`. */
  levels: [H - 14, 138],
  gantry: [290, W - 14],
} as const;

/** What may stand in a Hangar, and the berths it takes (bible: "Two Kindlings, never sixteen"). */
export type Load =
  | { kind: 'kindling'; n: 1 | 2; state: KindlingState }
  /** `look` keeps a Flint's own odd panels, wherever it stands. */
  | { kind: 'flint'; look?: number; repair?: boolean }
  | { kind: 'lantern'; repair?: boolean }
  | { kind: HangarUnit; repair?: boolean };
export const LOAD_BERTHS = {
  kindling: 4,
  lantern: 2,
  flint: 1,
  drone: 1,
  turret_kit: 1,
  mule: 1,
  bulldog: 1,
} as const satisfies Record<Load['kind'], number>;
const FLOOR_BERTHS = 4;
export const berthsAt = (tier: number): number => Math.max(1, Math.min(3, tier)) * 2;

export interface Stowed<T extends Load = Load> {
  load: T;
  /** The craft's foot in the room. */
  x: number;
  y: number;
}
/**
 * Where each thing stands: the largest first, aft to forward along the floor, then on the gantry. A Kindling takes all of
 * the floor, a Lantern half of it, the rest a quarter; the gantry holds a Lantern or two of the rest. What does not fit is
 * left out.
 */
export function stow<T extends Load>(tier: number, loads: readonly T[]): Stowed<T>[] {
  const out: Stowed<T>[] = [];
  const free = berthsAt(tier);
  const [g0, g1] = TALL_HANGAR.gantry;
  let at = 0;
  for (const load of [...loads].sort((a, b) => LOAD_BERTHS[b.kind] - LOAD_BERTHS[a.kind])) {
    const n = LOAD_BERTHS[load.kind];
    if (at + n > free) continue;
    const up = at >= FLOOR_BERTHS;
    const [from, wide] = up ? [g0, (g1 - g0) / 2] : [0, W / FLOOR_BERTHS];
    out.push({
      load,
      // a Flint's nose reaches further than her tail
      x:
        Math.round(from + (at - (up ? FLOOR_BERTHS : 0) + n / 2) * wide) - (up && n === 1 ? 18 : 0),
      y: TALL_HANGAR.levels[up ? 1 : 0] - (n === 4 ? DOCK : 0),
    });
    at += n;
  }
  return out;
}
/** A load's picture. */
export function craftOf(load: Load): Craft {
  if (load.kind === 'kindling') return parkedKindling(load.n, load.state);
  if (load.kind === 'flint') return parkedFlint(load.look, load.repair);
  if (load.kind === 'lantern') return parkedLantern(load.repair);
  return parkedUnit(load.kind, load.repair);
}
/** What stands under the craft and follows them: a Kindling's dock. */
export type Fitting = 'dock';
export const fittingOf = (tier: number, loads: readonly Load[]): Fitting | null =>
  stow(tier, loads).some((s) => s.load.kind === 'kindling') ? 'dock' : null;
/** Its picture, and the hangar's corner in it. */
export function hangarFitting(): Craft {
  const [x, y] = [30, TALL_HANGAR.levels[0] - DOCK - 14];
  const b = new PixelBuffer(W, H);
  dock(b, W >> 1, TALL_HANGAR.levels[0]);
  const buf = new PixelBuffer(W - 2 * x, H - y);
  buf.blit(b, -x, -y);
  return { buf, ax: -x, ay: -y };
}

const DIM = shiftTable(1, 0, false);

/** The plate beside the crane, and where it hangs in the picture. */
export const NUMBER = { x: 88, y: 43, w: 76, h: 59 } as const;
/** The wing's hangars are full to the roof: there it is a small one, at the forward end. */
export const WING_NUMBER = { x: W - 54, y: 42, w: 44, h: 44 } as const;
/** The Hangar's number on its plate. */
export function hangarNumber(
  no: string,
  dark = false,
  at: { w: number; h: number } = NUMBER,
): PixelBuffer {
  // prettier-ignore
  const { w, h } = at;
  const b = new PixelBuffer(w, h);
  b.rect(0, 0, w, h, OUTLINE);
  b.rect(1, 1, w - 2, h - 2, tn(HULL, 3));
  b.rect(1, 1, w - 2, 2, tn(HULL, 5));
  const k = Math.floor(((no.length > 1 ? 6 : 9) * h) / NUMBER.h);
  const x = (w - stencilWidth(no, k)) >> 1;
  stencil(b, no, x, (h - k * 5) >> 1, tn(IVORY, dark ? 1 : 5), k);
  return b;
}

/** The space itself: walls, door, number, crane, galleries, floor. */
function shell(no: string, dark: boolean, wing = false): PixelBuffer {
  const b = new PixelBuffer(W, H);
  const r = (x: number, y: number, w: number, h: number, c: number): void => b.rect(x, y, w, h, c);
  const stripes = (x: number, y: number, w: number, h: number, c: number): void => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) b.set(x + i, y + j, ((i + j) >> 3) % 2 ? c : OUTLINE);
  };
  // the back wall: tall frames, plates between them
  r(0, 0, W, H, tn(HULL, 2));
  for (let y = 0; y < H; y += 62) r(0, y, W, 1, tn(HULL, 1));
  for (let x = 14; x < W; x += 54) {
    r(x, 0, 1, H, tn(HULL, 1));
    r(x + 1, 0, 1, H, tn(HULL, 3));
  }
  // the door
  const [dx, dy, dw, dh] = [54, 112, W - 108, H - 170];
  r(dx - 10, dy - 10, dw + 20, dh + 10, tn(HULL, 4));
  r(dx - 10, dy - 10, dw + 20, 2, tn(HULL, 5));
  r(dx - 2, dy - 2, dw + 4, dh + 2, OUTLINE);
  for (let y = dy; y < dy + dh; y += 13) {
    r(dx, y, dw, 12, tn(HULL, 2));
    r(dx, y, dw, 2, tn(HULL, 3));
    r(dx, y + 10, dw, 2, tn(HULL, 1));
  }
  stripes(dx, dy, dw, 14, tn(ORANGE, dark ? 1 : 3));
  for (const x of [dx - 8, dx + dw + 3]) stripes(x, dy, 5, dh, tn(HAZARD, 1));
  // the lamps under the roof and what they light
  if (!dark)
    for (let x = 44; x < W; x += 88) {
      for (let j = 0; j < 90; j++)
        for (let i = -6 - (j >> 2); i <= 6 + (j >> 2); i++) {
          const t = HULL.indexOf(b.get(x + i, 14 + j));
          if (t > 0 && (j < 50 || (i + j) % 2)) b.set(x + i, 14 + j, tn(HULL, t + 1));
        }
      r(x - 12, 8, 24, 6, tn(HULL, 5));
      r(x - 10, 13, 20, 3, tn(LAMP, 2));
    }
  // the crane, its trolley over the middle of the floor
  const c = (t: number): number => tn(HAZARD, dark ? 0 : t);
  r(0, 22, W, 18, OUTLINE);
  r(0, 23, W, 16, c(1));
  r(0, 23, W, 3, c(2));
  r(0, 35, W, 4, tn(HAZARD, 0));
  for (let x = 8; x < W; x += 24) r(x, 29, 10, 4, OUTLINE);
  const tx = dark ? W - 118 : 222;
  r(tx - 22, 16, 44, 32, OUTLINE);
  r(tx - 21, 17, 42, 30, tn(HULL, 5));
  r(tx - 14, 26, 28, 12, tn(HULL, 2));
  r(tx - 1, 48, 2, 26, tn(HULL, 5));
  r(tx - 6, 73, 12, 8, OUTLINE);
  r(tx - 5, 74, 10, 5, c(2));
  // the number on its plate
  const plate = wing ? WING_NUMBER : NUMBER;
  b.blit(hangarNumber(no, dark, plate), plate.x, plate.y);
  // the floor
  const f = H - 50;
  r(0, f, W, 50, tn(DECK, 2));
  r(0, f, W, 2, tn(DECK, 4));
  for (let y = f + 10; y < H - 8; y += 11) r(0, y, W, 1, tn(DECK, 1));
  stripes(0, H - 8, W, 5, tn(HAZARD, 1));
  r(0, H - 3, W, 3, tn(HULL, 1));
  // galleries and ladders
  const { galleries, reach } = TALL_HANGAR;
  for (const x of [10, W - 24])
    for (const [y0, y1] of [[galleries[0], H - 16]] as const) {
      r(x, y0, 2, y1 - y0, tn(HULL, 5));
      r(x + 12, y0, 2, y1 - y0, tn(HULL, 4));
      for (let y = y0 + 14; y < y1; y += 8) r(x, y, 14, 2, tn(HULL, 5));
    }
  for (const y of galleries)
    for (const x0 of [0, W - reach]) {
      r(x0, y, reach, 12, OUTLINE);
      r(x0, y + 1, reach, 5, tn(OLIVE, 3));
      r(x0, y + 1, reach, 2, tn(OLIVE, 4));
      r(x0, y + 6, reach, 4, tn(OLIVE, 1));
      for (let x = x0 + 4; x < x0 + reach - 4; x += 10) r(x, y + 7, 5, 2, OUTLINE);
      for (let x = x0; x < x0 + reach; x += 18) r(x, y - 24, 2, 24, tn(HAZARD, 0));
      r(x0, y - 24, reach, 2, c(1));
      r(x0, y - 13, reach, 1, tn(HAZARD, 0));
    }
  // consoles by the galleries, the door's lamps
  for (const x of [20, W - 40]) {
    r(x, galleries[0] - 40, 18, 14, OUTLINE);
    r(x + 1, galleries[0] - 39, 16, 10, tn(SCREEN, dark ? 0 : 2));
    if (!dark) r(x + 3, galleries[0] - 36, 9, 1, tn(SCREEN, 3));
  }
  for (const x of [dx - 8, dx + dw + 3]) r(x, dy - 8, 5, 5, dark ? tn(HULL, 1) : tn(GREEN, 3));
  // the walls at each end stand nearer, a bar of shade under the roof
  for (const x of [0, W - 9]) {
    r(x, 0, 9, H, tn(HULL, 3));
    r(x, 0, 2, H, tn(HULL, 5));
    r(x + 8, 0, 1, H, OUTLINE);
    for (let y = 10; y < H; y += 24) r(x + 4, y, 2, 4, tn(HULL, 1));
  }
  r(0, 0, W, 8, tn(HULL, 3));
  r(0, 7, W, 1, OUTLINE);
  return b;
}

/** A shelf across the hangar at a level, from `x0` to `x1`, hung from the roof by its ends and its middle. */
function shelf(b: PixelBuffer, y: number, x0: number, x1: number): void {
  for (const x of [x0 + 8, (x0 + x1) >> 1, x1 - 13]) {
    b.rect(x, 40, 5, y - 40, OUTLINE);
    b.rect(x + 1, 40, 2, y - 40, tn(HULL, 5));
  }
  b.rect(x0, y, x1 - x0, 10, OUTLINE);
  b.rect(x0 + 1, y + 1, x1 - x0 - 2, 4, tn(HAZARD, 1));
  b.rect(x0 + 1, y + 5, x1 - x0 - 2, 4, tn(HAZARD, 0));
}
/** Where the trestles of a dock stand, from the middle of the craft in it. */
const TRESTLES = [-228, -76, 76, 214] as const;
/** The dock: four trestles with a bar each, a duckboard with its rail between them. */
function dock(b: PixelBuffer, x: number, floor: number): void {
  const y = floor - DOCK;
  b.rect(x - 290, floor - 12, 580, 5, OUTLINE);
  b.rect(x - 289, floor - 11, 578, 2, tn(OLIVE, 4));
  for (let q = x - 286; q < x + 288; q += 26) b.rect(q, floor - 24, 2, 12, tn(HAZARD, 0));
  b.rect(x - 290, floor - 25, 580, 2, tn(HAZARD, 1));
  for (const t of TRESTLES) {
    const at = x + t;
    b.rect(at - 34, y - 3, 68, 8, OUTLINE);
    b.rect(at - 33, y - 2, 66, 4, tn(HAZARD, 1));
    for (const q of [-26, 18]) {
      b.rect(at + q, y + 5, 8, DOCK + 1, OUTLINE);
      b.rect(at + q + 1, y + 5, 3, DOCK, tn(HULL, 5));
    }
    b.rect(at - 18, y + 16, 36, 4, OUTLINE);
    b.rect(at - 18, y + 17, 36, 2, tn(HULL, 4));
  }
}

/** A Hangar the player has built, by its number and tier, without what stands on its floor. */
export function tallHangar(no: string, tier: number): PixelBuffer {
  const b = shell(no, false);
  workshop(b, tier);
  if (tier >= 3) shelf(b, TALL_HANGAR.levels[1], ...TALL_HANGAR.gantry);
  // carts and bottles along the wall
  const x0 = (W >> 1) - 20;
  b.rect(x0, H - 48, 40, 16, OUTLINE);
  b.rect(x0 + 1, H - 47, 38, 6, tn(ALERT, 1));
  b.rect(x0 + 1, H - 41, 38, 8, tn(HULL, 3));
  for (const x of [x0 + 5, x0 + 30]) b.rect(x, H - 34, 6, 5, OUTLINE);
  return b;
}
/**
 * What a working bay keeps along its walls, so that an empty one is a place between flights: its berths painted on the
 * deck, a bench and its tools, drums and a hose; from tier 2 a fuel line up the wall, from tier 3 a second trolley.
 */
function workshop(b: PixelBuffer, tier: number): void {
  const r = (x: number, y: number, w: number, h: number, c: number): void => b.rect(x, y, w, h, c);
  const f = H - 50;
  // the berths: corner marks and a line down the middle
  for (let i = 0; i < Math.min(FLOOR_BERTHS, berthsAt(tier)); i++) {
    const x = ((i + 0.5) * W) / FLOOR_BERTHS;
    for (const s of [-1, 1]) {
      r(x + s * 46 - (s > 0 ? 9 : 0), f + 14, 10, 2, tn(HAZARD, 2));
      r(x + s * 46, f + 14, 2, 8, tn(HAZARD, 2));
      r(x + s * 58 - (s > 0 ? 9 : 0), H - 13, 10, 2, tn(HAZARD, 2));
    }
    for (let y = f + 12; y < H - 10; y += 8) r(x, y, 2, 4, tn(IVORY, 2));
  }
  // the bench, its tools on the board over it
  r(66, f - 46, 58, 24, OUTLINE);
  r(67, f - 45, 56, 22, tn(HULL, 4));
  for (const [i, h] of [12, 8, 15, 10, 13, 7].entries()) {
    r(71 + i * 9, f - 42, 2, h, tn(HULL, 6));
    r(70 + i * 9, f - 42, 4, 3, i % 3 ? tn(HULL, 5) : tn(ORANGE, 3));
  }
  r(64, f - 16, 62, 4, OUTLINE);
  r(65, f - 15, 60, 2, tn(OLIVE, 4));
  for (const x of [66, 92, 118]) r(x, f - 12, 6, 14, OUTLINE);
  r(73, f - 10, 18, 11, tn(ALERT, 1));
  r(73, f - 5, 18, 1, OUTLINE);
  r(78, f - 21, 9, 5, tn(SCREEN, 2));
  // drums, and before the floor's other half is fitted out, what is stored there
  if (tier < 2)
    for (const [i, [x, w, h]] of (
      [
        [404, 70, 44],
        [480, 58, 30],
        [566, 78, 52],
        [420, 44, 30],
      ] as const
    ).entries()) {
      // prettier-ignore
      const y = f + 12 - h - (i === 3 ? 44 : 0);
      r(x, y, w, h, OUTLINE);
      r(x + 1, y + 1, w - 2, h - 2, tn(i % 2 ? HULL : OLIVE, 3));
      r(x + 1, y + 1, w - 2, 3, tn(i % 2 ? HULL : OLIVE, 4));
      for (let q = x + 12; q < x + w - 4; q += 14)
        r(q, y + 4, 2, h - 6, tn(i % 2 ? HULL : OLIVE, 1));
      r(x + 5, y + h - 11, 9, 5, tn(HAZARD, 1));
    }
  for (const [i, x] of [232, 250, 241].entries()) {
    const y = f - 20 - (i === 2 ? 23 : 0);
    r(x, y, 17, 23, OUTLINE);
    r(x + 1, y + 1, 15, 21, tn(i === 1 ? ORANGE : OLIVE, 2));
    r(x + 1, y + 1, 4, 21, tn(i === 1 ? ORANGE : OLIVE, 3));
    r(x + 1, y + 8, 15, 1, OUTLINE);
    r(x + 1, y + 15, 15, 1, OUTLINE);
  }
  if (tier >= 2)
    for (const x of [48, W - 51]) {
      r(x, 60, 4, H - 110, OUTLINE);
      r(x + 1, 60, 2, H - 110, tn(RUST, 3));
      for (let y = 84; y < H - 60; y += 62) r(x - 2, y, 8, 4, tn(HULL, 5));
    }
  if (tier >= 3) {
    const x = W - 190;
    r(x, 16, 44, 32, OUTLINE);
    r(x + 1, 17, 42, 30, tn(HULL, 5));
    r(x + 8, 26, 28, 12, tn(HULL, 2));
  }
}
/** The colony's room picture of a Hangar: the same, with the strip of its ceiling every room has over its cells. */
export function tallHangarRoom(tier: number): ShipRoomArt {
  const base = new PixelBuffer(W, H + PAD_TOP);
  base.rect(0, 0, W, PAD_TOP, tn(HULL, 3));
  base.rect(0, 0, W, 1, OUTLINE);
  base.rect(0, 1, W, 2, tn(HULL, 5));
  for (let x = 14; x < W; x += 54) base.rect(x, 4, 14, 4, tn(HULL, 1));
  base.blit(tallHangar('', tier), 0, PAD_TOP);
  return { base, fg: new PixelBuffer(W, H + PAD_TOP), windows: [] };
}
/** A Hangar with its craft in it, for pictures and tests: the game draws them apart. */
export function fullHangar(no: string, tier: number, loads: readonly Load[]): PixelBuffer {
  const b = tallHangar(no, tier);
  const f = fittingOf(tier, loads);
  if (f) {
    const c = hangarFitting();
    b.blit(c.buf, -c.ax, -c.ay);
  }
  for (const s of stow(tier, loads)) {
    const c = craftOf(s.load);
    b.blit(c.buf, s.x - c.ax, s.y - c.ay);
  }
  return b;
}

/** Where the wing's Kindlings lie in one of its hangars, each by the middle of her keel: on two levels, two deep. */
export const WING_BERTHS = [
  { x: 311, y: 178, far: false },
  { x: 349, y: 157, far: true },
  { x: 311, y: 301, far: false },
  { x: 349, y: 280, far: true },
] as const;
/** The order they are drawn in: the far one of each level first. */
const FAR_FIRST = [1, 0, 3, 2] as const;
/** One of the wing's four hangars as the yard fitted them, its boats out. */
export function emptyWingHangar(no: string): PixelBuffer {
  const b = shell(no, false, true);
  racks(b);
  return b;
}
function racks(b: PixelBuffer): void {
  for (const { x, y, far } of FAR_FIRST.map((i) => WING_BERTHS[i])) {
    const [x0, x1] = [x - 286, x + 292];
    if (y < 200)
      for (const q of [x0 + 20, x - 80, x + 150, x1 - 26]) {
        b.rect(q, 40, 5, y - 40, OUTLINE);
        b.rect(q + 1, 40, 2, y - 40, tn(HULL, far ? 3 : 5));
      }
    b.rect(x0, y, x1 - x0, 7, OUTLINE);
    b.rect(x0 + 1, y + 1, x1 - x0 - 2, far ? 2 : 3, tn(HAZARD, far ? 0 : 1));
  }
}
/** Which of the four lies where, back to front, `first` the lowest number: her picture's corner in the hangar. */
export const wingBoats = (first: number): { n: number; far: boolean; x: number; y: number }[] =>
  FAR_FIRST.map((i) => {
    const { x, y, far } = WING_BERTHS[i];
    return { n: first + i, far, x: x - FRIGATE.ax, y: y - FRIGATE.ay };
  });
/** One of the far ones: dimmer. */
export function dimmed(b: PixelBuffer): PixelBuffer {
  const o = new PixelBuffer(b.w, b.h);
  b.px.forEach((c, i) => (o.px[i] = c ? DIM[c]! : c));
  return o;
}
/** The hangar with all four in it. */
export function wingHangar(no: string, first: number): PixelBuffer {
  const b = emptyWingHangar(no);
  for (const c of wingBoats(first)) {
    const { buf } = parkedKindling(c.n, 'whole');
    b.blit(c.far ? dimmed(buf) : buf, c.x, c.y);
  }
  return b;
}

/** Where K-01 and K-02 lie burnt, both in the first of the wing's hangars: the middle of each one's keel. */
export const WRECK_BERTHS = { 1: WING_BERTHS[2], 2: WING_BERTHS[0] } as const;

/** The straps her crew cut to get her out, hanging from the rack she lay on. */
function cutStraps(b: PixelBuffer, x: number, y: number): void {
  const web = (x: number, y: number, w: number, q: number): void => {
    b.rect(x, y, w, 1, OUTLINE);
    b.rect(x + 1, y, w - 2, 1, DIM[tn(ORANGE, q % 9 < 2 ? 1 : 3)]!);
  };
  for (const [i, t] of TRESTLES.entries()) {
    const len = Math.min([38, 24, 34, 20][i]!, H - 6 - y);
    for (const s of [-1, 1] as const) {
      const at = x + t + s * 20;
      // over the bar's end, swinging a little, frayed where it was cut
      b.rect(at - 5, y - 6, 11, 7, OUTLINE);
      b.rect(at - 4, y - 5, 9, 5, DIM[tn(ORANGE, 3)]!);
      for (let q = 0; q < len - (s > 0 ? 9 : 0); q++)
        web(at - 3 + Math.round(s * 2 * Math.sin(q * 0.16)), y + 1 + q, q > len - 14 ? 7 - 2 * (q % 2) : 7, q); // prettier-ignore
    }
  }
}

/**
 * What the fight over Eden left of one of them. The first is where the two that came home were set down (`WRECK_BERTHS`):
 * without them its racks stand, the lashings cut. The others are empty, their racks down.
 */
export function wreckedHangar(no: string, home = false): PixelBuffer {
  const b = shell(no, true, true);
  if (home) racks(b);
  const seed = no.charCodeAt(0);
  b.px.forEach((c, i) => {
    if (c) b.px[i] = DIM[c]!;
  });
  if (home) for (const { x, y } of Object.values(WRECK_BERTHS)) cutStraps(b, x, y);
  const r = (x: number, y: number, w: number, h: number, c: number): void => b.rect(x, y, w, h, c);
  // the door blown in, space through it
  const holes: (readonly [number, number, number])[] = home ? [[548, 214, 34]] : [[seed % 2 ? 430 : 236, 176, 60], [seed % 4 ? 586 : 480, 226, 34]]; // prettier-ignore
  for (const [hx, hy, wide] of holes)
    for (let j = -wide; j <= wide; j++)
      for (let i = -wide * 1.6; i <= wide * 1.6; i++) {
        const d = Math.hypot(i * 0.7, j) + wide * 0.27 * hash(Math.round(Math.atan2(j, i) * 5), seed, 4); // prettier-ignore
        if (d >= wide - 2) continue;
        const c = d > wide - 7 ? tn(HULL, i + j < 0 ? 1 : 5) : hash(i, j, seed) > 0.988 ? tn(IVORY, 3) : OUTLINE; // prettier-ignore
        b.set(Math.round(hx + i), hy + j, c);
      }
  // a rack come down at one end, a roof beam across it
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    const n = Math.max(Math.abs(x1 - x0), y1 - y0);
    for (let q = 0; q <= n; q++) {
      const [x, y] = [Math.round(x0 + ((x1 - x0) * q) / n), Math.round(y0 + ((y1 - y0) * q) / n)];
      const flat = Math.abs(x1 - x0) > y1 - y0;
      if (flat) {
        r(x, y, 1, w, OUTLINE);
        r(x, y + 1, 1, w >> 1, tn(HULL, 5));
        r(x, y + (w >> 1), 1, (w >> 1) - 1, tn(HULL, 2));
      } else {
        r(x, y, w, 1, OUTLINE);
        r(x + 1, y, w >> 1, 1, tn(HULL, 5));
        r(x + (w >> 1), y, (w >> 1) - 1, 1, tn(HULL, 2));
      }
    }
  };
  if (home) beam(664, 96, 640, H - 16, 11);
  else {
    beam(seed % 4 ? 60 : 300, 156, seed % 4 ? 420 : 660, H - 24, 12);
    beam(seed % 2 ? 560 : 150, 60, seed % 2 ? 500 : 196, H - 14, 11);
  }
  // rubble along the floor
  for (let i = 0; i < 60; i++) {
    const x = 14 + Math.round(hash(i, seed, 5) * (W - 52));
    const w = 8 + Math.round(hash(i, seed, 7) * 26);
    const y = H - 17 - (i % 3) * 6 + (home ? 6 : 0);
    r(x, y, w, 7, OUTLINE);
    r(x + 1, y + 1, w - 2, 3, i % 4 ? tn(HULL, 3) : tn(RUST, 2));
  }
  // one lamp still burns
  const lx = seed % 2 ? 610 : 130;
  r(lx - 7, 12, 14, 5, tn(AMBER, 2));
  for (let j = 0; j < 130; j++)
    for (let i = -6 - (j >> 2); i <= 6 + (j >> 2); i++) {
      const t = HULL.indexOf(b.get(lx + i, 17 + j));
      if (t >= 0 && t < 4 && (i + j) % 2) b.set(lx + i, 17 + j, tn(HULL, t + 1));
    }
  return b;
}
