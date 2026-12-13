/** The eight colony rooms, tier 1 and 2, any width: a prefab module set in its bay, one lit interior each. */
import { ConeGeometry, CylinderGeometry } from 'three';
import type { RoomTypeId, Tier } from '../../../shared/colony/types';
import { mulberry32 } from '../kit/noise';
import { Mats } from './mats';
import { Parts } from './parts';
import {
  C,
  CEIL,
  D,
  F,
  keyLight,
  board,
  cables,
  cageLamp,
  console_,
  crate,
  locker,
  makeCtx,
  pallet,
  pipeRun,
  shell,
  steel,
  stool,
  type Ctx,
  type Spot,
  type Slot,
} from './roomKit';

/** The thin light strip along the top of the frame: habitat warm, industry amber, science cold (all muted). */
export const ROOM_ACCENT: Record<RoomTypeId, number> = {
  command_bunker: 0x6fb0c4,
  quarters: 0xcf9a62,
  mess_hall: 0xcf9a62,
  reactor: 0xc4a04c,
  hydroponics: 0x86b49c,
  mine_shaft: 0xc4a04c,
  lab: 0x78aec8,
  storage_depot: 0xc4a04c,
};

/** The room's main light: sodium for habitat, cold white elsewhere, grow lamps in Hydroponics. */
export const ROOM_LAMP: Record<RoomTypeId, number> = {
  command_bunker: 0xa6dcff,
  quarters: 0xffa957,
  mess_hall: 0xffa957,
  reactor: 0xdbe8ff,
  hydroponics: 0xd8d0f0,
  mine_shaft: 0xdbe8ff,
  lab: 0xe4f2ff,
  storage_depot: 0xdbe8ff,
};

type Builder = (c: Ctx) => void;

/** The one saturated accent inside rooms: cool cyan screens and holograms. */
const CY = 0x5cc8e8;

/** Depth centre for a fixture of depth d standing against the back wall. */
const zb = (d: number) => -D + 0.12 + d / 2;

// ---------------------------------------------------------------------------------------------
// Command Bunker (3 cells): a big tactical holo-table with a planet hologram, a monitor wall, consoles.
// ---------------------------------------------------------------------------------------------
function serverRack(c: Ctx, x: number, h = 2.0, led = 0x6fb87a): void {
  const { P, M } = c;
  const z = zb(0.6);
  P.box(steel(M, C.gunDark, 1.2, { metal: 0.5 }), x, F, z, 0.62, h, 0.6, { r: 0.01 });
  for (let k = 0; k < Math.floor((h - 0.2) / 0.22); k++) {
    P.box(M.solid(C.black), x, F + 0.12 + k * 0.22, z + 0.3, 0.52, 0.17, 0.02, { r: 0 });
    P.box(
      M.glow([led, 0xd89a3a, CY][k % 3] as number, 1.7),
      x - 0.18 + (k % 2) * 0.06,
      F + 0.18 + k * 0.22,
      z + 0.32,
      0.05,
      0.03,
      0.01,
      { r: 0 },
    );
  }
}

const commandBunker: Builder = (c) => {
  const { P, M, W, tier } = c;
  shell(c);
  const mid = W / 2;
  // Monitor wall: two rows of screens in cyan at different brightness.
  const cols = 7;
  const mw = 1.15;
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < cols; i++) {
      const x = mid + (i - (cols - 1) / 2) * (mw + 0.1);
      const y = 1.05 + r * 0.62;
      P.span(
        M.solid(C.gunDark, { metal: 0.5 }),
        x - mw / 2,
        x + mw / 2,
        y,
        y + 0.55,
        -D,
        -D + 0.08,
        0.01,
      );
      P.span(
        M.glow(CY, 0.35 + ((i * 5 + r * 3) % 4) * 0.4),
        x - mw / 2 + 0.05,
        x + mw / 2 - 0.05,
        y + 0.05,
        y + 0.5,
        -D + 0.08,
        -D + 0.1,
        0,
      );
      if ((i + r) % 2)
        P.span(M.glow(0xe0f8ff, 2.2), x - 0.3, x + 0.1, y + 0.18, y + 0.22, -D + 0.1, -D + 0.11, 0);
    }
  // The hero: a wide holo-table with a rotating planet hologram.
  const tz = -1.95;
  P.tube(steel(M, C.gunDark, 1.2), mid, F, tz, 0.7, 0.62, 12, 0.5);
  P.box(steel(M, C.gun, 1.2, { metal: 0.55 }), mid, F + 0.62, tz, 2.7, 0.1, 1.35, { r: 0.03 });
  P.box(M.solid(C.gunDark), mid, F + 0.72, tz, 2.4, 0.03, 1.15, { r: 0.004 });
  P.box(M.glow(CY, 1.8), mid, F + 0.75, tz, 2.25, 0.02, 1.0, { r: 0.004 });
  P.blob(M.glow(0x7fd8f4, 1.8), mid, F + 1.55, tz, 0.55, 1, 2);
  P.pipeX(M.glow(0xd8f6ff, 3.0), mid, F + 1.55, tz, 0.012, 1.4, 6);
  P.tube(M.glow(0xd8f6ff, 2.4), mid, F + 1.5, tz, 0.62, 0.012, 24);
  P.cone(M.beam(CY, 0.05), mid, F + 0.78, tz, 0.9, 0.55, 20);
  for (const sx of [-1, 1])
    P.box(M.glow(CY, 1.0), mid + sx * 1.1, F + 0.78, tz, 0.03, 0.6, 0.03, { r: 0 });
  P.box(M.glow(0xe0a850, 2.6), mid + 0.9, F + 0.95, tz + 0.1, 0.07, 0.07, 0.07, {
    ry: 0.7,
    rx: 0.7,
    r: 0,
  });
  keyLight(c, mid, tz + 0.3, { color: 0xa6dcff, r: 1.5, intensity: 48, aim: [mid, F + 0.8, tz] });
  // Workstations on both sides with racks at the ends.
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++)
      console_(c, mid + sx * (3.0 + k * 1.15), zb(0.55) + 0.05, 0.95, CY, 0.6);
    serverRack(c, mid + sx * 5.4, 2.05);
    serverRack(c, mid + sx * 4.75, 1.75, 0xd89a3a);
    keyLight(c, mid + sx * 3.6, -1.6, { color: 0xbfe4ff, r: 0.9, intensity: 14 });
  }
  cables(c, c.x0 + 0.3, c.x1 - 0.3, 2.3);
  if (tier === 2) {
    for (const sx of [-1, 1]) {
      console_(c, mid + sx * 2.1, zb(0.55) + 0.05, 0.8, CY, 0.3);
      serverRack(c, mid + sx * 6.0 - sx * 0.2, 1.9, CY);
    }
    P.blob(M.glow(0xb8ecff, 1.4), mid + 0.9, F + 1.0, tz, 0.1, 1, 0);
    P.cone(M.beam(CY, 0.04), mid, F + 0.78, tz, 1.3, 1.0, 20);
  }
};

// ---------------------------------------------------------------------------------------------
// Quarters: bunk rows, lockers and a footlocker per bunk.
// ---------------------------------------------------------------------------------------------
function bunk(c: Ctx, cx: number, levels: number, blanket: number): void {
  const { P, M } = c;
  const z = zb(0.8);
  const frame = steel(M, C.gun, 1.2, { metal: 0.6 });
  const w = 1.62;
  const h = 0.6 * levels + 0.3;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      P.box(frame, cx + sx * (w / 2), F, z + sz * 0.36, 0.06, h, 0.06, { r: 0.004 });
  for (let l = 0; l < levels; l++) {
    const y = F + 0.22 + l * 0.6;
    P.box(frame, cx, y, z, w, 0.05, 0.82, { r: 0.004 });
    P.box(M.solid(0x8c9088, { rough: 0.9 }), cx, y + 0.05, z, w - 0.08, 0.1, 0.74, { r: 0.03 });
    P.box(
      M.textured('weave', blanket + (l % 2) * 0x080808, 0.5, { rough: 0.95 }),
      cx + 0.2,
      y + 0.12,
      z,
      w * 0.64,
      0.05,
      0.76,
      { r: 0.02 },
    );
    P.box(M.solid(0xaeb2a6, { rough: 0.9 }), cx - w / 2 + 0.25, y + 0.15, z, 0.34, 0.08, 0.38, {
      r: 0.03,
    });
  }
  for (let k = 0; k < levels * 3; k++)
    P.box(frame, cx + w / 2 + 0.07, F + 0.12 + k * 0.2, z + 0.38, 0.03, 0.03, 0.12, { r: 0 });
  // Footlocker in front of the bunk.
  P.box(steel(M, 0x5a6a50, 1.2, { metal: 0.5 }), cx, F, -1.62, 0.8, 0.3, 0.34, { r: 0.01 });
  P.box(M.solid(C.gunLight, { metal: 0.6 }), cx, F + 0.2, -1.44, 0.1, 0.05, 0.02, { r: 0 });
}

const quarters: Builder = (c) => {
  const { P, M, tier } = c;
  shell(c);
  const blankets = [0x56604a, 0x4f5660, 0x6a5a48];
  c.slots.forEach((s: Slot, i) => {
    bunk(c, s.a + 0.95, tier === 2 ? 3 : 2, blankets[i % 3] as number);
    const lockers = s.w > 3.5 ? 3 : 2;
    for (let k = 0; k < lockers; k++)
      locker(
        c,
        s.a + 2.2 + k * 0.45,
        zb(0.42),
        0.42,
        1.2 + (k === 1 ? 0.18 : 0),
        [0x4f5f58, 0x56605a, 0x4a5760][k] as number,
      );
    board(c, s.a + 2.2 + (lockers * 0.45) / 2 - 0.2, 1.75, 0.9, 0.5, CY);
    keyLight(c, s.a + 1.2, -1.2, { color: c.lamp, r: 1.3, intensity: 30 });
    if (i === Math.floor(c.n / 2))
      keyLight(c, s.a + 2.6, -1.5, { color: c.lamp, r: 0.8, intensity: 12 });
    if (tier === 2) {
      P.span(
        M.textured('weave', 0x5a6446, 0.5),
        s.a + 0.12,
        s.a + 0.26,
        F,
        2.2,
        -1.65,
        -1.6,
        0.004,
      );
      P.box(steel(M, C.gunDark, 1.2), s.a + 3.0, F + 0.75, zb(0.2), 0.35, 0.25, 0.2, { r: 0.01 });
      P.box(M.glow(0xe0a850, 1.6), s.a + 3.0, F + 0.82, zb(0.2) + 0.11, 0.2, 0.03, 0.01, { r: 0 });
    }
  });
  cables(c, c.x0 + 0.2, c.x1 - 0.2, 2.2);
};

// ---------------------------------------------------------------------------------------------
// Mess Hall (2 cells): a serving line and long tables under hanging lamps.
// ---------------------------------------------------------------------------------------------
function table(c: Ctx, cx: number, z: number, len: number): void {
  const { P, M } = c;
  const leg = M.solid(C.gunDark, { metal: 0.5 });
  P.box(steel(M, 0x7a7466, 1.2, { rough: 0.7, metal: 0.2 }), cx, F + 0.6, z, len, 0.06, 0.62, {
    r: 0.01,
  });
  for (const sx of [-1, 1])
    P.box(leg, cx + sx * (len / 2 - 0.14), F, z, 0.07, 0.6, 0.5, { r: 0.004 });
  P.box(leg, cx, F + 0.3, z, len - 0.3, 0.04, 0.05, { r: 0 });
  P.box(steel(M, C.oliveDark, 1.2), cx, F + 0.3, z + 0.52, len, 0.06, 0.2, { r: 0.006 });
  for (const sx of [-1, 1])
    P.box(leg, cx + sx * (len / 2 - 0.2), F, z + 0.52, 0.06, 0.3, 0.16, { r: 0 });
  for (let k = 0; k < Math.floor(len / 0.62); k++) {
    const x = cx - len / 2 + 0.36 + k * 0.62;
    P.box(M.solid(0x9aa0a0, { metal: 0.5, rough: 0.5 }), x, F + 0.66, z + 0.1, 0.28, 0.02, 0.2, {
      r: 0.004,
    });
    P.tube(M.solid(k % 2 ? 0x8a6a4a : 0x6a7e70), x + 0.05, F + 0.68, z + 0.1, 0.04, 0.07, 6);
  }
}

const messHall: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const cw = 3.3;
  const cx = x0 + 0.25 + cw / 2;
  const z = zb(0.6);
  P.box(steel(M, 0x8a949c, 1.2, { rough: 0.45, metal: 0.7 }), cx, F, z, cw, 0.85, 0.6, {
    r: 0.015,
  });
  P.box(M.solid(0xb4bcc2, { metal: 0.6, rough: 0.35 }), cx, F + 0.85, z, cw + 0.06, 0.05, 0.66, {
    r: 0.01,
  });
  P.box(M.solid(C.gunDark), cx, F + 0.35, z + 0.31, cw - 0.2, 0.3, 0.01, { r: 0 });
  for (let k = 0; k < 4; k++) {
    const x = cx - cw / 2 + 0.45 + k * 0.78;
    P.box(M.solid(0x2c3238, { metal: 0.5 }), x, F + 0.9, z, 0.66, 0.1, 0.44, { r: 0.01 });
    P.box(
      M.solid([0xb98e4a, 0x7e9a56, 0xa65a44, 0xc9bf8c][k] as number, { rough: 0.9 }),
      x,
      F + 0.99,
      z,
      0.56,
      0.05,
      0.36,
      { r: 0.01 },
    );
  }
  P.box(steel(M, 0x707a82, 1.2, { metal: 0.6 }), cx, 1.85, zb(0.5), cw + 0.1, 0.55, 0.5, {
    r: 0.04,
  });
  P.span(
    M.glow(c.lamp, 2.2),
    cx - cw / 2 + 0.2,
    cx + cw / 2 - 0.2,
    1.84,
    1.89,
    zb(0.5) + 0.24,
    zb(0.5) + 0.27,
    0,
  );
  for (let k = 0; k < 3; k++)
    P.tube(M.solid(0xa4adb4, { metal: 0.7 }), cx - 0.9 + k * 0.9, F + 0.9, z - 0.05, 0.17, 0.3, 8);
  board(c, x1 - 0.55 - 3.4, 1.35, 1.5, 0.85, CY);
  const tx = x0 + cw + 0.9 + 1.5;
  table(c, tx, zb(0.62) - 0.05, 2.4);
  table(c, tx + 2.75, zb(0.62) - 0.05, 1.9);
  keyLight(c, tx, -1.55, { r: 1.4, intensity: 34 });
  keyLight(c, tx + 2.75, -1.55, { r: 1.2, intensity: 30 });
  keyLight(c, x0 + 1.4, -1.7, { r: 1.0, intensity: 24, color: 0xffb36a });
  if (tier === 2) {
    table(c, tx - 1.75, zb(0.62) - 0.05, 1.5);
    P.box(steel(M, C.gunDark, 1.2), x1 - 0.6, F, zb(0.5), 0.55, 1.25, 0.5, { r: 0.01 });
    P.box(M.glow(0x9ad8e8, 1.1), x1 - 0.6, F + 0.2, zb(0.5) + 0.26, 0.4, 0.8, 0.01, { r: 0 });
    P.tube(M.solid(0xa4adb4, { metal: 0.7 }), x0 + 0.9, F + 0.9, z + 0.18, 0.12, 0.45, 8);
    keyLight(c, tx - 1.75, -1.55, { r: 1.0, intensity: 24 });
  }
};

// ---------------------------------------------------------------------------------------------
// Reactor: the hero is a caged fusion core with a strong glow and coolant pipes.
// ---------------------------------------------------------------------------------------------
function core(c: Ctx, cx: number, k: number): void {
  const { P, M, tier } = c;
  const z = -1.95;
  const steelM = steel(M, C.gun, 1.2, { metal: 0.65 });
  const cold = 0xdff0ff;
  P.tube(steel(M, C.gunDark, 1.2), cx, F, z, 0.8 * k, 0.3, 12, 0.66 * k);
  P.tube(M.glow(CY, 2.2), cx, F + 0.3, z, 0.62 * k, 0.03, 12);
  P.tube(M.glass(0x9ad0e8, 0.25), cx, F + 0.33, z, 0.42 * k, 1.6 * k, 12);
  P.tube(M.glow(cold, 5.0), cx, F + 0.35, z, 0.16 * k, 1.55 * k, 8);
  P.tube(M.glow(CY, 3.2), cx, F + 0.35, z, 0.26 * k, 1.55 * k, 10, 0.2 * k);
  P.cone(M.beam(CY, 0.04), cx, F, z, 1.5 * k, 2.2 * k, 20);
  const r = 0.54 * k;
  for (const y of [0.05, 0.8, 1.6]) P.tube(steelM, cx, F + 0.33 + y * k, z, r, 0.07, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    P.box(steelM, cx + Math.cos(a) * r, F + 0.33, z + Math.sin(a) * r, 0.045, 1.65 * k, 0.045, {
      r: 0.004,
    });
  }
  P.tube(steel(M, C.gunDark, 1.2), cx, F + 2.0 * k, z, 0.5 * k, 0.28, 12, 0.3 * k);
  // Coolant pipes up through the ceiling and out to the sides.
  for (const s of [-0.12, 0.12])
    P.tube(
      M.solid(0xa8b4bc, { metal: 0.7, rough: 0.4 }),
      cx + s * k,
      F + 2.2 * k,
      z,
      0.07 * k,
      Math.max(0.1, CEIL - F - 2.2 * k),
      8,
    );
  for (const s of [-1, 1]) {
    P.pipeX(
      M.solid(0x8aa0ac, { metal: 0.7 }),
      cx + s * 1.1 * k,
      F + 1.6 * k,
      z - 0.2,
      0.06,
      1.4 * k,
      8,
    );
    P.tube(M.solid(0x8aa0ac, { metal: 0.7 }), cx + s * 1.8 * k, F, z - 0.2, 0.06, 1.6 * k, 8);
  }
  P.tube(M.textured('hazard', C.hazard, 0.5, { rough: 0.7 }), cx, F, z, 1.05 * k, 0.012, 22);
  if (tier === 2) {
    P.tube(M.glow(0xbfe4ff, 3.2), cx, F + 0.95 * k, z, 0.56 * k, 0.04, 12);
    for (const s of [-1, 1]) {
      P.box(steel(M, C.oliveDark, 1.2), cx + s * 0.95 * k, F, z, 0.22, 1.2 * k, 0.4, { r: 0.01 });
      P.box(M.glow(CY, 2.0), cx + s * 0.95 * k, F + 0.9 * k, z + 0.21, 0.12, 0.05, 0.01, { r: 0 });
    }
  }
  keyLight(c, cx, z + 0.5, { color: 0xdbe8ff, r: 1.5 * k, intensity: 40, aim: [cx, F + 0.8, z] });
}

const reactor: Builder = (c) => {
  const { P, M, W, n, tier, x0, x1 } = c;
  shell(c);
  const mid = W / 2;
  pipeRun(c, x0 + 0.1, x1 - 0.1, 1.0, 0.09);
  pipeRun(c, x0 + 0.1, x1 - 0.1, 1.5, 0.06, 0x8a6a4a);
  if (tier === 2) pipeRun(c, x0 + 0.1, x1 - 0.1, 1.95, 0.07, 0x7a8a92);
  core(c, mid - (n === 1 ? 0.1 : 0), n === 1 ? 0.85 : 1.05);
  if (n >= 2) {
    const banks = n === 2 ? [mid - 2.6, mid + 2.6] : [mid - 4.3, mid - 2.6, mid + 2.6, mid + 4.3];
    banks.forEach((x, k) => {
      const h = 1.25 + (k % 2) * 0.25;
      const z = zb(0.7);
      P.box(steel(M, C.gunDark, 1.2), x, F, z, 0.78, h, 0.7, { r: 0.012 });
      for (let r = 0; r < 4; r++)
        P.pipeX(M.solid(0x8a98a0, { metal: 0.7 }), x, F + 0.2 + r * 0.25, z + 0.36, 0.07, 0.62, 6);
      P.box(M.glow(CY, 2.2), x, F + h - 0.14, z + 0.36, 0.5, 0.05, 0.01, { r: 0 });
    });
  } else {
    for (let k = 0; k < 5; k++)
      P.box(M.solid(0x74848c, { metal: 0.7 }), x0 + 0.2 + k * 0.1, F, zb(0.5), 0.05, 1.3, 0.5, {
        r: 0.004,
      });
    P.box(steel(M, C.gunDark, 1.2), x1 - 0.55, F, zb(0.4), 0.42, 0.95, 0.4, { r: 0.01 });
    P.box(M.glow(CY, 2.0), x1 - 0.55, F + 0.55, zb(0.4) + 0.21, 0.28, 0.18, 0.01, { r: 0 });
  }
  for (let k = 0; k < n * 2; k++) {
    const x = x0 + 0.6 + (k * (x1 - x0 - 1.2)) / Math.max(1, n * 2 - 1);
    P.tube(M.solid(C.gunDark), x, 2.05, -D + 0.04, 0.16, 0.05, 10);
    P.box(M.glow(k % 2 ? 0xd89a3a : CY, 1.8), x, 2.05, -D + 0.09, 0.19, 0.02, 0.02, { r: 0 });
  }
  if (tier === 2) {
    keyLight(c, x0 + 0.9, -1.2, { color: 0xcfe0ff, r: 0.9, intensity: 14 });
    keyLight(c, x1 - 1.0, -1.2, { color: 0xcfe0ff, r: 0.9, intensity: 14 });
  }
};

// ---------------------------------------------------------------------------------------------
// Hydroponics: tiered grow racks around a central irrigation tank.
// ---------------------------------------------------------------------------------------------
function rack(c: Ctx, cx: number, shelves: number, seed: number): void {
  const { P, M, tier } = c;
  const z = zb(0.7);
  const frame = steel(M, C.gun, 1.2, { metal: 0.6 });
  const w = 1.36;
  const sh = 0.52;
  const h = shelves * sh + 0.14;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      P.box(frame, cx + sx * (w / 2), F, z + sz * 0.3, 0.05, h, 0.05, { r: 0.004 });
  const greens = [0x4f8a48, 0x5f9a50, 0x3f7a46, 0x6a9e4a];
  for (let s = 0; s < shelves; s++) {
    const y = F + 0.14 + s * sh;
    P.box(M.solid(0x2c3640, { metal: 0.4 }), cx, y, z, w, 0.04, 0.62, { r: 0.004 });
    P.box(M.solid(0x4a3c30), cx, y + 0.04, z, w - 0.1, 0.07, 0.5, { r: 0.01 });
    for (let k = 0; k < 4; k++) {
      const x = cx - w / 2 + 0.2 + k * 0.32;
      const g = greens[(k + s + seed) % 4] as number;
      P.blob(
        M.solid(g, { rough: 0.9 }),
        x,
        y + 0.2,
        z + (k % 2 ? 0.07 : -0.07),
        0.15 + ((k * 7 + s * 3 + seed) % 3) * 0.025,
        1.1,
        1,
        k,
      );
      if (tier === 2 && (k + s) % 3 === 0)
        P.blob(M.solid(0xb8503a), x + 0.07, y + 0.22, z + 0.14, 0.04, 1, 0);
    }
    P.span(
      M.glow(c.lamp, 0.9),
      cx - w / 2 + 0.08,
      cx + w / 2 - 0.08,
      y + sh - 0.1,
      y + sh - 0.06,
      z - 0.22,
      z + 0.22,
      0.003,
    );
  }
}

const hydroponics: Builder = (c) => {
  const { P, M, tier } = c;
  shell(c);
  c.slots.forEach((s, i) => {
    const sh = tier === 2 ? 4 : 3;
    rack(c, s.a + 0.85, sh, i);
    rack(c, s.a + 2.35, sh, i + 2);
    // The central irrigation tank, with pipes to both racks.
    const tx = s.w > 3.5 ? s.b - 0.4 : s.b - 0.15;
    P.tube(M.glass(0x7fb4a8, 0.35), tx, F, zb(0.5), 0.3, 1.8, 12);
    P.tube(M.glow(0x56a0a0, 0.9), tx, F + 0.05, zb(0.5), 0.23, 1.0, 10);
    P.tube(steel(M, C.gunDark, 1.2), tx, F + 1.8, zb(0.5), 0.3, 0.07, 12);
    P.tube(steel(M, C.gunDark, 1.2), tx, F, zb(0.5), 0.32, 0.07, 12);
    P.pipeX(M.solid(0x5a9a8a, { metal: 0.5 }), tx - 0.7, F + 1.7, zb(0.5), 0.04, 1.2, 6);
    keyLight(c, s.a + 1.6, -1.2, { color: c.lamp, r: 1.3, intensity: 22 });
    if (tier === 2) {
      P.box(steel(M, C.gunDark, 1.2), s.mid, F, -1.2, 0.5, 0.5, 0.4, { r: 0.01 });
      P.box(M.glow(CY, 1.6), s.mid, F + 0.3, -1.0, 0.3, 0.06, 0.01, { r: 0 });
    }
  });
  pipeRun(c, c.x0 + 0.1, c.x1 - 0.1, 2.3, 0.05, 0x5a9a8a, -D + 0.14);
};

// ---------------------------------------------------------------------------------------------
// Mine Shaft: a tall drill rig over a floor hatch, a conveyor, rails and a bright ore cart.
// ---------------------------------------------------------------------------------------------
const mineShaft: Builder = (c) => {
  const { P, M, W, n, tier, x0, x1 } = c;
  const rock = M.textured('rock', 0xb0a090, 2.4, { rough: 0.95, env: 0.3 });
  shell(c, rock);
  const rnd = c.rnd;
  for (let k = 0; k < n * 4; k++)
    P.box(
      rock,
      x0 + 0.3 + rnd() * (x1 - x0 - 0.6),
      F + 0.1 + rnd() * 1.4,
      -D + 0.1,
      0.5 + rnd() * 0.7,
      0.4 + rnd() * 0.5,
      0.2,
      { rz: (rnd() - 0.5) * 0.3, ry: (rnd() - 0.5) * 0.3, r: 0 },
    );
  const beam = steel(M, 0x7a858f, 1.2, { metal: 0.6 });
  for (let i = 0; i <= n; i++) {
    const x = i === 0 ? x0 + 0.1 : i === n ? x1 - 0.1 : x0 + (i * (x1 - x0)) / n;
    P.box(beam, x, F, -D + 0.3, 0.2, CEIL - F, 0.2, { r: 0.01 });
    P.box(M.textured('hazard', C.hazard, 0.5), x, F + 0.3, -D + 0.41, 0.2, 0.36, 0.02, { r: 0 });
  }
  P.span(beam, x0, x1, CEIL - 0.2, CEIL - 0.05, -D + 0.2, -D + 0.4, 0.01);
  const rail = M.solid(0xa0acb6, { metal: 0.7 });
  P.span(rail, x0, x1, F, F + 0.05, -1.7, -1.64, 0);
  P.span(rail, x0, x1, F, F + 0.05, -2.02, -1.96, 0);
  for (let x = x0 + 0.1; x < x1 - 0.1; x += 0.42)
    P.span(M.solid(0x5a4c3e), x, x + 0.1, F, F + 0.03, -2.06, -1.62, 0);
  const cartAt = (cx: number, full: boolean) => {
    P.box(steel(M, 0xb2683c, 1.2, { metal: 0.4 }), cx, F + 0.14, -1.83, 1.2, 0.62, 0.7, {
      r: 0.012,
    });
    P.box(M.solid(0x7a4426), cx, F + 0.76, -1.83, 1.26, 0.06, 0.76, { r: 0 });
    P.box(M.solid(C.hazard), cx, F + 0.3, -1.47, 0.9, 0.06, 0.02, { r: 0 });
    for (const sx of [-1, 1])
      for (const z of [-1.65, -2.0])
        P.tube(M.solid(C.gunDark, { metal: 0.6 }), cx + sx * 0.4, F, z, 0.13, 0.07, 8);
    if (full)
      for (let k = 0; k < 7; k++)
        P.blob(
          M.solid(k % 2 ? 0xc0cad2 : 0x90a0ac, { metal: 0.5, rough: 0.5 }),
          cx - 0.4 + (k % 4) * 0.27,
          F + 0.84 + (k % 2) * 0.06,
          -1.83 + (k < 4 ? -0.14 : 0.14),
          0.2,
          0.8,
          0,
          k,
        );
  };
  cartAt(x1 - 1.1, true);
  if (n >= 2) cartAt(x1 - 3.4, false);
  // The drill rig: a tall lattice mast over a rimmed floor hatch, with a hazard-yellow motor head.
  const dx = x0 + 1.15;
  const mz = zb(0.6) + 0.05;
  const yellow = M.solid(0xd2a22e, { metal: 0.3, rough: 0.55 });
  const top = CEIL - 0.1;
  const mastM = steel(M, 0x9aa6b0, 1.2, { metal: 0.6 });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      P.box(mastM, dx + sx * 0.34, F, mz + sz * 0.22, 0.06, top - F, 0.06, { r: 0.004 });
  for (let k = 0; k < 7; k++) {
    const y = F + 0.3 + k * 0.36;
    P.box(mastM, dx, y, mz + 0.22, 0.7, 0.035, 0.035, { r: 0 });
    P.box(mastM, dx, y, mz - 0.22, 0.7, 0.035, 0.035, { r: 0 });
    P.box(mastM, dx, y + 0.18, mz + 0.22, 0.8, 0.03, 0.03, { rz: k % 2 ? 0.7 : -0.7, r: 0 });
  }
  P.box(M.solid(0x050607), dx, F, mz, 1.0, 0.008, 0.8, { r: 0 });
  P.span(
    M.textured('hazard', C.hazard, 0.4),
    dx - 0.58,
    dx + 0.58,
    F,
    F + 0.09,
    mz + 0.38,
    mz + 0.46,
    0.004,
  );
  P.span(
    M.textured('hazard', C.hazard, 0.4),
    dx - 0.58,
    dx + 0.58,
    F,
    F + 0.09,
    mz - 0.46,
    mz - 0.38,
    0.004,
  );
  P.tube(M.solid(0xc4ccd4, { metal: 0.8, rough: 0.35 }), dx, F + 0.01, mz, 0.11, 2.2, 8);
  for (let k = 0; k < 6; k++)
    P.tube(M.solid(0x707c86, { metal: 0.8 }), dx, F + 0.1 + k * 0.38, mz, 0.15, 0.06, 8);
  P.box(yellow, dx, F + 1.9, mz, 0.66, 0.5, 0.56, { r: 0.02 });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), dx, top - 0.25, mz, 0.54, 0.16, 0.48, { r: 0.01 });
  P.box(M.glow(0xffc060, 2.2), dx, F + 2.0, mz + 0.29, 0.22, 0.06, 0.01, { r: 0 });
  // A conveyor with ore carries the spoil away (both tiers; longer in tier 2).
  const cl = tier === 2 ? 2.6 : 1.7;
  const cxv = dx + 1.2 + cl / 2;
  P.box(steel(M, C.gunDark, 1.2), cxv, F + 0.34, zb(0.45), cl, 0.14, 0.5, { r: 0.01 });
  for (let k = 0; k < Math.floor(cl / 0.35); k++)
    P.blob(
      M.solid(0x9aa6b0, { metal: 0.5 }),
      cxv - cl / 2 + 0.2 + k * 0.35,
      F + 0.56,
      zb(0.45),
      0.12,
      0.8,
      0,
      k,
    );
  for (const x of [cxv - cl / 2 + 0.1, cxv + cl / 2 - 0.1])
    P.box(steel(M, C.gunDark, 1.2), x, F, zb(0.4), 0.14, 0.36, 0.4, { r: 0 });
  keyLight(c, dx + 0.5, -1.35, { color: 0xffe0b0, r: 1.3, intensity: 40, aim: [dx, F + 1.0, mz] });
  cageLamp(c, x1 - 1.0, 2.1, -D, 0xfff0d0, 3.4);
  if (tier === 2) cageLamp(c, W / 2, 2.2, -D, 0xfff0d0, 3.4);
};

// ---------------------------------------------------------------------------------------------
// Lab: the hero is a sealed sample chamber with a scanner bed, ringed by blue screens.
// ---------------------------------------------------------------------------------------------
function scope(c: Ctx, cx: number, y0: number, z: number): void {
  const { P, M } = c;
  const body = M.solid(0xc8cfd4, { metal: 0.3, rough: 0.4 });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), cx, y0, z, 0.36, 0.06, 0.3, { r: 0.01 });
  P.box(body, cx - 0.1, y0 + 0.06, z, 0.07, 0.4, 0.07, { r: 0.004 });
  P.b.add(body, new CylinderGeometry(0.045, 0.045, 0.42, 8), {
    p: [cx + 0.04, y0 + 0.36, z],
    r: [0, 0, 0.5],
  });
}

const lab: Builder = (c) => {
  const { P, M, n, tier, x0, x1 } = c;
  shell(c);
  const bz = zb(0.6);
  P.box(steel(M, 0x8a949c, 1.2, { metal: 0.3 }), (x0 + x1) / 2, F, bz, x1 - x0 - 0.5, 0.78, 0.6, {
    r: 0.01,
  });
  P.box(M.solid(0x24292f), (x0 + x1) / 2, F + 0.78, bz, x1 - x0 - 0.44, 0.05, 0.66, { r: 0.004 });
  c.slots.forEach((s, i) => {
    scope(c, s.a + 0.55, F + 0.83, bz);
    for (let k = 0; k < 4; k++)
      P.tube(
        M.glow([CY, 0x9ad8f0, 0xb8e8ff, CY][k] as number, 1.5),
        s.a + 1.0 + k * 0.12,
        F + 0.88,
        bz,
        0.035,
        0.26,
        6,
      );
    // Wall display with a graph.
    P.span(M.solid(C.gunDark), s.a + 0.4, s.a + 1.9, 1.45, 2.15, -D, -D + 0.07, 0.005);
    P.span(M.glow(CY, 0.9), s.a + 0.48, s.a + 1.82, 1.52, 2.07, -D + 0.07, -D + 0.09, 0);
    for (let k = 0; k < 6; k++)
      P.span(
        M.glow(0xe0f8ff, 2.0),
        s.a + 0.62 + k * 0.2,
        s.a + 0.74 + k * 0.2,
        1.57,
        1.57 + 0.14 + ((k * 5) % 4) * 0.09,
        -D + 0.09,
        -D + 0.1,
        0,
      );
    // The hero: a sealed sample chamber (tall glass, blue core) with a scanner bed in front of it.
    const hx = s.b - 0.85;
    P.tube(steel(M, C.gunDark, 1.2), hx, F, zb(0.7), 0.5, 0.18, 12);
    P.tube(M.glass(0xaadcec, 0.22), hx, F + 0.18, zb(0.7), 0.42, 1.6, 14);
    P.tube(M.glow(0x8ae0ff, 2.6), hx, F + 0.25, zb(0.7), 0.1, 1.4, 8);
    P.tube(M.glow(CY, 1.0), hx, F + 0.22, zb(0.7), 0.3, 1.45, 12);
    P.tube(steel(M, C.gunDark, 1.2), hx, F + 1.78, zb(0.7), 0.5, 0.14, 12);
    for (const y of [0.55, 1.15])
      P.tube(M.solid(C.steel, { metal: 0.7 }), hx, F + y, zb(0.7), 0.44, 0.04, 14);
    P.cone(M.beam(CY, 0.04), hx, F, zb(0.7) + 0.3, 0.9, 1.9, 16);
    if (n >= 2 && i % 2 === 0) {
      const bx = s.mid - 0.3;
      P.box(steel(M, 0xb4bcc2, 1.2, { metal: 0.3 }), bx, F + 0.3, -1.9, 1.5, 0.12, 0.5, {
        r: 0.03,
      });
      for (const sx of [-1, 1])
        P.box(steel(M, C.gunDark, 1.2), bx + sx * 0.55, F, -1.9, 0.12, 0.3, 0.4, { r: 0 });
      P.tube(steel(M, 0xc8ced4, 1.2, { metal: 0.3 }), bx + 0.25, F + 0.3, -1.9, 0.62, 0.0001, 4);
      P.box(steel(M, 0xc8ced4, 1.2, { metal: 0.3 }), bx + 0.25, F + 0.4, -1.9, 0.3, 0.7, 0.9, {
        r: 0.1,
      });
      P.box(M.glow(CY, 2.0), bx + 0.25, F + 0.72, -1.44, 0.25, 0.04, 0.02, { r: 0 });
    }
    keyLight(c, hx - 0.6, -1.5, {
      color: 0xdff0ff,
      r: 1.2,
      intensity: 34,
      aim: [hx, F + 0.7, zb(0.7)],
    });
  });
  cageLamp(c, x0 + 0.5, 2.3, -D, c.lamp, 2.2);
  if (tier === 2) {
    c.slots.forEach((s) => {
      P.tube(M.glass(0xaadcec, 0.3), s.a + 0.7, F, -1.95, 0.25, 0.9, 10);
      P.tube(M.glow(CY, 1.2), s.a + 0.7, F + 0.06, -1.95, 0.19, 0.65, 8);
      P.blob(M.glow(0xe0f4ff, 2.2), s.a + 0.7, F + 0.5, -1.95, 0.09, 1, 0);
    });
  }
};

// ---------------------------------------------------------------------------------------------
// Storage Depot (1 cell): tall pallet racks and a pallet lifter.
// ---------------------------------------------------------------------------------------------
const storageDepot: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const frame = steel(M, 0xa07a30, 1.2, { metal: 0.5 });
  const rx = x0 + 0.85;
  const z = zb(0.6);
  for (const sx of [-1, 1]) P.box(frame, rx + sx * 0.72, F, z, 0.07, 2.25, 0.07, { r: 0 });
  const cols = [0xb08a54, 0x7d8a5a, 0x9aa6b0, 0xb08a54];
  for (let l = 0; l < 4; l++) {
    const y = F + 0.22 + l * 0.56;
    P.box(frame, rx, y, z, 1.5, 0.06, 0.6, { r: 0 });
    crate(c, rx - 0.38, y + 0.06, z, 0.48, cols[l % 4] as number);
    crate(c, rx + 0.34, y + 0.06, z, 0.42 + (l % 2) * 0.05, cols[(l + 1) % 4] as number);
  }
  // A pallet of big crates and a hand pallet lifter.
  const px = x0 + 2.45;
  pallet(c, px, zb(0.8), 1.1, 0.85);
  crate(c, px - 0.25, F + 0.12, zb(0.8), 0.62, 0xb08a54, 0.05);
  crate(c, px + 0.3, F + 0.12, zb(0.8), 0.54, 0x7d8a5a, -0.05);
  crate(c, px, F + 0.58, zb(0.8), 0.5, 0x9aa6b0, 0.1);
  const jx = x1 - 0.3;
  P.box(M.solid(C.hazard, { rough: 0.6 }), jx, F + 0.05, zb(0.5) + 0.2, 0.3, 0.12, 0.6, {
    r: 0.01,
  });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), jx, F + 0.17, zb(0.5) - 0.05, 0.18, 0.7, 0.14, {
    rx: 0.35,
    r: 0.01,
  });
  board(c, x0 + 2.45, 2.0, 0.9, 0.35, CY);
  keyLight(c, x0 + 1.3, -1.35, { color: 0xffe8c0, r: 1.2, intensity: 32 });
  if (tier === 2) {
    P.span(steel(M, C.gunDark, 1.2), x0 + 0.1, x1 - 0.1, 2.52, 2.62, -1.7, -1.5, 0.005);
    P.box(M.solid(C.hazard), x0 + 1.9, 2.36, -1.6, 0.3, 0.16, 0.25, { r: 0.01 });
    P.tube(M.solid(0x20262c), x0 + 1.9, 1.85, -1.6, 0.018, 0.55, 4);
    P.box(M.solid(C.hazard), x0 + 1.9, 1.75, -1.6, 0.16, 0.1, 0.12, { r: 0 });
    crate(c, x1 - 0.85, F, zb(0.5), 0.46, 0x9aa6b0, 0.2);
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

/** Populate `P` with one room of `n` cells; returns its overhead spot lights. */
export function buildRoom(M: Mats, P: Parts, type: RoomTypeId, tier: Tier, n: number): Spot[] {
  const t: 1 | 2 = tier >= 2 ? 2 : 1;
  const c = makeCtx(
    P,
    M,
    n,
    t,
    ROOM_ACCENT[type],
    ROOM_LAMP[type],
    mulberry32(type.length * 131 + n * 17 + tier),
    type === 'command_bunker',
  );
  BUILDERS[type](c);
  void stool;
  void ConeGeometry;
  return c.spots;
}
