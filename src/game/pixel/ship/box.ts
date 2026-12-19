/**
 * P6: the one perspective box every ship room is painted in (the approved style test, src/game/pixel/room.ts,
 * generalised). A room texture is `cells` x CELL_W wide and ROOM_H tall; inside it the module is a one-point
 * perspective cutaway: a back wall rectangle (the vanishing box), the ceiling, the floor and two side walls
 * converging on it, the cut frame around the front, and a bulkhead with a pressure door at both ends.
 *
 * Room space: a point is (X, Y) on the back wall's plane and a depth z, 0 at the back wall and 1 at the cut
 * front; `Box.p` maps it to texture pixels by interpolating between the back rectangle and the front frame, so
 * furniture drawn with `prism` sits in the same perspective as the walls. Light is fixed in screen space (upper
 * left, toward the viewer): tops are lightest, left faces lit, right faces in shade. Lamp light falls in hard
 * bands (`Light`), never gradients. Windows are left transparent (index 0): the colony draws a parallax starfield
 * behind them (`Box.windows`).
 */
import { PixelBuffer, outline } from '../buffer';
import {
  AMBER,
  ARMOR,
  DECK,
  FABRIC,
  HAZARD,
  HULL,
  IVORY,
  KHAKI,
  LAMP,
  OLIVE,
  OUTLINE,
  PAINT,
  PEARL,
  RUST,
  SCREEN,
  TEAL,
  VIOLET,
  WARM,
  FLASH,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';

export const CELL_W = 176;
export const CELL_H = 136;
export const ROOM_PAD_TOP = 12;
export const BAY_INSET = 12;
export const ROOM_H = CELL_H + ROOM_PAD_TOP;

export type Pt = readonly [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

/** A lamp's light: hard bands on the back wall (outer to inner), the floor (seam, outer, inner), the fixture. */
export interface Light {
  wall: readonly [number, number, number];
  floor: readonly [number, number, number];
  /** Fixture: housing underside, lens, hot centre. */
  lamp: readonly [number, number, number];
  /** The thin light strip along the frame (the room family colour, muted). */
  strip: number;
}

const light = (r: Ramp, lamp: readonly [number, number, number], strip: number): Light => ({
  wall: [tn(r, 2), tn(r, 3), tn(r, 4)],
  floor: [tn(r, 0), tn(r, 1), tn(r, 2)],
  lamp,
  strip,
});

/** The rooms' light families (bible: habitat sodium, industry amber, science cold white, grow lamps). */
export const LIGHTS = {
  warm: light(WARM, [tn(LAMP, 1), tn(LAMP, 2), tn(LAMP, 3)], tn(WARM, 4)),
  amber: light(KHAKI, [tn(AMBER, 0), tn(AMBER, 1), tn(AMBER, 2)], tn(HAZARD, 1)),
  cold: light(ARMOR, [tn(IVORY, 3), tn(IVORY, 4), tn(IVORY, 5)], tn(ARMOR, 4)),
  blue: light(FABRIC, [tn(SCREEN, 2), tn(SCREEN, 3), tn(IVORY, 5)], tn(SCREEN, 2)),
  clinic: light(PAINT, [tn(IVORY, 3), tn(IVORY, 5), tn(TEAL, 4)], tn(TEAL, 2)),
  grow: light(PEARL, [tn(VIOLET, 3), tn(VIOLET, 4), tn(PEARL, 5)], tn(VIOLET, 4)),
  olive: light(OLIVE, [tn(LAMP, 1), tn(LAMP, 2), tn(LAMP, 3)], tn(OLIVE, 4)),
  forge: light(RUST, [tn(FLASH, 0), tn(FLASH, 1), tn(FLASH, 2)], tn(FLASH, 1)),
} as const;
export type LightKind = keyof typeof LIGHTS;

export interface BoxSpec {
  cells: number;
  tier: number;
  light: LightKind;
  /** Back wall material and its base tone (default hull steel, tone 3). */
  wall?: Ramp;
  wallTone?: number;
  /** Floor: deck plates (default), open grating, or clinic tiles. */
  floor?: 'plate' | 'grate' | 'tile';
  /** Ceiling lamp x positions as fractions of the back wall (default: by tier and width). */
  lamps?: readonly number[];
  /** No wainscot band (a room that covers its wall with machines). */
  bare?: boolean;
  seed?: number;
}

export interface Box {
  b: PixelBuffer;
  cells: number;
  tier: number;
  W: number;
  H: number;
  /** The cut frame: left and right x (inclusive), top (ceiling) and bottom (deck lip) y. */
  L: number;
  R: number;
  T: number;
  B: number;
  /** The back wall rectangle (inclusive). */
  bl: number;
  br: number;
  bt: number;
  bb: number;
  /** Top of the wainscot band. */
  wains: number;
  light: Light;
  lampXs: number[];
  /** Transparent window holes (texture px), for the parallax layer behind. */
  windows: Rect[];
  /** Room space to texture px: (X, Y) on the back wall's plane, z from 0 (back wall) to 1 (front). */
  p(X: number, Y: number, z: number): Pt;
  /** Texture y of the floor at depth z. */
  floorY(z: number): number;
}

/** The geometry of a room of `cells` cells (no painting). */
export function boxGeometry(
  cells: number,
): Omit<Box, 'b' | 'tier' | 'light' | 'lampXs' | 'windows'> {
  const W = cells * CELL_W;
  const H = ROOM_H;
  const L = BAY_INSET;
  const R = W - BAY_INSET - 1;
  const T = ROOM_PAD_TOP;
  const B = H - 4;
  const inX = cells === 1 ? 26 : 34;
  const bl = L + inX;
  const br = R - inX;
  const bt = T + 18;
  const bb = B - 26;
  const fx = (X: number) => L + ((X - bl) * (R + 1 - L)) / (br + 1 - bl);
  const fy = (Y: number) => T + ((Y - bt) * (B - T)) / (bb + 1 - bt);
  return {
    cells,
    W,
    H,
    L,
    R,
    T,
    B,
    bl,
    br,
    bt,
    bb,
    wains: bb - 26,
    p: (X, Y, z) => [lerp(X, fx(X), z), lerp(Y, fy(Y), z)],
    floorY: (z) => lerp(bb + 1, B, z),
  };
}

/** Fill a polygon (pixel-centre rule, no anti-aliasing): the style test's rule (src/game/pixel/room.ts). */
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

const poly = fillPoly;

/** Paint the shell: ceiling, walls, floor, lamp pools, bulkheads, wainscot. Furniture goes on top. */
export function roomBox(s: BoxSpec): Box {
  const g = boxGeometry(s.cells);
  const { W, H, L, R, T, B, bl, br, bt, bb } = g;
  const b = new PixelBuffer(W, H);
  const lt = LIGHTS[s.light];
  const wall = s.wall ?? HULL;
  const wt = s.wallTone ?? 3;
  const seed = s.seed ?? 1;
  const lampFr =
    s.lamps ??
    (s.tier >= 2 || s.cells > 1
      ? Array.from(
          { length: s.cells * (s.tier >= 2 ? 2 : 1) },
          (_, i) => (i + 0.5) / (s.cells * (s.tier >= 2 ? 2 : 1)),
        )
      : [0.5]);
  const lampXs = lampFr.map((t) => Math.round(lerp(bl + 8, br - 8, t)));
  const box: Box = { ...g, b, tier: s.tier, light: lt, lampXs, windows: [] };

  // Ceiling slab above the module and the bulkheads at both ends.
  b.rect(0, 0, W, H, tn(HULL, 1));
  for (let x = 0; x < W; x++) {
    b.set(x, 0, tn(HULL, 3));
    b.set(x, T - 1, tn(HULL, 0));
    if (x % 24 === 6) for (let y = 2; y < T - 2; y += 4) b.set(x, y, tn(HULL, 3));
  }
  b.rect(0, 4, W, 3, tn(HULL, 2)); // cable tray
  for (let x = 2; x < W; x += 9) b.rect(x, 4, 4, 1, tn(HULL, 0));
  for (const x0 of [0, W - L]) {
    b.rect(x0, T, L, H - T, tn(HULL, 2));
    b.vline(x0, T, H - 1, tn(HULL, 3));
    b.vline(x0 + L - 1, T, H - 1, tn(HULL, 0));
    // the pressure door between bays: a slot with a hazard sill and a status light
    b.rect(x0 + 3, B - 58, L - 6, 54, tn(HULL, 0));
    b.rect(x0 + 4, B - 57, L - 8, 52, tn(OLIVE, 2));
    b.vline(x0 + 4, B - 57, B - 6, tn(OLIVE, 3));
    for (let y = B - 54; y < B - 6; y += 6) b.hline(x0 + 4, x0 + L - 5, y, tn(OLIVE, 1));
    b.rect(x0 + 5, B - 64, 2, 3, tn(AMBER, 1));
    for (let x = x0; x < x0 + L; x++) b.set(x, B - 2, (x >> 1) % 2 ? tn(HAZARD, 1) : OUTLINE);
  }

  // Ceiling, side walls, floor, back wall.
  poly(
    b,
    [
      [L, T],
      [R + 1, T],
      [br + 1, bt],
      [bl, bt],
    ],
    tn(HULL, 1),
  );
  poly(
    b,
    [
      [L, T],
      [bl, bt],
      [bl, bb + 1],
      [L, B],
    ],
    tn(HULL, 2),
  );
  poly(
    b,
    [
      [R + 1, T],
      [R + 1, B],
      [br + 1, bb + 1],
      [br + 1, bt],
    ],
    tn(HULL, 1),
  );
  const deck = s.floor === 'tile' ? IVORY : DECK;
  const deckBase = s.floor === 'tile' ? tn(IVORY, 1) : tn(DECK, 2);
  poly(
    b,
    [
      [bl, bb + 1],
      [br + 1, bb + 1],
      [R + 1, B],
      [L, B],
    ],
    deckBase,
  );
  b.rect(bl, bt, br - bl + 1, bb - bt + 1, tn(wall, wt));

  // Ceiling ribs converging on the back wall.
  const ribs = Math.max(6, s.cells * 5);
  for (let i = 0; i <= ribs; i++) {
    const t = i / ribs;
    const a = lerp(L, R + 1, t);
    const c = lerp(bl, br + 1, t);
    b.line(Math.round(a), T, Math.round(c), bt - 1, tn(HULL, 0));
  }
  // A ceiling duct along the left edge, in perspective.
  b.line(L + 6, T, bl + 2, bt - 1, tn(HULL, 3));
  b.line(L + 7, T, bl + 3, bt - 1, tn(HULL, 2));

  // Lamp pools on the back wall, in hard bands under each ceiling fixture.
  for (const lx of lampXs) {
    for (const [spread, depth, col] of [
      [30, 40, lt.wall[0]],
      [21, 26, lt.wall[1]],
      [11, 10, lt.wall[2]],
    ] as const)
      poly(
        b,
        [
          [lx - 7, bt],
          [lx + 7, bt],
          [lx + spread, bt + depth],
          [lx - spread, bt + depth],
        ],
        col,
      );
  }
  // Wainscot band and panel seams (tier 1 rooms are bare plate with patches and a hazard stripe).
  const wains = g.wains;
  if (!s.bare) {
    b.rect(bl, wains, br - bl + 1, bb - wains + 1, tn(wall, wt - 1));
    b.hline(bl, br, wains, tn(wall, wt + 1));
    if (s.tier >= 2) {
      b.hline(bl, br, wains + 1, tn(OLIVE, 3));
      b.hline(bl, br, wains + 2, tn(OLIVE, 1));
    } else {
      for (let x = bl; x <= br; x++)
        b.set(x, wains + 2, ((x + 1) >> 2) % 2 ? tn(HAZARD, 0) : tn(wall, wt - 2));
    }
  }
  const panel = s.tier >= 2 ? 30 : 22;
  for (let x = bl + panel; x < br; x += panel) {
    b.vline(x, bt + 2, wains - 1, tn(wall, wt - 1));
    b.vline(x + 1, bt + 2, wains - 1, tn(wall, wt + 1));
    if (!s.bare) b.vline(x, wains + 3, bb, tn(wall, wt - 2));
  }
  if (s.tier === 1) {
    // patched plates and rivets: a worn, refitted-in-a-hurry wall
    for (let i = 0; i < s.cells * 3; i++) {
      const px = Math.round(lerp(bl + 6, br - 20, hash(i, 3, seed)));
      const py = Math.round(lerp(bt + 34, wains - 16, hash(i, 7, seed)));
      b.rect(px, py, 12, 9, tn(wall, wt - 1));
      b.hline(px, px + 11, py, tn(wall, wt + 1));
      b.set(px + 1, py + 2, tn(wall, wt + 1));
      b.set(px + 10, py + 2, tn(wall, wt + 1));
      b.set(px + 1, py + 7, tn(wall, wt - 2));
      b.set(px + 10, py + 7, tn(wall, wt - 2));
    }
  }
  b.hline(bl, br, bb, tn(wall, wt - 2));

  // Ceiling fixtures (housing, lens, hot centre).
  for (const lx of lampXs) {
    b.hline(lx - 9, lx + 8, bt - 4, tn(HULL, 0));
    b.rect(lx - 8, bt - 3, 16, 2, lt.lamp[1]);
    b.hline(lx - 4, lx + 3, bt - 3, lt.lamp[2]);
    b.hline(lx - 9, lx + 8, bt - 1, lt.lamp[0]);
  }

  // Side walls: panel seams in perspective, a conduit on the left, a vent and a status panel on the right.
  for (const t of [0.3, 0.62]) {
    const ya = lerp(T, B, t);
    const yc = lerp(bt, bb, t);
    b.line(L, Math.round(ya), bl, Math.round(yc), tn(HULL, 1));
    b.line(R, Math.round(ya), br, Math.round(yc), tn(HULL, 0));
  }
  for (const [dy, col] of [
    [0, tn(HULL, 4)],
    [1, tn(HULL, 3)],
    [2, tn(HULL, 1)],
  ] as const)
    b.line(L + 2, T + 26 + dy, bl - 1, bt + 18 + dy, col);
  b.line(L + 2, T + 33, bl - 1, bt + 23, tn(AMBER, 0));
  const sx0 = R - 10;
  poly(
    b,
    [
      [sx0, T + 40],
      [br + 6, bt + 30],
      [br + 6, bt + 48],
      [sx0, T + 70],
    ],
    tn(HULL, 0),
  );
  poly(
    b,
    [
      [sx0 - 2, T + 43],
      [br + 8, bt + 32],
      [br + 8, bt + 46],
      [sx0 - 2, T + 67],
    ],
    tn(HULL, 2),
  );
  for (let k = 0; k < 4; k++) b.line(sx0 - 3, T + 47 + k * 5, br + 8, bt + 35 + k * 3, tn(HULL, 0));

  // Floor: plates or grating or tiles, seams converging on the back wall, cross seams in perspective.
  const seams = s.floor === 'tile' ? s.cells * 8 : s.cells * 6;
  for (let i = 0; i <= seams; i++) {
    const t = i / seams;
    b.line(
      Math.round(lerp(bl, br + 1, t)),
      bb + 1,
      Math.round(lerp(L, R + 1, t)),
      B - 1,
      tn(deck, s.floor === 'tile' ? 0 : 1),
    );
  }
  const cross = s.floor === 'grate' ? [0.1, 0.22, 0.36, 0.52, 0.7, 0.9] : [0.14, 0.36, 0.64];
  for (const t of cross) {
    const y = Math.round(lerp(bb + 1, B, t));
    const xl = Math.round(lerp(bl, L, t));
    const xr = Math.round(lerp(br, R, t));
    b.hline(xl, xr, y, tn(deck, s.floor === 'tile' ? 0 : 1));
    if (s.floor !== 'tile') b.hline(xl, xr, y + 1, tn(deck, 3));
  }
  if (s.floor === 'grate')
    for (let y = bb + 2; y < B; y += 2) {
      const t = (y - bb - 1) / (B - bb - 1);
      for (let x = Math.round(lerp(bl, L, t)); x <= Math.round(lerp(br, R, t)); x += 3)
        if (b.get(x, y) === deckBase) b.set(x, y, tn(DECK, 1));
    }
  // Floor pools under the lamps (seams stay visible in them, one tone up).
  for (const lx of lampXs)
    for (const [rx, ry, col] of [
      [40, 9, lt.floor[1]],
      [24, 5, lt.floor[2]],
    ] as const)
      for (let y = bb + 1; y <= bb + 1 + ry; y++)
        for (let x = lx - rx; x <= lx + rx; x++) {
          const d = ((x - lx) / rx) ** 2 + ((y - bb - 1) / ry) ** 2;
          if (d > 1) continue;
          const c = b.get(x, y);
          b.set(x, y, c === deckBase ? col : lt.floor[0]);
        }
  b.hline(bl, br, bb + 1, tn(DECK, 0));
  return box;
}

/**
 * Finish the shell after the furniture: the cut frame around the front, the light strip, the tier pips, and at tier 3
 * the refit (pearl inlay along the frame and a teal seam: salvaged Aegis alloy).
 */
export function finishBox(box: Box): void {
  const { b, L, R, T, B, tier, W } = box;
  for (let x = L; x <= R; x++) {
    b.set(x, T, OUTLINE);
    b.set(x, B, tn(OLIVE, 3));
    b.set(x, B + 1, tn(OLIVE, 2));
    b.set(x, B + 2, tn(OLIVE, 1));
    b.set(x, B + 3, OUTLINE);
  }
  for (let y = T; y <= B; y++) {
    b.set(L, y, OUTLINE);
    b.set(R, y, OUTLINE);
  }
  // light strip under the ceiling slab, in the room's family colour
  b.hline(L + 1, R - 1, T + 1, box.light.strip);
  // tier pips at the top right of the slab
  for (let i = 0; i < 3; i++) {
    const x = W - BAY_INSET - 12 + i * 4;
    const on = i < tier;
    b.rect(x, 1, 3, 2, on ? (tier >= 3 ? tn(TEAL, 3) : tn(AMBER, 2)) : tn(HULL, 0));
  }
  if (tier >= 3) {
    for (let x = L + 1; x <= R - 1; x++) {
      b.set(x, T - 2, x % 6 < 4 ? tn(PEARL, 4) : tn(PEARL, 2));
      b.set(x, B, x % 6 < 4 ? tn(PEARL, 3) : tn(PEARL, 1));
    }
    for (let y = T + 2; y < B; y++) {
      if (y % 7 === 0) continue;
      b.set(L + 1, y, tn(PEARL, 3));
      b.set(R - 1, y, tn(PEARL, 2));
    }
    b.hline(L + 1, R - 1, T + 1, tn(TEAL, 2));
  }
}

/** Distance-shaded faces: top lightest, left lit, front mid, right in shade. */
export interface PrismOpts {
  /** Front face tone on the ramp (default: the ramp's middle). */
  t?: number;
  /** Hide the outline (a part of a larger silhouette). */
  noOutline?: boolean;
  /** Per-face colour overrides. */
  front?: number;
  top?: number;
}

export interface FaceRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * An axis-aligned block in room space (X0..X1, Y0..Y1 on the back wall's plane, from depth z0 back to z1 front),
 * painted with its visible faces and a 1 px outline. Returns the front face's texture rectangle.
 */
export function prism(
  box: Box,
  X0: number,
  X1: number,
  Y0: number,
  Y1: number,
  z0: number,
  z1: number,
  ramp: Ramp,
  o: PrismOpts = {},
): FaceRect {
  const m = o.t ?? Math.floor((ramp.length - 1) / 2);
  const P = (X: number, Y: number, z: number) => box.p(X, Y, z);
  const fa = P(X0, Y0, z1);
  const fb = P(X1 + 1, Y1 + 1, z1);
  const ba = P(X0, Y0, z0);
  const bb2 = P(X1 + 1, Y1 + 1, z0);
  const xs = [fa[0], fb[0], ba[0], bb2[0]];
  const ys = [fa[1], fb[1], ba[1], bb2[1]];
  const ox = Math.floor(Math.min(...xs)) - 2;
  const oy = Math.floor(Math.min(...ys)) - 2;
  const tb = new PixelBuffer(
    Math.ceil(Math.max(...xs)) - ox + 4,
    Math.ceil(Math.max(...ys)) - oy + 4,
  );
  const q = (p: Pt): Pt => [p[0] - ox, p[1] - oy];
  const top = o.top ?? tn(ramp, m + 2);
  // top face
  if (fa[1] > ba[1] + 0.5) fillPoly(tb, [q(ba), q([bb2[0], ba[1]]), q([fb[0], fa[1]]), q(fa)], top);
  // bottom face
  if (fb[1] < bb2[1] - 0.5)
    fillPoly(tb, [q([fa[0], fb[1]]), q(fb), q(bb2), q([ba[0], bb2[1]])], tn(ramp, m - 1));
  // left face (object right of the vanishing point)
  if (fa[0] < ba[0] - 0.5)
    fillPoly(tb, [q(ba), q(fa), q([fa[0], fb[1]]), q([ba[0], bb2[1]])], tn(ramp, m + 1));
  // right face
  if (fb[0] > bb2[0] + 0.5)
    fillPoly(tb, [q([bb2[0], ba[1]]), q(bb2), q(fb), q([fb[0], fa[1]])], tn(ramp, m - 1));
  const front = o.front ?? tn(ramp, m);
  const r: FaceRect = {
    x0: Math.round(fa[0]),
    x1: Math.round(fb[0]) - 1,
    y0: Math.round(fa[1]),
    y1: Math.round(fb[1]) - 1,
  };
  tb.rect(r.x0 - ox, r.y0 - oy, r.x1 - r.x0 + 1, r.y1 - r.y0 + 1, front);
  // rim: the front face's top and left edges catch the light when no lit face shows there
  if (!(fa[1] > ba[1] + 0.5)) tb.hline(r.x0 - ox, r.x1 - ox, r.y0 - oy, tn(ramp, m + 1));
  if (!o.noOutline) outline(tb);
  box.b.blit(tb, ox, oy);
  return r;
}

/** A flat rectangle on the back wall (z = 0, texture coordinates), outlined, lit at its top and left edges. */
export function plate(
  box: Box,
  x: number,
  y: number,
  w: number,
  h: number,
  ramp: Ramp,
  t = 2,
): void {
  const { b } = box;
  b.rect(x - 1, y - 1, w + 2, h + 2, OUTLINE);
  b.rect(x, y, w, h, tn(ramp, t));
  b.hline(x, x + w - 1, y, tn(ramp, t + 1));
  b.vline(x, y, y + h - 1, tn(ramp, t + 1));
  b.hline(x, x + w - 1, y + h - 1, tn(ramp, t - 1));
}

/** Cut a window hole (chamfered rectangle) in the back wall with a frame; registers it for the parallax layer. */
export function windowHole(box: Box, x0: number, y0: number, w: number, h: number, c = 4): void {
  const { b } = box;
  const x1 = x0 + w - 1;
  const y1 = y0 + h - 1;
  const pts: Pt[] = [
    [x0 + c, y0],
    [x1 + 1 - c, y0],
    [x1 + 1, y0 + c],
    [x1 + 1, y1 + 1 - c],
    [x1 + 1 - c, y1 + 1],
    [x0 + c, y1 + 1],
    [x0, y1 + 1 - c],
    [x0, y0 + c],
  ];
  // frame: dark outer ring, steel rim lit on top and left
  fillPoly(
    b,
    pts.map(([x, y]) => [x + (x > x0 + w / 2 ? 3 : -3), y + (y > y0 + h / 2 ? 3 : -3)] as Pt),
    tn(HULL, 0),
  );
  fillPoly(
    b,
    pts.map(([x, y]) => [x + (x > x0 + w / 2 ? 2 : -2), y + (y > y0 + h / 2 ? 2 : -2)] as Pt),
    tn(HULL, 4),
  );
  fillPoly(
    b,
    pts.map(([x, y]) => [x + (x > x0 + w / 2 ? 2 : -1), y + (y > y0 + h / 2 ? 2 : -1)] as Pt),
    tn(HULL, 2),
  );
  fillPoly(b, pts, 0);
  // glare streak on the glass is drawn by the parallax layer; a sill below
  b.rect(x0 + 2, y1 + 3, w - 4, 1, tn(HULL, 1));
  box.windows.push({ x: x0, y: y0, w, h });
}

/** A fluorescent glow column under a fixture (soft-looking, hard banded): used for spotlit machines. */
export function glowCone(
  box: Box,
  cx: number,
  y0: number,
  y1: number,
  w0: number,
  w1: number,
  c: number,
): void {
  fillPoly(
    box.b,
    [
      [cx - w0, y0],
      [cx + w0, y0],
      [cx + w1, y1],
      [cx - w1, y1],
    ],
    c,
  );
}
