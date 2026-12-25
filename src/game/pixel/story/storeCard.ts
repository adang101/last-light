/**
 * M4i: the Store's header scene (180 x 60 art px, contract src/game/store/art.ts): the Ember's cryo stores. Racks of the
 * same canisters the packs show, frost on the shelves, a porthole on Eden, and a crew member at the hatch counter with
 * a slate and one canister set out. A ship's store room, not a shop: no signs, no prices, nobody selling. DOM-free and
 * deterministic.
 */
import { STORE_HEADER } from '../../store/art';
import { PixelBuffer, outline } from '../buffer';
import { canister } from '../icons/storeIcons';
import {
  ARMOR,
  CRATE,
  DECK,
  FABRIC,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OUTLINE,
  SCREEN,
  VISOR,
  WARM,
} from '../palette';
import { colonistFrame, colonistLook } from '../ship/colonist';
import { SPACE_TILE, spaceTile } from '../ship/space';
import { Sheet, disc, hash, tn } from './actTwoCards';

const W = STORE_HEADER.w / 2;
const H = STORE_HEADER.h / 2;
/** Where the wall meets the deck. */
const DECK_Y = 47;
/** Whose face keeps the stores (a colonist's look comes from their id): nobody named. */
const KEEPER = 'store.keeper.2';

/** A canister on a rack at a distance: the pack's, a third of the size. */
function flask(b: PixelBuffer, x: number, y: number, dim: boolean): void {
  const k = dim ? 1 : 0;
  b.rect(x + 1, y, 2, 1, tn(ARMOR, 4 - k));
  b.rect(x, y + 1, 4, 1, tn(IVORY, 4 - k));
  b.rect(x, y + 2, 4, 5, tn(VISOR, 2 - k));
  b.vline(x + 1, y + 2, y + 5, tn(VISOR, 3 - k));
  b.rect(x, y + 7, 4, 1, tn(IVORY, 3 - k));
}

function rack(b: PixelBuffer, x0: number, x1: number): void {
  b.rect(x0 - 1, 7, x1 - x0 + 3, DECK_Y - 6, OUTLINE);
  b.rect(x0, 8, x1 - x0 + 1, DECK_Y - 8, tn(HULL, 0));
  for (const [row, y] of [11, 23, 35].entries()) {
    // the shelf's cold light on the back plate
    b.rect(x0 + 2, y - 2, x1 - x0 - 3, 11, tn(VISOR, 0));
    for (let x = x0 + 4, i = 0; x + 4 < x1 - 1; x += 6, i++) {
      if (hash(i, row, 41 + x0) < 0.16) continue; // stock goes out: some places stand empty
      flask(b, x, y, row === 2);
    }
    b.rect(x0, y + 8, x1 - x0 + 1, 3, tn(ARMOR, 1));
    b.hline(x0, x1, y + 8, tn(ARMOR, 3));
    // frost along the shelf's edge
    for (let x = x0 + 1; x < x1; x++)
      if (hash(x >> 1, row, 42) < 0.38) b.set(x, y + 8, tn(IVORY, 4));
  }
  for (const x of [x0, x1 - 1]) {
    b.rect(x, 8, 2, DECK_Y - 8, tn(ARMOR, 2));
    b.vline(x, 8, DECK_Y - 1, tn(ARMOR, 3));
  }
}

function wall(b: PixelBuffer): void {
  b.rect(0, 0, W, DECK_Y, tn(HULL, 2));
  // plates and their seams
  for (let x = 0; x < W; x += 30) {
    b.vline(x, 5, DECK_Y - 1, tn(HULL, 1));
    b.vline(x + 1, 5, DECK_Y - 1, tn(HULL, 3));
    for (const y of [9, 42]) b.set(x + 4, y, tn(HULL, 4));
  }
  b.rect(0, DECK_Y - 4, W, 4, tn(HULL, 1));
  b.hline(0, W - 1, DECK_Y - 4, tn(HULL, 3));
  // the ceiling run: a beam, a coolant pipe with its bands
  b.rect(0, 0, W, 4, tn(HULL, 0));
  b.hline(0, W - 1, 4, tn(HULL, 4));
  b.rect(0, 1, W, 2, tn(ARMOR, 3));
  b.hline(0, W - 1, 1, tn(ARMOR, 4));
  for (let x = 12; x < W; x += 34) b.rect(x, 0, 3, 4, tn(SCREEN, 2));
  // the deck
  for (let y = DECK_Y; y < H; y++)
    for (let x = 0; x < W; x++) {
      const seam = (x + (y - DECK_Y) * 2) % 26 === 0;
      b.set(x, y, tn(DECK, y === DECK_Y ? 4 : seam ? 1 : hash(x >> 2, y, 43) < 0.12 ? 3 : 2));
    }
}

/** A lamp on the beam and what it lights: the wall in two hard steps, then the deck. */
function lamp(b: PixelBuffer, x: number): void {
  for (let y = 5; y < DECK_Y - 4; y++) {
    const h = 5 + (y - 5) * 0.42;
    for (let i = Math.round(x - h); i <= x + h; i++) {
      if (b.get(i, y) !== tn(HULL, 2)) continue;
      if (Math.abs(i - x) < h * 0.6 || (i + y) % 2 === 0) b.set(i, y, tn(WARM, 0));
    }
  }
  b.rect(x - 6, 4, 13, 3, OUTLINE);
  b.rect(x - 5, 4, 11, 2, tn(LAMP, 2));
  b.hline(x - 4, x + 4, 5, tn(LAMP, 3));
}

function porthole(b: PixelBuffer, cx: number, cy: number): void {
  const t = spaceTile();
  disc(b, cx, cy, 14, 14, () => OUTLINE);
  disc(b, cx, cy, 13, 13, (x, y) => (x + y < cx + cy - 6 ? tn(ARMOR, 4) : tn(ARMOR, 2)));
  disc(b, cx, cy, 10.5, 10.5, () => OUTLINE);
  disc(b, cx, cy, 9.5, 9.5, (x, y) =>
    t.get((x + 60) % SPACE_TILE.w, SPACE_TILE.horizon + y - cy + 6),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    b.set(Math.round(cx + Math.cos(a) * 12), Math.round(cy + Math.sin(a) * 12), tn(ARMOR, 5));
  }
}

function crate(b: PixelBuffer, x: number, y: number, w: number, h: number): void {
  const t = new PixelBuffer(W, H);
  t.rect(x, y, w, h, tn(CRATE, 2));
  t.hline(x, x + w - 1, y, tn(CRATE, 4));
  t.vline(x, y, y + h - 1, tn(CRATE, 3));
  t.vline(x + w - 1, y + 1, y + h - 1, tn(CRATE, 1));
  t.rect(x + 1, y + (h >> 1), w - 2, 2, tn(HAZARD, 0));
  for (const i of [x + 3, x + w - 5]) t.rect(i, y, 2, h, tn(CRATE, 1));
  outline(t, OUTLINE);
  b.blit(t, 0, 0);
}

export function storeHeader(): PixelBuffer {
  const b = new Sheet(W, H);
  wall(b);
  lamp(b, 140);
  rack(b, 5, 68);
  porthole(b, 90, 24);
  // the shelf behind the counter: folded blankets for whoever wakes, two boxes
  b.rect(158, 14, 22, 2, tn(ARMOR, 3));
  b.hline(158, 179, 16, OUTLINE);
  for (const [i, x] of [160, 169].entries()) {
    b.rect(x - 1, 7, 9, 7, OUTLINE);
    for (let k = 0; k < 3; k++) b.rect(x, 8 + k * 2, 7, 1, tn(FABRIC, 4 - i));
    for (let k = 0; k < 3; k++) b.rect(x, 9 + k * 2, 7, 1, tn(FABRIC, 2 - i));
  }
  // whoever keeps the stores, behind the counter
  const keeper = colonistFrame(colonistLook(KEEPER, 'jumpsuit'), 'idle', 0);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < keeper.w; x++) {
      const c = keeper.get(keeper.w - 1 - x, y);
      if (c && y - 12 < 37) b.set(126 + x, y - 12, c);
    }
  // the counter: a steel top on a hull-plate front
  b.rect(114, 37, W - 114, 3, OUTLINE);
  b.rect(115, 37, W - 115, 2, tn(ARMOR, 4));
  b.hline(115, W - 1, 37, tn(ARMOR, 5));
  b.rect(117, 40, W - 117, 15, OUTLINE);
  b.rect(118, 40, W - 118, 14, tn(HULL, 3));
  b.hline(118, W - 1, 40, tn(HULL, 1));
  for (let x = 118; x < W; x += 21) {
    b.rect(x + 2, 43, 17, 9, tn(HULL, 2));
    b.hline(x + 2, x + 18, 43, tn(HULL, 1));
    b.hline(x + 2, x + 18, 51, tn(HULL, 4));
  }
  // one canister set out, and the slate it is signed for on
  canister(b, 119, 37 - 22);
  b.rect(159, 33, 14, 4, OUTLINE);
  b.rect(160, 34, 12, 2, tn(SCREEN, 2));
  b.hline(161, 168, 34, tn(SCREEN, 3));
  b.rect(158, 36, 16, 1, tn(GUN, 3));
  // crates waiting to be put away
  crate(b, 73, 44, 17, 11);
  crate(b, 93, 47, 12, 8);
  return b;
}
