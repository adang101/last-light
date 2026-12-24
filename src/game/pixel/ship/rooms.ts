/**
 * P6: every room of the *Ember* as a pixel cutaway (bible: Pixel art direction, P6). One perspective box painter
 * (./box) for all of them, with per-room dressing; each type has its own furniture, machines and light colour, and the
 * tiers visibly upgrade: tier 1 is bare patched plate with a hazard stripe and few lamps, tier 2 adds the wainscot,
 * more lamps and more equipment, tier 3 is the refit in salvaged Aegis alloy (pearl inlay along the frame, a teal seam,
 * three teal pips) with each room's own tier 3 piece.
 *
 * A room is two layers: `base` (the module, windows left transparent for the parallax starfield) and `fg`, a few dark
 * foreground pieces that overlap the frame and are drawn in front of the crew, shifted against the camera.
 *
 * Fixed positions other code relies on (src/game/colony/art.ts): the Medbay's beds (`medbayBeds`), the Shield Array's
 * capacitors (`SHIELD_CAPACITORS`) and the Lab's research holos (`labHolos`).
 */
import { PixelBuffer, outline, stamp } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CHARCOAL,
  CRATE,
  EMBER,
  FABRIC,
  FLASH,
  GLASS,
  GOLD,
  GRASS,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  KHAKI,
  LAMP,
  OLIVE,
  OLIVE_PLATE,
  ORANGE,
  OUTLINE,
  PAINT,
  PEARL,
  PLANET,
  RED,
  RUST,
  SCREEN,
  SUIT,
  TEAL,
  VIOLET,
  VISOR,
  WARM,
  WOOD,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { GROUND_ROOMS } from './groundRooms';
import {
  CELL_W,
  fillPoly,
  finishBox,
  glowCone,
  plate,
  roomBox,
  tn,
  windowHole,
  type Box,
  type BoxSpec,
  type Rect,
} from './box';
import {
  PLANT,
  bench,
  bunk,
  cableSag,
  cellSpan,
  consoleDesk,
  crate,
  crateOn,
  crop,
  cross,
  floorBlock,
  floorHazard,
  lights,
  lockers,
  pipeH,
  pipeV,
  rifle,
  screen,
  stencil,
  table,
  tableClutter,
  valve,
  wallSign,
  xAt,
} from './props';

export type ShipRoomType =
  | 'command_bunker'
  | 'quarters'
  | 'mess_hall'
  | 'reactor'
  | 'hydroponics'
  | 'mine_shaft'
  | 'lab'
  | 'storage_depot'
  | 'medbay'
  | 'shield_array'
  | 'sensor_suite'
  | 'barracks'
  | 'training_range'
  | 'armory'
  | 'fabricator'
  | 'foundry'
  | 'point_defense'
  | 'chapel'
  | 'dampener_core'
  | 'comms_array'
  | 'drop_bay'
  | 'weapons_deck'
  | 'hangar'
  | 'rec_deck'
  | 'precursor_vault';

export interface ShipRoomArt {
  base: PixelBuffer;
  /** Foreground pieces (mostly transparent), drawn over the crew. */
  fg: PixelBuffer;
  /** Window holes in `base` (texture px), for the parallax layer. */
  windows: Rect[];
}

type Dress = (box: Box, tier: number, cells: number) => void;
type Fore = (f: PixelBuffer, box: Box, tier: number) => void;

interface RoomStyle {
  spec: Omit<BoxSpec, 'cells' | 'tier'>;
  dress: Dress;
  fore: Fore;
}

// --- the foreground pieces ------------------------------------------------------------------------------------
/** A dark supply crate in the front corner, overlapping the frame (the style test's). */
function fgCrate(
  f: PixelBuffer,
  x: number,
  H: number,
  B: number,
  ramp: Ramp = OLIVE,
  w = 34,
): void {
  fillPoly(
    f,
    [
      [x, B - 11],
      [x + w - 6, B - 11],
      [x + w, B - 5],
      [x + w, H],
      [x + 6, H],
      [x, B - 5],
    ],
    OUTLINE,
  );
  fillPoly(
    f,
    [
      [x + 1, B - 10],
      [x + w - 6, B - 10],
      [x + w - 1, B - 5],
      [x + 6, B - 5],
    ],
    tn(ramp, 1),
  );
  f.rect(x + 6, B - 4, w - 7, H - B + 4, tn(ramp, 0));
  f.hline(x + 7, x + w - 2, B - 2, tn(ramp, 2));
}

/** A cable bundle hanging from the ceiling slab into the frame. */
function fgCable(f: PixelBuffer, x: number, T: number, len: number): void {
  for (let y = 0; y < T + len; y++) {
    const xx = x + Math.round(Math.sin(y * 0.18) * 2);
    f.rect(xx, y, 3, 1, tn(SUIT, 1));
    f.set(xx + 1, y, tn(SUIT, 2));
    f.set(xx + 3, y, OUTLINE);
    f.set(xx - 1, y, OUTLINE);
  }
  f.rect(x - 2, T + len, 6, 3, OUTLINE);
  f.rect(x - 1, T + len, 4, 2, tn(HULL, 2));
}

/** A railing post and rail across the front edge (hazard-striped post). */
function fgRail(f: PixelBuffer, x0: number, x1: number, B: number): void {
  const y = B - 16;
  f.rect(x0, y - 1, x1 - x0 + 1, 4, OUTLINE);
  f.hline(x0 + 1, x1 - 1, y, tn(HULL, 3));
  f.hline(x0 + 1, x1 - 1, y + 1, tn(HULL, 1));
  for (const px of [x0, x1 - 4]) {
    f.rect(px - 1, y - 2, 6, B - y + 6, OUTLINE);
    for (let yy = y - 1; yy < B + 4; yy++)
      f.rect(px, yy, 4, 1, (yy >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
  }
}

/** A drum in the front corner. */
function fgDrum(f: PixelBuffer, x: number, H: number, B: number, ramp: Ramp = RUST): void {
  f.rect(x - 1, B - 14, 16, H - B + 14, OUTLINE);
  f.rect(x, B - 13, 14, H - B + 13, tn(ramp, 1));
  f.vline(x + 2, B - 12, H - 1, tn(ramp, 2));
  f.hline(x, x + 13, B - 13, tn(ramp, 2));
  f.hline(x, x + 13, B - 6, tn(ramp, 0));
}

/** Leaves trailing down from the top of the frame (hydroponics overflow). */
function fgVines(f: PixelBuffer, x: number, T: number, len: number, seed: number): void {
  for (let y = T - 2; y < T + len; y++) {
    const xx = x + Math.round(Math.sin(y * 0.3 + seed) * 2);
    f.set(xx, y, tn(GRASS, 1));
    if (y % 5 === seed % 5) {
      f.rect(xx - 2, y, 3, 2, tn(GRASS, 2));
      f.set(xx - 2, y, tn(GRASS, 3));
    }
    if (y % 7 === 2) f.rect(xx + 1, y, 3, 2, tn(GRASS, 1));
  }
}

function done(f: PixelBuffer): void {
  outline(f);
}

// --- per-room dressing ----------------------------------------------------------------------------------------
const quarters: RoomStyle = {
  spec: { light: 'warm' },
  dress: (box, tier, cells) => {
    const { b, bb, wains } = box;
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      const w = x1 - x0;
      if (tier >= 3) {
        // sleeping pods: a stack of three capsules with teal reading lights and pearl trim
        const px = x0 + 4;
        for (let k = 0; k < 3; k++) {
          const y = bb - 4 - k * 19;
          b.rect(px - 1, y - 17, 46, 18, OUTLINE);
          b.rect(px, y - 16, 44, 16, tn(PEARL, 2));
          b.hline(px, px + 43, y - 16, tn(PEARL, 4));
          b.rect(px + 3, y - 13, 38, 10, tn(HULL, 1));
          b.rect(px + 4, y - 7, 34, 3, tn(FABRIC, 3));
          b.rect(px + 5, y - 9, 7, 2, tn(LAMP, 2));
          b.hline(px + 4, px + 37, y - 13, tn(TEAL, 3));
          b.rect(px + 30, y - 9, 8, 5, tn(k === 1 ? WOOD : FABRIC, 2));
        }
      } else bunk(box, x0 + 6, Math.min(50, w - 50), 2, i === 0 ? WOOD : FABRIC);
      lockers(box, x1 - (tier >= 2 ? 36 : 25), tier >= 2 ? 3 : 2, 46, HULL, i);
      if (tier >= 2) stamp(b, PLANT, x1 - 32, wains - 47);
    }
    // a viewport between the bunks and the lockers, one per room (wider with more cells)
    const mid = Math.round((box.bl + box.br) / 2);
    if (cells >= 2) windowHole(box, mid - 34, box.bt + 12, 68, 28);
    else windowHole(box, mid - 9, box.bt + 10, 20, 16, 5);
    if (tier >= 2) {
      // a rug on the deck in perspective, a footlocker
      const y = box.floorY(0.12);
      fillPoly(
        b,
        [
          [mid - 30, y],
          [mid + 30, y],
          [mid + 36, box.floorY(0.42)],
          [mid - 36, box.floorY(0.42)],
        ],
        tn(WOOD, 1),
      );
      b.hline(mid - 28, mid + 28, Math.round(y) + 1, tn(WOOD, 2));
      crate(box, box.bl + 60, 14, 7, 0.02, 0.2, WOOD);
    }
    if (cells >= 2 || tier >= 2) wallSign(box, 'HAB', mid - 7, box.bt + 2);
  },
  fore: (f, box) => fgCrate(f, box.R - 46, box.H, box.B),
};

const messHall: RoomStyle = {
  spec: { light: 'warm', lamps: undefined },
  dress: (box, tier) => {
    const { b, bl, br, bt, bb } = box;
    // the galley: serving counter with hot trays under a hood, a menu board
    const cx = bl + 4;
    const cw = 92;
    b.rect(cx, bt + 6, cw, 8, tn(HULL, 0));
    fillPoly(
      b,
      [
        [cx - 2, bt + 14],
        [cx + cw + 2, bt + 14],
        [cx + cw - 6, bt + 22],
        [cx + 6, bt + 22],
      ],
      tn(ARMOR, 3),
    );
    b.hline(cx - 2, cx + cw + 2, bt + 14, tn(ARMOR, 4));
    for (let x = cx + 10; x < cx + cw - 8; x += 6) b.vline(x, bt + 16, bt + 20, tn(ARMOR, 1));
    // shelves of rations and pans on the wall
    for (const [y, n] of [
      [bt + 34, 7],
      [bt + 48, 6],
    ] as const) {
      b.rect(cx + 4, y + 6, cw - 8, 2, tn(HULL, 4));
      for (let k = 0; k < n; k++) {
        const x = cx + 8 + k * 12;
        const kind = hash(k, y, 3);
        b.rect(x, y, 8, 6, kind < 0.4 ? tn(KHAKI, 3) : kind < 0.7 ? tn(ARMOR, 3) : tn(RUST, 3));
        b.hline(x, x + 7, y, kind < 0.4 ? tn(KHAKI, 4) : tn(ARMOR, 4));
        b.rect(x - 1, y - 1, 10, 1, OUTLINE);
      }
    }
    const counter = floorBlock(box, cx, cw, 24, 0.02, 0.24, ARMOR, 2);
    b.hline(counter.x0 + 1, counter.x1 - 1, counter.y0 + 3, tn(ARMOR, 1));
    for (let x = counter.x0 + 4; x < counter.x1 - 10; x += 16) {
      b.rect(x, counter.y0 - 3, 12, 3, tn(FLASH, 1)); // hot trays
      b.hline(x + 1, x + 10, counter.y0 - 3, tn(FLASH, 2));
      b.rect(x, counter.y0 + 6, 12, 8, tn(ARMOR, 1));
      b.rect(x + 1, counter.y0 + 7, 10, 6, tn(ARMOR, 3));
    }
    screen(box, cx + cw + 8, bt + 8, 30, 18, 'text', tier >= 2 ? AMBER : SCREEN, 2);
    // the dining side: long tables with benches, mugs and trays; a wide viewport above
    const tx0 = cx + cw + 16;
    windowHole(box, tx0 + 34, bt + 10, br - tx0 - 70, 26);
    const r = table(box, tx0, br - tx0 - 10, 17, 0.04, 0.26, tier >= 3 ? PEARL : WOOD);
    tableClutter(box, r, 7);
    bench(box, tx0 + 6, br - tx0 - 22, 0.0, 0.04, WOOD);
    if (tier >= 2) {
      // drinks dispenser
      const d = floorBlock(box, br - 20, 16, 44, 0, 0.1, HULL, 3);
      b.rect(d.x0 + 3, d.y0 + 5, 10, 12, tn(SCREEN, 1));
      b.rect(d.x0 + 4, d.y0 + 6, 3, 10, tn(WOOD, 3));
      b.rect(d.x0 + 8, d.y0 + 6, 3, 10, tn(AMBER, 1));
      b.rect(d.x0 + 5, d.y0 + 24, 6, 4, tn(HULL, 0));
      lights(box, d.x0 + 3, d.y0 + 2, [tn(GREEN, 3), tn(AMBER, 2)]);
    }
    if (tier >= 3) {
      // herb planters along the counter and pendant lamps
      for (let x = cx + 6; x < cx + cw - 10; x += 22) {
        b.rect(x - 1, bt + 26, 16, 6, OUTLINE);
        b.rect(x, bt + 27, 14, 4, tn(PEARL, 2));
        for (let k = 0; k < 3; k++) crop(box, x + k * 4 - 2, bt + 20, k, false);
      }
    }
    wallSign(box, 'MESS', cx + cw + 8, bt + 30);
    void bb;
  },
  fore: (f, box) => {
    fgCrate(f, box.L + 10, box.H, box.B, KHAKI, 30);
    fgCable(f, box.R - 60, box.T, 14);
  },
};

const reactor: RoomStyle = {
  spec: { light: 'amber', floor: 'grate', bare: true },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    pipeH(box, box.bl, box.br, bt + 10, OLIVE, 2);
    if (tier >= 2) pipeH(box, box.bl, box.br, bt + 18, RUST, 1);
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      const cx = Math.round((x0 + x1) / 2);
      const hw = tier >= 2 ? 15 : 11;
      const top = tier >= 2 ? bt + 22 : bt + 36;
      // the core's glow on the wall behind it (hard bands)
      for (const [w, c] of [
        [hw + 18, tn(PAINT, 2)],
        [hw + 10, tn(PAINT, 3)],
        [hw + 4, tn(PAINT, 4)],
      ] as const)
        b.rect(cx - w, top - 4, w * 2, bb - top + 4, c);
      // base plinth and cap
      floorBlock(box, cx - hw - 7, hw * 2 + 14, 10, 0.0, 0.26, HULL, 2);
      const core = tier >= 3 ? PEARL : HULL;
      // the column: glass with banded glow (emissive), clamped by rings
      const y0 = top + 6;
      const y1 = bb - 10;
      b.rect(cx - hw - 1, y0 - 1, hw * 2 + 2, y1 - y0 + 2, OUTLINE);
      for (let x = cx - hw; x < cx + hw; x++) {
        const d = Math.abs(x + 0.5 - cx) / hw;
        const c =
          tier >= 3
            ? d < 0.3
              ? tn(TEAL, 4)
              : d < 0.65
                ? tn(TEAL, 3)
                : tn(TEAL, 1)
            : d < 0.3
              ? tn(VISOR, 4)
              : d < 0.65
                ? tn(VISOR, 3)
                : tn(VISOR, 1);
        b.vline(x, y0, y1, c);
      }
      for (let y = y0 + 3; y < y1; y += tier >= 2 ? 9 : 12) {
        b.rect(cx - hw - 3, y, hw * 2 + 6, 3, tn(core, 2));
        b.hline(cx - hw - 3, cx + hw + 2, y, tn(core, 4));
        b.hline(cx - hw - 4, cx + hw + 3, y + 3, OUTLINE);
      }
      // top cap
      b.rect(cx - hw - 5, top, hw * 2 + 10, 7, tn(core, 2));
      b.hline(cx - hw - 5, cx + hw + 4, top, tn(core, 4));
      b.rect(cx - hw - 6, top - 1, hw * 2 + 12, 1, OUTLINE);
      b.hline(cx - hw - 6, cx + hw + 5, top + 7, OUTLINE);
      pipeV(box, cx - hw - 12, bt + 10, bb - 6, tier >= 2 ? OLIVE : HULL, 1);
      pipeV(box, cx + hw + 12, bt + 10, bb - 6, tier >= 2 ? OLIVE : HULL, 1);
      valve(box, cx + hw + 12, bb - 24);
      // the cage (tier 1 and 2): uprights around the core
      if (tier < 3)
        for (const dx of [-hw - 8, hw + 7]) {
          b.rect(cx + dx, top - 2, 2, bb - top + 2, tn(HAZARD, 0));
          for (let y = top; y < bb; y += 6) b.set(cx + dx, y, tn(HAZARD, 1));
        }
      else {
        // pearl clamps and teal seams of the refit
        for (const dx of [-hw - 9, hw + 6]) {
          b.rect(cx + dx, top + 10, 4, bb - top - 20, tn(PEARL, 3));
          b.vline(cx + dx + 1, top + 12, bb - 12, tn(TEAL, 3));
        }
      }
      // control panel and gauges beside the core
      const px = i % 2 ? x0 + 4 : x1 - 18;
      plate(box, px, bt + 32, 14, 20, HULL, 2);
      for (let k = 0; k < 3; k++) b.set(px + 3 + k * 4, bt + 36, tn(k === 2 ? ALERT : AMBER, 2));
      b.rect(px + 3, bt + 41, 8, 6, tn(SCREEN, 1));
      b.hline(px + 3, px + 10, bt + 44, tn(SCREEN, 3));
      floorHazard(box, cx - hw - 20, cx + hw + 20, 0.28, 0.4);
    }
    wallSign(box, 'PWR', box.bl + 2, bt + 2);
    void ARMOR;
  },
  fore: (f, box) => fgRail(f, box.L + 6, box.L + 40, box.B),
};

const hydroponics: RoomStyle = {
  spec: { light: 'grow', floor: 'grate', bare: true, wall: HULL, wallTone: 2 },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    pipeH(box, box.bl, box.br, bt + 6, TEAL, 1);
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      const levels = tier;
      const rx = x0 + 6;
      const rw = x1 - x0 - 12;
      const gap = 24;
      // the rack: uprights and trays, each tray with a violet grow bar above it
      for (let k = 0; k < levels; k++) {
        const y = bb - 6 - k * gap;
        // the grow light's wash on the wall behind the plants (hard band)
        b.rect(rx + 1, y - gap + 6, rw - 2, gap - 9, tn(PEARL, 1));
        b.hline(rx + 1, rx + rw - 2, y - gap + 6, tn(PEARL, 2));
        b.rect(rx, y - gap + 4, rw, 2, tn(VIOLET, 4));
        b.hline(rx, rx + rw - 1, y - gap + 3, OUTLINE);
        b.hline(rx + 2, rx + rw - 3, y - gap + 4, tn(PEARL, 5));
        for (let x = rx + 1; x < rx + rw - 9; x += 8) {
          crop(box, x, y - 9, x + k + i, k === 0 && tier >= 2);
          if (gap - 9 > 12) crop(box, x + 2, y - 14, x + k + i + 1, false);
        }
        b.rect(rx, y - 3, rw, 4, tn(OLIVE, 2)); // trough
        b.hline(rx, rx + rw - 1, y - 3, tn(OLIVE, 4));
        b.hline(rx, rx + rw - 1, y + 1, OUTLINE);
        b.hline(rx + 1, rx + rw - 2, y - 2, tn(TEAL, 1)); // water line
      }
      const top = bb - 6 - (levels - 1) * gap - gap + 2;
      b.rect(rx - 2, top, 2, bb - top + 1, tn(HULL, 4));
      b.rect(rx + rw, top, 2, bb - top + 1, tn(HULL, 0));
      if (tier >= 2) {
        // a water tank between racks
        if (i === cells - 1) {
          const t = floorBlock(box, x1 - 6, 10, 30, 0, 0.1, TEAL, 1);
          b.rect(t.x0 + 2, t.y0 + 6, t.x1 - t.x0 - 3, 4, tn(TEAL, 3));
        }
      }
      if (tier >= 3) {
        // misters along the top
        for (let x = rx + 6; x < rx + rw; x += 14) {
          b.vline(x, top - 4, top - 1, tn(PEARL, 3));
          b.set(x - 1, top, tn(PEARL, 5));
          b.set(x + 1, top + 1, tn(PEARL, 5));
        }
      }
    }
    wallSign(box, 'AGR', box.bl + 2, bt + 12);
    void PLANET;
  },
  fore: (f, box) => {
    fgVines(f, box.L + 18, box.T, 26, 1);
    fgVines(f, box.R - 24, box.T, 18, 3);
    fgDrum(f, box.R - 30, box.H, box.B, OLIVE);
  },
};

const salvageBay: RoomStyle = {
  spec: { light: 'amber', floor: 'grate', bare: true },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    // the gantry rail across the ceiling
    b.rect(box.bl, bt + 4, box.br - box.bl + 1, 4, tn(HAZARD, 1));
    for (let x = box.bl; x < box.br; x += 6) b.rect(x, bt + 4, 3, 4, tn(SUIT, 1));
    b.hline(box.bl, box.br, bt + 8, OUTLINE);
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      const cx = Math.round((x0 + x1) / 2) + (i % 2 ? 8 : -8);
      // scrap heap against the wall: rust plates and a bent beam
      for (let k = 0; k < 9; k++) {
        const px = x0 + 4 + Math.round(hash(k, i, 5) * (x1 - x0 - 30));
        const h = 6 + Math.round(hash(k, i, 6) * 12);
        const w = 10 + Math.round(hash(k, i, 7) * 14);
        fillPoly(
          b,
          [
            [px, bb + 1],
            [px + 3, bb + 1 - h],
            [px + w, bb + 3 - h],
            [px + w + 2, bb + 1],
          ],
          OUTLINE,
        );
        fillPoly(
          b,
          [
            [px + 1, bb],
            [px + 3, bb + 2 - h],
            [px + w - 1, bb + 4 - h],
            [px + w, bb],
          ],
          tn(hash(k, i, 8) < 0.5 ? RUST : HULL, 2 + (k % 2)),
        );
      }
      b.line(x0 + 10, bb - 26, x0 + 40, bb - 4, tn(RUST, 1));
      b.line(x0 + 10, bb - 27, x0 + 40, bb - 5, tn(RUST, 3));
      // the claw: trolley, cable, three tines gripping a plate
      const cy = bt + 44;
      b.rect(cx - 8, bt + 8, 16, 5, tn(OLIVE, 3));
      b.hline(cx - 8, cx + 7, bt + 8, tn(OLIVE, 4));
      b.vline(cx, bt + 13, cy - 6, tn(HULL, 0));
      b.vline(cx + 1, bt + 13, cy - 6, tn(HULL, 3));
      b.rect(cx - 6, cy - 7, 14, 6, tn(HAZARD, 1));
      b.hline(cx - 6, cx + 7, cy - 7, tn(HAZARD, 2));
      b.rect(cx - 7, cy - 8, 16, 1, OUTLINE);
      for (const dx of [-7, 0, 7]) {
        b.line(cx + dx, cy - 1, cx + dx + (dx < 0 ? -3 : dx > 0 ? 3 : 0), cy + 8, tn(HULL, 4));
        b.line(
          cx + dx + 1,
          cy - 1,
          cx + dx + 1 + (dx < 0 ? -3 : dx > 0 ? 3 : 0),
          cy + 8,
          tn(HULL, 1),
        );
      }
      const scrap = tier >= 3 ? PEARL : RUST;
      fillPoly(
        b,
        [
          [cx - 9, cy + 6],
          [cx + 8, cy + 4],
          [cx + 11, cy + 13],
          [cx - 6, cy + 15],
        ],
        tn(scrap, 2),
      );
      b.line(cx - 9, cy + 6, cx + 8, cy + 4, tn(scrap, 4));
      if (tier >= 3) b.line(cx - 4, cy + 9, cx + 6, cy + 8, tn(TEAL, 3));
      // the wreckage pit: an open hatch in the deck with a hazard rim
      floorHazard(box, cx - 26, cx + 26, 0.06, 0.12);
      const p0 = box.p(xAt(box, cx - 22, 0), bb + 1, 0.12);
      const p1 = box.p(xAt(box, cx + 22, 0), bb + 1, 0.26);
      b.rect(
        Math.round(p0[0]),
        Math.round(p0[1]),
        Math.round(p1[0] - p0[0]),
        Math.round(p1[1] - p0[1]),
        tn(SUIT, 0),
      );
      b.hline(Math.round(p0[0]), Math.round(p1[0]) - 1, Math.round(p0[1]), tn(HULL, 3));
      if (tier >= 2 && i === 0) {
        // the cutting table and its sparks
        const tx = x1 - 34;
        const t = table(box, tx, 30, 16, 0.0, 0.14, HULL);
        b.rect(t.x0 + 4, t.y0 - 2, 20, 2, tn(RUST, 3));
        b.line(t.x0 + 22, t.y0 - 16, t.x0 + 16, t.y0 - 3, tn(ORANGE, 2));
        b.rect(t.x0 + 20, t.y0 - 18, 6, 3, tn(ORANGE, 3));
        for (const [dx, dy] of [
          [-2, -4],
          [1, -6],
          [4, -3],
          [-5, -2],
          [6, -7],
        ] as const)
          b.set(t.x0 + 15 + dx, t.y0 - 3 + dy, tn(FLASH, dy < -5 ? 2 : 3));
      }
    }
    wallSign(box, 'SLV', box.bl + 2, bt + 12);
  },
  fore: (f, box) => {
    fgRail(f, box.R - 44, box.R - 8, box.B);
    fgDrum(f, box.L + 8, box.H, box.B);
  },
};

const lab: RoomStyle = {
  spec: { light: 'cold', wall: ARMOR, wallTone: 2 },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      // the research holo floats at x = i * CELL_W + 62, y 74 (labHolos): the sample chamber stands under it
      const hx = i * CELL_W + 62;
      const bench0 = Math.max(x0 + 2, hx - 26);
      const r = floorBlock(box, bench0, Math.min(x1 - bench0 - 2, 66), 20, 0.0, 0.22, IVORY, 3);
      b.hline(r.x0 + 1, r.x1 - 1, r.y0 + 4, tn(IVORY, 2));
      for (let x = r.x0 + 6; x < r.x1 - 6; x += 12) b.rect(x, r.y0 + 7, 8, 1, tn(IVORY, 1));
      // sample chamber: a glass cylinder lit from inside
      const cy0 = 82;
      b.rect(hx - 8, cy0 - 1, 16, r.y0 - cy0 + 1, OUTLINE);
      for (let x = hx - 7; x < hx + 7; x++) {
        const d = Math.abs(x + 0.5 - hx) / 7;
        b.vline(
          x,
          cy0,
          r.y0 - 1,
          d < 0.35 ? tn(SCREEN, 3) : d < 0.7 ? tn(SCREEN, 2) : tn(SCREEN, 1),
        );
      }
      b.rect(hx - 9, cy0 - 4, 18, 4, tn(HULL, 3));
      b.hline(hx - 9, hx + 8, cy0 - 4, tn(HULL, 5));
      b.rect(hx - 3, cy0 + 6, 5, 6, tn(GREEN, 3)); // the specimen
      b.set(hx - 2, cy0 + 6, tn(GREEN, 4));
      // microscope and flasks on the bench
      const mx = r.x1 - 14;
      b.rect(mx, r.y0 - 12, 3, 12, tn(HULL, 3));
      b.rect(mx - 3, r.y0 - 14, 8, 3, tn(HULL, 4));
      b.rect(mx + 3, r.y0 - 6, 5, 2, tn(HULL, 2));
      for (const [fx, c] of [
        [r.x0 + 4, tn(GREEN, 3)],
        [r.x0 + 9, tn(AMBER, 2)],
      ] as const) {
        b.rect(fx, r.y0 - 5, 4, 5, tn(IVORY, 4));
        b.rect(fx, r.y0 - 3, 4, 3, c);
        b.rect(fx + 1, r.y0 - 7, 2, 2, tn(IVORY, 3));
      }
      // wall screens: data graphs
      screen(box, x0 + 6, bt + 12, 26, 16, 'graph', SCREEN, i);
      if (tier >= 2) screen(box, x1 - 30, bt + 12, 24, 16, 'text', SCREEN, i + 4);
      if (tier >= 3) {
        // a second chamber in pearl alloy with a teal culture
        const ex = x1 - 10;
        b.rect(ex - 6, cy0 + 3, 12, bb - cy0 - 3, OUTLINE);
        b.rect(ex - 5, cy0 + 4, 10, bb - cy0 - 5, tn(PEARL, 3));
        b.rect(ex - 3, cy0 + 8, 6, 18, tn(TEAL, 2));
        b.vline(ex - 2, cy0 + 8, cy0 + 25, tn(TEAL, 4));
      }
    }
    if (tier >= 2) {
      // fume hood vent over the first bench
      b.rect(box.bl + 8, bt + 34, 40, 6, tn(ARMOR, 3));
      b.hline(box.bl + 8, box.bl + 47, bt + 34, tn(ARMOR, 5));
    }
    wallSign(box, 'LAB', box.br - 16, bt + 2);
  },
  fore: (f, box) => fgCable(f, box.L + 22, box.T, 20),
};

const storage: RoomStyle = {
  spec: { light: 'amber', bare: true, wall: OLIVE, wallTone: 2 },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      // tall shelving: uprights and three shelves of boxes, fuller with each tier
      const sw = x1 - x0 - 6;
      const sx = x0 + 3;
      const levels = 3;
      for (let k = 0; k < levels; k++) {
        const y = bb - 4 - k * 26;
        b.rect(sx, y, sw, 3, tn(HAZARD, 0));
        b.hline(sx, sx + sw - 1, y, tn(HAZARD, 1));
        b.hline(sx, sx + sw - 1, y + 3, OUTLINE);
        let x = sx + 2;
        let n = 0;
        while (x < sx + sw - 10) {
          const h = hash(x, k, 11);
          const w = 9 + Math.round(h * 9);
          const fill = tier >= 2 || n % 3 !== 2;
          if (fill && x + w < sx + sw - 1) {
            const ramp = h < 0.45 ? CRATE : h < 0.7 ? RUST : h < 0.85 ? FABRIC : KHAKI;
            const hh = 10 + Math.round(hash(x, k, 12) * 9);
            b.rect(x - 1, y - hh - 1, w + 1, hh + 1, OUTLINE);
            b.rect(x, y - hh, w - 1, hh, tn(ramp, 2));
            b.hline(x, x + w - 2, y - hh, tn(ramp, 4));
            b.vline(x, y - hh + 1, y - 1, tn(ramp, 3));
            b.hline(x + 1, x + w - 3, y - (hh >> 1), tn(ramp, 1));
          }
          x += w + 1;
          n++;
        }
      }
      b.rect(sx - 2, bt + 12, 2, bb - bt - 11, tn(HULL, 4));
      b.rect(sx + sw, bt + 12, 2, bb - bt - 11, tn(HULL, 0));
      if (tier >= 3) {
        // the salvage cage: a mesh locker of Precursor shards lit from inside
        const cx = x0 + Math.round(sw / 2) - 10;
        const c = floorBlock(box, cx, 26, 30, 0.12, 0.28, HULL, 1);
        for (let y = c.y0 + 2; y < c.y1 - 1; y++)
          for (let x = c.x0 + 2; x < c.x1 - 1; x++)
            b.set(x, y, (x + y) % 3 ? tn(TEAL, 1) : tn(HULL, 3));
        for (const [dx, dy] of [
          [6, 14],
          [12, 18],
          [17, 12],
        ] as const) {
          b.rect(c.x0 + dx, c.y0 + dy, 3, 7, tn(PEARL, 4));
          b.vline(c.x0 + dx + 1, c.y0 + dy + 1, c.y0 + dy + 5, tn(TEAL, 4));
        }
      } else {
        const c = crate(box, x0 + 10, 22, 14, 0.12, 0.28, CRATE);
        if (tier >= 2) crateOn(box, c, 3, 14, 9, RUST);
      }
    }
    wallSign(box, 'STO', box.bl + 2, bt + 2);
  },
  fore: (f, box) => fgCrate(f, box.R - 40, box.H, box.B, CRATE, 30),
};

/** Must match MEDBAY_BED in src/game/colony/art.ts. */
const MED = {
  inset: 24,
  tier1: [77],
  tier2: [51, 123],
  tier3: [33, 85],
  pillow: 22,
  pillow3: 17,
  pod: 128,
};

const medbay: RoomStyle = {
  spec: { light: 'clinic', wall: IVORY, wallTone: 2, floor: 'tile' },
  dress: (box, tier, cells) => {
    const { b, bt, bb, W } = box;
    const inner = W - 2 * MED.inset;
    for (let i = 0; i < cells; i++) {
      const a = MED.inset + (i * inner) / cells;
      const beds = tier >= 3 ? MED.tier3 : tier >= 2 ? MED.tier2 : MED.tier1;
      const half = tier >= 3 ? MED.pillow3 + 3 : tier >= 2 ? MED.pillow + 2 : MED.pillow + 5;
      for (const off of beds) {
        const cx = Math.round(a + off);
        // monitor on the wall over the bed's head, vitals trace
        screen(box, cx - half + 1, 62, 14, 9, 'vitals', GREEN, cx);
        // the bed: mattress, pillow at the left end, sheet, frame and wheels
        const r = floorBlock(box, cx - half, half * 2, 18, 0.04, 0.22, IVORY, 4);
        b.rect(r.x0 + 1, r.y0 - 3, r.x1 - r.x0 - 1, 3, tn(IVORY, 5));
        b.rect(r.x0 + 2, r.y0 - 6, 9, 4, tn(IVORY, 5)); // pillow
        b.hline(r.x0 + 2, r.x0 + 10, r.y0 - 6, OUTLINE);
        b.rect(r.x0 + 13, r.y0 - 4, r.x1 - r.x0 - 14, 3, tn(PAINT, 4)); // sheet
        b.hline(r.x0 + 13, r.x1 - 1, r.y0 - 4, tn(TEAL, 3));
        b.rect(r.x0 + 1, r.y0 + 4, r.x1 - r.x0 - 1, r.y1 - r.y0 - 4, tn(HULL, 2));
        b.set(r.x0 + 2, r.y1, OUTLINE);
        b.set(r.x1 - 2, r.y1, OUTLINE);
        // IV stand at the head
        b.vline(r.x0 - 3, r.y0 - 30, r.y1, tn(HULL, 4));
        b.rect(r.x0 - 6, r.y0 - 32, 6, 3, tn(IVORY, 4));
        b.rect(r.x0 - 5, r.y0 - 29, 4, 5, tn(TEAL, 3));
      }
      if (tier >= 3) {
        // the regeneration pod: an upright capsule with a pale green fill and a face window (y 64)
        const px = Math.round(a + MED.pod);
        b.rect(px - 10, 48, 20, bb - 47, OUTLINE);
        b.rect(px - 9, 49, 18, bb - 49, tn(PEARL, 3));
        b.rect(px - 7, 54, 14, bb - 60, tn(TEAL, 2));
        for (let y = 56; y < bb - 8; y += 2) b.hline(px - 6, px + 5, y, tn(TEAL, 3));
        b.rect(px - 4, 60, 8, 8, tn(TEAL, 4));
        b.rect(px - 9, bb - 6, 18, 6, tn(PEARL, 2));
        b.hline(px - 9, px + 8, 49, tn(PEARL, 5));
      }
      // a cabinet with the medic-green cross
      const [x0] = cellSpan(box, i);
      plate(box, x0 + (tier >= 2 ? 2 : 6), bt + 6, 14, 14, IVORY, 4);
      cross(box, x0 + (tier >= 2 ? 6 : 10), bt + 10);
    }
    if (tier >= 2 && cells >= 1) screen(box, box.br - 30, bt + 6, 24, 14, 'text', GREEN, 3);
    wallSign(box, 'MED', Math.round((box.bl + box.br) / 2) - 7, bt + 4);
  },
  fore: (f, box) => fgCable(f, box.R - 28, box.T, 12),
};

/** Must match SHIELD_CAPACITORS in src/game/colony/art.ts (texture px of the two-cell room). */
const CAPS = [
  { x: 74, y: 96 },
  { x: 2 * CELL_W - 74, y: 96 },
  { x: 34, y: 96 },
];

const shieldArray: RoomStyle = {
  spec: { light: 'blue', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb } = box;
    const cx = Math.round(box.W / 2);
    // the hex-lattice holo above the projector
    const hexR = tier >= 2 ? 30 : 24;
    for (let j = -3; j <= 3; j++)
      for (let i = -5; i <= 5; i++) {
        const hx = cx + i * 9 + (j % 2 ? 4 : 0);
        const hy = bt + 34 + j * 7;
        if (Math.hypot((hx - cx) / 1.2, (hy - (bt + 34)) * 1.4) > hexR) continue;
        for (const [dx, dy] of [
          [-2, -3],
          [2, -3],
          [-4, 0],
          [4, 0],
          [-2, 3],
          [2, 3],
        ] as const)
          b.set(hx + dx, hy + dy, tn(SCREEN, (i + j) % 3 ? 2 : 3));
      }
    // the projector: a pedestal and an emitter dish pointing up
    floorBlock(box, cx - 22, 44, 12, 0.0, 0.24, HULL, 2);
    const em = tier >= 3 ? PEARL : ARMOR;
    fillPoly(
      b,
      [
        [cx - 14, bb - 12],
        [cx + 14, bb - 12],
        [cx + 8, bb - 30],
        [cx - 8, bb - 30],
      ],
      tn(em, 3),
    );
    b.line(cx - 14, bb - 12, cx - 8, bb - 30, tn(em, 4));
    fillPoly(
      b,
      [
        [cx - 24, bb - 40],
        [cx + 24, bb - 40],
        [cx + 12, bb - 30],
        [cx - 12, bb - 30],
      ],
      tn(em, 2),
    );
    b.hline(cx - 24, cx + 23, bb - 40, tn(ACCENT, 4));
    b.rect(cx - 5, bb - 48, 10, 8, tn(VISOR, 3));
    b.rect(cx - 3, bb - 47, 6, 6, tn(VISOR, 4));
    glowCone(box, cx, bt + 46, bb - 48, 8, 3, tn(VISOR, 2));
    // capacitors (charge lights drawn by the overlay at their cores)
    const caps = tier >= 3 ? CAPS : CAPS.slice(0, 2);
    for (const c of caps) {
      const x = c.x;
      const shell = tier >= 3 && c === CAPS[2] ? PEARL : ARMOR;
      b.rect(x - 10, c.y - 32, 20, bb - c.y + 33, OUTLINE);
      b.rect(x - 9, c.y - 31, 18, bb - c.y + 31, tn(shell, 2));
      b.vline(x - 9, c.y - 31, bb - 1, tn(shell, 4));
      b.vline(x + 8, c.y - 31, bb - 1, tn(shell, 1));
      for (let y = c.y - 26; y < bb - 4; y += 6) {
        b.hline(x - 10, x + 9, y, tn(ACCENT, 1));
        b.hline(x - 10, x + 9, y + 1, tn(ACCENT, 3));
      }
      b.rect(x - 5, c.y - 6, 10, 12, OUTLINE);
      b.rect(x - 4, c.y - 5, 8, 10, tn(ACCENT, 0)); // dark core: lit by the charge overlay
      b.rect(x - 11, c.y - 36, 22, 5, tn(shell, 3));
      b.hline(x - 11, x + 10, c.y - 36, tn(shell, 5));
      b.hline(x - 12, x + 11, c.y - 37, OUTLINE);
    }
    // conduits from the capacitors to the projector
    pipeH(box, CAPS[0]!.x + 8, cx - 24, bb - 8, ACCENT, 1);
    pipeH(box, cx + 23, CAPS[1]!.x - 8, bb - 8, ACCENT, 1);
    if (tier >= 2) {
      consoleDesk(box, box.br - 34, 30, SCREEN, 2);
      screen(box, box.br - 32, bt + 22, 26, 14, 'graph', SCREEN, 9);
    }
    wallSign(box, 'SHD', box.bl + 2, bt + 2);
  },
  fore: (f, box) => fgCable(f, box.L + 30, box.T, 16),
};

const sensorSuite: RoomStyle = {
  spec: { light: 'blue', wallTone: 2 },
  dress: (box, tier) => {
    const { b, bt, bb } = box;
    const cx = Math.round((box.bl + box.br) / 2);
    // the radar scope console: a round green screen tilted up
    const r = floorBlock(box, cx - 24, 48, 24, 0.0, 0.24, HULL, 2);
    screen(box, cx - 15, r.y0 - 30, 30, 26, 'radar', GREEN, 3);
    b.hline(r.x0 + 2, r.x1 - 2, r.y0 + 3, tn(GREEN, 2));
    for (let x = r.x0 + 3; x < r.x1 - 3; x += 4) b.set(x, r.y0 + 6, tn(AMBER, x % 3 ? 0 : 2));
    // a porthole on the stars and the contact map
    windowHole(box, box.bl + 6, bt + 6, 18, 16, 5);
    screen(box, box.br - 26, bt + 6, 22, 16, 'map', SCREEN, 5);
    // antenna electronics racks at both ends
    for (const x of [box.bl + 2, box.br - 14]) {
      const k = floorBlock(box, x, 12, 50, 0, 0.1, HULL, 2);
      for (let y = k.y0 + 4; y < k.y1 - 2; y += 5)
        lights(box, k.x0 + 2, y, [tn(GREEN, 3), tn(AMBER, 1), tn(GREEN, 2)]);
    }
    if (tier >= 2) {
      // headset on a hook, a second screen
      screen(box, box.br - 26, bt + 28, 22, 12, 'graph', GREEN, 8);
    }
    if (tier >= 3) {
      // a holo globe of Eden above the scope
      for (let j = -9; j <= 9; j++)
        for (let i = -9; i <= 9; i++) {
          const d = Math.hypot(i, j);
          if (d > 9) continue;
          const y = bt + 14 + j;
          if (Math.abs(d - 9) < 0.7 || (j === 0 && d < 9) || (Math.abs(i) < 0.6 && d < 9))
            b.set(cx + i, y, tn(TEAL, 3));
          else if (hash(i, j, 3) < 0.25) b.set(cx + i, y, tn(TEAL, 1));
        }
    }
    wallSign(box, 'SEN', cx - 7, bt + 2);
    void bb;
  },
  fore: (f, box) => fgCable(f, box.R - 26, box.T, 14),
};

/** The CDC patch on a banner: a navy shield with a half sun on the horizon line. */
function cdcBanner(box: Box, x: number, y: number): void {
  const { b } = box;
  b.rect(x - 1, y - 1, 22, 30, OUTLINE);
  b.rect(x, y, 20, 28, tn(FABRIC, 1));
  fillPoly(
    b,
    [
      [x, y + 22],
      [x + 10, y + 28],
      [x + 20, y + 22],
      [x + 20, y + 28],
      [x, y + 28],
    ],
    0 + tn(FABRIC, 1),
  );
  // shield
  fillPoly(
    b,
    [
      [x + 3, y + 4],
      [x + 17, y + 4],
      [x + 17, y + 15],
      [x + 10, y + 22],
      [x + 3, y + 15],
    ],
    tn(ACCENT, 1),
  );
  for (let j = 0; j < 5; j++)
    for (let i = -5; i <= 5; i++)
      if (Math.hypot(i, j) < 5.2) b.set(x + 10 + i, y + 13 - j, tn(GOLD, 3));
  b.hline(x + 4, x + 16, y + 14, tn(GOLD, 4));
  b.hline(x, x + 19, y, tn(FABRIC, 3));
}

const barracks: RoomStyle = {
  spec: { light: 'olive', wall: OLIVE, wallTone: 2 },
  dress: (box, tier) => {
    const { b, bt, bb } = box;
    const cx = Math.round((box.bl + box.br) / 2);
    cdcBanner(box, cx - 10, bt + 8);
    const n = tier >= 2 ? 2 : 1;
    const tiers = tier >= 3 ? 3 : 2;
    const left = cx - 18;
    const right = cx + 18;
    // bunks either side of the banner, footlockers in front
    for (let k = 0; k < n; k++) {
      const w = 44;
      const xl = left - (k + 1) * (w + 10) + 6;
      const xr = right + k * (w + 10) + 4;
      for (const x of [xl, xr]) {
        bunk(box, x, w, tiers, OLIVE_PLATE, tier >= 3);
        crate(box, x + 6, 16, 8, 0.2, 0.3, OLIVE);
        if (tier >= 3) b.hline(x, x + w - 1, bb - 47, tn(TEAL, 3));
      }
    }
    // weapon lockers at both ends
    lockers(box, box.bl + 2, 2, 50, OLIVE, -1);
    lockers(box, box.br - 22, 2, 50, OLIVE, 1);
    if (tier >= 2) {
      // duty roster board
      plate(box, cx - 12, bt + 44, 24, 14, HULL, 1);
      for (let y = bt + 47; y < bt + 56; y += 2)
        b.hline(cx - 9, cx + 4 + ((y * 3) % 6), y, tn(LAMP, 1));
    }
    wallSign(box, 'BRK', box.bl + 2, bt + 2);
  },
  fore: (f, box) => {
    fgCrate(f, box.L + 8, box.H, box.B, OLIVE_PLATE, 28);
  },
};

const trainingRange: RoomStyle = {
  spec: { light: 'amber', bare: true, wall: HULL, wallTone: 2 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // lanes: painted lines on the deck converging on the back wall, numbers on the wall
    const lanes = tier + 1;
    const x0 = bl + 70;
    const span = br - x0;
    for (let k = 0; k <= lanes; k++) {
      const x = Math.round(x0 + (k * span) / lanes);
      const a = box.p(xAt(box, x, 0), bb + 1, 0);
      const c = box.p(xAt(box, x, 0), bb + 1, 1);
      b.line(
        Math.round(a[0]),
        Math.round(a[1]),
        Math.round(c[0]),
        Math.round(c[1]) - 1,
        tn(HAZARD, 1),
      );
      b.vline(x, bt + 20, bb, tn(HULL, 1));
    }
    // a ceiling rail for moving targets
    if (tier >= 2) {
      b.rect(x0, bt + 12, span, 3, tn(HULL, 4));
      b.hline(x0, x0 + span - 1, bt + 15, OUTLINE);
    }
    for (let k = 0; k < lanes; k++) {
      const cx = Math.round(x0 + ((k + 0.5) * span) / lanes);
      stencil(box, String(k + 1), cx - 1, bt + 20, tn(HAZARD, 1));
      const holo = tier >= 3 && k === lanes - 1;
      // target stand: weighted foot, post, a silhouette plate with rings
      b.rect(cx - 6, bb - 2, 12, 3, tn(HULL, 0));
      b.vline(cx, bb - 18, bb - 2, tn(HULL, 4));
      const ramp = holo ? TEAL : IVORY;
      const y0 = bb - 52;
      b.rect(cx - 9, y0 - 1, 18, 36, OUTLINE);
      b.rect(cx - 8, y0, 16, 34, holo ? tn(TEAL, 1) : tn(KHAKI, 4));
      // silhouette
      for (let j = 0; j < 30; j++)
        for (let i = -7; i <= 7; i++) {
          const head = j < 9 && Math.hypot(i, j - 4.5) < 4;
          const body = j >= 9 && Math.abs(i) < 3 + j * 0.25;
          if (head || body) b.set(cx + i, y0 + 3 + j, tn(ramp, holo ? 3 : 1));
        }
      for (const r of [2, 5])
        for (let a = 0; a < 24; a++) {
          const t = (a / 24) * Math.PI * 2;
          b.set(
            cx + Math.round(Math.cos(t) * r),
            y0 + 17 + Math.round(Math.sin(t) * r),
            holo ? tn(TEAL, 4) : tn(RED, 3),
          );
        }
      if (holo) {
        b.rect(cx - 7, bb - 4, 14, 2, tn(TEAL, 4));
        glowCone(box, cx, bt + 14, y0 - 2, 2, 6, tn(TEAL, 1));
      }
    }
    // the firing bench with ammo boxes and a spotting scope
    const t = table(box, bl + 6, 56, 20, 0.0, 0.22, OLIVE);
    for (let x = t.x0 + 3; x < t.x0 + 26; x += 9) {
      b.rect(x, t.y0 - 5, 7, 5, tn(OLIVE, 3));
      b.hline(x, x + 6, t.y0 - 5, tn(OLIVE, 4));
      b.set(x + 3, t.y0 - 3, tn(AMBER, 2));
    }
    rifle(box, t.x0 + 28, t.y0 - 4, 24);
    plate(box, bl + 8, bt + 10, 30, 22, HULL, 2);
    stencil(box, 'RANGE', bl + 11, bt + 14, tn(HAZARD, 1));
    lights(box, bl + 12, bt + 24, [tn(GREEN, 3), tn(AMBER, 1), tn(ALERT, 0)]);
  },
  fore: (f, box) => fgRail(f, box.L + 50, box.L + 90, box.B),
};

const armory: RoomStyle = {
  spec: { light: 'cold', wall: HULL, wallTone: 3 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // rifle racks on the wall: rows of rifles behind a steel frame
    const racks = tier >= 2 ? 3 : 2;
    const rw = 52;
    for (let k = 0; k < racks; k++) {
      const x = bl + 6 + k * (rw + 8);
      plate(box, x, bt + 10, rw, 46, HULL, 1);
      for (let r = 0; r < 4; r++)
        rifle(box, x + 4, bt + 14 + r * 11, rw - 10, k === 2 ? OLIVE_PLATE : GUN);
      b.rect(x + rw - 5, bt + 12, 3, 4, tn(AMBER, 1));
    }
    // the workbench with a rifle being serviced, tools on a pegboard
    const wx = br - 70;
    const t = table(box, wx, 64, 22, 0.0, 0.2, HULL);
    rifle(box, t.x0 + 8, t.y0 - 4, 30);
    b.rect(t.x0 + 44, t.y0 - 5, 6, 5, tn(OLIVE, 3));
    plate(box, wx + 4, bt + 14, 56, 30, WOOD, 1);
    for (let x = wx + 8; x < wx + 58; x += 4)
      for (let y = bt + 17; y < bt + 42; y += 4) b.set(x, y, tn(WOOD, 0));
    for (const [dx, h, c] of [
      [8, 14, tn(HULL, 4)],
      [16, 10, tn(ORANGE, 3)],
      [24, 16, tn(HULL, 3)],
      [34, 12, tn(ALERT, 1)],
      [44, 9, tn(HULL, 4)],
    ] as const) {
      b.rect(wx + dx, bt + 20, 2, h, c);
      b.rect(wx + dx - 1, bt + 20, 4, 2, c);
    }
    // ammo crates stacked on the floor
    const c = crate(box, bl + 2 + racks * (rw + 8), 20, 12, 0.08, 0.26, OLIVE);
    if (tier >= 2) crateOn(box, c, 3, 14, 8, OLIVE);
    stencil(box, 'AMMO', c.x0 + 2, c.y0 + 3, tn(HAZARD, 1));
    if (tier >= 3) {
      // the Mk III display case: glass, a pearl-plated suit lit teal
      const dx = br - 108;
      const d = floorBlock(box, dx, 28, 54, 0, 0.14, HULL, 1);
      b.rect(d.x0 + 2, d.y0 + 2, d.x1 - d.x0 - 3, d.y1 - d.y0 - 8, tn(GLASS, 2));
      const mx = Math.round((d.x0 + d.x1) / 2);
      b.rect(mx - 4, d.y0 + 6, 8, 7, tn(PEARL, 4));
      b.rect(mx - 2, d.y0 + 8, 4, 2, tn(TEAL, 4));
      b.rect(mx - 7, d.y0 + 14, 14, 14, tn(PEARL, 3));
      b.hline(mx - 7, mx + 6, d.y0 + 14, tn(PEARL, 5));
      b.vline(mx, d.y0 + 16, d.y0 + 26, tn(TEAL, 3));
      b.rect(mx - 5, d.y0 + 28, 4, 14, tn(PEARL, 2));
      b.rect(mx + 1, d.y0 + 28, 4, 14, tn(PEARL, 2));
      b.hline(d.x0 + 2, d.x1 - 2, d.y0 + 2, tn(TEAL, 3));
    }
    wallSign(box, 'ARM', Math.round((bl + br) / 2) + 20, bt + 2);
    void bb;
  },
  fore: (f, box) => fgCrate(f, box.R - 40, box.H, box.B, OLIVE, 30),
};

/** A 3D print gantry: frame, a lit print bed and the laser line, a half-printed part. */
function printer(box: Box, x: number, w: number, tier: number, part: Ramp): void {
  const { b, bt } = box;
  const frame = tier >= 3 ? PEARL : HULL;
  const base = floorBlock(box, x, w, 14, 0.0, 0.24, frame, 2);
  const top = bt + 14;
  for (const px of [base.x0 + 2, base.x1 - 4]) {
    b.rect(px - 1, top - 1, 4, base.y0 - top + 2, OUTLINE);
    b.rect(px, top, 2, base.y0 - top, tn(frame, 4));
  }
  b.rect(base.x0, top - 2, base.x1 - base.x0 + 1, 5, tn(frame, 3));
  b.hline(base.x0, base.x1, top - 2, tn(frame, 5));
  b.hline(base.x0 - 1, base.x1 + 1, top + 3, OUTLINE);
  // print bed glow and the part
  b.rect(base.x0 + 5, base.y0 - 2, base.x1 - base.x0 - 9, 2, tn(SCREEN, 3));
  const cx = Math.round((base.x0 + base.x1) / 2);
  glowCone(box, cx, top + 12, base.y0 - 3, 2, 12, tn(SCREEN, 0));
  b.rect(cx - 10, base.y0 - 13, 20, 11, OUTLINE);
  b.rect(cx - 9, base.y0 - 12, 18, 10, tn(part, 2));
  b.vline(cx - 9, base.y0 - 11, base.y0 - 3, tn(part, 3));
  b.hline(cx - 9, cx + 8, base.y0 - 12, tn(SCREEN, 3)); // the layer being laid
  // the print head and its beam
  b.rect(cx - 5, top + 5, 10, 8, OUTLINE);
  b.rect(cx - 4, top + 6, 8, 6, tn(HULL, 4));
  b.vline(cx, top + 13, base.y0 - 14, tn(VISOR, 3));
}

/** An articulated robot arm (work orange) on a floor base. */
function robotArm(box: Box, x: number, pose: number): void {
  const { b, bb } = box;
  const by = bb - 6;
  b.rect(x - 7, by - 1, 14, 7, OUTLINE);
  b.rect(x - 6, by, 12, 6, tn(HULL, 2));
  const j1: [number, number] = [x, by - 4];
  const j2: [number, number] = [x + (pose ? 10 : -6), by - 28];
  const j3: [number, number] = [x + (pose ? 22 : 12), by - 22];
  for (const [a, c] of [
    [j1, j2],
    [j2, j3],
  ] as const) {
    for (let k = -2; k <= 2; k++) b.line(a[0] + k, a[1], c[0] + k, c[1], OUTLINE);
    for (let k = -1; k <= 1; k++) b.line(a[0] + k, a[1], c[0] + k, c[1], tn(ORANGE, k < 0 ? 4 : 3));
  }
  for (const j of [j1, j2]) {
    b.rect(j[0] - 3, j[1] - 3, 6, 6, OUTLINE);
    b.rect(j[0] - 2, j[1] - 2, 4, 4, tn(HULL, 3));
  }
  b.rect(j3[0] - 1, j3[1] - 2, 5, 3, tn(HULL, 4));
  b.set(j3[0] + 4, j3[1], tn(VISOR, 4));
}

const fabricator: RoomStyle = {
  spec: { light: 'cold', wall: ARMOR, wallTone: 1 },
  dress: (box, tier) => {
    const { b, bt, bl, br } = box;
    printer(box, bl + 6, 64, tier, tier >= 3 ? PEARL : GUN);
    if (tier >= 2) printer(box, bl + 78, 52, tier, OLIVE_PLATE);
    robotArm(box, br - 92, tier % 2);
    // parts bins on shelves
    const sx = br - 70;
    for (let k = 0; k < 3; k++) {
      const y = bt + 22 + k * 20;
      b.rect(sx, y + 10, 64, 2, tn(HULL, 4));
      for (let i = 0; i < 4; i++) {
        const ramp = [ORANGE, ACCENT, OLIVE, HULL][(i + k) % 4] as Ramp;
        b.rect(sx + 2 + i * 16, y + 2, 13, 8, OUTLINE);
        b.rect(sx + 3 + i * 16, y + 3, 11, 7, tn(ramp, 2));
        b.hline(sx + 3 + i * 16, sx + 13 + i * 16, y + 3, tn(ramp, 4));
        b.hline(sx + 5 + i * 16, sx + 9 + i * 16, y + 6, tn(IVORY, 4));
      }
    }
    screen(
      box,
      Math.round((bl + br) / 2) + (tier >= 2 ? 12 : -22),
      bt + 8,
      28,
      16,
      'graph',
      SCREEN,
      4,
    );
    cableSag(box, bl + 20, br - 40, bt + 2, 6);
    wallSign(box, 'FAB', br - 18, bt + 64);
  },
  fore: (f, box) => {
    fgCable(f, box.L + 16, box.T, 18);
    fgCrate(f, box.R - 38, box.H, box.B, HULL, 28);
  },
};

const foundry: RoomStyle = {
  spec: { light: 'forge', floor: 'grate', bare: true, wall: RUST, wallTone: 1 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // the furnace: a brick-lined block with a glowing mouth and a chimney hood
    const fx = bl + 6;
    const fw = tier >= 2 ? 70 : 58;
    for (const [w, c] of [
      [fw + 30, tn(RUST, 2)],
      [fw + 14, tn(RUST, 3)],
    ] as const)
      fillPoly(
        b,
        [
          [fx + fw / 2 - w / 2, bt],
          [fx + fw / 2 + w / 2, bt],
          [fx + fw / 2 + w / 2 + 10, bb],
          [fx + fw / 2 - w / 2 - 10, bb],
        ],
        c,
      );
    const f = floorBlock(box, fx, fw, 60, 0.0, 0.22, HULL, 1);
    for (let y = f.y0 + 3; y < f.y1; y += 5)
      for (let x = f.x0 + 2 + ((y >> 2) % 2) * 4; x < f.x1 - 1; x += 8)
        b.hline(x, x + 5, y, tn(RUST, 1));
    const mx = Math.round((f.x0 + f.x1) / 2);
    const my = f.y0 + 16;
    b.rect(mx - 17, my - 1, 34, 24, OUTLINE);
    for (const [k, c] of [
      [0, tn(EMBER, 2)],
      [4, tn(EMBER, 3)],
      [8, tn(EMBER, 4)],
    ] as const)
      b.rect(mx - 16 + k, my + k, 32 - 2 * k, 23 - k, c);
    b.hline(mx - 16, mx + 15, my + 22, tn(FLASH, 3));
    // chimney hood
    fillPoly(
      b,
      [
        [f.x0 - 2, f.y0],
        [f.x1 + 2, f.y0],
        [mx + 10, bt + 4],
        [mx - 10, bt + 4],
      ],
      tn(HULL, 2),
    );
    b.line(f.x0 - 2, f.y0, mx - 10, bt + 4, tn(HULL, 4));
    b.rect(mx - 10, bt - 1, 20, 6, tn(HULL, 1));
    // a crucible pouring on a rail
    const cx = f.x1 + 18;
    b.rect(cx - 7, bt + 6, 2, 30, tn(HULL, 0));
    b.rect(cx - 8, bt + 36, 16, 10, OUTLINE);
    b.rect(cx - 7, bt + 37, 14, 8, tn(HULL, 3));
    b.hline(cx - 7, cx + 6, bt + 37, tn(FLASH, 2));
    b.vline(cx + 7, bt + 46, bb - 8, tn(FLASH, 2));
    b.vline(cx + 8, bt + 46, bb - 8, tn(FLASH, 1));
    const mold = floorBlock(box, cx - 4, 22, 8, 0.0, 0.16, HULL, 2);
    b.hline(mold.x0 + 2, mold.x1 - 2, mold.y0 - 1, tn(FLASH, 2));
    // the armor press and armor stands
    const px = br - 98;
    const p = floorBlock(box, px, 34, 16, 0.0, 0.22, HULL, 2);
    b.rect(p.x0 + 2, bt + 8, 4, p.y0 - bt - 8, tn(HULL, 4));
    b.rect(p.x1 - 5, bt + 8, 4, p.y0 - bt - 8, tn(HULL, 2));
    b.rect(p.x0, bt + 6, p.x1 - p.x0 + 1, 8, tn(HAZARD, 1));
    for (let x = p.x0; x < p.x1; x += 6) b.rect(x, bt + 6, 3, 8, tn(SUIT, 1));
    b.rect(p.x0 + 8, bt + 14, p.x1 - p.x0 - 15, 18, tn(HULL, 3));
    b.rect(p.x0 + 8, p.y0 - 6, p.x1 - p.x0 - 15, 6, tn(ARMOR, 3)); // a plate on the die
    b.hline(p.x0 + 8, p.x1 - 8, p.y0 - 6, tn(ARMOR, 5));
    const stands = tier >= 2 ? 2 : 1;
    for (let k = 0; k < stands; k++) {
      const sx = br - 50 + k * 26;
      const plateR = tier >= 3 && k === stands - 1 ? PEARL : ARMOR;
      b.rect(sx - 6, bb - 2, 12, 3, tn(HULL, 0));
      b.vline(sx, bb - 20, bb - 2, tn(HULL, 4));
      b.rect(sx - 9, bb - 47, 18, 6, OUTLINE);
      b.rect(sx - 8, bb - 46, 16, 5, tn(plateR, 3)); // pauldrons
      b.rect(sx - 7, bb - 42, 14, 21, OUTLINE);
      b.rect(sx - 6, bb - 41, 12, 19, tn(plateR, 2)); // chest
      b.hline(sx - 6, sx + 5, bb - 41, tn(plateR, 4));
      b.vline(sx, bb - 39, bb - 24, tn(plateR, 1));
      if (plateR === PEARL) b.vline(sx - 3, bb - 38, bb - 26, tn(TEAL, 3));
    }
    // sparks off the press
    for (const [dx, dy] of [
      [-3, -2],
      [2, -4],
      [6, -1],
      [-6, -5],
    ] as const)
      b.set(p.x0 + 16 + dx, p.y0 - 7 + dy, tn(FLASH, 3));
    wallSign(box, 'FND', br - 20, bt + 2);
  },
  fore: (f, box) => {
    // an ingot stack in the corner, still warm
    const x = box.R - 40;
    const B = box.B;
    f.rect(x - 1, B - 10, 32, box.H - B + 10, OUTLINE);
    for (let k = 0; k < 3; k++) {
      f.rect(x + k * 4, B - 9 + k * 4, 30 - k * 4, 3, tn(KHAKI, 3 - (k % 2)));
      f.hline(x + k * 4, x + 29 - k * 4, B - 9 + k * 4, tn(EMBER, 3));
    }
    f.rect(x, B + 3, 30, box.H - B - 3, tn(HULL, 0));
    fgCable(f, box.L + 24, box.T, 12);
  },
};

/** The captain's chair from behind: a high back and armrests on a swivel post. */
function captainChair(box: Box, cx: number, tier: number): void {
  const { b, bb } = box;
  const top = bb - 40;
  const seat = tier >= 3 ? PEARL : WOOD;
  b.rect(cx - 2, bb - 10, 4, 10, tn(HULL, 3));
  b.rect(cx - 9, bb - 3, 18, 3, tn(HULL, 1));
  b.rect(cx - 11, top - 1, 22, 32, OUTLINE);
  b.rect(cx - 10, top, 20, 30, tn(seat, 2));
  b.rect(cx - 8, top + 2, 16, 22, tn(seat, 1));
  b.hline(cx - 10, cx + 9, top, tn(seat, 3));
  b.rect(cx - 15, top + 18, 6, 4, tn(HULL, 3));
  b.rect(cx + 9, top + 18, 6, 4, tn(HULL, 3));
  b.set(cx - 13, top + 19, tn(SCREEN, 3));
  b.set(cx + 12, top + 19, tn(AMBER, 2));
  if (tier >= 3) b.vline(cx, top + 3, top + 22, tn(TEAL, 3));
}

/** A server rack with blinking lights. */
function serverRack(box: Box, x: number, h: number, led: Ramp): void {
  const r = floorBlock(box, x, 14, h, 0, 0.1, HULL, 1);
  for (let y = r.y0 + 3; y < r.y1 - 2; y += 4) {
    box.b.hline(r.x0 + 2, r.x1 - 2, y, tn(HULL, 3));
    lights(box, r.x0 + 2, y + 1, [tn(led, 3), tn(led, (y >> 2) % 2 ? 2 : 4), tn(AMBER, 1)]);
  }
}

const bridge: RoomStyle = {
  spec: { light: 'blue', wallTone: 2 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    const cx = Math.round((bl + br) / 2);
    // the panoramic viewport on Eden, mullioned
    const vw = tier >= 2 ? 220 : 180;
    windowHole(box, cx - vw / 2, bt + 8, vw, 40, 6);
    for (let k = 1; k < 4; k++) {
      const x = Math.round(cx - vw / 2 + (k * vw) / 4);
      b.rect(x - 1, bt + 6, 3, 44, tn(HULL, 3));
      b.vline(x - 1, bt + 6, bt + 49, tn(HULL, 5));
      b.vline(x + 1, bt + 6, bt + 49, tn(HULL, 0));
    }
    // console banks either side, each with screens
    const banks = tier >= 2 ? 3 : 2;
    for (let k = 0; k < banks; k++) {
      for (const side of [-1, 1]) {
        const x = side < 0 ? bl + 22 + k * 36 : br - 54 - k * 36;
        consoleDesk(box, x, 32, SCREEN, k + side);
        screen(box, x + 3, bt + 56, 26, 14, k % 2 ? 'map' : 'graph', SCREEN, k * 3 + side);
      }
    }
    serverRack(box, bl + 2, 66, GREEN);
    serverRack(box, br - 16, 66, SCREEN);
    // the holo-table and the captain's chair at the centre
    const t = floorBlock(box, cx - 26, 52, 18, 0.06, 0.24, HULL, 2);
    b.rect(t.x0 + 2, t.y0 - 2, t.x1 - t.x0 - 3, 2, tn(VISOR, 3));
    glowCone(box, cx, bt + 56, t.y0 - 3, 14, 24, tn(SCREEN, 1));
    if (tier >= 3) {
      // a turning holo of Eden over the table (pearl ring mounts)
      for (let j = -11; j <= 11; j++)
        for (let i = -11; i <= 11; i++) {
          const d = Math.hypot(i, j);
          if (d > 11) continue;
          const y = t.y0 - 22 + j;
          const v = hash((i + 20) >> 1, (j + 20) >> 1, 7);
          b.set(cx + i, y, d > 10 ? tn(VISOR, 4) : v < 0.45 ? tn(TEAL, 3) : tn(SCREEN, 2));
        }
      b.rect(t.x0 - 2, t.y0 - 1, 4, 3, tn(PEARL, 4));
      b.rect(t.x1 - 1, t.y0 - 1, 4, 3, tn(PEARL, 4));
    } else {
      // a tactical map projected over the table
      for (let i = -14; i <= 14; i++)
        for (let j = 0; j < 6; j++)
          if (hash(i >> 1, j, 3) < 0.4) b.set(cx + i, t.y0 - 6 - j, tn(SCREEN, 3));
    }
    captainChair(box, cx + 46, tier);
    wallSign(box, 'CMD-01', bl + 22, bt + 2);
    void bb;
  },
  fore: (f, box) => {
    fgRail(f, box.L + 8, box.L + 70, box.B);
    fgRail(f, box.R - 70, box.R - 8, box.B);
  },
};

// --- M4c: Point Defense and the Chapel ----------------------------------------------------------------------
/** A brass shell standing up (4 x 9): a pointed tip, the case and a dark rim. */
function shellUp(b: PixelBuffer, x: number, y: number, tip: Ramp = ALERT): void {
  b.set(x + 1, y, tn(tip, 2));
  b.set(x + 2, y, tn(tip, 1));
  b.rect(x, y + 1, 4, 2, tn(tip, 1));
  b.set(x, y + 1, tn(tip, 2));
  b.rect(x, y + 3, 4, 5, tn(GOLD, 2));
  b.vline(x, y + 3, y + 7, tn(GOLD, 4));
  b.vline(x + 3, y + 3, y + 7, tn(GOLD, 1));
  b.hline(x, x + 3, y + 8, tn(GOLD, 0));
}

/**
 * The gun port: a slit window high on the back wall, and through it the barbette on the hull outside: a low turret
 * dome with its twin barrels raised toward Eden (a pearl dome at tier 3). The barrels cross the glass but leave most
 * of it open.
 */
function gunPort(box: Box, cx: number, y: number, w: number, tier: number, seed: number): void {
  const { b } = box;
  const h = 22;
  const x0 = cx - (w >> 1);
  windowHole(box, x0, y, w, h, 5);
  const shell = tier >= 3 ? PEARL : OLIVE;
  // the barbette, drawn on its own layer and outlined as one silhouette
  const t = new PixelBuffer(w, h + 4);
  const dx = Math.round(w * 0.32) + (seed % 2) * 2;
  const dy = h - 1;
  for (let k = 0; k < 2; k++) {
    const bx = dx + 4;
    const by = dy - 7 - k * 3;
    const len = w - bx - 6 - k * 3;
    for (let i = 0; i < len; i++) {
      const yy = by - Math.round(i * 0.45);
      t.set(bx + i, yy, tn(ARMOR, 4));
      t.set(bx + i, yy + 1, tn(ARMOR, 2));
    }
    const mx = bx + len - 1;
    const my = by - Math.round((len - 1) * 0.45);
    t.rect(mx - 2, my - 1, 3, 4, tn(ARMOR, 3));
    t.set(mx - 2, my - 1, tn(ARMOR, 5));
  }
  for (let j = -8; j <= 0; j++)
    for (let i = -11; i <= 11; i++) {
      if ((i / 11.5) ** 2 + (j / 8) ** 2 > 1) continue;
      const lit = -i * 0.35 - j;
      t.set(dx + i, dy + j, tn(shell, lit > 6 ? 4 : lit > 2.5 ? 3 : 2));
    }
  t.rect(dx - 4, dy - 6, 7, 3, tn(GUN, 1));
  t.set(dx - 3, dy - 5, tier >= 3 ? tn(TEAL, 4) : tn(ALERT, 2));
  t.set(dx - 2, dy - 5, tier >= 3 ? tn(TEAL, 3) : tn(ALERT, 1));
  outline(t);
  b.blit(t, x0, y);
  // the port's armoured sill
  b.rect(x0 + 1, y + h - 1, w - 2, 4, OUTLINE);
  b.rect(x0 + 2, y + h, w - 4, 2, tn(HULL, 3));
  b.hline(x0 + 2, x0 + w - 3, y + h, tn(HULL, 4));
  for (let x = x0 + 5; x < x0 + w - 3; x += 6) b.set(x, y + h + 1, tn(HULL, 1));
}

/** The breech under the port: the turret ring's housing, the breech block, recoil buffers and a feed throat. */
function breech(box: Box, cx: number, y: number, tier: number): { feedX: number; feedY: number } {
  const { b } = box;
  const w = 38;
  const x0 = cx - (w >> 1);
  // the turret ring overhead (a curved housing, olive drab with bolts)
  b.rect(x0 - 3, y - 1, w + 6, 8, OUTLINE);
  b.rect(x0 - 2, y, w + 4, 6, tn(OLIVE, 3));
  b.hline(x0 - 2, x0 + w + 1, y, tn(OLIVE, 4));
  b.hline(x0 - 2, x0 + w + 1, y + 5, tn(OLIVE, 1));
  for (let x = x0; x < x0 + w; x += 5) b.set(x, y + 2, tn(OLIVE, 1));
  // the breech block: a heavy dark box with a hazard edge and a loading tray
  const top = y + 7;
  b.rect(x0 + 4, top, w - 8, 20, OUTLINE);
  b.rect(x0 + 5, top, w - 10, 19, tn(GUN, 3));
  b.vline(x0 + 5, top, top + 18, tn(GUN, 4));
  b.vline(x0 + w - 6, top, top + 18, tn(GUN, 1));
  b.rect(x0 + 10, top + 4, w - 20, 9, tn(GUN, 1));
  b.hline(x0 + 10, x0 + w - 11, top + 4, OUTLINE);
  for (let x = x0 + 5; x < x0 + w - 5; x++)
    b.set(x, top + 18, ((x >> 1) & 1) === 0 ? tn(HAZARD, 1) : OUTLINE);
  // recoil buffers either side
  for (const s of [-1, 1]) {
    const px = s < 0 ? x0 : x0 + w - 4;
    b.rect(px, top, 4, 14, OUTLINE);
    b.rect(px + 1, top, 2, 13, tn(ARMOR, 4));
    b.set(px + 1, top + 6, tn(ARMOR, 2));
  }
  // status: a ready light, a teal fire-control link at tier 3
  b.rect(x0 + 12, top + 7, 3, 2, tn(GREEN, 4));
  b.rect(x0 + 17, top + 7, 3, 2, tn(AMBER, 1));
  if (tier >= 3) {
    b.hline(x0 + 6, x0 + w - 7, top + 1, tn(TEAL, 3));
    b.rect(x0 + w - 16, top + 7, 4, 2, tn(TEAL, 4));
  }
  return { feedX: x0 + 2, feedY: top + 12 };
}

/** The targeting scope: a dark red screen with a lead reticle on a contact, range rings and a bearing scale. */
function targetScreen(box: Box, x: number, y: number, w: number, h: number, seed: number): void {
  const { b } = box;
  b.rect(x - 2, y - 2, w + 4, h + 4, OUTLINE);
  b.rect(x - 1, y - 1, w + 2, h + 2, tn(HULL, 3));
  b.hline(x - 1, x + w, y + h, tn(HULL, 1));
  b.rect(x, y, w, h, tn(RED, 0));
  const cx = x + (w >> 1);
  const cy = y + (h >> 1);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const d = Math.hypot(x + i + 0.5 - cx, y + j + 0.5 - cy);
      if (Math.abs(d - h * 0.42) < 0.55) b.set(x + i, y + j, tn(RED, 1));
    }
  b.hline(x + 1, x + w - 2, cy, tn(RED, 1));
  b.vline(cx, y + 1, y + h - 2, tn(RED, 1));
  // the contact and its lead reticle
  const tx = x + 3 + Math.round(hash(seed, 1, 11) * (w - 8));
  const ty = y + 2 + Math.round(hash(seed, 2, 11) * (h - 6));
  b.set(tx, ty, tn(ALERT, 2));
  b.set(tx + 1, ty, tn(ALERT, 2));
  for (const [dx, dy] of [
    [-2, -2],
    [3, -2],
    [-2, 2],
    [3, 2],
  ] as const)
    b.set(tx + dx, ty + dy, tn(AMBER, 2));
  for (let i = 0; i < 4; i++) b.set(x + 1 + i * 2, y + h - 2, tn(AMBER, i % 2 ? 0 : 1));
  b.set(x, y, tn(RED, 4));
}

/** A rotating alarm beacon on a wall bracket. */
function beacon(b: PixelBuffer, x: number, y: number): void {
  b.rect(x - 3, y - 1, 7, 7, OUTLINE);
  b.rect(x - 2, y, 5, 4, tn(ALERT, 1));
  b.rect(x - 1, y, 2, 2, tn(ALERT, 2));
  b.rect(x - 3, y + 4, 7, 2, tn(HULL, 3));
  // the beam's hard-banded fan on the wall
  for (let i = 1; i < 9; i++) {
    b.set(x + 3 + i, y + 1 - (i >> 1), tn(RED, 2));
    if (i < 6) b.set(x + 3 + i, y + 2 - (i >> 2), tn(RED, 1));
  }
}

const pointDefense: RoomStyle = {
  spec: { light: 'cold', wall: HULL, wallTone: 2, floor: 'grate' },
  dress: (box, tier, cells) => {
    const { b, bt, bb } = box;
    for (let i = 0; i < cells; i++) {
      const [x0, x1] = cellSpan(box, i);
      const last = i === cells - 1;
      // the gun station: port and breech in the middle of the bay (left of centre when the console shares it)
      const cx = Math.round(x0 + (x1 - x0) * (last ? 0.42 : 0.55));
      gunPort(box, cx, bt + 2, tier >= 2 ? 56 : 50, tier, i);
      const br = breech(box, cx, bt + 26, tier);
      // the magazine: a ready-ammo hopper on the floor at the left with shells on top, a stencil band
      const mx = x0 + 2;
      const mag = floorBlock(box, mx, 20, 34, 0.0, 0.2, OLIVE, 2);
      for (let k = 0; k < 3; k++) shellUp(b, mag.x0 + 2 + k * 5, mag.y0 - 9);
      b.rect(mag.x0 + 1, mag.y0 + 6, mag.x1 - mag.x0 - 1, 5, tn(HAZARD, 1));
      stencil(box, 'AMMO', mag.x0 + 2, mag.y0 + 6, OUTLINE);
      // the feed belt: a chain of shells from the hopper up into the breech's feed throat
      const sx = mag.x0 + 8;
      const sy = mag.y0 - 12;
      const ex = br.feedX;
      const ey = br.feedY;
      const steps = Math.max(1, Math.round(Math.hypot(ex - sx, ey - sy) / 4));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const px = Math.round(sx + (ex - sx) * t);
        const py = Math.round(sy + (ey - sy) * t - Math.sin(t * Math.PI) * 10);
        b.rect(px - 1, py - 1, 5, 4, OUTLINE);
        b.rect(px, py, 3, 2, tn(GOLD, k % 2 ? 2 : 3));
        b.set(px + 2, py, tn(ALERT, 1));
      }
      if (tier >= 2) {
        // a ready rack of shells along the wall between the hopper and the breech
        const rx = mag.x1 + 4;
        const rw = Math.max(0, cx - 22 - rx);
        if (rw >= 8) {
          plate(box, rx, bb - 30, rw, 26, HULL, 1);
          for (let x = rx + 1; x + 4 <= rx + rw; x += 5) {
            shellUp(b, x, bb - 28);
            shellUp(b, x, bb - 16);
          }
        }
        floorHazard(box, cx - 20, cx + 20, 0.02, 0.12);
      }
      if (last) {
        // the gunner's station: a console, the targeting scope and a contact plot above it
        const kx = x1 - 34;
        consoleDesk(box, kx, 32, RED, i + 3);
        targetScreen(box, kx + 3, bt + 34, 26, 18, i * 7 + tier);
        if (tier >= 2) screen(box, kx + 3, bt + 10, 26, 14, 'radar', GREEN, 5);
        else lights(box, kx + 6, bt + 12, [tn(ALERT, 2), tn(AMBER, 1), tn(GREEN, 3)]);
        if (tier >= 3) {
          // the Aegis-alloy fire control: a teal lead holo projected over the console
          const hx = kx + 16;
          const hy = bt + 62;
          for (let a = 0; a < 48; a++) {
            const t = (a / 48) * Math.PI * 2;
            b.set(hx + Math.round(Math.cos(t) * 9), hy + Math.round(Math.sin(t) * 3), tn(TEAL, 3));
          }
          b.vline(hx, hy - 6, hy + 6, tn(TEAL, 4));
          b.hline(hx - 3, hx + 3, hy, tn(TEAL, 4));
          glowCone(box, hx, hy + 4, bb - 22, 2, 6, tn(TEAL, 1));
        }
      } else {
        // a second hopper and a shell crate in the bay that has no console
        const c = crate(box, x1 - 26, 22, 14, 0.06, 0.24, OLIVE);
        stencil(box, '40', c.x0 + 4, c.y0 + 3, tn(HAZARD, 1));
        if (tier >= 2) crateOn(box, c, 3, 14, 8, OLIVE);
      }
    }
    beacon(b, box.bl + 4, bt + 4);
    wallSign(box, 'PD', box.bl + 12, bt + 2);
  },
  fore: (f, box, tier) => {
    // a stack of spent casings in a bin at the front and a feed cable from the ceiling
    const x = box.R - 36;
    const B = box.B;
    f.rect(x - 1, B - 12, 28, box.H - B + 12, OUTLINE);
    f.rect(x, B - 11, 26, box.H - B + 11, tn(OLIVE, 1));
    f.hline(x, x + 25, B - 11, tn(OLIVE, 3));
    for (let k = 0; k < 6; k++) {
      f.rect(x + 2 + k * 4, B - 14 + (k % 2), 3, 3, tn(GOLD, 2 + (k % 2)));
    }
    fgCable(f, box.L + 22, box.T, tier >= 2 ? 18 : 12);
  },
};

/**
 * The Memorial Wall's name plates, in the Chapel's texture px (one-cell room): a grid of `cols` x `rows` recessed
 * plates, filled from the top left by the memorial overlay (src/game/pixel/ship/defense.ts). Must match MEMORIAL_WALL
 * in src/game/colony/art.ts.
 */
export const MEMORIAL_PLATES = {
  x: 46,
  y: 48,
  cols: 5,
  rows: 6,
  dx: 9,
  dy: 7,
  w: 8,
  h: 4,
} as const;

/** A candle on a stand: wax, wick and a two-tone flame, `h` tall. */
function candle(b: PixelBuffer, x: number, y: number, h: number, holo = false): void {
  const wax = holo ? TEAL : IVORY;
  b.rect(x - 1, y - h, 3, h, OUTLINE);
  b.vline(x, y - h + 1, y - 1, tn(wax, holo ? 2 : 4));
  b.set(x, y - h, OUTLINE);
  b.set(x, y - h - 1, holo ? tn(TEAL, 4) : tn(FLASH, 2));
  b.set(x, y - h - 2, holo ? tn(TEAL, 3) : tn(LAMP, 3));
}

const chapel: RoomStyle = {
  spec: { light: 'warm', wall: WARM, wallTone: 2, lamps: [0.82] },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    const M = MEMORIAL_PLATES;
    // the Memorial Wall: a slate panel in a frame (steel, brass at tier 2, pearl at tier 3) with an emblem
    const wx = M.x - 5;
    const wy = M.y - 13;
    const ww = M.cols * M.dx + 9;
    const wh = M.rows * M.dy + 17;
    const frame = tier >= 3 ? PEARL : tier >= 2 ? GOLD : HULL;
    b.rect(wx - 2, wy - 2, ww + 4, wh + 4, OUTLINE);
    b.rect(wx - 1, wy - 1, ww + 2, wh + 2, tn(frame, 3));
    b.hline(wx - 1, wx + ww, wy - 1, tn(frame, 4));
    b.vline(wx - 1, wy - 1, wy + wh, tn(frame, 4));
    b.rect(wx, wy, ww, wh, tn(CHARCOAL, 1));
    b.hline(wx, wx + ww - 1, wy, tn(CHARCOAL, 2));
    // the emblem at the top: the Ember's rising sun over the horizon line, in brass
    const ex = wx + (ww >> 1);
    const ey = wy + 9;
    for (let j = 0; j < 5; j++)
      for (let i = -5; i <= 5; i++) if (Math.hypot(i, j) < 5.2) b.set(ex + i, ey - j, tn(GOLD, 3));
    b.hline(ex - 9, ex + 9, ey + 1, tn(GOLD, 4));
    for (const dx of [-8, -6, 6, 8]) b.set(ex + dx, ey - 2, tn(GOLD, 2));
    // the recessed plate slots
    for (let r = 0; r < M.rows; r++)
      for (let c = 0; c < M.cols; c++) {
        const px = M.x + c * M.dx;
        const py = M.y + r * M.dy;
        b.rect(px, py, M.w, M.h, tn(CHARCOAL, 0));
        b.hline(px, px + M.w - 1, py + M.h, tn(CHARCOAL, 2));
      }
    // a votive shelf under the wall
    const sy = wy + wh + 3;
    b.rect(wx - 2, sy, ww + 4, 3, OUTLINE);
    b.hline(wx - 1, wx + ww, sy + 1, tn(WOOD, 3));
    for (let k = 0; k < (tier >= 2 ? 4 : 2); k++) candle(b, wx + 6 + k * 11, sy, 4 + (k % 2) * 2);
    // the quiet window: a round port on the stars, a pearl arch at tier 3
    const px = br - 30;
    const py = bt + 10;
    windowHole(box, px, py, 24, 24, 8);
    if (tier >= 3) {
      for (let a = 0; a <= 32; a++) {
        const t = Math.PI + (a / 32) * Math.PI;
        const ax = px + 12 + Math.round(Math.cos(t) * 18);
        const ay = py + 14 + Math.round(Math.sin(t) * 19);
        b.rect(ax - 1, ay - 1, 3, 3, tn(PEARL, a % 4 ? 3 : 5));
      }
      b.vline(px - 6, py + 14, py + 30, tn(PEARL, 4));
      b.vline(px + 30, py + 14, py + 30, tn(PEARL, 2));
    }
    // the altar under it: a draped table with candles and a holo-light above
    const t = table(box, px - 5, 34, 18, 0.0, 0.16, WOOD);
    b.rect(t.x0 + 3, t.y0 + 1, t.x1 - t.x0 - 5, 8, tn(tier >= 2 ? FABRIC : KHAKI, 2));
    b.hline(t.x0 + 3, t.x1 - 3, t.y0 + 1, tn(tier >= 2 ? FABRIC : KHAKI, 4));
    if (tier >= 2) b.vline(Math.round((t.x0 + t.x1) / 2), t.y0 + 2, t.y0 + 8, tn(GOLD, 3));
    const n = tier >= 2 ? 5 : 3;
    for (let k = 0; k < n; k++)
      candle(
        b,
        t.x0 + 6 + Math.round((k * (t.x1 - t.x0 - 12)) / (n - 1)),
        t.y0,
        4 + ((k * 3) % 4),
        tier >= 3 && k % 2 === 1,
      );
    // the holo-light: a soft star of light hanging over the altar (warm, teal at tier 3)
    const hx = Math.round((t.x0 + t.x1) / 2);
    const hy = py + 34;
    const hl = tier >= 3 ? TEAL : LAMP;
    for (const [dx, dy] of [
      [0, -3],
      [0, 3],
      [-3, 0],
      [3, 0],
      [-1, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
    ] as const)
      b.set(hx + dx, hy + dy, tn(hl, 2));
    b.set(hx, hy, tn(hl, 3));
    glowCone(box, hx, hy + 4, t.y0 - 8, 2, 10, box.light.wall[1]);
    // pews: two rows of short benches with backs, facing the wall
    for (const [z0, z1] of [
      [0.08, 0.16],
      [0.2, 0.28],
    ] as const) {
      const r = floorBlock(box, bl + 6, 46, 9, z0, z1, WOOD, 2);
      b.rect(r.x0 + 1, r.y0 + 3, r.x1 - r.x0 - 1, r.y1 - r.y0 - 2, tn(HULL, 0));
      b.rect(r.x0, r.y0 - 8, r.x1 - r.x0 + 1, 3, OUTLINE);
      b.hline(r.x0 + 1, r.x1 - 1, r.y0 - 7, tn(WOOD, 3));
      b.vline(r.x0 + 2, r.y0 - 6, r.y0, tn(WOOD, 1));
      b.vline(r.x1 - 2, r.y0 - 6, r.y0, tn(WOOD, 1));
    }
    if (tier >= 2) {
      stamp(b, PLANT, br - 8, bb - 8);
    }
    void bb;
  },
  fore: (f, box, tier) => {
    // a tall candle stand in the front corner, its flame lit
    const x = box.L + 14;
    const B = box.B;
    f.rect(x - 1, B - 40, 4, box.H - B + 40, tn(SUIT, 1));
    f.rect(x - 5, box.H - 3, 12, 3, tn(SUIT, 1));
    f.rect(x - 4, B - 42, 10, 3, tn(SUIT, 2));
    f.rect(x, B - 48, 2, 6, tn(IVORY, 4));
    f.set(x, B - 49, tn(FLASH, 2));
    f.set(x + 1, B - 50, tn(LAMP, 3));
    f.set(x, B - 50, tn(FLASH, 3));
    if (tier >= 2) fgCable(f, box.R - 24, box.T, 10);
  },
};

// --- the Signal (M4d) ----------------------------------------------------------------------------------------
/**
 * The Dampener Core (two cells, fixed): the baffle column in the middle of the bay, where the ship's own noise is
 * drawn down a stack of damping plates round a dark, quiet heart (deep UTSC blue, never the Reactor's cyan), between
 * two Engineer stations whose scopes show the noise and its inverse cancelling. Positions the working overlay
 * (./signal.ts) relies on.
 */
export const DAMPENER = {
  /** The column's centre x and its glass heart (top and bottom y, half width). */
  cx: 176,
  heartTop: 52,
  heartBottom: 100,
  heartHw: 10,
  /** The two stations' scopes (top-left, size), one per cell. */
  scopes: [
    { x: 64, y: 48, w: 34, h: 20 },
    { x: 254, y: 48, w: 34, h: 20 },
  ],
} as const;

/** A wall scope showing a noise trace (amber) and its inverse (screen blue) on one baseline. */
function noiseScope(box: Box, x: number, y: number, w: number, h: number, seed: number): void {
  const { b } = box;
  screen(box, x, y, w, h, 'blank', SCREEN, seed);
  const mid = y + (h >> 1);
  b.hline(x + 1, x + w - 2, mid, tn(SCREEN, 2));
  for (let i = 1; i < w - 1; i++) {
    const a = Math.round(
      Math.sin((i + seed) * 0.55) * (h * 0.3) * (0.6 + 0.4 * hash(i >> 2, seed, 3)),
    );
    b.set(x + i, mid - a, tn(AMBER, 2));
    b.set(x + i, mid + a, tn(SCREEN, 3));
  }
}

/** Acoustic wedge panels on the back wall: a sawtooth relief of dark foam pyramids. */
function wedgePanel(box: Box, x0: number, x1: number, y0: number, y1: number): void {
  const { b } = box;
  b.rect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3, OUTLINE);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) % 8;
      const v = (y - y0) % 8;
      // each 8 x 8 tile is a pyramid: lit face up-left, shaded face down-right, alternate tiles turned
      const flip = (((x - x0) >> 3) + ((y - y0) >> 3)) % 2 === 1;
      const lit = flip ? u < v : u + v < 7;
      const edge = flip ? u === v : u + v === 7;
      b.set(x, y, edge ? tn(SUIT, 3) : lit ? tn(SUIT, 2) : tn(SUIT, 1));
    }
}

const dampenerCore: RoomStyle = {
  spec: { light: 'cold', wall: ARMOR, wallTone: 2, floor: 'grate', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    const D = DAMPENER;
    const cx = D.cx;
    // the wedge foam: tier 1 a patch behind each station, tier 2 and up the whole wall either side of the column
    if (tier >= 2) {
      wedgePanel(box, bl + 2, cx - 46, bt + 4, bb - 30);
      wedgePanel(box, cx + 46, br - 2, bt + 4, bb - 30);
    } else {
      wedgePanel(box, bl + 10, bl + 57, bt + 34, bb - 30);
      wedgePanel(box, br - 57, br - 10, bt + 34, bb - 30);
    }
    // the heavy conduits that bring the ship's emitters' lines down into the column
    pipeV(box, cx - 30, bt, bb - 8, tier >= 3 ? PEARL : HULL, 2);
    pipeV(box, cx + 30, bt, bb - 8, tier >= 3 ? PEARL : HULL, 2);
    pipeH(box, cx - 30, cx + 30, bt + 6, HULL, 2);
    // the plinth
    floorBlock(box, cx - 34, 68, 10, 0.0, 0.3, HULL, 2);
    floorHazard(box, cx - 44, cx + 44, 0.32, 0.42);
    // the column: a dark glass heart (deep blue, dimmer the quieter) inside a cage of damping plates
    const hw = D.heartHw;
    const y0 = D.heartTop;
    const y1 = D.heartBottom;
    b.rect(cx - hw - 1, y0 - 1, hw * 2 + 2, y1 - y0 + 2, OUTLINE);
    for (let x = cx - hw; x < cx + hw; x++) {
      const d = Math.abs(x + 0.5 - cx) / hw;
      b.vline(x, y0, y1, d < 0.35 ? tn(ACCENT, 2) : d < 0.7 ? tn(ACCENT, 1) : tn(ACCENT, 0));
    }
    // the plates: wide flat baffles stacked up the column, each lit on its top edge, a gap of shadow between
    const plateW = tier >= 2 ? 30 : 26;
    const step = tier >= 2 ? 8 : 10;
    const shell = tier >= 3 ? PEARL : ARMOR;
    for (let y = y0 + 4; y <= y1 - 4; y += step) {
      b.rect(cx - plateW - 1, y - 1, plateW * 2 + 2, 5, OUTLINE);
      b.rect(cx - plateW, y, plateW * 2, 3, tn(shell, 2));
      b.hline(cx - plateW, cx + plateW - 1, y, tn(shell, 4));
      b.hline(cx - plateW + 1, cx + plateW - 2, y + 2, tn(shell, 1));
      // the heart shows through the slot in each plate
      b.rect(cx - 3, y + 1, 6, 1, tn(ACCENT, 3));
    }
    // the caps: a heavy crown and foot, coil rings in gold (tier 3: the Aegis-alloy field ring)
    for (const [y, h] of [
      [y0 - 12, 10],
      [y1 + 1, 7],
    ] as const) {
      b.rect(cx - 21, y - 1, 42, h + 2, OUTLINE);
      b.rect(cx - 20, y, 40, h, tn(HULL, 3));
      b.hline(cx - 20, cx + 19, y, tn(HULL, 5));
      b.hline(cx - 20, cx + 19, y + h - 1, tn(HULL, 1));
      for (let x = cx - 16; x < cx + 16; x += 4) b.vline(x, y + 2, y + h - 2, tn(HULL, 2));
    }
    for (const y of [y0 + 1, y1 - 2]) {
      b.hline(cx - hw - 3, cx + hw + 2, y, tier >= 3 ? tn(TEAL, 3) : tn(GOLD, 3));
      b.hline(cx - hw - 3, cx + hw + 2, y + 1, tier >= 3 ? tn(TEAL, 1) : tn(GOLD, 1));
    }
    if (tier >= 3) {
      // the refit's damping halo: a pearl ring clamped round the column with teal seams
      for (let a = 0; a < 96; a++) {
        const t = (a / 96) * Math.PI * 2;
        const x = cx + Math.round(Math.cos(t) * 32);
        const y = y0 + 22 + Math.round(Math.sin(t) * 6);
        if (Math.sin(t) < 0 && Math.abs(Math.cos(t)) < 0.8) continue; // behind the column
        b.set(x, y, tn(PEARL, 4));
        b.set(x, y + 1, tn(PEARL, 2));
        if (a % 8 === 0) b.set(x, y, tn(TEAL, 4));
      }
    }
    // the two Engineer stations, one a cell: a desk, the noise scope, a dial bank
    D.scopes.forEach((s, i) => {
      const kx = s.x - 4 + (i === 0 ? 0 : 0);
      consoleDesk(box, kx, s.w + 8, SCREEN, i + 2);
      noiseScope(box, s.x, s.y, s.w, s.h, i * 5 + tier);
      // the attenuation dials: amber needles
      for (let k = 0; k < 3; k++) {
        const dx = s.x + 4 + k * 11;
        const dy = s.y + s.h + 8;
        b.rect(dx - 1, dy - 1, 7, 7, OUTLINE);
        b.rect(dx, dy, 5, 5, tn(IVORY, 3));
        b.line(dx + 2, dy + 3, dx + (k === 1 ? 4 : 1), dy + 1, tn(ALERT, 1));
      }
      if (tier >= 2)
        screen(box, s.x + (i === 0 ? -14 : s.w + 4), s.y + 2, 10, 16, 'graph', GREEN, 3 + i);
    });
    // a porthole on the stars over the right station, a status strip over the left
    windowHole(box, cx + 50, bt + 6, 22, 16, 5);
    lights(box, bl + 6, bt + 8, [tn(GREEN, 3), tn(GREEN, 3), tn(AMBER, 1), tn(ACCENT, 3)]);
    if (tier >= 2) {
      // spare plates racked by the left station
      const r = floorBlock(box, bl + 2, 12, 34, 0.0, 0.1, HULL, 1);
      for (let y = r.y0 + 3; y < r.y1 - 2; y += 5) b.hline(r.x0 + 1, r.x1 - 1, y, tn(ARMOR, 4));
    }
    wallSign(box, 'DMP', cx - 7, bt + 2 - 0);
  },
  fore: (f, box, tier) => {
    fgRail(f, box.L + 6, box.L + 44, box.B);
    fgCable(f, box.R - 40, box.T, tier >= 2 ? 16 : 10);
    fgDrum(f, box.R - 30, box.H, box.B, HULL);
  },
};

/**
 * The Comms Array (one cell, no crew): a transmitter cabinet of valves, the operator's desk with a headset, the
 * waveguide from the ceiling and, through the big viewport, the dish on the hull (tier 3: a pearl phased array).
 * The overlay (./signal.ts) draws it broadcasting (wide arcs) or on tight-beam (one narrow beam).
 */
export const COMMS = {
  /** The emitter (the dish's feed horn) the overlay's waves and beam start from. */
  emitter: { x: 112, y: 50 },
  /** The viewport the dish is seen through. */
  window: { x: 78, y: 34, w: 54, h: 34 },
  /** The beam-mode lamps on the cabinet: broadcast (amber) and tight-beam (green). */
  lamps: { x: 46, y: 64 },
} as const;

const commsArray: RoomStyle = {
  spec: { light: 'blue', wall: HULL, wallTone: 3 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    const C = COMMS;
    const w = C.window;
    windowHole(box, w.x, w.y, w.w, w.h, 6);
    // the antenna on the hull outside, seen through the glass: a strut from below, the dish, the feed horn
    const ex = C.emitter.x;
    const ey = C.emitter.y;
    b.rect(ex + 4, ey + 6, 3, w.y + w.h - ey - 6, tn(GUN, 3));
    b.vline(ex + 4, ey + 6, w.y + w.h - 1, tn(GUN, 4));
    if (tier >= 3) {
      // a phased array: a tilted pearl panel of teal cells
      fillPoly(
        b,
        [
          [ex - 4, ey - 8],
          [ex + 20, ey - 14],
          [ex + 22, ey + 10],
          [ex - 2, ey + 12],
        ],
        OUTLINE,
      );
      fillPoly(
        b,
        [
          [ex - 3, ey - 7],
          [ex + 19, ey - 13],
          [ex + 21, ey + 9],
          [ex - 1, ey + 11],
        ],
        tn(PEARL, 3),
      );
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++)
          b.rect(ex + 1 + i * 5, ey - 7 + j * 5 - i, 3, 3, tn(TEAL, j % 2 ? 2 : 3));
    } else {
      // a parabolic dish facing up and right, its rim lit
      for (let k = -12; k <= 12; k++) {
        const x = ex + 6 + Math.round(k * 0.5) - Math.round((k * k) / 28);
        const y = ey + 2 + k;
        b.hline(x - 2, x + 2, y, tn(IVORY, Math.abs(k) > 9 ? 2 : 3));
        b.set(x + 3, y, tn(IVORY, 5));
        b.set(x - 3, y, OUTLINE);
      }
      b.line(ex + 9, ey - 9, ex + 1, ey, tn(GUN, 4));
      b.line(ex + 9, ey + 13, ex + 1, ey, tn(GUN, 4));
    }
    b.rect(ex - 1, ey - 1, 3, 3, tn(tier >= 2 ? VISOR : SCREEN, 3)); // the feed horn
    if (tier >= 2) {
      // a second, smaller dish lower in the window
      for (let k = -5; k <= 5; k++) {
        const x = w.x + 44 + Math.round(k * 0.4) - Math.round((k * k) / 16);
        b.hline(x - 1, x + 1, w.y + w.h - 9 + k * 0.6, tn(IVORY, 2));
      }
    }
    // the waveguide: a square duct from the ceiling down the wall into the cabinet
    const gx = bl + 10;
    b.rect(gx - 1, bt - 1, 8, 36, OUTLINE);
    b.rect(gx, bt, 6, 34, tn(GOLD, 2));
    b.vline(gx, bt, bt + 33, tn(GOLD, 4));
    b.vline(gx + 5, bt, bt + 33, tn(GOLD, 1));
    for (let y = bt + 4; y < bt + 34; y += 7) b.hline(gx - 1, gx + 6, y, tn(GOLD, 0));
    // the transmitter cabinet: valves behind a grille, a VU meter, the beam-mode lamps
    const cab = floorBlock(box, bl + 2, 26, 54, 0.0, 0.14, OLIVE, 2);
    for (let k = 0; k < (tier >= 2 ? 4 : 3); k++) {
      const vx = cab.x0 + 3 + k * 5;
      const vy = cab.y0 + 6;
      b.rect(vx - 1, vy - 1, 5, 9, OUTLINE);
      b.rect(vx, vy, 3, 7, tn(GLASS, 3));
      b.rect(vx + 1, vy + 3, 1, 3, tn(FLASH, 1 + (k % 2)));
    }
    b.rect(cab.x0 + 3, cab.y0 + 18, 18, 8, OUTLINE);
    b.rect(cab.x0 + 4, cab.y0 + 19, 16, 6, tn(LAMP, 2));
    b.line(cab.x0 + 6, cab.y0 + 24, cab.x0 + 14, cab.y0 + 20, OUTLINE);
    for (const [i, c] of [AMBER, GREEN].entries()) {
      b.rect(C.lamps.x + i * 7 - 1, C.lamps.y - 1, 5, 5, OUTLINE);
      b.rect(C.lamps.x + i * 7, C.lamps.y, 3, 3, tn(c, 0)); // dark: the overlay lights the mode in use
    }
    stencil(box, 'TB', C.lamps.x + 7, C.lamps.y + 5, tn(OLIVE, 4));
    // the operator's station: a desk, the message log, a headset on its hook
    const desk = consoleDesk(box, br - 40, 38, SCREEN, 5);
    screen(box, br - 37, bt + 50, 30, 14, 'text', SCREEN, 3);
    const hx = desk.x0 + 4;
    const hy = desk.y0 - 7;
    for (let a = 0; a <= 10; a++) {
      const t = Math.PI * (a / 10);
      b.set(hx + 4 - Math.round(Math.cos(t) * 4), hy - Math.round(Math.sin(t) * 4), tn(GUN, 4));
    }
    b.rect(hx - 1, hy - 1, 3, 4, tn(GUN, 2));
    b.rect(hx + 7, hy - 1, 3, 4, tn(GUN, 2));
    if (tier >= 2) {
      // a patch bay: a jack field with looping cords
      const px = bl + 32;
      const py = bt + 44;
      plate(box, px, py, 24, 14, HULL, 2);
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 5; i++) b.set(px + 3 + i * 4, py + 4 + j * 5, OUTLINE);
      cableSag(box, px + 3, px + 19, py + 4, 18, tn(ALERT, 1));
      cableSag(box, px + 7, px + 15, py + 9, 12, tn(ACCENT, 3));
    }
    if (tier >= 3) {
      // the refit's beam former under the window: a pearl bar with teal tuning pips
      b.rect(w.x - 1, w.y + w.h + 5, w.w + 2, 5, OUTLINE);
      b.rect(w.x, w.y + w.h + 6, w.w, 3, tn(PEARL, 3));
      for (let x = w.x + 3; x < w.x + w.w - 2; x += 6) b.set(x, w.y + w.h + 7, tn(TEAL, 4));
    }
    wallSign(box, 'COM', bl + 19, bt + 4);
    void bb;
  },
  fore: (f, box, tier) => {
    fgCable(f, box.L + 26, box.T, tier >= 2 ? 14 : 9);
    fgCrate(f, box.R - 40, box.H, box.B, HULL, 30);
  },
};

/** M4e: the ground war's rooms (./groundRooms): the Drop Bay, the Weapons Deck and the Hangar. */
const dropBay: RoomStyle = GROUND_ROOMS.drop_bay;
const weaponsDeck: RoomStyle = GROUND_ROOMS.weapons_deck;
const hangar: RoomStyle = GROUND_ROOMS.hangar;

export const SHIP_ROOMS: Readonly<Record<ShipRoomType, RoomStyle>> = {
  command_bunker: bridge,
  quarters,
  mess_hall: messHall,
  reactor,
  hydroponics,
  mine_shaft: salvageBay,
  lab,
  storage_depot: storage,
  medbay,
  shield_array: shieldArray,
  sensor_suite: sensorSuite,
  barracks,
  training_range: trainingRange,
  armory,
  fabricator,
  foundry,
  point_defense: pointDefense,
  chapel,
  dampener_core: dampenerCore,
  comms_array: commsArray,
  drop_bay: dropBay,
  weapons_deck: weaponsDeck,
  hangar,
  // M4f: placeholders until the Rec Deck and Precursor Vault have their own art.
  rec_deck: placeholderOf(messHall, GOLD),
  precursor_vault: placeholderOf(lab, PEARL),
};

/** A room that borrows another's furniture until its own art lands, told apart by a plain banner on its wall. */
function placeholderOf(style: RoomStyle, banner: typeof GOLD): RoomStyle {
  return {
    ...style,
    dress: (box, tier, cells) => {
      style.dress(box, tier, cells);
      box.b.rect(box.bl + 8, box.bt + 8, 24, 10, tn(banner, 3));
    },
  };
}

/** Paint a room: type, tier (1..3) and width in cells (1..3). Deterministic. */
export function shipRoom(type: ShipRoomType, tier: number, cells: number): ShipRoomArt {
  const style = SHIP_ROOMS[type];
  const seed = [...type].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) + cells * 13;
  const box = roomBox({ ...style.spec, cells, tier, seed });
  style.dress(box, tier, cells);
  finishBox(box);
  const fg = new PixelBuffer(box.W, box.H);
  style.fore(fg, box, tier);
  done(fg);
  return { base: box.b, fg, windows: box.windows };
}

// keep a few imports referenced for clarity of the shared palette (no-ops)
