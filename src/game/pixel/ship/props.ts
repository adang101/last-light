/**
 * P6: the shared furniture of the ship rooms, painted in a room's perspective box (./box). Free-standing pieces are
 * `prism` blocks (visible faces, 1 px outline); wall pieces are flat plates on the back wall. Everything stands in the
 * back strip of the floor (depth z <= ~0.3), so colonists, who walk the front of the floor, always read in front.
 */
import { stamp, type Grid } from '../buffer';
import {
  ALERT,
  AMBER,
  CRATE,
  FABRIC,
  GREEN,
  GRASS,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  OUTLINE,
  PLANET,
  RUST,
  SCREEN,
  SUIT,
  WOOD,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { fillPoly, plate, prism, tn, type Box, type FaceRect } from './box';

/** The back-wall span of cell `i` (texture x, inclusive), for rooms that repeat per cell. */
export function cellSpan(box: Box, i: number): [number, number] {
  const w = (box.br - box.bl + 1) / box.cells;
  return [Math.round(box.bl + i * w), Math.round(box.bl + (i + 1) * w) - 1];
}

/** Room-space X of a texture x seen at depth z (inverse of `box.p` along x). */
export function xAt(box: Box, x: number, z: number): number {
  const { L, R, bl, br } = box;
  const k = (R + 1 - L) / (br + 1 - bl);
  // x = X + z * (L + (X - bl) * k - X)  =>  X = (x - z * (L - bl * k)) / (1 + z * (k - 1))
  return (x - z * (L - bl * k)) / (1 + z * (k - 1));
}

/** A block standing on the floor at texture x (left) of width w and height h, from depth z0 to z1. */
export function floorBlock(
  box: Box,
  x: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  ramp: Ramp,
  t?: number,
): FaceRect {
  const X0 = xAt(box, x, z1);
  const X1 = xAt(box, x + w, z1);
  const s = box.p(X0, box.bb + 1, z1)[1] - box.p(X0, box.bb + 1 - h, z1)[1];
  const hh = (h * h) / s;
  return prism(
    box,
    X0,
    X1 - 1,
    box.bb + 1 - hh,
    box.bb,
    z0,
    z1,
    ramp,
    t === undefined ? {} : { t },
  );
}

/** A wall monitor: bezel, glass, and content lines (graph, text, map, radar sweep or vitals trace). */
export function screen(
  box: Box,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: 'graph' | 'text' | 'map' | 'radar' | 'vitals' | 'blank',
  glow: Ramp = SCREEN,
  seed = 0,
): void {
  const { b } = box;
  b.rect(x - 2, y - 2, w + 4, h + 4, OUTLINE);
  b.rect(x - 1, y - 1, w + 2, h + 2, tn(HULL, 3));
  b.hline(x - 1, x + w, y + h, tn(HULL, 1));
  b.rect(x, y, w, h, tn(glow, 1));
  const hi = tn(glow, glow.length - 1);
  const mid = tn(glow, 2);
  if (kind === 'text')
    for (let r = 2; r < h - 1; r += 2) {
      const len = Math.round((w - 4) * (0.4 + 0.6 * hash(r, x, seed)));
      b.hline(x + 2, x + 1 + len, y + r, r === 2 ? hi : mid);
    }
  if (kind === 'graph') {
    let py = y + h - 3;
    for (let i = 1; i < w - 1; i++) {
      const ny = y + 2 + Math.round((h - 5) * hash(i >> 2, x, seed));
      b.vline(x + i, Math.min(py, ny), Math.max(py, ny), i % 4 ? mid : hi);
      py = ny;
    }
    b.hline(x + 1, x + w - 2, y + h - 2, tn(glow, 0));
  }
  if (kind === 'map')
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const v = hash((x + i) >> 2, (y + j) >> 2, seed + 4);
        if (v < 0.35) b.set(x + i, y + j, mid);
        if ((i + j) % 6 === 0 && v > 0.9) b.set(x + i, y + j, hi);
      }
  if (kind === 'radar') {
    const cx = x + (w >> 1);
    const cy = y + (h >> 1);
    const r = Math.min(w, h) / 2 - 1;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const d = Math.hypot(x + i + 0.5 - cx, y + j + 0.5 - cy);
        if (d > r) continue;
        if (Math.abs(d - r) < 0.8 || Math.abs(d - r * 0.55) < 0.6) b.set(x + i, y + j, mid);
        const a = Math.atan2(y + j + 0.5 - cy, x + i + 0.5 - cx);
        if (a > -0.9 && a < -0.2 && d < r) b.set(x + i, y + j, a > -0.4 ? hi : mid);
      }
    b.set(cx + 3, cy + 2, hi);
    b.set(cx - 4, cy - 3, tn(AMBER, 2));
  }
  if (kind === 'vitals') {
    const yb = y + (h >> 1) + 1;
    for (let i = 1; i < w - 1; i++) {
      const k = (i + seed) % 12;
      const dy = k === 5 ? -3 : k === 6 ? 2 : k === 7 ? -1 : 0;
      b.set(x + i, yb + dy, hi);
    }
  }
  // glare
  b.set(x, y, hi);
  b.set(x + 1, y, mid);
}

/** A desk console against the back wall with a slanted, lit top and a monitor or two above it. */
export function consoleDesk(
  box: Box,
  x: number,
  w: number,
  glow: Ramp = SCREEN,
  seed = 0,
): FaceRect {
  const r = floorBlock(box, x, w, 22, 0.02, 0.22, HULL, 2);
  // keys and lit strip on the front lip
  box.b.hline(r.x0 + 2, r.x1 - 2, r.y0 + 2, tn(glow, 2));
  for (let i = r.x0 + 3; i < r.x1 - 2; i += 3)
    box.b.set(i, r.y0 + 4, tn(AMBER, (i + seed) % 7 ? 0 : 2));
  box.b.rect(r.x0 + 3, r.y0 + 7, Math.max(2, r.x1 - r.x0 - 6), 1, tn(HULL, 1));
  return r;
}

/** A locker bank against the back wall: `n` doors with vents and name plates. */
export function lockers(
  box: Box,
  x: number,
  n: number,
  h = 46,
  ramp: Ramp = HULL,
  accent = -1,
): void {
  const VENT: Grid = {
    rows: ['cccccc', 'cababc', 'cccccc', 'cababc'],
    key: { a: tn(ramp, 0), b: tn(ramp, 1), c: tn(ramp, 3) },
  };
  const r = floorBlock(box, x, n * 11, h, 0, 0.12, ramp, 2);
  for (let i = 0; i < n; i++) {
    const dx = r.x0 + Math.round((i * (r.x1 - r.x0 + 1)) / n);
    if (i > 0) box.b.vline(dx, r.y0 + 1, r.y1, tn(ramp, 0));
    box.b.vline(dx + 1, r.y0 + 1, r.y1, tn(ramp, 3));
    stamp(box.b, VENT, dx + 2, r.y0 + 4);
    box.b.rect(dx + 7, r.y0 + 20, 1, 4, tn(ramp, 4));
    box.b.rect(dx + 2, r.y0 + 12, 5, 2, i === accent ? tn(ALERT, 1) : tn(OLIVE, 3));
  }
}

/** A cargo crate (olive steel by default) with a stencil band; returns its front face. */
export function crate(
  box: Box,
  x: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  ramp: Ramp = CRATE,
): FaceRect {
  const r = floorBlock(box, x, w, h, z0, z1, ramp, 2);
  const { b } = box;
  b.hline(r.x0 + 1, r.x1 - 1, r.y0 + Math.round(h * 0.45), tn(ramp, 1));
  b.vline(r.x0 + 2, r.y0 + 1, r.y1 - 1, tn(ramp, 3));
  b.vline(r.x1 - 2, r.y0 + 1, r.y1 - 1, tn(ramp, 1));
  if (w >= 12) {
    b.hline(r.x0 + 4, r.x0 + 7, r.y0 + 3, tn(ramp, 4));
    b.hline(r.x0 + 4, r.x0 + 5, r.y0 + 5, tn(ramp, 4));
  }
  return r;
}

/** A crate stacked on top of a face (texture coords of the face below). */
export function crateOn(
  box: Box,
  below: FaceRect,
  dx: number,
  w: number,
  h: number,
  ramp: Ramp,
): void {
  const { b } = box;
  const x = below.x0 + dx;
  const y = below.y0 - h;
  b.rect(x - 1, y - 1, w + 2, h + 1, OUTLINE);
  b.rect(x, y, w, h, tn(ramp, 2));
  b.hline(x, x + w - 1, y, tn(ramp, 4));
  b.vline(x, y + 1, y + h - 1, tn(ramp, 3));
  b.vline(x + w - 1, y + 1, y + h - 1, tn(ramp, 1));
  b.hline(x + 1, x + w - 2, y + (h >> 1), tn(ramp, 1));
}

/** A steel drum. */
export function barrel(box: Box, x: number, z: number, ramp: Ramp = RUST): void {
  const r = floorBlock(box, x, 10, 15, z - 0.06, z, ramp, 2);
  const { b } = box;
  b.vline(r.x0 + 1, r.y0 + 1, r.y1, tn(ramp, 3));
  b.vline(r.x1 - 1, r.y0 + 1, r.y1, tn(ramp, 1));
  b.hline(r.x0, r.x1, r.y0 + 4, tn(ramp, 1));
  b.hline(r.x0, r.x1, r.y1 - 3, tn(ramp, 1));
}

/** A horizontal pipe along the back wall (a three-tone cylinder with flanges). */
export function pipeH(
  box: Box,
  x0: number,
  x1: number,
  y: number,
  ramp: Ramp = OLIVE,
  r = 2,
): void {
  const { b } = box;
  b.hline(x0, x1, y - r - 1, OUTLINE);
  b.hline(x0, x1, y + r + 1, OUTLINE);
  for (let k = -r; k <= r; k++) b.hline(x0, x1, y + k, tn(ramp, k < 0 ? 3 : k === 0 ? 2 : 1));
  b.hline(x0, x1, y - r, tn(ramp, 4));
  for (let x = x0 + 10; x < x1; x += 28) {
    b.rect(x, y - r - 2, 3, 2 * r + 5, tn(ramp, 1));
    b.vline(x, y - r - 2, y + r + 2, tn(ramp, 3));
  }
}

/** A vertical pipe on the back wall. */
export function pipeV(
  box: Box,
  x: number,
  y0: number,
  y1: number,
  ramp: Ramp = OLIVE,
  r = 2,
): void {
  const { b } = box;
  b.vline(x - r - 1, y0, y1, OUTLINE);
  b.vline(x + r + 1, y0, y1, OUTLINE);
  for (let k = -r; k <= r; k++) b.vline(x + k, y0, y1, tn(ramp, k < 0 ? 3 : k === 0 ? 2 : 1));
  b.vline(x - r, y0, y1, tn(ramp, 4));
}

/** A valve wheel (red) on a pipe. */
export function valve(box: Box, x: number, y: number): void {
  const G: Grid = {
    rows: ['.aaa.', 'ab.ba', 'a.c.a', 'ab.ba', '.aaa.'],
    key: { a: tn(ALERT, 1), b: tn(ALERT, 0), c: tn(HULL, 4) },
  };
  stamp(box.b, G, x - 2, y - 2);
}

/** Diagonal hazard stripes in a texture rectangle. */
export function hazard(box: Box, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      box.b.set(x + i, y + j, ((i + j) >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
}

/** Hazard paint on the floor in perspective: a band from depth z0 to z1 between texture x0 and x1 (at the back). */
export function floorHazard(box: Box, x0: number, x1: number, z0: number, z1: number): void {
  const X0 = xAt(box, x0, 0);
  const X1 = xAt(box, x1, 0);
  const a = box.p(X0, box.bb + 1, z0);
  const c = box.p(X1, box.bb + 1, z0);
  const d = box.p(X1, box.bb + 1, z1);
  const e = box.p(X0, box.bb + 1, z1);
  const y0 = Math.round(a[1]);
  const y1 = Math.round(e[1]);
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / Math.max(1, y1 - y0);
    const xl = Math.round(a[0] + (e[0] - a[0]) * t);
    const xr = Math.round(c[0] + (d[0] - c[0]) * t);
    for (let x = xl; x <= xr; x++)
      box.b.set(x, y, ((x + y * 2) >> 2) % 2 ? tn(HAZARD, 0) : tn(SUIT, 1));
  }
}

/** A potted plant (crew life), 7 x 9. */
export const PLANT: Grid = {
  rows: ['..a.a..', '.aba.a.', 'abbbba.', '.abbb..', '..ccc..', '..ddd..', '..ddd..'],
  key: {
    a: tn(PLANET, 3),
    b: tn(PLANET, 2),
    c: tn(OLIVE, 1),
    d: tn(OLIVE, 3),
  },
};

/** A leafy crop clump for grow racks, 9 x 6 (two variants by `v`). */
export function crop(box: Box, x: number, y: number, v: number, ripe: boolean): void {
  const rows =
    v % 2
      ? ['..a...a..', '.aba.aba.', 'abbbabbba', 'abcbbbcba', '.bbbbbbb.', '..ccccc..']
      : ['....a....', '..aba.a..', '.abbbaba.', 'abbcbbbba', '.bbbbcbb.', '..ccccc..'];
  stamp(
    box.b,
    {
      rows,
      key: {
        a: tn(GRASS, 5),
        b: tn(GRASS, 3),
        c: ripe ? tn(AMBER, 1) : tn(GRASS, 2),
      },
    },
    x,
    y,
  );
}

/** A two- or three-tier bunk against the back wall. */
export function bunk(
  box: Box,
  x: number,
  w: number,
  tiers: number,
  blanket: Ramp,
  lamp = true,
): void {
  const { b } = box;
  const floor = box.bb;
  const gap = tiers === 3 ? 17 : 22;
  const top = floor - 6 - (tiers - 1) * gap - 6;
  for (let t = 0; t < tiers; t++) {
    const y = floor - 6 - t * gap;
    if (lamp) {
      fillPoly(
        b,
        [
          [x + w / 2 - 4, y - gap + 4],
          [x + w / 2 + 4, y - gap + 4],
          [x + w / 2 + 13, y - 3],
          [x + w / 2 - 13, y - 3],
        ],
        box.light.wall[0],
      );
      b.rect(x + w / 2 - 3, y - gap + 3, 6, 2, tn(LAMP, 3));
    }
    b.rect(x, y - 3, w, 2, tn(FABRIC, 4)); // mattress top
    b.rect(x, y - 1, w, 3, tn(FABRIC, 2)); // mattress front
    b.rect(x + w - 18, y - 6, 18, 5, tn(blanket, 2)); // folded blanket
    b.hline(x + w - 18, x + w - 1, y - 6, tn(blanket, 3));
    b.rect(x + w - 18, y - 1, 18, 3, tn(blanket, 1));
    b.rect(x + 2, y - 6, 8, 3, tn(LAMP, 2)); // pillow
    b.hline(x + 3, x + 8, y - 6, tn(LAMP, 3));
    b.rect(x, y + 2, w, 2, tn(HULL, 1)); // frame
    b.hline(x, x + w - 1, y + 4, OUTLINE);
  }
  b.rect(x - 2, top, 2, floor - top + 1, tn(HULL, 0));
  b.rect(x + w, top, 2, floor - top + 1, tn(HULL, 0));
  b.vline(x - 1, top, floor, tn(HULL, 4));
  for (let y = top + 6; y < floor - 6; y += 5) b.hline(x + w, x + w + 1, y, tn(HULL, 3));
}

/** A rifle lying along x on a wall rack (stock left), dark gunmetal. */
export function rifle(box: Box, x: number, y: number, len = 22, ramp: Ramp = GUN): void {
  const { b } = box;
  b.rect(x - 1, y - 1, len + 2, 5, OUTLINE);
  b.rect(x, y, 6, 3, tn(ramp, 2)); // stock
  b.rect(x + 6, y - 1 + 1, len - 10, 2, tn(ramp, 3)); // receiver
  b.hline(x + 6, x + len - 5, y, tn(ramp, 4));
  b.hline(x + len - 4, x + len - 1, y + 1, tn(ramp, 2)); // barrel
  b.rect(x + 9, y + 2, 2, 3, tn(ramp, 1)); // magazine
  b.set(x + 12, y, tn(SCREEN, 3)); // optic glint
}

/** A sign stencil (3 x 5 font) for crate and wall markings. */
const FONT: Record<string, readonly string[]> = {
  A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'],
  B: ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'],
  C: ['xxx', 'x..', 'x..', 'x..', 'xxx'],
  D: ['xx.', 'x.x', 'x.x', 'x.x', 'xx.'],
  E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'],
  F: ['xxx', 'x..', 'xx.', 'x..', 'x..'],
  G: ['xxx', 'x..', 'x.x', 'x.x', 'xxx'],
  K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'],
  P: ['xx.', 'x.x', 'xx.', 'x..', 'x..'],
  V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'],
  W: ['x.x', 'x.x', 'xxx', 'xxx', 'x.x'],
  H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  I: ['xxx', '.x.', '.x.', '.x.', 'xxx'],
  L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
  M: ['x.x', 'xxx', 'xxx', 'x.x', 'x.x'],
  N: ['xx.', 'x.x', 'x.x', 'x.x', 'x.x'],
  O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  R: ['xx.', 'x.x', 'xx.', 'x.x', 'x.x'],
  S: ['xxx', 'x..', 'xxx', '..x', 'xxx'],
  T: ['xxx', '.x.', '.x.', '.x.', '.x.'],
  U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'],
  X: ['x.x', 'x.x', '.x.', 'x.x', 'x.x'],
  '-': ['...', '...', 'xxx', '...', '...'],
  '0': ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  '1': ['.x.', 'xx.', '.x.', '.x.', 'xxx'],
  '2': ['xx.', '..x', '.x.', 'x..', 'xxx'],
  '3': ['xx.', '..x', '.x.', '..x', 'xx.'],
  '4': ['x.x', 'x.x', 'xxx', '..x', '..x'],
  '5': ['xxx', 'x..', 'xx.', '..x', 'xx.'],
  '7': ['xxx', '..x', '.x.', '.x.', '.x.'],
  '9': ['xxx', 'x.x', 'xxx', '..x', 'xx.'],
};

/** Hand-authored glyph grids, checked by the tests (all rows the same length). */
export const STENCIL_GLYPHS: readonly Grid[] = Object.values(FONT).map((rows) => ({
  rows,
  key: { x: OUTLINE },
}));

export function stencil(box: Box, s: string, x: number, y: number, c: number): void {
  for (const ch of s) {
    const g = FONT[ch];
    if (g) stamp(box.b, { rows: g, key: { x: c } }, x, y);
    x += 4;
  }
}

/** A stencilled wall sign plate (a type code), olive on steel. */
export function wallSign(box: Box, s: string, x: number, y: number): void {
  const w = s.length * 4 + 3;
  plate(box, x, y, w, 9, OLIVE, 3);
  stencil(box, s, x + 2, y + 2, tn(HULL, 0));
}

/** A ceiling-hung cable loop (dark, sagging) between two texture x positions. */
export function cableSag(
  box: Box,
  x0: number,
  x1: number,
  y: number,
  sag: number,
  c = tn(SUIT, 1),
): void {
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / Math.max(1, x1 - x0);
    const yy = Math.round(y + sag * 4 * t * (1 - t));
    box.b.set(x, yy, c);
    box.b.set(x, yy + 1, OUTLINE);
  }
}

/** A medical cross (green, never red), 5 x 5. */
export function cross(box: Box, x: number, y: number, big = false): void {
  const g = big
    ? ['.ggg.', '.ggg.', 'ggggg', '.ggg.', '.ggg.']
    : ['..g..', '..g..', 'ggggg', '..g..', '..g..'];
  stamp(box.b, { rows: g, key: { g: tn(GREEN, 3) } }, x, y);
}

/** Small wall-mounted status lights. */
export function lights(box: Box, x: number, y: number, cols: readonly number[]): void {
  cols.forEach((c, i) => {
    box.b.set(x + i * 3, y, c);
    box.b.set(x + i * 3 + 1, y, c);
  });
}

/** A short wooden or steel bench along x at depth z (seat only, side view). */
export function bench(
  box: Box,
  x: number,
  w: number,
  z0: number,
  z1: number,
  ramp: Ramp = WOOD,
): void {
  const r = floorBlock(box, x, w, 9, z0, z1, ramp, 2);
  box.b.rect(r.x0 + 1, r.y0 + 3, r.x1 - r.x0 - 1, r.y1 - r.y0 - 2, tn(HULL, 0));
  box.b.vline(r.x0 + 2, r.y0 + 3, r.y1, tn(HULL, 2));
  box.b.vline(r.x1 - 2, r.y0 + 3, r.y1, tn(HULL, 2));
}

/** A table: top and two legs. */
export function table(
  box: Box,
  x: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  top: Ramp = WOOD,
): FaceRect {
  const r = floorBlock(box, x, w, h, z0, z1, top, 2);
  const { b } = box;
  b.rect(r.x0 + 1, r.y0 + 3, r.x1 - r.x0 - 1, r.y1 - r.y0 - 2, tn(HULL, 0));
  b.rect(r.x0 + 2, r.y0 + 3, 2, r.y1 - r.y0 - 2, tn(HULL, 2));
  b.rect(r.x1 - 3, r.y0 + 3, 2, r.y1 - r.y0 - 2, tn(HULL, 2));
  b.hline(r.x0, r.x1, r.y0 + 2, tn(top, 1));
  return r;
}

/** Things on a table top (mugs, a pad, trays), seeded. */
export function tableClutter(box: Box, r: FaceRect, seed: number): void {
  const { b } = box;
  for (let x = r.x0 + 3; x < r.x1 - 3; x += 7) {
    const h = hash(x, seed, 13);
    if (h < 0.35) {
      b.rect(x, r.y0 - 3, 3, 3, tn(AMBER, 1));
      b.hline(x, x + 2, r.y0 - 4, tn(AMBER, 2));
    } else if (h < 0.6) {
      b.rect(x, r.y0 - 1, 5, 1, tn(IVORY, 4));
      b.rect(x + 1, r.y0 - 2, 3, 1, tn(GRASS, 3));
    } else if (h < 0.75) {
      b.rect(x, r.y0 - 2, 5, 2, tn(SCREEN, 2));
      b.hline(x, x + 4, r.y0 - 2, tn(SCREEN, 3));
    }
  }
}
