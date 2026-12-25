/**
 * K3: the Ember's hull round the player's own cutaway (bible: M4k parts 2 and 3). The rooms, the lift and the crew are the
 * colony's; this is the ship that carries them, drawn for any grid of `cells` by `layers`, bow to the right, facing the
 * enemy. In the opening she is half built: whole runs of plate are missing and space shows between the ribs, the primer is
 * bare, and where the prow should be there is only the Dawnbreaker's barrel in its hoops, because the yard never got to the nose.
 *
 *   dorsal   the armour belt with both deck guns and the missile hatches, a stub of the tower
 *   stern    the engine block and its two drive bells
 *   keel     the Kindling gallery (eight doors) over the cryo keel's rows of small amber lights
 * DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  EMBER,
  FLASH,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  RUST,
  TRANSPARENT,
  VISOR,
} from '../palette';
import { PLATE } from '../ember/side';
import { stencil, stencilWidth, undyingFlame } from '../ember/marks';
import { hash } from '../tiles';
import { Sculpt, tn, type Finish, type Pt } from './sculpt';
import { holes, type Wound } from './wounds';

/** The colony cutaway's measures (src/game/colony/art.ts), repeated so this module stays free of the scene. */
export const DECK = { lift: 112, cell: 176, room: 136, pitch: 180, padTop: 12 } as const;

/** The hull's room outside the cutaway, art px. */
export const HULL_MARGIN = { left: 92, right: 132, top: 70, bottom: 78 } as const;

export interface EmberGrid {
  /** Columns the battle shows (the lift is always drawn left of them). */
  cells: number;
  layers: number;
}

export interface Spot {
  x: number;
  y: number;
}

export interface EmberBattleLayout {
  w: number;
  h: number;
  /** Where the cutaway's corner goes: the lift column's left edge, the top of the first deck's rooms. */
  inner: { x: number; y: number; w: number; h: number };
  /** Muzzles, in the picture's px. */
  guns: readonly [Spot, Spot];
  missiles: Spot;
  dawnbreaker: Spot;
  /** The drive bells' mouths (the spool and the plume are drawn there). */
  bells: readonly Spot[];
  /** The gallery doors a Kindling leaves by. */
  doors: readonly Spot[];
  /** The middle of the ship, for the Flak's arcs. */
  centre: Spot;
}

export function emberBattleLayout(g: EmberGrid): EmberBattleLayout {
  const M = HULL_MARGIN;
  const iw = DECK.lift + g.cells * DECK.cell;
  const ih = (g.layers - 1) * DECK.pitch + DECK.room;
  const x = M.left;
  const y = M.top;
  const w = iw + M.left + M.right;
  const h = ih + M.top + M.bottom;
  const mid = y + Math.round(ih * 0.5);
  const right = x + iw;
  return {
    w,
    h,
    inner: { x, y, w: iw, h: ih },
    guns: [
      { x: right - 62, y: y - 45 },
      { x: right + 32, y: y - 31 },
    ],
    missiles: { x: right - 190, y: y - 34 },
    dawnbreaker: { x: right + 126, y: mid },
    bells: [
      { x: 8, y: y + Math.round(ih * 0.26) },
      { x: 8, y: y + Math.round(ih * 0.74) },
    ],
    doors: Array.from({ length: 8 }, (_, i) => ({
      x: Math.round(x + 40 + ((iw - 80) * (i + 0.5)) / 8),
      y: y + ih + 34,
    })),
    centre: { x: x + (iw >> 1), y: mid },
  };
}

const STEEL: Finish = { ramp: PLATE, bands: [-0.05, 0.34, 0.66, 0.9] };
const RIB: Finish = { ramp: HULL, bands: [0, 0.4, 0.75], hi: 5, bias: 1 };
const PRIMER: Finish = { ramp: RUST, bands: [0, 0.45, 0.85], hi: 4 };

export interface EmberHullOpt extends EmberGrid {
  /** 0 fresh .. 3 coming apart. */
  stage?: number;
  /** Half built, as in the opening (default true). False: every plate on, the prow closed. */
  half?: boolean;
}

/** The hull, `emberBattleLayout(o)` large, the cutaway's own box left empty. */
export function emberBattleHull(o: EmberHullOpt): PixelBuffer {
  const L = emberBattleLayout(o);
  const half = o.half ?? true;
  const stage = o.stage ?? 0;
  const { x: ix, y: iy, w: iw, h: ih } = L.inner;
  const right = ix + iw;
  const bot = iy + ih;
  const mid = L.dawnbreaker.y;
  const s = new Sculpt(L.w, L.h);
  const missing = (i: number, k: number): boolean => half && hash(i, k, 41) < 0.36;

  // --- the bow: hoops closing toward the nose, stringers between them, the barrel through the middle ---------------
  const hoops: readonly (readonly [number, number])[] = [
    [10, 1],
    [36, 0.86],
    [62, 0.66],
    [86, 0.44],
  ];
  const hh = ih / 2 + 10;
  for (const e of [-1, 1])
    s.limb(
      [
        [right - 6, mid + e * hh * 0.99, 4, 0],
        [right + 36, mid + e * hh * 0.86, 3.4, 0],
        [right + 86, mid + e * hh * 0.44, 3, 0],
        [right + 104, mid + e * 26, 2.6, 0],
      ],
      RIB,
    );
  for (const [dx, k] of hoops)
    s.limb(
      [
        [right + dx - 3, mid - hh * k, 3, 4],
        [right + dx + 3, mid - hh * k * 0.5, 3.6, 8],
        [right + dx + 4, mid, 3.8, 8],
        [right + dx + 3, mid + hh * k * 0.5, 3.6, 8],
        [right + dx - 3, mid + hh * k, 3, 4],
      ],
      RIB,
    );
  // the Dawnbreaker: a barrel as long as the prow, in heavy rings
  const tube = (x0: number, x1: number, r0: number, r1: number, z: number, f = STEEL): void => {
    s.plate(
      [
        [right + x0, mid - r0],
        [right + x1, mid - r1],
        [right + x1, mid + r1],
        [right + x0, mid + r0],
      ],
      f,
      2,
      z,
      1.1,
    );
  };
  tube(-6, 108, 19, 16, 14, { ...STEEL, bias: -1 });
  for (const dx of [0, 27, 53, 79]) tube(dx, dx + 9, 25, 24, 20);
  tube(100, 126, 20, 23, 22);
  // the prow's plates: the upper jaw partly on, the lower only started
  const jaw = (e: number, a: number, b: number, f: Finish): void => {
    const at = (dx: number): number => {
      const t = dx / 110;
      return mid + e * (hh * (1 - 0.18 * t - 0.44 * t * t));
    };
    const depth = (dx: number): number => 30 + 14 * (1 - dx / 110);
    const pts: Pt[] = [
      [right + a, at(a)],
      [right + (a + b) / 2, at((a + b) / 2)],
      [right + b, at(b)],
      [right + b - 4, at(b) - e * depth(b)],
      [right + a, at(a) - e * depth(a)],
    ];
    s.plate(pts, f, 4, 18, 0.2);
  };
  jaw(-1, 2, 44, STEEL);
  jaw(-1, 46, 88, half ? PRIMER : STEEL);
  jaw(1, 2, 40, half ? PRIMER : STEEL);
  if (!half) {
    jaw(1, 42, 88, STEEL);
    s.plate(
      [
        [right + 2, mid - hh * 0.72],
        [right + 92, mid - 46],
        [right + 96, mid - 22],
        [right + 2, mid - 24],
      ],
      STEEL,
      4,
      16,
      0.2,
    );
    s.plate(
      [
        [right + 2, mid + 24],
        [right + 96, mid + 22],
        [right + 92, mid + 46],
        [right + 2, mid + hh * 0.72],
      ],
      STEEL,
      4,
      16,
      0.2,
    );
  }

  // --- the double hull round the decks: ribs first, plate over what is finished ------------------------------------
  const top0 = iy - 30;
  s.limb(
    [
      [ix - 8, top0 + 3, 3, 0],
      [right + 8, top0 + 3, 3, 0],
    ],
    RIB,
  );
  s.limb(
    [
      [ix - 8, iy - 7, 2.4, 0],
      [right + 4, iy - 7, 2.4, 0],
    ],
    RIB,
  );
  s.limb(
    [
      [ix - 8, bot + 8, 2.4, 0],
      [right + 4, bot + 8, 2.4, 0],
    ],
    RIB,
  );
  const seg = 52;
  const n = Math.ceil((iw + 16) / seg);
  for (let i = 0; i <= n; i++) {
    const x = Math.min(right + 4, ix - 8 + i * seg);
    s.limb(
      [
        [x, top0, 2.6, 3],
        [x, iy - 6, 2.6, 3],
      ],
      RIB,
    );
    if (i < n)
      s.limb(
        [
          [x + 2, iy - 8, 1.3, 1],
          [Math.min(right, x + seg) - 2, top0 + 5, 1.3, 1],
        ],
        RIB,
      );
  }
  for (let i = 0; i < n; i++) {
    const x0 = ix - 8 + i * seg;
    const x1 = Math.min(right + 6, x0 + seg - 1);
    if (x1 - x0 < 8) continue;
    // the fore end carries the guns and is always plated
    if (missing(i, 1) && i < n - 3 && i > 0) continue;
    const f = half && hash(i, 2, 41) < 0.3 ? PRIMER : STEEL;
    s.plate(
      [
        [x0, top0],
        [x1, top0],
        [x1, iy - 6],
        [x0, iy - 6],
      ],
      f,
      3,
      8,
      0.45,
    );
  }
  // the aft bulkhead beside the lift
  s.plate(
    [
      [ix - 16, top0],
      [ix - 5, top0],
      [ix - 5, bot + 12],
      [ix - 16, bot + 12],
    ],
    STEEL,
    3,
    10,
  );

  // --- the stub of the tower: two decks and a scaffold where the rest will stand ------------------------------------
  s.plate(
    [
      [ix + 6, top0],
      [ix + 14, top0 - 20],
      [ix + 118, top0 - 20],
      [ix + 134, top0],
    ],
    STEEL,
    3,
    4,
    0.2,
  );
  if (half) {
    for (let k = 0; k < 4; k++)
      s.limb(
        [
          [ix + 24 + k * 22, top0 - 20, 1.6, 2],
          [ix + 24 + k * 22, top0 - 36 + (k % 2) * 4, 1.6, 2],
        ],
        RIB,
      );
    s.limb(
      [
        [ix + 20, top0 - 32, 1.4, 3],
        [ix + 94, top0 - 32, 1.4, 3],
      ],
      RIB,
    );
  } else
    s.plate(
      [
        [ix + 12, top0 - 20],
        [ix + 18, top0 - 38],
        [ix + 84, top0 - 38],
        [ix + 98, top0 - 20],
      ],
      STEEL,
      3,
      4,
      0.2,
    );

  // --- the deck guns: a low turret with twin barrels -----------------------------------------------------------------
  for (const g of L.guns) {
    const tx = g.x - 34;
    const ty = g.y + 2;
    s.plate(
      [
        [tx - 20, ty + 13],
        [tx - 15, ty + 5],
        [tx + 15, ty + 5],
        [tx + 20, ty + 13],
      ],
      { ...STEEL, bias: -1 },
      2,
      12,
    );
    s.plate(
      [
        [tx - 16, ty + 6],
        [tx - 12, ty - 8],
        [tx + 8, ty - 9],
        [tx + 18, ty - 1],
        [tx + 16, ty + 6],
      ],
      STEEL,
      3,
      18,
      0.4,
    );
    for (const dy of [-4, 1])
      s.limb(
        [
          [tx + 14, ty + dy, 2, 16],
          [g.x - 2, ty + dy, 1.7, 16],
        ],
        { ...STEEL, bias: -1 },
      );
    for (const dy of [-4, 1])
      s.limb(
        [
          [g.x - 3, ty + dy, 2.5, 17],
          [g.x, ty + dy, 2.5, 17],
        ],
        STEEL,
      );
  }

  // --- the stern: the engine block, ribbed, and two bells -------------------------------------------------------------
  s.plate(
    [
      [24, iy + 6],
      [34, iy - 10],
      [ix - 14, iy - 10],
      [ix - 14, bot + 10],
      [34, bot + 10],
      [24, bot - 6],
    ],
    STEEL,
    5,
    6,
    0.35,
  );
  for (let y = iy + 12; y < bot - 6; y += 11)
    s.limb(
      [
        [36, y, 1.6, 12],
        [ix - 26, y, 1.6, 12],
      ],
      { ...STEEL, bias: -1 },
    );
  for (const b of L.bells) {
    s.plate(
      [
        [30, b.y - 20],
        [8, b.y - 30],
        [8, b.y + 30],
        [30, b.y + 20],
      ],
      { ...STEEL, bias: -1 },
      4,
      14,
      0.8,
    );
    s.limb(
      [
        [10, b.y - 28, 2, 18],
        [8, b.y, 2, 20],
        [10, b.y + 28, 2, 18],
      ],
      STEEL,
    );
  }

  // --- the keel: the gallery, then the cryo strongbox under it ---------------------------------------------------------
  const kTop = bot + 10;
  s.plate(
    [
      [ix - 4, kTop],
      [right + 6, kTop],
      [right - 6, kTop + 40],
      [ix + 10, kTop + 40],
    ],
    STEEL,
    3,
    8,
    0.3,
  );
  s.plate(
    [
      [ix + 40, kTop + 40],
      [right - 40, kTop + 40],
      [right - 56, kTop + 62],
      [ix + 58, kTop + 62],
    ],
    { ...STEEL, bias: -1 },
    4,
    6,
    0.4,
  );

  const b = s.render();
  detail(b, L, half, right, top0, kTop);
  holes(b, wounds(L), stage, { shell: PLATE, inside: HULL });
  // the cutaway's own box stays empty
  for (let y = iy - DECK.padTop; y < bot; y++)
    for (let x = ix; x < right; x++) if (y >= iy - 4 || x > ix) b.set(x, y, TRANSPARENT);
  b.hline(ix - 1, right, iy - 5, OUTLINE);
  return b;
}

function wounds(L: EmberBattleLayout): Wound[] {
  const { x, y, w, h } = L.inner;
  return [
    [x + Math.round(w * 0.42), y - 24, 10, 1],
    [x + w + 30, L.centre.y - Math.round(h * 0.44), 11, 1],
    [52, y + Math.round(h * 0.5), 11, 1],
    [x + Math.round(w * 0.7), y - 22, 12, 2],
    [x + Math.round(w * 0.3), y + h + 40, 13, 2],
    [44, y + 14, 12, 2],
    [x + Math.round(w * 0.18), y - 22, 13, 3],
    [x + Math.round(w * 0.78), y + h + 36, 15, 3],
    [x + w + 20, L.centre.y + Math.round(h * 0.42), 13, 3],
  ];
}

/** Doors, lights, stencils, chalk marks and the bits the yard left on. */
function detail(
  b: PixelBuffer,
  L: EmberBattleLayout,
  half: boolean,
  right: number,
  top0: number,
  kTop: number,
): void {
  const { x: ix, y: iy } = L.inner;
  const onPlate = (x: number, y: number): boolean =>
    PLATE.includes(b.get(x, y)) || RUST.includes(b.get(x, y));
  // missile hatches: six square lids on the dorsal belt
  for (let i = 0; i < 6; i++) {
    const x = L.missiles.x - 28 + i * 11;
    if (!onPlate(x + 3, top0 + 8)) continue;
    b.rect(x, top0 + 6, 8, 8, OUTLINE);
    b.rect(x + 1, top0 + 7, 6, 6, tn(PLATE, 2));
    b.hline(x + 1, x + 6, top0 + 7, tn(PLATE, 4));
    b.set(x + 3, top0 + 10, tn(HAZARD, 2));
  }
  // the gallery doors, numbered, banded in hazard orange
  L.doors.forEach((d, i) => {
    const x0 = d.x - 22;
    const y0 = kTop + 6;
    b.rect(x0 - 1, y0 - 1, 46, 26, OUTLINE);
    b.rect(x0, y0, 44, 24, tn(HULL, 1));
    b.rect(x0, y0, 44, 4, tn(HULL, 0));
    for (let x = x0; x < x0 + 44; x++)
      for (let y = 0; y < 3; y++) b.set(x, y0 + y, ((x + y) >> 2) % 2 ? tn(ORANGE, 3) : OUTLINE);
    const label = `K-${String(i * 2 + 1).padStart(2, '0')}`;
    stencil(b, label, d.x - (stencilWidth(label) >> 1), y0 + 6, tn(IVORY, 4));
    b.hline(x0 + 4, x0 + 39, y0 + 19, tn(HULL, 4));
    b.hline(x0 + 4, x0 + 39, y0 + 20, tn(HULL, 2));
    for (const cx of [x0 + 10, x0 + 33]) b.vline(cx, y0 + 14, y0 + 18, tn(HULL, 3));
    b.rect(x0 + 1, y0 + 12, 2, 2, tn(AMBER, 1));
  });
  // the sleepers' lights
  for (let y = kTop + 45; y < kTop + 58; y += 4)
    for (let x = ix + 60; x < right - 58; x += 4)
      if (PLATE.includes(b.get(x, y)) && hash(x, y, 43) < 0.82)
        b.set(x, y, tn(AMBER, hash(x, y, 44) < 0.2 ? 2 : 1));
  // the tower: ports, the flame, the number
  for (let x = ix + 62; x < ix + 112; x += 6)
    b.rect(x, top0 - 14, 3, 3, tn(LAMP, hash(x, 1, 45) < 0.3 ? 1 : 2));
  undyingFlame(b, ix + 22, top0 - 17, 13, { backing: tn(PLATE, 1) });
  stencil(b, 'CV-77', ix + 38, top0 - 13, tn(IVORY, 5));
  // rivets and seams on the belt, a chalked yard mark
  for (let x = ix - 4; x < right + 4; x++) {
    if (x % 6 === 0 && onPlate(x, top0 + 20)) b.set(x, top0 + 20, tn(PLATE, 2));
  }
  if (half) {
    // the yard's hazard tape across the unfinished prow
    for (let x = right + 6; x < right + 92; x++) {
      const y = Math.round(L.centre.y - L.inner.h * 0.27 + Math.sin(x * 0.07) * 3);
      if (b.get(x, y) === TRANSPARENT || HULL.includes(b.get(x, y))) {
        b.set(x, y, (x >> 2) % 2 ? tn(HAZARD, 2) : OUTLINE);
        b.set(x, y + 1, (x >> 2) % 2 ? tn(HAZARD, 1) : OUTLINE);
      }
    }
    // cables hanging out of the open ribs
    for (let i = 0; i < 5; i++) {
      const cx = right + 20 + i * 15;
      const y0 = L.centre.y + 22;
      const len = 16 + ((i * 13) % 22);
      for (let k = 0; k < len; k++) {
        const x = cx + Math.round(Math.sin(k * 0.24 + i) * 2);
        if (b.get(x, y0 + k) === TRANSPARENT) b.set(x, y0 + k, tn(i % 2 ? RUST : HULL, 3));
      }
      if (b.get(cx, y0 + len) === TRANSPARENT)
        b.set(cx + Math.round(Math.sin(len * 0.24 + i) * 2), y0 + len, tn(HAZARD, 2));
    }
  }
  // the barrel: a charge window along it, dark (the charge is drawn over it), a scorched lip
  const D = L.dawnbreaker;
  b.rect(right + 12, D.y - 3, 14, 6, OUTLINE);
  b.rect(right + 38, D.y - 3, 14, 6, OUTLINE);
  b.rect(right + 64, D.y - 3, 14, 6, OUTLINE);
  b.rect(right + 90, D.y - 3, 10, 6, OUTLINE);
  for (let y = -14; y <= 14; y++)
    for (let x = 0; x < 6; x++)
      if (x + Math.abs(y) / 5 < 6) b.set(D.x - 4 + x, D.y + y, x < 1 ? tn(EMBER, 0) : OUTLINE);
  // running lights
  b.rect(right + 98, D.y - 24, 2, 2, tn(ALERT, 2));
  b.rect(30, iy - 6, 2, 2, tn(ALERT, 2));
  b.rect(right + 10, top0 + 2, 2, 2, tn(VISOR, 3));
}

/** The Dawnbreaker's charge along the barrel, 0 (cold) .. 4 (ready), over `dawnbreaker`: its right middle is the muzzle. */
export const DAWN_CHARGE_STEPS = 5;
export const DAWN_CHARGE = { w: 128, h: 40 } as const;
export function dawnCharge(step: number, frame = 0): PixelBuffer {
  const { w, h } = DAWN_CHARGE;
  const b = new PixelBuffer(w, h);
  const cy = h >> 1;
  // windows at the hull's barrel, breech first (the muzzle is at x = w - 4)
  const at = [12, 38, 64, 90].map((dx) => w - 130 + dx);
  for (let i = 0; i < 4; i++) {
    if (step <= i) break;
    const x0 = at[i] as number;
    const ww = i === 3 ? 10 : 14;
    const hot = step === 4;
    b.rect(x0 + 1, cy - 2, ww - 2, 4, tn(EMBER, hot ? 4 : 3));
    b.rect(x0 + 2, cy - 1, ww - 4, 2, tn(FLASH, hot ? 3 : 2));
    if ((frame + i) % 2 === 0) b.hline(x0 + 1, x0 + ww - 2, cy - 4, tn(EMBER, 2));
  }
  if (step >= 3)
    for (let y = -12; y <= 12; y++)
      for (let x = 0; x < 9; x++) {
        const d = Math.hypot(x * 1.8, y);
        if (d < (step === 4 ? 9 + frame : 5))
          b.set(w - 6 + x - 3, cy + y, d < 4 ? tn(FLASH, 3) : tn(EMBER, 3));
      }
  return b;
}
