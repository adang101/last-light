/** Shared room shell and furniture pieces for the colony rooms. Coordinates: x along the room, y up from the cell bottom, z towards the camera (the front plane is z = 0). */
import type { Material } from 'three';
import { Mats } from './mats';
import { Parts } from './parts';
import { ROOM_DEPTH } from './stage';

export const FLOOR = 0.25;
export const CEIL = 2.7;
export const D = ROOM_DEPTH;
/** Top of the floor in world y (furniture stands here). */
export const F = FLOOR;

export interface Ctx {
  P: Parts;
  M: Mats;
  /** Room width in units (4 per cell). */
  W: number;
  /** Cells wide. */
  n: number;
  tier: 1 | 2;
  /** The room's one accent colour (lights, trims, screens). */
  acc: number;
  /** Per-room deterministic counter for small variations. */
  rnd: () => number;
}

export const C = {
  black: 0x1b2027,
  steelDark: 0x3a4350,
  steel: 0x6f7d8e,
  steelLight: 0xa6b2c0,
  white: 0xd8dde2,
  wall: 0x66778c,
  wallT2: 0x7889a2,
  wallDark: 0x465363,
  floor: 0x3e4955,
  ceil: 0x4d5968,
  side: 0x5a697c,
  crate: 0x9a7b4f,
  olive: 0x6f7a52,
  hazard: 0xd2a02a,
  rust: 0xa65a30,
  rock: 0x7b4a35,
  rockDark: 0x4f2f23,
};

export const wallMat = (c: Ctx): Material =>
  c.M.textured('panel', c.tier === 2 ? C.wallT2 : C.wall, 1.0, { rough: 0.6, metal: 0.3 });

/** Room shell: floor, back wall, side walls with thickness, ceiling beam with the accent strip and tier marks. */
export function shell(c: Ctx, back: Material | null = null): void {
  const { P, M, W, n, tier, acc } = c;
  const floorM = M.textured('plate', C.floor, 2, { rough: 0.55, metal: 0.4 });
  P.span(floorM, 0, W, 0, FLOOR, -D, 0);
  P.span(M.solid(C.steelLight, { metal: 0.5, rough: 0.5 }), 0, W, FLOOR - 0.04, FLOOR, -0.0, 0.05);
  P.span(back ?? wallMat(c), 0, W, FLOOR, CEIL, -D - 0.08, -D);
  // Wainscot: a darker lower band with a rail.
  P.span(
    M.textured('panel', C.wallDark, 1.0, { rough: 0.6, metal: 0.3 }),
    0,
    W,
    FLOOR,
    FLOOR + 0.5,
    -D,
    -D + 0.07,
  );
  P.span(M.solid(C.steelLight, { metal: 0.5 }), 0, W, FLOOR + 0.5, FLOOR + 0.56, -D, -D + 0.1);
  for (let i = 1; i < n; i++)
    P.span(
      M.solid(C.steel, { metal: 0.5 }),
      i * 4 - 0.08,
      i * 4 + 0.08,
      FLOOR,
      CEIL,
      -D,
      -D + 0.06,
    );
  const side = M.textured('panel', C.side, 1.0, { rough: 0.55, metal: 0.4 });
  P.span(side, -0.2, 0, 0, 3.3, -D - 0.08, 0);
  P.span(side, W, W + 0.2, 0, 3.3, -D - 0.08, 0);
  P.span(
    M.textured('panel', C.ceil, 1.0, { rough: 0.55, metal: 0.4 }),
    -0.2,
    W + 0.2,
    CEIL,
    3.3,
    -D - 0.08,
    0,
  );
  // Front lip of the beam and the accent strip.
  P.span(M.solid(C.steelLight, { metal: 0.5 }), -0.2, W + 0.2, CEIL, CEIL + 0.06, 0, 0.05);
  P.span(M.glow(acc, 0.8), 0.3, W - 0.3, CEIL + 0.15, CEIL + 0.19, 0, 0.03);
  if (tier === 2) {
    P.span(M.glow(acc, 0.6), 0.3, W - 0.3, CEIL + 0.3, CEIL + 0.34, 0, 0.03);
    P.span(M.solid(C.steelLight, { metal: 0.5 }), -0.2, W + 0.2, 3.24, 3.3, 0, 0.05);
    // Gold-free upgrade stud row on the side walls.
    for (let k = 0; k < 4; k++) {
      P.box(M.solid(C.steelLight, { metal: 0.6 }), -0.1, 0.4 + k * 0.62, 0.02, 0.1, 0.1, 0.05);
      P.box(M.solid(C.steelLight, { metal: 0.6 }), W + 0.1, 0.4 + k * 0.62, 0.02, 0.1, 0.1, 0.05);
    }
  }
  // Tier mark: one (I) or two (II) small bars on the beam, right-hand end.
  const bar = M.glow(0xe6eef6, 2.0);
  for (let k = 0; k < tier; k++)
    P.span(bar, W - 0.62 + k * 0.2, W - 0.52 + k * 0.2, CEIL + 0.28, CEIL + 0.5, 0, 0.04);
}

/** A wall light bar on the back wall. */
export function wallLamp(c: Ctx, x: number, y: number, w = 0.7, color = 0xdce8ff, i = 1.8): void {
  const { P, M } = c;
  P.span(
    M.solid(C.steelDark),
    x - w / 2 - 0.05,
    x + w / 2 + 0.05,
    y - 0.05,
    y + 0.1,
    -D,
    -D + 0.07,
  );
  P.span(M.glow(color, i), x - w / 2, x + w / 2, y, y + 0.05, -D + 0.07, -D + 0.1);
}

/** Console desk with a tilted screen. `col` is the screen colour. */
export function console_(c: Ctx, cx: number, z: number, w: number, col: number, hi = 0.5): void {
  const { P, M } = c;
  P.box(M.solid(C.steelDark, { metal: 0.5 }), cx, F, z, w, 0.5, 0.55);
  P.box(M.solid(C.steel, { metal: 0.5 }), cx, F + 0.5, z + 0.04, w + 0.06, 0.07, 0.62, {
    rx: -0.18,
  });
  P.box(M.solid(C.black), cx, F + 0.62, z - 0.2, w * 0.82, 0.4 + hi * 0.2, 0.05, { rx: -0.22 });
  P.box(M.glow(col, 1.5), cx, F + 0.66, z - 0.17, w * 0.72, 0.3 + hi * 0.2, 0.03, { rx: -0.22 });
  // Little button strip.
  for (let k = 0; k < 3; k++)
    P.box(
      M.glow([0x5fe08a, 0xffb347, 0xff6f6f][k] as number, 1.6),
      cx - w * 0.28 + k * 0.14,
      F + 0.56,
      z + 0.12,
      0.07,
      0.03,
      0.05,
      { rx: -0.18 },
    );
}

export function chair(c: Ctx, cx: number, z: number, col = 0x2f3640): void {
  const { P, M } = c;
  P.tube(M.solid(C.steelDark, { metal: 0.5 }), cx, F, z, 0.05, 0.3, 6);
  P.box(M.solid(col), cx, F + 0.3, z, 0.32, 0.07, 0.3);
  P.box(M.solid(col), cx, F + 0.37, z - 0.14, 0.32, 0.34, 0.06);
}

export function locker(c: Ctx, cx: number, z: number, w = 0.42, h = 1.25, col = 0x56687c): void {
  const { P, M } = c;
  P.box(M.solid(col, { metal: 0.5, rough: 0.55 }), cx, F, z, w, h, 0.42);
  for (let k = 0; k < 3; k++)
    P.box(M.solid(C.black), cx, F + h - 0.2 - k * 0.05, z + 0.215, w * 0.6, 0.02, 0.01);
  P.box(
    M.solid(C.steelLight, { metal: 0.6 }),
    cx + w * 0.3,
    F + h * 0.5,
    z + 0.23,
    0.04,
    0.16,
    0.04,
  );
}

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
  P.box(M.textured('weave', col, 0.5, { rough: 0.85 }), cx, y0, z, s, s * 0.8, s, { ry });
  P.box(M.solid(0x2e3238), cx, y0 + s * 0.8 - 0.02, z, s * 0.16, 0.05, s * 1.02, { ry });
  P.box(M.solid(0x2e3238), cx, y0 + s * 0.4, z, s * 1.02, s * 0.14, s * 0.16, { ry });
}

export function barrel(c: Ctx, cx: number, y0: number, z: number, col = 0x5d6b78): void {
  const { P, M } = c;
  P.tube(M.solid(col, { metal: 0.5, rough: 0.5 }), cx, y0, z, 0.2, 0.52, 9);
  P.tube(M.solid(C.steelDark, { metal: 0.5 }), cx, y0 + 0.12, z, 0.215, 0.04, 9);
  P.tube(M.solid(C.steelDark, { metal: 0.5 }), cx, y0 + 0.38, z, 0.215, 0.04, 9);
}

/** Horizontal pipe run along the back wall with flanges. */
export function pipeRun(
  c: Ctx,
  x0: number,
  x1: number,
  y: number,
  r = 0.07,
  col = 0x6f8294,
  z = -D + 0.18,
): void {
  const { P, M } = c;
  const m = M.solid(col, { metal: 0.6, rough: 0.45 });
  P.pipeX(m, (x0 + x1) / 2, y, z, r, x1 - x0, 8);
  const flange = M.solid(C.steelDark, { metal: 0.6 });
  for (let x = x0 + 0.4; x < x1 - 0.2; x += 1.1) P.pipeX(flange, x, y, z, r * 1.35, 0.1, 8);
}

/** Hanging pendant lamp: a short cord, a shade and a glow disc. */
export function pendant(c: Ctx, cx: number, z: number, y = 2.15, col = 0xffd9a0, i = 2.4): void {
  const { P, M } = c;
  P.tube(M.solid(C.black), cx, y + 0.18, z, 0.012, 0.37, 4);
  P.tube(M.solid(C.steelDark, { metal: 0.5 }), cx, y + 0.06, z, 0.2, 0.12, 8, 0.07);
  P.tube(M.glow(col, i), cx, y + 0.02, z, 0.16, 0.05, 8);
}
