/** The eight colony rooms, tier 1 and 2, any width: one continuous interior each, with one accent colour. */
import { ConeGeometry, CylinderGeometry, type Material } from 'three';
import type { RoomTypeId, Tier } from '../../../shared/colony/types';
import { mulberry32 } from '../kit/noise';
import { Mats } from './mats';
import { Parts } from './parts';
import {
  C,
  CEIL,
  D,
  F,
  barrel,
  chair,
  console_,
  crate,
  locker,
  pendant,
  pipeRun,
  shell,
  wallLamp,
  wallMat,
  type Ctx,
} from './roomKit';

export const ROOM_ACCENT: Record<RoomTypeId, number> = {
  command_bunker: 0x38d0ff,
  quarters: 0xb59cff,
  mess_hall: 0xffa24a,
  reactor: 0x4aa8ff,
  hydroponics: 0x7fe05a,
  mine_shaft: 0xe9b43a,
  lab: 0xf070d0,
  storage_depot: 0xd7c07a,
};

type Builder = (c: Ctx) => void;

// ---------------------------------------------------------------------------------------------
// Command Bunker (3 cells): a holo-table in the middle and consoles along the walls.
// ---------------------------------------------------------------------------------------------
const commandBunker: Builder = (c) => {
  const { P, M, W, tier, acc } = c;
  shell(c);
  const mid = W / 2;
  // Big wall map screen with a frame and a grid of map lines.
  P.span(M.solid(C.steelDark, { metal: 0.5 }), mid - 2.7, mid + 2.7, 1.12, 2.4, -D, -D + 0.08);
  P.span(M.glow(0x2a9ccc, 0.32), mid - 2.55, mid + 2.55, 1.2, 2.32, -D + 0.08, -D + 0.1);
  for (let i = -4; i <= 4; i++)
    P.span(
      M.solid(0x0f2a36),
      mid + i * 0.6 - 0.012,
      mid + i * 0.6 + 0.012,
      1.2,
      2.32,
      -D + 0.1,
      -D + 0.11,
    );
  for (let j = 0; j < 4; j++)
    P.span(
      M.solid(0x0f2a36),
      mid - 2.55,
      mid + 2.55,
      1.2 + j * 0.3 - 0.01,
      1.2 + j * 0.3 + 0.01,
      -D + 0.1,
      -D + 0.11,
    );
  for (const [x, y] of [
    [-1.3, 1.7],
    [0.2, 1.95],
    [1.5, 1.5],
    [-0.4, 1.4],
    [2.0, 2.1],
  ] as const)
    P.span(
      M.glow(0xffe08a, 2.6),
      mid + x - 0.07,
      mid + x + 0.07,
      y - 0.07,
      y + 0.07,
      -D + 0.1,
      -D + 0.12,
    );
  // Holo table.
  const tz = -0.95;
  P.tube(M.solid(C.steelDark, { metal: 0.5 }), mid, F, tz, 0.55, 0.5, 8, 0.4);
  P.box(M.solid(C.steel, { metal: 0.5 }), mid, F + 0.5, tz, 2.1, 0.1, 1.15, { r: 0.03 });
  P.span(M.glow(acc, 2.4), mid - 1.0, mid + 1.0, F + 0.6, F + 0.64, tz + 0.5, tz + 0.54);
  P.box(M.glow(acc, 1.3), mid, F + 0.6, tz, 1.7, 0.03, 0.85);
  // Layered holographic terrain and a hovering marker.
  P.box(M.glow(acc, 2.0), mid - 0.2, F + 0.63, tz, 1.0, 0.1, 0.5);
  P.box(M.glow(0xb5f1ff, 2.6), mid - 0.2, F + 0.73, tz, 0.6, 0.1, 0.3);
  P.cone(M.glow(0xe8fbff, 3.0), mid + 0.4, F + 0.64, tz - 0.05, 0.12, 0.38, 4);
  P.box(M.glow(0xffe08a, 3), mid + 0.4, F + 1.12, tz - 0.05, 0.08, 0.08, 0.08, {
    ry: 0.7,
    rx: 0.7,
  });
  // Console banks left and right with chairs.
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const x = mid + sx * (3.3 + k * 1.2);
      console_(c, x, -1.3, 1.0, k ? 0x7fffe0 : acc, 0.6);
      chair(c, x, -0.55);
    }
    // Server rack at the end of each side.
    const rx = mid + sx * 5.3;
    P.box(M.solid(C.steelDark, { metal: 0.5 }), rx, F, -1.3, 0.55, 1.7, 0.55);
    for (let k = 0; k < 6; k++) {
      P.box(
        M.glow([0x5fe08a, acc, 0xffb347][k % 3] as number, 2.2),
        rx - 0.13 + (k % 2) * 0.26,
        F + 0.3 + Math.floor(k / 2) * 0.4,
        -1.01,
        0.07,
        0.04,
        0.03,
      );
      P.box(M.solid(C.black), rx, F + 0.15 + k * 0.26, -1.01, 0.46, 0.04, 0.02);
    }
  }
  wallLamp(c, mid - 4.2, 2.3, 0.8);
  wallLamp(c, mid + 4.2, 2.3, 0.8);
  pendant(c, mid, -0.95, 2.0, 0xbfeaff, 2.0);
  if (tier === 2) {
    // A second screen row, an emblem plaque, extra consoles up front and a bigger hologram.
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const x = mid + sx * (3.3 + k * 1.2);
        P.span(M.solid(C.steelDark, { metal: 0.5 }), x - 0.45, x + 0.45, 1.5, 2.1, -D, -D + 0.07);
        P.span(
          M.glow(k ? 0x7fffe0 : acc, 1.6),
          x - 0.39,
          x + 0.39,
          1.56,
          2.04,
          -D + 0.07,
          -D + 0.09,
        );
      }
      console_(c, mid + sx * 2.4, -0.3, 0.8, 0xffb347, 0.2);
    }
    P.box(M.glow(acc, 2.4), mid, F + 1.3, tz, 0.2, 0.02, 0.2, { ry: 0.4 });
    P.cone(M.glow(acc, 1.4), mid, F + 0.64, tz, 0.5, 0.66, 4);
    P.box(M.glow(0xe8fbff, 3), mid, F + 1.28, tz, 0.1, 0.12, 0.1, { ry: 0.8, rx: 0.8 });
    pendant(c, mid - 2.6, -0.6, 2.05, 0xbfeaff, 2.2);
    pendant(c, mid + 2.6, -0.6, 2.05, 0xbfeaff, 2.2);
  }
};

// ---------------------------------------------------------------------------------------------
// Quarters: bunks and lockers.
// ---------------------------------------------------------------------------------------------
function bunk(c: Ctx, cx: number, z: number, levels: number, blanket: number): void {
  const { P, M } = c;
  const frame = M.solid(C.steel, { metal: 0.6, rough: 0.5 });
  const w = 1.7;
  const h = 0.62 * levels + 0.15;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) P.box(frame, cx + sx * (w / 2), F, z + sz * 0.35, 0.06, h, 0.06);
  for (let l = 0; l < levels; l++) {
    const y = F + 0.2 + l * 0.62;
    P.box(frame, cx, y, z, w, 0.05, 0.8);
    P.box(M.solid(0xcfd4d8), cx, y + 0.05, z, w - 0.1, 0.1, 0.72);
    P.box(
      M.textured('weave', blanket + (l % 2) * 0x0a0a0a, 0.5, { rough: 0.95 }),
      cx + 0.2,
      y + 0.1,
      z,
      w * 0.66,
      0.06,
      0.76,
    );
    P.box(M.solid(0xe8eaec), cx - w / 2 + 0.25, y + 0.14, z, 0.34, 0.08, 0.4);
  }
  // Ladder at one end.
  for (let k = 0; k < levels * 3; k++)
    P.box(frame, cx + w / 2 + 0.07, F + 0.12 + k * 0.2, z + 0.38, 0.03, 0.03, 0.12);
}

const quarters: Builder = (c) => {
  const { P, M, n, tier, acc } = c;
  shell(c);
  for (let i = 0; i < n; i++) {
    const x0 = i * 4;
    const blankets = [0x4f5d86, 0x6f5f8a, 0x4c7a78];
    bunk(c, x0 + 1.15, -1.1, tier === 2 ? 3 : 2, blankets[i % 3] as number);
    // Lockers against the back wall; one footlocker in front of the bunk.
    for (let k = 0; k < 3; k++)
      locker(
        c,
        x0 + 2.55 + k * 0.47,
        -1.5,
        0.42,
        1.2 + (k === 1 ? 0.15 : 0),
        [0x56687c, 0x4f6176, 0x5f7388][k] as number,
      );
    P.box(M.solid(0x3b4452, { metal: 0.4 }), x0 + 1.1, F, -0.45, 0.8, 0.28, 0.35);
    P.box(M.solid(acc), x0 + 1.1, F + 0.28, -0.45, 0.82, 0.03, 0.37);
    // A small poster and a reading lamp.
    P.span(M.glow(0xc8b8ff, 0.7), x0 + 3.3, x0 + 3.75, 1.7, 2.15, -D + 0.05, -D + 0.07);
    wallLamp(c, x0 + 2.0, 2.1, 0.5, 0xffd9a0, 1.8);
    if (tier === 2) {
      // Curtain rails with soft curtains, a rug and a second lamp: nicer quarters.
      P.box(M.textured('weave', 0x6d5f98, 0.5), x0 + 2.0, F, -0.3, 1.4, 0.03, 0.8, { r: 0.005 });
      P.span(M.textured('weave', 0x7f6fb0, 0.5), x0 + 0.1, x0 + 0.3, F, 2.2, -0.5, -0.45);
      P.span(M.glow(0xffd9a0, 2.4), x0 + 3.4, x0 + 3.8, 2.25, 2.3, -D + 0.07, -D + 0.12);
      P.box(M.glow(acc, 1.6), x0 + 2.0, F + 0.04, -0.3, 1.0, 0.01, 0.1);
    }
  }
};

// ---------------------------------------------------------------------------------------------
// Mess Hall (2 cells): tables and a serving counter.
// ---------------------------------------------------------------------------------------------
function table(c: Ctx, cx: number, z: number, len: number, cloth: number): void {
  const { P, M } = c;
  const leg = M.solid(C.steelDark, { metal: 0.5 });
  P.box(M.solid(0x9a8a74, { rough: 0.7 }), cx, F + 0.5, z, len, 0.06, 0.62);
  P.box(M.solid(cloth), cx, F + 0.56, z, len * 0.84, 0.015, 0.2);
  for (const sx of [-1, 1]) P.box(leg, cx + sx * (len / 2 - 0.12), F, z, 0.07, 0.5, 0.5);
  // Benches front and back.
  for (const sz of [-0.5, 0.5]) {
    P.box(M.solid(0x59687a, { metal: 0.3 }), cx, F + 0.28, z + sz, len, 0.06, 0.22);
    for (const sx of [-1, 1]) P.box(leg, cx + sx * (len / 2 - 0.15), F, z + sz, 0.06, 0.28, 0.16);
  }
  // Trays and mugs.
  for (let k = 0; k < Math.floor(len / 0.6); k++) {
    const x = cx - len / 2 + 0.35 + k * 0.6;
    P.box(M.solid(0xdadfe3), x, F + 0.56, z + 0.15, 0.26, 0.02, 0.18);
    P.tube(M.solid(k % 2 ? 0xe8956a : 0x8fb9a6), x + 0.04, F + 0.58, z + 0.15, 0.04, 0.07, 6);
  }
}

const messHall: Builder = (c) => {
  const { P, M, W, tier, acc } = c;
  shell(c);
  // Serving counter along the back wall (left cell) with a hood and food trays.
  const cw = 3.3;
  P.box(M.solid(0x8d9aa8, { metal: 0.7, rough: 0.4 }), 0.35 + cw / 2, F, -1.4, cw, 0.8, 0.55);
  P.box(
    M.solid(0xcfd6dc, { metal: 0.6, rough: 0.35 }),
    0.35 + cw / 2,
    F + 0.8,
    -1.4,
    cw + 0.08,
    0.06,
    0.62,
  );
  for (let k = 0; k < 4; k++) {
    const x = 0.8 + k * 0.78;
    P.box(M.solid(0x2f3640), x, F + 0.86, -1.4, 0.64, 0.08, 0.42);
    P.box(
      M.solid([0xd6a45e, 0x9cbf63, 0xc7694a, 0xe3d8a0][k] as number, { rough: 0.9 }),
      x,
      F + 0.94,
      -1.4,
      0.56,
      0.06,
      0.34,
    );
  }
  // Counter front: a glass sneeze guard.
  P.box(M.glass(0x9ec8dc, 0.25), 0.35 + cw / 2, F + 0.86, -1.1, cw, 0.3, 0.02);
  // Hood above with a warm light, menu board on the wall.
  P.box(M.solid(0x707e8c, { metal: 0.6 }), 0.35 + cw / 2, 1.75, -1.5, cw + 0.1, 0.5, 0.45, {
    r: 0.03,
  });
  P.span(M.glow(acc, 2.2), 0.6, 0.35 + cw - 0.25, 1.72, 1.77, -1.25, -1.2);
  P.span(M.solid(C.steelDark), W / 2 + 0.2, W / 2 + 1.7, 1.55, 2.3, -D, -D + 0.06);
  for (let k = 0; k < 4; k++)
    P.span(
      M.glow(0xffd9a8, 1.4),
      W / 2 + 0.3,
      W / 2 + 1.1 + (k % 2) * 0.4,
      1.65 + k * 0.15,
      1.7 + k * 0.15,
      -D + 0.06,
      -D + 0.08,
    );
  // Dining tables on the right with pendant lamps.
  table(c, 5.0, -0.55, 2.0, acc);
  table(c, 7.0, -1.25, 1.7, acc);
  pendant(c, 5.0, -0.55, 2.0, 0xffcf9a, 2.6);
  pendant(c, 7.0, -1.2, 2.0, 0xffcf9a, 2.6);
  chair(c, 3.9, -0.5, 0x7a4c3a);
  if (tier === 2) {
    table(c, 3.0, -0.35, 1.7, acc);
    pendant(c, 3.0, -0.35, 2.0, 0xffcf9a, 2.6);
    // Coffee machine, steam pot and a drinks cooler.
    P.box(M.solid(0x2b323b, { metal: 0.5 }), 3.5, F + 0.86, -1.4, 0.4, 0.5, 0.35);
    P.box(M.glow(0xff7a3a, 2.4), 3.5, F + 1.1, -1.21, 0.2, 0.06, 0.02);
    P.tube(M.solid(0xa7b3bf, { metal: 0.7 }), 1.4, F + 0.86, -1.4, 0.2, 0.32, 8);
    P.box(M.solid(0xd7e3ea, { metal: 0.3 }), 7.6, F, -1.7, 0.55, 1.3, 0.3);
    P.box(M.glow(0x9fe8ff, 1.2), 7.6, F + 0.1, -1.54, 0.4, 1.1, 0.02);
    P.span(M.glow(acc, 2.2), 0.3, W - 0.3, CEIL - 0.14, CEIL - 0.1, -D + 0.2, -D + 0.24);
  }
};

// ---------------------------------------------------------------------------------------------
// Reactor: a glowing core and cooling pipes.
// ---------------------------------------------------------------------------------------------
function core(c: Ctx, cx: number, scale: number): void {
  const { P, M, tier, acc } = c;
  const z = -1.0;
  const steel = M.solid(C.steel, { metal: 0.7, rough: 0.4 });
  P.tube(M.solid(C.steelDark, { metal: 0.6 }), cx, F, z, 0.75 * scale, 0.28, 10, 0.62 * scale);
  P.tube(M.glow(acc, 1.8), cx, F + 0.28, z + 0.02, 0.6 * scale, 0.03, 10);
  P.tube(M.glass(0x9ad8ff, 0.3), cx, F + 0.3, z, 0.42 * scale, 1.55 * scale, 10);
  P.tube(M.glow(0xcfeeff, 3.4), cx, F + 0.32, z, 0.16 * scale, 1.5 * scale, 8);
  P.tube(M.glow(acc, 2.0), cx, F + 0.32, z, 0.24 * scale, 1.5 * scale, 8, 0.2 * scale);
  for (const y of [0.55, 1.4]) P.tube(steel, cx, F + y * scale, z, 0.5 * scale, 0.1, 10);
  P.tube(
    M.solid(C.steelDark, { metal: 0.6 }),
    cx,
    F + 1.85 * scale,
    z,
    0.5 * scale,
    0.25,
    10,
    0.3 * scale,
  );
  P.tube(steel, cx, F + 2.0 * scale, z, 0.2 * scale, Math.max(0.1, CEIL - F - 2.0 * scale), 8);
  if (tier === 2) {
    P.tube(M.glow(acc, 3), cx, F + 0.98 * scale, z, 0.52 * scale, 0.05, 12);
    for (const s of [-1, 1])
      P.box(
        M.solid(C.steelDark, { metal: 0.6 }),
        cx + s * 0.78 * scale,
        F,
        z,
        0.18,
        1.1 * scale,
        0.3,
      );
  }
}

const reactor: Builder = (c) => {
  const { P, M, W, n, tier, acc } = c;
  shell(c);
  const mid = W / 2;
  // Cooling pipes along the back wall, radiator fins and gauges.
  pipeRun(c, 0.15, W - 0.15, 1.0, 0.09);
  pipeRun(c, 0.15, W - 0.15, 1.5, 0.06, 0x8a6a4a);
  if (tier === 2) pipeRun(c, 0.15, W - 0.15, 1.95, 0.07, 0x7d90a2);
  core(c, n === 1 ? mid : mid, n === 1 ? 0.9 : 1.1);
  if (n >= 2) {
    // Capacitor banks left and right of the core: boxes with ribbed rings and a status light.
    const banks = n === 2 ? [mid - 2.6, mid + 2.6] : [mid - 4.2, mid - 2.5, mid + 2.5, mid + 4.2];
    banks.forEach((x, k) => {
      const h = 1.2 + (k % 2) * 0.25;
      P.box(M.solid(C.steelDark, { metal: 0.6 }), x, F, -1.2, 0.75, h, 0.7);
      for (let r = 0; r < 4; r++)
        P.pipeX(M.solid(0x8a98a8, { metal: 0.7 }), x, F + 0.2 + r * 0.25, -0.84, 0.07, 0.62, 6);
      P.box(M.glow(acc, 2.2), x, F + h - 0.14, -0.84, 0.5, 0.05, 0.02);
    });
  } else {
    // Radiator fins on one side, a control box on the other.
    for (let k = 0; k < 7; k++)
      P.box(M.solid(0x7b8a99, { metal: 0.7 }), 0.7 + k * 0.1, F, -1.4, 0.05, 1.3, 0.5);
    P.box(M.solid(C.steelDark, { metal: 0.5 }), 3.3, F, -1.45, 0.45, 0.95, 0.4);
    P.box(M.glow(acc, 2), 3.3, F + 0.55, -1.24, 0.3, 0.2, 0.02);
  }
  // Gauges on the wall.
  for (let k = 0; k < n * 2; k++) {
    const x = 0.7 + (k * (W - 1.4)) / Math.max(1, n * 2 - 1);
    P.tube(M.solid(C.steelDark), x, 2.1, -D + 0.04, 0.17, 0.05, 10);
    P.box(M.glow(k % 2 ? 0xffb347 : acc, 2), x, 2.1, -D + 0.09, 0.2, 0.02, 0.02, {});
  }
  // Floor ring light and hazard edge.
  P.box(M.textured('hazard', C.hazard, 0.6), mid, F, -0.2, Math.min(W - 1, 3.6), 0.012, 0.16);
  wallLamp(c, 0.8, 2.4, 0.6);
  wallLamp(c, W - 0.8, 2.4, 0.6);
  if (tier === 2) {
    P.span(M.glow(acc, 2.2), 0.3, W - 0.3, CEIL - 0.14, CEIL - 0.1, -D + 0.2, -D + 0.24);
    pendant(c, 0.9, -0.5, 2.1, 0xcfeaff, 2.2);
    pendant(c, W - 0.9, -0.5, 2.1, 0xcfeaff, 2.2);
  }
};

// ---------------------------------------------------------------------------------------------
// Hydroponics: grow racks with lights.
// ---------------------------------------------------------------------------------------------
function rack(c: Ctx, cx: number, z: number, shelves: number, seed: number): void {
  const { P, M, tier } = c;
  const frame = M.solid(C.steel, { metal: 0.6 });
  const w = 1.5;
  const sh = 0.5;
  const h = shelves * sh + 0.12;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) P.box(frame, cx + sx * (w / 2), F, z + sz * 0.3, 0.05, h, 0.05);
  const greens = [0x4f9e46, 0x6ab85a, 0x3f8a4a, 0x7ac653];
  for (let s = 0; s < shelves; s++) {
    const y = F + 0.12 + s * sh;
    P.box(M.solid(0x2b3946, { metal: 0.4 }), cx, y, z, w, 0.04, 0.62);
    P.box(M.solid(0x4a3a2c), cx, y + 0.04, z, w - 0.1, 0.07, 0.5);
    for (let k = 0; k < 5; k++) {
      const x = cx - w / 2 + 0.2 + k * 0.28;
      const g = greens[(k + s + seed) % 4] as number;
      const sz = 0.15 + ((k * 7 + s * 3 + seed) % 3) * 0.03;
      P.blob(
        M.solid(g, { rough: 0.9 }),
        x,
        y + 0.18 + (s % 2) * 0.01,
        z + (k % 2 ? 0.08 : -0.08),
        sz,
        1.1,
        1,
        k,
      );
      if (tier === 2 && (k + s) % 3 === 0)
        P.blob(M.solid(0xe0623a), x + 0.07, y + 0.2, z + 0.15, 0.04, 1, 0);
    }
    P.span(
      M.glow(0xe8ffd0, 2.4),
      cx - w / 2 + 0.1,
      cx + w / 2 - 0.1,
      y + sh - 0.1,
      y + sh - 0.06,
      z - 0.2,
      z + 0.2,
    );
  }
}

const hydroponics: Builder = (c) => {
  const { P, M, n, tier, acc } = c;
  shell(c);
  for (let i = 0; i < n; i++) {
    const x0 = i * 4;
    rack(c, x0 + 1.0, -1.15, tier === 2 ? 4 : 3, i);
    rack(c, x0 + 2.65, -1.15, tier === 2 ? 4 : 3, i + 2);
    // A low planter in front and a water tank at the cell's end.
    P.box(M.solid(0x5d4a38), x0 + 1.85, F, -0.35, 1.5, 0.22, 0.34);
    for (let k = 0; k < 4; k++)
      P.blob(
        M.solid([0x58b04e, 0x75c45c][k % 2] as number, { rough: 0.9 }),
        x0 + 1.3 + k * 0.36,
        F + 0.3,
        -0.35,
        0.14,
        1.2,
        1,
        k,
      );
    P.tube(M.glass(0x7fd0c0, 0.35), x0 + 3.55, F, -0.9, 0.22, 1.25, 10);
    P.tube(M.glow(0x56c9b0, 0.8), x0 + 3.55, F + 0.05, -0.9, 0.17, 0.7, 8);
    P.tube(M.solid(C.steelDark, { metal: 0.5 }), x0 + 3.55, F + 1.25, -0.9, 0.22, 0.06, 10);
    if (tier === 2) {
      // A pump and a second irrigation pipe run.
      P.box(M.solid(C.steelDark, { metal: 0.5 }), x0 + 3.5, F, -1.55, 0.55, 0.5, 0.4);
      P.box(M.glow(acc, 2.0), x0 + 3.5, F + 0.3, -1.34, 0.3, 0.06, 0.02);
    }
  }
  pipeRun(c, 0.2, c.W - 0.2, 2.35, 0.05, 0x56c9b0, -D + 0.14);
  for (let i = 0; i < n; i++) wallLamp(c, i * 4 + 2, 2.2, 0.6, 0xe8ffd0, 1.6);
  if (tier === 2) {
    for (let i = 0; i < n; i++) pendant(c, i * 4 + 1.85, -0.35, 2.05, 0xe8ffd0, 2.2);
  }
};

// ---------------------------------------------------------------------------------------------
// Mine Shaft: a drill rig, an ore cart and a rough rock face.
// ---------------------------------------------------------------------------------------------
const mineShaft: Builder = (c) => {
  const { P, M, W, n, tier, acc } = c;
  const rock = M.textured('rock', C.rock, 1.4, { rough: 0.95, env: 0.3 });
  const rockDark = M.textured('rock', 0x74483a, 1.4, { rough: 0.95, env: 0.3 });
  shell(c, rock);
  // The rock face: a cleaner faceted wall of angular slabs, plus a few flat rubble stones on the floor.
  const rnd = c.rnd;
  const tones = [rock, M.textured('rock', 0x805040, 1.4, { rough: 0.95, env: 0.3 }), rockDark];
  for (let k = 0; k < n * 6; k++) {
    const w = 0.7 + rnd() * 0.9;
    const h = 0.45 + rnd() * 0.6;
    P.box(
      tones[k % 3] as Material,
      0.4 + rnd() * (W - 0.8),
      F + 0.4 + rnd() * 1.5,
      -D + 0.1,
      w,
      h,
      0.2,
      {
        rz: (rnd() - 0.5) * 0.3,
        ry: (rnd() - 0.5) * 0.3,
        r: 0,
      },
    );
  }
  for (let k = 0; k < n * 4; k++)
    P.box(rock, 0.3 + rnd() * (W - 0.6), F, -0.5 - rnd() * 1.1, 0.14 + rnd() * 0.12, 0.07, 0.12, {
      ry: rnd() * 3,
      r: 0,
    });
  // Timber-like support frames with hazard bands.
  const beam = M.solid(0x55616d, { metal: 0.5 });
  for (let i = 0; i <= n; i++) {
    const x = i * 4 + (i === 0 ? 0.25 : i === n ? -0.25 : 0);
    P.box(beam, x, F, -D + 0.3, 0.2, CEIL - F, 0.2);
    P.box(M.textured('hazard', C.hazard, 0.5), x, F + 0.3, -D + 0.41, 0.2, 0.36, 0.02);
  }
  P.span(beam, 0.1, W - 0.1, CEIL - 0.18, CEIL - 0.04, -D + 0.2, -D + 0.4);
  // Rails along the floor and an ore cart.
  const rail = M.solid(0x85919d, { metal: 0.7 });
  P.span(rail, 0.05, W - 0.05, F, F + 0.04, -0.55, -0.5);
  P.span(rail, 0.05, W - 0.05, F, F + 0.04, -0.95, -0.9);
  for (let x = 0.2; x < W - 0.1; x += 0.45)
    P.span(M.solid(0x4a4036), x, x + 0.1, F, F + 0.03, -1.0, -0.45);
  const cartAt = (cx: number, full: boolean) => {
    P.box(M.solid(C.rust, { metal: 0.4, rough: 0.7 }), cx, F + 0.12, -0.72, 0.95, 0.5, 0.62);
    P.box(M.solid(0x6d3a20), cx, F + 0.62, -0.72, 1.0, 0.05, 0.68);
    for (const sx of [-1, 1])
      for (const z of [-0.52, -0.92])
        P.tube(M.solid(C.steelDark, { metal: 0.6 }), cx + sx * 0.32, F, z, 0.11, 0.06, 8);
    if (full)
      for (let k = 0; k < 6; k++)
        P.blob(
          M.solid(k % 2 ? 0x9aa6b4 : 0x6e7c8c, { metal: 0.5, rough: 0.5 }),
          cx - 0.3 + (k % 3) * 0.3,
          F + 0.68 + (k % 2) * 0.06,
          -0.72 + (k < 3 ? -0.12 : 0.12),
          0.16,
          0.8,
          0,
          k,
        );
  };
  cartAt(W * 0.7, true);
  if (n >= 2) cartAt(W * 0.38, false);
  // The drill rig: a hazard-yellow base, a mast and a big bit boring sideways into a rock face.
  const dx = n === 1 ? 0.9 : 1.1;
  const big = tier === 2 ? 1.25 : 1.0;
  const yellow = M.textured('hazard', C.hazard, 0.7);
  const bright = M.solid(C.hazard, { metal: 0.3, rough: 0.6 });
  P.box(bright, dx + 0.5, F, -1.15, 1.7, 0.28, 1.0);
  P.box(yellow, dx + 0.5, F + 0.04, -0.64, 1.7, 0.1, 0.02);
  P.box(M.solid(0x586676, { metal: 0.6 }), dx, F + 0.28, -1.15, 0.5, 1.15 * big, 0.5);
  P.box(bright, dx, F + 1.0 * big, -1.15, 0.6, 0.3, 0.56);
  const bitY = F + 0.95 * big;
  P.pipeX(
    M.solid(0xaab4c0, { metal: 0.8, rough: 0.3 }),
    dx + 0.95,
    bitY,
    -1.15,
    0.12 * big,
    0.9 * big,
    8,
  );
  for (let k = 0; k < 3; k++)
    P.pipeX(
      M.solid(0x6c7a88, { metal: 0.8 }),
      dx + 0.65 + k * 0.28 * big,
      bitY,
      -1.15,
      0.15 * big,
      0.06,
      8,
    );
  P.b.add(
    M.solid(0xdde4ec, { metal: 0.8, rough: 0.3 }),
    new ConeGeometry(0.2 * big, 0.55 * big, 6),
    { p: [dx + 0.95 + 0.45 * big + 0.27 * big, bitY, -1.15], r: [0, 0, -Math.PI / 2] },
  );
  P.box(M.glow(acc, 2.0), dx, F + 0.75 * big, -0.89, 0.22, 0.06, 0.02);
  // A fresh rock pile where the bit bites in.
  P.box(rock, dx + 2.3 * big, F, -1.3, 0.7, 0.5, 0.5, { ry: 0.3, r: 0 });
  P.box(rock, dx + 2.4 * big, F + 0.5, -1.3, 0.45, 0.35, 0.4, { ry: -0.3, r: 0 });
  if (tier === 2) {
    // A conveyor with ore (wider rooms), hydraulic arms and extra work lamps.
    if (n >= 2) {
      P.box(M.solid(0x3b4452, { metal: 0.5 }), W - 1.5, F + 0.3, -1.45, 2.0, 0.12, 0.45);
      for (let k = 0; k < 5; k++)
        P.blob(
          M.solid(0x8d99a6, { metal: 0.5 }),
          W - 2.2 + k * 0.35,
          F + 0.5,
          -1.45,
          0.11,
          0.8,
          0,
          k,
        );
      for (const x of [W - 2.3, W - 0.7])
        P.box(M.solid(C.steelDark, { metal: 0.6 }), x, F, -1.45, 0.14, 0.32, 0.4);
    }
    P.pipeZ(M.solid(0xcfd6dd, { metal: 0.8 }), dx + 0.6, F + 0.8, -1.2, 0.05, 0.6, 6);
    wallLamp(c, W * 0.5, 2.05, 0.8, 0xffd27a, 2.6);
  }
  wallLamp(c, W * 0.38, 2.25, 0.7, 0xffd27a, 2.4);
};

// ---------------------------------------------------------------------------------------------
// Lab: consoles, a sample cabinet and a scope.
// ---------------------------------------------------------------------------------------------
function scope(c: Ctx, cx: number, y0: number, z: number): void {
  const { P, M } = c;
  const body = M.solid(0xdde3e8, { metal: 0.3, rough: 0.4 });
  P.box(M.solid(C.steelDark, { metal: 0.5 }), cx, y0, z, 0.36, 0.06, 0.3);
  P.box(body, cx - 0.1, y0 + 0.06, z, 0.07, 0.4, 0.07);
  P.b.add(body, new CylinderGeometry(0.045, 0.045, 0.42, 8), {
    p: [cx + 0.04, y0 + 0.36, z],
    r: [0, 0, 0.5],
  });
  P.box(M.glow(0xf070d0, 2.0), cx + 0.12, y0 + 0.11, z, 0.12, 0.02, 0.12);
  P.tube(M.solid(C.black), cx + 0.15, y0 + 0.52, z, 0.045, 0.09, 8);
}

const lab: Builder = (c) => {
  const { P, M, W, n, tier, acc } = c;
  shell(c);
  // The long bench along the back wall.
  P.box(M.solid(0xaab4c0, { rough: 0.4, metal: 0.2 }), W / 2, F, -1.45, W - 0.5, 0.7, 0.55);
  P.box(M.solid(0x2c353f), W / 2, F + 0.7, -1.45, W - 0.4, 0.05, 0.62);
  for (let i = 0; i < n; i++) {
    const x0 = i * 4;
    scope(c, x0 + 0.8, F + 0.75, -1.4);
    // Rack of test tubes.
    P.box(M.solid(C.steelDark), x0 + 1.55, F + 0.75, -1.4, 0.55, 0.05, 0.2);
    for (let k = 0; k < 4; k++)
      P.tube(
        M.glow([0xf070d0, 0x7fffe0, 0xffd27a, 0xf070d0][k] as number, 1.8),
        x0 + 1.37 + k * 0.12,
        F + 0.8,
        -1.4,
        0.035,
        0.26,
        6,
      );
    // Sample cabinet: a tall glass-fronted cabinet full of glowing vials.
    const cxk = x0 + 3.1;
    P.box(M.solid(0xcdd5db, { metal: 0.3 }), cxk, F, -1.45, 0.9, 1.65, 0.45);
    P.box(M.solid(0x1e2832), cxk, F + 0.2, -1.21, 0.78, 1.35, 0.02);
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++)
        P.tube(
          M.glow([0xf070d0, 0x7fffe0, 0xffd27a, 0x9ac8ff][(r + k) % 4] as number, 1.7),
          cxk - 0.27 + k * 0.18,
          F + 0.28 + r * 0.32,
          -1.2,
          0.045,
          0.16,
          6,
        );
    P.box(M.glass(0xaadcec, 0.25), cxk, F + 0.15, -1.18, 0.8, 1.4, 0.015);
    // A console in front with a stool.
    console_(c, x0 + 1.5, -0.55, 0.95, i % 2 ? 0x7fffe0 : acc, 0.3);
    chair(c, x0 + 1.5, 0.05 - 0.15, 0x3a3f58);
    // Wall display with a graph.
    P.span(M.solid(C.steelDark), x0 + 0.6, x0 + 2.3, 1.55, 2.3, -D, -D + 0.07);
    P.span(M.glow(0x9ac8ff, 1.0), x0 + 0.68, x0 + 2.22, 1.62, 2.22, -D + 0.07, -D + 0.09);
    for (let k = 0; k < 7; k++)
      P.span(
        M.glow(0xf070d0, 2.4),
        x0 + 0.8 + k * 0.2,
        x0 + 0.92 + k * 0.2,
        1.66,
        1.66 + 0.14 + ((k * 5) % 4) * 0.1,
        -D + 0.09,
        -D + 0.1,
      );
  }
  if (n >= 2) {
    // A centrifuge on the floor between the benches.
    const x = W * 0.52;
    P.tube(M.solid(0xe0e5e9, { rough: 0.4 }), x, F, -0.95, 0.32, 0.55, 10);
    P.tube(M.glass(0x8fb4cc, 0.4), x, F + 0.55, -0.95, 0.3, 0.1, 10);
    P.tube(M.glow(acc, 2.0), x, F + 0.08, -0.62, 0.025, 0.03, 6);
  }
  wallLamp(c, 3.0, 2.4, 0.7, 0xeaf6ff, 2.0);
  if (tier === 2) {
    for (let i = 0; i < n; i++) {
      // A specimen tank with a glowing sample, and an overhead lamp rail.
      const tx = i * 4 + 3.3;
      P.tube(M.glass(0xaadcec, 0.3), tx, F, -0.45, 0.28, 0.95, 10);
      P.tube(M.glow(acc, 1.2), tx, F + 0.06, -0.45, 0.22, 0.7, 8);
      P.blob(M.glow(0xffe0f4, 2.6), tx, F + 0.5, -0.45, 0.09, 1, 0);
      P.tube(M.solid(C.steelDark, { metal: 0.5 }), tx, F + 0.95, -0.45, 0.28, 0.05, 10);
      pendant(c, i * 4 + 1.6, -0.55, 2.05, 0xeaf6ff, 2.2);
    }
    P.span(M.glow(acc, 2.2), 0.3, W - 0.3, CEIL - 0.14, CEIL - 0.1, -D + 0.2, -D + 0.24);
  }
};

// ---------------------------------------------------------------------------------------------
// Storage Depot (1 cell): crates and racks.
// ---------------------------------------------------------------------------------------------
const storageDepot: Builder = (c) => {
  const { P, M, tier, acc } = c;
  shell(c);
  // A shelving rack along the back wall with boxes on each level.
  const frame = M.solid(0x7a6a52, { metal: 0.5 });
  const racks = tier === 2 ? [0.9, 2.1] : [1.0];
  for (const rx of racks) {
    for (const sx of [-1, 1]) P.box(frame, rx + sx * 0.5, F, -1.5, 0.06, 1.95, 0.06);
    for (let l = 0; l < 4; l++) {
      const y = F + 0.2 + l * 0.52;
      P.box(frame, rx, y, -1.5, 1.06, 0.05, 0.5);
      crate(
        c,
        rx - 0.22,
        y + 0.05,
        -1.5,
        0.34,
        [C.crate, C.olive, 0x7a8591, C.crate][(l + (rx > 1 ? 1 : 0)) % 4] as number,
      );
      crate(
        c,
        rx + 0.25,
        y + 0.05,
        -1.5,
        0.28 + (l % 2) * 0.05,
        [C.olive, C.crate, C.crate, 0x7a8591][(l + (rx > 1 ? 1 : 0)) % 4] as number,
      );
    }
  }
  // A stack of big crates in front, plus barrels and a pallet.
  const sx0 = tier === 2 ? 3.1 : 2.55;
  P.box(M.solid(0x6e5a3c), sx0, F, -0.9, 1.1, 0.1, 0.9);
  crate(c, sx0 - 0.2, F + 0.1, -0.9, 0.55, C.crate, 0.1);
  crate(c, sx0 + 0.3, F + 0.1, -0.9, 0.5, C.olive, -0.1);
  crate(c, sx0 - 0.05, F + 0.54, -0.9, 0.46, 0x7a8591, 0.2);
  barrel(c, tier === 2 ? 3.7 : 3.4, F, -0.5, 0x5d6b78);
  barrel(c, tier === 2 ? 3.45 : 3.15, F, -1.5, 0x6d6a50);
  crate(c, 1.95, F, -0.4, 0.4, C.crate, 0.3);
  // Inventory board and warning light.
  P.span(M.glow(acc, 1.0), 2.6, 3.4, 1.9, 2.3, -D + 0.05, -D + 0.07);
  wallLamp(c, 1.4, 2.35, 0.6, 0xffe2a8, 2);
  if (tier === 2) {
    // A ceiling hoist: rail, trolley and chain hook; a second inventory board.
    P.span(M.solid(C.steelDark, { metal: 0.6 }), 0.2, 3.8, 2.46, 2.56, -1.0, -0.8);
    P.box(M.solid(C.hazard), 2.4, 2.3, -0.9, 0.3, 0.16, 0.25);
    P.tube(M.solid(0x20262c), 2.4, 1.65, -0.9, 0.018, 0.65, 4);
    P.box(M.solid(C.hazard), 2.4, 1.55, -0.9, 0.16, 0.1, 0.12);
    P.span(M.glow(0x9ee8a0, 1.2), 0.5, 1.2, 2.3, 2.34, -D + 0.05, -D + 0.07);
    P.span(M.glow(acc, 2.2), 0.3, 3.7, CEIL - 0.14, CEIL - 0.1, -D + 0.2, -D + 0.24);
  }
};

const BUILDERS: Record<RoomTypeId, Builder> = {
  command_bunker: commandBunker,
  quarters,
  mess_hall: messHall,
  reactor,
  hydroponics,
  mine_shaft: mineShaft,
  lab,
  storage_depot: storageDepot,
};

/** Populate `P` with one room of `n` cells. */
export function buildRoom(M: Mats, P: Parts, type: RoomTypeId, tier: Tier, n: number): void {
  const t: 1 | 2 = tier >= 2 ? 2 : 1;
  const c: Ctx = {
    P,
    M,
    W: n * 4,
    n,
    tier: t,
    acc: ROOM_ACCENT[type],
    rnd: mulberry32(type.length * 131 + n * 17 + tier),
  };
  BUILDERS[type](c);
  void wallMat;
  void D;
}
