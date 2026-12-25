/**
 * P6: what is drawn over a room in pixel art: the construction scaffold, the Wrecked overlay and its repair scaffold,
 * the incident effects (fire, hull breach, power surge, the Vigil lance), the Shield Array's charge lights, the Lab's
 * research holos and the Vigil overhead. Overlays are transparent but for their pieces; the only translucent colour is
 * the shared unit shadow (soot). Sizes and anchors follow src/game/colony/art.ts.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  EMBER,
  FLASH,
  HAZARD,
  HULL,
  IVORY,
  OLIVE,
  OUTLINE,
  PEARL,
  RUST,
  SCREEN,
  SHADOW,
  STAR,
  SUIT,
  TEAL,
  VIOLET,
  VISOR,
  WOOD,
} from '../palette';
import { hash } from '../tiles';
import { BAY_INSET, CELL_H, CELL_W, ROOM_H, ROOM_PAD_TOP, boxGeometry, fillPoly, tn } from './box';

const SLAB_H = 44;
export const LANCE_H = 2 * CELL_H + SLAB_H;
export const VIGIL_W = 260;
export const VIGIL_H = 120;

/** A scaffold pole (vertical), outlined. */
function pole(b: PixelBuffer, x: number, y0: number, y1: number, c = tn(HAZARD, 1)): void {
  b.rect(x - 1, y0, 4, y1 - y0 + 1, OUTLINE);
  b.vline(x, y0, y1, c);
  b.vline(x + 1, y0, y1, tn(HAZARD, 0));
}

function plank(b: PixelBuffer, x0: number, x1: number, y: number): void {
  b.rect(x0, y - 1, x1 - x0 + 1, 5, OUTLINE);
  b.hline(x0 + 1, x1 - 1, y, tn(WOOD, 3));
  b.hline(x0 + 1, x1 - 1, y + 1, tn(WOOD, 2));
  b.hline(x0 + 1, x1 - 1, y + 2, tn(WOOD, 1));
}

/** Scaffolding over a room being built or refitted, `cells` wide: poles, planks, hazard tape, a welder's sparks. */
export function construction(cells: number, repair = false): PixelBuffer {
  const g = boxGeometry(cells);
  const b = new PixelBuffer(g.W, g.H);
  const top = g.T + 8;
  const bottom = g.B - 2;
  const step = 44;
  for (let x = g.L + 14; x < g.R - 8; x += step) pole(b, x, top, bottom);
  for (const y of [top + 38, top + 80]) plank(b, g.L + 10, g.R - 10, y);
  // cross braces
  for (let x = g.L + 14; x + step < g.R - 8; x += step) {
    b.line(x + 2, top + 40, x + step - 1, top + 78, tn(HULL, 4));
    b.line(x + 2, top + 41, x + step - 1, top + 79, OUTLINE);
  }
  // hazard tape across the front
  for (let x = g.L + 2; x < g.R - 1; x++) {
    const y = bottom - 22 + Math.round(Math.sin(x * 0.05) * 2);
    b.set(x, y, ((x >> 2) & 1) === 0 ? tn(HAZARD, 2) : OUTLINE);
    b.set(x, y + 1, ((x >> 2) & 1) === 0 ? tn(HAZARD, 1) : OUTLINE);
  }
  // a tarp hanging from the top plank on part of the frame
  for (let i = 0; i < cells; i++) {
    const x0 = g.L + 30 + i * CELL_W;
    fillPoly(
      b,
      [
        [x0, top + 40],
        [x0 + 34, top + 40],
        [x0 + 30, top + 76],
        [x0 + 4, top + 78],
      ],
      repair ? tn(OLIVE, 2) : tn(ACCENT, 1),
    );
    for (let y = top + 44; y < top + 76; y += 6)
      b.hline(x0 + 3, x0 + 30, y, repair ? tn(OLIVE, 1) : tn(ACCENT, 0));
    // welding sparks
    const sx = x0 + 70;
    const sy = top + 30;
    for (let k = 0; k < 8; k++) {
      const a = hash(k, i, 3) * Math.PI;
      const r = 2 + hash(k, i, 4) * 8;
      b.set(
        sx + Math.round(Math.cos(a) * r),
        sy + Math.round(Math.sin(a) * r * 0.6) + 2,
        tn(FLASH, k % 3 ? 2 : 3),
      );
    }
    b.rect(sx - 1, sy, 3, 3, tn(STAR, 2));
  }
  // a tool cart / a materials stack on the deck
  const cx = g.R - 46;
  b.rect(cx - 1, bottom - 13, 30, 14, OUTLINE);
  b.rect(cx, bottom - 12, 28, 6, tn(repair ? ALERT : OLIVE, repair ? 1 : 3));
  b.rect(cx, bottom - 6, 28, 5, tn(HULL, 3));
  b.hline(cx, cx + 27, bottom - 12, tn(repair ? ALERT : OLIVE, 2));
  for (const dx of [3, 23]) b.rect(cx + dx, bottom, 3, 2, OUTLINE);
  if (!repair) {
    for (let k = 0; k < 3; k++) {
      b.rect(g.L + 20, bottom - 4 - k * 4, 40, 4, OUTLINE);
      b.hline(g.L + 21, g.L + 58, bottom - 3 - k * 4, tn(HULL, 4));
      b.hline(g.L + 21, g.L + 58, bottom - 2 - k * 4, tn(HULL, 2));
    }
  }
  return b;
}

/** A Wrecked room's overlay: soot, a fallen beam, buckled plates, debris, a sparking cable. */
export function wrecked(cells: number): PixelBuffer {
  const g = boxGeometry(cells);
  const b = new PixelBuffer(g.W, g.H);
  // soot in hard-edged blotches (the shadow tone, the only translucent colour)
  for (let y = g.T; y <= g.B; y++)
    for (let x = g.L; x <= g.R; x++) {
      const n = hash(x >> 3, y >> 3, 61) * 0.7 + hash(x >> 1, y >> 1, 62) * 0.3;
      if (n > 0.42 || y < g.T + 20) b.set(x, y, SHADOW);
    }
  for (let i = 0; i < cells; i++) {
    const x0 = g.L + i * CELL_W;
    // fallen beam
    fillPoly(
      b,
      [
        [x0 + 20, g.T + 6],
        [x0 + 28, g.T + 2],
        [x0 + 120, g.B - 4],
        [x0 + 110, g.B],
      ],
      OUTLINE,
    );
    fillPoly(
      b,
      [
        [x0 + 22, g.T + 6],
        [x0 + 27, g.T + 4],
        [x0 + 117, g.B - 5],
        [x0 + 111, g.B - 2],
      ],
      tn(OLIVE, 2),
    );
    b.line(x0 + 27, g.T + 4, x0 + 117, g.B - 5, tn(OLIVE, 4));
    // debris on the deck
    for (let k = 0; k < 8; k++) {
      const x = x0 + 10 + Math.round(hash(k, i, 7) * (CELL_W - 30));
      const y = g.B - 4 - Math.round(hash(k, i, 8) * 16);
      const w = 4 + Math.round(hash(k, i, 9) * 9);
      fillPoly(
        b,
        [
          [x, y],
          [x + w, y - 2],
          [x + w + 2, y + 3],
          [x + 1, y + 4],
        ],
        k % 2 ? tn(RUST, 2) : tn(HULL, 3),
      );
    }
    // sparking cable from the ceiling
    const cx = x0 + 140;
    for (let y = g.T; y < g.T + 34; y++) {
      const xx = cx + Math.round(Math.sin(y * 0.2) * 2);
      b.set(xx, y, tn(SUIT, 2));
      b.set(xx + 1, y, OUTLINE);
    }
    for (const [dx, dy] of [
      [-2, 1],
      [2, 2],
      [0, 4],
      [-3, 5],
      [3, 6],
    ] as const)
      b.set(cx + dx, g.T + 34 + dy, tn(FLASH, 3));
  }
  // buckled frame corner
  b.line(g.L, g.T + 10, g.L + 18, g.T, tn(HULL, 4));
  return b;
}

/** Fire, frame 0..3: flames along the deck, a hot glow on the back wall, smoke under the ceiling (one cell). */
export function fire(frame: number): PixelBuffer {
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const floor = ROOM_H - 6;
  // smoke under the ceiling (dark rolling band)
  for (let y = ROOM_PAD_TOP + 2; y < ROOM_PAD_TOP + 26; y++)
    for (let x = BAY_INSET + 1; x < CELL_W - BAY_INSET - 1; x++) {
      const n = hash((x + frame * 3) >> 3, y >> 2, 71);
      if (n > 0.35 + (y - ROOM_PAD_TOP) / 40) b.set(x, y, n > 0.75 ? tn(HULL, 1) : SHADOW);
    }
  // flame tongues
  for (let x = BAY_INSET + 4; x < CELL_W - BAY_INSET - 4; x++) {
    const base = 18 + 14 * Math.sin(x * 0.11 + frame * 1.7) + 10 * Math.sin(x * 0.27 - frame * 2.3);
    const h = Math.max(4, Math.round(base * (0.6 + 0.4 * hash(x >> 2, frame, 72))));
    for (let k = 0; k < h; k++) {
      const t = k / h;
      const c =
        t < 0.25 ? tn(FLASH, 3) : t < 0.5 ? tn(FLASH, 2) : t < 0.8 ? tn(EMBER, 3) : tn(EMBER, 2);
      b.set(x, floor - k, c);
    }
  }
  // embers flying
  for (let k = 0; k < 10; k++) {
    const x = BAY_INSET + Math.round(hash(k, frame, 73) * (CELL_W - 2 * BAY_INSET));
    const y = floor - 40 - Math.round(hash(k, frame, 74) * 50);
    b.set(x, y, tn(FLASH, 2));
  }
  outline(b, tn(EMBER, 1));
  return b;
}

/** A hull breach, frame 0..2: a torn plate on the back wall, frost and debris streaming out through it. */
export function breach(frame: number): PixelBuffer {
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const cx = 88;
  const cy = 58;
  // the hole: jagged dark rim and the void
  for (let j = -16; j <= 16; j++)
    for (let i = -22; i <= 22; i++) {
      const a = Math.atan2(j, i);
      const r = 14 + 5 * Math.sin(a * 5) + 3 * Math.sin(a * 11);
      const d = Math.hypot(i, j * 1.3);
      if (d < r) b.set(cx + i, cy + j, d < r - 3 ? tn(SUIT, 0) : tn(HULL, 4));
      if (d < r - 4 && hash(i, j, 80) < 0.03) b.set(cx + i, cy + j, tn(STAR, 1));
    }
  // frost streams pulled into the hole (lines converging), animated
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const r0 = 30 + ((k * 7 + frame * 9) % 40);
    const x = Math.round(cx + Math.cos(a) * r0 * 1.5);
    const y = Math.round(cy + Math.sin(a) * r0 * 0.8);
    b.line(
      x,
      y,
      Math.round(cx + Math.cos(a) * 24),
      Math.round(cy + Math.sin(a) * 14),
      k % 3 ? tn(IVORY, 4) : tn(STAR, 2),
    );
  }
  // red emergency wash bands at the edges (hard)
  for (let y = ROOM_PAD_TOP + 2; y < ROOM_PAD_TOP + 5; y++)
    for (let x = BAY_INSET + 1; x < CELL_W - BAY_INSET - 1; x++)
      if ((x + frame) % 6 < 3) b.set(x, y, tn(ALERT, 1));
  // debris tumbling in
  for (let k = 0; k < 6; k++) {
    const t = ((k * 13 + frame * 17) % 40) / 40;
    const x = Math.round(lerpN(20 + k * 22, cx, t));
    const y = Math.round(lerpN(110 - k * 6, cy, t));
    b.rect(x, y, 3, 2, tn(HULL, 3));
    b.set(x - 1, y, OUTLINE);
  }
  return b;
}

const lerpN = (a: number, c: number, t: number) => a + (c - a) * t;

/** A power surge, frame 0..2: arcs between the conduits, a blown lamp, sparks. */
export function surge(frame: number): PixelBuffer {
  const b = new PixelBuffer(CELL_W, ROOM_H);
  const arcs = [
    [30, 40, 90, 70],
    [140, 36, 100, 96],
    [60, 100, 120, 120],
  ];
  arcs.forEach(([x0, y0, x1, y1], k) => {
    if ((k + frame) % 3 === 2) return;
    let px = x0 as number;
    let py = y0 as number;
    const n = 9;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const nx = Math.round(
        lerpN(x0 as number, x1 as number, t) + (i < n ? (hash(i, k, frame + 90) - 0.5) * 16 : 0),
      );
      const ny = Math.round(
        lerpN(y0 as number, y1 as number, t) + (i < n ? (hash(i, k, frame + 91) - 0.5) * 10 : 0),
      );
      for (const [dx, c] of [
        [-1, tn(ACCENT, 3)],
        [1, tn(ACCENT, 3)],
        [0, tn(STAR, 2)],
      ] as const)
        b.line(px + dx, py, nx + dx, ny, c);
      px = nx;
      py = ny;
    }
  });
  // sparks
  for (let k = 0; k < 14; k++) {
    const x = 20 + Math.round(hash(k, frame, 92) * 136);
    const y = 30 + Math.round(hash(k, frame, 93) * 100);
    b.set(x, y, k % 2 ? tn(VISOR, 4) : tn(FLASH, 3));
  }
  // the blown ceiling lamp, flickering
  b.rect(80, ROOM_PAD_TOP + 14, 16, 3, frame === 1 ? tn(STAR, 2) : tn(HULL, 0));
  return b;
}

/** The Vigil lance, frame 0..3 (beam, flash, bloom, scorch): one cell wide, two rooms tall. */
export function lance(frame: number): PixelBuffer {
  const W = CELL_W;
  const b = new PixelBuffer(W, LANCE_H);
  const cx = W / 2;
  const floor = LANCE_H - 6;
  const beamW = frame === 0 ? 4 : frame === 1 ? 10 : frame === 2 ? 7 : 0;
  if (beamW)
    for (let y = 0; y < floor; y++)
      for (let i = -beamW; i <= beamW; i++) {
        const t = Math.abs(i) / beamW;
        b.set(cx + i, y, t < 0.35 ? tn(PEARL, 5) : t < 0.7 ? tn(TEAL, 3) : tn(TEAL, 2));
      }
  // impact bloom at the floor
  const r = frame === 0 ? 10 : frame === 1 ? 34 : frame === 2 ? 46 : 0;
  for (let j = -r; j <= 4; j++)
    for (let i = -r * 2; i <= r * 2; i++) {
      const d = Math.hypot(i / 2, j);
      if (d > r) continue;
      const t = d / r;
      b.set(
        cx + i,
        floor + j,
        t < 0.3 ? tn(PEARL, 5) : t < 0.6 ? tn(TEAL, 4) : t < 0.85 ? tn(TEAL, 3) : tn(VIOLET, 3),
      );
    }
  // scorch (last frame) and molten splashes
  if (frame === 3)
    for (let i = -40; i <= 40; i++)
      for (let j = -3; j <= 2; j++)
        if (hash(i, j, 95) < 0.7 - Math.abs(i) / 80)
          b.set(cx + i, floor + j, j < 0 ? SHADOW : tn(SUIT, 0));
  if (frame >= 1)
    for (let k = 0; k < 10; k++)
      b.set(
        cx + Math.round((hash(k, frame, 96) - 0.5) * 120),
        floor - Math.round(hash(k, frame, 97) * 40),
        tn(TEAL, 4),
      );
  return b;
}

/** Must match SHIELD_CAPACITORS (src/game/colony/art.ts). */
const CAPS = [
  { x: 74, y: 96 },
  { x: 2 * CELL_W - 74, y: 96 },
  { x: 34, y: 96 },
];

/** The Shield Array's charge lights (0..3) over its two-cell room: the lit capacitor cores. */
export function shieldCharge(charge: number): PixelBuffer {
  const b = new PixelBuffer(2 * CELL_W, ROOM_H);
  CAPS.slice(0, charge).forEach((c) => {
    b.rect(c.x - 4, c.y - 5, 8, 10, tn(VISOR, 3));
    b.rect(c.x - 2, c.y - 4, 4, 8, tn(VISOR, 4));
    b.vline(c.x - 4, c.y - 5, c.y + 4, tn(ACCENT, 4));
    // the glow on the coil rings above the core
    for (let y = c.y - 26; y < c.y - 6; y += 6) b.hline(c.x - 10, c.x + 9, y + 1, tn(VISOR, 2));
  });
  return b;
}

/** The Lab at work: the sample chambers glow and a research holo (rings) turns over each bench. */
export function labActive(cells: number, frame: number): PixelBuffer {
  const b = new PixelBuffer(cells * CELL_W, ROOM_H);
  for (let i = 0; i < cells; i++) {
    const hx = i * CELL_W + 62;
    const hy = 74;
    // rings: two ellipses, tilted by frame
    for (let a = 0; a < 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      const rx = frame ? 12 : 9;
      const ry = frame ? 4 : 6;
      b.set(hx + Math.round(Math.cos(t) * rx), hy + Math.round(Math.sin(t) * ry), tn(SCREEN, 3));
      b.set(hx + Math.round(Math.cos(t) * ry), hy + Math.round(Math.sin(t) * rx), tn(TEAL, 3));
    }
    b.rect(hx - 1, hy - 1, 3, 3, tn(TEAL, 4));
    // brighter chamber core
    b.rect(hx - 3, 84, 6, 16, frame ? tn(VISOR, 4) : tn(VISOR, 3));
    b.vline(hx, 76, 83, tn(SCREEN, 3));
  }
  return b;
}

/** The Vigil overhead (frame 0 watching, 1 charging, 2 firing): an Aegis orbital platform, pearl and violet. */
export function vigil(frame: number): PixelBuffer {
  const W = VIGIL_W;
  const H = VIGIL_H;
  const b = new PixelBuffer(W, H);
  const cx = W / 2;
  const cy = 52;
  // the body: a long lens-shaped hull with swept fins
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 120;
      const dy = (y - cy) / 22;
      const lensD = dx * dx + dy * dy * (1 + Math.abs(dx) * 2);
      if (lensD < 1) {
        const lit = -dx * 0.4 - dy * 0.8;
        b.set(x, y, tn(PEARL, lit > 0.45 ? 5 : lit > 0.1 ? 4 : lit > -0.3 ? 3 : 2));
        if (Math.abs(y - cy) < 1 && Math.abs(dx) < 0.8) b.set(x, y, tn(VIOLET, 2));
      }
    }
  // fins
  for (const s of [-1, 1])
    fillPoly(
      b,
      [
        [cx + s * 40, cy - 8],
        [cx + s * 110, cy - 34],
        [cx + s * 90, cy - 6],
      ],
      tn(VIOLET, 3),
    );
  // the lance focus under the body
  const f = frame === 0 ? tn(TEAL, 1) : frame === 1 ? tn(TEAL, 3) : tn(PEARL, 5);
  for (let j = 0; j < 14; j++)
    for (let i = -8; i <= 8; i++)
      if (Math.hypot(i, j * 0.9) < 8) b.set(cx + i, cy + 14 + j, j < 3 ? tn(VIOLET, 2) : f);
  if (frame === 2)
    for (let y = cy + 26; y < H; y++)
      for (let i = -3; i <= 3; i++) b.set(cx + i, y, Math.abs(i) < 2 ? tn(PEARL, 5) : tn(TEAL, 3));
  // teal seams
  for (let x = cx - 90; x < cx + 90; x += 3) b.set(x, cy - 6, tn(TEAL, 3));
  outline(b);
  return b;
}
