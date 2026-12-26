/**
 * Flat armour, painted in layers: every slab is a polygon in one tone with a chamfer lit from the upper left, a dark joint
 * round it and a hard shadow on what lies under it. This is what the big views of the Ember are built from: a hull
 * two thousand px long has to be painted in a few hundredths of a second. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { HULL, OUTLINE, ROCK, RUST, TRANSPARENT, type Ramp } from '../palette';
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';

export const tone = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;
/** Gunmetal. */
export const G = (t: number): number => tone(ROCK, t);

/** What a pixel is, for the passes that come after. */
export const Z = { none: 0, plate: 1, recess: 2, detail: 3 } as const;

export interface SlabOpt {
  tone?: number;
  /** Chamfer, px. */
  c?: number;
  /** The shadow it throws, px. */
  drop?: number;
  ramp?: Ramp;
  /** No dark joint round it. */
  bare?: boolean;
}

export class Plater {
  readonly b: PixelBuffer;
  readonly zone: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
    /** Where 0, 0 of the drawing lies in the buffer. */
    readonly ox: number,
    readonly oy: number,
  ) {
    this.b = new PixelBuffer(w, h);
    this.zone = new Uint8Array(w * h);
  }

  at(x: number, y: number): number {
    const X = x + this.ox;
    const Y = y + this.oy;
    return X < 0 || Y < 0 || X >= this.w || Y >= this.h ? -1 : Y * this.w + X;
  }
  get(x: number, y: number): number {
    const i = this.at(x, y);
    return i < 0 ? TRANSPARENT : (this.b.px[i] as number);
  }
  put(x: number, y: number, c: number, z: number = Z.detail): void {
    const i = this.at(x, y);
    if (i < 0) return;
    this.b.px[i] = c;
    this.zone[i] = c === TRANSPARENT ? Z.none : z;
  }
  /** Only over plate: seams, stencils and worn paint never leave the hull. */
  on(x: number, y: number, c: number): void {
    const i = this.at(x, y);
    if (i >= 0 && this.zone[i] === Z.plate) this.b.px[i] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: number, z: number = Z.detail): void {
    for (let j = R(y); j < R(y) + h; j++)
      for (let i = R(x); i < R(x) + w; i++) this.put(i, j, c, z);
  }
  /** A shade up or down, on plate. */
  shade(x: number, y: number, d: number): void {
    const i = this.at(x, y);
    if (i < 0 || this.zone[i] !== Z.plate) return;
    const c = this.b.px[i] as number;
    for (const r of [ROCK, RUST]) {
      const t = r.indexOf(c);
      if (t >= 0) {
        this.b.px[i] = tone(r, Math.max(1, t + d));
        return;
      }
    }
  }

  /** The pixels of a polygon, row by row; `y0` to `y1` alone when given. */
  fill(
    pts: readonly Pt[],
    put: (x: number, y: number) => void,
    y0 = -Infinity,
    y1 = Infinity,
  ): void {
    const ys = pts.map((p) => p[1]);
    const from = Math.max(y0, Math.floor(Math.min(...ys)));
    const to = Math.min(y1, Math.ceil(Math.max(...ys)));
    for (let y = from; y <= to; y++) {
      const v = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i] as Pt;
        const d = pts[(i + 1) % pts.length] as Pt;
        if (a[1] <= v !== d[1] <= v) xs.push(a[0] + ((v - a[1]) / (d[1] - a[1])) * (d[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil((xs[k] as number) - 0.5); x <= Math.ceil((xs[k + 1] as number) - 0.5) - 1; x++) put(x, y); // prettier-ignore
    }
  }

  slab(pts: readonly Pt[], o: SlabOpt = {}): void {
    const t = o.tone ?? 3;
    const c = o.c ?? 3;
    const ramp = o.ramp ?? ROCK;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs)) - 1;
    const y0 = Math.floor(Math.min(...ys)) - 1;
    const w = Math.ceil(Math.max(...xs)) - x0 + 3;
    const h = Math.ceil(Math.max(...ys)) - y0 + 3;
    const m = new Uint8Array(w * h);
    this.fill(pts, (x, y) => (m[(y - y0) * w + x - x0] = 1));
    // the hard shadow, down and to the right
    const drop = o.drop ?? 0;
    if (drop > 0)
      for (let y = h - 1; y >= 0; y--)
        for (let x = 0; x < w; x++) {
          if (!m[y * w + x]) continue;
          const edge = !m[(y + 1) * w + x] || !m[y * w + x + 1];
          if (!edge) continue;
          for (let d = 1; d <= drop; d++) {
            const X = x + (d >> 1);
            const Y = y + d;
            if (Y < h && X < w && m[Y * w + X]) continue;
            const i = this.at(X + x0, Y + y0);
            if (i < 0 || this.zone[i] !== Z.plate) continue;
            const g = ROCK.indexOf(this.b.px[i] as number);
            if (g > 1) this.b.px[i] = G(d <= 2 ? 1 : g - 1);
          }
        }
    // how near each pixel is to the edge above, below, left and right
    const near = new Uint8Array(w * h).fill(200);
    const side = new Uint8Array(w * h);
    // only the first `c` px matter; everything goes row by row, as the memory lies (a hull is millions of px)
    const note = (i: number, d: number, s: number): void => {
      if (d < c && d < (near[i] as number)) {
        near[i] = d;
        side[i] = s;
      }
    };
    const down = new Uint8Array(w);
    for (let i = 0, y = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const d = down[x] as number;
        if (!m[i]) down[x] = 0;
        else if (d < c) {
          note(i, d, 1);
          down[x] = d + 1;
        }
      }
    for (let y = 0; y < h; y++)
      for (let i = y * w, end = i + w, d = 0; i < end; i++) {
        if (!m[i]) d = 0;
        else if (d < c) note(i, d++, 2);
      }
    down.fill(0);
    for (let i = w * h - 1; i >= 0;)
      for (let x = w - 1; x >= 0; x--, i--) {
        const d = down[x] as number;
        if (!m[i]) down[x] = 0;
        else if (d < c) {
          note(i, d, 3);
          down[x] = d + 1;
        }
      }
    for (let y = 0; y < h; y++)
      for (let end = y * w, i = end + w - 1, d = 0; i >= end; i--) {
        if (!m[i]) d = 0;
        else if (d < c) note(i, d++, 4);
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!m[i]) {
          if (o.bare) continue;
          // the joint round it, where it lies on something
          if (
            (x > 0 && m[i - 1]) ||
            (x < w - 1 && m[i + 1]) ||
            (y > 0 && m[i - w]) ||
            (y < h - 1 && m[i + w])
          ) {
            const j = this.at(x + x0, y + y0);
            if (j >= 0 && this.b.px[j] !== TRANSPARENT) this.b.px[j] = G(0);
          }
          continue;
        }
        const d = near[i] as number;
        let v = t;
        if (d < c) {
          const s = side[i];
          if (s === 1) v = d === 0 ? t + 2 : t + 1;
          else if (s === 2) v = d < c / 2 ? t + 1 : t;
          else v = t - 1;
        }
        this.put(x + x0, y + y0, tone(ramp, Math.max(1, v)), Z.plate);
      }
  }

  /** A joint in the plating along a line: dark, with a worn light edge beside it. */
  seam(x0: number, y0: number, x1: number, y1: number, d = -1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = R(x0 + ((x1 - x0) * i) / n);
      const y = R(y0 + ((y1 - y0) * i) / n);
      this.shade(x, y, d);
    }
  }
  /** Slats in a dark well. */
  vent(x: number, y: number, w: number, h: number): void {
    this.rect(x, y, w, h, G(0), Z.recess);
    for (let j = 1; j < h - 1; j += 3) {
      this.rect(x + 1, y + j, w - 2, 1, G(4), Z.recess);
      this.rect(x + 1, y + j + 1, w - 2, 1, G(2), Z.recess);
    }
  }
  /** A small plate standing on the hull. */
  box(x: number, y: number, w: number, h: number, t = 3, ramp: Ramp = ROCK): void {
    this.slab(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
      { tone: t, c: Math.min(2, h >> 2), drop: 2, ramp },
    );
  }
  /** A barrel or pipe lying along x: lit on top, dark below. */
  tube(x0: number, x1: number, y: number, r: number, ramp: Ramp = ROCK, lift = 0): void {
    for (let j = -r; j <= r; j++) {
      const v = (j + r) / (2 * r);
      const t = v < 0.12 ? 3 : v < 0.3 ? 5 : v < 0.5 ? 4 : v < 0.7 ? 3 : v < 0.88 ? 2 : 1;
      for (let x = R(x0); x < R(x1); x++) this.put(x, R(y) + j, tone(ramp, t + lift));
    }
    for (let x = R(x0); x < R(x1); x++)
      for (const j of [-r - 1, r + 1])
        if (this.get(x, R(y) + j) !== TRANSPARENT) this.put(x, R(y) + j, G(0), Z.recess);
  }

  /**
   * Take the plating off a polygon: what is left is the frame behind it (ribs along x every `pitch`, stringers across them,
   * the far side's frames faint between) and space through the gaps. The ship's outer edge stays, as a spar.
   */
  strip(pts: readonly Pt[], o: { pitch?: number; lean?: number; blind?: boolean } = {}): void {
    const pitch = o.pitch ?? 30;
    const lean = o.lean ?? 0;
    const cells: number[] = [];
    this.fill(pts, (x, y) => {
      const i = this.at(x, y);
      if (i >= 0 && this.zone[i] !== Z.none) cells.push(i);
    });
    const out: [number, number, number][] = [];
    const { w } = this;
    const empty = (i: number): boolean => this.zone[i] === Z.none;
    for (const i of cells) {
      const x = (i % w) - this.ox;
      const y = Math.floor(i / w) - this.oy;
      // the outer spar
      let rim = 9;
      let up = false;
      for (let d = 1; d <= 6 && rim === 9; d++) {
        if (empty(i - d * w)) [rim, up] = [d, true];
        else if (empty(i + d * w) || empty(i + d) || empty(i - d)) rim = d;
      }
      const rx = (((x + Math.round(y * lean)) % pitch) + pitch) % pitch;
      const sy = ((y % 47) + 47) % 47;
      const far = (((x + (y >> 1) + 11) % pitch) + pitch) % pitch;
      if (rim < 9)
        out.push([i, tone(HULL, up ? (rim < 3 ? 5 : rim < 5 ? 4 : 2) : rim < 3 ? 2 : 3), Z.detail]); // prettier-ignore
      else if (rx < 6) out.push([i, tone(HULL, rx < 1 ? 5 : rx < 4 ? 4 : 2), Z.detail]);
      else if (sy < 4) out.push([i, tone(HULL, sy < 1 ? 4 : sy < 3 ? 3 : 1), Z.detail]);
      else if (o.blind) out.push([i, far < 3 ? tone(HULL, 1) : tone(HULL, 0), Z.recess]);
      else if (far < 3) out.push([i, tone(HULL, 1), Z.detail]);
      else out.push([i, TRANSPARENT, Z.none]);
    }
    for (const [i, c, z] of out) {
      this.b.px[i] = c;
      this.zone[i] = z;
    }
  }

  /** Paint knocked off the lit edges. */
  wear(): void {
    const { px } = this.b;
    for (let i = 0; i < px.length; i++)
      if (this.zone[i] === Z.plate && px[i] === G(5) && hash(i % this.w, (i / this.w) | 0, 77) < 0.14) px[i] = G(3); // prettier-ignore
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number, thick = 1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++)
      for (let t = 0; t < thick; t++)
        this.put(R(x0 + ((x1 - x0) * i) / n) + (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? t : 0), R(y0 + ((y1 - y0) * i) / n) + (Math.abs(y1 - y0) > Math.abs(x1 - x0) ? 0 : t), c); // prettier-ignore
  }
}
const R = Math.round;
export { OUTLINE };
