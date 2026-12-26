/**
 * The Ember with her decks open, painted (shape: `cutawayShape.ts`; bible: "The Ember (redesign, M4j)", "In section").
 * Gunmetal in four tones laid in slabs: three armour belts run her whole length with trenches full of pipework between
 * them, thick plates are bolted on in steps, and what serves her (hatches, vents, blisters, lamps, small guns, patches,
 * soot) stands in clusters along the edges, with calm plate between. The rooms are seen through a hole in her flank with an
 * armoured lip; badges, name and number stand round it and are never cut by it. `half` leaves her as the yard did: frames
 * and spars where plate is still to come.
 *
 * Nothing in here knows whether a battle or the everyday view is asking. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  GREEN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  ORANGE,
  OUTLINE,
  RUST,
  TRANSPARENT,
  type Ramp,
} from '../palette';
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import {
  BELT,
  CITADEL,
  GUN,
  gunScale,
  hullShape,
  KEEL,
  type Bell,
  type HullShape,
} from './cutawayShape';
import { bare, cluster, onEdge, patch, scorch } from './fittings';
import { stencil, stencilWidth, undyingFlame } from './marks';
import { mount, outline } from './mount';
import { G, Plater, tone, Z } from './plater';

/** Clear space round the drawing, px. */
export const MARGIN = 10;
/** And aft of the bells, for their fire. */
const WAKE = 34;

export interface HullPaint {
  /** The block of rooms, the lift with it, px. */
  iw: number;
  ih: number;
  /** Half built. */
  half?: boolean;
  /** No hole: her plating is whole, the rooms behind it. */
  closed?: boolean;
}

export interface HullPicture {
  b: PixelBuffer;
  /** Where the rooms' corner lies in it. */
  x: number;
  y: number;
}

const R = Math.round;

export function pictureSize(s: HullShape): { w: number; h: number; x: number; y: number } {
  return {
    w: s.x1 - s.x0 + MARGIN * 2 + WAKE,
    h: s.y1 - s.y0 + MARGIN * 2,
    x: MARGIN + WAKE - s.x0,
    y: MARGIN - s.y0,
  };
}

/** The Dawnbreaker's mouth: just inside the end of its housing. */
export const dawnMuzzle = (s: HullShape): number => s.tip - R(12 * s.k);

export function paintHull(o: HullPaint): HullPicture {
  const steps = hullSteps(o);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** The painter's hands: everything in here is said in shares of her length and depth. */
class Yard {
  readonly u: (v: number) => number;
  constructor(
    readonly p: Plater,
    readonly s: HullShape,
    readonly far: boolean,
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

/** Her hull in steps, so that a loading screen can draw a frame between them. */
export function* hullSteps(o: HullPaint): Generator<void, HullPicture> {
  const s = hullShape(o.iw, o.ih);
  const { iw, ih, k, lip } = s;
  const half = o.half ?? false;
  const size = pictureSize(s);
  const p = new Plater(size.w, size.h, size.x, size.y);
  const y = new Yard(p, s, k > 2.1);
  const { u, X, Y } = y;
  // where plate is seen over, under and ahead of the rooms
  const e0 = o.closed ? X(0.178) : iw + lip + u(4);
  const roof = -lip - u(2);
  const floor = ih + lip + u(2);

  // --- aft and below: the bells, the keels ------------------------------------------------------------------------
  for (const b of s.bells) y.bell(b, u(36));
  keel(y);
  yield;

  // --- the body: dark, then trenches, then the belts from the lowest up ------------------------------------------------
  p.rect(X(0.1), Y(0.1), X(0.8) - X(0.1), Y(0.99) - Y(0.1), G(1), Z.plate);
  y.trench(X(0.13), Y(BELT.a1), X(0.8), Y(BELT.b0), 1);
  y.trench(X(0.13), Y(BELT.b1), X(0.82), Y(BELT.c0), 2);
  yield;
  y.slab([[0.13, 0.73], [0.9, 0.73], [0.93, 0.8], [0.93, 0.93], [0.9, 1], [0.16, 1], [0.13, 0.95]], 2, 5, 3); // prettier-ignore
  // the lower belt's own steps: a shelf along its foot, a cheek under the prow
  y.slab([[0.14, 0.91], [0.86, 0.91], [0.88, 0.955], [0.865, 1.005], [0.16, 1.005], [0.14, 0.97]], 2, 3, 0); // prettier-ignore
  y.skin(e0, Y(0.745), X(0.76), Y(0.9), 13, y.far ? 3 : 2, 58);
  yield;
  prow(y, half);
  yield;
  y.slab(
    [
      [0.13, 0.41],
      [0.79, 0.41],
      [0.79, 0.67],
      [0.13, 0.67],
    ],
    2,
    4,
    5,
  );
  y.skin(e0, Y(0.42), X(0.542), Y(0.66), 23, y.far ? 4 : 2, 34);
  // a shelf over the doors and one under them, with the rails the craft run out on
  y.box(X(0.542), Y(0.415), X(0.775), Y(0.446), 3, [0, 4, 4, 0], 3);
  y.box(X(0.542), Y(0.637), X(0.775), Y(0.664), 3, [0, 4, 4, 0], 3);
  s.doors.forEach((_, i) => y.door(i, half));
  // the step carries the number
  y.slab(
    [
      [0.7, 0.1],
      [0.87, 0.1],
      [0.905, 0.19],
      [0.905, 0.4],
      [0.72, 0.4],
    ],
    3,
    5,
    6,
  );
  y.slab(
    [
      [0.7, 0.33],
      [0.895, 0.33],
      [0.905, 0.35],
      [0.905, 0.4],
      [0.72, 0.4],
    ],
    2,
    3,
    2,
  );
  // the upper belt, over it all
  y.slab(
    [
      [0.13, -0.02],
      [0.74, -0.02],
      [0.785, 0.08],
      [0.785, 0.34],
      [0.13, 0.34],
    ],
    3,
    5,
    6,
  );
  y.skin(e0, Y(0.0), X(0.74), Y(0.3), 33, y.far ? 4 : 2, 50);
  // its lower edge is a second plate, let down over the trench
  y.slab(
    [
      [0.53, 0.29],
      [0.775, 0.29],
      [0.785, 0.31],
      [0.785, 0.35],
      [0.53, 0.35],
    ],
    3,
    3,
    3,
  );
  yield;

  engines(y);
  citadel(y, half);
  yield;
  plates(y, o.closed ?? false);
  yield;

  // --- the hole, then what is bolted on wherever plate is left free -----------------------------------------------------
  if (!o.closed) {
    over(y, roof, floor);
    window(y);
  }
  yield;
  close(y, e0);
  fit(y, e0);
  yield;
  if (half) unfinished(y);
  yield;

  // --- what stands on her ------------------------------------------------------------------------------------------------
  const gk = gunScale(k);
  const back = Y(-0.02);
  for (const g of s.guns) y.gun(g.x, back, gk);
  y.gun(X(0.7) + R(30 * k), back, gk);
  if (!half) y.gun(X(0.82) + R(24 * k), Y(0.1), gk * 0.94);
  y.gun(X(0.25), Y(KEEL.armour), gk * 0.7, true);
  y.gun(X(0.715), Y(KEEL.armour), gk * 0.7, true);
  // point defence: always the same small mount
  for (const f of [0.545, 0.575, 0.647, 0.73]) mount(p, X(f), back);
  mount(p, X(0.93), Y(0.33));
  for (const f of [0.03, 0.075]) mount(p, X(f), Y(-0.05));
  if (half) scaffold(y);
  yield;
  p.wear();
  yield;
  lights(y);
  outline(p);
  // the rooms' own box is left open
  if (!o.closed)
    for (let j = 0; j < ih; j++) {
      const i = p.at(0, j);
      p.b.px.fill(TRANSPARENT, i, i + iw);
    }
  return { b: p.b, x: size.x, y: size.y };
}

/** Under her: the keel's armour with its bays, and the cryo keel slung from it, the sleepers' lights in their rows. */
function keel(y: Yard): void {
  const { p, u, X, Y } = y;
  const [k0, k1, y0, y1] = [X(0.288), X(0.664), Y(KEEL.armour) - u(3), Y(KEEL.foot)];
  const rake = u(26);
  const deep = y1 - y0;
  p.slab(
    [
      [k0, y0],
      [k1, y0],
      [k1 - rake, y1],
      [k0 + R(rake * 0.6), y1],
    ],
    { tone: 2, c: u(3) },
  );
  // hoops round it, and between them the lights
  const n = 9;
  for (let i = 1; i < n; i++) {
    const x = k0 + R(((k1 - k0) * i) / n);
    y.box(x - u(3), y0, x + u(3), y1 - u(1), i % 2 ? 3 : 2, [0, 0, 0, 0], 2);
    if (i % 2) y.stencil(String(10 + i), x + u(6), y1 - u(4) - 5 * Math.max(1, u(1.2)), G(5), Math.max(1, u(1.2))); // prettier-ignore
  }
  const rows = Math.max(1, Math.floor((deep - u(14)) / u(6)));
  for (let r = 0; r < rows; r++)
    for (let x = k0 + rake; x < k1 - rake * 1.3; x += u(5)) {
      const h = hash(R((x - k0) / u(5)), r, 17);
      if (h < 0.36 || !bare(p, x, y0 + u(8) + r * u(6), 1, 1)) continue;
      p.rect(x, y0 + u(8) + r * u(6), u(1.4), u(1.4), tone(AMBER, h > 0.9 ? 2 : 1), Z.recess);
    }
  // the armour over it
  y.slab(
    [
      [0.175, 0.94],
      [0.76, 0.94],
      [0.735, 1.08],
      [0.2, 1.08],
    ],
    2,
    4,
    3,
  );
  y.skin(X(0.21), Y(1.005), X(0.49), Y(KEEL.armour) - u(3), 43, 1, 50);
  const b0 = X(0.5);
  const w = (X(0.632) - b0) / 5;
  const h = Y(1.06) - Y(1.012);
  for (let i = 0; i < 5; i++) {
    const x = R(b0 + w * i);
    const q = R(w * 0.78);
    y.box(x - u(2), Y(1.012) - u(2), x + q + u(2), Y(1.06) + u(2), 3, [1, 1, 1, 1], 0);
    p.rect(x, Y(1.012), q, h, tone(HULL, 0), Z.recess);
    p.rect(x + u(2), Y(1.06) - u(3), q - u(4), u(1), tone(HULL, 4), Z.recess);
    for (let v = x + u(4); v < x + q - u(4); v += u(6)) p.rect(v, Y(1.012) + u(1), u(2), Math.max(1, u(0.8)), tone(LAMP, 1), Z.recess); // prettier-ignore
  }
}

/** Two blocks behind one cowl, hardly taller than she is: coolers, primer, and the belt between them. */
function engines(y: Yard): void {
  const { p, X, Y } = y;
  y.slab([[0, 0.06], [0.014, -0.05], [0.1, -0.05], [0.135, 0.02], [0.17, 0.05], [0.17, 0.95], [0.135, 0.98], [0.1, 1.05], [0.014, 1.05], [0, 0.94]], 3, 6, 4); // prettier-ignore
  for (const [a, b, i] of [
    [-0.03, 0.44, 0],
    [0.56, 1.03, 1],
  ] as const)
    y.skin(X(0.114), Y(a + 0.02), X(0.166), Y(b - 0.02), 81 + i * 7, 5, 30);
  // stepped plates over each block, its cooler let into the upper one
  for (const [a, z, i] of [
    [0.0, 0.43, 0],
    [0.57, 1.0, 1],
  ] as const) {
    y.box(X(0.02), Y(a), X(0.107), Y(z), 3, i ? [4, 4, 14, 8] : [8, 14, 4, 4], 3);
    y.cooler(X(0.03), Y(a + 0.05), X(0.094), Y(z - 0.05));
    // the forward column: primer the yard never painted over
    const [y0, y1] = i ? [Y(0.65), Y(0.86)] : [Y(0.12), Y(0.36)];
    if (i) y.box(X(0.115), y0, X(0.152), y1, 2, [4, 0, 4, 0], 3, RUST);
    else y.arm(X(0.113), y0, X(0.155), y1, 1, 3, 0, RUST);
  }
  // the belt that ties them, with a run of pipe in it
  y.box(X(0), Y(0.452), X(0.17), Y(0.548), 3, [0, 0, 0, 0], 4);
  y.trench(X(0.03), Y(0.482), X(0.112), Y(0.518), 5);
  // the aft edge is a collar of its own; soot where the bells burn
  p.seam(X(0.014), Y(-0.04), X(0.014), Y(1.04));
  p.seam(X(0.11), Y(-0.04), X(0.11), Y(0.45));
  p.seam(X(0.11), Y(0.55), X(0.11), Y(1.03));
  for (const b of y.s.bells) scorch(p, X(0.012), b.y, R(b.r * 0.55), b.y | 0);
}

/** The prow under the step: the gun's own housing, a face for its slot, the lower cheek. */
function prow(y: Yard, half: boolean): void {
  const { p, u, X, Y, s } = y;
  // the lower cheek, a plate on the lower belt's end
  if (!half) y.arm(X(0.775), Y(0.81), X(0.905), Y(0.965), 1, 3, 0.4);
  // the housing
  y.slab([[0.76, 0.33], [0.965, 0.33], [1, 0.41], [1, 0.72], [0.975, 0.79], [0.8, 0.79], [0.76, 0.72]], 3, 7, 5); // prettier-ignore
  y.slab(
    [
      [0.8, 0.705],
      [0.955, 0.705],
      [0.985, 0.735],
      [0.973, 0.785],
      [0.803, 0.785],
    ],
    2,
    3,
    2,
  );
  y.slab([[0.8, 0.42], [0.86, 0.42], [0.87, 0.44], [0.87, 0.67], [0.86, 0.69], [0.8, 0.69]], 3, 4, 4); // prettier-ignore
  y.skin(X(0.803), Y(0.43), X(0.858), Y(0.68), 35, 3, 30);
  y.skin(X(0.8), Y(0.795), X(0.92), Y(0.81), 36, 1, 40);
  const { x0, x1, y0, y1 } = s.slot;
  // the slot: its far wall ribbed, a ledge along its foot
  p.rect(x0, y0, x1 - x0 + 3, y1 - y0, tone(HULL, 0), Z.recess);
  for (let x = x0 + u(9); x < x1 - 4; x += u(12)) {
    p.rect(x, y0, u(4), y1 - y0, tone(HULL, 2), Z.recess);
    p.rect(x, y0, 1, y1 - y0, tone(HULL, 4), Z.recess);
  }
  p.rect(x0, y0, x1 - x0, u(4), tone(HULL, 0), Z.recess);
  p.rect(x0, y1 - u(3), x1 - x0, u(3), G(2), Z.recess);
  p.rect(x0, y1 - u(3), x1 - x0, 1, G(5), Z.recess);
  // the barrel: hoops close together at the mouth
  const r = R(s.depth * 0.054);
  const muzzle = dawnMuzzle(s);
  const from = X(0.9);
  p.tube(from, muzzle, s.slot.y, r);
  for (let x = muzzle - u(3), i = 0; x > from + u(10); x -= u(i < 5 ? 11 : 26), i++) {
    const e = i === 0 ? u(4) : u(2.4);
    p.slab([[x - u(3), s.slot.y - r - e], [x + u(3), s.slot.y - r - e], [x + u(3), s.slot.y + r + e], [x - u(3), s.slot.y + r + e]], { tone: 3, c: 2 }); // prettier-ignore
  }
  // the coils' windows along it, where a battle lights them (emberHull.ts `dawnCharge`: the same px on every ship)
  for (let i = 0; i < 4; i++) p.rect(muzzle - 36 - i * 26, s.slot.y - 2, i ? 14 : 10, 4, OUTLINE, Z.recess); // prettier-ignore
  p.rect(muzzle, s.slot.y - r - 2, u(2), r * 2 + 5, G(1));
  p.rect(muzzle + 1, s.slot.y - R(r * 0.6), u(2), R(r * 1.2), OUTLINE);
  // the shroud it comes out of
  y.slab([[0.865, 0.44], [0.905, 0.47], [0.925, 0.505], [0.925, 0.615], [0.905, 0.65], [0.865, 0.68]], 2, 4, 4); // prettier-ignore
  y.slab([[0.872, 0.52], [0.905, 0.52], [0.912, 0.54], [0.912, 0.58], [0.905, 0.6], [0.872, 0.6]], 3, 3, 2); // prettier-ignore
  // the lips of the housing, thick and pale where it meets the light
  y.box(X(0.968), Y(0.405), X(0.999), y0 - 1, 4, [6, 0, 0, 0], 0);
  y.box(X(0.968), y1 + 1, X(0.999), Y(0.715), 4, [0, 0, 0, 6], 0);
  if (!half) y.box(X(0.918), Y(0.352), X(0.957), Y(0.425), 3, [4, 4, 4, 4], 2, RUST);
}

/** Three low decks set back from one another, built into her back; the uppermost is the bridge. */
function citadel(y: Yard, half: boolean): void {
  const { p, u, s, X, Y } = y;
  s.steps.forEach((d, i) => {
    const { a, b, y0, y1 } = d;
    const h = y0 - y1;
    p.slab([[a, y0 + (i ? 0 : 4)], [a, y1 + u(3)], [a + u(3), y1], [b - u(17), y1], [b, y0 + (i ? 0 : 4)]], { tone: 3, c: u(3), drop: u(2) }); // prettier-ignore
    // its forward face turns from the light
    p.slab([[b - u(24), y1 + 2], [b - u(18), y1 + 2], [b - 3, y0 - 1], [b - u(11), y0 - 1]], { tone: 2, c: 1, bare: true }); // prettier-ignore
    if (i === 2) {
      const [x0, x1, w] = [a + u(7), b - u(26), u(6)];
      p.rect(x0, y1 + u(4), x1 - x0, u(6) + 2, G(0), Z.recess);
      for (let x = x0 + 1; x < x1 - w + 2; x += w) {
        const dark = half && hash(x, 1, 3) > 0.45;
        p.rect(x, y1 + u(4) + 1, w - Math.max(1, u(1)), u(6), tone(LAMP, dark ? 0 : 2), Z.recess);
        p.rect(x, y1 + u(4) + 1 + u(3), w - Math.max(1, u(1)), u(3), tone(LAMP, dark ? 0 : 1), Z.recess); // prettier-ignore
      }
      return;
    }
    // plates on it, a slit of windows between them
    y.skin(a + u(4), y1 + u(3), b - u(26), y0 - u(2), 51 + i, 1, 46);
    y.ports(a + u(10), b - u(30), y1 + R(h * 0.42), 1, 5 + i, half ? 0.3 : 0.62);
  });
  for (const m of s.masts) {
    const w = Math.max(2, u(1));
    p.rect(m.x, m.y0, w, m.y1 - m.y0, G(4), Z.plate);
    p.rect(m.x - u(3), m.y0 + R((m.y1 - m.y0) * 0.3), u(6) + w, Math.max(1, u(0.8)), G(3), Z.plate);
  }
  // her foot on the back: a plinth a little longer than she is
  y.box(X(CITADEL.x0) - u(7), Y(-0.02) - u(2), X(CITADEL.x1) + u(5), Y(-0.02) + u(4), 3, [2, 3, 0, 0], 2); // prettier-ignore
}

/** The thick plates and what is painted on them: badge, name and number, all clear of the rooms. */
function plates(y: Yard, closed: boolean): void {
  const { u, X, Y } = y;
  // the name's plate: the badge, then the name, as large as goes in
  const [a0, a1, b0, b1] = [X(0.552), X(0.713), Y(0.03), Y(0.285)];
  y.arm(a0, b0, a1, b1, 1, 3, 0.55);
  const h = b1 - b0;
  const fl = R(h * 0.52);
  const name = 'EMBER IN THE DARK';
  const nx = a0 + R(h * 0.3) + fl + u(9);
  const m = Math.max(2, Math.min(R(h * 0.043), Math.floor((a1 - u(9) - nx) / stencilWidth(name))));
  y.flame(a0 + R(h * 0.24), b0 + R(h * 0.2), fl);
  y.stencil(name, nx, b0 + R(h * 0.24), tone(IVORY, 4), m);
  // the number on the step
  const [c0, c1, d0, d1] = [X(0.79), X(0.892), Y(0.135), Y(0.325)];
  y.arm(c0, d0, c1, d1, 1, 3, 0);
  const n = Math.max(3, Math.floor(Math.min(((c1 - c0) * 0.8) / 19, ((d1 - d0) * 0.5) / 5)));
  y.stencil('CV-77', R((c0 + c1 - stencilWidth('CV-77', n)) / 2) + u(1), R((d0 + d1) / 2 - n * 2.5), tone(IVORY, 5), n); // prettier-ignore
  // primer, and the lower belt's armour
  y.box(X(0.725), Y(0.09), X(0.756), Y(0.27), 3, [0, 5, 0, 5], 3, RUST);
  y.arm(X(0.565), Y(0.755), X(0.7), Y(0.895), -1, 3, 0.4);
  y.box(X(0.715), Y(0.76), X(0.745), Y(0.89), 2, [5, 0, 5, 0], 3, RUST);
  if (closed) {
    y.arm(X(0.185), Y(0.03), X(0.35), Y(0.29), 1, 3, 0.5);
    y.arm(X(0.22), Y(0.755), X(0.4), Y(0.895), -1, 3, 0.4);
    y.box(X(0.46), Y(0.76), X(0.5), Y(0.89), 2, [5, 0, 5, 0], 3, RUST);
  }
}

/** Over and under the rooms her armour is a narrow run: short stepped plates, the missile hatches, vents. */
function over(y: Yard, roof: number, floor: number): void {
  const { p, u, s, X, Y } = y;
  const { iw } = s;
  const top = Y(-0.02) + u(4);
  const h = roof - top;
  y.skin(X(0.172), top, iw + s.lip, roof, 61, 1, 58);
  y.skin(X(0.172), floor, iw + s.lip, Y(1) - u(4), 63, 1, 72);
  const { x, y: hy, w, h: hh } = s.hatches;
  // the upper run in three storeys: small plates under her back, a calm middle, a pipe trench over the lip
  const deep = h > 76;
  const mid = top + R(h * 0.36);
  const low = deep ? roof - R(h * 0.27) : roof - u(3);
  if (deep) y.trench(X(0.172), low, iw + s.lip, roof - 2, 9);
  for (let q = X(0.172) + 6, i = 0; q < iw + s.lip; i++) {
    const v = hash(i, 71, 7);
    const wide = u(26 + 40 * hash(i, 71, 5));
    const end = Math.min(q + wide, iw + s.lip);
    if (v < 0.58) y.warren(q, top + 3, end, v < 0.2 ? low - 4 : mid, 71 + i);
    else if (v < 0.8) y.box(q + 4, top + R(h * 0.12), end - 6, low - 7, v > 0.76 ? 2 : 3, [0, 5, 0, 5], 2, v > 0.76 ? RUST : undefined); // prettier-ignore
    q = end + u(3 + 22 * hash(i, 71, 9));
  }
  // under the rooms, the same turned over: close work along the lip, long plates below
  for (let q = X(0.176), i = 0; q < iw; i++) {
    const v = hash(i, 73, 7);
    const wide = u(30 + 60 * hash(i, 73, 5));
    if (v < 0.5) y.warren(q, floor + 3, q + wide, floor + R((Y(1) - floor) * (v < 0.16 ? 0.8 : 0.42)), 73 + i); // prettier-ignore
    else if (v < 0.86) y.box(q + 3, floor + u(3), q + wide, Y(0.99) - u(5), v > 0.8 ? 2 : 3, [5, 0, 5, 0], 2, v > 0.8 ? RUST : undefined); // prettier-ignore
    q += wide + u(4 + 30 * hash(i, 73, 9));
  }
  // the missiles' hatches, two rows
  y.box(x - u(3), hy - u(2), x + w + u(3), hy + hh, 2, [2, 2, 2, 2], 0);
  const cw = w / 6;
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 6; i++) {
      const [px, py, q, z] = [R(x + i * cw) + 1, hy + r * R(hh / 2), R(cw) - 3, R(hh / 2) - 3];
      p.rect(px, py, q, z, G(0), Z.recess);
      p.rect(px + 1, py + 1, q - 2, z - 2, G((i + r) % 5 === 3 ? 4 : 3), Z.recess);
      p.rect(px + 1, py + 1, q - 2, 1, G(5), Z.recess);
      p.rect(px + (q >> 1), py + (z >> 1), 2, 1, tone(ORANGE, 3), Z.recess);
    }
}

/**
 * The hole and its lip: thick plate in two steps, its corners cut, clamps standing over it at the ends of each deck,
 * then a narrow dark gap with the frames' ends in it before the rooms begin.
 */
function window(y: Yard): void {
  const { p, u, s } = y;
  const { iw, ih, lip } = s;
  const ring = (e: number, c: number): Pt[] => [
    [-e + c, -e],
    [iw + e - c, -e],
    [iw + e, -e + c],
    [iw + e, ih + e - c],
    [iw + e - c, ih + e],
    [-e + c, ih + e],
    [-e, ih + e - c],
    [-e, -e + c],
  ];
  p.slab(ring(lip, u(9)), { tone: 3, c: Math.max(2, u(2)), drop: u(3) });
  const inner = 11;
  p.slab(ring(inner + 4, 9), { tone: 2, c: 2 });
  p.fill(ring(inner, 8), (x, q) => p.put(x, q, tone(HULL, 0), Z.recess));
  // the frames' ends, a conduit, a line of old red
  const inside = (x: number, q: number, w: number, h: number, c: number): void => {
    for (let j = q; j < q + h; j++)
      for (let i = x; i < x + w; i++) {
        const at = p.at(i, j);
        if (p.zone[at] === Z.recess) p.b.px[at] = c;
      }
  };
  inside(-4, -7, iw + 8, 2, tone(HULL, 3));
  inside(-4, -5, iw + 8, 1, tone(HULL, 1));
  inside(-4, -3, iw + 8, 1, tone(ORANGE, 1));
  inside(-4, ih + 4, iw + 8, 2, tone(HULL, 2));
  for (let x = 14; x < iw; x += 44)
    for (const q of [-inner, ih + 1]) {
      inside(x, q, 6, inner - 1, tone(HULL, 2));
      inside(x, q, 1, inner - 1, tone(HULL, 4));
    }
  for (let q = 20; q < ih; q += 45)
    for (const x of [-inner, iw + 1]) {
      inside(x, q, inner - 1, 6, tone(HULL, 2));
      inside(x, q, inner - 1, 1, tone(HULL, 4));
    }
  // thicker plate over the lip, never evenly spaced, and a clamp at each deck's floor
  const c = u(4);
  const b = lip - inner - 3;
  for (let x = u(20), i = 0; x < iw - u(40); i++) {
    const w = u(26 + 44 * hash(i, 8, 61));
    const low = hash(i, 9, 61);
    if (low < 0.7) {
      p.slab([[x, -inner - 2], [x, -lip - u(2) + c], [x + c, -lip - u(2)], [x + w - c, -lip - u(2)], [x + w, -lip - u(2) + c], [x + w, -inner - 2]], { tone: 3, c: 2, drop: 2 }); // prettier-ignore
      for (let q = x + c + 4; q < x + w - c; q += u(8)) p.rect(q, -inner - R(b * 0.6), 2, 2, G(1), Z.recess); // prettier-ignore
    }
    if (low > 0.36) {
      const v = x + u(14);
      p.slab([[v, ih + inner + 2], [v + w, ih + inner + 2], [v + w, ih + lip + u(2) - c], [v + w - c, ih + lip + u(2)], [v + c, ih + lip + u(2)], [v, ih + lip + u(2) - c]], { tone: 3, c: 2, drop: 2 }); // prettier-ignore
    }
    x += w + u(14 + 70 * low);
  }
  for (let f = 158; f < ih; f += 180)
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -lip - u(2) : iw + inner + 2;
      const x1 = side < 0 ? -inner - 2 : iw + lip + u(2);
      p.slab([[x0, f - 19 + 4], [x0 + 4, f - 19], [x1 - 4, f - 19], [x1, f - 15], [x1, f + 15], [x1 - 4, f + 19], [x0 + 4, f + 19], [x0, f + 15]], { tone: 3, c: 2, drop: 2 }); // prettier-ignore
      p.rect((x0 + x1) / 2 - 3, f - 9, 6, 3, G(0), Z.recess);
      p.rect((x0 + x1) / 2 - 3, f + 6, 6, 3, G(0), Z.recess);
      p.rect((x0 + x1) / 2 - 1, f - 2, 3, 3, tone(AMBER, 2), Z.recess);
    }
}

/** What is bolted on: along edges and seams, wherever plate is left free for it. */
function fit(y: Yard, e0: number): void {
  const { p, u, X, Y, s } = y;
  const end = X(0.74);
  // over and under the rooms, at the size the rooms are seen at
  const top = Y(-0.02);
  const strip = -s.lip - u(3) - top - u(6);
  y.row(
    u(8),
    s.iw - 10,
    top + u(6) + R(strip * 0.32),
    46,
    44,
    Math.min(11, (strip * 0.5) / s.k),
    1,
  );
  const f0 = s.ih + s.lip + u(6);
  y.row(u(20), s.iw - 10, f0 + R((Y(1) - f0) * 0.24), 56, 52, 9, 2);
  // ahead: under the upper belt's edge, over and under each trench, along the shelf of the lowest
  y.row(e0 + u(6), end, Y(0.012), 30, 52, 9, 3);
  y.row(e0 + u(6), X(0.775), Y(0.305), 26, 60, 9, 4, true);
  y.row(X(0.563), X(0.705), Y(0.212), 12, 50, 10, 5);
  y.row(e0 + u(4), X(0.545), Y(0.46), 14, 40, 10, 6);
  y.row(e0 + u(4), X(0.545), Y(0.56), 14, 40, 10, 7);
  y.row(X(0.575), X(0.69), Y(0.8), 16, 60, 11, 8);
  y.row(e0 + u(4), X(0.565), Y(0.79), 14, 46, 11, 9);
  y.row(e0 + u(4), X(0.86), Y(0.925), 34, 70, 10, 10);
  // the prow
  y.row(X(0.8), X(0.86), Y(0.46), 10, 40, 10, 11);
  y.row(X(0.8), X(0.86), Y(0.6), 10, 40, 10, 12);
  y.row(X(0.8), X(0.955), Y(0.72), 18, 46, 9, 13);
  y.row(X(0.79), X(0.89), Y(0.85), 16, 60, 10, 14);
  y.row(X(0.79), X(0.89), Y(0.345), 22, 40, 8, 15);
  y.row(X(0.93), X(0.965), Y(0.665), 10, 30, 7, 16);
  y.row(X(0.76), X(0.785), Y(0.14), 10, 22, 9, 17);
  // the engines: what serves them
  for (const [a, i] of [
    [0.02, 0],
    [0.39, 1],
    [0.585, 2],
    [0.955, 3],
  ] as const)
    y.row(X(0.026), X(0.103), Y(a), 10, 52, 9, 18 + i);
  for (const [a, i] of [
    [0.05, 0],
    [0.4, 1],
    [0.58, 2],
    [0.62, 3],
    [0.89, 4],
    [0.93, 5],
  ] as const)
    y.row(X(0.115), X(0.168), Y(a), 10, 40, 9, 24 + i);
  y.row(X(0.118), X(0.165), Y(0.485), 10, 40, 10, 31);
  // lit ports, in the calm between
  y.ports(e0 + u(5), X(0.55), Y(0.105), 2, 1, 0.5);
  y.ports(X(0.545), X(0.778), Y(0.427), 1, 2, 0.55);
  y.ports(X(0.545), X(0.778), Y(0.648), 1, 3, 0.4);
  y.ports(X(0.8), X(0.9), Y(0.365), 1, 4, 0.5);
  y.ports(X(0.22), X(0.48), Y(1.018), 1, 6, 0.35);
  // replaced and burnt panels
  patch(p, X(0.765), Y(0.2), u(17), u(13), 3);
  patch(p, X(0.53), Y(0.12), u(20), u(13), 2);
  patch(p, X(0.12), Y(0.27), u(20), u(14), 5);
  patch(p, X(0.835), Y(0.75), u(24), u(8), 3);
  scorch(p, X(0.975), Y(0.375), u(8), 5);
  scorch(p, X(0.64), Y(0.97), u(9), 6);
  scorch(p, X(0.75), Y(0.31), u(7), 8);
  scorch(p, X(0.095), Y(1), u(10), 9);
  // rails, boxes and lamps on her back: what breaks the outline close to
  onEdge(p, X(0.02), X(0.1), Y(-0.05), 3);
  onEdge(p, u(8), X(CITADEL.x0) - u(10), top, 21);
  onEdge(p, X(CITADEL.x1) + u(9), s.iw, top, 23);
  onEdge(p, s.iw + u(20), end, top, 25);
  s.steps.forEach((d, i) => {
    const next = s.steps[i + 1];
    if (next) onEdge(p, next.b + 4, d.b - u(18), d.y1, 11 + i);
  });
}

/** Close work on the body itself: where belts end, beside the rooms, round the prow's joints, in the engines' columns. */
function close(y: Yard, e0: number): void {
  const { u, X, Y } = y;
  const free = (x0: number, y0: number, x1: number, y1: number, seed: number, cell = 15): void => {
    if (x1 - x0 > 12 && y.free(x0, y0, x1, y1)) y.warren(x0, y0, x1, y1, seed, cell);
  };
  // beside the rooms, belt by belt: what a crew at the last room sees
  free(e0 + 3, Y(0.02), X(0.549), Y(0.085), 101);
  free(e0 + 3, Y(0.2), X(0.541), Y(0.285), 102);
  free(e0 + 3, Y(0.425), X(0.541), Y(0.52), 103);
  free(e0 + 3, Y(0.585), X(0.541), Y(0.655), 104);
  free(e0 + 3, Y(0.75), X(0.56), Y(0.8), 105);
  free(e0 + 3, Y(0.86), X(0.548), Y(0.898), 106);
  // under her back, between the guns
  for (const [a, b, i] of [
    [0.56, 0.6, 0],
    [0.62, 0.635, 1],
    [0.655, 0.7, 2],
    [0.712, 0.735, 3],
  ] as const)
    free(X(a), Y(-0.005), X(b), Y(0.024), 110 + i, 11);
  // the ends of the belts and the step's foot
  free(X(0.724), Y(0.285), X(0.773), Y(0.288) + u(1), 115, 11);
  free(X(0.779), Y(0.45), X(0.79), Y(0.635), 116, 11);
  free(X(0.722), Y(0.905), X(0.76), Y(0.96), 117, 12);
  free(X(0.8), Y(0.344), X(0.89), Y(0.392), 118, 11);
  // the housing: over the shroud, under it
  free(X(0.803), Y(0.43), X(0.836), Y(0.5), 120, 12);
  free(X(0.82), Y(0.62), X(0.858), Y(0.683), 121, 12);
  free(X(0.91), Y(0.345), X(0.916), Y(0.42), 122, 10);
  free(X(0.86), Y(0.712), X(0.945), Y(0.758), 123, 11);
  // the engines: the joint of the two blocks, the column's foot and head
  free(X(0.022), Y(0.405), X(0.1), Y(0.446), 130, 12);
  free(X(0.022), Y(0.553), X(0.1), Y(0.58), 131, 12);
  free(X(0.114), Y(0.375), X(0.166), Y(0.442), 132, 12);
  free(X(0.114), Y(0.557), X(0.166), Y(0.64), 133, 12);
  free(X(0.114), Y(0.88), X(0.166), Y(0.955), 134, 12);
  free(X(0.114), Y(0.035), X(0.15), Y(0.105), 135, 12);
  free(X(0.12), Y(0.46), X(0.166), Y(0.54), 136, 12);
  // the keel's armour by the bays
  free(X(0.215), Y(1.022), X(0.285), Y(1.07), 140, 13);
  free(X(0.64), Y(1.015), X(0.72), Y(1.05), 141, 12);
}

/** Where the yard has not been yet. */
function unfinished(y: Yard): void {
  const { p, u, X, Y, s } = y;
  const at = (pts: readonly Pt[]): Pt[] => pts.map(([a, b]) => [X(a), Y(b)]);
  const bay = (pts: readonly Pt[], pitch: number, lean = 0, blind = false): void =>
    p.strip(at(pts), { pitch: u(pitch), lean, blind });
  // the step but for the plate with the number, the end of the lower belt, the housing's cheek
  bay([[0.785, 0.09], [0.875, 0.09], [0.906, 0.18], [0.906, 0.2], [0.897, 0.2], [0.878, 0.128], [0.787, 0.128]], 13, 0.3); // prettier-ignore
  bay(
    [
      [0.893, 0.2],
      [0.906, 0.2],
      [0.906, 0.4],
      [0.893, 0.4],
    ],
    12,
  );
  bay(
    [
      [0.77, 0.8],
      [0.932, 0.795],
      [0.932, 0.94],
      [0.9, 1.01],
      [0.77, 1.01],
    ],
    15,
    -0.3,
  );
  bay(
    [
      [0.93, 0.69],
      [0.99, 0.72],
      [0.976, 0.795],
      [0.93, 0.795],
    ],
    11,
  );
  // runs of the upper belt, down to the frames
  bay(
    [
      [0.722, -0.03],
      [0.745, -0.03],
      [0.79, 0.07],
      [0.79, 0.29],
      [0.722, 0.29],
    ],
    14,
    0.3,
  );
  bay(
    [
      [0.527, -0.03],
      [0.55, -0.03],
      [0.55, 0.28],
      [0.527, 0.28],
    ],
    12,
  );
  // over the rooms: two short bays of the back
  for (const [a, b] of [
    [0.183, 0.2],
    [0.436, 0.452],
  ] as const)
    p.strip([[X(a), Y(-0.03)], [X(b), Y(-0.03)], [X(b), -s.lip - u(3)], [X(a), -s.lip - u(3)]], { pitch: u(13), blind: true }); // prettier-ignore
  // the middle belt under the doors' shelf, a run of the lowest, the keel's middle
  bay(
    [
      [0.705, 0.75],
      [0.755, 0.75],
      [0.755, 0.9],
      [0.705, 0.9],
    ],
    14,
    0.2,
    true,
  );
  bay(
    [
      [0.37, 1.085],
      [0.46, 1.085],
      [0.46, 1.18],
      [0.37, 1.18],
    ],
    13,
  );
  bay(
    [
      [0.66, 0.99],
      [0.765, 0.99],
      [0.735, 1.09],
      [0.66, 1.09],
    ],
    13,
  );
  // the lower engine: its cowl is off
  bay(
    [
      [0.022, 0.6],
      [0.105, 0.6],
      [0.105, 0.76],
      [0.022, 0.76],
    ],
    14,
    0,
    true,
  );
  bay(
    [
      [0.014, 0.99],
      [0.12, 0.99],
      [0.102, 1.06],
      [0.014, 1.06],
    ],
    13,
  );
  // the bridge's forward half
  const d = s.steps[2]!;
  const m = d.a + R((d.b - d.a) * 0.56);
  p.strip([[m, d.y1 - 2], [d.b + 2, d.y1 - 2], [d.b + 2, d.y0 - 1], [m, d.y0 - 1]], { pitch: u(11), lean: -0.5 }); // prettier-ignore
  // fresh primer along the edges of what is on
  y.box(X(0.712), Y(0.01), X(0.722), Y(0.28), 3, [0, 0, 0, 0], 0, RUST);
  y.box(X(0.755), Y(0.755), X(0.769), Y(0.9), 3, [0, 0, 0, 0], 0, RUST);
}

/** The yard's poles and planks where the work goes on, with its lamps and tape. */
function scaffold(y: Yard): void {
  const { p, u, X, Y, s } = y;
  const w = Math.max(2, u(1));
  const pole = (x: number, y0: number, y1: number): void => {
    p.rect(x, y0, w, y1 - y0, tone(HAZARD, 1));
    p.rect(x + w, y0, 1, y1 - y0, tone(HAZARD, 0));
  };
  const plank = (x0: number, x1: number, q: number): void => {
    p.rect(x0, q, x1 - x0, w + 1, tone(OLIVE, 4));
    p.rect(x0, q + w + 1, x1 - x0, 1, tone(OLIVE, 1));
  };
  const run = (x0: number, x1: number): void => {
    const step = u(27);
    const up = R(Math.min(s.dorsal(x0), s.dorsal(x1))) - u(11);
    for (let x = x0; x < x1; x += step) {
      const z = Math.min(x + step, x1);
      pole(x, up - u(9), R(s.dorsal(x)));
      plank(x - 2, z + 2, up);
      p.line(x, up - u(8), z, up - u(8), tone(HAZARD, 1), Math.max(1, w - 1));
    }
    pole(x1, up - u(16), R(s.dorsal(x1)));
    p.rect(x1 - u(1), up - u(18), u(4), u(2), tone(LAMP, 3));
  };
  run(X(0.79), X(0.868));
  run(X(0.724), X(0.77));
  run(u(14), u(14) + u(54));
  // tape across the open slot
  const st = u(2);
  for (let x = s.slot.x0 + u(12); x < s.slot.x1; x++) {
    const v = (x - s.slot.x0) / (s.slot.x1 - s.slot.x0);
    const q = R(Y(0.49) + Math.sin(v * Math.PI) * u(4));
    const on = Math.floor(x / st) % 2;
    p.rect(x, q, 1, w, on ? tone(HAZARD, 2) : OUTLINE);
  }
}

function lights(y: Yard): void {
  const { p, u, X, Y, s } = y;
  const m = s.masts[0]!;
  const d = Math.max(3, u(1.6));
  p.rect(m.x - 1, m.y0 - 1, d, d, tone(ALERT, 2));
  p.rect(X(0.962), Y(0.33) - 1, d, d, tone(GREEN, 4));
  p.rect(X(0.018), Y(-0.05) - 1, d, d, tone(AMBER, 2));
  p.rect(X(0.018), Y(1.05) - d + 1, d, d, tone(AMBER, 2));
  p.rect(X(0.732), Y(-0.02) - 1, d, d, tone(AMBER, 2));
}
