/**
 * Two more pictures for the opening's story cards (./cards.ts), 320 x 180: the plot on the bridge with the five Outers
 * round Steadfast, and the last clamp with its crank on the far side. DOM-free.
 */
import { stencil, stencilWidth } from '../ember/marks';
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  AMBER,
  EMBER,
  GREEN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  SCREEN,
  SKIN_DEEP,
  SKIN_LIGHT,
  SUIT,
  VISOR,
  WARM,
  type Ramp,
} from '../palette';
import { colonistFrame, colonistLook } from '../ship/colonist';
import { hash } from '../tiles';
import { Sculpt, tn, vnoise, type Finish } from './sculpt';
import { slipLamp, slipTower, slipTruss, yardHand } from './slip';
import { steadfastBelow } from './worlds';

const W = 320;
const H = 180;

/** The same picture with its lamps out: every tone `by` steps down, what glows left alone. */
function unlit(src: PixelBuffer, by: number): PixelBuffer {
  const b = new PixelBuffer(src.w, src.h);
  const ramps: readonly Ramp[] = [HULL, ROCK, HAZARD, IVORY, LAMP, WARM, SUIT, ORANGE, RUST];
  for (let i = 0; i < src.px.length; i++) {
    const c = src.px[i] as number;
    if (!c) continue;
    const r = ramps.find((q) => q.includes(c));
    b.px[i] = r ? tn(r, Math.max(0, r.indexOf(c) - by)) : c;
  }
  return b;
}

// --- Outer Four -----------------------------------------------------------------------------------------------------
/** The plot: Steadfast in the middle of it, and the five stations in a ring round her, all still green. */
export function outerFour(): PixelBuffer {
  const b = new PixelBuffer(W, H);
  const cx = 160;
  const cy = 128;
  const rx = 126;
  const ry = 34;
  // the bridge: a low bulkhead lit from the table, ribs, and the forward windows with the dock outside
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x - cx) / 190, (y - 104) / 92);
      const near = d < 0.42 ? 2 : d < 0.72 ? ((x + y) % 2 ? 2 : 1) : d < 0.95 ? 1 : (x + y) % 2;
      b.set(x, y, tn(HULL, near));
    }
  const out = steadfastBelow({ w: 300, h: 150, stations: 0 });
  const truss = slipTruss();
  for (const at of [-70, 106, 282]) out.blit(truss, at, 2);
  for (const at of [-26, 62, 150, 238]) out.blit(slipLamp(0), at - 36, 39);
  const panes = [
    [18, 88],
    [94, 226],
    [232, 302],
  ] as const;
  for (const [x0, x1] of panes) {
    b.rect(x0 - 4, 8, x1 - x0 + 9, 57, OUTLINE);
    b.rect(x0 - 3, 9, x1 - x0 + 7, 55, tn(HULL, 3));
    b.hline(x0 - 3, x1 + 3, 9, tn(HULL, 5));
    b.rect(x0 - 1, 11, x1 - x0 + 3, 51, OUTLINE);
    for (let y = 12; y < 61; y++)
      for (let x = x0; x <= x1; x++) b.set(x, y, out.get(x - 12, y + 26));
    // the glass: one long glint
    for (let y = 12; y < 61; y++)
      for (const k of [0, 1, 5])
        if ((y + k) % 2 && x0 + 26 - (y >> 1) + k <= x1)
          b.set(x0 + 26 - (y >> 1) + k, y, tn(ACCENT, 1));
  }
  // consoles along the bulkhead, their screens on
  b.rect(0, 74, W, 22, OUTLINE);
  b.rect(0, 75, W, 21, tn(HULL, 2));
  b.hline(0, W - 1, 75, tn(HULL, 5));
  for (let i = 0; i < 9; i++) {
    const x = 6 + i * 36;
    b.rect(x, 79, 26, 13, OUTLINE);
    b.rect(x + 1, 80, 24, 11, tn(SCREEN, 0));
    for (let j = 0; j < 4; j++)
      b.hline(
        x + 3,
        x + 6 + Math.floor(hash(i, j, 700) * 16),
        82 + j * 2,
        tn(i % 4 === 2 ? AMBER : SCREEN, i % 4 === 2 ? 1 : 2 + (j % 2)),
      );
    b.set(x + 29, 82, tn(GREEN, 4));
    b.set(x + 31, 82, tn(AMBER, 1));
  }
  // the speaker over the console: Wren's light
  b.rect(149, 66, 22, 7, OUTLINE);
  b.rect(150, 67, 20, 5, tn(HULL, 3));
  for (let x = 152; x < 163; x += 2) b.vline(x, 68, 70, OUTLINE);
  b.rect(165, 68, 3, 3, tn(VISOR, 3));
  // who is at it: the executive officer over the yard report, and the watch with its back to us
  const figure = (buf: PixelBuffer, x: number, foot: number, flip = false): void =>
    b.blit(buf, x - 24, foot - 72, flip);
  figure(colonistFrame(colonistLook('w2', 'jumpsuit'), 'work', 0), 282, 116, true);
  figure(colonistFrame(colonistLook('w5', 'jumpsuit'), 'idle', 0), 250, 108, true);
  figure(colonistFrame(colonistLook('okafor', 'officer', 'okafor_reyes'), 'work', 0), 82, 112);
  // her slate
  b.rect(91, 72, 13, 11, OUTLINE);
  b.rect(92, 73, 11, 9, tn(LAMP, 2));
  for (let j = 0; j < 3; j++) b.hline(94, 101 - ((j * 5) % 4), 75 + j * 2, tn(LAMP, 0));
  b.rect(91, 80, 3, 3, tn(SKIN_DEEP, 2));
  // the table
  const at = (a: number, r: number): [number, number] => [
    cx + Math.cos(a) * rx * r,
    cy + Math.sin(a) * ry * r,
  ];
  for (let y = 88; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / (rx + 8);
      const top = (y + 0.5 - cy) / (ry + 5);
      const k = Math.hypot(dx, top);
      if (Math.abs(dx) < 1 && y > cy && k > 1) {
        // its side: a steel drum with a lit seam
        const down = y - (cy + Math.sqrt(1 - dx * dx) * (ry + 5));
        const l = dx < -0.72 ? 1 : dx < -0.2 ? 3 : dx < 0.45 ? 2 : 1;
        if (Math.abs(dx) < 0.97 - Math.max(0, down - 9) * 0.008)
          b.set(
            x,
            y,
            down < 1.4
              ? OUTLINE
              : down < 5
                ? tn(HULL, l + 1)
                : down < 7
                  ? tn(SCREEN, 2)
                  : tn(HULL, Math.abs((dx * 9) % 1) < 0.08 ? 0 : l),
          );
        continue;
      }
      if (k > 1) continue;
      if (k > 0.945) {
        b.set(x, y, k > 0.985 ? OUTLINE : tn(HULL, top < 0 ? 3 : 5));
        continue;
      }
      // the glass, brightest under the world
      const g = Math.hypot(dx, top);
      const t = g < 0.2 ? 2 : g < 0.34 ? 1 + ((x + y) % 2) : g < 0.72 ? 1 : (x + y) % 2;
      b.set(x, y, tn(SCREEN, t));
    }
  // range rings and bearings
  for (const [r, c] of [
    [0.3, 2],
    [0.52, 2],
    [0.78, 3],
  ] as const)
    for (let i = 0; i < 700; i++) {
      const a = (i / 700) * Math.PI * 2;
      if (r < 0.7 && i % 9 > 5) continue;
      const [x, y] = at(a, r);
      b.set(Math.floor(x), Math.floor(y), tn(SCREEN, c));
    }
  for (let i = 0; i < 24; i++)
    for (let r = i % 6 ? 0.85 : 0.32; r < 0.9; r += 0.008) {
      const [x, y] = at((i / 24) * Math.PI * 2, r);
      b.set(Math.floor(x), Math.floor(y), tn(SCREEN, i % 6 ? 3 : 2));
    }
  // Steadfast, standing in her column of light
  const gy = cy - 27;
  const R = 21;
  for (let y = gy; y < cy + 2; y++) {
    const half = R * (0.35 + (0.55 * (cy - y)) / 27);
    for (let x = Math.ceil(cx - half); x < cx + half; x++)
      if ((x + y * 2) % 4 === 0) b.set(x, y, tn(VISOR, 1));
  }
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y) / R;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d * d);
      const u = x / (0.5 + nz * 0.5) + 60;
      const v = y / (0.5 + nz * 0.5) + 60;
      const land = vnoise(u, v, 13, 941) * 0.7 + vnoise(u, v, 5, 942) * 0.3 > 0.5;
      const lit = (-x * 0.5 - y * 0.6) / R + nz * 0.62;
      const t = lit > 0.62 ? 1 : lit > 0.2 ? 0 : -1;
      const town = land && hash(x, y, 943) < 0.07;
      b.set(
        cx + x,
        gy + y,
        d > 0.94
          ? tn(VISOR, 3)
          : town
            ? tn(LAMP, 3)
            : (y + 40) % 8 === 0 && (x + y) % 2
              ? tn(VISOR, 2)
              : land
                ? tn(VISOR, 2 + t)
                : tn(SCREEN, 1 + t),
      );
    }
  // the five of them: a green light on a stem over its place on the ring, a pool of it on the glass
  for (let i = 0; i < 5; i++) {
    const [fx, fy] = at(-Math.PI / 2 + 0.36 + (i * Math.PI * 2) / 5, 0.78);
    const x = Math.round(fx);
    const y = Math.round(fy);
    const s = y > cy ? 5 : 4;
    const up = y > cy ? 17 : 13;
    for (let j = -3; j <= 3; j++)
      for (let k = -10; k <= 10; k++) {
        const d = Math.hypot(k / 10, j / 3.4);
        if (d < 1 && (d < 0.55 || (k + j) % 2 === 0))
          b.set(x + k, y + j, tn(GREEN, d < 0.35 ? 3 : 2));
      }
    b.vline(x, y - up, y, tn(GREEN, 3));
    const my = y - up - s;
    for (let j = -s - 1; j <= s + 1; j++)
      for (let k = -s - 1; k <= s + 1; k++) {
        const d = Math.abs(j) + Math.abs(k);
        if (d === s + 1) b.set(x + k, my + j, OUTLINE);
        else if (d <= s) b.set(x + k, my + j, tn(GREEN, d < 2 ? 4 : k + j < 0 ? 4 : 3));
      }
    b.rect(x - 1, my - 1, 2, 2, tn(IVORY, 5));
  }
  return b;
}

// --- Clamp six ------------------------------------------------------------------------------------------------------
/** Moreau in the ship's suit, from the side, facing right, Rask's wrench in his hand. Feet at (30, 92). */
function moreauSuited(): PixelBuffer {
  const s = new Sculpt(76, 96);
  const suit: Finish = { ramp: IVORY, bands: [0.0, 0.45, 0.85], hi: 4 };
  const trim: Finish = { ramp: ORANGE, bands: [0.1, 0.6] };
  const dark: Finish = { ramp: SUIT, bias: 1 };
  // far arm, on the door's edge
  s.limb([[33, 32, 4.4, 0], [43, 30, 4, 0], [51, 23, 3.4, 0]], suit); // prettier-ignore
  // legs: the near one forward on the sill
  s.limb([[28, 54, 6.2, 0], [25, 70, 5.4, 0], [21, 86, 4.8, 0]], suit); // prettier-ignore
  s.limb([[19, 89, 4, 1], [26, 90, 3.4, 1]], dark); // prettier-ignore
  s.limb([[31, 54, 6.6, 4], [36, 70, 5.6, 4], [35, 86, 5, 4]], suit); // prettier-ignore
  s.limb([[34, 89, 4.2, 5], [42, 90, 3.6, 5]], dark); // prettier-ignore
  s.limb([[33, 68, 5.9, 5], [37, 71, 5.9, 5]], trim); // prettier-ignore
  // pack, body, belt
  s.limb([[18, 30, 6.4, 0], [18, 48, 6.4, 0]], { ramp: ROCK }); // prettier-ignore
  s.limb([[29, 52, 8, 4], [30, 32, 8.8, 4]], suit); // prettier-ignore
  s.limb([[23, 51, 4.6, 6], [36, 51, 4.6, 6]], dark); // prettier-ignore
  s.dome(33, 17, 11.5, 11.5, 11, { ramp: IVORY, bands: [-0.1, 0.35, 0.75] }, 4);
  // the near arm hangs, the hand shut on the wrench
  s.limb([[28, 32, 5, 10], [25, 45, 4.4, 10], [33, 57, 3.8, 10]], suit); // prettier-ignore
  s.limb([[26, 39, 5, 11], [25.6, 42, 5, 11]], trim); // prettier-ignore
  s.dome(34, 58, 4, 4, 4, dark, 12);
  const b = s.render();
  // the visor: his face behind it, lit from across the gap
  for (let y = -7; y <= 7; y++)
    for (let x = -5; x <= 7; x++) {
      const d = Math.hypot(x / 7, y / 7.4);
      if (d >= 1 || !b.get(37 + x, 17 + y)) continue;
      const face = Math.hypot((x - 1) / 4.2, (y - 1) / 5.4) < 1;
      b.set(
        37 + x,
        17 + y,
        d > 0.86
          ? OUTLINE
          : face
            ? y < -3
              ? tn(RUST, 3)
              : y > 3 && x < 3
                ? tn(RUST, 2)
                : tn(SKIN_LIGHT, x > 1 ? 3 : 2)
            : tn(VISOR, 0),
      );
    }
  b.set(40, 16, OUTLINE);
  b.vline(43, 12, 16, tn(VISOR, 4));
  b.set(42, 11, tn(VISOR, 4));
  // the wrench: as long as his arm, steel, its jaw open
  const w = new PixelBuffer(76, 96);
  for (let i = 0; i < 30; i++)
    for (let k = 0; k < 4; k++) {
      const x = 26 + i;
      const y = 63 - Math.round(i * 0.5) + k;
      w.set(x, y, tn(ROCK, k === 0 ? 5 : k < 3 ? 4 : 2));
    }
  for (const [x, y, ww, hh] of [
    [54, 42, 5, 8],
    [58, 38, 9, 5],
    [59, 46, 8, 5],
  ] as const) {
    // prettier-ignore
    w.rect(x, y, ww, hh, tn(ROCK, 4));
    w.hline(x, x + ww - 1, y, tn(ROCK, 5));
    w.hline(x, x + ww - 1, y + hh - 1, tn(ROCK, 2));
  }
  outline(w, OUTLINE);
  const out = new PixelBuffer(76, 96);
  out.blit(b, 0, 0);
  out.blit(w, 0, 0);
  // the glove over it
  for (let y = 54; y < 63; y++)
    for (let x = 30; x < 38; x++)
      if (Math.hypot(x - 33.5, y - 58) < 4) out.set(x, y, tn(SUIT, y < 57 ? 3 : 2));
  return out;
}

/** The last clamp, laid across the gap: its jaws on the ship's lug (left), its housing and crank on the dock. */
function lastClamp(): PixelBuffer {
  const s = new Sculpt(200, 70);
  const steel: Finish = { ramp: ROCK };
  // the ram, out of its sleeve
  s.limb([[70, 34, 6, 0], [150, 34, 6, 0]], steel); // prettier-ignore
  s.limb([[120, 34, 9, 1], [160, 34, 9, 1]], { ramp: HULL, bias: 1 }); // prettier-ignore
  for (const e of [-1, 1])
    s.limb([[58, 34 + e * 14, 5.4, 4], [38, 34 + e * 22, 5.4, 4], [14, 34 + e * 11, 3.8, 4]], steel); // prettier-ignore
  s.plate([[50, 13], [82, 13], [82, 55], [50, 55]], { ramp: HAZARD, bands: [0.15, 0.7], hi: 2 }, 3, 8); // prettier-ignore
  for (const e of [-1, 1]) s.dome(56, 34 + e * 16, 4.4, 4.4, 3, { ramp: HULL, bias: 1 }, 14);
  // the housing on the dock
  s.plate([[152, 10], [180, 10], [180, 58], [152, 58]], { ramp: HULL, bands: [-0.05, 0.4, 0.8], bias: 1 }, 4, 6); // prettier-ignore
  const b = s.render();
  b.rect(58, 24, 20, 20, OUTLINE);
  stencil(b, '6', 68 - (stencilWidth('6', 3) >> 1), 27, tn(IVORY, 5), 3);
  return b;
}

/** The hand crank: a spoked wheel on the back of the housing, its handle up. */
function crank(): PixelBuffer {
  const b = new PixelBuffer(44, 44);
  const [cx, cy, r] = [22, 26, 13];
  for (let y = 0; y < 44; y++)
    for (let x = 0; x < 44; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const spoke = Math.abs(x - cx) < 1.4 || Math.abs(y - cy) < 1.4;
      if (d < 3.4 || (d > r - 3 && d < r) || (spoke && d < r))
        b.set(x, y, tn(RUST, x + y < cx + cy ? 4 : 3));
    }
  b.rect(cx + 5, 7, 4, 9, tn(HAZARD, 1));
  b.vline(cx + 5, 7, 15, tn(HAZARD, 2));
  outline(b, OUTLINE);
  return b;
}

/** The last clamp: Moreau in the open lock with the wrench, four metres of nothing, and the crank on the other side. */
export function clampSix(): PixelBuffer {
  const b = steadfastBelow({ w: W, h: H, stations: 0, pale: 0.3 });
  // the dock: dead tower and gantry
  b.blit(unlit(slipTower(false), 1), 236, -78);
  b.blit(unlit(slipTruss(), 2), 100, -28);
  b.blit(unlit(slipTruss(), 2), 276, -28);
  b.blit(unlit(slipLamp(2), 1), 108, 10);
  // --- the ship: her flank cut by the open lock
  const SILL = 116;
  const edge = (y: number): number => 82 + Math.round((y - 90) * -0.05) + (y > SILL + 10 ? 4 : 0);
  for (let y = 0; y < H; y++)
    for (let x = 0; x <= edge(y); x++) {
      const d = edge(y) - x;
      const lock = y > 16 && y < SILL;
      if (lock && d > 9) {
        // inside: a lit chamber, its far door shut
        const wall = Math.hypot((x - 34) / 62, (y - 20) / 96);
        b.set(
          x,
          y,
          tn(
            wall < 0.4 ? WARM : HULL,
            wall < 0.4
              ? 3 - ((x + y) % 2) * +(wall > 0.3)
              : wall < 0.75
                ? 4 - ((x + y) % 2) * +(wall > 0.6)
                : 3,
          ),
        );
        continue;
      }
      if (lock) {
        b.set(
          x,
          y,
          d < 1
            ? OUTLINE
            : d > 8
              ? OUTLINE
              : ((x + y) >> 2) % 2
                ? tn(HAZARD, d > 5 ? 1 : 2)
                : tn(SUIT, 1),
        );
        continue;
      }
      // plate: tall armour, each lit along its top, bolted at the corners
      const v = y > SILL ? y - SILL : y + 22;
      const row = Math.floor(v / 32);
      const u = x + row * 27;
      const [px, py] = [u % 58, v % 32];
      const tone = hash(Math.floor(u / 58), row, 944) < 0.4 ? 1 : 2;
      b.set(
        x,
        y,
        d < 1
          ? tn(ROCK, 5)
          : d < 3
            ? tn(ROCK, 4)
            : px === 0 || py === 0
              ? tn(ROCK, 0)
              : py === 1 || px === 1
                ? tn(ROCK, tone + 1)
                : (px === 5 || px === 53) && (py === 5 || py === 27)
                  ? tn(ROCK, 4)
                  : tn(ROCK, tone),
      );
    }
  // the chamber's furniture: lintel lamp, inner door, a rail of empty suits, the deck
  b.rect(0, 16, 74, 3, OUTLINE);
  b.rect(0, 17, 72, 1, tn(HULL, 5));
  b.rect(22, 18, 26, 4, OUTLINE);
  b.rect(23, 18, 24, 3, tn(LAMP, 3));
  b.rect(-2, 34, 24, SILL - 34, OUTLINE);
  b.rect(0, 36, 20, SILL - 36, tn(HULL, 3));
  b.vline(20, 36, SILL, tn(HULL, 5));
  b.hline(0, 20, 36, tn(HULL, 5));
  for (let y = -8; y <= 8; y++)
    for (let x = -8; x <= 8; x++) {
      const d = Math.hypot(x, y);
      if (d < 8) b.set(8 + x, 56 + y, d > 6 ? OUTLINE : tn(LAMP, y + x < -3 ? 3 : 2));
    }
  b.rect(12, 80, 6, 10, tn(HULL, 1));
  b.rect(14, 82, 2, 3, tn(EMBER, 3));
  for (let i = 0; i < 2; i++) {
    b.rect(28 + i * 11, 30, 9, 26, OUTLINE);
    b.rect(29 + i * 11, 31, 7, 24, tn(HULL, 2));
    b.hline(29 + i * 11, 35 + i * 11, 31, tn(HULL, 5));
    b.rect(31 + i * 11, 40, 3, 5, tn(ORANGE, 3));
  }
  b.rect(0, SILL - 3, 84, 3, tn(HULL, 5));
  b.hline(0, 84, SILL - 4, OUTLINE);
  for (let x = 1; x < 80; x += 4) b.set(x, SILL - 2, tn(HULL, 2));
  // --- the dock's lower stage, and what stands on it
  b.rect(236, 84, 84, 8, OUTLINE);
  b.rect(237, 85, 83, 5, tn(HULL, 3));
  b.hline(237, W - 1, 85, tn(HULL, 5));
  for (let x = 240; x < W; x += 26) {
    b.rect(x, 54, 3, 31, OUTLINE);
    b.vline(x + 1, 54, 84, tn(ROCK, 3));
  }
  for (const y of [54, 68]) {
    b.rect(236, y, 84, 3, OUTLINE);
    b.hline(237, W - 1, y + 1, tn(ROCK, y === 54 ? 4 : 3));
  }
  for (let y = 92; y < H; y++)
    for (let x = 252; x < W; x++) {
      const l = Math.hypot(x - 268, (y - 152) * 1.05);
      b.set(
        x,
        y,
        l < 20
          ? tn(ROCK, 4)
          : l < 34
            ? tn(ROCK, 3 - ((x + y) % 2))
            : l < 52
              ? tn(HULL, 3 - ((x + y) % 2))
              : tn(HULL, x % 22 < 2 ? 0 : 1),
      );
    }
  // --- the clamp on her lug
  b.blit(crank(), 246, 98);
  for (const [x, w, h] of [
    [84, 16, 14],
    [98, 9, 26],
  ] as const) {
    b.rect(x, 149 - h / 2 - 1, w + 1, h + 2, OUTLINE);
    b.rect(x, 149 - h / 2, w, h, tn(ROCK, 3));
    b.hline(x, x + w - 1, 149 - h / 2, tn(ROCK, 5));
    b.hline(x, x + w - 1, 148 + h / 2, tn(ROCK, 1));
  }
  b.blit(lastClamp(), 80, 115);
  // --- who is over there with a torch, and who is not
  b.blit(yardHand(0), 246, 104, true);
  b.blit(moreauSuited(), 36, SILL - 4 - 92);
  return b;
}
