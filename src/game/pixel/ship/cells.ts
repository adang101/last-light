/**
 * P6: the cutaway around the rooms, in the rooms' pixel style: sealed hull cells (dark, emergency light, frost and
 * drifting debris), restored empty bays (an unlit perspective bay, the same box the rooms are painted in), the hull
 * ring's open deck and its inner wall, the thick deck floors between layers, and the lift (shaft storeys, pit and
 * car). What is round them is the ship herself (../ember/everyday.ts) and the sky (./sky.ts).
 * Sizes follow the colony's contract (src/game/colony/art.ts).
 */
import { AFT_COLUMNS } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  DECK,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  OUTLINE,
  SCREEN,
  STAR,
  SUIT,
} from '../palette';
import { shiftTable } from '../remap';
import { hash } from '../tiles';
import { CELL_H, CELL_W, ROOM_PAD_TOP, fillPoly, finishBox, roomBox, tn } from './box';
import { SPACE_TILE, spaceTile } from './space';

export const SLAB_H = 44;
export const LIFT_W = 112;
export const LIFT_CAR_W = 88;
export const LIFT_CAR_H = 104;

const DARK1 = shiftTable(1, 0, false);
const DARK2 = shiftTable(2, 0, false);

function remapBuf(b: PixelBuffer, t: Uint8Array): void {
  for (let i = 0; i < b.px.length; i++) b.px[i] = t[b.px[i] as number] as number;
}

/** The cell area of a one-cell box (drops the ceiling strip above the cell). */
function cellOf(src: PixelBuffer): PixelBuffer {
  const out = new PixelBuffer(CELL_W, CELL_H);
  out.blit(src, 0, -ROOM_PAD_TOP);
  return out;
}

/** A restored, empty bay: the room box, unlit but for two work lights, swept deck. */
export function emptyCell(): PixelBuffer {
  const box = roomBox({ cells: 1, tier: 1, light: 'cold', lamps: [], bare: true, seed: 3 });
  finishBox(box);
  const b = box.b;
  remapBuf(b, DARK1);
  // two caged work lights on the side walls and their spill
  for (const x of [box.L + 8, box.R - 10]) {
    b.rect(x, box.bt + 4, 3, 4, tn(LAMP, 2));
    b.set(x + 1, box.bt + 5, tn(LAMP, 3));
  }
  // an empty-bay stencil on the back wall: a dashed outline where a module goes
  for (let x = box.bl + 6; x < box.br - 6; x++)
    if ((x >> 2) % 2) {
      b.set(x, box.bt + 12, tn(HAZARD, 0));
      b.set(x, box.bb - 4, tn(HAZARD, 0));
    }
  return cellOf(b);
}

/** A sealed, unrestored hull cell (variant 0..2): dark plate, frost, an emergency lamp and strip, floating debris. */
export function rockCell(v: number): PixelBuffer {
  const box = roomBox({ cells: 1, tier: 1, light: 'cold', lamps: [], bare: true, seed: 11 + v });
  const b = box.b;
  // buckled plates on the back wall, a fallen beam
  for (let i = 0; i < 6; i++) {
    const x = Math.round(box.bl + hash(i, v, 2) * (box.br - box.bl - 20));
    const y = Math.round(box.bt + 6 + hash(i, v, 3) * (box.bb - box.bt - 24));
    fillPoly(
      b,
      [
        [x, y],
        [x + 18, y + 2],
        [x + 16, y + 14],
        [x + 2, y + 12],
      ],
      tn(HULL, 2 + (i % 2)),
    );
    b.line(x, y, x + 18, y + 2, tn(HULL, 4));
  }
  const by = box.bb - 10 - v * 6;
  fillPoly(
    b,
    [
      [box.L + 10, by - 30],
      [box.L + 16, by - 34],
      [box.R - 30, by + 6],
      [box.R - 36, by + 10],
    ],
    tn(OLIVE, 1),
  );
  b.line(box.L + 16, by - 34, box.R - 30, by + 6, tn(OLIVE, 3));
  // frost on the panels
  for (let y = box.T; y < box.B; y++)
    for (let x = box.L; x < box.R; x++) {
      const n = hash(x >> 2, y >> 2, 40 + v) * 0.7 + hash(x, y, 41 + v) * 0.3;
      if (n > 0.86 && (x + y) % 2 === 0) b.set(x, y, tn(IVORY, 1));
    }
  remapBuf(b, DARK2);
  // rime grown in from the cold plate: along the ceiling, in the corners and in drifts on the floor. From far off it is
  // what tells a sealed deck from a hole in the ship
  for (let x = box.L; x < box.R; x++) {
    const side = Math.max(0, 1 - Math.min(x - box.L, box.R - 1 - x) / 26);
    const wave = hash(x >> 3, v, 50) * 0.6 + hash(x >> 1, v, 51) * 0.4;
    const over = Math.round(2 + wave * 5 + side * side * 26);
    const under = Math.round(3 + wave * 6 + side * 12);
    for (let j = 0; j < over; j++)
      if (j < over * 0.45 || (x + j) % 2) b.set(x, box.T + j, tn(HULL, j < 2 ? 5 : 4));
    for (let j = 0; j < under; j++)
      if (j < under * 0.6 || (x + j) % 2) b.set(x, box.B - 2 - j, tn(HULL, j > under - 3 ? 5 : 3));
  }
  // the emergency strip along the back wall's foot, on whatever charge is left: dim, with lengths gone dark
  for (let x = box.bl + 4; x < box.br - 4; x++) {
    const run = Math.floor((x - box.bl) / 14);
    if ((x - box.bl) % 14 > 9 || hash(run, v, 52) < 0.42) continue;
    b.rect(x, box.bb - 3, 1, 2, tn(AMBER, 0));
    if (x % 3) b.set(x, box.bb - 4, tn(AMBER, 1));
  }
  // emergency lamp: red, with its hard-banded spill (kept bright)
  const lx = v === 1 ? box.br - 10 : box.bl + 14;
  // variant 1 has its lamp lit, variant 2 a weak one, variant 0 a dead fitting (no wall of identical red eyes)
  const glow: (readonly [number, number])[] =
    v === 1
      ? [
          [16, tn(ALERT, 0)],
          [7, tn(ALERT, 1)],
        ]
      : v === 2
        ? [[9, tn(ALERT, 0)]]
        : [];
  for (const [r, c] of glow)
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        if (Math.hypot(i, j * 1.3) > r) continue;
        const x = lx + i;
        const y = box.bt + 6 + j;
        if ((x + y) % 2 && r > 8) continue;
        b.set(x, y, c);
      }
  b.rect(lx - 2, box.bt + 4, 5, 3, v === 0 ? tn(HULL, 3) : tn(ALERT, v === 1 ? 2 : 1));
  // drifting debris
  for (let i = 0; i < 7; i++) {
    const x = Math.round(box.L + 10 + hash(i, v, 8) * (box.R - box.L - 20));
    const y = Math.round(box.T + 30 + hash(i, v, 9) * 80);
    b.rect(x - 1, y - 1, 4, 3, OUTLINE);
    b.rect(x, y, 2, 1, tn(HULL, 3));
  }
  // sealed: hazard chevrons across the cut front
  for (let x = box.L; x <= box.R; x++) {
    b.set(x, box.B - 1, ((x >> 2) & 1) === 0 ? tn(HAZARD, 0) : OUTLINE);
  }
  return cellOf(b);
}

/** A hull ring cell: an open deck along the bottom, transparent above (the backdrop's windows show through). */
export function surfaceCell(): PixelBuffer {
  const b = new PixelBuffer(CELL_W, CELL_H);
  const y0 = CELL_H - 10;
  b.rect(0, y0, CELL_W, 10, tn(DECK, 2));
  b.hline(0, CELL_W - 1, y0, tn(DECK, 4));
  b.hline(0, CELL_W - 1, y0 + 1, tn(DECK, 3));
  for (let x = 0; x < CELL_W; x += 22) b.vline(x, y0 + 2, CELL_H - 2, tn(DECK, 1));
  b.hline(0, CELL_W - 1, CELL_H - 2, tn(OLIVE, 2));
  b.hline(0, CELL_W - 1, CELL_H - 1, OUTLINE);
  // deck lamps in the floor every half cell
  for (const x of [40, 128]) b.rect(x, y0 + 4, 6, 2, tn(AMBER, 1));
  return b;
}

/** The deck floor between two layers, one cell wide (tiles): ribbed plate, a girder, cable trays. */
export function slab(): PixelBuffer {
  const b = new PixelBuffer(CELL_W, SLAB_H);
  b.rect(0, 0, CELL_W, SLAB_H, tn(HULL, 1));
  // the walking deck's underside and the girder
  b.rect(0, 0, CELL_W, 6, tn(DECK, 2));
  b.hline(0, CELL_W - 1, 5, tn(DECK, 0));
  for (let x = 0; x < CELL_W; x += 4) b.set(x, 2, tn(DECK, 3));
  b.rect(0, 8, CELL_W, 12, tn(OLIVE, 2));
  b.hline(0, CELL_W - 1, 8, tn(OLIVE, 4));
  b.hline(0, CELL_W - 1, 9, tn(OLIVE, 3));
  b.hline(0, CELL_W - 1, 19, tn(OLIVE, 0));
  for (let x = 6; x < CELL_W; x += 22) {
    b.rect(x, 10, 10, 8, tn(OLIVE, 1));
    b.hline(x, x + 9, 10, tn(OLIVE, 0));
    b.set(x + 1, 11, tn(OLIVE, 3));
    b.set(x + 8, 11, tn(OLIVE, 3));
  }
  // cable trays and conduits
  b.rect(0, 22, CELL_W, 3, tn(SUIT, 2));
  for (let x = 2; x < CELL_W; x += 7) b.rect(x, 22, 3, 1, tn(SUIT, 0));
  for (const [y, r] of [
    [28, HULL],
    [33, OLIVE],
  ] as const) {
    b.hline(0, CELL_W - 1, y - 1, OUTLINE);
    b.hline(0, CELL_W - 1, y, tn(r, 4));
    b.hline(0, CELL_W - 1, y + 1, tn(r, 2));
    b.hline(0, CELL_W - 1, y + 2, OUTLINE);
  }
  // ribs and the ceiling plate of the deck below
  for (let x = 10; x < CELL_W; x += 44) {
    b.rect(x, 20, 4, SLAB_H - 22, tn(HULL, 2));
    b.vline(x, 20, SLAB_H - 3, tn(HULL, 4));
  }
  b.rect(0, SLAB_H - 6, CELL_W, 6, tn(HULL, 2));
  b.hline(0, CELL_W - 1, SLAB_H - 6, tn(HULL, 3));
  for (let x = 0; x < CELL_W; x += 6)
    b.set(x + 3, SLAB_H - 3, (x / 6) % 5 ? tn(HULL, 0) : tn(AMBER, 0));
  b.hline(0, CELL_W - 1, SLAB_H - 1, OUTLINE);
  return b;
}

// --- the lift -------------------------------------------------------------------------------------------------
function shaftWall(b: PixelBuffer, y0: number, y1: number): void {
  b.rect(0, y0, LIFT_W, y1 - y0, tn(HULL, 1));
  // back wall of the shaft, guide rails, counterweight cables
  b.rect(10, y0, LIFT_W - 20, y1 - y0, tn(HULL, 2));
  for (let y = y0; y < y1; y++) {
    if ((y - y0) % 30 === 0) b.hline(10, LIFT_W - 11, y, tn(HULL, 1));
    b.set(14, y, tn(HULL, 4));
    b.set(15, y, tn(HULL, 3));
    b.set(LIFT_W - 15, y, tn(HULL, 4));
    b.set(LIFT_W - 16, y, tn(HULL, 3));
    b.set(30, y, tn(SUIT, 2));
    b.set(LIFT_W - 30, y, tn(SUIT, 2));
  }
  b.vline(9, y0, y1 - 1, OUTLINE);
  b.vline(LIFT_W - 10, y0, y1 - 1, OUTLINE);
  // side frame with hazard stripes
  for (const x0 of [0, LIFT_W - 9])
    for (let y = y0; y < y1; y++) {
      b.hline(x0, x0 + 8, y, tn(HULL, 2));
      b.set(x0 + (x0 ? 1 : 7), y, ((y >> 3) & 1) === 0 ? tn(HAZARD, 1) : tn(SUIT, 1));
    }
}

/** One storey of the shaft: LIFT_W x (SLAB_H + CELL_H); the top SLAB_H crosses a deck. */
export function liftShaft(): PixelBuffer {
  const b = new PixelBuffer(LIFT_W, SLAB_H + CELL_H);
  shaftWall(b, 0, SLAB_H + CELL_H);
  // the landing: a door frame at the layer and a call panel
  const y0 = SLAB_H;
  b.rect(16, y0 + CELL_H - 2, LIFT_W - 32, 2, tn(HAZARD, 1));
  b.rect(LIFT_W - 9, y0 + 60, 6, 10, tn(HULL, 3));
  b.set(LIFT_W - 7, y0 + 63, tn(AMBER, 2));
  b.set(LIFT_W - 7, y0 + 66, tn(SCREEN, 3));
  // a deck number lamp
  b.rect(46, y0 + 6, 20, 6, tn(HULL, 0));
  b.hline(48, 63, y0 + 8, tn(AMBER, 1));
  return b;
}

export function liftPit(): PixelBuffer {
  const b = new PixelBuffer(LIFT_W, SLAB_H);
  shaftWall(b, 0, SLAB_H);
  b.rect(10, 14, LIFT_W - 20, SLAB_H - 14, tn(HULL, 0));
  for (const x of [26, LIFT_W - 36]) {
    b.rect(x, 18, 10, 16, tn(OLIVE, 2));
    b.hline(x, x + 9, 18, tn(OLIVE, 4));
    for (let y = 21; y < 33; y += 3) b.hline(x + 1, x + 8, y, tn(OLIVE, 0));
  }
  b.rect(10, 12, LIFT_W - 20, 2, tn(HAZARD, 1));
  b.hline(0, LIFT_W - 1, SLAB_H - 1, OUTLINE);
  return b;
}

/** The car: a caged platform with a roof lamp; riders are drawn over it. */
export function liftCar(): PixelBuffer {
  const W = LIFT_CAR_W;
  const H = LIFT_CAR_H;
  const b = new PixelBuffer(W, H);
  // back panel (dim interior), roof, floor
  b.rect(0, 0, W, H, OUTLINE);
  b.rect(2, 8, W - 4, H - 16, tn(HULL, 2));
  for (let x = 8; x < W - 6; x += 14) b.vline(x, 10, H - 10, tn(HULL, 1));
  // roof with the winch shackle and a lamp
  b.rect(1, 1, W - 2, 7, tn(OLIVE, 2));
  b.hline(1, W - 2, 1, tn(OLIVE, 4));
  b.rect(W / 2 - 4, -1, 8, 3, tn(HULL, 4));
  b.rect(W / 2 - 8, 8, 16, 2, tn(LAMP, 3));
  fillPoly(
    b,
    [
      [W / 2 - 8, 10],
      [W / 2 + 8, 10],
      [W / 2 + 22, H - 10],
      [W / 2 - 22, H - 10],
    ],
    tn(HULL, 3),
  );
  // floor plate with hazard edge
  b.rect(1, H - 9, W - 2, 8, tn(DECK, 3));
  b.hline(1, W - 2, H - 9, tn(DECK, 4));
  for (let x = 1; x < W - 1; x++)
    b.set(x, H - 3, ((x >> 2) & 1) === 0 ? tn(HAZARD, 1) : tn(SUIT, 1));
  // side cage bars
  for (const x of [1, W - 4]) {
    b.rect(x, 8, 3, H - 16, tn(OLIVE, 3));
    b.vline(x, 8, H - 9, tn(OLIVE, 4));
  }
  for (let y = 18; y < H - 12; y += 14) {
    b.hline(1, 5, y, tn(OLIVE, 3));
    b.hline(W - 6, W - 2, y, tn(OLIVE, 3));
  }
  b.rect(W - 12, 40, 5, 8, tn(HULL, 4));
  b.set(W - 10, 42, tn(SCREEN, 3));
  b.set(W - 10, 45, tn(AMBER, 2));
  return b;
}

// --- the hull ring's wall -----------------------------------------------------------------------------------------
/** Where the lift stands on the ring: in the middle of the bulkhead, one cell wide, after the aft columns. */
const LIFT_X = AFT_COLUMNS * CELL_W + (CELL_W - LIFT_W) / 2;

/**
 * The hull ring's inner wall with its big windows, CELL_H high and `w` wide, the lift's landing amidships. `open`
 * leaves the panes empty, for a sky that is not Eden's to stand behind (the opening's: src/game/opening/OpeningSky.ts).
 */
export function ringWall(w: number, open = false): PixelBuffer {
  const b = new PixelBuffer(w, CELL_H);
  const tile = open ? null : spaceTile();
  b.rect(0, 0, w, CELL_H, tn(HULL, 2));
  b.hline(0, w - 1, 0, OUTLINE);
  b.rect(0, 1, w, 6, tn(HULL, 1));
  for (let x = 0; x < w; x += 6) b.set(x, 3, tn(HULL, 3));
  for (let x = 30; x + 120 < w; x += 176) {
    const wx = x + 20;
    const wy = 22;
    const ww = 120;
    const wh = 68;
    b.rect(wx - 4, wy - 4, ww + 8, wh + 8, OUTLINE);
    b.rect(wx - 3, wy - 3, ww + 6, wh + 6, tn(HULL, 4));
    b.rect(wx - 2, wy - 2, ww + 4, wh + 4, tn(HULL, 1));
    for (let j = 0; j < wh; j++)
      for (let i = 0; i < ww; i++) {
        // Eden fills the lower part of the hull ring's windows
        const yy = SPACE_TILE.horizon - 50 + j;
        b.set(wx + i, wy + j, tile?.get((wx + i) % tile.w, Math.min(tile.h - 1, yy)) ?? 0);
      }
    b.rect(wx + ww / 2 - 1, wy, 3, wh, tn(HULL, 3));
    b.vline(wx + ww / 2 - 1, wy, wy + wh - 1, tn(HULL, 5));
    b.line(wx + 4, wy + 10, wx + 14, wy + 2, tn(STAR, 0));
  }
  // conduit along the bottom of the wall
  b.hline(0, w - 1, CELL_H - 20, tn(OLIVE, 4));
  b.rect(0, CELL_H - 19, w, 3, tn(OLIVE, 2));
  b.hline(0, w - 1, CELL_H - 16, OUTLINE);
  // the lift's landing
  const land = new PixelBuffer(LIFT_W, CELL_H);
  shaftWall(land, 0, CELL_H);
  land.rect(16, CELL_H - 4, LIFT_W - 32, 2, tn(HAZARD, 1));
  b.blit(land, LIFT_X, 0);
  return b;
}
