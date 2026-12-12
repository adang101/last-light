/** Small 2D-canvas helpers shared by the procedural art. Pure DOM, no Phaser. */

export type Pt = readonly [number, number];

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  return c.getContext('2d') as CanvasRenderingContext2D;
}

/** Deterministic PRNG (mulberry32) so art is identical on every boot. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function rgb(hex: number, a = 1): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}

export function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
}

export const shadeHex = (c: number, f: number): number =>
  f < 1 ? mix(0x000000, c, f) : mix(c, 0xffffff, Math.min(1, f - 1));

export function tracePath(ctx: CanvasRenderingContext2D, pts: readonly Pt[], close = true): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  if (close) ctx.closePath();
}

export function fillPoly(
  ctx: CanvasRenderingContext2D,
  pts: readonly Pt[],
  fill: string | CanvasGradient,
): void {
  tracePath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function lin(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function rad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r0: number,
  r1: number,
  stops: readonly (readonly [number, string])[],
  fx = x,
  fy = y,
): CanvasGradient {
  const g = ctx.createRadialGradient(fx, fy, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Soft radial glow (additive-friendly: colour fades to transparent). */
export function glowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hex: number,
  a = 1,
): void {
  ctx.fillStyle = rad(ctx, x, y, 0, r, [
    [0, rgb(hex, a)],
    [0.35, rgb(hex, a * 0.45)],
    [1, rgb(hex, 0)],
  ]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Linear interpolation between two points. */
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** Segment glyph rows for the stencil digits (7 segments: top, tl, tr, mid, bl, br, bottom). */
const SEG: Record<number, number> = {
  0: 0b1110111,
  1: 0b0010010,
  2: 0b1011101,
  3: 0b1011011,
  4: 0b0111010,
  5: 0b1101011,
  6: 0b1101111,
  7: 0b1010010,
  8: 0b1111111,
  9: 0b1111011,
};

/** Stencil-style digit built from rectangles (so no text is rendered); size = digit height. */
export function stencilDigit(
  ctx: CanvasRenderingContext2D,
  n: number,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  const m = SEG[n] ?? 0;
  const w = size * 0.55;
  const t = Math.max(0.6, size * 0.16);
  const h2 = size / 2;
  ctx.fillStyle = color;
  const seg = (bit: number, sx: number, sy: number, sw: number, sh: number) => {
    if (m & (1 << (6 - bit))) ctx.fillRect(x + sx, y + sy, sw, sh);
  };
  const g = t * 0.55; // stencil bridge gap
  seg(0, g, 0, w - 2 * g, t);
  seg(1, 0, g, t, h2 - 2 * g);
  seg(2, w - t, g, t, h2 - 2 * g);
  seg(3, g, h2 - t / 2, w - 2 * g, t);
  seg(4, 0, h2 + g, t, h2 - 2 * g);
  seg(5, w - t, h2 + g, t, h2 - 2 * g);
  seg(6, g, size - t, w - 2 * g, t);
}

/**
 * Dark outline + cool rim light, applied to a finished figure frame (in place). `scale` is the
 * frame's pixels per logical pixel.
 */
export function finishFigure(
  src: HTMLCanvasElement,
  scale: number,
  rimHex: number,
  outlineHex = 0x05070c,
): HTMLCanvasElement {
  const out = makeCanvas(src.width, src.height);
  const o = ctx2d(out);
  const w = scale * 0.9;
  // Outline: the silhouette stamped around the figure.
  const sil = makeCanvas(src.width, src.height);
  const sc = ctx2d(sil);
  sc.drawImage(src, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = rgb(outlineHex);
  sc.fillRect(0, 0, sil.width, sil.height);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    o.drawImage(sil, Math.cos(a) * w, Math.sin(a) * w);
  }
  o.drawImage(src, 0, 0);
  // Rim: silhouette minus itself shifted left, tinted, clipped to the figure.
  const rim = makeCanvas(src.width, src.height);
  const rc = ctx2d(rim);
  rc.drawImage(src, 0, 0);
  rc.globalCompositeOperation = 'source-in';
  rc.fillStyle = rgb(rimHex);
  rc.fillRect(0, 0, rim.width, rim.height);
  rc.globalCompositeOperation = 'destination-out';
  rc.drawImage(src, -scale * 1.7, scale * 0.5);
  o.globalAlpha = 0.75;
  o.drawImage(rim, 0, 0);
  o.globalAlpha = 1;
  return out;
}
