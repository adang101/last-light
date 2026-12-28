/**
 * A Kindling, the Ember's frigate (bible: The Kindlings): long, low and angular, with a crew of 300. A blocky engine
 * block aft with a side pod and a small bridge well back, a narrow waist, a bow split into two long prows side by side, the
 * near one lower in the picture than the far one, and a long gun slung under the keel. The Ember's own grays, an orange band and her
 * number. Side on from a little above, bow to the right. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { G, Plater, tone, Z } from '../ember/plater';
import { stencil, stencilWidth } from '../ember/marks';
import { ACCENT, HULL, IVORY, LAMP, ORANGE, OUTLINE, ROCK, RUST, SCREEN, STAR, TRANSPARENT, rgba } from '../palette'; // prettier-ignore
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';

/** Whole, opened up for the refit, as the fight left her, or under way (her drives lit, one beat or the other). */
export type FrigateState = 'whole' | 'repair' | 'burnt' | 'fly0' | 'fly1';

/** Her plan is drawn 350 long; this is what a px of it becomes. */
const SX = 1.72;
const SY = 1.32;
const X = (x: number): number => Math.round(x * SX);
const Y = (y: number): number => Math.round(y * SY);
const OX = 46;
const OY = 24;
/** Her picture: its size, the px of her middle and of her keel in it, and where her number is painted. */
export const FRIGATE = {
  w: 632,
  h: 156,
  ax: OX + X(164),
  ay: OY + Y(97),
  /** From her bells to her bow, and from her keel to the top of her bridge. */
  long: X(338) + 17,
  high: Y(97) - Y(4),
  no: { x: OX + X(12) - 2, y: OY + Y(40) - 2, k: 5 },
} as const;

/** Four corners cut off: nw, ne, se, sw. */
type Cut = readonly [number, number, number, number];

/** The hands that build small craft: plates, wells, windows, guns. In the plan's px, which `sx` and `sy` make the picture's. */
export class Wright {
  constructor(
    readonly p: Plater,
    /** Is there power and a crew in her? */
    readonly live: boolean,
    readonly sx = SX,
    readonly sy = SY,
  ) {}
  readonly x = (v: number): number => Math.round(v * this.sx);
  readonly y = (v: number): number => Math.round(v * this.sy);

  slab(pts: readonly Pt[], t: number, c = 3, drop = 3): void {
    this.p.slab(
      pts.map(([a, b]): Pt => [this.x(a), this.y(b)]),
      { tone: t, c, drop },
    );
  }
  box(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    t: number,
    cut: Cut = [0, 0, 0, 0],
    c = 3,
    drop = 3,
  ): void {
    // prettier-ignore
    const [a, b, d, e] = cut;
    this.slab([[x0 + a, y0], [x1 - b, y0], [x1, y0 + b], [x1, y1 - d], [x1 - d, y1], [x0 + e, y1], [x0, y1 - e], [x0, y0 + a]], t, c, drop); // prettier-ignore
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    const [a, b] = [this.x(x), this.y(y)];
    this.p.rect(a, b, Math.max(1, this.x(x + w) - a), Math.max(1, this.y(y + h) - b), c, Z.recess);
  }
  /** Pipes lying in a dark cut, clamps and boxes over them. */
  trench(x0: number, y0: number, x1: number, y1: number, seed = 1): void {
    const { p } = this;
    const [a, b, w, h] = [this.x(x0), this.y(y0), this.x(x1) - this.x(x0), this.y(y1) - this.y(y0)];
    const line = (y: number, c: number): void => p.rect(a, b + y, w, 1, c, Z.recess);
    p.rect(a, b, w, h, G(0), Z.recess);
    const red = seed % 2 ? RUST : HULL;
    if (h > 3) {
      line(2, tone(red, 4));
      line(3, tone(red, 2));
    }
    if (h > 7) {
      line(5, tone(HULL, 5));
      line(6, tone(HULL, 3));
    }
    line(h - 1, G(4));
    for (let x = a + 5, i = 0; x < a + w - 8; i++) {
      if (hash(i, seed, 3) < 0.6) {
        p.rect(x, b + 1, 3, h - 2, G(2), Z.recess);
        p.rect(x, b + 1, 1, h - 2, G(4), Z.recess);
      } else {
        p.rect(x, b, 8, h - 1, G(3), Z.recess);
        p.rect(x, b, 8, 1, G(5), Z.recess);
      }
      x += 10 + Math.round(hash(i, seed, 5) * 18);
    }
  }
  /** Decks of small windows, some dark. */
  ports(x0: number, x1: number, y0: number, rows: number, seed: number): void {
    const { p } = this;
    for (let r = 0; r < rows; r++)
      for (let x = this.x(x0); x < this.x(x1); x += 6) {
        const y = this.y(y0) + r * 6;
        const at = p.at(x, y);
        const v = hash(x, r, seed);
        if (at < 0 || p.zone[at] !== Z.plate || v < 0.2) continue;
        p.rect(x, y, 3, 2, this.live && v > 0.42 ? tone(LAMP, v > 0.8 ? 2 : 1) : tone(HULL, 1));
      }
  }
  hatch(x: number, y: number): void {
    const { p } = this;
    const [a, b] = [this.x(x), this.y(y)];
    p.rect(a, b, 9, 10, G(1), Z.recess);
    p.rect(a + 1, b + 1, 7, 8, G(4), Z.recess);
    p.rect(a + 1, b + 1, 7, 1, G(5), Z.recess);
    p.rect(a + 6, b + 5, 1, 2, tone(ORANGE, 3), Z.recess);
  }
  /** A low turret with two barrels, standing on its deck. */
  gun(x: number, y: number): void {
    const { p } = this;
    const [a, b] = [this.x(x), this.y(y)];
    p.rect(a + 7, b - 8, 21, 2, G(5));
    p.rect(a + 7, b - 5, 21, 2, G(3));
    p.slab([[a - 10, b], [a - 7, b - 9], [a + 4, b - 11], [a + 12, b - 5], [a + 12, b]], { tone: 3, c: 2 }); // prettier-ignore
  }
  mast(x: number, y: number, h: number, bars: number): void {
    const { p } = this;
    const [a, b] = [this.x(x), this.y(y)];
    p.rect(a, b - h, 2, h, G(4));
    for (let i = 0; i < bars; i++) p.rect(a - 3, b - h + 3 + i * 5, 8, 1, G(3));
    p.rect(a, b - h, 2, 1, this.live ? tone(ORANGE, 4) : G(2));
  }
  /** The joints of her plates, some a shade off, some with slats in them. */
  seams(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    seed: number,
    pw: number,
    ph: number,
  ): void {
    // prettier-ignore
    const { p } = this;
    const [a, b, e, f] = [this.x(x0), this.y(y0), this.x(x1), this.y(y1)];
    for (let y = b + ph; y < f; y += ph) p.seam(a, y, e, y);
    for (let y = b, r = 0; y < f; y += ph, r++) {
      const foot = Math.min(f, y + ph);
      for (
        let x = a + Math.round(hash(r, seed, 1) * pw);
        x < e;
        x += Math.round(pw * (0.6 + hash(x, r, seed) * 0.9))
      ) {
        // prettier-ignore
        p.seam(x, y, x, foot);
        p.seam(x + 1, y + 1, x + 1, foot - 1, 1);
        const v = hash(x, r, seed + 4);
        if (v < 0.25)
          for (let j = y + 1; j < foot; j++) for (let i = x + 2; i < x + pw * 0.6; i++) p.shade(i, j, -1); // prettier-ignore
        else if (v > 0.82 && ph > 10 && x + 20 < e) p.vent(x + 5, y + 3, 14, 7);
      }
    }
  }
  /** An engine's bell facing aft, `r` px; `hot` 1 or 2 is the beat of its fire. */
  bell(x: number, y: number, r: number, hot: number, len = 17): void {
    const { p } = this;
    const [a, b] = [this.x(x), this.y(y)];
    for (let i = 0; i < len; i++) {
      const e = Math.round(r * (1 - (0.36 * i) / len)) + (i < 2 ? 1 : 0);
      for (let j = -e; j <= e; j++) {
        const q = (j + e) / (2 * e);
        const t = q < 0.1 ? 3 : q < 0.3 ? 5 : q < 0.55 ? 3 : q < 0.85 ? 2 : 1;
        p.put(a + i, b + j, G(t - (i % 5 === 4 ? 1 : 0)));
      }
    }
    for (let j = 2 - r; j <= r - 2; j++) {
      p.put(a, b + j, hot ? tone(STAR, 2) : tone(HULL, 1));
      const long = hot ? (hot > 1 ? 27 : 23) * (1 - Math.abs(j) / r) + 3 : 0;
      for (let q = 1; q < long; q++)
        p.put(a - q, b + j, q < 7 ? tone(IVORY, 5) : tone(ACCENT, q < 14 ? 4 : 3));
    }
  }
  /** A long gun lying forward: hoops down its length, a muzzle brake. */
  barrel(x0: number, x1: number, y: number, r: number): void {
    const { p } = this;
    const [a, e, b] = [this.x(x0), this.x(x1), this.y(y)];
    p.tube(a, e, b, r);
    for (let x = a + 10; x < e - 24; x += 17) {
      p.rect(x, b - r - 1, 6, 2 * r + 3, G(3));
      p.rect(x, b - r - 1, 6, 1, G(5));
      p.rect(x + 5, b - r, 1, 2 * r + 1, G(1));
    }
    p.rect(e - 19, b - r - 2, 19, 2 * r + 5, G(3));
    p.rect(e - 19, b - r - 2, 19, 1, G(5));
    p.rect(e - 19, b + r + 2, 19, 1, G(1));
    for (const q of [15, 10, 5]) p.rect(e - q, b - r, 2, 2 * r + 1, G(0));
  }
  /** Orange over the plate, its light and shade kept. */
  band(pts: readonly Pt[], worn = false): void {
    const { p } = this;
    p.fill(
      pts.map(([a, b]): Pt => [this.x(a), this.y(b)]),
      (x, y) => {
        const at = p.at(x, y);
        if (at < 0 || p.zone[at] !== Z.plate) return;
        const t = ROCK.indexOf(p.b.px[at] as number);
        p.b.px[at] = tone(worn ? RUST : ORANGE, t >= 5 ? 4 : t >= 3 ? 3 : t === 2 ? 2 : 1);
      },
    );
  }
}

/** One dark px round a craft. */
export function rimmed(b: PixelBuffer): PixelBuffer {
  const { w, h, px } = b;
  const was = px.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (was[i]) continue;
      if ((x && was[i - 1]) || (x < w - 1 && was[i + 1]) || (y && was[i - w]) || (y < h - 1 && was[i + w])) px[i] = OUTLINE; // prettier-ignore
    }
  return b;
}
/** Plates taken off, picture px: ribs, stringers and pipes behind them, new sheets in primer at one end. */
export function opened(b: PixelBuffer, x0: number, y0: number, w: number, h: number): void {
  const fresh = Math.round(w * 0.27);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      if (b.get(x, y) === TRANSPARENT) continue;
      const [i, j] = [x - x0, y - y0];
      let c = tone(HULL, i % 13 > 9 ? 1 : 0);
      if (!i || !j) c = OUTLINE;
      else if (i >= w - fresh) c = tone(RUST, j % 11 === 0 || i === w - fresh ? 2 : 4);
      else if (i % 13 < 3) c = G(i % 13 ? 3 : 5);
      else if (j % 9 === 0) c = tone(HULL, 5);
      else if (j % 9 === 5 && i % 13 > 6) c = tone(RUST, 3);
      b.set(x, y, c);
    }
}

function hull(h: Wright, hot: number): void {
  h.bell(-10, 40, 12, hot);
  h.bell(-10, 62, 12, hot);
  // the far pod
  h.box(8, 16, 64, 34, 2, [5, 10, 0, 0]);
  // the far prow
  h.slab([[140, 30], [152, 24], [304, 26], [328, 31], [338, 36], [338, 43], [326, 46], [140, 46]], 4, 3, 0); // prettier-ignore
  h.slab(
    [
      [140, 34],
      [312, 35],
      [336, 38],
      [336, 43],
      [325, 47],
      [140, 47],
    ],
    2,
    2,
    0,
  );
  h.seams(144, 35, 296, 46, 8, 44, 15);
  h.ports(160, 290, 38, 1, 9);
  for (const x of [196, 236, 276]) h.gun(x, x < 200 ? 25 : 26);
  // the gap between the prows, the braces across it
  h.rect(150, 45, 152, 12, G(0));
  h.rect(150, 45, 152, 1, G(1));
  for (const x of [176, 208, 240, 272]) {
    h.rect(x, 44, 5, 12, G(2));
    h.rect(x, 44, 1, 12, G(4));
  }
  // the waist
  h.box(66, 36, 170, 80, 3);
  h.slab([[66, 36], [84, 30], [170, 30], [170, 42], [66, 42]], 4, 3, 2); // prettier-ignore
  h.trench(70, 56, 166, 65, 1);
  h.seams(70, 43, 160, 55, 5, 28, 16);
  h.seams(70, 66, 160, 79, 6, 30, 17);
  // the gun under the keel, and its carriage
  h.barrel(130, 332, 89, 5);
  h.slab([[92, 78], [190, 78], [182, 92], [170, 97], [112, 97], [100, 90]], 3); // prettier-ignore
  h.trench(116, 88, 168, 93, 2);
  h.box(214, 78, 230, 94, 2);
  h.box(256, 78, 270, 94, 2);
  // the near prow: its deck, its flank
  h.slab([[152, 58], [166, 50], [294, 52], [316, 57], [326, 63], [326, 74], [312, 84], [168, 84], [152, 76]], 4, 3, 4); // prettier-ignore
  h.slab([[152, 60], [308, 61], [323, 65], [323, 74], [311, 84], [168, 84], [152, 76]], 3, 3, 0); // prettier-ignore
  h.seams(158, 62, 282, 83, 7, 44, 14);
  h.box(178, 60, 236, 74, 4, [5, 0, 7, 0], 3, 4);
  h.box(246, 64, 278, 80, 3, [0, 6, 6, 0], 3, 4);
  h.ports(184, 230, 63, 2, 3);
  h.trench(160, 77, 240, 82, 1);
  h.ports(250, 272, 67, 3, 4);
  for (const x of [204, 256]) h.gun(x, 52);
  h.rect(315, 68, 11, 4, G(0));
  // the bay in her belly
  h.rect(120, 80, 36, 7, G(0));
  h.rect(121, 85, 34, 1.4, h.live ? tone(LAMP, 2) : G(1));
  for (let x = 126; x < 154; x += 7) h.rect(x, 80, 1.6, 7, G(3));
  // the engine block, and the pod that stands off its flank
  h.box(0, 28, 84, 88, 3, [10, 14, 16, 9], 4, 5);
  h.slab([[10, 28], [70, 28], [84, 42], [84, 45], [68, 38], [2, 38]], 4, 3, 2); // prettier-ignore
  h.seams(5, 40, 78, 58, 3, 34, 12);
  h.trench(4, 58, 84, 63, 1);
  h.box(6, 62, 74, 94, 4, [6, 12, 10, 6], 4, 5);
  h.bell(-9, 78, 13, hot);
  h.p.vent(h.x(12), h.y(68), 27, 25);
  h.box(34, 67, 62, 74, 3);
  h.ports(34, 64, 78, 3, 5);
  // the bridge
  h.slab(
    [
      [22, 29],
      [28, 15],
      [70, 15],
      [90, 29],
    ],
    3,
    3,
    4,
  );
  h.ports(32, 74, 18, 2, 6);
  h.slab(
    [
      [36, 15],
      [39, 4],
      [62, 4],
      [72, 10],
      [72, 15],
    ],
    4,
    3,
    3,
  );
  h.rect(55, 7, 14, 2, h.live ? tone(SCREEN, 3) : tone(HULL, 0));
  h.mast(43, 4, 18, 3);
  h.mast(51, 4, 10, 1);
  h.gun(12, 28);
  // what stands on the waist
  h.box(100, 24, 140, 34, 3, [4, 6, 0, 0]);
  h.gun(116, 24);
  h.hatch(144, 45);
  h.hatch(150, 67);
  h.band([[290, 46], [299, 46], [293, 88], [284, 88]]); // prettier-ignore
  h.band([[302, 22], [309, 22], [306, 48], [299, 48]]); // prettier-ignore
}

/** Her number, white on her engine block; its corner is `FRIGATE.no`. */
export function frigateNumber(n: number, faded = false): PixelBuffer {
  const { k } = FRIGATE.no;
  const s = String(n).padStart(2, '0');
  const b = new PixelBuffer(stencilWidth('00', k) + 4, 5 * k + 4);
  // a dark edge under the figures, so that they are read on any plate
  for (const [x, y] of [[1, 2], [3, 2], [2, 1], [2, 3], [3, 3]] as const) stencil(b, s, x, y, G(1), k); // prettier-ignore
  stencil(b, s, 2, 2, tone(IVORY, faded ? 2 : 5), k);
  return b;
}

/** She without her number: the same for all sixteen. */
export function bareFrigate(state: FrigateState): PixelBuffer {
  const p = new Plater(FRIGATE.w, FRIGATE.h, OX, OY);
  const hot = state === 'fly0' ? 1 : state === 'fly1' ? 2 : 0;
  hull(new Wright(p, state !== 'repair' && state !== 'burnt'), hot);
  p.wear();
  const { b } = p;
  if (state === 'repair')
    for (const [x, y, w, h] of [[96, 42, 46, 14], [186, 61, 60, 16], [30, 67, 34, 18]] as const)
      opened(b, OX + X(x), OY + Y(y), X(w), Y(h)); // prettier-ignore
  if (state === 'burnt') burn(b);
  return rimmed(b);
}
function burn(b: PixelBuffer): void {
  const holes = [[116, 56, 26], [214, 68, 24], [50, 80, 20], [262, 40, 13]] as const; // prettier-ignore
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const i = y * b.w + x;
      const c = b.px[i] as number;
      if (c === TRANSPARENT) continue;
      const [u, v] = [x - OX, y - OY];
      let d = 9;
      for (const [cx, cy, r] of holes)
        d = Math.min(d, (Math.hypot(u - X(cx), (v - Y(cy)) * 1.15) + 9 * hash(u >> 2, v >> 2, 4)) / r); // prettier-ignore
      const t = ROCK.indexOf(c);
      if (d < 1) b.px[i] = u % 13 < 3 ? tone(HULL, 4) : v % 10 < 2 ? tone(HULL, 3) : OUTLINE;
      else if (d < 1.12) b.px[i] = G(u + v < 330 ? 0 : 5);
      else if (t > 0)
        b.px[i] = G(Math.max(0, t - (d < 1.7 || hash(u >> 3, v >> 2, 4) < 0.3 ? 2 : 1))); // prettier-ignore
      else if (ORANGE.includes(c)) b.px[i] = tone(RUST, 3);
      // the masts are gone, and the tips of her prows
      if (v < Y(4) + 6 * hash(u >> 1, 1, 3) || u > X(306) + 20 * hash(v >> 2, 2, 8)) b.px[i] = TRANSPARENT; // prettier-ignore
    }
}

const kept = new Map<string, PixelBuffer>();
/** Kindling `n` in a state, her number on her. */
export function frigate(n: number, state: FrigateState): PixelBuffer {
  const bare = kept.get(state) ?? bareFrigate(state);
  kept.set(state, bare);
  const b = new PixelBuffer(bare.w, bare.h);
  b.px.set(bare.px);
  b.blit(frigateNumber(n, state === 'burnt'), FRIGATE.no.x, FRIGATE.no.y);
  return b;
}

/**
 * Her picture `w` px wide, for icons, cards and maps: each px takes that one of the colours under it which is nearest to
 * their mean, so she keeps to the palette, and a dark line is put round her again.
 */
export function smallFrigate(w: number, state: FrigateState = 'whole', plume = false): PixelBuffer {
  const from = kept.get(state) ?? bareFrigate(state);
  kept.set(state, from);
  // without her drives' light and the empty edges, but where that is wanted
  const [x0, x1, y0, y1] = [plume ? 0 : OX - 18, OX + X(338) + 2, 8, FRIGATE.ay + 3];
  const k = (x1 - x0) / w;
  const h = Math.max(3, Math.round((y1 - y0) / k));
  const b = new PixelBuffer(w + 2, h + 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const seen = new Map<number, number>();
      let n = 0;
      const mean = [0, 0, 0];
      let all = 0;
      for (let v = Math.floor(y0 + y * k); v < y0 + (y + 1) * k; v++)
        for (let u = Math.floor(x0 + x * k); u < x0 + (x + 1) * k; u++) {
          all++;
          const c = from.get(u, v);
          if (c === TRANSPARENT) continue;
          n++;
          const q = rgba(c);
          for (let i = 0; i < 3; i++) mean[i]! += q[i]!;
          seen.set(c, (seen.get(c) ?? 0) + 1);
        }
      if (n < all * 0.45) continue;
      let best = 0;
      let near = Infinity;
      for (const c of seen.keys()) {
        const q = rgba(c);
        const d = Math.hypot(...mean.map((m, i) => m / n - q[i]!));
        if (d < near) [best, near] = [c, d];
      }
      b.set(x + 1, y + 1, best);
    }
  return rimmed(b);
}
