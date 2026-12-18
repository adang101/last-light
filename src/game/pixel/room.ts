/**
 * A Quarters module of the *Ember* as a pixel cutaway (style test). Same footprint as the colony view's
 * room textures (src/game/colony/art.ts): `cells` x CELL_W wide, CELL_H + ROOM_PAD_TOP tall, the
 * module inset BAY_INSET from each end. Depth comes from a one-point perspective box (back wall,
 * ceiling, floor and side walls converging on the room's centre), light pools in hard bands, furniture
 * placed against the back wall and the side walls, a dark foreground layer that overlaps the frame,
 * and a viewport whose starfield is a parallax layer (`parallax` shifts it and the foreground in
 * opposite directions, as a scrolling camera would).
 */
import { PixelBuffer, stamp, type Grid } from './buffer';
import {
  ALERT,
  AMBER,
  DECK,
  FABRIC,
  HULL,
  LAMP,
  OLIVE,
  OUTLINE,
  PLANET,
  SCREEN,
  SPACE,
  STAR,
  SUIT,
  WARM,
  WOOD,
  type Ramp,
} from './palette';
import { hash } from './tiles';
import { UNIT_ANCHOR, soldierFrame } from './soldier';

/** Mirrors of the colony layout constants (kept literal so this lab module stays decoupled). */
export const CELL_W = 176;
export const CELL_H = 136;
export const ROOM_PAD_TOP = 12;
export const BAY_INSET = 12;
export const ROOM_H = CELL_H + ROOM_PAD_TOP;

type Pt = readonly [number, number];

/** Fill a convex or concave polygon (pixel-centre rule, no anti-aliasing). */
export function fillPoly(b: PixelBuffer, pts: readonly Pt[], c: number): void {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(b.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i] as Pt;
      const d = pts[(i + 1) % pts.length] as Pt;
      if (a[1] <= yc !== d[1] <= yc) xs.push(a[0] + ((yc - a[1]) / (d[1] - a[1])) * (d[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (
        let x = Math.ceil((xs[k] as number) - 0.5);
        x <= Math.floor((xs[k + 1] as number) - 0.5);
        x++
      )
        b.set(x, y, c);
  }
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lp = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** 3 x 5 stencil font for sign plates. */
const FONT: Record<string, readonly string[]> = {
  H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'],
  B: ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'],
  '-': ['...', '...', 'xxx', '...', '...'],
  '0': ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  '2': ['xx.', '..x', '.x.', 'x..', 'xxx'],
};

function text(b: PixelBuffer, s: string, x: number, y: number, c: number): void {
  for (const ch of s) {
    const g = FONT[ch];
    if (g) stamp(b, { rows: g, key: { x: c } }, x, y);
    x += 4;
  }
}

/** Hand-authored bits: a pillow, a wall vent, a small potted plant (crew life). */
const PILLOW: Grid = {
  rows: ['.bbbbbb.', 'baaaaaab', 'bbbbbbbb'],
  key: { a: LAMP[2] as number, b: LAMP[1] as number },
};
const VENT: Grid = {
  rows: ['cccccccc', 'cabababc', 'cccccccc', 'cabababc', 'cccccccc'],
  key: { a: HULL[0] as number, b: HULL[1] as number, c: HULL[3] as number },
};
const PLANT: Grid = {
  rows: ['..a.a..', '.aba.a.', 'abbbba.', '.abbb..', '..ccc..', '..ddd..', '..ddd..'],
  key: {
    a: PLANET[3] as number,
    b: PLANET[2] as number,
    c: OLIVE[1] as number,
    d: OLIVE[3] as number,
  },
};

/** The hand-authored room stamps and font glyphs (checked by tests/pixel). */
export const ROOM_STAMPS: readonly Grid[] = [
  PILLOW,
  VENT,
  PLANT,
  ...Object.values(FONT).map((rows) => ({ rows, key: { x: OUTLINE } })),
];

function shade(r: Ramp, t: number): number {
  return r[Math.max(0, Math.min(r.length - 1, t))] as number;
}

/** Paint the Quarters module, `cells` wide, with the given parallax offset in pixels. */
export function quartersRoom(cells = 2, parallax = 0, frame = 0): PixelBuffer {
  const W = cells * CELL_W;
  const H = ROOM_H;
  const b = new PixelBuffer(W, H);
  const L = BAY_INSET;
  const R = W - BAY_INSET - 1;
  const T = ROOM_PAD_TOP;
  const B = H - 4; // deck lip below
  // Back wall rectangle (the vanishing box).
  const inX = 34;
  const bl = L + inX;
  const br = R - inX;
  const bt = T + 18;
  const bb = B - 26;

  // Ceiling slab above and the bulkheads at both ends.
  b.rect(0, 0, W, H, HULL[1] as number);
  for (let x = 0; x < W; x++) {
    b.set(x, 0, HULL[3] as number);
    b.set(x, T - 1, HULL[0] as number);
    if (x % 24 === 6) for (let y = 2; y < T - 2; y += 4) b.set(x, y, HULL[3] as number);
  }
  b.rect(0, 4, W, 3, HULL[2] as number); // cable tray
  for (let x = 2; x < W; x += 9) b.rect(x, 4, 4, 1, SUIT[3] as number);
  for (const x0 of [0, W - L]) {
    b.rect(x0, T, L, H - T, HULL[2] as number);
    b.rect(x0 + 3, T + 30, L - 6, 50, HULL[1] as number);
    b.rect(x0 + 4, T + 31, L - 8, 48, OLIVE[2] as number);
    b.rect(x0 + 5, T + 52, 2, 3, AMBER[1] as number);
  }

  // Ceiling, side walls, floor.
  fillPoly(
    b,
    [
      [L, T],
      [R + 1, T],
      [br + 1, bt],
      [bl, bt],
    ],
    HULL[1] as number,
  );
  fillPoly(
    b,
    [
      [L, T],
      [bl, bt],
      [bl, bb + 1],
      [L, B],
    ],
    HULL[2] as number,
  );
  fillPoly(
    b,
    [
      [R + 1, T],
      [R + 1, B],
      [br + 1, bb + 1],
      [br + 1, bt],
    ],
    HULL[1] as number,
  );
  fillPoly(
    b,
    [
      [bl, bb + 1],
      [br + 1, bb + 1],
      [R + 1, B],
      [L, B],
    ],
    DECK[2] as number,
  );
  b.rect(bl, bt, br - bl + 1, bb - bt + 1, HULL[3] as number);

  // Ceiling ribs converging and the light strip along the back edge.
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const a = lp([L, T], [R + 1, T], t);
    const c = lp([bl, bt], [br + 1, bt], t);
    b.line(Math.round(a[0]), T, Math.round(c[0]), bt - 1, HULL[0] as number);
  }
  // Back wall: warm light pools under three ceiling fixtures, in hard bands, then panels, wainscot.
  const wains = bb - 26;
  const lamps = [0.18, 0.5, 0.82].map((t) => Math.round(lerp(bl, br, t)));
  for (const lx0 of lamps) {
    for (const [spread, depth, col] of [
      [34, 40, WARM[2]],
      [24, 26, WARM[3]],
      [12, 10, WARM[4]],
    ] as const)
      fillPoly(
        b,
        [
          [lx0 - 8, bt],
          [lx0 + 8, bt],
          [lx0 + spread, bt + depth],
          [lx0 - spread, bt + depth],
        ],
        col as number,
      );
    b.rect(lx0 - 9, bt - 3, 18, 2, LAMP[3] as number);
    b.hline(lx0 - 10, lx0 + 9, bt - 1, LAMP[1] as number);
    b.hline(lx0 - 10, lx0 + 9, bt - 4, HULL[0] as number);
  }
  b.rect(bl, wains, br - bl + 1, bb - wains + 1, HULL[2] as number);
  b.hline(bl, br, wains, HULL[4] as number);
  b.hline(bl, br, wains + 1, OLIVE[3] as number);
  b.hline(bl, br, wains + 2, OLIVE[1] as number);
  for (let x = bl + 30; x < br; x += 30) {
    b.vline(x, bt + 2, wains - 1, HULL[2] as number);
    b.vline(x + 1, bt + 2, wains - 1, HULL[4] as number);
    b.vline(x, wains + 3, bb, HULL[1] as number);
  }
  b.hline(bl, br, bb, HULL[1] as number);

  // Viewport with a parallax view of space and Eden.
  const wx0 = Math.round((bl + br) / 2) - 54;
  const wx1 = wx0 + 80;
  const wy0 = bt + 12;
  const wy1 = bt + 42;
  const win: Pt[] = [
    [wx0 + 4, wy0],
    [wx1 - 4, wy0],
    [wx1, wy0 + 4],
    [wx1, wy1 - 4],
    [wx1 - 4, wy1],
    [wx0 + 4, wy1],
    [wx0, wy1 - 4],
    [wx0, wy0 + 4],
  ];
  fillPoly(
    b,
    win.map(([x, y]) => [x + (x > wx0 + 40 ? 2 : -2), y + (y > wy0 + 15 ? 2 : -2)] as Pt),
    HULL[0] as number,
  );
  fillPoly(b, win, SPACE[1] as number);
  const off = Math.round(-parallax * 1.2);
  for (let y = wy0; y <= wy1; y++)
    for (let x = wx0; x <= wx1; x++) {
      if (b.get(x, y) !== SPACE[1]) continue;
      const wx = x - off;
      // Eden: a big limb low in the window, with a terminator and a thin atmosphere line.
      const px = wx - (wx0 + 58);
      const py = y - (wy1 + 52);
      const d = Math.hypot(px * 1, py * 1.05);
      if (d < 64) {
        const lit = px * -0.55 + py * -0.8;
        let t = lit > 40 ? 3 : lit > 22 ? 2 : lit > 6 ? 1 : 0;
        if (hash(wx >> 2, y >> 1, 9) < 0.18 && t > 0) t -= 1;
        b.set(x, y, shade(PLANET, t));
        if (d > 62) b.set(x, y, shade(SCREEN, 3));
        continue;
      }
      if (y - wy0 < 6) b.set(x, y, SPACE[0] as number);
      const h = hash(wx, y, 4);
      if (h < 0.02) b.set(x, y, shade(STAR, h < 0.006 ? 2 : 1));
    }
  // Window frame and glare.
  for (let i = 0; i < win.length; i++) {
    const a = win[i] as Pt;
    const c = win[(i + 1) % win.length] as Pt;
    b.line(a[0], a[1], c[0], c[1], HULL[5] as number);
  }
  b.line(wx0 + 8, wy0 + 3, wx0 + 3, wy0 + 8, STAR[0] as number);
  b.rect(wx0 + 36, wy1 + 3, 8, 1, HULL[1] as number);

  // Sign plate (type code and number) and status light.
  b.rect(wx0 - 34, bt + 14, 27, 9, HULL[0] as number);
  b.rect(wx0 - 33, bt + 15, 25, 7, OLIVE[3] as number);
  text(b, 'HAB-02', wx0 - 32, bt + 16, HULL[0] as number);
  b.rect(wx0 - 4 - 12, bt + 26, 2, 2, frame % 2 ? (AMBER[2] as number) : (AMBER[1] as number));
  b.rect(wx0 - 4 - 12 + 3, bt + 26, 2, 2, PLANET[3] as number);

  // Bunks against the back wall (two-tier), left of the window.
  const bunk = (x0: number, w: number): void => {
    const post = HULL[0] as number;
    for (const tier of [0, 1]) {
      const y = bb - 6 - tier * 22;
      // Reading lamp and its pool on the wall above the mattress (hard bands).
      fillPoly(
        b,
        [
          [x0 + w / 2 - 4, y - 18],
          [x0 + w / 2 + 4, y - 18],
          [x0 + w / 2 + 14, y - 3],
          [x0 + w / 2 - 14, y - 3],
        ],
        WARM[2] as number,
      );
      fillPoly(
        b,
        [
          [x0 + w / 2 - 3, y - 17],
          [x0 + w / 2 + 3, y - 17],
          [x0 + w / 2 + 7, y - 9],
          [x0 + w / 2 - 7, y - 9],
        ],
        WARM[3] as number,
      );
      b.rect(x0 + w / 2 - 3, y - 19, 6, 2, LAMP[3] as number);
      b.rect(x0 + w / 2 - 4, y - 20, 8, 1, HULL[0] as number);
      b.rect(x0, y - 3, w, 2, FABRIC[4] as number); // mattress top
      b.rect(x0, y - 1, w, 3, FABRIC[2] as number); // mattress front
      const bl3 = tier === 0 && x0 < W / 2 ? WOOD : FABRIC; // one rust-red blanket
      b.rect(x0 + w - 20, y - 6, 20, 5, bl3[2] as number); // folded blanket
      b.hline(x0 + w - 20, x0 + w - 1, y - 6, bl3[3] as number);
      b.hline(x0 + w - 20, x0 + w - 1, y - 2, bl3[1] as number);
      b.rect(x0 + w - 20, y - 1, 20, 3, bl3[1] as number);
      stamp(b, PILLOW, x0 + 2, y - 6);
      b.rect(x0, y + 2, w, 2, HULL[1] as number); // frame
      b.rect(x0, y + 4, w, 1, OUTLINE);
    }
    b.rect(x0 - 2, bb - 52, 2, 52, post);
    b.rect(x0 + w, bb - 52, 2, 52, post);
    b.vline(x0 - 1, bb - 52, bb, HULL[4] as number);
    for (let y = bb - 46; y < bb - 6; y += 5) b.hline(x0 + w, x0 + w + 1, y, HULL[3] as number);
  };
  bunk(bl + 8, 50);
  if (cells > 1) bunk(br - 54, 48);

  // Lockers on the right of the window.
  const lx = wx1 + 10;
  for (let i = 0; i < 3; i++) {
    const x = lx + i * 13;
    b.rect(x, wains - 34, 12, bb - (wains - 34), HULL[2] as number);
    b.vline(x, wains - 34, bb, HULL[4] as number);
    b.vline(x + 11, wains - 34, bb, HULL[0] as number);
    b.hline(x, x + 11, wains - 34, HULL[4] as number);
    stamp(b, VENT, x + 2, wains - 30);
    b.rect(x + 8, wains - 14, 2, 4, HULL[5] as number);
    b.rect(x + 2, wains - 21, 6, 3, i === 1 ? (ALERT[1] as number) : (OLIVE[3] as number));
  }
  stamp(b, PLANT, lx + 15, wains - 41);

  // Side walls: pipes on the left, a pressure door frame on the right, panel seams in perspective.
  for (const t of [0.35, 0.7]) {
    const a = lp([L, T], [L, B], t);
    const c = lp([bl, bt], [bl, bb], t);
    b.line(L, Math.round(a[1]), bl, Math.round(c[1]), HULL[1] as number);
    const a2 = lp([R, T], [R, B], t);
    const c2 = lp([br, bt], [br, bb], t);
    b.line(R, Math.round(a2[1]), br, Math.round(c2[1]), HULL[0] as number);
  }
  for (const [dy, col] of [
    [0, HULL[4]],
    [1, HULL[3]],
    [2, HULL[1]],
  ] as const)
    b.line(L + 2, T + 26 + dy, bl - 1, bt + 18 + dy, col as number);
  b.line(L + 2, T + 34, bl - 1, bt + 24, AMBER[0] as number);
  fillPoly(
    b,
    [
      [R - 6, T + 30],
      [br + 6, bt + 22],
      [br + 6, bb - 2],
      [R - 6, B - 18],
    ],
    HULL[0] as number,
  );
  fillPoly(
    b,
    [
      [R - 9, T + 34],
      [br + 9, bt + 25],
      [br + 9, bb - 3],
      [R - 9, B - 19],
    ],
    HULL[2] as number,
  );
  b.line(R - 9, T + 60, br + 9, bt + 50, AMBER[1] as number);

  // Floor plating: seams converging on the back wall, cross seams spaced in perspective.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = lp([bl, bb + 1], [br + 1, bb + 1], t);
    const c = lp([L, B], [R + 1, B], t);
    b.line(Math.round(a[0]), bb + 1, Math.round(c[0]), B - 1, DECK[1] as number);
  }
  for (const t of [0.12, 0.3, 0.55, 0.86]) {
    const y = Math.round(lerp(bb + 1, B, t));
    const xl = Math.round(lerp(bl, L, t));
    const xr = Math.round(lerp(br, R, t));
    b.hline(xl, xr, y, DECK[1] as number);
    b.hline(xl, xr, y + 1, DECK[3] as number);
  }
  // Warm light pools on the deck under each fixture, in hard bands (seams stay visible in them).
  for (const lx0 of lamps)
    for (const [rx, ry, col] of [
      [44, 9, WARM[1]],
      [28, 5, WARM[2]],
    ] as const)
      for (let y = bb + 1; y <= bb + 1 + ry; y++)
        for (let x = lx0 - rx; x <= lx0 + rx; x++) {
          const d = ((x - lx0) / rx) ** 2 + ((y - bb - 1) / ry) ** 2;
          if (d > 1) continue;
          const c = b.get(x, y);
          b.set(x, y, c === DECK[1] ? (WARM[0] as number) : (col as number));
        }
  b.hline(bl, br, bb + 1, DECK[0] as number);

  // A table and stools mid-floor.
  const tx = Math.round(W / 2) - 20;
  const ty = bb + 12;
  fillPoly(
    b,
    [
      [tx + 3, ty - 4],
      [tx + 37, ty - 4],
      [tx + 40, ty],
      [tx, ty],
    ],
    WOOD[2] as number,
  );
  b.hline(tx + 3, tx + 37, ty - 4, WOOD[3] as number);
  b.rect(tx, ty, 41, 2, WOOD[1] as number);
  b.rect(tx + 4, ty + 2, 2, 8, HULL[0] as number);
  b.rect(tx + 35, ty + 2, 2, 8, HULL[0] as number);
  b.rect(tx + 14, ty - 7, 7, 3, SCREEN[2] as number); // a data pad
  b.hline(tx + 14, tx + 20, ty - 7, SCREEN[3] as number);
  b.rect(tx + 26, ty - 7, 3, 3, AMBER[1] as number); // a mug
  b.rect(tx + 26, ty - 8, 3, 1, AMBER[2] as number);
  // A desk lamp throwing a warm disc on the table top.
  b.rect(tx + 6, ty - 10, 1, 6, HULL[3] as number);
  b.rect(tx + 4, ty - 11, 5, 2, AMBER[1] as number);
  b.hline(tx + 3, tx + 11, ty - 3, AMBER[2] as number);

  // Room frame: the cut edge of the module.
  for (let x = L; x <= R; x++) {
    b.set(x, T, OUTLINE);
    b.set(x, B, OLIVE[3] as number);
    b.set(x, B + 1, OLIVE[2] as number);
    b.set(x, B + 2, OLIVE[1] as number);
    b.set(x, B + 3, OUTLINE);
  }
  for (let y = T; y <= B; y++) {
    b.set(L, y, OUTLINE);
    b.set(R, y, OUTLINE);
  }

  // Occupants: two Marines off duty.
  const blitUnit = (
    x: number,
    y: number,
    f: Parameters<typeof soldierFrame>[0],
    fr: number,
  ): void => {
    b.blit(soldierFrame(f, 'idle', fr), x - UNIT_ANCHOR.x, y - UNIT_ANCHOR.y);
  };
  blitUnit(bl + 70, B - 10, 'SE', frame % 4);
  blitUnit(br - 84, B - 6, 'SW', (frame + 2) % 4);

  // Foreground layer: a hanging cable bundle and a supply crate, dark, overlapping the frame.
  const fo = Math.round(parallax * 1.6);
  for (let y = T; y < T + 22; y++) {
    const x = L + 22 + fo + Math.round(Math.sin(y * 0.18) * 2);
    b.rect(x, y, 3, 1, SUIT[1] as number);
    b.set(x + 3, y, OUTLINE);
  }
  const fx = R - 46 + fo;
  fillPoly(
    b,
    [
      [fx, B - 12],
      [fx + 30, B - 12],
      [fx + 36, B - 6],
      [fx + 36, H],
      [fx + 6, H],
      [fx, B - 6],
    ],
    OUTLINE,
  );
  fillPoly(
    b,
    [
      [fx + 1, B - 11],
      [fx + 30, B - 11],
      [fx + 35, B - 6],
      [fx + 6, B - 6],
    ],
    OLIVE[1] as number,
  );
  b.rect(fx + 6, B - 5, 29, H - B + 5, OLIVE[0] as number);
  b.hline(fx + 7, fx + 34, B - 3, OLIVE[2] as number);
  return b;
}
