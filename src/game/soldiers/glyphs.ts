/**
 * The soldiers' glyphs (./art): 39 ability glyphs, the gear icons (31 items, weapons and armor in three marks),
 * branch and class figures. The war table's UI icon style, shared with the research glyphs: off-white line work over
 * a dark under-stroke, steel solids, flat, no glow, one accent. Painted in nominal px on a context already scaled;
 * no randomness and no gradients (the figures are flat).
 */
import { GLYPH_INK, circle, css, line, poly, solid } from '../research/glyphs';

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];
const K = GLYPH_INK;
export { K as INK };

// --- primitives -------------------------------------------------------------------------------------------------
export function seg(g: Ctx, pts: readonly P[], w: number, col: number = K.ink): void {
  poly(g, pts, false);
  line(g, w, col);
}
export function ring(
  g: Ctx,
  x: number,
  y: number,
  r: number,
  w: number,
  col: number = K.ink,
): void {
  circle(g, x, y, r);
  line(g, w, col);
}
export function disc(g: Ctx, x: number, y: number, r: number, col: number, rim = 1.2): void {
  circle(g, x, y, r);
  solid(g, col, rim);
}
export function rect(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  col: number,
  r = 1.5,
): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  solid(g, col, 1.2);
}
export function hexPath(g: Ctx, cx: number, cy: number, r: number, flat = false): void {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + (flat ? 0 : Math.PI / 6);
    if (k) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}
/** A chevron pointing up (dir -1) or down (1), centred at (x, y), `w` wide. */
export function chevron(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  dir: 1 | -1,
  lw: number,
  col: number = K.ink,
): void {
  seg(
    g,
    [
      [x - w / 2, y - (dir * w) / 3],
      [x, y + (dir * w) / 3],
      [x + w / 2, y - (dir * w) / 3],
    ],
    lw,
    col,
  );
}
/** An arrow from (x0, y0) to (x1, y1) with a head. */
export function arrow(
  g: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  col: number = K.ink,
  head = 5,
): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  seg(
    g,
    [
      [x0, y0],
      [x1, y1],
    ],
    w,
    col,
  );
  seg(
    g,
    [
      [x1 - head * Math.cos(a - 0.6), y1 - head * Math.sin(a - 0.6)],
      [x1, y1],
      [x1 - head * Math.cos(a + 0.6), y1 - head * Math.sin(a + 0.6)],
    ],
    w,
    col,
  );
}
export function crosshair(
  g: Ctx,
  x: number,
  y: number,
  r: number,
  col: number = K.ink,
  w = 2,
): void {
  ring(g, x, y, r, w, col);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    seg(
      g,
      [
        [x + dx * r * 0.45, y + dy * r * 0.45],
        [x + dx * r * 1.3, y + dy * r * 1.3],
      ],
      w,
      col,
    );
}
/** A plus (a medical cross in green, never red). */
export function plus(g: Ctx, x: number, y: number, s: number, col: number): void {
  poly(g, [
    [x - s / 3, y - s],
    [x + s / 3, y - s],
    [x + s / 3, y - s / 3],
    [x + s, y - s / 3],
    [x + s, y + s / 3],
    [x + s / 3, y + s / 3],
    [x + s / 3, y + s],
    [x - s / 3, y + s],
    [x - s / 3, y + s / 3],
    [x - s, y + s / 3],
    [x - s, y - s / 3],
    [x - s / 3, y - s / 3],
  ]);
  solid(g, col, 1.2);
}
export function star(g: Ctx, x: number, y: number, r: number, col: number): void {
  const pts: P[] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  poly(g, pts);
  solid(g, col, 1.2);
}
export function burst(g: Ctx, x: number, y: number, r: number, n: number, col: number): void {
  const pts: P[] = [];
  for (let k = 0; k < n * 2; k++) {
    const a = (k * Math.PI) / n;
    const rr = k % 2 ? r * 0.5 : r;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  poly(g, pts);
  solid(g, col, 1.2);
}
/** A dashed ring: the aura sign. */
export function auraRing(g: Ctx, col: number, r = 20): void {
  g.save();
  g.setLineDash([5, 3.4]);
  ring(g, 24, 24, r, 2, col);
  g.restore();
}
/** The passive notch: a small filled triangle at the lower right. */
export function passiveNotch(g: Ctx, col: number): void {
  poly(g, [
    [44, 36],
    [44, 44],
    [36, 44],
  ]);
  solid(g, col, 1);
}
/** A circular arrow (an AP given back), centred at (x, y). */
export function cycle(g: Ctx, x: number, y: number, r: number, col: number, w = 2): void {
  g.beginPath();
  g.arc(x, y, r, -Math.PI * 0.2, Math.PI * 1.35);
  line(g, w, col);
  const a = Math.PI * 1.35;
  const ex = x + Math.cos(a) * r;
  const ey = y + Math.sin(a) * r;
  seg(
    g,
    [
      [ex - 3, ey - 3.5],
      [ex, ey],
      [ex + 4, ey - 1],
    ],
    w,
    col,
  );
}

// --- shapes: weapons ------------------------------------------------------------------------------------------
export interface GunSpec {
  /** Overall length (px). */
  len: number;
  /** Stock: 'solid' rifle stock, 'skeleton' wire stock, 'none'. */
  stock: 'solid' | 'skeleton' | 'none';
  /** Barrel past the handguard, as a fraction of len. */
  barrel: number;
  /** Magazine: 'box', 'drum', 'long', 'tube' (shotgun), 'none'. */
  mag: 'box' | 'drum' | 'long' | 'tube' | 'none';
  scope?: 'small' | 'long';
  bipod?: boolean;
  /** Body height multiplier (1 = rifle). */
  thick?: number;
  /** A launcher tube instead of a gun body. */
  tube?: boolean;
}

/** A gun in profile, muzzle right, the stock's heel at (x, y). */
export function gun(
  g: Ctx,
  x: number,
  y: number,
  s: GunSpec,
  col: number = K.steelLight,
  acc?: number,
): void {
  const L = s.len;
  const t = s.thick ?? 1;
  if (s.tube) {
    rect(g, x, y - 9 * t, L, 7 * t, col, 3);
    rect(g, x + L * 0.38, y - 2, 4, 6, K.steel, 1);
    rect(g, x + L * 0.55, y - 2, 4, 5, K.steel, 1);
    rect(g, x + L - 5, y - 10 * t, 5, 9 * t, K.steelDark, 1);
    if (s.scope) rect(g, x + L * 0.3, y - 13 * t, 10, 3, K.steel, 1);
    if (acc !== undefined) rect(g, x + 2, y - 8 * t, 4, 5 * t, acc, 1);
    return;
  }
  const body0 = s.stock === 'none' ? x : x + L * 0.24;
  const body1 = x + L * (1 - s.barrel);
  if (s.stock === 'solid') {
    poly(g, [
      [x, y],
      [x + 1, y - 6 * t],
      [body0, y - 7 * t],
      [body0, y - 2 * t],
      [x + 6, y + 1],
    ]);
    solid(g, col, 1.2);
  } else if (s.stock === 'skeleton') {
    seg(
      g,
      [
        [body0, y - 6 * t],
        [x + 1, y - 5 * t],
        [x + 1, y],
        [body0, y - 3 * t],
      ],
      1.6,
      col,
    );
  }
  // receiver and handguard
  rect(g, body0, y - 9 * t, body1 - body0, 6 * t, col, 1.2);
  // barrel
  rect(g, body1 - 1, y - 7.5 * t, x + L - body1 + 1, 2.4 * t, K.steel, 0.8);
  // grip
  poly(g, [
    [body0 + 4, y - 3 * t],
    [body0 + 8, y - 3 * t],
    [body0 + 6, y + 3],
    [body0 + 2, y + 3],
  ]);
  solid(g, K.steel, 1.1);
  // magazine
  const mx = body0 + (body1 - body0) * 0.45;
  if (s.mag === 'box') rect(g, mx, y - 3 * t, 4.5, 7, K.steel, 1);
  else if (s.mag === 'long') {
    poly(g, [
      [mx, y - 3 * t],
      [mx + 4.5, y - 3 * t],
      [mx + 6.5, y + 7],
      [mx + 2, y + 8],
    ]);
    solid(g, K.steel, 1.1);
  } else if (s.mag === 'drum') disc(g, mx + 3, y + 1, 5, K.steel);
  else if (s.mag === 'tube')
    rect(g, body1 - 2, y - 4.5 * t, (x + L - body1) * 0.8, 2.6, K.steel, 1);
  if (s.scope === 'small') rect(g, body0 + 4, y - 13 * t, 9, 3.2, K.steelDark, 1);
  if (s.scope === 'long') {
    rect(g, body0 + 2, y - 14 * t, 17, 3.8, K.steelDark, 1.5);
    rect(g, body0 + 6, y - 10.5 * t, 2, 2, K.steel, 0.5);
  }
  if (s.bipod)
    seg(
      g,
      [
        [body1 + 3, y - 5],
        [body1 + 7, y + 4],
      ],
      1.4,
      K.steel,
    );
  if (acc !== undefined) rect(g, body0 + 2, y - 8 * t, 3, 3.6 * t, acc, 0.8);
}

/** The eight squad weapons (data ids). */
export const GUNS: Readonly<Record<string, GunSpec>> = {
  cr7: { len: 38, stock: 'solid', barrel: 0.2, mag: 'box' },
  br9: { len: 40, stock: 'solid', barrel: 0.22, mag: 'long', scope: 'small' },
  smg12: { len: 28, stock: 'skeleton', barrel: 0.12, mag: 'long' },
  sg4: { len: 38, stock: 'solid', barrel: 0.25, mag: 'tube', thick: 1.15 },
  dmr11: { len: 42, stock: 'solid', barrel: 0.25, mag: 'box', scope: 'long' },
  am50: { len: 44, stock: 'skeleton', barrel: 0.34, mag: 'box', scope: 'long', bipod: true },
  hmg6: { len: 42, stock: 'none', barrel: 0.26, mag: 'drum', thick: 1.35, bipod: true },
  rl3: { len: 42, stock: 'none', barrel: 0, mag: 'none', tube: true, thick: 1.15, scope: 'small' },
};

/** A weapon centred in the 48 px box. */
export function weaponIcon(g: Ctx, id: string, col: number = K.steelLight, acc?: number): void {
  const s = GUNS[id] ?? GUNS.cr7!;
  gun(g, 24 - s.len / 2, 28, s, col, acc);
}

// --- shapes: armour and kit -----------------------------------------------------------------------------------
/** A chest plate (armor), centred at (cx, cy), scale k; heavy armour is wider, light slimmer. */
export function plate(
  g: Ctx,
  cx: number,
  cy: number,
  k: number,
  weight: 'light' | 'medium' | 'heavy',
  col: number = K.steelLight,
): void {
  const wd = weight === 'heavy' ? 14 : weight === 'medium' ? 12 : 9.5;
  poly(g, [
    [cx - wd * k, cy - 10 * k],
    [cx - 5 * k, cy - 12 * k],
    [cx, cy - 8 * k],
    [cx + 5 * k, cy - 12 * k],
    [cx + wd * k, cy - 10 * k],
    [cx + (wd - 2) * k, cy + 5 * k],
    [cx, cy + 13 * k],
    [cx - (wd - 2) * k, cy + 5 * k],
  ]);
  solid(g, col);
  seg(
    g,
    [
      [cx, cy - 7 * k],
      [cx, cy + 11 * k],
    ],
    1.3,
    K.steelDark,
  );
  if (weight !== 'light')
    seg(
      g,
      [
        [cx - (wd - 3) * k, cy + 1 * k],
        [cx + (wd - 3) * k, cy + 1 * k],
      ],
      1.3,
      K.steelDark,
    );
  if (weight === 'heavy') {
    seg(
      g,
      [
        [cx - (wd - 4) * k, cy + 6 * k],
        [cx + (wd - 4) * k, cy + 6 * k],
      ],
      1.3,
      K.steelDark,
    );
    for (const sx of [-1, 1]) {
      poly(g, [
        [cx + sx * wd * k, cy - 10 * k],
        [cx + sx * (wd + 5) * k, cy - 6 * k],
        [cx + sx * (wd + 4) * k, cy + 1 * k],
        [cx + sx * (wd - 1) * k, cy - 2 * k],
      ]);
      solid(g, K.steel, 1.2);
    }
  }
  if (weight === 'light')
    for (let i = 0; i < 3; i++)
      rect(g, cx - 6 * k + i * 4.2 * k, cy + 2 * k, 3.4 * k, 5 * k, K.steel, 0.6);
}

export function grenade(g: Ctx, x: number, y: number, r: number, band: number): void {
  rect(g, x - 2.5, y - r - 4, 5, 4, K.steel, 1);
  seg(
    g,
    [
      [x + 2, y - r - 3],
      [x + 6, y - r + 2],
    ],
    1.6,
    K.steelLight,
  );
  disc(g, x, y, r, K.steelLight);
  rect(g, x - r + 0.5, y - 1.6, 2 * r - 1, 3.2, band, 0.6);
}

export function syringe(g: Ctx, x: number, y: number, len: number, col: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-Math.PI / 4);
  rect(g, -len / 2, -3.5, len * 0.62, 7, K.steelLight, 1.5);
  rect(g, -len / 2 + 2, -2, len * 0.4, 4, col, 1);
  seg(
    g,
    [
      [len * 0.12, 0],
      [len / 2, 0],
    ],
    1.4,
    K.ink,
  );
  seg(
    g,
    [
      [-len / 2 - 4, 0],
      [-len / 2, 0],
    ],
    2,
    K.steel,
  );
  seg(
    g,
    [
      [-len / 2 - 4, -4],
      [-len / 2 - 4, 4],
    ],
    2,
    K.steel,
  );
  g.restore();
}

export function turret(g: Ctx, x: number, y: number, k: number, col: number, acc: number): void {
  for (const dx of [-8, 0, 8])
    seg(
      g,
      [
        [x, y - 6 * k],
        [x + dx * k, y + 6 * k],
      ],
      1.8,
      K.steel,
    );
  rect(g, x - 7 * k, y - 14 * k, 13 * k, 8 * k, col, 1.4);
  rect(g, x + 6 * k, y - 12 * k, 10 * k, 2.6 * k, K.steel, 0.8);
  rect(g, x - 4 * k, y - 17 * k, 7 * k, 3 * k, K.steelDark, 0.8);
  disc(g, x - 4 * k, y - 10 * k, 1.6 * k, acc, 0.6);
}

export function wrench(
  g: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: number = K.steelLight,
): void {
  seg(
    g,
    [
      [x0, y0],
      [x1, y1],
    ],
    3.6,
    col,
  );
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.beginPath();
  g.arc(x1, y1, 4.4, a - 1.2, a + 1.2, true);
  line(g, 3, col);
}

export function cog(g: Ctx, x: number, y: number, r: number, col: number): void {
  const pts: P[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rr = k % 2 ? r : r * 0.78;
    pts.push(
      [x + Math.cos(a - 0.1) * rr, y + Math.sin(a - 0.1) * rr],
      [x + Math.cos(a + 0.1) * rr, y + Math.sin(a + 0.1) * rr],
    );
  }
  poly(g, pts);
  solid(g, col, 1.2);
  disc(g, x, y, r * 0.34, K.dark, 0.6);
}

export function eye(g: Ctx, x: number, y: number, w: number, col: number): void {
  poly(g, [
    [x - w, y],
    [x - w * 0.4, y - w * 0.45],
    [x + w * 0.4, y - w * 0.45],
    [x + w, y],
    [x + w * 0.4, y + w * 0.45],
    [x - w * 0.4, y + w * 0.45],
  ]);
  solid(g, K.steelLight, 1.2);
  disc(g, x, y, w * 0.34, col, 0.8);
  disc(g, x, y, w * 0.13, K.dark, 0);
}

export function shield(g: Ctx, x: number, y: number, r: number, col: number): void {
  poly(g, [
    [x, y - r],
    [x + r * 0.85, y - r * 0.6],
    [x + r * 0.75, y + r * 0.35],
    [x, y + r],
    [x - r * 0.75, y + r * 0.35],
    [x - r * 0.85, y - r * 0.6],
  ]);
  solid(g, col, 1.4);
}

export function boot(g: Ctx, x: number, y: number, k: number, col: number = K.steelLight): void {
  poly(g, [
    [x, y - 12 * k],
    [x + 7 * k, y - 12 * k],
    [x + 7 * k, y - 4 * k],
    [x + 14 * k, y - 2 * k],
    [x + 14 * k, y + 2 * k],
    [x, y + 2 * k],
  ]);
  solid(g, col, 1.2);
  seg(
    g,
    [
      [x, y],
      [x + 14 * k, y],
    ],
    1.2,
    K.steelDark,
  );
}

export function flask(g: Ctx, x: number, y: number, k: number, col: number): void {
  poly(g, [
    [x - 3 * k, y - 12 * k],
    [x + 3 * k, y - 12 * k],
    [x + 3 * k, y - 5 * k],
    [x + 10 * k, y + 8 * k],
    [x - 10 * k, y + 8 * k],
    [x - 3 * k, y - 5 * k],
  ]);
  solid(g, K.steelLight, 1.3);
  poly(g, [
    [x - 5.5 * k, y + 0 * k],
    [x + 5.5 * k, y + 0 * k],
    [x + 8.6 * k, y + 6.6 * k],
    [x - 8.6 * k, y + 6.6 * k],
  ]);
  solid(g, col, 0.6);
}

/** A cover block (a wall section) with a brick line. */
export function wall(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  col: number = K.steel,
): void {
  rect(g, x, y, w, h, col, 1);
  seg(
    g,
    [
      [x + 1, y + h / 2],
      [x + w - 1, y + h / 2],
    ],
    1,
    K.steelDark,
  );
  seg(
    g,
    [
      [x + w / 2, y + 1],
      [x + w / 2, y + h / 2],
    ],
    1,
    K.steelDark,
  );
}

/** A flat-topped rocket, nose right. */
export function rocket(g: Ctx, x: number, y: number, len: number, col: number): void {
  poly(g, [
    [x, y - 3.5],
    [x + len - 7, y - 3.5],
    [x + len, y],
    [x + len - 7, y + 3.5],
    [x, y + 3.5],
  ]);
  solid(g, K.steelLight, 1.2);
  poly(g, [
    [x, y - 3.5],
    [x - 4, y - 7],
    [x + 4, y - 3.5],
  ]);
  solid(g, K.steel, 1);
  poly(g, [
    [x, y + 3.5],
    [x - 4, y + 7],
    [x + 4, y + 3.5],
  ]);
  solid(g, K.steel, 1);
  rect(g, x + len - 12, y - 3.5, 3, 7, col, 0.6);
}

/** A domed hemisphere with a hex lattice. */
export function dome(g: Ctx, x: number, y: number, r: number, col: number): void {
  g.beginPath();
  g.arc(x, y, r, Math.PI, 0);
  g.closePath();
  g.fillStyle = css(col, 0.28);
  g.fill();
  line(g, 2, col);
  for (const dx of [-r * 0.5, 0, r * 0.5]) {
    hexPath(g, x + dx, y - r * 0.36 - (dx === 0 ? r * 0.28 : 0), r * 0.2);
    line(g, 1, col);
  }
  seg(
    g,
    [
      [x - r - 3, y],
      [x + r + 3, y],
    ],
    2,
    K.ink,
  );
}

export function flag(g: Ctx, x: number, y: number, k: number, col: number): void {
  seg(
    g,
    [
      [x, y + 16 * k],
      [x, y - 16 * k],
    ],
    2.2,
    K.steelLight,
  );
  poly(g, [
    [x + 1, y - 15 * k],
    [x + 17 * k, y - 12 * k],
    [x + 12 * k, y - 7 * k],
    [x + 17 * k, y - 2 * k],
    [x + 1, y - 4 * k],
  ]);
  solid(g, col, 1.2);
}

export function bolt(g: Ctx, x: number, y: number, k: number, col: number): void {
  poly(g, [
    [x + 2 * k, y - 10 * k],
    [x - 5 * k, y + 1 * k],
    [x, y + 1 * k],
    [x - 2 * k, y + 10 * k],
    [x + 5 * k, y - 2 * k],
    [x, y - 2 * k],
  ]);
  solid(g, col, 1.1);
}

/** Bullet tracer dashes heading right from x0 to x1 at heights ys. */
export function tracers(g: Ctx, x0: number, x1: number, ys: readonly number[], col: number): void {
  for (const [i, y] of ys.entries())
    seg(
      g,
      [
        [x0 + i * 3, y],
        [x1 - (ys.length - 1 - i) * 2, y],
      ],
      1.6,
      col,
    );
}

/** A small drone (recon): a body and four rotors. */
export function drone(g: Ctx, x: number, y: number, k: number, col: number): void {
  for (const [dx, dy] of [
    [-10, -6],
    [10, -6],
    [-10, 6],
    [10, 6],
  ] as const) {
    seg(
      g,
      [
        [x, y],
        [x + dx * k, y + dy * k],
      ],
      1.6,
      K.steel,
    );
    g.save();
    g.beginPath();
    g.ellipse(x + dx * k, y + dy * k, 6 * k, 1.8 * k, 0, 0, Math.PI * 2);
    line(g, 1.4, K.steelLight);
    g.restore();
  }
  rect(g, x - 6 * k, y - 4 * k, 12 * k, 8 * k, K.steelLight, 2);
  disc(g, x, y + 1 * k, 2.2 * k, col, 0.6);
}

/** The mark of a gear item: pips at the lower left and, from Mk II, a stripe; Mk III adds a pearl inlay. */
export function markPips(g: Ctx, mark: number, x = 4, y = 37): void {
  for (let i = 0; i < mark; i++) {
    g.beginPath();
    g.roundRect(x + i * 5, y, 3.4, 8, 1);
    solid(g, mark >= 3 ? K.seam : mark === 2 ? K.squad : K.steelLight, 1);
  }
}

export { circle, css, line, poly, solid };
