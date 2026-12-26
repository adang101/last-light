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

const NO_RUN: readonly number[] = [];
/** The px of a row with nothing of the shape right of them or under them, left to right. */
function bareEdge(r: readonly number[], under: readonly number[], put: (x: number) => void): void {
  for (let k = 0; k < r.length; k += 2) {
    const e = r[k + 1] as number;
    for (let x = r[k] as number; x < e; x++) {
      if (x < e - 1) {
        const i = under.findIndex((v, j) => j % 2 === 0 && x >= v && x < (under[j + 1] as number));
        if (i >= 0) {
          // on to the end of what lies under it
          x = Math.min(e - 1, under[i + 1] as number) - 1;
          continue;
        }
      }
      put(x);
    }
  }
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
    // `put` for every px of it, in one stroke a row
    const x0 = Math.max(0, R(x) + this.ox);
    const x1 = Math.min(this.w, R(x) + this.ox + Math.max(0, Math.ceil(w)));
    const y1 = Math.min(this.h, R(y) + this.oy + Math.max(0, Math.ceil(h)));
    if (x1 <= x0) return;
    for (let j = Math.max(0, R(y) + this.oy); j < y1; j++) {
      this.b.px.fill(c, j * this.w + x0, j * this.w + x1);
      this.zone.fill(c === TRANSPARENT ? Z.none : z, j * this.w + x0, j * this.w + x1);
    }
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
    const { px } = this.b;
    const { zone } = this;
    // the shape as runs, row by row: [from, to) pairs. Its middle is laid in one stroke, only its rim is worked out
    const rows = this.runs(pts);
    const y0 = rows.from;
    const h = rows.runs.length;
    const row = (y: number): readonly number[] => rows.runs[y - y0] ?? NO_RUN;
    // nearly every row is one run: its ends in a list of their own
    const lo = new Int32Array(h + 2);
    const hi = new Int32Array(h + 2);
    const split = new Uint8Array(h + 2);
    rows.runs.forEach((r, i) => {
      if (r.length > 2) split[i + 1] = 1;
      else if (r.length) [lo[i + 1], hi[i + 1]] = [r[0] as number, r[1] as number];
    });
    const on = (x: number, y: number): boolean => {
      const i = Math.max(0, Math.min(h + 1, y - y0 + 1));
      if (!split[i]) return x >= (lo[i] as number) && x < (hi[i] as number);
      const r = row(y);
      for (let k = 0; k < r.length; k += 2)
        if (x >= (r[k] as number) && x < (r[k + 1] as number)) return true;
      return false;
    };
    /** The px of row `y` with nothing of the shape at (x + dx, y + dy), left to right. */
    const bare = (y: number, dy: number, dx: number, put: (x: number) => void): void => {
      const r = row(y);
      const q = row(y + dy);
      for (let k = 0; k < r.length; k += 2) {
        const [a, e] = [r[k] as number, r[k + 1] as number];
        const over = q.length === 2 && dx === 0;
        for (let x = a; x < e; x++) {
          if (over && x === q[0]) x = Math.min(e, q[1] as number);
          if (x < e && !on(x + dx, y + dy)) put(x);
        }
      }
    };
    // the hard shadow, down and to the right
    const drop = o.drop ?? 0;
    if (drop > 0)
      for (let y = y0 + h - 1; y >= y0; y--)
        bareEdge(row(y), row(y + 1), (x) => {
          for (let d = 1; d <= drop; d++) {
            const X = x + (d >> 1);
            const Y = y + d;
            if (on(X, Y)) continue;
            const i = this.at(X, Y);
            if (i < 0 || zone[i] !== Z.plate) continue;
            const g = ROCK.indexOf(px[i] as number);
            if (g > 1) px[i] = G(d <= 2 ? 1 : g - 1);
          }
        });
    // the joint round it, where it lies on something
    const joint = (x: number, y: number): void => {
      const j = this.at(x, y);
      if (j >= 0 && px[j] !== TRANSPARENT) px[j] = G(0);
    };
    if (!o.bare)
      for (let y = y0; y < y0 + h; y++) {
        const r = row(y);
        for (let k = 0; k < r.length; k += 2) {
          joint((r[k] as number) - 1, y);
          joint(r[k + 1] as number, y);
        }
        bare(y, -1, 0, (x) => joint(x, y - 1));
        bare(y, 1, 0, (x) => joint(x, y + 1));
      }
    const lit = tone(ramp, Math.max(1, t));
    // how near a px of the rim is to the edge above, left, below and right decides its tone
    const rim = (x: number, y: number): void => {
      const i = this.at(x, y);
      if (i < 0) return;
      let d = 0;
      let s = 0;
      for (; d < c; d++) {
        if (!on(x, y - d - 1)) s = 1;
        else if (!on(x - d - 1, y)) s = 2;
        else if (!on(x, y + d + 1)) s = 3;
        else if (!on(x + d + 1, y)) s = 4;
        if (s) break;
      }
      let v = t;
      if (s === 1) v = d === 0 ? t + 2 : t + 1;
      else if (s === 2) v = d < c / 2 ? t + 1 : t;
      else if (s) v = t - 1;
      px[i] = tone(ramp, Math.max(1, v));
      zone[i] = Z.plate;
    };
    for (let y = y0; y < y0 + h; y++) {
      const Y = y + this.oy;
      if (Y < 0 || Y >= this.h) continue;
      // where every row as far as the chamfer reaches is there, and no end is near
      let [m0, m1] = [-Infinity, Infinity];
      for (let q = -c; q <= c; q++) {
        const r = row(y + q);
        if (r.length !== 2) m1 = -Infinity;
        else {
          m0 = Math.max(m0, r[0] as number);
          m1 = Math.min(m1, r[1] as number);
        }
      }
      m0 += c;
      m1 -= c;
      const r = row(y);
      for (let k = 0; k < r.length; k += 2) {
        const [a, e] = [r[k] as number, r[k + 1] as number];
        if (m1 <= m0) {
          for (let x = a; x < e; x++) rim(x, y);
          continue;
        }
        for (let x = a; x < m0; x++) rim(x, y);
        for (let x = m1; x < e; x++) rim(x, y);
        const from = Math.max(0, Math.min(this.w, m0 + this.ox)) + Y * this.w;
        const to = Math.max(0, Math.min(this.w, m1 + this.ox)) + Y * this.w;
        px.fill(lit, from, to);
        zone.fill(Z.plate, from, to);
      }
    }
  }
  /** A polygon as runs of px, [from, to) pairs row by row from row `from` down. */
  private runs(pts: readonly Pt[]): { from: number; runs: number[][] } {
    const ys = pts.map((p) => p[1]);
    const from = Math.floor(Math.min(...ys));
    const to = Math.ceil(Math.max(...ys));
    const runs: number[][] = [];
    for (let y = from; y <= to; y++) {
      const v = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i] as Pt;
        const d = pts[(i + 1) % pts.length] as Pt;
        if (a[1] <= v !== d[1] <= v) xs.push(a[0] + ((v - a[1]) / (d[1] - a[1])) * (d[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      const r: number[] = [];
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.ceil((xs[k] as number) - 0.5);
        const e = Math.ceil((xs[k + 1] as number) - 0.5);
        if (e <= a) continue;
        if (r.length && a <= (r[r.length - 1] as number))
          r[r.length - 1] = Math.max(e, r[r.length - 1] as number); // prettier-ignore
        else r.push(a, e);
      }
      runs.push(r);
    }
    return { from, runs };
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
