/**
 * The hands that lay the Ember's plate: armour in steps, a belt's skin, close work, trenches, coolers, letters, guns. Used
 * by whatever paints her large (hull.ts, forward.ts). DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { AMBER, HULL, IVORY, LAMP, ORANGE, OUTLINE, RUST, TRANSPARENT, type Ramp } from '../palette'; // prettier-ignore
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import { GUN, type Bell, type HullShape } from './cutawayShape';
import { cluster } from './fittings';
import { stencil, stencilWidth, undyingFlame } from './marks';
import { BLOCK } from './shipPlan';
import { G, Plater, tone, Z } from './plater';

const R = Math.round;
/** The 24 by 7 ship: how large her parts are drawn, and where her rooms end (./shipPlan.ts). */
const SHIP = { k: 2.55, iw: BLOCK.w } as HullShape;

/** The painter's hands: everything in here is said in shares of her length and depth. */
export class Yard {
  readonly u: (v: number) => number;
  constructor(
    readonly p: Plater,
    readonly s: HullShape = SHIP,
    readonly far = true,
  ) {
    this.u = (v) => Math.max(1, R(v * s.k));
  }
  X = (f: number): number => this.s.X(f);
  Y = (f: number): number => this.s.Y(f);

  slab(pts: readonly Pt[], t = 3, c = 4, drop = 3, ramp?: Ramp): void {
    this.p.slab(
      pts.map(([a, b]) => [this.X(a), this.Y(b)] as Pt),
      { tone: t, c: Math.max(2, this.u(c)), drop: this.u(drop), ramp },
    );
  }
  /** A plate with its corners cut: nw, ne, se, sw. */
  box(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    t: number,
    cut: readonly number[],
    drop = 3,
    ramp?: Ramp,
  ): void {
    // prettier-ignore
    const [a, b, c, d] = cut.map((q) => (q ? this.u(q) : 0)) as [number, number, number, number];
    this.p.slab(
      [
        [x0 + a, y0],
        [x1 - b, y0],
        [x1, y0 + b],
        [x1, y1 - c],
        [x1 - c, y1],
        [x0 + d, y1],
        [x0, y1 - d],
        [x0, y0 + a],
      ],
      { tone: t, c: Math.max(2, this.u(3)), drop: this.u(drop), ramp },
    );
  }

  /**
   * Thick armour bolted on, px: raked ends, a step cut out of its lower edge, a second plate standing on the first. `d` is
   * the way it leans (1 forward, -1 aft).
   */
  arm(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    d = 1,
    t = 3,
    notch = 0.5,
    ramp?: Ramp,
  ): void {
    const h = y1 - y0;
    const r = Math.min(R(h * 0.45), R((x1 - x0) * 0.3));
    const n = notch ? Math.max(3, R(h * 0.2)) : 0;
    const m = x0 + R((x1 - x0) * notch);
    const foot: Pt[] = notch
      ? [
          [m + n, y1 - n],
          [m, y1],
        ]
      : [];
    const pts: Pt[] =
      d > 0
        ? [[x0 + r, y0], [x1, y0], [x1, y1 - n - r], [x1 - r, y1 - n], ...foot, [x0, y1], [x0, y0 + r]] // prettier-ignore
        : [[x0, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - n], ...foot, [x0 + r, y1], [x0, y1 - r]]; // prettier-ignore
    const o = { c: Math.max(2, this.u(3)), drop: this.u(4), ramp };
    this.p.slab(pts, { tone: t, ...o });
    // a joint across it, and its nearer half a step thicker
    if (notch && h > this.u(24)) {
      const [a, b] = d > 0 ? [m + n + this.u(6), x1 - this.u(5)] : [x0 + this.u(5), m - this.u(6)];
      const y2 = y1 - n - this.u(5);
      const y3 = y1 - n - R(h * 0.3);
      this.p.slab([[a, y3], [b, y3], [b, y3 + 2], [b - (d > 0 ? y2 - y3 : 0), y2], [a, y2]], { tone: t, c: 2, drop: 2, ramp }); // prettier-ignore
    }
    // bolts along the upper edge
    const from = x0 + (d > 0 ? r : 0) + this.u(9);
    const dot = this.far ? 3 : 2;
    for (let x = from; x < x1 - (d > 0 ? 0 : r) - this.u(8); x += this.u(19))
      this.p.rect(x, y0 + this.u(6), dot, dot, G(1), Z.recess);
  }

  /** A belt's skin, px: plates of uneven length in rows, some a tone off, some a step proud, their joints worn. */
  skin(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number,
    rows: number,
    len: number,
  ): void {
    // prettier-ignore
    const { p } = this;
    for (let r = 0; r < rows; r++) {
      const a = y0 + R(((y1 - y0) * r) / rows);
      const b = y0 + R(((y1 - y0) * (r + 1)) / rows);
      if (r) p.seam(x0, a, x1, a);
      for (let x = x0, i = 0; x < x1 - this.u(8); i++) {
        const e = Math.min(x1, x + this.u(len * (0.45 + hash(i, seed + r, 5) * 1.1)));
        const h = hash(i, seed + r, 8);
        const wide = e - x > this.u(14);
        if (h < 0.2) {
          for (let q = a + 1; q < b; q++) for (let v = x + 1; v < e; v++) p.shade(v, q, -1);
        } else if (h > 0.78 && wide) {
          // a plate on a plate, its lower corner cut away
          const c = Math.min(this.u(9), (b - a) >> 1);
          const t = h > 0.9 ? 3 : 2;
          p.slab([[x + 2, a + 2], [e - 2, a + 2], [e - 2, b - 2 - c], [e - 2 - c, b - 2], [x + 2, b - 2]], { tone: t, c: 2, drop: this.u(2) }); // prettier-ignore
        } else if (h > 0.62 && wide && b - a > this.u(16)) {
          // an access panel let into it
          const [w, q] = [e - x, b - a];
          const [px, py] = [x + R(w * 0.2), a + R(q * 0.24)];
          p.slab([[px, py], [px + R(w * 0.5), py], [px + R(w * 0.5), py + R(q * 0.46)], [px, py + R(q * 0.46)]], { tone: 2, c: 1 }); // prettier-ignore
        }
        if (e < x1) {
          p.seam(e, a + 1, e, b - 1);
          p.seam(e + 1, a + 2, e + 1, b - 2, 1);
        }
        if (h > 0.35 && h < 0.6)
          for (let v = x + this.u(4); v < e - this.u(3); v += this.u(5)) p.shade(v, a + 3, -2);
        x = e;
      }
    }
  }

  /**
   * Close work, px: a patch of hull taken up by small plates, wells, louvres, hatches and boxes fitted edge to edge, no
   * two alike. It goes where plates meet and leaves the calm ones alone. `cell` is how small it gets.
   */
  warren(x0: number, y0: number, x1: number, y1: number, seed: number, cell = 15): void {
    const c = Math.max(12, this.big((x0 + x1) / 2) ? this.u(cell) : cell);
    this.split(R(x0), R(y0), R(x1), R(y1), seed, c, 0);
  }
  /** Close work where nothing but the belts' own skin is; elsewhere nothing. */
  fill(x0: number, y0: number, x1: number, y1: number, seed: number, cell = 13): void {
    if (this.free(x0, y0, x1, y1)) this.warren(x0, y0, x1, y1, seed, cell);
  }
  /** Nothing but the belts' own skin there: no badge, no edge of the ship, no armour in primer. */
  free(x0: number, y0: number, x1: number, y1: number): boolean {
    const { p } = this;
    let off = 0;
    for (let q = R(y0) - 1; q <= y1; q += 2)
      for (let i = R(x0) - 1; i <= x1; i += 2) {
        const at = p.at(i, q);
        if (at < 0 || p.zone[at] === Z.none || p.zone[at] === Z.detail) return false;
        if (RUST.includes(p.b.px[at] as number)) off++;
      }
    return off < 4;
  }
  private split(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number,
    c: number,
    n: number,
  ): void {
    // prettier-ignore
    const [w, h] = [x1 - x0, y1 - y0];
    if (w < 6 || h < 5) return;
    const v = hash(x0 + n, y0, seed);
    const wide = w > h * 1.25;
    if ((wide ? w : h) > c * 2 && (n < 1 || v < 0.86 || w * h > c * c * 9)) {
      const f = 0.32 + 0.36 * hash(x0, y0 + n, seed + 3);
      const m = R(wide ? x0 + w * f : y0 + h * f);
      if (wide) {
        this.split(x0, y0, m, y1, seed, c, n + 1);
        this.split(m, y0, x1, y1, seed, c, n + 1);
      } else {
        this.split(x0, y0, x1, m, seed, c, n + 1);
        this.split(x0, m, x1, y1, seed, c, n + 1);
      }
      return;
    }
    const { p } = this;
    const t = Math.max(1, R(c / 12));
    const [a, b, e, f] = [x0 + 1, y0 + 1, x1 - 1, y1 - 1];
    const well = (): void => {
      p.rect(a, b, e - a, f - b, G(1), Z.recess);
      p.rect(a, b, e - a, t, G(0), Z.recess);
      p.rect(a, f - 1, e - a, 1, G(4), Z.recess);
    };
    const plate = (tone: number, cut: number): void =>
      p.slab([[a, b], [e - cut, b], [e, b + cut], [e, f], [a + cut, f], [a, f - cut]], { tone, c: Math.max(1, t), drop: t }); // prettier-ignore
    if (v < 0.3) plate(3, v < 0.12 ? Math.min(4 * t, h >> 1, w >> 1) : 0);
    else if (v < 0.42) plate(2, 0);
    else if (v < 0.54) {
      // louvres
      well();
      const st = 3 * t;
      for (let q = b + t + 1; q < f - t; q += st) p.rect(a + t, q, e - a - t * 2, t, G(q % 2 ? 3 : 4), Z.recess); // prettier-ignore
    } else if (v < 0.64) {
      // a short run of pipes in a well
      well();
      for (let q = b + t + 1, i = 0; q < f - t * 2; q += 4 * t, i++) {
        const ramp = (i + seed) % 3 ? HULL : RUST;
        p.rect(a, q, e - a, t, tone(ramp, 5), Z.recess);
        p.rect(a, q + t, e - a, t, tone(ramp, 3), Z.recess);
      }
    } else if (v < 0.74) {
      // a hatch: two leaves, a handle, sometimes its lamp
      plate(3, 0);
      const m = (a + e) >> 1;
      if (h > 9 * t) {
        p.rect(a + 2 * t, b + 3 * t, e - a - 4 * t, 1, G(1), Z.recess);
        p.rect(m, b + 3 * t, 1, f - b - 5 * t, G(1), Z.recess);
        p.rect(m + 2 * t, (b + f) >> 1, 2 * t, t, tone(ORANGE, 3), Z.recess);
      }
      if (v > 0.7) p.rect(a + 2 * t, f - 4 * t, t + 1, t + 1, tone(LAMP, 2), Z.recess);
    } else if (v < 0.82) {
      // a box standing off the hull
      well();
      const g = Math.max(2, 2 * t);
      p.slab([[a + g, b + g], [e - g, b + g], [e - g, f - g], [a + g, f - g]], { tone: 4, c: t, drop: t }); // prettier-ignore
    } else if (v < 0.88) {
      // rivets round a cover
      for (let q = b; q < f; q++) for (let i = a; i < e; i++) p.shade(i, q, -1);
      for (let i = a + 2 * t; i < e - t; i += 5 * t) {
        p.rect(i, b + 2 * t, t, t, G(0), Z.recess);
        p.rect(i, f - 3 * t, t, t, G(0), Z.recess);
      }
    } else if (v < 0.888 && w > 10)
      p.slab([[a, b], [e, b], [e, f], [a, f]], { tone: 2, c: t, ramp: RUST }); // prettier-ignore
    else {
      p.seam(x0, y0, x1 - 1, y0);
      p.seam(x0, y0, x0, y1 - 1);
    }
  }

  /** The dark between two belts, px: pipes on their brackets, valve boxes, lamps, plates that reach over it from both edges. */
  trench(x0: number, y0: number, x1: number, y1: number, seed: number): void {
    const { p, u } = this;
    const h = y1 - y0;
    p.rect(x0, y0, x1 - x0, h, tone(HULL, 0), Z.recess);
    // the far wall's ribs
    for (let x = x0 + u(5), i = 0; x < x1; x += u(11), i++)
      p.rect(x, y0, u(2), h, tone(HULL, i % 4 ? 1 : 2), Z.recess);
    // the pipes, a thick one and thin ones, one of them in old red
    let y = y0 + u(3);
    for (let i = 0; y < y1 - u(3); i++) {
      const d = Math.min(i % 3 === (seed + 1) % 3 ? u(6) : u(3), y1 - u(2) - y);
      const ramp = (i + seed) % 4 === 2 ? RUST : HULL;
      for (let q = 0; q < d; q++) {
        const v = q / Math.max(1, d - 1);
        p.rect(x0, y + q, x1 - x0, 1, tone(ramp, v < 0.2 ? 5 : v < 0.55 ? 4 : v < 0.85 ? 3 : 1), Z.recess); // prettier-ignore
      }
      y += d + u(2);
    }
    // under the upper belt lies its shadow
    p.rect(x0, y0, x1 - x0, u(2), tone(HULL, 0), Z.recess);
    for (let x = x0 + u(7), i = 0; x < x1 - u(18); i++) {
      const v = hash(i, seed, 5);
      if (v < 0.5) {
        // a bracket
        p.rect(x, y0 + 1, u(3), h - 2, tone(HULL, 3), Z.recess);
        p.rect(x, y0 + 1, 1, h - 2, tone(HULL, 5), Z.recess);
        p.rect(x + u(3) - 1, y0 + 1, 1, h - 2, tone(HULL, 1), Z.recess);
      } else if (v < 0.72) {
        // a valve box with its lamp
        const [w, q] = [u(11), Math.max(5, R(h * 0.56))];
        const by = y0 + R(h * 0.24);
        p.rect(x, by, w, q, G(1), Z.recess);
        p.rect(x, by, w - 1, q - 1, G(3), Z.recess);
        p.rect(x, by, w - 1, 1, G(5), Z.recess);
        p.rect(x + u(2), by + u(3), u(4), Math.max(2, u(2)), v < 0.6 ? tone(AMBER, 2) : G(1), Z.recess); // prettier-ignore
      } else if (v < 0.86) {
        // a grating over it
        for (let q = 0; q < u(16); q += 4) p.rect(x + q, y0, 2, h, G(q % 8 ? 2 : 3), Z.recess);
        p.rect(x, y0 + (h >> 1), u(16), 2, G(4), Z.recess);
      }
      x += u(9) + u(hash(i, seed, 9) * 20);
    }
    // the edges: short plates that stand out over the trench, never two alike
    for (const low of [0, 1])
      for (let x = x0 + u(12 + 30 * low), i = 0; x < x1 - u(40); i++) {
        const w = u(18 + 34 * hash(i, seed + low, 13));
        const q = Math.max(3, R(h * (0.16 + 0.16 * hash(i, seed + low, 15))));
        const c = Math.min(q, u(5));
        if (hash(i, seed + low, 17) < 0.7)
          p.slab(
            low
              ? [[x, y1 + 2], [x, y1 - q + c], [x + c, y1 - q], [x + w - c, y1 - q], [x + w, y1 - q + c], [x + w, y1 + 2]] // prettier-ignore
              : [[x, y0 - 2], [x + w, y0 - 2], [x + w, y0 + q - c], [x + w - c, y0 + q], [x + c, y0 + q], [x, y0 + q - c]], // prettier-ignore
            { tone: low ? 2 : 3, c: 2 },
          );
        x += w + u(16 + 70 * hash(i, seed + low, 19));
      }
  }

  bell(b: Bell, len: number): void {
    const { p } = this;
    for (let i = 0; i <= len; i++) {
      const v = i / len;
      const h = b.r * (1 - 0.42 * v ** 0.8);
      const hoop = i < 5 || (i > 10 && i % 13 < 3);
      const e = R(h + (hoop ? 2 : 0));
      for (let j = -e; j <= e; j++) {
        const q = (j + e) / (2 * e);
        const t = q < 0.05 ? 4 : q < 0.16 ? 3 : q < 0.3 ? 4 : q < 0.5 ? 3 : q < 0.82 ? 2 : 1;
        p.put(b.x + i, b.y + j, G(t + (hoop ? 1 : 0) - (i < 2 ? 2 : 0)), Z.detail);
      }
      if (!hoop) for (const j of [-e, e]) p.put(b.x + i, b.y + j, G(j < 0 ? 3 : 1), Z.detail);
    }
  }

  /** Slats of the engines' coolers in a deep well, px. */
  cooler(x0: number, y0: number, x1: number, y1: number): void {
    const { p, u } = this;
    this.box(x0, y0, x1, y1, 2, [3, 3, 3, 3], 0);
    const e = u(5);
    p.rect(x0 + e, y0 + e, x1 - x0 - e * 2, y1 - y0 - e * 2, G(0), Z.recess);
    const st = u(6);
    for (let x = x0 + e + u(2), i = 0; x < x1 - e - u(3); x += st, i++) {
      const w = Math.max(2, R(st * 0.55));
      p.rect(x, y0 + e + 2, w, y1 - y0 - e * 2 - 4, G(3), Z.recess);
      p.rect(x, y0 + e + 2, 1, y1 - y0 - e * 2 - 4, G(5), Z.recess);
      if (i % 6 === 5) p.rect(x, y0 + e + 2, w, y1 - y0 - e * 2 - 4, G(4), Z.recess);
    }
    // the bars that hold them
    for (const f of [0.33, 0.67]) {
      const y = y0 + R((y1 - y0) * f);
      this.box(x0 + 2, y - u(3), x1 - 2, y + u(3), 3, [0, 0, 0, 0], 2);
    }
  }

  door(i: number, half: boolean): void {
    const { p, u } = this;
    const { x, y, w, h } = this.s.doors[i]!;
    // a frame standing proud of the belt
    this.box(x - u(4), y - u(5), x + w + u(4), y + h + u(4), 3, [2, 2, 2, 2], 2);
    p.rect(x - 1, y - 1, w + 2, h + 2, G(0), Z.recess);
    p.rect(x, y, w, h, tone(HULL, 1), Z.recess);
    const band = Math.max(4, R(h * 0.13));
    const st = this.far ? 3 : 2;
    for (let j = 0; j < band; j++)
      for (let q = 0; q < w; q++)
        p.put(x + q, y + j, ((q + j) >> st) % 2 ? tone(ORANGE, 3) : OUTLINE, Z.recess);
    const e = Math.max(1, u(0.8));
    p.rect(x, y + band, e, h - band, tone(ORANGE, 2), Z.recess);
    p.rect(x + w - e, y + band, e, h - band, tone(ORANGE, 1), Z.recess);
    p.rect(x + e, y + band, w - e * 2, u(4), tone(HULL, 0), Z.recess);
    // the shutter's folds, the cradle, a work lamp
    for (let q = y + band + u(9); q < y + h * 0.62; q += u(6)) p.rect(x + u(4), q, w - u(8), 1, tone(HULL, 2), Z.recess); // prettier-ignore
    p.rect(x + u(3), y + h - u(5), w - u(6), Math.max(1, u(1)), tone(HULL, 5), Z.recess);
    p.rect(x + u(3), y + h - u(4), w - u(6), u(2), tone(HULL, 3), Z.recess);
    for (const f of [0.3, 0.66]) p.rect(x + R(w * f), y + h - R(h * 0.3), u(1.6), R(h * 0.3) - u(5), tone(HULL, 4), Z.recess); // prettier-ignore
    if (!half || i % 3 !== 1) p.rect(x + u(3), y + band + u(5), u(2), u(2), tone(AMBER, 2), Z.recess); // prettier-ignore
    const label = String(i * 2 + 1).padStart(2, '0');
    const m = Math.max(1, Math.min(4, Math.floor((w * 0.5) / stencilWidth(label))));
    this.stencil(
      label,
      x + ((w - stencilWidth(label, m)) >> 1),
      y + band + u(6),
      tone(IVORY, 4),
      m,
    );
  }

  stencil(t: string, x: number, y: number, c: number, k: number): void {
    stencil(this.p.b, t, R(x) + this.p.ox, R(y) + this.p.oy, c, k);
    // letters are no plate: nothing is bolted over them
    for (let j = 0; j < 5 * k; j++)
      for (let i = 0; i < stencilWidth(t, k); i++) {
        const at = this.p.at(R(x) + i, R(y) + j);
        if (at >= 0 && this.p.b.px[at] === c) this.p.zone[at] = Z.detail;
      }
  }

  /** The insignia at any size: drawn small and enlarged, so that its strokes stay as heavy as at 20 px. */
  flame(x: number, y: number, size: number): void {
    const m = Math.max(1, R(size / 20));
    const n = R(size / m);
    const b = new PixelBuffer(n + 4, n + 4);
    undyingFlame(b, 2, 2, n, { backing: G(1) });
    for (let j = 0; j < b.h; j++)
      for (let i = 0; i < b.w; i++) {
        const c = b.get(i, j);
        if (c !== TRANSPARENT) this.p.rect(x + (i - 2) * m, y + (j - 2) * m, m, m, c);
      }
  }

  /** Lit ports in rows, px. */
  ports(x0: number, x1: number, y: number, rows: number, seed: number, lit: number): void {
    const { p, u } = this;
    for (let r = 0; r < rows; r++)
      for (let x = x0; x < x1; x += u(7)) {
        const h = hash(R((x - x0) / u(7)), r, 23 + seed);
        const at = p.at(x, y + r * u(8));
        if (h < 0.24 || at < 0 || p.zone[at] !== Z.plate) continue;
        p.rect(x, y + r * u(8), u(2.4), u(2), h > 1 - lit ? tone(LAMP, h > 0.92 ? 2 : 1) : tone(HULL, 1)); // prettier-ignore
      }
  }

  /** Clusters along a line, px: `every` px one, `w` wide at most; what they stand on decides whether they fit. */
  row(
    x0: number,
    x1: number,
    y: number,
    every: number,
    w: number,
    h: number,
    seed: number,
    up = false,
  ): void {
    // prettier-ignore
    const { u } = this;
    for (let x = x0, i = 0; x < x1 - u(24); i++) {
      const wide = Math.min(
        u(w * (this.big(x) ? 1.5 : 1) * (0.6 + 0.8 * hash(i, seed, 31))),
        x1 - x,
      );
      cluster(this.p, x, y, wide, u(h), seed * 31 + i, up, this.big(x));
      x += wide + u(every * (0.5 + hash(i, seed, 33)));
    }
  }
  /** Far from the rooms a deep ship is never seen close to: her fittings are drawn larger there. */
  big = (x: number): boolean => this.far && (x > this.s.iw + 170 || x < -170);

  /** A deck gun: a low armoured turret with two barrels, its muzzle at x, standing on her back. */
  gun(x: number, y: number, k: number, down = false): void {
    const { p } = this;
    const v = (q: number): number => Math.max(1, R(q * k));
    const m = down ? -1 : 1;
    const c = x - v(GUN.len - 24);
    const at = (a: number, b: number): Pt => [c + R(a * k), y - m * R(b * k)];
    for (const b of [11.5, 6.5]) {
      const Y = y - m * R(b * k);
      p.tube(c + v(14), x - v(5), Y, v(1.5));
      p.tube(x - v(7), x, Y, v(2.4));
    }
    p.slab([at(-24, 0), at(-22, 4), at(20, 4), at(24, 0)], { tone: 2, c: 2 });
    p.slab([at(-21, 3), at(-19, 11), at(-10, 17), at(9, 17), at(20, 9), at(22, 3)], { tone: 3, c: v(2.4) }); // prettier-ignore
    p.slab([at(-12, 13), at(-10, 20), at(-1, 20), at(1, 13)], { tone: 2, c: 2 });
    p.rect(c - v(14), y - m * v(8), v(6), Math.max(2, v(1.4)), tone(ORANGE, 3));
    p.rect(c + v(4), y - m * v(9), v(7), Math.max(2, v(1.6)), G(0));
  }
}
