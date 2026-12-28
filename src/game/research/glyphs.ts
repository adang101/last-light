/**
 * The 51 research node glyphs (./art: NODE_ICON, 48 x 48), in the war table's UI icon style (src/game/eden/
 * aegisDecals: off-white line work over a dark under-stroke, steel solids, flat, no glow) with one accent in the
 * node's tree colour. Each glyph says what the node does: a weapon, a plate, a crop, a drone, a hull. Numbered marks
 * carry pips. Painted in nominal px on a context already scaled; no randomness.
 */
import type { TreeId } from '../../data/research';
import { TREE_COLOR } from './art';

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];

export const GLYPH_INK = {
  ink: 0xe6e8ea,
  dark: 0x070b10,
  steel: 0x7a8694,
  steelLight: 0xb8c2cc,
  steelDark: 0x3a424c,
  amber: 0xffb23e,
  red: 0xee5a48,
  green: 0x3fe07c,
  squad: 0x5cc8ff,
  pearl: 0xd6cce4,
  seam: 0x2fe0cc,
  violet: 0xa86cff,
  leaf: 0x6fbf5a,
  ash: 0x8a8c8e,
} as const;
const K = GLYPH_INK;

export const css = (c: number, a = 1): string =>
  `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

// --- strokes and fills ---------------------------------------------------------------------------------------------
/** Stroke the current path: a dark under-stroke, then the colour. */
export function line(g: Ctx, w: number, col: number = K.ink): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = css(K.dark, 0.7);
  g.lineWidth = w + 2.2;
  g.stroke();
  g.strokeStyle = css(col);
  g.lineWidth = w;
  g.stroke();
}

/** Fill the current path with a dark rim. */
export function solid(g: Ctx, col: number, rim = 1.6): void {
  g.lineJoin = 'round';
  g.strokeStyle = css(K.dark, 0.75);
  g.lineWidth = rim * 2;
  g.stroke();
  g.fillStyle = css(col);
  g.fill();
}

export function poly(g: Ctx, pts: readonly P[], close = true): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}

export function circle(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
}

function dot(g: Ctx, x: number, y: number, r: number, col: number): void {
  circle(g, x, y, r);
  g.fillStyle = css(col);
  g.fill();
}

/** Mark pips (I, II) along the lower left: small upright bars in the accent. */
function pips(g: Ctx, n: number, col: number): void {
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.roundRect(5 + i * 6, 33, 4, 10, 1);
    solid(g, col, 1.2);
  }
}

function hexPath(g: Ctx, cx: number, cy: number, r: number, flat = false): void {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + (flat ? 0 : Math.PI / 6);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (k) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
}

// --- shapes --------------------------------------------------------------------------------------------------------
/** A rifle in profile, muzzle right, at (x, y) the stock's heel, `len` long. */
function rifle(g: Ctx, x: number, y: number, len: number, col: number = K.steelLight): void {
  const k = len / 34;
  poly(g, [
    [x, y],
    [x + 2 * k, y - 6 * k],
    [x + 10 * k, y - 7 * k],
    [x + 12 * k, y - 9 * k],
    [x + 24 * k, y - 9 * k],
    [x + 24 * k, y - 8 * k],
    [x + 34 * k, y - 8 * k],
    [x + 34 * k, y - 6.5 * k],
    [x + 22 * k, y - 6 * k],
    [x + 19 * k, y - 6 * k],
    [x + 18 * k, y - 1 * k],
    [x + 15 * k, y - 1 * k],
    [x + 15 * k, y - 5 * k],
    [x + 12 * k, y - 5 * k],
    [x + 10 * k, y + 1 * k],
    [x + 7 * k, y + 1 * k],
    [x + 8 * k, y - 4 * k],
    [x + 4 * k, y - 3 * k],
  ]);
  solid(g, col, 1.2);
}

/** A chest plate, centred at (cx, cy), `k` scale (about 24 px wide at k = 1). */
function plate(g: Ctx, cx: number, cy: number, k: number, col: number = K.steelLight): void {
  poly(g, [
    [cx - 12 * k, cy - 10 * k],
    [cx - 5 * k, cy - 12 * k],
    [cx, cy - 8 * k],
    [cx + 5 * k, cy - 12 * k],
    [cx + 12 * k, cy - 10 * k],
    [cx + 10 * k, cy + 4 * k],
    [cx, cy + 12 * k],
    [cx - 10 * k, cy + 4 * k],
  ]);
  solid(g, col);
  poly(
    g,
    [
      [cx, cy - 7 * k],
      [cx, cy + 10 * k],
    ],
    false,
  );
  line(g, 1, K.steelDark);
}

/** A faceted soldier helmet facing the viewer, with a visor in `visor`. */
function helmet(
  g: Ctx,
  cx: number,
  cy: number,
  k: number,
  visor: number,
  col: number = K.steel,
): void {
  poly(g, [
    [cx - 7 * k, cy + 6 * k],
    [cx - 8 * k, cy - 2 * k],
    [cx - 5 * k, cy - 7 * k],
    [cx + 5 * k, cy - 7 * k],
    [cx + 8 * k, cy - 2 * k],
    [cx + 7 * k, cy + 6 * k],
  ]);
  solid(g, col, 1.3);
  poly(g, [
    [cx - 6 * k, cy - 1 * k],
    [cx + 6 * k, cy - 1 * k],
    [cx + 5 * k, cy + 2.5 * k],
    [cx - 5 * k, cy + 2.5 * k],
  ]);
  g.fillStyle = css(visor);
  g.fill();
}

/** The medic's green cross (never red). */
function cross(g: Ctx, cx: number, cy: number, r: number, col: number = K.green): void {
  const t = r * 0.38;
  poly(g, [
    [cx - t, cy - r],
    [cx + t, cy - r],
    [cx + t, cy - t],
    [cx + r, cy - t],
    [cx + r, cy + t],
    [cx + t, cy + t],
    [cx + t, cy + r],
    [cx - t, cy + r],
    [cx - t, cy + t],
    [cx - r, cy + t],
    [cx - r, cy - t],
    [cx - t, cy - t],
  ]);
  solid(g, col, 1.2);
}

/** A leaf pointing along angle `a` from (x, y), `len` long. */
function leaf(g: Ctx, x: number, y: number, len: number, a: number, col: number = K.leaf): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
  g.closePath();
  solid(g, col, 1.1);
  g.restore();
}

/** A sprout: a stem from (x, y) up `h` with two leaves. */
function sprout(g: Ctx, x: number, y: number, h: number, col: number = K.leaf): void {
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x - 1, y - h * 0.6, x, y - h);
  line(g, 1.8, col);
  leaf(g, x, y - h * 0.55, h * 0.55, -Math.PI * 0.8, col);
  leaf(g, x, y - h * 0.8, h * 0.6, -Math.PI * 0.2, col);
}

/** An Aegis Mote drone: a lens hull in a ring with one eye. */
function mote(g: Ctx, cx: number, cy: number, k: number, eye: number): void {
  circle(g, cx, cy, 10 * k);
  line(g, 2.2 * k, K.pearl);
  g.beginPath();
  g.ellipse(cx, cy, 7 * k, 5 * k, 0, 0, Math.PI * 2);
  solid(g, 0xc4b6d2, 1.2);
  dot(g, cx, cy, 2.6 * k, eye);
}

/** The *Ember* side-on, nose right, centred at (cx, cy), `len` long. */
function hull(g: Ctx, cx: number, cy: number, len: number, col: number = K.steel): void {
  const u = len / 40;
  poly(g, [
    [cx - 20 * u, cy - 4 * u],
    [cx + 11 * u, cy - 4 * u],
    [cx + 12 * u, cy - 2.4 * u],
    [cx + 16 * u, cy - 2.4 * u],
    [cx + 17 * u, cy - 1 * u],
    [cx + 20 * u, cy - 1 * u],
    [cx + 20 * u, cy + 2 * u],
    [cx + 13 * u, cy + 4 * u],
    [cx - 20 * u, cy + 4 * u],
  ]);
  solid(g, col, 1.3);
  g.beginPath();
  g.rect(cx - 11 * u, cy - 6 * u, 9 * u, 2.4 * u);
  solid(g, K.steelLight, 1);
}

/** Broadcast arcs from (cx, cy) opening upward; `cut` dashes the outer ones (dampened). */
function waves(
  g: Ctx,
  cx: number,
  cy: number,
  n: number,
  r0: number,
  col: number,
  cut = false,
): void {
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.arc(cx, cy, r0 + i * 5, -Math.PI * 0.8, -Math.PI * 0.2);
    if (cut && i > 0) g.setLineDash([2, 3]);
    line(g, 1.6, i && cut ? 0x93a0aa : col);
    g.setLineDash([]);
  }
}

/** A lightning bolt from (x, y) down to (x + dx, y + h). */
function bolt(g: Ctx, x: number, y: number, h: number, col: number): void {
  poly(g, [
    [x + 3, y],
    [x - 4, y + h * 0.55],
    [x + 1, y + h * 0.5],
    [x - 3, y + h],
    [x + 6, y + h * 0.4],
    [x + 1, y + h * 0.45],
    [x + 6, y],
  ]);
  solid(g, col, 1.1);
}

/** A wrench lying along angle `a`, centred at (x, y). */
function wrench(
  g: Ctx,
  x: number,
  y: number,
  len: number,
  a: number,
  col: number = K.steelLight,
): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.rect(-len / 2 + 5, -2, len - 10, 4);
  solid(g, col, 1.1);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(
      s * (len / 2 - 4),
      0,
      5,
      s > 0 ? Math.PI * 0.25 : Math.PI * 1.25,
      s > 0 ? Math.PI * 1.75 : Math.PI * 2.75,
    );
    g.closePath();
    solid(g, col, 1.1);
  }
  g.restore();
}

/** A drop pod (a blunt capsule) falling, nose down, with a flame trail. */
function pod(g: Ctx, x: number, y: number, k: number, flame: number): void {
  poly(g, [
    [x - 3 * k, y - 18 * k],
    [x + 3 * k, y - 18 * k],
    [x + 2 * k, y - 10 * k],
    [x - 2 * k, y - 10 * k],
  ]);
  g.fillStyle = css(flame, 0.85);
  g.fill();
  g.beginPath();
  g.moveTo(x - 6 * k, y - 10 * k);
  g.lineTo(x + 6 * k, y - 10 * k);
  g.lineTo(x + 5 * k, y + 2 * k);
  g.quadraticCurveTo(x, y + 8 * k, x - 5 * k, y + 2 * k);
  g.closePath();
  solid(g, K.steelLight, 1.2);
  g.beginPath();
  g.rect(x - 6 * k, y - 4 * k, 12 * k, 2 * k);
  g.fillStyle = css(K.steelDark);
  g.fill();
}

function arrow(g: Ctx, x: number, y: number, len: number, up: boolean, col: number): void {
  const d = up ? -1 : 1;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y + d * len);
  line(g, 2, col);
  poly(g, [
    [x - 4, y + d * (len - 4)],
    [x, y + d * (len + 1)],
    [x + 4, y + d * (len - 4)],
  ]);
  solid(g, col, 1);
}

/** A pearl Aegis shard with a teal seam, centred at (cx, cy), `r` its half size. */
function shardGlyph(g: Ctx, cx: number, cy: number, r: number): void {
  g.beginPath();
  g.moveTo(cx - r, cy + r * 0.4);
  g.quadraticCurveTo(cx - r * 0.9, cy - r * 0.7, cx, cy - r);
  g.quadraticCurveTo(cx + r * 0.9, cy - r * 0.8, cx + r, cy - r * 0.1);
  g.lineTo(cx + r * 0.6, cy + r * 0.3);
  g.quadraticCurveTo(cx + r * 0.1, cy + r * 0.05, cx - r * 0.1, cy + r * 0.9);
  g.closePath();
  solid(g, K.pearl, 1.3);
  g.beginPath();
  g.moveTo(cx - r * 0.7, cy + r * 0.05);
  g.quadraticCurveTo(cx, cy - r * 0.35, cx + r * 0.75, cy - r * 0.2);
  g.strokeStyle = css(K.seam);
  g.lineWidth = 1.4;
  g.stroke();
}

/** A hexagonal energy shield outline. */
function hexShield(g: Ctx, cx: number, cy: number, r: number, col: number, broken = false): void {
  hexPath(g, cx, cy, r);
  if (broken) g.setLineDash([5, 3]);
  line(g, 2, col);
  g.setLineDash([]);
  hexPath(g, cx, cy, r);
  g.fillStyle = css(col, 0.14);
  g.fill();
}

function star(g: Ctx, cx: number, cy: number, r: number, col: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
  solid(g, col, 1.1);
}

function chevron(g: Ctx, cx: number, cy: number, w: number, up: boolean, col: number): void {
  const d = up ? -1 : 1;
  poly(
    g,
    [
      [cx - w, cy - d * w * 0.5],
      [cx, cy + d * w * 0.5],
      [cx + w, cy - d * w * 0.5],
    ],
    false,
  );
  line(g, 2.6, col);
}

/** A capacitor: a cylinder with charge bands (`lit` of 3). */
function capacitor(g: Ctx, cx: number, cy: number, h: number, lit: number, col: number): void {
  g.beginPath();
  g.roundRect(cx - 6, cy - h / 2, 12, h, 3);
  solid(g, K.steel, 1.3);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.rect(cx - 4, cy + h / 2 - 5 - i * ((h - 6) / 3), 8, (h - 6) / 3 - 2);
    g.fillStyle = css(i < lit ? col : K.steelDark);
    g.fill();
  }
  g.beginPath();
  g.rect(cx - 3, cy - h / 2 - 3, 6, 3);
  solid(g, K.steelLight, 1);
}

/** An Aegis pylon (a tall diamond with a teal core). */
function pylon(g: Ctx, cx: number, cy: number, h: number): void {
  poly(g, [
    [cx, cy - h / 2],
    [cx + h * 0.22, cy],
    [cx, cy + h / 2],
    [cx - h * 0.22, cy],
  ]);
  solid(g, K.pearl, 1.3);
  poly(g, [
    [cx, cy - h * 0.25],
    [cx + h * 0.08, cy],
    [cx, cy + h * 0.25],
    [cx - h * 0.08, cy],
  ]);
  g.fillStyle = css(K.seam);
  g.fill();
}

function burst(g: Ctx, cx: number, cy: number, r: number, col: number, n = 8): void {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.5 : r;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
  solid(g, col, 1);
}

function figure(g: Ctx, cx: number, base: number, h: number, col: number): void {
  circle(g, cx, base - h + h * 0.2, h * 0.2);
  solid(g, col, 1.1);
  g.beginPath();
  g.moveTo(cx - h * 0.26, base);
  g.lineTo(cx - h * 0.22, base - h * 0.5);
  g.quadraticCurveTo(cx, base - h * 0.66, cx + h * 0.22, base - h * 0.5);
  g.lineTo(cx + h * 0.26, base);
  g.closePath();
  solid(g, col, 1.1);
}

// --- the glyphs ----------------------------------------------------------------------------------------------------
type Glyph = (g: Ctx, acc: number) => void;

const DOCTRINE: Record<string, Glyph> = {
  fireteam_doctrine: (g, acc) => {
    // Five helmets: four in steel, the fifth in the tree colour.
    [8, 18, 28, 38].forEach((x, i) => helmet(g, x + 1, 30 - (i % 2) * 3, 0.75, K.amber));
    helmet(g, 24, 14, 0.85, K.amber, acc);
  },
  ballistics_i: (g, acc) => {
    rifle(g, 6, 24, 38);
    pips(g, 1, acc);
  },
  body_armor_i: (g, acc) => {
    plate(g, 26, 22, 1);
    pips(g, 1, acc);
  },
  combat_medicine: (g, acc) => {
    g.beginPath();
    g.roundRect(8, 16, 28, 22, 3);
    solid(g, K.steelLight);
    g.beginPath();
    g.rect(17, 12, 10, 4);
    solid(g, K.steel, 1);
    cross(g, 22, 27, 7);
    arrow(g, 40, 30, 14, true, acc);
  },
  ballistics_ii: (g, acc) => {
    rifle(g, 6, 22, 38);
    rifle(g, 14, 18, 30, K.steel);
    pips(g, 2, acc);
  },
  body_armor_ii: (g, acc) => {
    plate(g, 27, 22, 1.1);
    poly(g, [
      [20, 14],
      [34, 14],
    ]);
    line(g, 1.6, acc);
    pips(g, 2, acc);
  },
  officer_school: (g, acc) => {
    // A captain's bars under a star.
    star(g, 24, 13, 7, acc);
    for (const y of [26, 34]) {
      g.beginPath();
      g.roundRect(10, y, 28, 5, 1.5);
      solid(g, K.steelLight, 1.2);
    }
  },
  oast_program: (g, acc) => {
    pod(g, 24, 30, 1.2, acc);
    g.beginPath();
    g.ellipse(24, 42, 12, 3, 0, 0, Math.PI * 2);
    line(g, 1.4, K.steel);
  },
  shock_doctrine: (g, acc) => {
    chevron(g, 18, 26, 10, false, K.steelLight);
    poly(
      g,
      [
        [10, 14],
        [22, 24],
        [10, 34],
      ],
      false,
    );
    bolt(g, 32, 8, 32, acc);
  },
  attrition_doctrine: (g, acc) => {
    // A soldier's helmet behind a sandbag wall, a shield over it.
    helmet(g, 24, 21, 0.9, K.amber);
    g.beginPath();
    g.roundRect(6, 28, 36, 12, 3);
    solid(g, 0x8a7a5a);
    for (const x of [15, 24, 33]) {
      poly(
        g,
        [
          [x, 29],
          [x, 39],
        ],
        false,
      );
      line(g, 0.8, 0x5a4c38);
    }
    g.beginPath();
    g.moveTo(37, 8);
    g.lineTo(45, 11);
    g.lineTo(44, 19);
    g.quadraticCurveTo(41, 23, 37, 25);
    g.quadraticCurveTo(33, 23, 30, 19);
    g.lineTo(29, 11);
    g.closePath();
    solid(g, acc, 1.2);
  },
  combined_arms: (g, acc) => {
    // A light vehicle with a rifle over it.
    g.beginPath();
    g.moveTo(6, 34);
    g.lineTo(9, 26);
    g.lineTo(22, 25);
    g.lineTo(27, 20);
    g.lineTo(36, 20);
    g.lineTo(42, 27);
    g.lineTo(42, 34);
    g.closePath();
    solid(g, K.steel);
    for (const x of [13, 35]) {
      circle(g, x, 36, 5);
      solid(g, K.steelDark, 1.2);
    }
    rifle(g, 10, 14, 28, acc);
  },
  powered_armor: (g, acc) => {
    // A big armoured torso with pauldrons and a glowing visor.
    plate(g, 24, 32, 0.9);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(24 + s * 14, 24, 6, 5, 0, 0, Math.PI * 2);
      solid(g, K.steel);
    }
    helmet(g, 24, 12, 0.95, acc, K.steelLight);
  },
  hot_drop: (g, acc) => {
    pod(g, 16, 22, 0.9, acc);
    pod(g, 31, 18, 0.9, acc);
    circle(g, 24, 38, 8);
    line(g, 1.6, K.red);
    for (const [a, b, c, d] of [
      [14, 38, 18, 38],
      [30, 38, 34, 38],
    ] as const) {
      poly(
        g,
        [
          [a, b],
          [c, d],
        ],
        false,
      );
      line(g, 1.4, K.red);
    }
  },
};

const LIFE: Record<string, Glyph> = {
  hydroponics_ii: (g, acc) => {
    g.beginPath();
    g.roundRect(6, 32, 28, 8, 2);
    solid(g, K.steel);
    sprout(g, 14, 32, 16);
    sprout(g, 26, 32, 20);
    arrow(g, 40, 36, 22, true, acc);
  },
  field_hospital: (g, acc) => {
    poly(g, [
      [4, 38],
      [24, 12],
      [44, 38],
    ]);
    solid(g, 0x8a9478);
    poly(g, [
      [19, 38],
      [24, 30],
      [29, 38],
    ]);
    g.fillStyle = css(K.dark, 0.85);
    g.fill();
    cross(g, 24, 22, 5, acc);
  },
  deck_restoration: (g, acc) => {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.rect(6, 12 + i * 10, 26, 6);
      solid(g, i === 2 ? acc : K.steel, 1.2);
    }
    wrench(g, 36, 26, 22, -Math.PI / 3);
  },
  morale_programs: (g, acc) => {
    // A mess mug with steam and a star of good spirits.
    g.beginPath();
    g.roundRect(8, 20, 20, 20, 3);
    solid(g, K.steelLight);
    g.beginPath();
    g.arc(29, 29, 5, -Math.PI / 2, Math.PI / 2);
    line(g, 2.2, K.steelLight);
    for (const x of [13, 19, 25]) {
      g.beginPath();
      g.moveTo(x, 16);
      g.quadraticCurveTo(x + 3, 12, x, 8);
      line(g, 1.2, 0x93a0aa);
    }
    star(g, 38, 14, 7, acc);
  },
  settler_charter: (g, acc) => {
    poly(g, [
      [6, 40],
      [6, 26],
      [18, 18],
      [30, 26],
      [30, 40],
    ]);
    solid(g, K.steel);
    g.beginPath();
    g.rect(15, 31, 6, 9);
    g.fillStyle = css(K.dark, 0.85);
    g.fill();
    poly(
      g,
      [
        [38, 40],
        [38, 8],
      ],
      false,
    );
    line(g, 1.6);
    poly(g, [
      [38, 9],
      [46, 12],
      [38, 16],
    ]);
    solid(g, acc, 1);
  },
  family_units: (g, acc) => {
    figure(g, 13, 41, 26, K.steelLight);
    figure(g, 35, 41, 24, K.steelLight);
    figure(g, 24, 41, 15, acc);
  },
  fortress_settlements: (g, acc) => {
    g.beginPath();
    g.moveTo(4, 40);
    g.lineTo(4, 24);
    for (let i = 0; i < 4; i++) {
      g.lineTo(4 + i * 8 + 4, 24);
      g.lineTo(4 + i * 8 + 4, 20);
      g.lineTo(4 + i * 8 + 8, 20);
      g.lineTo(4 + i * 8 + 8, 24);
    }
    g.lineTo(36, 40);
    g.closePath();
    solid(g, K.steel);
    g.beginPath();
    g.rect(32, 12, 12, 28);
    solid(g, K.steelLight);
    poly(
      g,
      [
        [38, 14],
        [46, 6],
      ],
      false,
    );
    line(g, 2.4, acc);
  },
  open_frontier: (g, acc) => {
    // A road running to the horizon under an arrow.
    poly(g, [
      [6, 42],
      [21, 20],
      [27, 20],
      [42, 42],
    ]);
    solid(g, 0x5a5e62);
    for (const [y, w] of [
      [38, 2],
      [31, 1.5],
      [25, 1],
    ] as const) {
      g.beginPath();
      g.rect(24 - w / 2, y - 3, w, 3);
      g.fillStyle = css(K.amber);
      g.fill();
    }
    poly(
      g,
      [
        [4, 18],
        [44, 18],
      ],
      false,
    );
    line(g, 1.2, 0x93a0aa);
    arrow(g, 24, 16, 10, true, acc);
  },
  ash_restoration: (g, acc) => {
    g.beginPath();
    g.rect(4, 30, 40, 12);
    solid(g, K.ash);
    poly(
      g,
      [
        [10, 30],
        [14, 36],
        [11, 42],
      ],
      false,
    );
    line(g, 1, 0x4a4c4e);
    poly(
      g,
      [
        [34, 30],
        [31, 35],
        [36, 42],
      ],
      false,
    );
    line(g, 1, 0x4a4c4e);
    sprout(g, 24, 32, 22, acc);
  },
  eden_biome_study: (g, acc) => {
    leaf(g, 8, 30, 22, -Math.PI / 5, K.leaf);
    circle(g, 28, 20, 10);
    g.fillStyle = css(acc, 0.18);
    g.fill();
    circle(g, 28, 20, 10);
    line(g, 2.4, K.steelLight);
    poly(
      g,
      [
        [35, 27],
        [43, 36],
      ],
      false,
    );
    line(g, 4, K.steelLight);
  },
  gene_bank: (g, acc) => {
    // A double helix with rungs.
    for (const [ph, col] of [
      [0, acc],
      [Math.PI, K.steelLight],
    ] as const) {
      g.beginPath();
      for (let i = 0; i <= 20; i++) {
        const y = 6 + i * 1.8;
        const x = 24 + Math.sin(i * 0.42 + ph) * 10;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      line(g, 2.2, col);
    }
    for (let i = 2; i < 20; i += 3) {
      const y = 6 + i * 1.8;
      const dx = Math.sin(i * 0.42) * 10;
      poly(
        g,
        [
          [24 + dx, y],
          [24 - dx, y],
        ],
        false,
      );
      line(g, 0.9, 0x93a0aa);
    }
  },
  mass_landing: (g, acc) => {
    // The shuttle coming down with figures streaming out under it.
    poly(g, [
      [10, 14],
      [24, 6],
      [38, 14],
      [34, 20],
      [14, 20],
    ]);
    solid(g, K.steelLight);
    for (const x of [14, 24, 34]) arrow(g, x, 23, 8, false, acc);
    for (const x of [12, 20, 28, 36]) figure(g, x, 44, 10, K.steel);
  },
};

const PRECURSOR: Record<string, Glyph> = {
  shield_theory: (g, acc) => {
    hexShield(g, 22, 22, 15, K.seam, true);
    circle(g, 34, 34, 7);
    solid(g, K.steelDark);
    burst(g, 34, 34, 5, acc, 6);
    poly(
      g,
      [
        [31, 26],
        [33, 23],
      ],
      false,
    );
    line(g, 1.4, K.steelLight);
  },
  arc_caster: (g, acc) => {
    rifle(g, 4, 34, 28, K.steel);
    g.beginPath();
    g.moveTo(33, 27);
    g.lineTo(37, 21);
    g.lineTo(35, 18);
    g.lineTo(40, 12);
    g.lineTo(38, 9);
    g.lineTo(44, 4);
    line(g, 1.8, K.seam);
    dot(g, 33, 27, 2.5, acc);
  },
  pulse_sensors: (g, acc) => {
    for (const r of [6, 12, 18]) {
      circle(g, 18, 30, r);
      line(g, 1.2, r === 18 ? 0x93a0aa : K.seam);
    }
    dot(g, 18, 30, 2.5, K.ink);
    // A Stalker's eye caught by the pulse.
    g.beginPath();
    g.ellipse(36, 14, 7, 4, 0, 0, Math.PI * 2);
    solid(g, K.violet, 1.2);
    dot(g, 36, 14, 2, acc);
  },
  node_hacking: (g, acc) => {
    pylon(g, 30, 22, 34);
    g.beginPath();
    g.moveTo(4, 40);
    g.quadraticCurveTo(14, 40, 18, 30);
    g.lineTo(22, 26);
    line(g, 1.8, acc);
    g.beginPath();
    g.rect(17, 27, 6, 6);
    solid(g, K.steelLight, 1);
  },
  precursor_alloys: (g, acc) => {
    plate(g, 22, 24, 1.05, K.steel);
    shardGlyph(g, 22, 22, 7);
    arrow(g, 40, 32, 14, true, acc);
  },
  beam_lance: (g, acc) => {
    poly(g, [
      [4, 34],
      [8, 28],
      [26, 26],
      [30, 24],
      [34, 26],
      [34, 30],
      [26, 31],
      [12, 34],
    ]);
    solid(g, K.pearl, 1.2);
    poly(
      g,
      [
        [34, 28],
        [46, 24],
      ],
      false,
    );
    line(g, 3, K.seam);
    dot(g, 18, 30, 2, acc);
  },
  grav_tools: (g, acc) => {
    // A grapple hook on its line, repulsor rings round a block.
    g.beginPath();
    g.moveTo(6, 42);
    g.quadraticCurveTo(10, 20, 24, 10);
    line(g, 1.4, 0x93a0aa);
    poly(
      g,
      [
        [20, 14],
        [26, 8],
        [30, 12],
      ],
      false,
    );
    line(g, 2.2, K.steelLight);
    g.beginPath();
    g.rect(28, 30, 12, 10);
    solid(g, K.steel);
    for (const ry of [3, 6]) {
      g.beginPath();
      g.ellipse(34, 24, 9, ry, 0, 0, Math.PI * 2);
      line(g, 1.2, ry === 3 ? acc : K.seam);
    }
  },
  drone_hijack: (g, acc) => {
    mote(g, 30, 18, 1.1, K.squad);
    g.beginPath();
    g.moveTo(8, 40);
    g.lineTo(22, 26);
    g.setLineDash([2.5, 2.5]);
    line(g, 1.4, K.squad);
    g.setLineDash([]);
    g.beginPath();
    g.rect(4, 38, 9, 6);
    solid(g, acc, 1);
  },
  drone_purge: (g, acc) => {
    burst(g, 26, 22, 18, acc, 10);
    mote(g, 26, 22, 0.95, K.red);
    poly(
      g,
      [
        [16, 12],
        [36, 32],
      ],
      false,
    );
    line(g, 2.4, K.red);
  },
  uplink_override: (g, acc) => {
    poly(g, [
      [18, 42],
      [22, 12],
      [26, 12],
      [30, 42],
    ]);
    solid(g, K.pearl);
    dot(g, 24, 10, 3.5, K.seam);
    g.beginPath();
    g.arc(24, 12, 14, -Math.PI * 0.9, -Math.PI * 0.1);
    line(g, 1.8, acc);
    poly(g, [
      [7, 8],
      [11, 15],
      [4, 15],
    ]);
    solid(g, acc, 1);
  },
  shield_harness: (g, acc) => {
    hexShield(g, 24, 24, 18, K.seam);
    figure(g, 24, 38, 24, K.steelLight);
    dot(g, 24, 21, 1.8, acc);
  },
  spark_program: (g, acc) => {
    // The Spark Forge's hex with a spark struck inside it.
    hexShield(g, 24, 26, 16, K.steel);
    burst(g, 24, 26, 9, acc, 4);
    dot(g, 24, 26, 2.4, K.ink);
    for (const [x, y] of [
      [10, 8],
      [38, 6],
      [42, 18],
    ] as const)
      dot(g, x, y, 1.6, K.seam);
  },
  kindling_refit: (g, acc) => {
    // A Kindling on her trestles under the crane, a plate of her side still off.
    g.fillStyle = css(acc);
    g.fillRect(6, 6, 36, 3);
    g.fillRect(12, 36, 4, 6);
    g.fillRect(31, 36, 4, 6);
    g.fillStyle = css(K.steel);
    g.fillRect(23, 9, 2, 10);
    g.beginPath();
    for (const [x, y] of [[6, 24], [9, 24], [7, 15], [12, 15], [17, 22], [32, 22], [42, 29], [40, 33], [9, 35], [6, 32]] as const) g.lineTo(x, y); // prettier-ignore
    g.closePath();
    g.fill();
    g.clearRect(14, 26, 10, 5);
    g.fillStyle = css(acc);
    g.fillRect(17, 26, 1.5, 5);
    g.fillRect(21, 26, 1.5, 5);
  },
  precursor_studies: (g, acc) => {
    // The Vault's door: nested arches round an eye.
    for (const [r, col] of [
      [18, K.pearl],
      [12, K.steel],
    ] as const) {
      g.beginPath();
      g.moveTo(24 - r, 42);
      g.lineTo(24 - r, 26);
      g.arc(24, 26, r, Math.PI, 0);
      g.lineTo(24 + r, 42);
      line(g, 2.2, col);
    }
    g.beginPath();
    g.ellipse(24, 30, 6, 3.5, 0, 0, Math.PI * 2);
    solid(g, K.seam, 1);
    dot(g, 24, 30, 1.6, acc);
  },
};

const SIGNALS: Record<string, Glyph> = {
  emission_discipline: (g, acc) => {
    hull(g, 22, 34, 34);
    waves(g, 22, 30, 3, 7, acc, true);
    poly(
      g,
      [
        [8, 10],
        [38, 24],
      ],
      false,
    );
    line(g, 1.8, K.amber);
  },
  damage_control: (g, acc) => {
    g.beginPath();
    g.rect(6, 22, 26, 18);
    solid(g, K.steel);
    poly(
      g,
      [
        [12, 26],
        [18, 32],
        [14, 36],
      ],
      false,
    );
    line(g, 1.4, K.amber);
    wrench(g, 30, 18, 26, -Math.PI / 4, acc);
  },
  shield_capacitors: (g, acc) => {
    capacitor(g, 14, 26, 26, 3, acc);
    capacitor(g, 34, 26, 26, 2, acc);
    hexShield(g, 24, 8, 6, K.seam);
  },
  sensor_suite: (g, acc) => {
    circle(g, 24, 24, 17);
    solid(g, 0x0a1a20);
    for (const r of [6, 12]) {
      circle(g, 24, 24, r);
      line(g, 0.9, 0x3a6a78);
    }
    g.beginPath();
    g.moveTo(24, 24);
    g.arc(24, 24, 16, -Math.PI * 0.5, -Math.PI * 0.2);
    g.closePath();
    g.fillStyle = css(acc, 0.55);
    g.fill();
    dot(g, 31, 15, 2, K.amber);
    dot(g, 16, 30, 1.6, acc);
  },
  stealth_plating: (g, acc) => {
    // The hull fading into dots towards the stern.
    hull(g, 28, 26, 30, K.steel);
    for (let i = 0; i < 4; i++) dot(g, 10 - i * 2, 22 + (i % 2) * 6, 1.6 - i * 0.2, 0x93a0aa);
    g.beginPath();
    g.rect(4, 34, 40, 3);
    g.setLineDash([3, 3]);
    line(g, 1, acc);
    g.setLineDash([]);
  },
  point_defense_ii: (g, acc) => {
    g.beginPath();
    g.arc(18, 40, 9, Math.PI, 0);
    g.closePath();
    solid(g, K.steelLight);
    for (const dx of [-2, 2]) {
      poly(
        g,
        [
          [18 + dx, 33],
          [28 + dx, 17],
        ],
        false,
      );
      line(g, 2, K.steelLight);
    }
    burst(g, 34, 10, 6, acc, 6);
    burst(g, 42, 20, 4, K.amber, 6);
  },
  rail_capacitors: (g, acc) => {
    for (const y of [20, 30]) {
      g.beginPath();
      g.rect(6, y - 2, 30, 4);
      solid(g, K.steelLight, 1.2);
    }
    for (const x of [10, 18, 26]) {
      g.beginPath();
      g.rect(x, 22, 4, 6);
      g.fillStyle = css(acc);
      g.fill();
    }
    poly(
      g,
      [
        [38, 25],
        [46, 25],
      ],
      false,
    );
    line(g, 3, K.seam);
  },
  strike_doctrine: (g, acc) => {
    hull(g, 14, 8, 22);
    poly(g, [
      [22, 12],
      [26, 12],
      [34, 36],
      [30, 36],
    ]);
    g.fillStyle = css(acc, 0.85);
    g.fill();
    circle(g, 32, 38, 7);
    line(g, 1.6, K.red);
    poly(
      g,
      [
        [24, 38],
        [40, 38],
      ],
      false,
    );
    line(g, 1.2, K.red);
  },
  gunship_refit: (g, acc) => {
    hull(g, 22, 26, 36, K.steel);
    for (const [x, y] of [
      [14, 21],
      [26, 20],
    ] as const) {
      poly(
        g,
        [
          [x, y],
          [x + 12, y - 8],
        ],
        false,
      );
      line(g, 2, K.steelLight);
    }
    burst(g, 42, 12, 4, acc, 6);
  },
  ghost_refit: (g, acc) => {
    // The hull as a dashed outline, a closed eye over it.
    poly(g, [
      [4, 28],
      [32, 27],
      [44, 31],
      [32, 35],
      [4, 35],
    ]);
    g.setLineDash([3, 2.5]);
    line(g, 1.6, 0x93a0aa);
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(14, 14);
    g.quadraticCurveTo(24, 21, 34, 14);
    line(g, 2, acc);
    for (const x of [18, 24, 30]) {
      poly(
        g,
        [
          [x, 17.5],
          [x, 21],
        ],
        false,
      );
      line(g, 1.2, acc);
    }
  },
  dampener_pylons_ii: (g, acc) => {
    for (const r of [10, 17]) {
      g.beginPath();
      g.ellipse(24, 38, r + 4, r * 0.4, 0, 0, Math.PI * 2);
      line(g, 1.4, r === 10 ? acc : 0x93a0aa);
    }
    poly(g, [
      [20, 38],
      [22, 8],
      [26, 8],
      [28, 38],
    ]);
    solid(g, K.steelLight);
    dot(g, 24, 8, 3, acc);
  },
  long_orbit: (g, acc) => {
    g.beginPath();
    g.arc(24, 58, 30, Math.PI * 1.12, Math.PI * 1.88);
    line(g, 2.2, K.leaf);
    g.beginPath();
    g.ellipse(24, 26, 20, 9, -0.15, 0, Math.PI * 2);
    g.setLineDash([3, 3]);
    line(g, 1.2, acc);
    g.setLineDash([]);
    hull(g, 38, 21, 14);
  },
  reactor_overhaul: (g, acc) => {
    g.beginPath();
    g.roundRect(12, 12, 16, 28, 4);
    solid(g, K.steel);
    g.beginPath();
    g.roundRect(16, 16, 8, 20, 3);
    g.fillStyle = css(0xdff0ff);
    g.fill();
    for (const y of [20, 28]) {
      poly(
        g,
        [
          [10, y],
          [30, y],
        ],
        false,
      );
      line(g, 1.4, K.steelLight);
    }
    arrow(g, 38, 38, 26, true, acc);
  },
};

export const GLYPHS: Readonly<Record<TreeId, Record<string, Glyph>>> = {
  doctrine: DOCTRINE,
  life: LIFE,
  precursor: PRECURSOR,
  signals: SIGNALS,
};

/** Paints a node's glyph (48 x 48 nominal, the context already scaled). False if the node has no glyph. */
export function paintNodeGlyph(g: Ctx, tree: TreeId, id: string): boolean {
  const glyph = GLYPHS[tree][id];
  if (!glyph) return false;
  g.save();
  glyph(g, TREE_COLOR[tree]);
  g.restore();
  return true;
}

export { hexPath as glyphHex, shardGlyph, chevron, star, sprout, hull, waves, burst };
