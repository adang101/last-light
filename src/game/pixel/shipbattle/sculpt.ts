/**
 * K3: a small relief sculptor for the ship battle's big hulls (bible: M4k part 2). The battle rig (../rig.ts) marches a
 * ray a pixel, which is too slow in the browser for a hull 500 px long; here every solid is stamped straight into a height map
 * (limbs swept along a curve, flat plates with a bevel, domes and rings), then lit once from the upper left in hard
 * tone bands, seamed where one part stands in front of another, and outlined, so the result keeps the rig's look.
 * DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { OUTLINE, TRANSPARENT, type Ramp } from '../palette';
import { hash } from '../tiles';

export type Pt = readonly [number, number];
/** A knot of a limb: position, radius and (optional) height of its axis above the page. */
export type Knot = readonly [x: number, y: number, r: number, z?: number];

export const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

/** The light: from the upper left, toward the viewer (the same for every sprite of the game). */
const LX = -0.46;
const LY = -0.66;
const LZ = 0.6;

export interface Finish {
  ramp: Ramp;
  /** Tone limits (indices into the ramp). */
  lo?: number;
  hi?: number;
  /** Light bands: the lambert values at which the tone steps up. Default: BANDS. */
  bands?: readonly number[];
  /** Tones added after the bands. */
  bias?: number;
  /** A fixed tone, whatever the light (glows). */
  glow?: number;
  /** Height bonus: draws over what lies at the same height. */
  z?: number;
}

export const BANDS: readonly number[] = [-0.05, 0.32, 0.62, 0.86];

interface Part extends Finish {
  id: number;
}

export class Sculpt {
  readonly z: Float32Array;
  private readonly lit: Float32Array;
  private readonly part: Int16Array;
  private readonly parts: Part[] = [];
  /** Holes cut through everything (rooms, breaks): drawn as nothing. */
  private readonly hole: Uint8Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.z = new Float32Array(w * h).fill(-1e9);
    this.lit = new Float32Array(w * h);
    this.part = new Int16Array(w * h).fill(-1);
    this.hole = new Uint8Array(w * h);
  }

  private begin(f: Finish): Part {
    const p = { ...f, id: this.parts.length };
    this.parts.push(p);
    return p;
  }

  private stamp(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    p: Part,
  ): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    const zz = z + (p.z ?? 0);
    if (zz <= (this.z[i] as number)) return;
    this.z[i] = zz;
    this.lit[i] = nx * LX + ny * LY + nz * LZ;
    this.part[i] = p.id;
  }

  private ball(cx: number, cy: number, r: number, cz: number, p: Part): void {
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const h = Math.sqrt(r2 - d2);
        this.stamp(x, y, cz + h, dx / r, dy / r, h / r, p);
      }
  }

  /** A limb: balls swept along a smooth curve through the knots, the radius easing from knot to knot. */
  limb(knots: readonly Knot[], f: Finish): this {
    const p = this.begin(f);
    for (const [x, y, r, z] of curve(knots)) this.ball(x, y, Math.max(0.55, r), z, p);
    return this;
  }

  /** An ellipsoid (rx, ry on the page, rz toward the viewer). */
  dome(cx: number, cy: number, rx: number, ry: number, rz: number, f: Finish, z0 = 0): this {
    const p = this.begin(f);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const ux = (x + 0.5 - cx) / rx;
        const uy = (y + 0.5 - cy) / ry;
        const d2 = ux * ux + uy * uy;
        if (d2 > 1) continue;
        const h = Math.sqrt(1 - d2);
        const n = Math.hypot(ux / rx, uy / ry, h / rz) || 1;
        this.stamp(x, y, z0 + h * rz, ux / rx / n, uy / ry / n, h / rz / n, p);
      }
    return this;
  }

  /** A flat plate with a bevelled rim `bevel` px wide, `z` high; `curveY` bows it like a hull (0 flat .. 1). */
  plate(pts: readonly Pt[], f: Finish, bevel = 3, z0 = 0, curveY = 0): this {
    const p = this.begin(f);
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const top = Math.min(...ys);
    const bot = Math.max(...ys);
    for (let y = Math.floor(top); y <= Math.ceil(bot); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        if (!inPoly(pts, px, py)) continue;
        const e = edge(pts, px, py);
        let nx = 0;
        let ny = 0;
        let h = bevel;
        if (e.d < bevel) {
          const k = 1 - e.d / bevel;
          nx = e.nx * k * 0.85;
          ny = e.ny * k * 0.85;
          h = e.d;
        }
        if (curveY > 0) {
          const v = ((py - top) / Math.max(1, bot - top)) * 2 - 1;
          ny += v * curveY;
        }
        const n = Math.hypot(nx, ny, 1);
        this.stamp(x, y, z0 + h, nx / n, ny / n, 1 / n, p);
      }
    return this;
  }

  /** An elliptical ring band between angles a0 and a1 (radians), its tube `r` thick. */
  arc(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    a0: number,
    a1: number,
    r: number | ((t: number) => number),
    f: Finish,
    z: (a: number) => number = () => 0,
  ): this {
    const p = this.begin(f);
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * 1.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = a0 + (a1 - a0) * t;
      const rr = typeof r === 'number' ? r : r(t);
      this.ball(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, rr, z(a), p);
    }
    return this;
  }

  /** Cut a hole where `inside` says so (what is behind the ship shows, or a room is drawn in). */
  cut(inside: (x: number, y: number) => boolean, x0 = 0, y0 = 0, x1 = this.w, y1 = this.h): this {
    for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++)
        if (inside(x, y)) this.hole[y * this.w + x] = 1;
    return this;
  }

  solid(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    const i = y * this.w + x;
    return (this.part[i] as number) >= 0 && !this.hole[i];
  }

  /** Light the relief and return it as pixels. */
  render(o: { outline?: number | null; seam?: number } = {}): PixelBuffer {
    const { w, h } = this;
    const b = new PixelBuffer(w, h);
    const seam = o.seam ?? 2.2;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!this.solid(x, y)) continue;
        const p = this.parts[this.part[i] as number] as Part;
        if (p.glow !== undefined) {
          b.px[i] = tn(p.ramp, p.glow);
          continue;
        }
        const bands = p.bands ?? BANDS;
        let t = 1;
        for (const v of bands) if ((this.lit[i] as number) > v) t++;
        t += p.bias ?? 0;
        const lo = p.lo ?? 1;
        const hi = p.hi ?? p.ramp.length - 1;
        t = Math.max(lo, Math.min(hi, t));
        // a part behind another gets a line in its own darkest tone where they meet
        for (const [dx, dy] of N4) {
          const X = x + dx;
          const Y = y + dy;
          if (!this.solid(X, Y)) continue;
          const j = Y * w + X;
          if (this.part[j] !== p.id && (this.z[j] as number) - (this.z[i] as number) > seam) {
            t = 0;
            break;
          }
        }
        b.px[i] = tn(p.ramp, t);
      }
    if (o.outline !== null) {
      const c = o.outline ?? OUTLINE;
      const add: number[] = [];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (b.px[y * w + x] !== TRANSPARENT) continue;
          if (N4.some(([dx, dy]) => b.get(x + dx, y + dy) !== TRANSPARENT)) add.push(y * w + x);
        }
      for (const i of add) if (!this.hole[i]) b.px[i] = c;
    }
    return b;
  }
}

const N4 = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** Points half a px apart on a Catmull-Rom curve through the knots: x, y, radius, height. */
export function curve(knots: readonly Knot[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const at = (i: number): Knot => knots[Math.max(0, Math.min(knots.length - 1, i))] as Knot;
  if (knots.length === 1) {
    const [x, y, r, z] = at(0);
    return [[x, y, r, z ?? 0]];
  }
  for (let i = 0; i + 1 < knots.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 1.6));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const cr = (a: number, b: number, c: number, d: number): number =>
        0.5 *
        (2 * b +
          (c - a) * t +
          (2 * a - 5 * b + 4 * c - d) * t * t +
          (3 * b - a - 3 * c + d) * t ** 3);
      const s = t * t * (3 - 2 * t);
      out.push([
        cr(p0[0], p1[0], p2[0], p3[0]),
        cr(p0[1], p1[1], p2[1], p3[1]),
        p1[2] + (p2[2] - p1[2]) * s,
        (p1[3] ?? 0) + ((p2[3] ?? 0) - (p1[3] ?? 0)) * s,
      ]);
    }
  }
  return out;
}

export function inPoly(pts: readonly Pt[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i] as Pt;
    const b = pts[j] as Pt;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** The nearest edge of a polygon: its distance and its outward normal. */
function edge(pts: readonly Pt[], x: number, y: number): { d: number; nx: number; ny: number } {
  let best = { d: Infinity, nx: 0, ny: 0 };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i] as Pt;
    const b = pts[(i + 1) % pts.length] as Pt;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const l2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
    const dx = a[0] + ex * t - x;
    const dy = a[1] + ey * t - y;
    const d = Math.hypot(dx, dy);
    if (d < best.d) best = { d, nx: d ? dx / d : 0, ny: d ? dy / d : 0 };
  }
  return best;
}

/** Smooth value noise in [0, 1) on a `cell` px lattice. */
export function vnoise(x: number, y: number, cell: number, seed: number): number {
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
