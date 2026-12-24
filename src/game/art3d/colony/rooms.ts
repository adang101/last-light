/**
 * The rooms aboard the *Ember*, tiers 1 to 3, any width: a prefab module set in its bay in the hull frame, one
 * lit interior each. Tier 3 (M4a, bought with Precursor salvage) is the tier 2 room refitted with salvaged
 * Aegis alloy (the shell's pearl inlay and tier pips, roomKit `refitShell`) plus each room's own refit below. Room ids are the save's (`command_bunker` is the Bridge, `mine_shaft` the
 * Salvage Bay, `storage_depot` the Storage Hold).
 */
import { ConeGeometry, CylinderGeometry } from 'three';
import type { RoomTypeId, Tier } from '../../../shared/colony/types';
import { shieldCapacitors } from '../../colony/art';
import { mulberry32 } from '../kit/noise';
import { Mats } from './mats';
import { paintEden } from './paint';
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
  pearl,
  pearlPlate,
  pendant,
  pipeRun,
  seam,
  shard,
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
  // M3e: the rooms that answer incidents.
  medbay: 0x8ec4a8,
  shield_array: 0x78aec8,
  sensor_suite: 0x6fb0c4,
  // M4b: military and craft rooms.
  barracks: 0xb4a060,
  training_range: 0xc4a04c,
  armory: 0x9aa07a,
  fabricator: 0x78aec8,
  foundry: 0xc8864a,
  // M4c: stand-ins until the art slice paints them.
  point_defense: 0x9aa07a,
  chapel: 0xcf9a62,
  // M4d: the Signal's rooms (the pixel art is the default look; the legacy bake borrows nearby builders): the Core's
  // quiet deep blue, the Comms Array's screen cyan.
  dampener_core: 0x3478cc,
  comms_array: 0x6fb0c4,
  // M4e: the ground war's rooms: pod-bay red, battery gold, hangar steel.
  drop_bay: 0xd0603c,
  weapons_deck: 0xe6b84a,
  hangar: 0x8fa3b8,
  // M4f (the pixel art is the default look; the legacy bake borrows nearby builders): sunset amber, relic teal.
  rec_deck: 0xe08a3c,
  precursor_vault: 0x4fc4b4,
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
  medbay: 0xeaf6f0,
  shield_array: 0xdbe8ff,
  sensor_suite: 0xa6dcff,
  barracks: 0xffa957,
  training_range: 0xdbe8ff,
  armory: 0xdbe8ff,
  fabricator: 0xe4f2ff,
  foundry: 0xffd8b0,
  point_defense: 0xdbe8ff,
  chapel: 0xffa957,
  dampener_core: 0xdbe8ff,
  comms_array: 0xa6dcff,
  drop_bay: 0xffb27a,
  weapons_deck: 0xffe08a,
  hangar: 0xcfe0f2,
  rec_deck: 0xffa957,
  precursor_vault: 0xe4f2ff,
};

type Builder = (c: Ctx) => void;

/** The one saturated accent inside rooms: cool cyan screens and holograms. */
const CY = 0x5cc8e8;

/** Depth centre for a fixture of depth d standing against the back wall. */
const zb = (d: number) => -D + 0.12 + d / 2;

// ---------------------------------------------------------------------------------------------
// Bridge (3 cells, id command_bunker): a forward viewport onto Eden, crew consoles, a holo-table and the
// captain's chair.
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

/** Eden through the Bridge viewport: the limb low in the frame, stars above. */
const viewport = (M: Ctx['M'], w: number, h: number) =>
  M.picture(`eden_${w}x${h}`, () =>
    paintEden({
      w,
      h,
      cx: w * 0.58,
      cy: h * 0.55 + w * 2.2,
      r: w * 2.2,
      coarse: 1,
      stars: 1.6,
      seed: 5,
    }),
  );

/** A wide armoured viewport on the back wall: frame, chamfered corners, mullions and faint glass. */
function viewportWindow(c: Ctx, x0: number, x1: number, y0: number, y1: number): void {
  const { P, M } = c;
  const z = -D;
  const frame = steel(M, C.gun, 1.2, { metal: 0.6 });
  const pw = Math.round((x1 - x0) * 64);
  const ph = Math.round((y1 - y0) * 64);
  P.span(viewport(M, pw, ph), x0, x1, y0, y1, z + 0.005, z + 0.015, 0);
  P.span(frame, x0 - 0.12, x1 + 0.12, y1, y1 + 0.14, z, z + 0.14, 0.008);
  P.span(frame, x0 - 0.12, x1 + 0.12, y0 - 0.14, y0, z, z + 0.14, 0.008);
  P.span(frame, x0 - 0.12, x0, y0, y1, z, z + 0.14, 0.008);
  P.span(frame, x1, x1 + 0.12, y0, y1, z, z + 0.14, 0.008);
  const wall = M.textured('panel', C.wall, 2.2, { rough: 0.65, metal: 0.35 });
  for (const [cx, cy, rz] of [
    [x0 + 0.1, y1 - 0.1, Math.PI / 4],
    [x1 - 0.1, y1 - 0.1, -Math.PI / 4],
    [x0 + 0.1, y0 + 0.1, -Math.PI / 4],
    [x1 - 0.1, y0 + 0.1, Math.PI / 4],
  ] as const)
    P.box(wall, cx, cy - 0.07, z + 0.03, 0.36, 0.14, 0.06, { rz, r: 0 });
  const panes = Math.max(2, Math.round((x1 - x0) / 1.6));
  for (let k = 1; k < panes; k++) {
    const mx = x0 + ((x1 - x0) * k) / panes;
    P.span(frame, mx - 0.05, mx + 0.05, y0, y1, z, z + 0.1, 0);
  }
  P.span(M.glass(0x9ab8d0, 0.1), x0, x1, y0, y1, z + 0.02, z + 0.03, 0);
  for (let bx = x0 + 0.2; bx < x1 - 0.1; bx += 0.45) {
    P.tube(M.solid(C.gunLight, { metal: 0.6 }), bx, y1 + 0.05, z + 0.14, 0.025, 0.02, 6);
    P.tube(M.solid(C.gunLight, { metal: 0.6 }), bx, y0 - 0.09, z + 0.14, 0.025, 0.02, 6);
  }
}

/** The captain's chair, seen from behind and a little to the side: high back, armrests with keypads. */
function captainChair(c: Ctx, cx: number, z: number): void {
  const { P, M } = c;
  const seat = M.solid(0x3a3430, { rough: 0.8 });
  const frame = steel(M, C.gun, 1.2, { metal: 0.6 });
  P.tube(steel(M, C.gunDark, 1.2), cx, F, z, 0.32, 0.08, 10);
  P.tube(frame, cx, F + 0.08, z, 0.08, 0.38, 8);
  P.box(frame, cx, F + 0.46, z, 0.72, 0.08, 0.62, { r: 0.02 });
  P.box(seat, cx, F + 0.54, z, 0.62, 0.1, 0.54, { r: 0.04 });
  P.box(frame, cx, F + 0.56, z + 0.29, 0.66, 0.9, 0.1, { rx: 0.12, r: 0.03 });
  P.box(seat, cx, F + 0.66, z + 0.33, 0.54, 0.76, 0.06, { rx: 0.12, r: 0.04 });
  for (const sx of [-1, 1]) {
    P.box(frame, cx + sx * 0.38, F + 0.6, z - 0.02, 0.1, 0.26, 0.5, { r: 0.01 });
    P.box(frame, cx + sx * 0.38, F + 0.86, z - 0.04, 0.14, 0.05, 0.56, { r: 0.01 });
    P.box(
      M.glow(sx < 0 ? CY : 0xd89a3a, 1.6),
      cx + sx * 0.38,
      F + 0.91,
      z - 0.18,
      0.08,
      0.01,
      0.14,
      {
        r: 0,
      },
    );
  }
}

const commandBunker: Builder = (c) => {
  const { P, M, W, tier } = c;
  shell(c);
  const mid = W / 2;
  // The forward viewport, flanked by two rows of screens.
  const vw = tier >= 2 ? 3.4 : 3.0;
  viewportWindow(c, mid - vw, mid + vw, 1.0, 2.45);
  for (const sx of [-1, 1])
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 2; i++) {
        const x = mid + sx * (vw + 0.75 + i * 0.95);
        const y = 1.15 + r * 0.62;
        P.span(
          M.solid(C.gunDark, { metal: 0.5 }),
          x - 0.42,
          x + 0.42,
          y,
          y + 0.52,
          -D,
          -D + 0.08,
          0.01,
        );
        P.span(
          M.glow(CY, 0.35 + ((i * 5 + r * 3) % 4) * 0.35),
          x - 0.37,
          x + 0.37,
          y + 0.05,
          y + 0.47,
          -D + 0.08,
          -D + 0.1,
          0,
        );
        if ((i + r) % 2)
          P.span(
            M.glow(0xe0f8ff, 2.0),
            x - 0.25,
            x + 0.05,
            y + 0.18,
            y + 0.21,
            -D + 0.1,
            -D + 0.11,
            0,
          );
      }
  // Helm and sensor consoles under the viewport, a row of crew stations at both sides.
  for (const sx of [-1, 1]) console_(c, mid + sx * 1.55, zb(0.55) + 0.05, 1.2, CY, 0.2);
  // The holo-table with Eden's hologram, slightly left of centre; the captain's chair to its right.
  const tz = -1.95;
  const hx = mid - 1.1;
  P.tube(steel(M, C.gunDark, 1.2), hx, F, tz, 0.55, 0.62, 12, 0.42);
  P.box(steel(M, C.gun, 1.2, { metal: 0.55 }), hx, F + 0.62, tz, 1.9, 0.1, 1.1, { r: 0.03 });
  P.box(M.solid(C.gunDark), hx, F + 0.72, tz, 1.66, 0.03, 0.92, { r: 0.004 });
  P.box(M.glow(CY, 1.8), hx, F + 0.75, tz, 1.5, 0.02, 0.8, { r: 0.004 });
  P.blob(M.glow(0x4fa8c8, 0.7), hx, F + 1.36, tz, 0.36, 1, 2);
  P.tube(M.glow(0xd8f6ff, 2.4), hx, F + 1.36, tz, 0.5, 0.012, 24);
  P.cone(M.beam(CY, 0.05), hx, F + 0.78, tz, 0.7, 0.45, 20);
  keyLight(c, hx, tz + 0.3, { color: 0xa6dcff, r: 1.2, intensity: 40, aim: [hx, F + 0.8, tz] });
  captainChair(c, mid + 1.0, -1.9);
  keyLight(c, mid + 1.0, -1.7, { color: 0xbfe4ff, r: 0.8, intensity: 16 });
  for (const sx of [-1, 1]) {
    console_(c, mid + sx * 4.55, zb(0.55) + 0.05, 0.9, CY, 0.6);
    serverRack(c, mid + sx * 5.6, 2.05);
    keyLight(c, mid + sx * 4.4, -1.6, { color: 0xbfe4ff, r: 0.9, intensity: 14 });
  }
  cables(c, c.x0 + 0.3, c.x1 - 0.3, 2.62);
  if (tier >= 2) {
    for (const sx of [-1, 1]) serverRack(c, mid + sx * 5.0, 1.75, sx < 0 ? 0xd89a3a : CY);
    P.blob(M.glow(0xb8ecff, 1.4), hx + 0.7, F + 1.0, tz, 0.08, 1, 0);
    P.cone(M.beam(CY, 0.04), hx, F + 0.78, tz, 1.0, 0.9, 20);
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
    bunk(c, s.a + 0.95, tier >= 2 ? 3 : 2, blankets[i % 3] as number);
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
    if (tier >= 2) {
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
  if (tier >= 2) {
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
  if (tier >= 2) {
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
  if (tier >= 2) pipeRun(c, x0 + 0.1, x1 - 0.1, 1.95, 0.07, 0x7a8a92);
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
  if (tier >= 2) {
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
      if (tier >= 2 && (k + s) % 3 === 0)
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
    const sh = tier >= 2 ? 4 : 3;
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
    if (tier >= 2) {
      P.box(steel(M, C.gunDark, 1.2), s.mid, F, -1.2, 0.5, 0.5, 0.4, { r: 0.01 });
      P.box(M.glow(CY, 1.6), s.mid, F + 0.3, -1.0, 0.3, 0.06, 0.01, { r: 0 });
    }
  });
  pipeRun(c, c.x0 + 0.1, c.x1 - 0.1, 2.3, 0.05, 0x5a9a8a, -D + 0.14);
};

// ---------------------------------------------------------------------------------------------
// Salvage Bay (id mine_shaft): a salvage claw on a gantry over a wreckage pit, a cutting rig and scrap.
// ---------------------------------------------------------------------------------------------
/** Twisted hull scrap: a few scorched plates and a bent beam piled at (cx, y0, z). */
function scrapPile(c: Ctx, cx: number, y0: number, z: number, s: number, seed: number): void {
  const { P, M } = c;
  const r = mulberry32(seed);
  const scrap = M.textured('scrap', 0x8a8478, 0.8, { rough: 0.7, metal: 0.5 });
  const rust = M.textured('scrap', 0x8a5a3c, 0.8, { rough: 0.8, metal: 0.3 });
  for (let k = 0; k < 5; k++)
    P.box(
      k % 2 ? rust : scrap,
      cx + (r() - 0.5) * s,
      y0,
      z + (r() - 0.5) * s * 0.5,
      0.25 + r() * 0.45 * s,
      0.04 + r() * 0.05,
      0.2 + r() * 0.3,
      { rz: (r() - 0.5) * 1.2, ry: r() * 3, rx: (r() - 0.5) * 0.6, r: 0 },
    );
  P.box(steel(M, 0x6c747c, 1.2, { metal: 0.6 }), cx, y0 + 0.05, z, 0.9 * s, 0.08, 0.08, {
    rz: (r() - 0.5) * 0.9,
    ry: r() * 2,
    r: 0,
  });
}

/** The wreckage pit (an open floor hatch with scrap in it) and the salvage claw on a gantry over it. */
function claw(c: Ctx, cx: number, big: boolean, salvage = false): void {
  const { P, M } = c;
  const z = zb(0.9) + 0.05;
  const hw = big ? 0.7 : 0.55;
  // The pit: a dark opening with hazard-striped coamings and scrap showing in it.
  P.box(M.solid(0x050607), cx, F, z, hw * 2, 0.008, 0.9, { r: 0 });
  for (const dz of [-0.5, 0.5])
    P.span(
      M.textured('hazard', C.hazard, 0.4),
      cx - hw - 0.08,
      cx + hw + 0.08,
      F,
      F + 0.1,
      z + dz - 0.04,
      z + dz + 0.04,
      0.004,
    );
  scrapPile(c, cx, F - 0.06, z, 1.1, 31);
  // Gantry: two legs and a cross beam under the ceiling, with a trolley.
  const leg = steel(M, 0x9aa6b0, 1.2, { metal: 0.6 });
  const top = CEIL - 0.25;
  for (const sx of [-1, 1]) {
    P.box(leg, cx + sx * (hw + 0.2), F, z - 0.4, 0.12, top - F, 0.12, { r: 0.006 });
    P.box(
      M.textured('hazard', C.hazard, 0.4),
      cx + sx * (hw + 0.2),
      F + 0.1,
      z - 0.33,
      0.12,
      0.3,
      0.01,
      { r: 0 },
    );
  }
  P.span(leg, cx - hw - 0.32, cx + hw + 0.32, top - 0.16, top, z - 0.48, z - 0.32, 0.01);
  const yellow = M.solid(0xd2a22e, { metal: 0.3, rough: 0.55 });
  P.box(yellow, cx - 0.1, top - 0.36, z - 0.4, 0.46, 0.22, 0.36, { r: 0.02 });
  P.tube(M.solid(0x1c2024), cx - 0.1, F + 1.35, z - 0.4, 0.02, top - 0.36 - F - 1.35, 4);
  // The claw head: a hub and four curved fingers gripping a torn plate.
  const hy = F + 1.0;
  const kx = cx - 0.1;
  const kz = z - 0.4;
  P.tube(yellow, kx, hy + 0.14, kz, 0.27, 0.24, 12);
  P.tube(M.solid(C.gunDark, { metal: 0.6 }), kx, hy + 0.38, kz, 0.1, 0.08, 8);
  P.tube(M.solid(C.gunDark, { metal: 0.6 }), kx, hy + 0.06, kz, 0.3, 0.08, 12);
  const finger = steel(M, 0x6a737c, 1.2, { metal: 0.6, rough: 0.45 });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const fx = kx + ca * 0.3;
    const fz = kz + sa * 0.3;
    P.box(finger, fx + ca * 0.05, hy - 0.36, fz + sa * 0.05, 0.09, 0.46, 0.09, {
      rz: ca * 0.3,
      rx: -sa * 0.3,
      r: 0.006,
    });
    P.box(finger, fx - ca * 0.04, hy - 0.62, fz - sa * 0.04, 0.08, 0.28, 0.08, {
      rz: -ca * 0.7,
      rx: sa * 0.7,
      r: 0.006,
    });
  }
  // Tier 3 lifts Precursor salvage: a pearl shell fragment with its seam, not a torn hull plate.
  if (salvage) shard(c, kx, hy - 0.62, kz, 0.3, 1);
  else
    P.box(
      M.textured('scrap', 0x7a5a44, 0.8, { rough: 0.8, metal: 0.3 }),
      kx,
      hy - 0.62,
      kz,
      0.62,
      0.42,
      0.08,
      {
        ry: 0.5,
        rz: 0.25,
        r: 0,
      },
    );
  P.box(M.glow(0xe0a030, 2.4), cx - 0.1, top - 0.2, z - 0.2, 0.1, 0.06, 0.02, { r: 0 });
}

/** A cutting table with a plate on it and an articulated plasma cutter throwing sparks. */
function cutter(c: Ctx, cx: number, salvage = false): void {
  const { P, M } = c;
  const z = zb(0.6) + 0.05;
  const legM = M.solid(C.gunDark, { metal: 0.5 });
  P.box(steel(M, 0x5a636c, 1.2, { metal: 0.6 }), cx, F + 0.62, z, 1.25, 0.08, 0.6, { r: 0.01 });
  for (let k = 0; k < 6; k++)
    P.box(M.solid(0x1c2024), cx - 0.5 + k * 0.2, F + 0.7, z, 0.04, 0.02, 0.56, { r: 0 });
  for (const sx of [-1, 1]) P.box(legM, cx + sx * 0.52, F, z, 0.08, 0.62, 0.5, { r: 0.004 });
  P.box(
    salvage ? pearl(M) : M.textured('scrap', 0x8a8478, 0.8, { rough: 0.7, metal: 0.5 }),
    cx - 0.05,
    F + 0.72,
    z,
    0.8,
    0.04,
    0.44,
    {
      ry: 0.12,
      r: 0,
    },
  );
  if (salvage) P.box(seam(M, 2.0), cx - 0.05, F + 0.765, z, 0.7, 0.006, 0.02, { ry: 0.12, r: 0 });
  // The arm: a base on the table's right end, two segments, a torch head with an orange glow.
  const ax = cx + 0.55;
  const arm = M.solid(0xc8cfd4, { metal: 0.3, rough: 0.45 });
  P.tube(legM, ax, F + 0.7, z - 0.15, 0.1, 0.12, 8);
  P.box(arm, ax - 0.05, F + 0.82, z - 0.15, 0.08, 0.5, 0.08, { rz: 0.35, r: 0.01 });
  P.box(arm, ax - 0.32, F + 1.22, z - 0.15, 0.4, 0.07, 0.07, { rz: -0.5, r: 0.01 });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), ax - 0.5, F + 0.92, z - 0.12, 0.07, 0.2, 0.07, {
    r: 0.01,
  });
  P.blob(M.glow(0xffb060, 4.0), ax - 0.5, F + 0.86, z - 0.1, 0.05, 1, 0);
  const r = mulberry32(7);
  for (let k = 0; k < 7; k++)
    P.box(
      M.glow(0xffc878, 3.0),
      ax - 0.5 + (r() - 0.3) * 0.5,
      F + 0.76 + r() * 0.18,
      z + 0.1 + r() * 0.2,
      0.05,
      0.012,
      0.012,
      {
        rz: (r() - 0.5) * 2,
        r: 0,
      },
    );
  c.spots.push({
    pos: [ax - 0.5, F + 1.3, z + 0.4],
    target: [ax - 0.5, F + 0.7, z],
    color: 0xffa050,
    intensity: 6,
    angle: 0.7,
  });
}

/** A wheeled scrap hopper with sorted plate. */
function hopper(c: Ctx, cx: number, full: boolean): void {
  const { P, M } = c;
  const z = -1.8;
  P.box(steel(M, 0x5d6650, 1.2, { metal: 0.4 }), cx, F + 0.12, z, 1.0, 0.6, 0.62, { r: 0.012 });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), cx, F + 0.72, z, 1.06, 0.06, 0.68, { r: 0 });
  P.box(M.solid(C.hazard), cx, F + 0.3, z + 0.32, 0.8, 0.06, 0.02, { r: 0 });
  for (const sx of [-1, 1])
    for (const dz of [-0.22, 0.22])
      P.tube(M.solid(C.gunDark, { metal: 0.6 }), cx + sx * 0.36, F, z + dz, 0.1, 0.1, 8);
  if (full) scrapPile(c, cx, F + 0.74, z, 0.8, 47);
}

const mineShaft: Builder = (c) => {
  const { P, M, W, n, tier, x0, x1 } = c;
  shell(c);
  // Salvaged plates leaning on the back wall and a tool board.
  const rnd = c.rnd;
  for (let k = 0; k < n; k++) {
    const px = x0 + 1.9 + k * 4.4 + rnd() * 0.4;
    if (px > x1 - 0.5) break;
    P.box(
      steel(M, k % 2 ? 0x5e646a : 0x6a6258, 1.2, { rough: 0.8, metal: 0.4 }),
      px,
      F,
      -D + 0.2,
      0.6 + rnd() * 0.3,
      0.8 + rnd() * 0.3,
      0.05,
      {
        rx: -0.18,
        rz: (rnd() - 0.5) * 0.2,
        r: 0,
      },
    );
  }
  const s0 = c.slots[0] as Slot;
  const salvage = tier >= 3;
  claw(c, s0.a + (n === 1 ? 0.85 : 1.2), n >= 2, salvage);
  keyLight(c, s0.a + 1.1, -1.45, {
    color: 0xffe0b0,
    r: 1.3,
    intensity: 40,
    aim: [s0.a + 1.1, F + 0.8, -2.0],
  });
  if (n === 1) {
    cutter(c, x1 - 0.75, salvage);
  } else {
    const s1 = c.slots[1] as Slot;
    cutter(c, s1.a + 1.0, salvage);
    hopper(c, s1.b - 0.7, true);
    keyLight(c, s1.a + 1.0, -1.4, { color: 0xfff0d0, r: 1.0, intensity: 24 });
    if (n >= 3) {
      const s2 = c.slots[2] as Slot;
      claw(c, s2.a + 1.2, true, salvage);
      hopper(c, s2.b - 0.7, false);
      keyLight(c, s2.a + 1.4, -1.45, { color: 0xffe0b0, r: 1.2, intensity: 30 });
    }
  }
  board(c, x1 - 0.9, 1.75, 0.8, 0.5);
  cageLamp(c, x1 - 1.0, 2.35, -D, 0xfff0d0, 3.0);
  if (tier >= 2) {
    cageLamp(c, W / 2, 2.35, -D, 0xfff0d0, 3.0);
    scrapPile(c, x0 + 0.5, F, -1.75, 0.6, 59);
  }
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
  if (tier >= 2) {
    c.slots.forEach((s) => {
      P.tube(M.glass(0xaadcec, 0.3), s.a + 0.7, F, -1.95, 0.25, 0.9, 10);
      P.tube(M.glow(CY, 1.2), s.a + 0.7, F + 0.06, -1.95, 0.19, 0.65, 8);
      P.blob(M.glow(0xe0f4ff, 2.2), s.a + 0.7, F + 0.5, -1.95, 0.09, 1, 0);
    });
  }
};

// ---------------------------------------------------------------------------------------------
// Storage Hold (1 cell, id storage_depot): tall cargo racks, a pallet of containers and a pallet lifter.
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
  if (tier >= 2) {
    P.span(steel(M, C.gunDark, 1.2), x0 + 0.1, x1 - 0.1, 2.52, 2.62, -1.7, -1.5, 0.005);
    P.box(M.solid(C.hazard), x0 + 1.9, 2.36, -1.6, 0.3, 0.16, 0.25, { r: 0.01 });
    P.tube(M.solid(0x20262c), x0 + 1.9, 1.85, -1.6, 0.018, 0.55, 4);
    P.box(M.solid(C.hazard), x0 + 1.9, 1.75, -1.6, 0.16, 0.1, 0.12, { r: 0 });
    if (tier >= 3) salvageCage(c, x1 - 0.8, zb(0.55));
    else crate(c, x1 - 0.85, F, zb(0.5), 0.46, 0x9aa6b0, 0.2);
  }
};

// ---------------------------------------------------------------------------------------------
// Medbay (1-3 cells): sick-bay beds against the back wall (one per cell at tier 1, two at tier 2) with a
// vitals monitor each, a curtain rail, a medical cabinet with the green cross. Bed spots follow MEDBAY_BED.
// ---------------------------------------------------------------------------------------------
/** Medic green: the medical cross and the vitals trace (never a red cross). */
const MED = 0x3fe07c;

function bed(c: Ctx, cx: number, len: number): void {
  const { P, M } = c;
  const z = zb(0.75);
  const frame = steel(M, 0xb4bcc2, 1.2, { metal: 0.4, rough: 0.45 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  // Legs on casters, the frame, a pale mattress, the sheet and the pillow (the pillow end on the left).
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      P.box(dark, cx + sx * (len / 2 - 0.08), F + 0.06, z + sz * 0.3, 0.05, 0.36, 0.05, { r: 0 });
      P.tube(M.solid(C.black), cx + sx * (len / 2 - 0.08), F, z + sz * 0.3, 0.05, 0.06, 6);
    }
  P.box(frame, cx, F + 0.42, z, len, 0.08, 0.72, { r: 0.02 });
  P.box(M.solid(0xd8dcd6, { rough: 0.9 }), cx, F + 0.5, z, len - 0.06, 0.1, 0.66, { r: 0.04 });
  P.box(
    M.textured('weave', 0x8fb0a0, 0.5, { rough: 0.95 }),
    cx + len * 0.12,
    F + 0.58,
    z,
    len * 0.7,
    0.05,
    0.7,
    {
      r: 0.02,
    },
  );
  P.box(M.solid(0xeeeee6, { rough: 0.9 }), cx - len / 2 + 0.24, F + 0.6, z, 0.34, 0.09, 0.44, {
    r: 0.04,
  });
  // Raised headboard with a rail, and a foot rail.
  P.box(frame, cx - len / 2 + 0.03, F + 0.42, z, 0.06, 0.5, 0.7, { r: 0.01 });
  P.box(frame, cx + len / 2 - 0.03, F + 0.42, z, 0.05, 0.28, 0.7, { r: 0.01 });
  // An IV stand at the head, its bag glowing faintly.
  const ix = cx - len / 2 - 0.12;
  P.tube(dark, ix, F, z + 0.2, 0.14, 0.03, 8);
  P.tube(M.solid(C.steel, { metal: 0.7 }), ix, F + 0.03, z + 0.2, 0.015, 1.45, 6);
  P.box(M.glass(0xd8f0e8, 0.55), ix, F + 1.2, z + 0.2, 0.12, 0.18, 0.04, { r: 0.02 });
  // The vitals monitor on the back wall over the bed: a dark screen with a medic-green trace.
  const mx = cx - len * 0.18;
  P.span(M.solid(C.gunDark, { metal: 0.4 }), mx - 0.3, mx + 0.3, 1.45, 1.85, -D, -D + 0.08, 0.01);
  P.span(M.solid(0x0c1a14), mx - 0.26, mx + 0.26, 1.49, 1.81, -D + 0.08, -D + 0.09, 0);
  const pts = [0, 0, 0.08, -0.07, 0.16, 0, 0, 0];
  for (let k = 0; k < pts.length - 1; k++)
    P.span(
      M.glow(MED, 2.2),
      mx - 0.22 + k * 0.064,
      mx - 0.16 + k * 0.064,
      1.64 + (pts[k] as number),
      1.66 + (pts[k] as number),
      -D + 0.09,
      -D + 0.1,
      0,
    );
  P.span(M.glow(CY, 1.4), mx + 0.08, mx + 0.22, 1.52, 1.55, -D + 0.09, -D + 0.1, 0);
}

const medbay: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const rail = M.solid(C.gunLight, { metal: 0.6 });
  c.slots.forEach((s) => {
    // Tier 3 treats 3 patients a cell: two shorter beds and an upright regeneration pod (MEDBAY_BED).
    const beds = tier >= 3 ? [0.68, 1.92] : tier >= 2 ? [0.95, 2.75] : [1.6];
    const len = tier >= 3 ? 1.1 : tier >= 2 ? 1.5 : 1.7;
    for (const off of beds) {
      bed(c, s.a + off, len);
      keyLight(c, s.a + off, -1.5, { color: c.lamp, r: 0.9, intensity: 22 });
    }
    // A curtain rail along the cell with the curtain drawn back to one end.
    P.span(rail, s.a + 0.15, s.b - 0.15, 2.45, 2.48, -1.35, -1.32, 0);
    const cx0 = tier >= 2 ? s.a + 1.75 : s.b - 0.75;
    if (tier >= 3) regenPod(c, s.a + 2.82);
    else
      for (let k = 0; k < 4; k++)
        P.box(
          M.textured('weave', 0xa8bcae, 0.4, { rough: 0.95 }),
          cx0 + k * 0.1,
          1.2,
          -1.34,
          0.1,
          1.25,
          0.05,
          {
            rz: (k % 2 ? 1 : -1) * 0.03,
            r: 0.02,
          },
        );
    if (tier === 1) {
      // The medical cabinet: white steel doors with the green cross, a supply shelf above.
      const kx = s.b - 0.45;
      P.box(steel(M, 0xc8cfd0, 1.2, { metal: 0.3, rough: 0.5 }), kx, F, zb(0.45), 0.6, 1.3, 0.45, {
        r: 0.01,
      });
      P.box(M.glow(MED, 1.6), kx, F + 0.95, zb(0.45) + 0.23, 0.2, 0.06, 0.01, { r: 0 });
      P.box(M.glow(MED, 1.6), kx, F + 0.88, zb(0.45) + 0.23, 0.06, 0.2, 0.01, { r: 0 });
      P.span(
        M.solid(C.gunDark, { metal: 0.5 }),
        kx - 0.35,
        kx + 0.35,
        1.9,
        1.94,
        -D,
        -D + 0.3,
        0.005,
      );
      for (let k = 0; k < 3; k++)
        P.box(
          M.solid([0xd8d4c8, 0x8fb0a0, 0xc8cfd0][k] as number),
          kx - 0.2 + k * 0.2,
          1.94,
          -D + 0.16,
          0.14,
          0.16,
          0.18,
          {
            r: 0.02,
          },
        );
    }
  });
  // A wall cross by the door: the room reads as the Medbay at a glance.
  const wx = x0 + 0.35;
  P.span(M.solid(0xe8ece6, { rough: 0.6 }), wx - 0.2, wx + 0.2, 1.75, 2.15, -D, -D + 0.04, 0.01);
  P.span(M.glow(MED, 1.8), wx - 0.14, wx + 0.14, 1.92, 1.98, -D + 0.04, -D + 0.05, 0);
  P.span(M.glow(MED, 1.8), wx - 0.03, wx + 0.03, 1.81, 2.09, -D + 0.04, -D + 0.05, 0);
  cables(c, x0 + 0.3, x1 - 0.3, 2.62);
  if (tier >= 2) {
    // A surgical lamp on an arm over the first bed and an instrument cart.
    const s0 = c.slots[0] as Slot;
    const lx = s0.a + 0.95;
    P.tube(M.solid(C.gunDark, { metal: 0.5 }), lx, 2.3, -2.05, 0.03, CEIL - 2.3, 6);
    P.tube(steel(M, 0xd8dcd6, 1.2, { metal: 0.3 }), lx, 2.15, -2.05, 0.3, 0.15, 14, 0.12);
    P.tube(M.glow(0xf4fbff, 3.2), lx, 2.12, -2.05, 0.24, 0.03, 14);
    const tx = s0.a + 1.85;
    P.box(steel(M, 0xb4bcc2, 1.2, { metal: 0.4 }), tx, F + 0.62, -1.75, 0.5, 0.05, 0.36, {
      r: 0.01,
    });
    P.box(M.solid(C.gunDark, { metal: 0.5 }), tx, F, -1.75, 0.04, 0.62, 0.04, { r: 0 });
    P.box(M.glow(CY, 1.2), tx - 0.1, F + 0.67, -1.75, 0.14, 0.02, 0.1, { r: 0 });
  }
};

// ---------------------------------------------------------------------------------------------
// Shield Array (2 cells): the hero is the projector coil (stacked rings round a cyan focus, aimed up through
// the ceiling at the hull plating), flanked by the two charge capacitors that `colonyKeys.shieldCharge` lights
// (they bake dark here: SHIELD_CAPACITORS), a field console and bus bars.
// ---------------------------------------------------------------------------------------------
/** Model x of a point drawn at nominal px `px` when it stands at depth z (the room's oblique shear). */
const modelX = (px: number, z: number) => px / 40 - -z * 0.16;

function capacitor(c: Ctx, px: number): void {
  const { P, M } = c;
  const z = -1.6;
  const x = modelX(px, z);
  const cage = steel(M, C.gun, 1.2, { metal: 0.65 });
  P.tube(steel(M, C.gunDark, 1.2), x, F, z, 0.36, 0.18, 12);
  P.tube(M.glass(0x86a8b8, 0.3), x, F + 0.18, z, 0.24, 1.3, 14);
  P.tube(M.solid(0x1a2430, { metal: 0.4, rough: 0.3 }), x, F + 0.22, z, 0.12, 1.22, 10);
  P.tube(steel(M, C.gunDark, 1.2), x, F + 1.48, z, 0.3, 0.14, 12, 0.2);
  for (const y of [0.45, 0.85, 1.25]) P.tube(cage, x, F + y, z, 0.27, 0.035, 14);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    P.box(cage, x + Math.cos(a) * 0.27, F + 0.18, z + Math.sin(a) * 0.27, 0.03, 1.3, 0.03, {
      r: 0,
    });
  }
  // Bus bar up into the ceiling and the status lamp housing on the plinth's front.
  P.box(
    M.solid(0xb07a3a, { metal: 0.7, rough: 0.35 }),
    x,
    F + 1.62,
    z,
    0.08,
    CEIL - F - 1.62,
    0.08,
    { r: 0 },
  );
  P.box(M.solid(C.black), x, F + 0.05, z + 0.36, 0.14, 0.1, 0.02, { r: 0.004 });
}

const shieldArray: Builder = (c) => {
  const { P, M, W, tier, x0, x1 } = c;
  shell(c);
  const mid = W / 2;
  pipeRun(c, x0 + 0.1, x1 - 0.1, 0.9, 0.07, 0x6c7a80);
  // The projector: a heavy base, three stacked coil rings narrowing upward round a cyan focus, a collimator
  // collar into the ceiling.
  const z = -1.95;
  P.tube(steel(M, C.gunDark, 1.2), mid, F, z, 0.85, 0.32, 14, 0.72);
  P.tube(M.textured('hazard', C.hazard, 0.5, { rough: 0.7 }), mid, F, z, 0.95, 0.012, 24);
  P.tube(M.glow(CY, 3.6), mid, F + 0.32, z, 0.14, 1.65, 10);
  P.cone(M.beam(CY, 0.05), mid, F + 0.3, z, 0.7, 2.3, 18);
  const rings = tier >= 3 ? 5 : tier >= 2 ? 4 : 3;
  for (let k = 0; k < rings; k++) {
    const y = F + 0.5 + k * (1.3 / rings);
    const r = 0.62 - k * 0.09;
    P.tube(steel(M, 0x9aa6b0, 1.2, { metal: 0.75, rough: 0.35 }), mid, y, z, r, 0.12, 20);
    P.tube(M.solid(0xb07a3a, { metal: 0.75, rough: 0.4 }), mid, y + 0.12, z, r - 0.04, 0.05, 20);
    P.tube(M.glow(CY, 1.8), mid, y + 0.04, z, r + 0.01, 0.02, 20);
  }
  for (const s of [-1, 1])
    P.box(steel(M, C.gun, 1.2, { metal: 0.6 }), mid + s * 0.58, F + 0.3, z, 0.1, 1.55, 0.14, {
      rz: -s * 0.18,
      r: 0.01,
    });
  P.tube(steel(M, C.gunDark, 1.2), mid, F + 2.0, z, 0.42, CEIL - F - 2.0, 14, 0.55);
  P.tube(M.glow(0xe8fbff, 3.2), mid, F + 1.96, z, 0.2, 0.04, 12);
  keyLight(c, mid, -1.55, { color: 0xcfe8ff, r: 1.2, intensity: 34, aim: [mid, F + 0.9, z] });
  // The capacitors (dark here; the charge overlay lights them).
  for (const p of shieldCapacitors(tier)) capacitor(c, p.x);
  // The field console between them, with the coverage plot.
  console_(c, mid + 1.55, -1.95, 0.85, CY, 0.4);
  console_(c, mid - 1.55, -1.95, 0.85, CY, 0.2);
  board(c, mid - 1.55, 1.7, 0.9, 0.5, CY);
  board(c, mid + 1.55, 1.7, 0.9, 0.5);
  cables(c, x0 + 0.3, x1 - 0.3, 2.62);
  if (tier >= 2) {
    // (tier 3's reserve capacitor stands where the right breaker would)
    for (const s of tier >= 3 ? [-1] : [-1, 1]) {
      P.box(steel(M, C.oliveDark, 1.2), mid + s * 2.6, F, zb(0.4), 0.3, 1.4, 0.36, { r: 0.01 });
      P.box(M.glow(CY, 2.0), mid + s * 2.6, F + 1.1, zb(0.4) + 0.19, 0.16, 0.05, 0.01, { r: 0 });
    }
  }
};

// ---------------------------------------------------------------------------------------------
// Sensor Suite (1 cell): the hero is the plot scope, a round radar screen on the back wall with a sweep and
// contacts, under the phased-array mast that rises through the ceiling; two operator stations.
// ---------------------------------------------------------------------------------------------
const sensorSuite: Builder = (c) => {
  const { P, M, W, tier, x0, x1 } = c;
  shell(c);
  const mid = W / 2;
  // The scope: a bezel ring, a dark face, range rings, the sweep wedge and a handful of contacts.
  const sx = mid - 0.3;
  const sy = 1.65;
  const zf = -D + 0.06;
  P.b.add(steel(M, C.gunDark, 1.2, { metal: 0.5 }), new CylinderGeometry(0.72, 0.72, 0.1, 28), {
    p: [sx, sy, -D + 0.05],
    r: [Math.PI / 2, 0, 0],
  });
  P.b.add(M.solid(0x061418), new CylinderGeometry(0.64, 0.64, 0.02, 28), {
    p: [sx, sy, zf + 0.06],
    r: [Math.PI / 2, 0, 0],
  });
  for (const r of [0.22, 0.42, 0.6])
    P.b.add(M.glow(CY, 0.9), new CylinderGeometry(r, r, 0.004, 28, 1, true), {
      p: [sx, sy, zf + 0.075],
      r: [Math.PI / 2, 0, 0],
    });
  P.b.add(M.glow(0x9fe8ff, 1.4), new ConeGeometry(0.62, 0.005, 3, 1, false, 0, 0.7), {
    p: [sx, sy, zf + 0.078],
    r: [Math.PI / 2, 0.4, 0],
  });
  for (const [dx, dy, col] of [
    [0.3, 0.2, 0xd89a3a],
    [-0.35, -0.12, CY],
    [0.1, -0.42, 0xff6a5a],
  ] as const)
    P.blob(M.glow(col, 3.0), sx + dx, sy + dy, zf + 0.09, 0.04, 1, 0);
  // The phased-array mast: a tall panel rising from behind the scope into the ceiling, with emitter tiles.
  const mx = mid + 1.25;
  P.box(steel(M, C.gun, 1.2, { metal: 0.6 }), mx, F, -2.3, 0.5, CEIL - F, 0.24, { r: 0.01 });
  for (let k = 0; k < 6; k++)
    P.box(
      M.solid(0x5a6a78, { metal: 0.6, rough: 0.35 }),
      mx,
      F + 0.9 + k * 0.28,
      -2.17,
      0.38,
      0.22,
      0.02,
      { r: 0.004 },
    );
  for (let k = 0; k < 6; k++)
    P.box(
      M.glow(k % 2 ? CY : 0x6fb87a, 1.6),
      mx + 0.14,
      F + 0.95 + k * 0.28,
      -2.15,
      0.04,
      0.03,
      0.01,
      { r: 0 },
    );
  // Two operator stations with stools and a headset on a hook.
  console_(c, mid - 1.1, -1.9, 0.95, CY, 0.4);
  console_(c, mid + 0.45, -1.9, 0.95, CY, 0.2);
  stool(c, mid - 1.1, -1.35);
  stool(c, mid + 0.45, -1.35);
  serverRack(c, x0 + 0.4, 1.9, CY);
  keyLight(c, sx, -1.6, { color: c.lamp, r: 1.1, intensity: 26, aim: [sx, sy, -D] });
  cables(c, x0 + 0.3, x1 - 0.3, 2.62);
  if (tier >= 2) {
    // A plotting board of the Ember's passes over the Vigils, with two amber tracks.
    board(c, x0 + 0.65, 2.2, 0.8, 0.5, CY);
    P.span(M.glow(0xd89a3a, 1.8), x0 + 0.33, x0 + 0.97, 2.5, 2.52, -D + 0.08, -D + 0.09, 0);
    P.span(M.glow(0xd89a3a, 1.8), x0 + 0.33, x0 + 0.97, 2.36, 2.38, -D + 0.08, -D + 0.09, 0);
  }
};

// ---------------------------------------------------------------------------------------------
// Tier 3 refits (M4a): what each room gains on top of its tier 2 kit. The theme is salvage: pearl Aegis alloy
// with a thin teal seam worked into human kit, never a whole alien room.
// ---------------------------------------------------------------------------------------------
/** The Medbay's regeneration pod: an upright glass capsule on a plinth, a pale green fill and a face window. */
function regenPod(c: Ctx, x: number): void {
  const { P, M } = c;
  const z = zb(0.6);
  P.tube(steel(M, C.gunDark, 1.2), x, F, z, 0.3, 0.16, 14);
  P.tube(pearl(M), x, F + 0.16, z, 0.28, 0.06, 14);
  P.tube(M.glass(0xbfe8d4, 0.3), x, F + 0.22, z, 0.25, 1.25, 16);
  P.tube(M.glow(0x9fe0b8, 0.8), x, F + 0.26, z, 0.19, 1.15, 12);
  // The patient's silhouette and the face window.
  P.blob(M.solid(0x3a4a44, { rough: 0.9 }), x, F + 0.8, z, 0.13, 3.2, 1);
  P.box(M.glow(0xeafff2, 1.6), x, F + 1.2, z + 0.25, 0.2, 0.1, 0.01, { r: 0.02 });
  P.tube(steel(M, C.gunDark, 1.2), x, F + 1.47, z, 0.3, 0.14, 14, 0.22);
  P.tube(seam(M, 1.6), x, F + 1.45, z, 0.29, 0.02, 14);
  for (const a of [0.6, 2.5, 4.2])
    P.box(
      steel(M, C.gun, 1.2, { metal: 0.6 }),
      x + Math.cos(a) * 0.26,
      F + 0.22,
      z + Math.sin(a) * 0.26,
      0.03,
      1.25,
      0.03,
      { r: 0 },
    );
  P.box(M.glow(0x3fe07c, 2.0), x, F + 0.08, z + 0.3, 0.16, 0.03, 0.01, { r: 0 });
}

/** The Storage Hold's salvage cage: a locked mesh cage of sorted Precursor shards, lit from inside. */
function salvageCage(c: Ctx, x: number, z: number): void {
  const { P, M } = c;
  const w = 0.62;
  const h = 1.0;
  const d = 0.5;
  P.box(steel(M, C.gunDark, 1.2), x, F, z, w + 0.06, 0.08, d + 0.06, { r: 0.01 });
  P.tube(M.glow(0x2fe0cc, 0.6), x, F + 0.08, z, 0.22, 0.01, 12);
  shard(c, x - 0.12, F + 0.22, z, 0.16, 0);
  shard(c, x + 0.13, F + 0.18, z + 0.05, 0.13, 2);
  shard(c, x, F + 0.55, z - 0.05, 0.14, 3);
  const bar = M.solid(C.gunLight, { metal: 0.6 });
  for (let k = 0; k <= 6; k++) {
    const bx = x - w / 2 + (k * w) / 6;
    P.box(bar, bx, F + 0.08, z + d / 2, 0.02, h, 0.02, { r: 0 });
  }
  for (const y of [0.5, 1.0])
    P.box(bar, x, F + 0.06 + y * (h - 0.02), z + d / 2, w, 0.03, 0.03, { r: 0 });
  P.box(steel(M, C.gun, 1.2), x, F + 0.08 + h, z, w + 0.06, 0.07, d + 0.06, { r: 0.01 });
  P.box(M.solid(C.hazard), x + w / 2 - 0.08, F + 0.6, z + d / 2 + 0.02, 0.08, 0.12, 0.02, { r: 0 });
  keyLight(c, x, z + 0.4, { color: 0xbff4ec, r: 0.5, intensity: 6, aim: [x, F + 0.4, z] });
}

const quartersRefit: Builder = (c) => {
  const { P, M } = c;
  const curtain = M.textured('weave', 0x5c5242, 0.5, { rough: 0.95 });
  c.slots.forEach((s) => {
    const bx = s.a + 0.95;
    // Privacy curtains drawn back at each bunk's foot, a warm reading lamp at each berth's head.
    P.box(curtain, bx + 0.74, F + 0.15, zb(0.8) + 0.43, 0.14, 1.95, 0.05, { r: 0.02 });
    P.box(curtain, bx + 0.6, F + 0.15, zb(0.8) + 0.45, 0.08, 1.95, 0.04, { rz: 0.03, r: 0.02 });
    for (let l = 0; l < 3; l++) {
      const y = F + 0.22 + l * 0.6 + 0.38;
      P.box(M.solid(C.gunDark, { metal: 0.5 }), bx - 0.62, y, zb(0.8) - 0.3, 0.1, 0.06, 0.08, {
        r: 0.004,
      });
      P.box(M.glow(0xffb866, 2.6), bx - 0.62, y - 0.01, zb(0.8) - 0.26, 0.07, 0.02, 0.03, { r: 0 });
    }
    // A pearl-trimmed family screen over the lockers and a plant from Hydroponics on top of them.
    pearlPlate(c, s.a + 1.95, s.a + 3.05, 2.42, 2.56);
    P.tube(M.solid(0x6a4c38, { rough: 0.8 }), s.a + 2.2, F + 1.2, zb(0.42), 0.09, 0.14, 8, 0.11);
    P.blob(M.solid(0x5f9a50, { rough: 0.9 }), s.a + 2.2, F + 1.43, zb(0.42), 0.15, 1.1, 1, 0.4);
    // A rug on the deck plates.
    P.span(
      M.textured('weave', 0x4a3a32, 0.4, { rough: 0.95 }),
      s.a + 0.25,
      s.a + 1.75,
      F,
      F + 0.008,
      -1.7,
      -0.9,
      0,
    );
  });
};

const messHallRefit: Builder = (c) => {
  const { P, M, x0, x1 } = c;
  const cw = 3.3;
  const cx = x0 + 0.25 + cw / 2;
  const z = zb(0.6);
  // Heat lamps and steam over the serving line.
  for (let k = 0; k < 4; k++) {
    const x = cx - cw / 2 + 0.45 + k * 0.78;
    P.box(M.glow(0xffa860, 2.4), x, 1.56, zb(0.5) + 0.1, 0.3, 0.03, 0.12, { r: 0 });
    P.cone(M.beam(0xffe8d0, 0.05), x, F + 1.02, z, 0.16, 0.5, 8);
  }
  // A hot drinks urn bank against the back wall at the far end, pearl-capped.
  const ux = x1 - 1.45;
  for (let k = 0; k < 2; k++) {
    P.tube(
      steel(M, 0xa4adb4, 1.2, { metal: 0.7 }),
      ux + k * 0.42,
      F + 0.85,
      zb(0.4),
      0.17,
      0.55,
      12,
    );
    P.tube(pearl(M), ux + k * 0.42, F + 1.4, zb(0.4), 0.17, 0.08, 12, 0.08);
    P.box(M.glow(0xd89a3a, 2.0), ux + k * 0.42, F + 1.05, zb(0.4) + 0.18, 0.06, 0.04, 0.01, {
      r: 0,
    });
  }
  P.box(steel(M, C.gunDark, 1.2), ux + 0.21, F, zb(0.4), 1.0, 0.85, 0.45, { r: 0.01 });
  // Pendants over the tables.
  const tx = x0 + cw + 0.9 + 1.5;
  for (const x of [tx - 1.75, tx, tx + 2.75]) pendant(c, x, zb(0.62) - 0.05, 2.45);
  pearlPlate(c, x1 - 0.55 - 4.1, x1 - 0.55 - 2.7, 2.25, 2.37);
};

const reactorRefit: Builder = (c) => {
  const { P, M, W, n, x0, x1 } = c;
  const mid = W / 2;
  const cx = mid - (n === 1 ? 0.1 : 0);
  const k = n === 1 ? 0.85 : 1.05;
  const z = -1.95;
  // A Precursor containment collar round the core: two pearl bands with teal seams, and a brighter heart.
  for (const y of [0.62, 1.32]) {
    P.tube(pearl(M), cx, F + 0.33 + y * k, z, 0.62 * k, 0.12, 22);
    P.tube(seam(M, 2.2), cx, F + 0.38 + y * k, z, 0.63 * k, 0.025, 22);
  }
  P.tube(M.glow(0xf0fbff, 6.0), cx, F + 0.6 * k, z, 0.1 * k, 1.0 * k, 8);
  // Heat-exchanger fins on the back wall at both ends.
  for (const ex of [x0 + 0.45, x1 - 0.45])
    for (let f = 0; f < 6; f++)
      P.box(
        steel(M, 0x7a8890, 1.2, { metal: 0.7 }),
        ex - 0.25 + f * 0.1,
        1.4,
        -D + 0.12,
        0.03,
        0.9,
        0.2,
        { r: 0 },
      );
  pearlPlate(c, mid - 1.4, mid + 1.4, 2.62, 2.72);
};

const hydroponicsRefit: Builder = (c) => {
  const { P, M } = c;
  const leaf = [0x4f8a48, 0x6a9e4a, 0x3f7a46];
  const fruit = [0xd8b040, 0xb8503a, 0xe0c060];
  c.slots.forEach((s, i) => {
    // A vine trellis over the racks with fruit, and misting heads on the bar.
    const y = 2.72;
    P.span(
      steel(M, C.gun, 1.2, { metal: 0.6 }),
      s.a + 0.15,
      s.a + 3.05,
      y,
      y + 0.05,
      zb(0.7) - 0.05,
      zb(0.7) + 0.05,
      0.004,
    );
    for (let k = 0; k < 9; k++) {
      const x = s.a + 0.25 + k * 0.34;
      P.blob(
        M.solid(leaf[(k + i) % 3] as number, { rough: 0.9 }),
        x,
        y - 0.12 - (k % 2) * 0.08,
        zb(0.7) + 0.08,
        0.13,
        1.2,
        0,
        k,
      );
      if (k % 3 === 1)
        P.blob(
          M.solid(fruit[(k + i) % 3] as number, { rough: 0.6 }),
          x + 0.06,
          y - 0.3,
          zb(0.7) + 0.15,
          0.05,
          1.2,
          0,
        );
    }
    for (const x of [s.a + 0.85, s.a + 2.35]) {
      P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, y - 0.1, zb(0.7) + 0.1, 0.03, 0.1, 6);
      P.cone(M.beam(0xd8f4ff, 0.06), x, y - 0.55, zb(0.7) + 0.1, 0.22, 0.45, 10);
    }
    // The nutrient tank runs on a salvaged pearl dosing collar.
    const tx = s.w > 3.5 ? s.b - 0.4 : s.b - 0.15;
    P.tube(pearl(M), tx, F + 1.25, zb(0.5), 0.33, 0.1, 14);
    P.tube(seam(M, 1.6), tx, F + 1.29, zb(0.5), 0.335, 0.02, 14);
  });
};

const mineShaftRefit: Builder = (c) => {
  const { P, M, n, x1 } = c;
  // A glass containment case of sorted shards on the back wall by the tool board.
  const wx = x1 - 1.95;
  P.span(steel(M, C.gunDark, 1.2), wx - 0.4, wx + 0.4, 1.55, 2.25, -D, -D + 0.24, 0.01);
  P.span(M.glass(0xbfe0e8, 0.25), wx - 0.36, wx + 0.36, 1.59, 2.21, -D + 0.24, -D + 0.26, 0);
  P.span(M.glow(0x2fe0cc, 0.5), wx - 0.34, wx + 0.34, 1.6, 1.62, -D + 0.05, -D + 0.22, 0);
  shard(c, wx - 0.16, 1.75, -D + 0.13, 0.11, 0);
  shard(c, wx + 0.14, 1.78, -D + 0.13, 0.1, 2);
  shard(c, wx, 2.02, -D + 0.13, 0.09, 1);
  if (n >= 2) {
    const s1 = c.slots[1] as Slot;
    shard(c, s1.b - 0.7, F + 0.86, -1.8, 0.16, 2);
  }
};

const labRefit: Builder = (c) => {
  const { P, M, n } = c;
  // The research board over each sample chamber: the four trees' bars (Doctrine, Life Sciences, Precursor,
  // Signals), and an artifact under study in a field cradle where no scanner bed stands.
  const trees = [0xd8b25a, 0x6fd39a, 0xe0823a, 0x8fe3ff];
  c.slots.forEach((s, i) => {
    const bx = s.b - 1.25;
    P.span(M.solid(C.gunDark), bx - 0.05, bx + 0.85, 2.3, 2.75, -D, -D + 0.07, 0.005);
    trees.forEach((col, k) =>
      P.span(
        M.glow(col, 1.1),
        bx + 0.04 + k * 0.2,
        bx + 0.18 + k * 0.2,
        2.36,
        2.42 + ((k * 3 + i) % 4) * 0.07,
        -D + 0.07,
        -D + 0.09,
        0,
      ),
    );
    if (n === 1 || i % 2 === 1) {
      const ax = s.mid - 0.35;
      const az = -1.95;
      P.tube(steel(M, C.gunDark, 1.2), ax, F, az, 0.34, 0.42, 14, 0.28);
      P.tube(pearl(M), ax, F + 0.42, az, 0.3, 0.05, 14);
      P.tube(seam(M, 2.4), ax, F + 0.47, az, 0.24, 0.015, 16);
      P.cone(M.beam(0x2fe0cc, 0.05), ax, F + 0.47, az, 0.3, 0.8, 14);
      shard(c, ax, F + 0.95, az, 0.15, 3);
      P.tube(M.glow(0x9ae8f0, 1.6), ax, F + 0.94, az, 0.3, 0.012, 18);
    }
  });
};

const storageRefit: Builder = (c) => {
  const { x0 } = c;
  pearlPlate(c, x0 + 1.95, x0 + 2.95, 2.45, 2.55);
};

const medbayRefit: Builder = (c) => {
  const { x0 } = c;
  pearlPlate(c, x0 + 0.1, x0 + 0.6, 2.25, 2.33);
};

const shieldArrayRefit: Builder = (c) => {
  const { P, M, W } = c;
  const mid = W / 2;
  const z = -1.95;
  // A pearl emitter crown on the collimator and a seam round the base.
  P.tube(pearl(M), mid, F + 1.92, z, 0.5, 0.1, 22, 0.42);
  P.tube(seam(M, 2.4), mid, F + 1.95, z, 0.51, 0.025, 22);
  P.tube(seam(M, 1.4), mid, F + 0.3, z, 0.86, 0.02, 24);
};

const sensorSuiteRefit: Builder = (c) => {
  const { P, M, W } = c;
  const mid = W / 2;
  // A salvaged Aegis lens on the array mast and a holo ring over the plot scope.
  const mx = mid + 1.25;
  P.b.add(pearl(M), new CylinderGeometry(0.3, 0.3, 0.08, 24), {
    p: [mx, F + 2.25, -2.12],
    r: [Math.PI / 2, 0, 0],
  });
  P.b.add(seam(M, 2.6), new CylinderGeometry(0.13, 0.13, 0.02, 20), {
    p: [mx, F + 2.25, -2.07],
    r: [Math.PI / 2, 0, 0],
  });
  P.tube(M.glow(0x9fe8ff, 1.6), mid - 0.3, 2.62, -2.0, 0.55, 0.012, 24);
  P.cone(M.beam(CY, 0.04), mid - 0.3, 1.0, -2.0, 0.55, 1.62, 18);
};

// ---------------------------------------------------------------------------------------------
// M4b: the military and craft rooms (all two cells). Soldiers' rooms are olive and khaki; the craft rooms run hot
// (the Foundry's furnace is the only saturated light besides the screens). Tier 2 adds a second station, tier 3
// (the refit) a piece of salvaged Aegis kit.
// ---------------------------------------------------------------------------------------------

/** CDC navy and the setting-sun patch (bible: the CDC's setting-sun patch). */
const CDC_NAVY = 0x23314a;
const CDC_SUN = 0xe0a040;

/** A banner of the CDC patch on the back wall: a navy shield with a half sun on the horizon line. */
function cdcBanner(c: Ctx, x: number, y: number, s = 1): void {
  const { P, M } = c;
  P.span(
    M.textured('weave', CDC_NAVY, 0.5, { rough: 0.9 }),
    x - 0.36 * s,
    x + 0.36 * s,
    y,
    y + 0.8 * s,
    -D + 0.02,
    -D + 0.05,
    0.004,
  );
  P.b.add(
    M.glow(CDC_SUN, 0.9),
    new CylinderGeometry(0.22 * s, 0.22 * s, 0.02, 16, 1, false, -Math.PI / 2, Math.PI),
    {
      p: [x, y + 0.36 * s, -D + 0.06],
      r: [Math.PI / 2, 0, 0],
    },
  );
  P.span(
    M.solid(0xd8cfb0, { rough: 0.8 }),
    x - 0.3 * s,
    x + 0.3 * s,
    y + 0.34 * s,
    y + 0.37 * s,
    -D + 0.06,
    -D + 0.075,
    0,
  );
  P.span(
    M.solid(C.gunDark, { metal: 0.5 }),
    x - 0.42 * s,
    x + 0.42 * s,
    y + 0.8 * s,
    y + 0.84 * s,
    -D + 0.02,
    -D + 0.1,
    0.004,
  );
}

/** A service rifle on a wall rack: stock, receiver, barrel and magazine (lying along x). */
function rifle(c: Ctx, x: number, y: number, z: number, len = 0.9, col = C.gunDark): void {
  const { P, M } = c;
  const m = M.solid(col, { metal: 0.45, rough: 0.5 });
  P.span(m, x - len / 2, x - len / 2 + len * 0.28, y - 0.05, y + 0.04, z, z + 0.05, 0.01);
  P.span(m, x - len / 2 + len * 0.28, x + len * 0.15, y - 0.04, y + 0.06, z, z + 0.06, 0.008);
  P.span(
    M.solid(C.black, { metal: 0.6 }),
    x + len * 0.15,
    x + len / 2,
    y,
    y + 0.025,
    z + 0.015,
    z + 0.04,
    0,
  );
  P.span(m, x - len * 0.02, x + len * 0.06, y - 0.16, y - 0.04, z + 0.01, z + 0.05, 0.004);
}

/** A wall rack of `n` rifles stacked upright-ish (lying along x, one above the other). */
function rifleRack(
  c: Ctx,
  x: number,
  y0: number,
  n: number,
  len = 0.9,
  cols: number[] = [C.gunDark],
): void {
  const { P, M } = c;
  const z = -D + 0.06;
  P.span(
    M.solid(0x8a7a5a, { rough: 0.9 }),
    x - len / 2 - 0.12,
    x + len / 2 + 0.12,
    y0 - 0.08,
    y0 + n * 0.26 + 0.02,
    -D,
    -D + 0.05,
    0.006,
  );
  P.span(
    steel(M, C.gun, 1.2, { metal: 0.5 }),
    x - len / 2 - 0.14,
    x + len / 2 + 0.14,
    y0 - 0.1,
    y0 - 0.06,
    -D,
    -D + 0.12,
    0.004,
  );
  for (let k = 0; k < n; k++)
    rifle(c, x, y0 + 0.12 + k * 0.26, z, len, cols[k % cols.length] as number);
}

// Barracks: rows of military bunks, gear lockers, the CDC banner and a rifle rack between the berths.
const barracks: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const blankets = [0x4f5a3c, 0x55603f];
  c.slots.forEach((s, i) => {
    bunk(c, s.a + 0.95, tier >= 2 ? 3 : 2, blankets[i % 2] as number);
    for (let k = 0; k < 2; k++)
      locker(c, s.a + 2.15 + k * 0.45, zb(0.42), 0.42, 1.35, [0x56603f, 0x4c5638][k] as number);
    keyLight(c, s.a + 1.2, -1.2, { color: c.lamp, r: 1.3, intensity: 26 });
    // kit bags on the floor by the lockers
    P.blob(
      M.textured('weave', 0x8a7a52, 0.5, { rough: 0.95 }),
      s.a + 2.4,
      F + 0.14,
      -1.55,
      0.2,
      0.65,
      1,
      i,
    );
  });
  const mid = (x0 + x1) / 2;
  // the CDC banner between the berths, a rifle rack beyond the far lockers
  cdcBanner(c, mid - 0.05, 0.95, 0.85);
  rifleRack(c, x1 - 0.62, 0.62, tier >= 2 ? 3 : 2, 0.72);
  keyLight(c, x1 - 0.62, -1.5, {
    color: 0xfff0d8,
    r: 0.7,
    intensity: 14,
    aim: [x1 - 0.62, 1.0, -D],
  });
  if (tier >= 2) {
    // a duty roster board beside the banner
    board(c, x0 + 2.95, 1.05, 0.42, 0.6, 0x8fd0a0);
  }
  cables(c, x0 + 0.2, x1 - 0.2, 2.24);
};

const barracksRefit: Builder = (c) => {
  const { P, M } = c;
  c.slots.forEach((s) => {
    // recovery strips under each berth (pearl and a seam), a soft rest light at each bunk's head
    pearlPlate(c, s.a + 0.2, s.a + 1.75, 2.36, 2.5);
    for (let l = 0; l < 3; l++)
      P.box(M.glow(0x9fe8d8, 1.4), s.a + 0.2, F + 0.5 + l * 0.6, zb(0.8) - 0.2, 0.05, 0.03, 0.2, {
        r: 0,
      });
  });
  shard(c, (c.x0 + c.x1) / 2, 2.62, -D + 0.25, 0.12, 1);
};

/** A target stand: a post on a weighted foot and a silhouette plate with rings. */
function targetStand(c: Ctx, x: number, z: number, aegis = false): void {
  const { P, M } = c;
  P.box(steel(M, C.gunDark, 1.2), x, F, z, 0.5, 0.08, 0.32, { r: 0.01 });
  P.tube(M.solid(C.gun, { metal: 0.5 }), x, F + 0.08, z, 0.03, 0.75, 6);
  const plate = aegis ? pearl(M) : M.solid(0xc9b98a, { rough: 0.9 });
  P.box(plate, x, F + 0.83, z, 0.42, 0.62, 0.03, { r: 0.04 });
  P.blob(plate, x, F + 1.58, z, 0.15, 1.1, 1);
  P.tube(M.solid(0x9a3a2a, { rough: 0.8 }), x, F + 1.12, z + 0.02, 0.12, 0.012, 14);
  P.tube(M.solid(C.black, { rough: 0.8 }), x, F + 1.12, z + 0.025, 0.05, 0.012, 10);
  if (aegis) P.box(seam(M, 2), x, F + 1.0, z + 0.025, 0.02, 0.4, 0.01, { r: 0 });
}

// Training Range: a firing lane, a shooting bench with sandbags at the left and target stands at the far end.
const trainingRange: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  // padded baffles on the back wall
  for (let x = x0 + 0.3; x < x1 - 0.3; x += 0.7)
    P.span(
      M.textured('weave', 0x4c4a3e, 0.4, { rough: 0.95 }),
      x,
      x + 0.62,
      0.5,
      2.4,
      -D,
      -D + 0.1,
      0.03,
    );
  // lane lines on the deck
  for (const z of [-1.95, -1.05])
    P.span(M.solid(C.hazard, { rough: 0.7 }), x0 + 1.4, x1 - 0.2, F, F + 0.006, z, z + 0.05, 0);
  // the bench, sandbags and a rifle on it
  const bx = x0 + 0.85;
  P.box(steel(M, 0x6a5a42, 1.2, { rough: 0.8, metal: 0.2 }), bx, F + 0.72, -1.5, 1.0, 0.08, 0.6, {
    r: 0.01,
  });
  for (const sx of [-0.4, 0.4])
    P.box(M.solid(C.gunDark, { metal: 0.5 }), bx + sx, F, -1.5, 0.06, 0.72, 0.5, { r: 0 });
  for (let k = 0; k < 3; k++)
    P.blob(
      M.textured('weave', 0x8f7f56, 0.5, { rough: 0.95 }),
      bx - 0.3 + k * 0.3,
      F + 0.84,
      -1.38,
      0.14,
      0.5,
      1,
      k,
    );
  rifle(c, bx, F + 0.9, -1.55, 0.9);
  // targets down range, one per lane, the far lane further back
  targetStand(c, x1 - 1.0, -2.0);
  targetStand(c, x1 - 2.4, -1.15);
  // a hit-score panel over the lane
  P.span(M.solid(C.gunDark, { metal: 0.5 }), x0 + 3.2, x0 + 4.6, 2.3, 2.66, -D, -D + 0.06, 0.006);
  P.span(M.glow(0xd89a3a, 1.2), x0 + 3.28, x0 + 4.52, 2.36, 2.6, -D + 0.06, -D + 0.075, 0);
  keyLight(c, bx, -1.3, { color: c.lamp, r: 1.0, intensity: 24 });
  keyLight(c, x1 - 1.6, -1.6, { color: 0xfff0d0, r: 1.2, intensity: 30 });
  if (tier >= 2) {
    // a moving-target rail across the ceiling with a third target, a sandbag barrier mid-range
    P.span(
      steel(M, C.gun, 1.2, { metal: 0.6 }),
      x0 + 2.2,
      x1 - 0.3,
      2.62,
      2.7,
      -1.62,
      -1.54,
      0.004,
    );
    P.box(M.solid(C.hazard), x1 - 3.4, 2.38, -1.58, 0.22, 0.24, 0.16, { r: 0.01 });
    P.box(M.solid(0xc9b98a, { rough: 0.9 }), x1 - 3.4, 1.62, -1.58, 0.36, 0.74, 0.03, { r: 0.04 });
    for (let k = 0; k < 4; k++)
      P.blob(
        M.textured('weave', 0x8f7f56, 0.5, { rough: 0.95 }),
        x0 + 2.4 + k * 0.32,
        F + 0.14 + (k % 2) * 0.02,
        -1.25,
        0.18,
        0.55,
        1,
        k + 3,
      );
  }
  cables(c, x0 + 0.2, x1 - 0.2, 2.75);
};

const trainingRangeRefit: Builder = (c) => {
  const { P, M, x1 } = c;
  // a hologram projector throws an Aegis construct target down range (pearl and teal, not a person)
  const hx = x1 - 1.75;
  P.tube(steel(M, C.gunDark, 1.2), hx, F, -1.6, 0.22, 0.1, 14);
  P.tube(seam(M, 2), hx, F + 0.1, -1.6, 0.2, 0.02, 14);
  P.cone(M.beam(0x5fe8d8, 0.05), hx, F + 0.12, -1.6, 0.45, 1.6, 16);
  P.blob(M.glow(0x7ff0e0, 0.5), hx, F + 1.05, -1.6, 0.2, 1.9, 1);
  P.blob(M.glow(0x9ff8ec, 0.6), hx, F + 1.62, -1.6, 0.14, 1, 1);
  targetStand(c, x1 - 1.0, -2.0, true);
  pearlPlate(c, c.x0 + 3.2, c.x0 + 4.6, 2.18, 2.26);
};

// Armory: weapon racks on the back wall, ammunition crates, a workbench with a vise and the attachment bins.
const armory: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const s0 = c.slots[0] as Slot;
  const s1 = c.slots[1] as Slot;
  rifleRack(c, s0.mid - 0.45, 0.55, 4, 1.0, [C.gunDark, 0x3c4433, C.gunDark, 0x4a3e30]);
  rifleRack(c, s0.mid + 1.05, 0.55, 4, 0.8, [0x3c4433, C.gunDark]);
  keyLight(c, s0.mid + 0.3, -1.7, {
    color: 0xfff0d8,
    r: 1.3,
    intensity: 22,
    aim: [s0.mid + 0.3, 1.0, -D],
  });
  // the workbench with a vise and a scope on it
  const wx = s1.mid - 0.4;
  P.box(
    steel(M, 0x6a5a42, 1.2, { rough: 0.8, metal: 0.2 }),
    wx,
    F + 0.78,
    zb(0.7),
    1.7,
    0.08,
    0.7,
    { r: 0.01 },
  );
  for (const sx of [-0.78, 0.78])
    P.box(M.solid(C.gunDark, { metal: 0.5 }), wx + sx, F, zb(0.7), 0.07, 0.78, 0.62, { r: 0 });
  P.box(
    steel(M, 0x3a5070, 1.2, { metal: 0.6 }),
    wx - 0.5,
    F + 0.86,
    zb(0.7) + 0.1,
    0.2,
    0.16,
    0.18,
    { r: 0.01 },
  );
  P.pipeX(M.solid(C.black, { metal: 0.6 }), wx + 0.2, F + 0.92, zb(0.7) + 0.12, 0.04, 0.34, 8);
  rifle(c, wx + 0.1, F + 0.9, zb(0.7) - 0.12, 0.9, 0x3c4433);
  // pegboard of attachments over the bench
  P.span(M.solid(0x8a7a5a, { rough: 0.9 }), wx - 0.8, wx + 0.8, 1.1, 1.85, -D, -D + 0.04, 0.004);
  for (let k = 0; k < 6; k++)
    P.box(
      M.solid([C.black, C.gunDark, 0x3a5070][k % 3] as number, { metal: 0.5 }),
      wx - 0.6 + (k % 3) * 0.6,
      1.25 + Math.floor(k / 3) * 0.32,
      -D + 0.06,
      0.3,
      0.08,
      0.06,
      { r: 0.01 },
    );
  // ammunition crates
  crate(c, s1.b - 0.35, F, zb(0.45), 0.42, 0x5d6746);
  crate(c, s1.b - 0.35, F + 0.33, zb(0.45), 0.36, 0x5d6746, 0.1);
  keyLight(c, s0.mid, -1.3, { color: c.lamp, r: 1.2, intensity: 26 });
  keyLight(c, wx, -1.4, { color: 0xfff2d8, r: 1.0, intensity: 28, aim: [wx, F + 0.8, zb(0.7)] });
  if (tier >= 2) {
    // a mesh cage of sidearms and grenades and a second stack of crates
    const gx = x0 + 0.35;
    const bar = M.solid(C.gunLight, { metal: 0.6 });
    P.box(steel(M, C.gunDark, 1.2), gx, F, zb(0.5), 0.5, 0.06, 0.5, { r: 0.01 });
    for (let k = 0; k <= 4; k++)
      P.box(bar, gx - 0.25 + k * 0.125, F + 0.06, zb(0.5) + 0.25, 0.015, 1.4, 0.015, { r: 0 });
    for (let l = 0; l < 3; l++)
      for (let k = 0; k < 2; k++)
        P.blob(
          M.solid([0x4a5a3a, 0x3a4048][k] as number, { rough: 0.7 }),
          gx - 0.1 + k * 0.2,
          F + 0.3 + l * 0.42,
          zb(0.5),
          0.08,
          1.1,
          0,
        );
    crate(c, x1 - 1.1, F, zb(0.45), 0.42, 0x8a7048);
  }
  cables(c, x0 + 0.2, x1 - 0.2, 2.6);
};

const armoryRefit: Builder = (c) => {
  const { P, M } = c;
  const s1 = c.slots[1] as Slot;
  // a lit display case of Mk III weapons, pearl-trimmed with a seam, beside the pegboard
  const x = s1.mid + 1.0;
  P.span(pearl(M), x - 0.32, x + 0.32, 0.8, 1.9, -D, -D + 0.08, 0.01);
  P.span(M.glass(0xbfe8e0, 0.25), x - 0.26, x + 0.26, 0.87, 1.83, -D + 0.08, -D + 0.12, 0);
  for (let k = 0; k < 2; k++) rifle(c, x, 1.1 + k * 0.42, -D + 0.09, 0.46, 0x4a4458);
  P.span(seam(M, 2.2), x - 0.3, x + 0.3, 0.82, 0.85, -D + 0.08, -D + 0.12, 0);
};

// Fabricator: a gantry printer with a glowing build bed, a robot arm, parts bins and a turret kit on a stand.
function printer(c: Ctx, cx: number, big: boolean): void {
  const { P, M } = c;
  const z = zb(0.9);
  const w = big ? 1.8 : 1.3;
  const h = big ? 2.1 : 1.7;
  const frame = steel(M, 0x8a8f94, 1.2, { metal: 0.6, rough: 0.4 });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      P.box(frame, cx + (sx * w) / 2, F, z + sz * 0.4, 0.08, h, 0.08, { r: 0.004 });
  P.box(frame, cx, F + h - 0.08, z, w + 0.08, 0.08, 0.88, { r: 0.004 });
  P.box(steel(M, C.gunDark, 1.2), cx, F, z, w, 0.4, 0.8, { r: 0.01 });
  P.box(M.glow(0x9fdcf0, 1.2), cx, F + 0.4, z, w - 0.16, 0.03, 0.66, { r: 0.002 });
  // the part on the bed (a weapon receiver half printed) and the print head on its gantry
  P.box(M.solid(0x5a636c, { metal: 0.5 }), cx, F + 0.43, z, w * 0.4, 0.14, 0.18, { r: 0.01 });
  P.box(M.solid(C.hazard, { rough: 0.6 }), cx + w * 0.1, F + h - 0.3, z, 0.24, 0.22, 0.24, {
    r: 0.01,
  });
  P.cone(M.beam(0x9fdcf0, 0.12), cx + w * 0.1, F + 0.47, z, 0.08, h - 0.78, 10);
  P.box(M.glow(0xffe8c0, 2.4), cx + w * 0.1, F + 0.46, z, 0.06, 0.02, 0.06, { r: 0 });
}

const fabricator: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  const s0 = c.slots[0] as Slot;
  const s1 = c.slots[1] as Slot;
  printer(c, s0.mid, true);
  keyLight(c, s0.mid, -1.4, { color: 0xe4f2ff, r: 1.2, intensity: 30 });
  // a robot arm on a pedestal
  const ax = s1.a + 0.6;
  P.tube(steel(M, C.gunDark, 1.2), ax, F, -1.6, 0.22, 0.3, 12);
  P.box(M.solid(C.hazard, { rough: 0.6 }), ax, F + 0.3, -1.6, 0.16, 0.8, 0.16, {
    rz: 0.35,
    r: 0.03,
  });
  P.box(M.solid(C.hazard, { rough: 0.6 }), ax + 0.42, F + 0.95, -1.6, 0.14, 0.6, 0.14, {
    rz: -0.9,
    r: 0.03,
  });
  P.blob(M.solid(C.gunDark, { metal: 0.5 }), ax + 0.75, F + 0.82, -1.6, 0.08, 1, 0);
  // parts bins on a shelf
  P.span(steel(M, C.gun, 1.2), s1.mid - 0.2, s1.b - 0.1, 1.35, 1.41, -D, -D + 0.42, 0.004);
  for (let k = 0; k < 4; k++)
    P.box(
      M.solid([0x3a5070, C.hazard, 0x5d6746, 0x3a5070][k] as number, { rough: 0.6 }),
      s1.mid + 0.05 + k * 0.4,
      1.41,
      -D + 0.22,
      0.32,
      0.22,
      0.36,
      { r: 0.01 },
    );
  // a folded turret kit on a stand, ready to issue
  const tx = s1.b - 0.6;
  P.box(steel(M, C.gunDark, 1.2), tx, F, -1.75, 0.6, 0.3, 0.5, { r: 0.01 });
  P.box(M.solid(0x5d6a3c, { metal: 0.3 }), tx, F + 0.3, -1.75, 0.42, 0.24, 0.36, { r: 0.02 });
  P.pipeX(M.solid(C.black, { metal: 0.6 }), tx + 0.3, F + 0.44, -1.75, 0.035, 0.4, 8);
  P.box(M.glow(0xffa040, 2), tx - 0.12, F + 0.46, -1.56, 0.05, 0.05, 0.01, { r: 0 });
  board(c, s1.mid + 0.5, 1.75, 1.1, 0.42, CY);
  keyLight(c, s1.mid + 0.3, -1.5, { color: 0xe4f2ff, r: 1.0, intensity: 22 });
  if (tier >= 2) printer(c, s1.mid + 0.55, false);
  else crate(c, s1.mid + 0.55, F, zb(0.5), 0.46, 0x9aa6b0);
  pipeRun(c, x0 + 0.2, x1 - 0.2, 2.55, 0.06);
};

const fabricatorRefit: Builder = (c) => {
  const { P, M } = c;
  const s0 = c.slots[0] as Slot;
  // the big printer's head refitted with an Aegis emitter (pearl collar, teal beam) fed from a salvage hopper
  const hx = s0.mid + 0.18;
  P.tube(pearl(M), hx, 1.92, zb(0.9), 0.2, 0.12, 16);
  P.tube(seam(M, 2.2), hx, 1.9, zb(0.9), 0.205, 0.02, 16);
  P.cone(M.beam(0x5fe8d8, 0.1), hx, F + 0.47, zb(0.9), 0.1, 1.4, 10);
  shard(c, s0.a + 0.35, F + 0.2, zb(0.4), 0.16, 2);
  P.tube(steel(M, C.gunDark, 1.2), s0.a + 0.35, F, zb(0.4), 0.22, 0.1, 10);
};

// Foundry (the armor workshop): a furnace mouth glowing at the left, a hydraulic press, armour plates on a stand.
function armorStand(c: Ctx, x: number, z: number, col: number, mk3 = false): void {
  const { P, M } = c;
  P.box(steel(M, C.gunDark, 1.2), x, F, z, 0.4, 0.06, 0.34, { r: 0.01 });
  P.tube(M.solid(C.gun, { metal: 0.5 }), x, F + 0.06, z, 0.03, 0.9, 6);
  // a chest plate and pauldrons, and the helmet on top
  P.box(steel(M, col, 1, { metal: 0.4, rough: 0.55 }), x, F + 0.95, z, 0.5, 0.6, 0.3, { r: 0.06 });
  for (const sx of [-1, 1])
    P.blob(steel(M, col, 1, { metal: 0.4, rough: 0.55 }), x + sx * 0.32, F + 1.47, z, 0.14, 0.7, 1);
  P.blob(steel(M, col, 1, { metal: 0.4, rough: 0.55 }), x, F + 1.72, z, 0.15, 1.05, 1);
  P.box(M.glow(mk3 ? 0x5fe8d8 : 0xffb84a, 1.2), x, F + 1.72, z + 0.14, 0.2, 0.025, 0.02, { r: 0 });
  if (mk3) P.box(pearl(M), x, F + 1.1, z + 0.16, 0.3, 0.24, 0.02, { r: 0.02 });
}

const foundry: Builder = (c) => {
  const { P, M, tier, x0, x1 } = c;
  shell(c);
  // the furnace: a brick-lined stack with a glowing mouth and a crucible on a rail
  const fx = x0 + 0.85;
  P.box(steel(M, 0x5a4a40, 1, { rough: 0.85, metal: 0.2 }), fx, F, zb(1.0), 1.3, 2.2, 1.0, {
    r: 0.02,
  });
  P.box(M.solid(0x2a2020, { rough: 0.9 }), fx, F + 0.55, zb(1.0) + 0.46, 0.7, 0.55, 0.1, {
    r: 0.04,
  });
  P.box(M.glow(0xff8a3a, 2.6), fx, F + 0.6, zb(1.0) + 0.5, 0.56, 0.42, 0.04, { r: 0.04 });
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), fx, F + 2.2, zb(1.0), 0.26, 0.7, 10);
  keyLight(c, fx, -1.2, { color: 0xff9a50, r: 1.1, intensity: 30, aim: [fx, F, -1.2] });
  const cx = fx + 1.1;
  P.tube(steel(M, C.gunDark, 1.2), cx, F + 0.1, -1.55, 0.2, 0.34, 12, 0.24);
  P.tube(M.glow(0xffa040, 2.2), cx, F + 0.44, -1.55, 0.2, 0.02, 12);
  // the hydraulic press: two columns, a crosshead, a plate on the die
  const px = (x0 + x1) / 2 + 0.6;
  const frame = steel(M, 0x6a6e72, 1.2, { metal: 0.6 });
  for (const sx of [-0.55, 0.55]) P.box(frame, px + sx, F, zb(0.8), 0.16, 2.3, 0.3, { r: 0.01 });
  P.box(frame, px, F + 2.1, zb(0.8), 1.3, 0.3, 0.36, { r: 0.01 });
  P.box(M.solid(C.hazard, { rough: 0.6 }), px, F + 1.5, zb(0.8), 0.9, 0.18, 0.3, { r: 0.01 });
  P.tube(M.solid(0xc0c6cc, { metal: 0.8, rough: 0.3 }), px, F + 1.68, zb(0.8), 0.09, 0.42, 10);
  P.box(steel(M, C.gunDark, 1.2), px, F, zb(0.8), 0.95, 0.55, 0.5, { r: 0.01 });
  P.box(steel(M, 0x52663a, 1, { metal: 0.4 }), px, F + 0.55, zb(0.8), 0.6, 0.06, 0.36, { r: 0.04 });
  armorStand(c, x1 - 0.55, -1.75, 0x6a8048);
  keyLight(c, px, -1.4, { color: c.lamp, r: 1.1, intensity: 26 });
  keyLight(c, x1 - 0.9, -1.4, {
    color: 0xfff0d8,
    r: 0.9,
    intensity: 22,
    aim: [x1 - 0.9, F + 1.2, -1.8],
  });
  if (tier >= 2) {
    // a second stand (heavy plate) and a quench tank
    armorStand(c, x1 - 1.35, -1.85, 0x6e7466);
    P.box(steel(M, 0x3a4048, 1.2), cx + 0.1, F, zb(0.5), 0.7, 0.5, 0.5, { r: 0.01 });
    P.box(M.glass(0x6a8090, 0.5), cx + 0.1, F + 0.42, zb(0.5), 0.6, 0.04, 0.42, { r: 0 });
  }
  pipeRun(c, x0 + 1.6, x1 - 0.2, 2.6, 0.07, 0x7a6a5a);
};

const foundryRefit: Builder = (c) => {
  const { P, M, x0, x1 } = c;
  // a salvage smelter beside the furnace (pearl ingots stacked by it: 1 S into 5 A) and a Mk III plate on the stand
  const sx = x0 + 2.4;
  P.tube(pearl(M), sx, F, zb(0.5), 0.24, 0.62, 14, 0.18);
  P.tube(seam(M, 2), sx, F + 0.62, zb(0.5), 0.19, 0.02, 14);
  for (let k = 0; k < 3; k++)
    P.box(pearl(M), sx + 0.45, F + k * 0.07, zb(0.5) + 0.1, 0.32, 0.07, 0.14, { r: 0.02 });
  shard(c, sx - 0.05, F + 0.82, zb(0.5), 0.1, 1);
  armorStand(c, x1 - 0.55, -1.75, 0x7a8466, true);
};

// The Bridge at tier 3 (M4b, the Bridge tiers: squads in the field): a plot ring of three squad markers over the
// holo-table and a salvaged Aegis lens in the viewport frame.
const commandBunkerRefit: Builder = (c) => {
  const { P, M, W } = c;
  const mid = W / 2;
  const hx = mid - 1.1;
  const tz = -1.95;
  P.tube(M.glow(0xd8f6ff, 2.0), hx, F + 1.62, tz, 0.72, 0.012, 28);
  for (const a of [0.4, 2.5, 4.4])
    P.box(
      M.glow(0x8fe3ff, 2.2),
      hx + Math.cos(a) * 0.72,
      F + 1.6,
      tz + Math.sin(a) * 0.4,
      0.07,
      0.07,
      0.07,
      { r: 0.02 },
    );
  P.tube(pearl(M), hx, F + 0.62, tz, 0.58, 0.04, 16);
  P.tube(seam(M, 1.8), hx, F + 0.66, tz, 0.585, 0.015, 16);
  pearlPlate(c, mid - 1.0, mid + 1.0, 2.5, 2.58);
};

const REFITS: Partial<Record<RoomTypeId, Builder>> = {
  command_bunker: commandBunkerRefit,
  quarters: quartersRefit,
  mess_hall: messHallRefit,
  reactor: reactorRefit,
  hydroponics: hydroponicsRefit,
  mine_shaft: mineShaftRefit,
  lab: labRefit,
  storage_depot: storageRefit,
  medbay: medbayRefit,
  shield_array: shieldArrayRefit,
  sensor_suite: sensorSuiteRefit,
  barracks: barracksRefit,
  training_range: trainingRangeRefit,
  armory: armoryRefit,
  fabricator: fabricatorRefit,
  foundry: foundryRefit,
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
  medbay,
  shield_array: shieldArray,
  sensor_suite: sensorSuite,
  barracks,
  training_range: trainingRange,
  armory,
  fabricator,
  foundry,
  point_defense: armory,
  chapel: quarters,
  // M4d: the Core's column is the Reactor's column; the Comms Array is the Sensor Suite's dish and screens.
  dampener_core: reactor,
  comms_array: sensorSuite,
  // M4e placeholders until the art pass: the Point Defense's and the Armory's builds.
  drop_bay: armory,
  weapons_deck: armory,
  hangar: armory,
  // M4f: the Mess Hall's tables and the Lab's benches stand in, in the legacy bake only.
  rec_deck: messHall,
  precursor_vault: lab,
};

/** Populate `P` with one room of `n` cells; returns its overhead spot lights. */
export function buildRoom(M: Mats, P: Parts, type: RoomTypeId, tier: Tier, n: number): Spot[] {
  const c = makeCtx(
    P,
    M,
    n,
    tier,
    ROOM_ACCENT[type],
    ROOM_LAMP[type],
    mulberry32(type.length * 131 + n * 17 + tier),
    type === 'command_bunker',
  );
  BUILDERS[type](c);
  if (tier >= 3) REFITS[type]?.(c);
  void stool;
  void ConeGeometry;
  return c.spots;
}
