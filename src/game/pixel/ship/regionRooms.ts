/**
 * M4f: Act II's two civil rooms in the cutaway (bible: Rooms), painted in the one perspective box like every room
 * (./box) and dressed here; ./rooms registers them in SHIP_ROOMS. Both are two cells wide and take no crew.
 *
 *   Rec Deck (Habitat): where the ship remembers it is not only a lifeboat. A projector screen showing a sunset from
 *            home over two rows of seats at the left, the games side at the right (an arcade cabinet, a pool table under
 *            its own lamp, a dartboard), string lights along the ceiling and plants. Tier 2 adds the bar with its
 *            bottles and a second cabinet; tier 3 the refit's garden dome, a living tree under pearl ribs.
 *   Precursor Vault (Science): a containment cell round something that was never quite dead. The relic, a split
 *            obelisk of pearl over a violet heart, floats between two clamp arms behind thick glass; a round vault door
 *            stands at the left, the watch post at the right. Two shelves of relics fill by tier; tier 3 tunes the
 *            containment itself in pearl and teal. When it wakes (the reactivation surge) `./regions` `vaultSurge` is
 *            drawn over it, at `VAULT`.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  FABRIC,
  GLASS,
  GOLD,
  GRASS,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  PLANET,
  RED,
  RUST,
  SCREEN,
  SOIL,
  SUIT,
  TEAL,
  VIOLET,
  VISOR,
  WOOD,
  type Ramp,
} from '../palette';
import { glowCone, plate, tn, type Box, type BoxSpec } from './box';
import {
  bench,
  consoleDesk,
  floorBlock,
  floorHazard,
  lights,
  pipeV,
  screen,
  stencil,
  table,
  wallSign,
} from './props';

export interface RegionRoomStyle {
  spec: Omit<BoxSpec, 'cells' | 'tier'>;
  dress: (box: Box, tier: number, cells: number) => void;
  fore: (f: PixelBuffer, box: Box, tier: number) => void;
}

// --- the Rec Deck -----------------------------------------------------------------------------------------------
/** The projector's picture: a sun going down over water, in hard bands. */
function sunset(b: PixelBuffer, x: number, y: number, w: number, h: number): void {
  const bands: readonly [number, number][] = [
    [0.16, tn(VIOLET, 2)],
    [0.3, tn(RED, 1)],
    [0.44, tn(ORANGE, 2)],
    [0.58, tn(ORANGE, 3)],
    [0.66, tn(ORANGE, 4)],
  ];
  const sea = y + Math.round(h * 0.66);
  for (let j = 0; j < h; j++) {
    const k = j / h;
    const c = bands.find(([to]) => k < to)?.[1] ?? tn(ACCENT, 1);
    b.hline(x, x + w - 1, y + j, c);
  }
  const sx = x + Math.round(w * 0.6);
  for (let j = -7; j <= 0; j++) {
    const r = Math.round(Math.sqrt(49 - j * j));
    b.hline(sx - r, sx + r, sea + j - 1, tn(LAMP, j < -4 ? 2 : 3));
  }
  for (let j = 1; sea + j < y + h; j += 2) b.hline(sx - 7 + j, sx + 7 - j, sea + j, tn(ORANGE, 4));
  // a headland and a gull or two
  for (let i = 0; i < w * 0.34; i++)
    b.vline(x + i, sea - Math.max(0, 7 - Math.round(i * 0.3)), sea, tn(SUIT, 0));
  for (const [gx, gy] of [
    [0.34, 0.24],
    [0.44, 0.34],
  ] as const) {
    const px = x + Math.round(w * gx);
    const py = y + Math.round(h * gy);
    b.set(px - 1, py - 1, tn(SUIT, 0));
    b.set(px, py, tn(SUIT, 0));
    b.set(px + 1, py - 1, tn(SUIT, 0));
  }
}

/** An arcade cabinet standing against the back wall. */
function cabinet(box: Box, x: number, side: Ramp, glow: Ramp, seed: number): void {
  const { b, bb } = box;
  const y = bb - 54;
  b.rect(x - 1, y - 1, 24, 56, OUTLINE);
  b.rect(x, y, 22, 54, tn(side, 2));
  b.vline(x, y, bb - 1, tn(side, 4));
  b.vline(x + 21, y, bb - 1, tn(side, 1));
  b.rect(x + 2, y + 2, 18, 7, tn(glow, glow.length - 1)); // the lit marquee
  for (let i = 0; i < 5; i++) b.rect(x + 4 + i * 3, y + 4, 2, 3, tn(side, 1));
  b.rect(x + 3, y + 12, 16, 14, OUTLINE);
  b.rect(x + 4, y + 13, 14, 12, tn(glow, 0));
  // a game: a little ship under a falling line
  for (let i = 0; i < 4; i++)
    b.rect(x + 5 + i * 3, y + 14 + ((i + seed) % 2) * 2, 2, 2, tn(glow, 3));
  b.rect(x + 9 + (seed % 3), y + 22, 3, 2, tn(IVORY, 5));
  b.set(x + 10 + (seed % 3), y + 19, tn(AMBER, 2));
  // the control shelf
  b.rect(x - 1, y + 29, 24, 6, OUTLINE);
  b.rect(x, y + 30, 22, 4, tn(HULL, 3));
  b.vline(x + 5, y + 27, y + 30, tn(HULL, 5));
  b.set(x + 5, y + 26, tn(ALERT, 1));
  b.rect(x + 11, y + 31, 2, 2, tn(ALERT, 2));
  b.rect(x + 15, y + 31, 2, 2, tn(AMBER, 2));
  b.rect(x + 8, y + 42, 6, 7, tn(HULL, 1));
  b.rect(x + 10, y + 44, 2, 1, tn(AMBER, 1));
}

/** A potted broadleaf plant on the deck. */
function palm(b: PixelBuffer, x: number, y: number, s: number): void {
  b.rect(x - 4, y - 7, 9, 8, OUTLINE);
  b.rect(x - 3, y - 6, 7, 6, tn(RUST, 3));
  b.hline(x - 3, x + 3, y - 6, tn(RUST, 4));
  for (const [dx, dy] of [
    [-8, -9],
    [-5, -14],
    [0, -17],
    [5, -14],
    [8, -9],
  ] as const) {
    const ex = x + Math.round(dx * s);
    const ey = y - 7 + Math.round(dy * s);
    b.line(x, y - 7, ex, ey, tn(GRASS, 3));
    b.line(x + 1, y - 7, ex + 1, ey, tn(GRASS, 4));
    b.rect(ex - 1, ey - 1, 4, 2, tn(GRASS, 5));
    b.set(ex + 2, ey + 1, tn(GRASS, 4));
  }
}

const recDeck: RegionRoomStyle = {
  spec: { light: 'warm', wall: FABRIC, wallTone: 1 },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // the projector screen, its picture and its light on the seats
    const sx = bl + 10;
    const sy = bt + 8;
    const sw = 82;
    const sh = 46;
    b.rect(sx - 3, sy - 3, sw + 6, sh + 6, OUTLINE);
    b.rect(sx - 2, sy - 2, sw + 4, sh + 4, tn(HULL, 4));
    b.hline(sx - 2, sx + sw + 1, sy - 2, tn(HULL, 5));
    sunset(b, sx, sy, sw, sh);
    // two rows of seats seen from behind: rust, then blue
    for (const [x, w, z0, z1, ramp] of [
      [bl + 14, 78, 0.12, 0.26, WOOD],
      [bl + 8, 90, 0.5, 0.68, FABRIC],
    ] as const) {
      const r = floorBlock(box, x, w, 15, z0, z1, ramp, 2);
      const n = 4;
      const cw = (r.x1 - r.x0 + 1) / n;
      for (let i = 0; i < n; i++) {
        const cx = Math.round(r.x0 + i * cw);
        b.rect(cx + 2, r.y0 + 2, Math.round(cw) - 4, 6, tn(ramp, 3));
        b.hline(cx + 2, cx + Math.round(cw) - 3, r.y0 + 2, tn(ramp, 4));
        if (i) b.vline(cx, r.y0 + 1, r.y1, tn(ramp, 0));
      }
    }
    // the cabinets against the back wall
    cabinet(box, br - 26, ACCENT, SCREEN, 1);
    if (tier >= 2) cabinet(box, br - 52, RED, GOLD, 2);
    else {
      // before the second cabinet: a dartboard
      const dx = br - 37;
      const dy = bt + 24;
      for (let j = -8; j <= 8; j++)
        for (let i = -8; i <= 8; i++) {
          const d = Math.hypot(i, j);
          if (d > 8.4) continue;
          const wedge = Math.floor(((Math.atan2(j, i) + Math.PI) / (Math.PI * 2)) * 10) % 2;
          b.set(
            dx + i,
            dy + j,
            d > 7.2
              ? OUTLINE
              : d < 1.6
                ? tn(ALERT, 1)
                : d > 4 && d < 5
                  ? tn(GREEN, 3)
                  : wedge
                    ? tn(IVORY, 4)
                    : tn(SUIT, 1),
          );
        }
      b.line(dx + 3, dy - 3, dx + 7, dy - 6, tn(AMBER, 2));
    }
    // the games side: a pool table under its own shaded lamp
    const px = br - 88;
    const lx = px + 25;
    b.vline(lx, bt, bt + 24, tn(HULL, 1));
    b.rect(lx - 15, bt + 24, 31, 6, OUTLINE);
    b.rect(lx - 14, bt + 25, 29, 4, tn(GREEN, 1));
    b.hline(lx - 14, lx + 14, bt + 25, tn(GREEN, 2));
    b.hline(lx - 11, lx + 11, bt + 29, tn(LAMP, 3));
    const t = table(box, px, 72, 20, 0.34, 0.66, WOOD);
    // the felt, inset in the table top
    for (let k = 1; k <= 5; k++)
      b.hline(t.x0 + 4 - (k >> 1), t.x1 - 5 - (k >> 1), t.y0 - k, tn(GREEN, k > 2 ? 2 : 1));
    const ty = t.y0 - 4;
    for (const [dx, dy, c] of [
      [18, -1, tn(IVORY, 5)],
      [44, 0, tn(ALERT, 1)],
      [49, -2, tn(AMBER, 2)],
      [50, 1, tn(ACCENT, 4)],
      [55, -1, tn(ORANGE, 3)],
    ] as const)
      b.rect(t.x0 + dx, ty + dy, 2, 2, c);
    b.line(t.x0 + 2, ty + 2, t.x0 + 15, ty, tn(WOOD, 3)); // a cue left on the felt
    // between the two: the bar at tier 2, a noticeboard before it
    const mx = sx + sw + 12;
    if (tier >= 2) {
      plate(box, mx, bt + 14, 48, 30, WOOD, 1);
      for (const [row, seed] of [
        [0, 3],
        [1, 8],
      ] as const) {
        const y = bt + 27 + row * 13;
        b.hline(mx + 2, mx + 45, y, tn(WOOD, 3));
        for (let i = 0; i < 10; i++) {
          const c = [tn(GREEN, 2), tn(AMBER, 1), tn(IVORY, 4), tn(RED, 2), tn(SCREEN, 3)][
            (i * 3 + seed) % 5
          ] as number;
          const h = 5 + ((i * 5 + seed) % 3);
          b.rect(mx + 3 + i * 4, y - h, 3, h, c);
          b.set(mx + 4 + i * 4, y - h - 1, tn(IVORY, 3));
          b.set(mx + 3 + i * 4, y - h, tn(IVORY, 5));
        }
      }
      // (at tier 3 the garden dome stands in front of the shelves and the counter goes)
      const bar = tier >= 3 ? null : floorBlock(box, mx - 2, 52, 26, 0.02, 0.18, WOOD, 2);
      if (bar) {
        b.hline(bar.x0 + 1, bar.x1 - 1, bar.y0 + 2, tn(GOLD, 3));
        for (let x = bar.x0 + 6; x < bar.x1 - 2; x += 9)
          b.vline(x, bar.y0 + 5, bar.y1 - 2, tn(WOOD, 1));
        for (const ox of [12, 28]) {
          b.rect(bar.x0 + ox, bar.y0 - 4, 3, 4, tn(AMBER, 1));
          b.hline(bar.x0 + ox, bar.x0 + ox + 2, bar.y0 - 5, tn(IVORY, 5));
        }
      }
    } else {
      plate(box, mx + 4, bt + 18, 38, 26, WOOD, 2);
      for (const [ox, oy, w, h, c] of [
        [4, 4, 9, 7, tn(IVORY, 4)],
        [15, 3, 7, 9, tn(LAMP, 1)],
        [25, 5, 9, 6, tn(SCREEN, 3)],
        [6, 14, 11, 8, tn(IVORY, 5)],
        [21, 14, 7, 8, tn(ORANGE, 3)],
      ] as const) {
        b.rect(mx + 4 + ox, bt + 18 + oy, w, h, c);
        b.set(mx + 4 + ox + (w >> 1), bt + 18 + oy, tn(ALERT, 1));
      }
      bench(box, mx + 2, 42, 0.02, 0.14);
    }
    // string lights, sagging from hook to hook
    const span = 37;
    for (let i = 0; i < 7; i++) {
      const x0 = bl + i * span;
      for (let k = 0; k <= span && x0 + k <= br; k++) {
        const u = k / span;
        const y = bt + 1 + Math.round(16 * u * (1 - u));
        b.set(x0 + k, y, tn(SUIT, 0));
        if (k % 9 === 5) {
          const c = [tn(LAMP, 3), tn(AMBER, 2), tn(ALERT, 2), tn(GREEN, 4)][(i + k) % 4] as number;
          b.rect(x0 + k, y + 1, 2, 2, c);
        }
      }
    }
    if (tier >= 3) {
      // the garden dome: a living tree under pearl ribs, in place of the way between
      const gx = mx + 23;
      const gy = Math.round(box.floorY(0.5));
      for (let y = 0; y <= 53; y++) {
        const w = Math.round(24 * Math.sqrt(1 - (y / 54) ** 2));
        b.hline(gx - w, gx + w, gy - 8 - y, tn(TEAL, 0)); // its misted glass
      }
      b.rect(gx - 24, gy - 8, 49, 9, OUTLINE);
      b.rect(gx - 23, gy - 7, 47, 7, tn(PEARL, 3));
      b.hline(gx - 23, gx + 23, gy - 7, tn(PEARL, 5));
      b.hline(gx - 21, gx + 21, gy - 3, tn(TEAL, 3));
      b.hline(gx - 20, gx + 20, gy - 8, tn(SOIL, 2));
      b.rect(gx - 2, gy - 34, 4, 26, tn(WOOD, 2));
      b.vline(gx - 2, gy - 34, gy - 9, tn(WOOD, 3));
      for (const [ox, oy, r] of [
        [-9, -36, 9],
        [9, -38, 9],
        [0, -46, 10],
        [0, -34, 8],
      ] as const)
        for (let j = -r; j <= r; j++)
          for (let i = -r; i <= r; i++) {
            const d = Math.hypot(i, j);
            if (d > r) continue;
            const lit = i + j < -r * 0.5;
            const edge = d > r - 1.2;
            b.set(
              gx + ox + i,
              gy + oy + j,
              edge
                ? tn(GRASS, 1)
                : lit
                  ? tn(PLANET, 3)
                  : i + j < r * 0.4
                    ? tn(GRASS, 4)
                    : tn(GRASS, 3),
            );
          }
      for (const [ox, oy] of [
        [-7, -40],
        [6, -44],
        [11, -35],
        [-3, -50],
      ] as const)
        b.rect(gx + ox, gy + oy, 2, 2, tn(IVORY, 5)); // blossom
      for (const side of [-1, 1])
        for (let k = 0; k <= 46; k++) {
          const a = (k / 46) * (Math.PI / 2);
          const x = gx + side * Math.round(Math.cos(a) * 24);
          const y = gy - 8 - Math.round(Math.sin(a) * 54);
          b.set(x, y, tn(PEARL, 4));
          b.set(x + side, y, OUTLINE);
        }
    }
    palm(b, bl + 3, bb + 1, 0.9);
    wallSign(box, 'REC', mx + 14, bt + 3);
  },
  fore: (f, box) => {
    // a plant in the near corner and a ball somebody left on the deck
    palm(f, box.L + 14, box.H - 2, 1.4);
    const x = box.R - 28;
    const y = box.H - 7;
    for (let j = -5; j <= 5; j++)
      for (let i = -5; i <= 5; i++)
        if (Math.hypot(i, j) <= 5.2)
          f.set(
            x + i,
            y + j,
            i === 0 || Math.abs(j) === 3 ? tn(RUST, 1) : tn(ORANGE, i + j < -2 ? 3 : 2),
          );
    outline(f);
  },
};

// --- the Precursor Vault -----------------------------------------------------------------------------------------
/**
 * Fixed positions (two-cell room texture px) the reactivation surge relies on: the relic's centre and half height,
 * the cell's glass, the clamp arms' tips, the shelves of relics (centres, filled by tier) and the alarm lamps.
 */
export const VAULT = {
  relic: { cx: 176, cy: 76, hw: 9, hh: 26 },
  cell: { x0: 134, x1: 218, y0: 36, y1: 116 },
  clamps: [
    { x: 160, y: 76 },
    { x: 192, y: 76 },
  ],
  shelf: [
    { x: 238, y: 62 },
    { x: 256, y: 62 },
    { x: 274, y: 62 },
    { x: 238, y: 88 },
    { x: 256, y: 88 },
    { x: 274, y: 88 },
  ],
  lamps: [
    { x: 138, y: 34 },
    { x: 214, y: 34 },
  ],
} as const;
/** Relics on the shelves at a tier: 2 / 4 / 6. */
export const relicsAtTier = (tier: number): number => Math.max(2, Math.min(6, tier * 2));

/** The floating relic: an obelisk split down the middle, pearl leaves over a violet heart. `lit` 0 asleep, 1 awake. */
export function relic(b: PixelBuffer, cx: number, cy: number, open: number, lit: boolean): void {
  const { hh, hw } = VAULT.relic;
  for (let y = -hh; y <= hh; y++) {
    const w = Math.round(hw * Math.min(1, (hh - Math.abs(y) + 3) / 11));
    for (let x = -w - 1; x <= w + 1; x++) {
      const side = x < 0 ? -1 : 1;
      const px = cx + x + side * open;
      const edge = Math.abs(x) > w || Math.abs(y) === hh;
      b.set(
        px,
        cy + y + (side > 0 ? 2 : 0),
        edge
          ? OUTLINE
          : x < -w / 2
            ? tn(PEARL, 5)
            : x < 0
              ? tn(PEARL, 4)
              : x < w / 2
                ? tn(PEARL, 3)
                : tn(PEARL, 2),
      );
    }
    if (Math.abs(y) < hh - 4)
      for (let x = -open; x <= open; x++)
        b.set(
          cx + x,
          cy + y,
          lit ? tn(TEAL, Math.abs(x) < open ? 4 : 3) : tn(VIOLET, x === 0 ? 3 : 1),
        );
  }
  // carved seams
  for (const y of [-12, 0, 12]) {
    b.hline(cx - open - 6, cx - open - 3, cy + y, lit ? tn(TEAL, 4) : tn(PEARL, 1));
    b.hline(cx + open + 3, cx + open + 6, cy + y + 2, lit ? tn(TEAL, 3) : tn(PEARL, 1));
  }
}

/** The six relics' shapes (native px): a ring, a shard, an orb, a tablet, a key, a mask. */
const RELICS: readonly (readonly string[])[] = [
  ['..ppp..', '.p...p.', 'p.....p', 'p.....p', '.p...p.', '..ppp..'],
  ['...p...', '..pp...', '..ppp..', '.pppp..', '.ppppp.', 'ppppp..'],
  ['..ppp..', '.ppppp.', 'pptttpp', 'pptttpp', '.ppppp.', '..ppp..'],
  ['.ppppp.', '.pt.tp.', '.ppppp.', '.ptt.p.', '.ppppp.', '.ppppp.'],
  ['.ppp...', '.p.p...', '.ppp...', '..pppp.', '..p.p..', '..p....'],
  ['.ppppp.', 'pp.p.pp', 'ppppppp', '.pp.pp.', '.ppppp.', '..ppp..'],
];
export function relicOnShelf(b: PixelBuffer, i: number, lit: boolean): void {
  const s = VAULT.shelf[i];
  const rows = RELICS[i];
  if (!s || !rows) return;
  rows.forEach((row, j) =>
    [...row].forEach((ch, k) => {
      if (ch === '.') return;
      const x = s.x - 3 + k;
      const y = s.y - 6 + j;
      if (ch === 't') b.set(x, y, lit ? tn(TEAL, 4) : tn(VIOLET, 3));
      else if (lit) b.set(x, y, k < 3 ? tn(TEAL, 4) : tn(TEAL, 3));
      else b.set(x, y, k + j < 4 ? tn(PEARL, 5) : k + j < 8 ? tn(PEARL, 4) : tn(PEARL, 2));
    }),
  );
}

const precursorVault: RegionRoomStyle = {
  spec: { light: 'cold', wall: HULL, wallTone: 2, floor: 'grate', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    const V = VAULT;
    // the round vault door at the left: a steel wheel of a door on a heavy hinge
    const dx = bl + 38;
    const dy = bt + 50;
    for (let j = -34; j <= 34; j++)
      for (let i = -34; i <= 34; i++) {
        const d = Math.hypot(i, j);
        if (d > 34.4) continue;
        const lit = i + j < 0;
        let c: number;
        if (d > 33) c = OUTLINE;
        else if (d > 28) c = tn(HULL, lit ? 5 : 2);
        else if (d > 26.6) c = OUTLINE;
        else if (d > 13 && d < 14.2) c = tn(HULL, 1);
        else c = tn(ARMOR, lit ? 3 : 2);
        b.set(dx + i, dy + j, c);
      }
    for (let k = 0; k < 8; k++) {
      // the bolts, thrown
      const a = (k / 8) * Math.PI * 2 + 0.39;
      const x = Math.round(dx + Math.cos(a) * 30.5);
      const y = Math.round(dy + Math.sin(a) * 30.5);
      b.rect(x - 2, y - 2, 5, 5, OUTLINE);
      b.rect(x - 1, y - 1, 3, 3, tn(HAZARD, 1));
      b.set(x - 1, y - 1, tn(HAZARD, 2));
    }
    for (let k = 0; k < 3; k++) {
      // the hand wheel
      const a = (k / 3) * Math.PI + 0.5;
      const ex = Math.round(Math.cos(a) * 11);
      const ey = Math.round(Math.sin(a) * 11);
      b.line(dx - ex, dy - ey, dx + ex, dy + ey, tn(IVORY, 3));
      b.line(dx - ex, dy - ey + 1, dx + ex, dy + ey + 1, tn(HULL, 1));
    }
    b.rect(dx - 3, dy - 3, 7, 7, OUTLINE);
    b.rect(dx - 2, dy - 2, 5, 5, tn(ALERT, 1));
    b.set(dx - 1, dy - 1, tn(ALERT, 2));
    b.rect(dx + 32, dy - 16, 7, 33, OUTLINE);
    b.rect(dx + 33, dy - 15, 5, 31, tn(HULL, 4));
    // the containment cell: thick glass between two pylons, a dark back, field rings above and below
    const C = V.cell;
    b.rect(C.x0 - 1, C.y0 - 1, C.x1 - C.x0 + 3, C.y1 - C.y0 + 3, OUTLINE);
    b.rect(C.x0, C.y0, C.x1 - C.x0 + 1, C.y1 - C.y0 + 1, tn(GLASS, 1));
    for (let y = C.y0; y <= C.y1; y++)
      for (let x = C.x0; x <= C.x1; x++) {
        const k = (x - C.x0 + (y - C.y0)) % 34;
        if (k === 3 || k === 4) b.set(x, y, tn(GLASS, 2)); // the glass's own sheen
      }
    const post = tier >= 3 ? PEARL : HULL;
    for (const x of [C.x0 - 6, C.x1 - 1]) {
      b.rect(x - 1, C.y0 - 5, 10, C.y1 - C.y0 + 10, OUTLINE);
      b.rect(x, C.y0 - 4, 8, C.y1 - C.y0 + 8, tn(post, 3));
      b.vline(x, C.y0 - 4, C.y1 + 3, tn(post, 5));
      b.vline(x + 7, C.y0 - 4, C.y1 + 3, tn(post, 1));
      for (let y = C.y0 + 8; y < C.y1; y += 14) {
        b.rect(x + 2, y, 4, 6, OUTLINE);
        b.rect(x + 3, y + 1, 2, 4, tier >= 3 ? tn(TEAL, 3) : tn(VISOR, 2));
      }
    }
    for (const y of [C.y0 + 2, C.y1 - 8]) {
      b.rect(C.x0 + 14, y, C.x1 - C.x0 - 27, 7, OUTLINE);
      b.rect(C.x0 + 15, y + 1, C.x1 - C.x0 - 29, 5, tn(post, 4));
      b.hline(C.x0 + 18, C.x1 - 18, y + 3, tier >= 3 ? tn(TEAL, 4) : tn(VISOR, 3));
    }
    for (const l of V.lamps) {
      b.rect(l.x - 3, l.y - 3, 6, 4, OUTLINE);
      b.rect(l.x - 2, l.y - 2, 4, 2, tn(ALERT, 0));
    }
    // the clamp arms hold the relic without touching it
    V.clamps.forEach((c, i) => {
      const s = i === 0 ? -1 : 1;
      const root = i === 0 ? C.x0 + 2 : C.x1 - 2;
      for (const [out, tip] of [
        [-20, -7],
        [20, 7],
      ] as const) {
        b.line(root, c.y + out, c.x + s, c.y + tip, tn(HAZARD, 1));
        b.line(root, c.y + out + 1, c.x + s, c.y + tip + 1, tn(HAZARD, 0));
      }
      b.rect(c.x - 2, c.y - 9, 4, 19, OUTLINE);
      b.rect(c.x - 1, c.y - 8, 2, 17, tn(HULL, 5));
    });
    relic(b, V.relic.cx, V.relic.cy, 1, false);
    // the relic shelves at the right, filling by tier, each slot with its tag
    plate(box, V.shelf[0].x - 9, bt + 20, 54, 44, HULL, 1);
    V.shelf.forEach((s, i) => {
      b.hline(s.x - 7, s.x + 7, s.y + 1, tn(HULL, 5));
      b.hline(s.x - 7, s.x + 7, s.y + 2, tn(HULL, 1));
      if (i < relicsAtTier(tier)) {
        relicOnShelf(b, i, false);
        b.rect(s.x - 2, s.y + 3, 5, 2, tn(HAZARD, 1));
      } else b.rect(s.x - 1, s.y - 1, 3, 1, tn(HULL, 3));
    });
    // the watch post below them: the containment field's trace, and the shutdown handle under its guard
    consoleDesk(box, br - 66, 60, tier >= 3 ? TEAL : SCREEN, 6);
    screen(box, br - 60, bt + 69, 24, 11, 'vitals', tier >= 3 ? TEAL : GREEN, 2);
    screen(box, br - 30, bt + 69, 18, 11, 'graph', AMBER, 5);
    pipeV(box, br - 6, bt + 4, bb - 6, HULL, 2);
    lights(box, br - 52, bt + 8, [tn(GREEN, 3), tn(GREEN, 3), tn(AMBER, 1), tn(ALERT, 0)]);
    if (tier >= 2) {
      // scanning lamps aimed at the relic from the pylons
      for (const x of [C.x0 + 6, C.x1 - 6]) {
        b.rect(x - 2, C.y0 + 10, 5, 4, OUTLINE);
        b.rect(x - 1, C.y0 + 11, 3, 2, tn(VISOR, 3));
        glowCone(box, x, C.y0 + 15, C.y0 + 32, 1, 4, tn(VISOR, 0));
      }
    }
    // the line nobody crosses
    floorHazard(box, C.x0 - 10, C.x1 + 10, 0.1, 0.24);
    stencil(box, 'CELL', C.x0 + 35, C.y1 + 5, tn(HAZARD, 2));
    wallSign(box, 'VLT', bl + 82, bt + 2);
  },
  fore: (f, box) => {
    // two shield lamps on stands watching the cell, and a cable between them
    const B = box.B;
    for (const x of [box.L + 96, box.R - 92]) {
      f.rect(x, B - 14, 3, box.H - B + 14, tn(GUN, 3));
      f.rect(x - 5, B - 22, 13, 9, tn(HULL, 3));
      f.hline(x - 5, x + 7, B - 22, tn(HULL, 5));
      f.rect(x - 3, B - 20, 9, 4, tn(VISOR, 2));
    }
    outline(f);
    for (let x = box.L + 100; x < box.R - 92; x++) {
      const t = (x - box.L - 100) / (box.R - box.L - 192);
      f.set(x, Math.round(box.H - 6 + 8 * t * (1 - t)), tn(SUIT, 2));
    }
  },
};

export const REGION_ROOMS = { rec_deck: recDeck, precursor_vault: precursorVault } as const;
