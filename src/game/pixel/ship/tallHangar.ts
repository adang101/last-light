/**
 * The Hangar as the 24 by 7 ship has it (bible: "The rooms follow the ship: 24 by 7 round the gun"): four cells long, two
 * decks tall, one open space. A great door in the back wall with the hangar's number over it, a crane under the roof,
 * galleries and ladders on both sides at the deck lines. What it holds stands on berths, two to a level, from the
 * floor up: a level more with each tier (`berthsAt`, `stow`); the craft are pictures of their own (./hangarCraft.ts),
 * and so are the rack or cradle under them (`hangarFitting`), which follow what stands there.
 * The same space is scenery twice: as the yard fitted it for the wing, and as the fight over Eden left it.
 * DOM-free and deterministic.
 */
import { HANGAR_COLUMNS, HANGAR_DECKS } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import { ALERT, AMBER, DECK, GREEN, HAZARD, HULL, IVORY, LAMP, OLIVE, ORANGE, OUTLINE, RUST, SCREEN } from '../palette'; // prettier-ignore
import { stencil, stencilWidth, tn } from '../ember/marks';
import { shiftTable } from '../remap';
import { hash } from '../tiles';
import { CELL_H, CELL_W, ROOM_PAD_TOP as PAD_TOP } from './box';
import { SLAB_H } from './cells';
import { CRADLE, parkedKindling, parkedLantern, parkedFlint, parkedUnit, rackedKindling, type Craft, type KindlingState } from './hangarCraft'; // prettier-ignore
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
  /** The gallery's floor, at the deck line, and how far it reaches in from each side. */
  galleries: [CELL_H + 14],
  reach: 46,
  /** The levels craft stand on: the floor, and the gantry over it. */
  levels: [H - 14, 150],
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
export const berthsAt = (tier: number): number => Math.max(1, Math.min(3, tier)) * 2;

export interface Stowed<T extends Load = Load> {
  load: T;
  /** The craft's foot in the room. */
  x: number;
  y: number;
}
/**
 * Where each thing stands: the largest first, two berths at a time: aft on the floor, forward on the floor, then the
 * gantry. A Kindling takes the floor's middle for her whole length, and what else there is room for stands at its ends.
 * What does not fit is left out.
 */
export function stow<T extends Load>(tier: number, loads: readonly T[]): Stowed<T>[] {
  const out: Stowed<T>[] = [];
  const free = berthsAt(tier);
  const [floor, gantry] = TALL_HANGAR.levels;
  const quarter = W >> 2;
  const pairs = [
    [quarter, floor],
    [W - quarter, floor],
    [quarter, gantry],
  ] as const;
  let at = 0;
  let long = false;
  for (const load of [...loads].sort((a, b) => LOAD_BERTHS[b.kind] - LOAD_BERTHS[a.kind])) {
    const n = LOAD_BERTHS[load.kind];
    if (at + n > free) continue;
    if (n === 4) {
      long = true;
      out.push({ load, x: W >> 1, y: floor - CRADLE });
    } else if (long) {
      const end = n > 1 ? [110] : [66, W - 66];
      out.push({ load, x: end[at % 2 === 0 || n > 1 ? 0 : 1]!, y: floor });
    } else {
      const [x, y] = pairs[at >> 1]!;
      out.push({ load, x: n > 1 ? x : x + (at % 2 ? 66 : -66), y });
    }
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
/** What holds the craft on the two lowest levels, clear round it: the rack between them, or a Kindling's cradle. */
export type Fitting = 'rack' | 'cradle';
export const fittingOf = (tier: number, loads: readonly Load[]): Fitting | null =>
  stow(tier, loads).some((s) => s.load.kind === 'kindling') ? 'cradle' : tier >= 2 ? 'rack' : null;
/** The same in a picture as large as the hangar. */
export function hangarFitting(f: Fitting): PixelBuffer {
  const b = new PixelBuffer(W, H);
  if (f === 'rack') rack(b, TALL_HANGAR.levels[1]);
  else cradle(b, W >> 1, TALL_HANGAR.levels[0], 130);
  return b;
}

const DIM = shiftTable(1, 0, false);

/** The plate over the door, and where it hangs in the picture. */
export const NUMBER = { x: (W - 76) >> 1, y: 46, w: 76, h: 59 } as const;
/** The Hangar's number on its plate. */
export function hangarNumber(no: string, dark = false): PixelBuffer {
  const { w, h } = NUMBER;
  const b = new PixelBuffer(w, h);
  b.rect(0, 0, w, h, OUTLINE);
  b.rect(1, 1, w - 2, h - 2, tn(HULL, 3));
  b.rect(1, 1, w - 2, 2, tn(HULL, 5));
  const k = no.length > 1 ? 6 : 9;
  const x = (w - stencilWidth(no, k)) >> 1;
  stencil(b, no, x, (h - k * 5) >> 1, tn(IVORY, dark ? 1 : 5), k);
  return b;
}

/** The space itself: walls, door, number, crane, galleries, floor. */
function shell(no: string, dark: boolean): PixelBuffer {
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
  const [dx, dy, dw, dh] = [54, 116, W - 108, H - 174];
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
  const tx = dark ? 286 : 74;
  r(tx - 22, 16, 44, 32, OUTLINE);
  r(tx - 21, 17, 42, 30, tn(HULL, 5));
  r(tx - 14, 26, 28, 12, tn(HULL, 2));
  r(tx - 1, 48, 2, 26, tn(HULL, 5));
  r(tx - 6, 73, 12, 8, OUTLINE);
  r(tx - 5, 74, 10, 5, c(2));
  // the number, on its own plate over the door
  b.blit(hangarNumber(no, dark), NUMBER.x, NUMBER.y);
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

/** A rack across the hangar at a level, hung from the roof. */
function rack(b: PixelBuffer, y: number): void {
  const [x0, x1] = [48, W - 48];
  for (const x of [58, W >> 1, W - 64]) {
    const from = x === W >> 1 ? 106 : 40;
    b.rect(x, from, 5, y - from, OUTLINE);
    b.rect(x + 1, from, 2, y - from, tn(HULL, 5));
  }
  b.rect(x0, y, x1 - x0, 10, OUTLINE);
  b.rect(x0 + 1, y + 1, x1 - x0 - 2, 4, tn(HAZARD, 1));
  b.rect(x0 + 1, y + 5, x1 - x0 - 2, 4, tn(HAZARD, 0));
}
/** The cradle: two trestles with a bar each. */
function cradle(b: PixelBuffer, x: number, floor: number, half: number): void {
  const y = floor - CRADLE + 4;
  for (const s of [-1, 1]) {
    const at = x + s * Math.round(half * 0.6);
    b.rect(at - 16, y - 12, 32, 7, OUTLINE);
    b.rect(at - 15, y - 11, 30, 4, tn(HAZARD, 1));
    for (const q of [-13, 7]) {
      b.rect(at + q, y - 5, 7, CRADLE + 6, OUTLINE);
      b.rect(at + q + 1, y - 5, 3, CRADLE + 5, tn(HULL, 5));
    }
    b.rect(at - 12, y + 20, 24, 4, OUTLINE);
    b.rect(at - 12, y + 21, 24, 2, tn(HULL, 4));
  }
}

/** A Hangar the player has built, by its number and tier, without what holds its craft (`hangarFitting`) but for the top rack. */
export function tallHangar(no: string, tier: number): PixelBuffer {
  const b = shell(no, false);
  if (tier >= 3) rack(b, TALL_HANGAR.levels[1]);
  workshop(b, tier);
  // carts and bottles along the wall
  const x0 = (W >> 1) - 20;
  b.rect(x0, H - 48, 40, 16, OUTLINE);
  b.rect(x0 + 1, H - 47, 38, 6, tn(ALERT, 1));
  b.rect(x0 + 1, H - 41, 38, 8, tn(HULL, 3));
  for (const x of [x0 + 5, x0 + 30]) b.rect(x, H - 34, 6, 5, OUTLINE);
  return b;
}
/**
 * What a working bay keeps along its walls, so that an empty one is a place between flights: two berths painted on the
 * deck, a bench and its tools, drums and a hose; from tier 2 a fuel line up the wall, from tier 3 a second trolley.
 */
function workshop(b: PixelBuffer, tier: number): void {
  const r = (x: number, y: number, w: number, h: number, c: number): void => b.rect(x, y, w, h, c);
  const f = H - 50;
  // the berths: corner marks and a line down the middle
  for (const x of [98, W - 98]) {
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
  // drums and a hose on its reel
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
    r(262, 16, 44, 32, OUTLINE);
    r(263, 17, 42, 30, tn(HULL, 5));
    r(270, 26, 28, 12, tn(HULL, 2));
    r(283, 48, 2, 14, tn(HULL, 5));
    r(278, 61, 12, 8, OUTLINE);
    r(279, 62, 10, 5, tn(HAZARD, 2));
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
  if (f) b.blit(hangarFitting(f), 0, 0);
  for (const s of stow(tier, loads)) {
    const c = craftOf(s.load);
    b.blit(c.buf, s.x - c.ax, s.y - c.ay);
  }
  return b;
}

/** Where the wing's Kindlings stand in one of its hangars: side by side along the floor. */
export const WING_BERTHS = [0, 1, 2, 3].map((i) => [88 + i * CELL_W, H - 14] as const);
/** One of the wing's four hangars as the yard fitted them, its boats out. */
export function emptyWingHangar(no: string): PixelBuffer {
  return shell(no, false);
}
/** The four that stand in it, nose out, `first` the lowest number, each with its corner in the hangar. */
export const wingBoats = (first: number): { n: number; b: PixelBuffer; x: number; y: number }[] =>
  WING_BERTHS.map(([x, y], i) => {
    const c = rackedKindling(first + i);
    return { n: first + i, b: c.buf, x: x - c.ax, y: y - c.ay };
  });
/** The hangar with all four in it. */
export function wingHangar(no: string, first: number): PixelBuffer {
  const b = emptyWingHangar(no);
  for (const c of wingBoats(first)) b.blit(c.b, c.x, c.y);
  return b;
}

/** The cradle her crew cut her out of: straps hanging from the trestles, their other ends on the deck. */
function cutCradle(b: PixelBuffer, x: number, floor: number): void {
  const c = new PixelBuffer(b.w, b.h);
  cradle(c, x, floor, 130);
  const web = (x: number, y: number, w: number, h: number, q: number): void => {
    c.rect(x, y, w, h, OUTLINE);
    const t = tn(ORANGE, q % 9 < 2 ? 1 : 3);
    if (w === 1) c.rect(x, y + 1, w, h - 2, t);
    else c.rect(x + 1, y, w - 2, h, t);
  };
  // over the bar's end and down beside the leg, swinging a little, frayed where it was cut
  const strap = (at: number, side: 1 | -1, y: number, len: number): void => {
    c.rect(side > 0 ? at + 6 : at - 22, y - 1, 17, 6, OUTLINE);
    c.rect(side > 0 ? at + 6 : at - 21, y, 15, 4, tn(ORANGE, 3));
    for (let q = 0; q < len; q++) {
      const x = at + side * 19 - 3 + Math.round(side * 2 * Math.sin(q * 0.16));
      web(x, y + 3 + q, q > len - 5 ? 7 - 2 * (q % 2) : 7, 1, q);
    }
  };
  for (const s of [-1, 1] as const) {
    const at = x + s * 78;
    const y = floor - CRADLE - 8;
    strap(at, -1, y, s < 0 ? 40 : 25);
    strap(at, 1, y, s < 0 ? 22 : 36);
    // the piece that fell, on the deck behind
    for (let q = 0; q < 46; q++)
      web(x - s * 34 - 23 + q, floor - 26 - Math.round(2.5 * Math.sin(q * 0.2 + s)), 1, 6, q);
  }
  for (let i = 0; i < c.px.length; i++) if (c.px[i]) b.px[i] = DIM[c.px[i]!]!;
}

/**
 * What the fight over Eden left of one of them. `berths` are the Kindlings whose hangar it was, K-01 aft and K-02
 * forward; those in `here` lie burnt on its deck, the others have been `taken` out of it for good.
 */
export function wreckedHangar(
  no: string,
  berths: readonly (1 | 2)[] = [],
  here: readonly (1 | 2)[] = berths,
): PixelBuffer {
  const b = shell(no, true);
  const lost = berths.length > 0;
  const seed = no.charCodeAt(0);
  b.px.forEach((c, i) => {
    if (c) b.px[i] = DIM[c]!;
  });
  const r = (x: number, y: number, w: number, h: number, c: number): void => b.rect(x, y, w, h, c);
  // the door blown in, space through it
  const [hx, hy] = [seed % 2 ? W - 214 : 214, lost ? 150 : 170];
  for (let j = -60; j <= 60; j++)
    for (let i = -72; i <= 72; i++) {
      const d = Math.hypot(i * 0.85, j) + 16 * hash(Math.round(Math.atan2(j, i) * 5), seed, 4);
      if (d >= 58) continue;
      const c = d > 53 ? tn(HULL, i + j < 0 ? 1 : 5) : hash(i, j, seed) > 0.988 ? tn(IVORY, 3) : OUTLINE; // prettier-ignore
      b.set(hx + i, hy + j, c);
    }
  // a rack come down at one end, a roof beam across it
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    for (let q = 0; q <= y1 - y0; q++) {
      const x = Math.round(x0 + ((x1 - x0) * q) / (y1 - y0));
      r(x, y0 + q, w, 1, OUTLINE);
      r(x + 1, y0 + q, w >> 1, 1, tn(HULL, 5));
      r(x + (w >> 1), y0 + q, (w >> 1) - 1, 1, tn(HULL, 2));
    }
  };
  if (lost) {
    for (const k of berths) {
      const x = k === 1 ? W >> 2 : W - (W >> 2);
      if (!here.includes(k)) cutCradle(b, x - 16, H - 16);
      else {
        // she lies on her belly, off her trestles
        const c = parkedKindling(k, 'burnt');
        b.blit(c.buf, x - c.ax, H - 10 - c.ay);
      }
    }
    beam(330, 120, 374, H - 16, 12);
  } else {
    beam(seed % 4 ? 250 : 96, 100, seed % 4 ? 150 : 210, H - 16, 13);
    beam(560, H - 90, 596, H - 14, 9);
  }
  // rubble along the floor
  for (let i = 0; i < 68; i++) {
    const x = 14 + Math.round(hash(i, seed, 5) * (W - 52));
    const w = 8 + Math.round(hash(i, seed, 7) * 26);
    const y = H - 17 - (i % 3) * 6 + (lost ? 6 : 0);
    r(x, y, w, 7, OUTLINE);
    r(x + 1, y + 1, w - 2, 3, i % 4 ? tn(HULL, 3) : tn(RUST, 2));
  }
  // one lamp still burns
  const lx = seed % 2 ? 96 : 250;
  r(lx - 7, 12, 14, 5, tn(AMBER, 2));
  for (let j = 0; j < 130; j++)
    for (let i = -6 - (j >> 2); i <= 6 + (j >> 2); i++) {
      const t = HULL.indexOf(b.get(lx + i, 17 + j));
      if (t >= 0 && t < 4 && (i + j) % 2) b.set(lx + i, 17 + j, tn(HULL, t + 1));
    }
  return b;
}
