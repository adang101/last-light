/**
 * P7: a small side-view painter for the prologue's ships (the plot strip's contacts). Ships are drawn bow to the
 * right in whole art px: polygons filled with a ramp's tones by band (a lit top chamfer, the flank, a shaded belly),
 * then finished as the Ember's side view is (ember/side.ts): top edges catch the light, aft-facing edges a tone up,
 * undersides a tone down, a 1 px outline last. Glows (windows, engines, the drain) are painted into a separate zone
 * so the finishing passes leave them alone. DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import { OUTLINE, TRANSPARENT, type Ramp } from '../palette';

export type Pt = readonly [number, number];

export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

/** Zones: plate is shaded by the finishing passes, glow and recess are not. */
export const Z_PLATE = 1;
export const Z_RECESS = 2;
export const Z_GLOW = 3;

export class SideKit {
  readonly b: PixelBuffer;
  readonly zone: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.b = new PixelBuffer(w, h);
    this.zone = new Uint8Array(w * h);
  }

  put(x: number, y: number, c: number, z = Z_PLATE): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.b.px[y * this.w + x] = c;
    this.zone[y * this.w + x] = z;
  }

  get(x: number, y: number): number {
    return this.b.get(x, y);
  }

  /** Fill a polygon (px space), colouring each pixel by its position. */
  poly(pts: readonly Pt[], col: (x: number, y: number) => number, z = Z_PLATE): this {
    const ys = pts.map((p) => p[1]);
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let py = y0; py <= y1; py++) {
      const yc = py + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i] as Pt;
        const d = pts[(i + 1) % pts.length] as Pt;
        if (a[1] <= yc !== d[1] <= yc)
          xs.push(a[0] + ((yc - a[1]) / (d[1] - a[1])) * (d[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (
          let px = Math.ceil((xs[k] as number) - 0.5);
          px <= Math.floor((xs[k + 1] as number) - 0.5);
          px++
        ) {
          const c = col(px, py);
          if (c !== TRANSPARENT) this.put(px, py, c, z);
        }
    }
    return this;
  }

  /** A slab polygon shaded in bands between `top` and `bot` on ramp `r`: lit chamfer, flank, shaded belly. */
  slab(pts: readonly Pt[], r: Ramp, top: number, bot: number, flank = 3): this {
    return this.poly(pts, (_x, y) => {
      if (y - top < 1.5) return tn(r, flank + 1);
      if (bot - y < 2.5) return tn(r, flank - 1);
      return tn(r, flank);
    });
  }

  rect(x: number, y: number, w: number, h: number, c: number, z = Z_PLATE): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, z);
    return this;
  }

  hl(x0: number, x1: number, y: number, c: number, z = Z_PLATE): this {
    for (let x = Math.round(x0); x <= Math.round(x1); x++) this.put(x, y, c, z);
    return this;
  }

  vl(x: number, y0: number, y1: number, c: number, z = Z_PLATE): this {
    for (let y = Math.round(y0); y <= Math.round(y1); y++) this.put(x, y, c, z);
    return this;
  }

  /** Over plate only (seams, stencils stay on the hull). */
  onPlate(x: number, y: number, c: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (this.zone[y * this.w + x] === Z_PLATE) this.b.px[y * this.w + x] = c;
  }

  /** Rim light over the plate of ramp `r`: top edges lit, aft (left) edges a tone up, undersides a tone down. */
  rim(r: Ramp): this {
    const W = this.w;
    const snap = this.b.px.slice();
    const filled = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < W && y < this.h && snap[y * W + x] !== TRANSPARENT;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < W; x++) {
        if (this.zone[y * W + x] !== Z_PLATE) continue;
        const t = r.indexOf(snap[y * W + x] as number);
        if (t < 0) continue;
        if (!filled(x, y - 1)) this.b.px[y * W + x] = tn(r, Math.max(t + 1, r.length - 1));
        else if (!filled(x - 1, y)) this.b.px[y * W + x] = tn(r, t + 1);
        else if (!filled(x, y + 1)) this.b.px[y * W + x] = tn(r, t - 1);
      }
    return this;
  }

  /** The 1 px outline (call after the rim, before drawing light over it). */
  outline(c = OUTLINE): this {
    outline(this.b, c);
    return this;
  }
}

/** A buffer mirrored left to right (contacts face the Ember from the right of the strip). */
export function mirror(b: PixelBuffer): PixelBuffer {
  const out = new PixelBuffer(b.w, b.h);
  out.blit(b, 0, 0, true);
  return out;
}

/** Crop a buffer to its opaque pixels plus `pad` px all round. */
export function crop(b: PixelBuffer, pad = 1): PixelBuffer {
  const bd = b.bounds();
  if (!bd) return new PixelBuffer(1, 1);
  const out = new PixelBuffer(bd.x1 - bd.x0 + 1 + pad * 2, bd.y1 - bd.y0 + 1 + pad * 2);
  for (let y = bd.y0; y <= bd.y1; y++)
    for (let x = bd.x0; x <= bd.x1; x++) out.set(x - bd.x0 + pad, y - bd.y0 + pad, b.get(x, y));
  return out;
}
