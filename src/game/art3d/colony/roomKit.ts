/**
 * Shared room shell and fixture pieces for the rooms aboard the *Ember*. Coordinates are model units (40 px
 * each): x along the room from the texture's left edge, y up from the cell bottom, z towards the camera (the
 * front plane is z = 0, the back wall z = -D). Inside the texture the module is inset INSET from each end;
 * the inset strips show the hull frame's bulkhead with half a pressure door each.
 */
import { CylinderGeometry, ExtrudeGeometry, Shape, type Material } from 'three';
import type { Tier } from '../../../shared/colony/types';
import { BAY_INSET, CELL_H, CELL_W, ROOM_PAD_TOP } from '../../colony/art';
import { Mats } from './mats';
import { Parts } from './parts';
import { ROOM_DEPTH, U } from './stage';

export const CWU = CELL_W / U; // 4.4
export const INSET = BAY_INSET / U; // 0.3
/** Height of the whole texture (cell plus the strip above it). */
export const TOPY = (CELL_H + ROOM_PAD_TOP) / U; // 3.7
export const FLOOR = 0.2;
export const POST = 0.3;
export const BEAM = 0.62;
/** Inside ceiling (the underside of the top beam). */
export const CEIL = TOPY - BEAM;
export const D = ROOM_DEPTH;
/** Top of the floor in world y (fixtures stand here). */
export const F = FLOOR;
/** Fixtures keep behind this z so the floor band in front stays clear for the colonists. */
export const ZF = -1.85;
/** The plain sign-plate zone on the top beam (140 x 22 px, centred), kept free of lights and details. */
export const SIGN_HALF_W = 1.8;

export interface Slot {
  a: number;
  b: number;
  mid: number;
  w: number;
}

export interface Ctx {
  P: Parts;
  M: Mats;
  /** Texture width in units (4.4 per cell). */
  W: number;
  /** Cells wide. */
  n: number;
  tier: Tier;
  /** The family colour of the light strip. */
  acc: number;
  /** The room's main light colour. */
  lamp: number;
  /** Interior start and end (inside the frame posts). */
  x0: number;
  x1: number;
  /** One fixture slot per cell. */
  slots: Slot[];
  rnd: () => number;
  /** The Bridge sits in the hull ring: a heavier armoured module. */
  heavy: boolean;
  /** Overhead spot lights (cones of light onto the floor and the hero piece). */
  spots: Spot[];
}

export interface Spot {
  pos: [number, number, number];
  target: [number, number, number];
  color: number;
  intensity: number;
  angle?: number;
}

export const C = {
  black: 0x1a1e23,
  gun: 0x4b535c,
  gunDark: 0x2e343b,
  gunLight: 0x808b96,
  steel: 0x8b96a1,
  olive: 0x5d6746,
  oliveDark: 0x434b33,
  oliveLight: 0x7a8559,
  concrete: 0x8d8f8a,
  wall: 0x646c72,
  wallDark: 0x484e54,
  floor: 0x3c4249,
  hazard: 0xb98f2c,
  rust: 0x7d4c30,
  crate: 0x8a7048,
  bulkhead: 0x4e5660,
};

export function makeCtx(
  P: Parts,
  M: Mats,
  n: number,
  tier: Tier,
  acc: number,
  lamp: number,
  rnd: () => number,
  heavy = false,
): Ctx {
  const W = n * CWU;
  const x0 = INSET + POST;
  const x1 = W - INSET - POST;
  const slots: Slot[] = [];
  for (let i = 0; i < n; i++) {
    const a = x0 + (i * (x1 - x0)) / n;
    const b = x0 + ((i + 1) * (x1 - x0)) / n;
    slots.push({ a, b, mid: (a + b) / 2, w: b - a });
  }
  return { P, M, W, n, tier, acc, lamp, x0, x1, slots, rnd, heavy, spots: [] };
}

/** A flat extruded outline (x, y) with optional hole, front face at z = zFront. */
function plateGeo(
  pts: [number, number][],
  hole: [number, number][] | null,
  depth: number,
): ExtrudeGeometry {
  const s = new Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  if (hole) {
    const h = new Shape();
    hole.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y)));
    h.closePath();
    s.holes.push(h);
  }
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

const steel = (M: Mats, color: number, tile = 2, o: { rough?: number; metal?: number } = {}) =>
  M.textured('steel', color, tile, { rough: o.rough ?? 0.6, metal: o.metal ?? 0.45 });
export { steel };

/** Rivets / bolts: a row of small round heads. */
export function bolts(
  c: Ctx,
  x: number,
  y0: number,
  y1: number,
  z: number,
  step = 0.34,
  r = 0.032,
): void {
  const m = c.M.solid(C.gunLight, { metal: 0.6, rough: 0.5 });
  for (let y = y0; y <= y1 + 0.001; y += step) c.P.tube(m, x, y, z, r, 0.03, 6);
}

/** A half bulkhead door set in the inset strip (the neighbouring room draws the other half). */
function doorHalf(c: Ctx, left: boolean): void {
  const { P, M, W } = c;
  const sx = left ? 0 : W - INSET; // strip start
  const edge = left ? 0 : W; // the seam between the two leaves
  const dir = left ? 1 : -1;
  const leaf = steel(M, C.gun, 1.5, { metal: 0.55 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  const lx0 = Math.min(edge + dir * 0.025, edge + dir * (INSET - 0.02));
  const lx1 = Math.max(edge + dir * 0.025, edge + dir * (INSET - 0.02));
  // Leaf, frame header and ribs.
  P.span(leaf, lx0, lx1, F - 0.1, 2.15, 0.0, 0.07, 0.01);
  P.span(
    M.textured('hazard', C.hazard, 0.4, { rough: 0.7 }),
    sx + 0.01,
    sx + INSET - 0.01,
    2.15,
    2.3,
    0.0,
    0.09,
    0.01,
  );
  P.span(dark, sx, sx + INSET, 2.3, 2.42, 0.0, 0.1, 0.01);
  for (const y of [0.55, 1.05, 1.55]) P.span(dark, lx0, lx1, y, y + 0.05, 0.07, 0.09, 0.005);
  // Seam shadow and a small amber lock light.
  P.span(M.solid(C.black), edge - 0.012, edge + 0.012, F - 0.1, 2.2, 0.0, 0.1, 0.002);
  P.box(M.glow(0xd89a3a, 1.6), edge + dir * 0.17, 1.28, 0.1, 0.04, 0.06, 0.02, { r: 0.004 });
  P.box(M.solid(C.steel, { metal: 0.7 }), edge + dir * 0.2, 0.95, 0.1, 0.03, 0.22, 0.04, {
    r: 0.004,
  });
}

/** The hull frame in the bay inset: a bulkhead plate, the pressure-door header with conduit above it, the door half. */
function insetStrip(c: Ctx, left: boolean): void {
  const { P, M, W } = c;
  const x0 = left ? 0 : W - INSET;
  P.span(steel(M, C.bulkhead, 1.1, { metal: 0.55 }), x0, x0 + INSET, 0, CELL_H / U, -0.2, -0.02, 0);
  const bolt = M.solid(C.gunLight, { metal: 0.6 });
  const xc = x0 + INSET / 2;
  // Above the door: a heavy frame section with a conduit pass-through and a pressure gauge.
  P.span(
    steel(M, 0x3a414a, 1.0, { metal: 0.6 }),
    x0 + 0.01,
    x0 + INSET - 0.01,
    2.45,
    3.4,
    -0.02,
    0.05,
    0,
  );
  const pass = M.solid(0x6a3c26, { rough: 0.6, metal: 0.4 });
  for (const y of [2.75, 3.05])
    P.b.add(pass, new CylinderGeometry(0.03, 0.03, 0.14, 6), {
      p: [xc + (y > 2.9 ? 0.05 : -0.05), y, 0.1],
      r: [Math.PI / 2, 0, 0],
    });
  P.tube(M.solid(0x9aa0a0, { metal: 0.5 }), xc, 2.52, 0.05, 0.06, 0.03, 10);
  P.tube(bolt, xc, 3.25, 0.05, 0.035, 0.04, 6);
  doorHalf(c, left);
}

/** The module: chamfered frame, back and side walls, floor, ceiling, light strip, wear and tier kit. */
export function shell(c: Ctx, back: Material | null = null): void {
  const { P, M, W, n, tier, acc } = c;
  const bx0 = INSET;
  const bx1 = W - INSET;
  const ch = 0.36;
  // Bay: bulkhead strips with the pressure-door halves.
  insetStrip(c, true);
  insetStrip(c, false);

  // The frame (a ring with chamfered top corners), olive-grey steel.
  const frameM = steel(M, 0x566048, 2, { rough: 0.6, metal: 0.45 });
  const outer: [number, number][] = [
    [bx0, 0],
    [bx1, 0],
    [bx1, TOPY - ch],
    [bx1 - ch, TOPY],
    [bx0 + ch, TOPY],
    [bx0, TOPY - ch],
  ];
  const ch2 = 0.2;
  const ix0 = bx0 + POST;
  const ix1 = bx1 - POST;
  const hole: [number, number][] = [
    [ix0, F],
    [ix1, F],
    [ix1, CEIL - ch2],
    [ix1 - ch2, CEIL],
    [ix0 + ch2, CEIL],
    [ix0, CEIL - ch2],
  ];
  P.b.add(frameM, plateGeo(outer, hole, 0.5), { p: [0, 0, -0.38] });
  // Gunmetal edge trim round the opening and the outer border.
  const trim = steel(M, C.gun, 1.5, { metal: 0.6 });
  const tz = 0.12;
  P.span(trim, ix0 - 0.05, ix0, F, CEIL - ch2, 0.1, tz, 0.004);
  P.span(trim, ix1, ix1 + 0.05, F, CEIL - ch2, 0.1, tz, 0.004);
  P.span(trim, ix0 + ch2, ix1 - ch2, CEIL - 0.04, CEIL + 0.01, 0.1, tz + 0.01, 0.004);
  for (const s of [-1, 1]) {
    const cx = s < 0 ? ix0 + ch2 / 2 : ix1 - ch2 / 2;
    P.box(trim, cx, CEIL - ch2 / 2 - 0.02, 0.11, ch2 * 1.45, 0.05, 0.03, {
      rz: s < 0 ? -Math.PI / 4 : Math.PI / 4,
      r: 0.004,
    });
    const ox = s < 0 ? bx0 + ch / 2 : bx1 - ch / 2;
    P.box(trim, ox, TOPY - ch / 2, 0.11, ch * 1.4, 0.06, 0.03, {
      rz: s < 0 ? Math.PI / 4 : -Math.PI / 4,
      r: 0.004,
    });
  }
  // Post plates (olive) with panel lines and bolts; bottom hazard marks.
  const plateM = steel(M, C.olive, 1.2, { rough: 0.6, metal: 0.4 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  for (const lx of [bx0 + 0.035, ix1 + 0.035]) {
    P.span(plateM, lx, lx + POST - 0.07, 0.55, 2.55, 0.1, 0.14, 0.006);
    for (const y of [1.05, 1.55, 2.05])
      P.span(dark, lx, lx + POST - 0.07, y, y + 0.03, 0.14, 0.15, 0.002);
    bolts(c, lx + 0.045, 0.62, 2.5, 0.15, 0.42);
    bolts(c, lx + POST - 0.11, 0.62, 2.5, 0.15, 0.42);
    P.span(
      M.textured('hazard', C.hazard, 0.35, { rough: 0.8 }),
      lx,
      lx + POST - 0.07,
      F,
      0.5,
      0.1,
      0.13,
      0.003,
    );
  }
  // Beam rivets and panel joints, outside the sign-plate zone.
  const mid = W / 2;
  for (const s of [-1, 1]) {
    const a = mid + s * SIGN_HALF_W;
    const e = s < 0 ? bx0 + ch + 0.12 : bx1 - ch - 0.12;
    const lo = Math.min(a, e);
    const hi = Math.max(a, e);
    if (hi - lo > 0.5) {
      for (let x = lo + 0.12; x < hi - 0.05; x += 0.38)
        P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, TOPY - 0.12, 0.12, 0.03, 0.03, 6);
      P.span(dark, lo + 0.04, lo + 0.07, CEIL + 0.05, TOPY - 0.2, 0.1, 0.12, 0.002);
    }
  }
  // Light strip: a housing under the beam with a thin muted strip in the family colour.
  P.span(dark, ix0, ix1, CEIL - 0.2, CEIL, -0.4, 0.04, 0.01);
  P.span(M.glow(acc, 0.65), ix0 + 0.1, ix1 - 0.1, CEIL - 0.14, CEIL - 0.09, 0.04, 0.06, 0.002);

  // Interior: back wall, wainscot, left wall, floor, ceiling.
  const wall = back ?? M.textured('panel', C.wall, 2.2, { rough: 0.65, metal: 0.35 });
  P.span(wall, ix0, ix1 + 0.001, F, CEIL + 0.05, -D - 0.08, -D, 0);
  P.span(
    steel(M, C.wallDark, 1.4, { rough: 0.7, metal: 0.4 }),
    ix0,
    ix1,
    F,
    F + 0.72,
    -D,
    -D + 0.07,
    0,
  );
  P.span(M.solid(C.gunLight, { metal: 0.5 }), ix0, ix1, F + 0.72, F + 0.78, -D, -D + 0.1, 0.004);
  const side = steel(M, C.wallDark, 1.6, { rough: 0.7, metal: 0.4 });
  P.span(side, ix0 - 0.02, ix0, F, CEIL, -D, 0.1, 0);
  P.span(side, ix1, ix1 + 0.02, F, CEIL, -D, 0.1, 0);
  // Panel joints on the back wall every ~1.4 units.
  const joints = Math.floor((ix1 - ix0) / 1.45);
  for (let k = 1; k <= joints; k++) {
    const x = ix0 + (k * (ix1 - ix0)) / (joints + 1);
    P.span(M.solid(0x353b36), x - 0.015, x + 0.015, F + 0.78, CEIL, -D, -D + 0.03, 0);
  }
  const floorM = M.textured('plate', C.floor, 2, { rough: 0.55, metal: 0.4 });
  P.span(floorM, ix0, ix1, 0, F, -D, 0.1, 0);
  P.span(steel(M, C.gunDark, 1.5), bx0, bx1, 0, 0.12, 0.0, 0.14, 0.004);
  P.span(floorM, bx0, bx1, 0, F - 0.02, -D - 0.2, 0.1, 0);
  // Ceiling slab (shades the interior; the beam hides its edge).
  P.span(steel(M, C.gunDark, 2), bx0, bx1, CEIL, TOPY, -D - 0.1, 0.0, 0);
  gantry(c);
  floorMarks(c);
  if (c.heavy) armourExterior(c);
  // Tier 2: bolted armour plates over the posts, extra lamps and a second strip lower on the posts.
  if (tier >= 2) {
    const arm = steel(M, C.oliveDark, 1.2, { rough: 0.6, metal: 0.5 });
    for (const lx of [bx0 - 0.0, bx1 - POST]) {
      P.span(arm, lx + 0.01, lx + POST - 0.01, 2.6, 3.05, 0.12, 0.2, 0.01);
      bolts(c, lx + 0.07, 2.68, 2.98, 0.21, 0.28, 0.028);
      bolts(c, lx + POST - 0.07, 2.68, 2.98, 0.21, 0.28, 0.028);
    }
    P.span(arm, ix0, ix1, F, F + 0.5, -D + 0.07, -D + 0.14, 0.01);
    for (let x = ix0 + 0.25; x < ix1 - 0.2; x += 0.55)
      P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, F + 0.25, -D + 0.15, 0.03, 0.03, 6);
    P.span(M.glow(acc, 0.7), ix0 + 0.1, ix1 - 0.1, F + 0.58, F + 0.61, -D + 0.1, -D + 0.12, 0.002);
  }
  if (tier >= 3) refitShell(c);
  void n;
}

// --- tier 3: the Precursor refit (M4a) -----------------------------------------------------------------------
/**
 * Tier 3 is bought with Precursor salvage, so every tier 3 room shows salvaged Aegis alloy worked into the human
 * module: smooth pearl plates with a faint teal seam (the one place a room carries the Aegis's colours, kept
 * thin and dim), plus three pale tier pips on each post's armour plate so the tier reads without colour.
 */
export const PEARL = 0xc9bfd8;
export const SEAM = 0x2fe0cc;

/** Pearlescent salvaged alloy: pale violet-silver, smooth and a little reflective. */
export const pearl = (M: Mats) => M.solid(PEARL, { metal: 0.45, rough: 0.22, env: 1.0 });
/** The thin teal light of an Aegis seam. */
export const seam = (M: Mats, i = 1.4) => M.glow(SEAM, i);

/** A salvaged pearl plate on the back wall with a teal seam along it (x0..x1, y0..y1). */
export function pearlPlate(c: Ctx, x0: number, x1: number, y0: number, y1: number, z = -D): void {
  const { P, M } = c;
  P.span(pearl(M), x0, x1, y0, y1, z, z + 0.05, 0.03);
  P.span(
    seam(M, 1.2),
    x0 + 0.08,
    x1 - 0.08,
    (y0 + y1) / 2 - 0.012,
    (y0 + y1) / 2 + 0.012,
    z + 0.05,
    z + 0.06,
    0,
  );
}

/** A pearl shard: a curved, smooth fragment of an Aegis shell (a squashed blob) with a seam across it. */
export function shard(c: Ctx, x: number, y: number, z: number, r: number, seed = 0): void {
  const { P, M } = c;
  P.blob(pearl(M), x, y, z, r, 0.55, 1, seed);
  P.box(seam(M, 1.8), x, y + r * 0.1, z + r * 0.5, r * 1.6, 0.02, 0.02, {
    rz: 0.35 + seed * 0.2,
    r: 0,
  });
}

function refitShell(c: Ctx): void {
  const { P, M, W } = c;
  const bx0 = INSET;
  const bx1 = W - INSET;
  const ix0 = bx0 + POST;
  const ix1 = bx1 - POST;
  // Pearl inlay down each post with its seam, under the tier 2 armour plate.
  for (const lx of [bx0, bx1 - POST]) {
    P.span(
      M.solid(0x8a8399, { metal: 0.5, rough: 0.3 }),
      lx + 0.1,
      lx + POST - 0.1,
      0.6,
      2.5,
      0.15,
      0.17,
      0.01,
    );
    P.span(seam(M, 0.55), lx + POST / 2 - 0.01, lx + POST / 2 + 0.01, 0.9, 2.2, 0.17, 0.18, 0);
    // Three tier pips on the armour plate.
    for (let k = 0; k < 3; k++)
      P.span(
        M.solid(0xe8e2c8, { rough: 0.6 }),
        lx + 0.07,
        lx + POST - 0.07,
        2.66 + k * 0.11,
        2.71 + k * 0.11,
        0.2,
        0.215,
        0.004,
      );
  }
  // A seam under the light strip and a pearl cornice along the top of the back wall.
  P.span(seam(M, 0.9), ix0 + 0.1, ix1 - 0.1, CEIL - 0.24, CEIL - 0.22, -D + 0.02, -D + 0.04, 0);
  P.span(pearl(M), ix0, ix1, CEIL - 0.08, CEIL, -D, -D + 0.12, 0.01);
}

/** A caged industrial lamp on the wall (or ceiling): housing, glowing disc and a wire cage. */
export function cageLamp(c: Ctx, x: number, y: number, z: number, col = c.lamp, i = 2.2): void {
  const { P, M } = c;
  P.span(
    M.solid(C.gunDark, { metal: 0.5 }),
    x - 0.17,
    x + 0.17,
    y - 0.1,
    y + 0.1,
    z,
    z + 0.08,
    0.01,
  );
  P.span(M.glow(col, i), x - 0.12, x + 0.12, y - 0.06, y + 0.06, z + 0.08, z + 0.1, 0.005);
  const wire = M.solid(C.black, { metal: 0.6 });
  for (const dx of [-0.1, 0, 0.1])
    P.span(wire, x + dx - 0.008, x + dx + 0.008, y - 0.08, y + 0.08, z + 0.1, z + 0.12, 0);
}

/** Hanging lamp: cord, conical shield and a glow. */
export function pendant(c: Ctx, cx: number, z: number, y = 2.5, col = c.lamp, i = 2.4): void {
  const { P, M } = c;
  P.tube(M.solid(C.black), cx, y + 0.2, z, 0.012, CEIL - y - 0.2, 4);
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), cx, y + 0.07, z, 0.22, 0.14, 8, 0.07);
  P.tube(M.glow(col, i), cx, y + 0.03, z, 0.17, 0.05, 8);
}

/** Worn steel locker: dented door, vents, hasp. */
export function locker(c: Ctx, cx: number, z: number, w = 0.42, h = 1.3, col = 0x4f5f58): void {
  const { P, M } = c;
  P.box(steel(M, col, 1.2, { rough: 0.6, metal: 0.5 }), cx, F, z, w, h, 0.42, { r: 0.01 });
  P.box(M.solid(C.black), cx, F + h - 0.22, z + 0.215, w * 0.6, 0.03, 0.01, { r: 0 });
  P.box(M.solid(C.black), cx, F + h - 0.3, z + 0.215, w * 0.6, 0.03, 0.01, { r: 0 });
  P.box(
    M.solid(C.gunLight, { metal: 0.6 }),
    cx + w * 0.3,
    F + h * 0.5,
    z + 0.225,
    0.04,
    0.14,
    0.03,
    { r: 0.004 },
  );
  P.box(M.solid(C.rust, { rough: 0.9 }), cx - w * 0.2, F + 0.02, z + 0.215, w * 0.25, 0.28, 0.008, {
    r: 0,
  });
}

/** Ruggedised console: a steel desk with a recessed screen. */
export function console_(c: Ctx, cx: number, z: number, w: number, col: number, hi = 0.5): void {
  const { P, M } = c;
  P.box(steel(M, C.gunDark, 1.2, { metal: 0.5 }), cx, F, z, w, 0.56, 0.5, { r: 0.01 });
  P.box(steel(M, C.gun, 1.2, { metal: 0.5 }), cx, F + 0.56, z + 0.03, w + 0.06, 0.07, 0.58, {
    rx: -0.16,
    r: 0.01,
  });
  P.box(M.solid(C.black), cx, F + 0.62, z - 0.18, w * 0.86, 0.42 + hi * 0.2, 0.06, {
    rx: -0.22,
    r: 0.01,
  });
  P.box(M.glow(col, 1.5), cx, F + 0.66, z - 0.15, w * 0.76, 0.32 + hi * 0.2, 0.03, {
    rx: -0.22,
    r: 0.004,
  });
  for (let k = 0; k < 3; k++)
    P.box(
      M.glow([0x6fb87a, 0xd89a3a, 0xc25a4a][k] as number, 1.3),
      cx - w * 0.28 + k * 0.13,
      F + 0.62,
      z + 0.14,
      0.06,
      0.03,
      0.04,
      { rx: -0.16, r: 0.003 },
    );
}

export function stool(c: Ctx, cx: number, z: number, col = 0x3b4148): void {
  const { P, M } = c;
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), cx, F, z, 0.05, 0.34, 6);
  P.tube(M.solid(col), cx, F + 0.34, z, 0.17, 0.07, 8);
}

/** A wooden pallet. */
export function pallet(c: Ctx, cx: number, z: number, w = 1.0, d = 0.8): void {
  const { P, M } = c;
  const wood = M.textured('weave', 0x7a6446, 0.5, { rough: 0.95 });
  P.span(wood, cx - w / 2, cx + w / 2, F, F + 0.05, z - d / 2, z + d / 2, 0.004);
  for (const dz of [-d / 2 + 0.06, 0, d / 2 - 0.06])
    P.span(wood, cx - w / 2, cx + w / 2, F + 0.05, F + 0.12, z + dz - 0.05, z + dz + 0.05, 0.004);
}

/** Cargo crate (olive, tan or grey), strapped, with a stencil bar. */
export function crate(
  c: Ctx,
  cx: number,
  y0: number,
  z: number,
  s: number,
  col = C.crate,
  ry = 0,
): void {
  const { P, M } = c;
  P.box(M.textured('weave', col, 0.5, { rough: 0.85 }), cx, y0, z, s, s * 0.78, s * 0.9, {
    ry,
    r: 0.008,
  });
  P.box(M.solid(0x2a2e33, { metal: 0.4 }), cx, y0 + s * 0.78 - 0.02, z, s * 0.14, 0.04, s * 0.92, {
    ry,
    r: 0.004,
  });
  P.box(M.solid(0x2a2e33, { metal: 0.4 }), cx, y0 + s * 0.39, z, s * 1.02, s * 0.1, s * 0.12, {
    ry,
    r: 0.004,
  });
  P.box(
    M.solid(0xcfc7a8, { rough: 0.8 }),
    cx - s * 0.22,
    y0 + s * 0.5,
    z + s * 0.46,
    s * 0.26,
    0.03,
    0.01,
    { ry, r: 0 },
  );
}

export function barrel(c: Ctx, cx: number, y0: number, z: number, col = 0x56635a): void {
  const { P, M } = c;
  P.tube(steel(M, col, 1.2, { rough: 0.55, metal: 0.5 }), cx, y0, z, 0.2, 0.58, 10);
  for (const y of [0.1, 0.46])
    P.tube(M.solid(C.gunDark, { metal: 0.5 }), cx, y0 + y, z, 0.21, 0.04, 10);
  P.tube(M.solid(C.hazard, { rough: 0.7 }), cx, y0 + 0.27, z, 0.205, 0.05, 10);
}

/** Pipe run along the back wall with flanges. */
export function pipeRun(
  c: Ctx,
  x0: number,
  x1: number,
  y: number,
  r = 0.07,
  col = 0x6c7a80,
  z = -D + 0.18,
): void {
  const { P, M } = c;
  P.pipeX(M.solid(col, { metal: 0.6, rough: 0.5 }), (x0 + x1) / 2, y, z, r, x1 - x0, 8);
  const flange = M.solid(C.gunDark, { metal: 0.6 });
  for (let x = x0 + 0.4; x < x1 - 0.2; x += 1.1) P.pipeX(flange, x, y, z, r * 1.35, 0.1, 8);
}

/** A cable bundle drooping along the back wall. */
export function cables(c: Ctx, x0: number, x1: number, y: number): void {
  const { P, M } = c;
  P.span(M.solid(C.gunDark, { metal: 0.5 }), x0, x1, y, y + 0.04, -D + 0.05, -D + 0.22, 0.004);
  for (let k = 0; k < 3; k++)
    P.pipeX(
      M.solid([0x20262c, 0x7d4c30, 0x2a3a4a][k] as number),
      (x0 + x1) / 2,
      y + 0.06 + k * 0.025,
      -D + 0.14,
      0.018,
      x1 - x0,
      5,
    );
}

/** A back-wall stencil / sign board with a few bars. */
export function board(c: Ctx, x: number, y: number, w: number, h: number, glowCol?: number): void {
  const { P, M } = c;
  P.span(M.solid(C.gunDark, { metal: 0.4 }), x - w / 2, x + w / 2, y, y + h, -D, -D + 0.06, 0.005);
  P.span(
    glowCol ? M.glow(glowCol, 0.9) : M.solid(0x8d9486, { rough: 0.8 }),
    x - w / 2 + 0.05,
    x + w / 2 - 0.05,
    y + 0.05,
    y + h - 0.05,
    -D + 0.06,
    -D + 0.075,
    0.002,
  );
}

/** Soft cone of light from a ceiling fixture down onto the floor, plus a real spot light. */
export function keyLight(
  c: Ctx,
  x: number,
  z: number,
  o: {
    color?: number;
    intensity?: number;
    r?: number;
    y?: number;
    aim?: [number, number, number];
  } = {},
): void {
  const { P, M } = c;
  const col = o.color ?? c.lamp;
  const r = o.r ?? 1.1;
  const y = o.y ?? 2.55;
  P.tube(M.solid(C.black), x, y + 0.2, z, 0.012, CEIL - y - 0.2, 4);
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), x, y + 0.04, z, 0.24, 0.16, 10, 0.08);
  P.tube(M.glow(col, 2.6), x, y, z, 0.2, 0.05, 10);
  P.cone(M.beam(col, 0.028), x, F, z, r, y - F, 20);
  P.cone(M.beam(col, 0.022), x, F, z, r * 0.55, y - F, 16);
  c.spots.push({
    pos: [x, y - 0.1, z],
    target: o.aim ?? [x, F, z - 0.2],
    color: col,
    intensity: o.intensity ?? 28,
    angle: Math.atan2(r, y - F),
  });
}

/** Ceiling gantry hanging under the beam: rail with a hoist, duct, pipes and a cable bundle. */
function gantry(c: Ctx): void {
  const { P, M, x0, x1 } = c;
  const rail = steel(M, C.gun, 1.5, { metal: 0.65 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  const y = CEIL - 0.36;
  P.span(rail, x0, x1, y, y + 0.05, -0.62, -0.38, 0.003);
  P.span(rail, x0, x1, y - 0.2, y - 0.15, -0.62, -0.38, 0.003);
  P.span(dark, x0, x1, y - 0.15, y, -0.52, -0.48, 0);
  for (let x = x0 + 0.5; x < x1 - 0.2; x += 1.5)
    P.span(dark, x - 0.02, x + 0.02, y + 0.05, CEIL, -0.52, -0.48, 0);
  // Duct with straps, two pipes and cables.
  P.span(
    steel(M, 0x6e777f, 2, { metal: 0.5 }),
    x0 + 0.15,
    x1 - 0.15,
    CEIL - 0.34,
    CEIL - 0.14,
    -0.3,
    -0.05,
    0.01,
  );
  for (let x = x0 + 0.7; x < x1 - 0.3; x += 1.9)
    P.span(dark, x - 0.04, x + 0.04, CEIL - 0.36, CEIL - 0.12, -0.32, -0.03, 0);
  P.pipeX(
    M.solid(0x8a7a60, { metal: 0.6, rough: 0.5 }),
    (x0 + x1) / 2,
    CEIL - 0.42,
    -0.28,
    0.045,
    x1 - x0 - 0.3,
    8,
  );
  P.pipeX(
    M.solid(0x6c7a80, { metal: 0.6, rough: 0.5 }),
    (x0 + x1) / 2,
    CEIL - 0.42,
    -0.13,
    0.035,
    x1 - x0 - 0.3,
    8,
  );
  for (let k = 0; k < 3; k++)
    P.pipeX(
      M.solid([0x1a1e22, 0x7a4a30, 0x24303a][k] as number),
      (x0 + x1) / 2,
      CEIL - 0.5 + (k % 2) * 0.03,
      -0.45 + k * 0.05,
      0.022,
      x1 - x0 - 0.8,
      5,
    );
  // A hoist trolley on the rail with a hook.
  const hx = x0 + (x1 - x0) * (0.3 + 0.4 * c.rnd());
  P.box(M.solid(C.hazard, { rough: 0.6 }), hx, y - 0.2, -0.5, 0.34, 0.2, 0.28, { r: 0.01 });
  P.tube(M.solid(0x1c2024), hx, y - 0.62, -0.5, 0.012, 0.42, 4);
  P.box(M.solid(C.hazard), hx, y - 0.72, -0.5, 0.1, 0.1, 0.08, { r: 0 });
}

/** Painted floor lines: a dashed bay line at the edge of the walking band, and hazard corner marks. */
function floorMarks(c: Ctx): void {
  const { P, M, x0, x1 } = c;
  const paint = M.solid(0xa88a30, { rough: 0.9 });
  for (let x = x0 + 0.15; x < x1 - 0.3; x += 0.55)
    P.span(paint, x, x + 0.32, F, F + 0.004, -1.78, -1.72, 0);
  P.span(
    M.textured('hazard', C.hazard, 0.35, { rough: 0.8 }),
    c.x0 - 0.0,
    x1,
    0.0,
    0.07,
    0.1,
    0.13,
    0,
  );
}

/** Heavier armoured module of the Bridge: thick plates, an armoured pressure door at the left end, sensor stubs on the roof. */
function armourExterior(c: Ctx): void {
  const { P, M, W, x0, x1 } = c;
  const arm = steel(M, C.oliveDark, 1.2, { rough: 0.6, metal: 0.5 });
  const lt = steel(M, C.gun, 1.2, { metal: 0.6 });
  // Armoured pressure door across the left post.
  P.span(arm, INSET + 0.02, x0 + 0.34, F, 2.55, 0.14, 0.26, 0.01);
  P.span(
    M.textured('hazard', C.hazard, 0.35, { rough: 0.8 }),
    INSET + 0.02,
    x0 + 0.34,
    2.55,
    2.75,
    0.14,
    0.28,
    0,
  );
  P.span(M.solid(C.black), INSET + 0.31, INSET + 0.34, F, 2.55, 0.26, 0.28, 0);
  P.tube(M.solid(C.steel, { metal: 0.8 }), INSET + 0.2, 1.2, 0.26, 0.09, 0.04, 8);
  for (const y of [0.6, 1.0, 1.7, 2.1])
    P.span(lt, INSET + 0.04, x0 + 0.32, y, y + 0.06, 0.26, 0.29, 0.004);
  P.box(M.glow(0xd89a3a, 2.0), INSET + 0.18, 2.35, 0.3, 0.07, 0.07, 0.03, { r: 0 });
  // Thick plates on the right post and along the beam ends, outside the sign zone.
  P.span(arm, x1 - 0.02, W - INSET - 0.02, 0.45, 3.0, 0.14, 0.27, 0.01);
  bolts(c, x1 + 0.1, 0.6, 2.9, 0.28, 0.4);
  bolts(c, W - INSET - 0.1, 0.6, 2.9, 0.28, 0.4);
  const mid = W / 2;
  for (const [a, b] of [
    [x0 + 0.5, mid - SIGN_HALF_W - 0.1],
    [mid + SIGN_HALF_W + 0.1, x1 - 0.5],
  ] as const)
    if (b - a > 0.4) {
      P.span(arm, a, b, 3.1, 3.4, 0.12, 0.2, 0.01);
      for (let x = a + 0.12; x < b; x += 0.4)
        P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, 3.2, 0.2, 0.03, 0.03, 6);
    }
  // Sensor stubs and a short antenna on the roof beam (inside the top band), outside the sign zone.
  for (const x of [x0 + 0.8, x1 - 1.3]) {
    P.tube(lt, x, 3.4, 0.05, 0.06, 0.12, 8);
    P.tube(M.glow(0xd84a3a, 2.2), x, 3.52, 0.05, 0.035, 0.05, 6);
  }
  P.tube(lt, x1 - 0.6, 3.4, 0.05, 0.02, 0.3, 5);
  P.tube(M.solid(0x8d969c, { metal: 0.6 }), x1 - 0.6, 3.62, 0.05, 0.05, 0.03, 8);
}
