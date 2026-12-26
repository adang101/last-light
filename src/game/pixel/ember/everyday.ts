/**
 * The Ember as the colony shows her every day: the hull of `cutaway.ts` round the box of rooms, her wounds as small
 * pictures over the plate, and all of it cut into pieces no larger than they need be. What is only ever seen from far
 * off (the engines, the prow) is kept at half its size. DOM-free and deterministic; loaded with a dynamic import.
 */
import { PixelBuffer } from '../buffer';
import { EMBER, HULL, OUTLINE, PALETTE, RUST, TRANSPARENT, rgba } from '../palette';
import { tn } from '../shipbattle/sculpt';
import { holes, type Wound } from '../shipbattle/wounds';
import { hullSteps, type HullPaint, type HullPicture } from './cutaway';
import type { HullWound, Rect } from './cutawayShape';
import { PLATE } from './side';
import { hash } from '../tiles';

const R = Math.round;

/** A picture ready for a canvas: RGBA, each of its px standing for `step` art px each way. */
export interface Piece {
  /** Its corner, round the rooms' corner. */
  x: number;
  y: number;
  step: 1 | 2;
  w: number;
  h: number;
  px: Uint8ClampedArray<ArrayBuffer>;
}

/** A piece is at most this wide and high, in its own px: memory holds no more of the empty corners than that. */
const TILE = 512;
const LUT = PALETTE.map((_, i) => rgba(i));

function crop(from: PixelBuffer, x: number, y: number, w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let j = 0; j < h; j++) {
    const at = (y + j) * from.w + x;
    b.px.set(from.px.subarray(at, at + w), j * w);
  }
  return b;
}

/** The part of `b` that is painted, or null when nothing is. */
function painted(b: PixelBuffer, x0: number, y0: number, x1: number, y1: number): Rect | null {
  const row = (y: number): boolean => {
    for (let k = y * b.w + x0; k < y * b.w + x1; k++) if (b.px[k]) return true;
    return false;
  };
  while (y0 < y1 && !row(y0)) y0++;
  while (y1 > y0 && !row(y1 - 1)) y1--;
  if (y0 >= y1) return null;
  const col = (x: number): boolean => {
    for (let y = y0; y < y1; y++) if (b.px[y * b.w + x]) return true;
    return false;
  };
  while (!col(x0)) x0++;
  while (!col(x1 - 1)) x1--;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** That part in colour, each px the middle of `step` x `step` of the picture's. */
function develop(b: PixelBuffer, r: Rect, step: 1 | 2): Omit<Piece, 'x' | 'y'> {
  const w = Math.ceil(r.w / step);
  const h = Math.ceil(r.h / step);
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, o += 4) {
      let [cr, cg, cb, ca] = [0, 0, 0, 0];
      for (let j = 0; j < step; j++)
        for (let i = 0; i < step; i++) {
          const X = r.x + x * step + i;
          const Y = r.y + y * step + j;
          const q = X < b.w && Y < b.h ? (b.px[Y * b.w + X] as number) : TRANSPARENT;
          if (q === TRANSPARENT) continue;
          const c = LUT[q]!;
          cr += c[0];
          cg += c[1];
          cb += c[2];
          ca++;
        }
      if (!ca) continue;
      px[o] = cr / ca;
      px[o + 1] = cg / ca;
      px[o + 2] = cb / ca;
      px[o + 3] = (255 * ca) / (step * step);
    }
  return { step, w, h, px };
}

/**
 * The hull cut up round the box of rooms. Inside `near` (round the rooms' corner) it is kept as it is painted; what lies
 * beyond is never seen close to and is kept at half the size.
 */
export function* hullPieces(
  pic: HullPicture,
  iw: number,
  ih: number,
  near: Rect,
): Generator<Piece, void> {
  // prettier-ignore
  const { b } = pic;
  const clamp = (v: number, hi: number): number => Math.max(0, Math.min(hi, v));
  const n0 = clamp(pic.x + near.x, b.w);
  const n1 = clamp(pic.x + near.x + near.w, b.w);
  const m0 = clamp(pic.y + near.y, b.h);
  const m1 = clamp(pic.y + near.y + near.h, b.h);
  const [x, y, x2, y2] = [pic.x, pic.y, pic.x + iw, pic.y + ih];
  const strips: readonly (readonly [number, number, number, number, 1 | 2])[] = [
    [0, 0, n0, b.h, 2],
    [n1, 0, b.w, b.h, 2],
    [n0, 0, n1, m0, 2],
    [n0, m1, n1, b.h, 2],
    [n0, m0, n1, y, 1],
    [n0, y, x, y2, 1],
    [x2, y, n1, y2, 1],
    [n0, y2, n1, m1, 1],
  ];
  for (const [x0, y0, x1, y1, step] of strips) {
    if (x1 <= x0 || y1 <= y0) continue;
    const most = TILE * step;
    const nx = Math.ceil((x1 - x0) / most);
    const ny = Math.ceil((y1 - y0) / most);
    // even, so that the halved px of neighbours meet
    const pw = Math.ceil((x1 - x0) / nx / 2) * 2;
    const ph = Math.ceil((y1 - y0) / ny / 2) * 2;
    for (let i = 0; i < nx * ny; i++) {
      const a = x0 + (i % nx) * pw;
      const c = y0 + Math.floor(i / nx) * ph;
      const r = painted(b, a, c, Math.min(x1, a + pw), Math.min(y1, c + ph));
      if (!r) continue;
      if (step === 2) {
        // back onto the grid of two
        const [dx, dy] = [(r.x - a) % 2, (r.y - c) % 2];
        Object.assign(r, { x: r.x - dx, y: r.y - dy, w: r.w + dx, h: r.h + dy });
      }
      yield { x: r.x - pic.x, y: r.y - pic.y, ...develop(b, r, step) };
    }
  }
}

/**
 * A breach: the plate torn back in petals, the frames and a deck's edge inside, soot drawn aft from it. `r` is the hole's
 * half width.
 */
function breach(b: PixelBuffer, cx: number, cy: number, r: number): void {
  const seed = (cx * 7 + cy * 3) | 0;
  // the rim: tears of any length, none like the next, the whole of it drawn out along the ship
  const n = 13 + (seed % 5);
  const reach = Array.from({ length: n }, (_, i) => r * (0.46 + 0.62 * hash(i, seed, 3)));
  const wide = 1.15 + 0.4 * hash(1, seed, 9);
  const rim = (a: number): number => {
    const t = (((a / (Math.PI * 2)) % 1) + 1) * n;
    const i = Math.floor(t) % n;
    const f = t - Math.floor(t);
    return (reach[i] as number) * (1 - f) + (reach[(i + 1) % n] as number) * f;
  };
  const was = b.px.slice();
  const m = Math.ceil(r * 2.6);
  for (let y = -m; y <= m; y++)
    for (let x = -Math.ceil(r * 3.7); x <= m; x++) {
      const X = cx + x;
      const Y = cy + y;
      if (X < 0 || Y < 0 || X >= b.w || Y >= b.h) continue;
      const i = Y * b.w + X;
      const c = was[i] as number;
      if (c === TRANSPARENT) continue;
      const e = Math.hypot(x / wide, y * 1.1);
      const a = Math.atan2(y * 1.1, x / wide);
      const d = e - rim(a);
      const g = PLATE.indexOf(c);
      if (d < -3) {
        // inside: ribs, a deck, the dark behind them
        const rib = (((x + 400) % 13) + 13) % 13;
        const deck = (((y + 400) % 21) + 21) % 21;
        let q = 0;
        if (deck < 3) q = deck === 0 ? 4 : 2;
        else if (rib < 3) q = rib === 0 ? 3 : 1;
        // the upper left of the hole lies in its own shadow
        if (d > -3 - r * 0.24 && x + y * 1.4 < 0) q = 0;
        b.px[i] = tn(HULL, q);
        if (q > 1 && hash(X, Y, seed) < 0.05) b.px[i] = tn(EMBER, 1);
      } else if (d < -1) b.px[i] = OUTLINE;
      else if (d < 1.6) b.px[i] = tn(PLATE, x + y > 0 ? 5 : 3);
      else {
        // petals of plate bent out over the hull, then soot, longer aft of it
        const petal = Math.floor((((a / (Math.PI * 2)) % 1) + 1) * n) % n;
        const bent = hash(petal, seed, 5);
        const long = bent < 0.45 ? 2 : r * bent * 0.36;
        if (d < long) b.px[i] = tn(x + y > 0 ? PLATE : RUST, x + y > 0 ? 4 : 2);
        else if (d < long + 1.2) b.px[i] = tn(PLATE, 1);
        else if (g > 0) {
          const far = (d - long) / (r * (1.05 - (0.45 * x) / Math.max(1, Math.hypot(x, y))));
          const v = far + (hash(X >> 1, Y >> 1, seed) - 0.5) * 0.5;
          if (v < 0.45) b.px[i] = tn(PLATE, Math.max(0, g - 2));
          else if (v < 0.95) b.px[i] = tn(PLATE, Math.max(0, g - 1));
        }
      }
    }
}

/** One wound: only what it changes. */
export function hullWound(pic: HullPicture, w: HullWound, near?: Rect): Piece {
  const m = Math.ceil(w.r * 2.7) + 6;
  const aft = Math.ceil(w.r * 3.7) + 4;
  const x = Math.max(0, w.x + pic.x - aft);
  const y = Math.max(0, w.y + pic.y - m);
  const was = crop(pic.b, x, y, Math.min(pic.b.w - x, m + aft), Math.min(pic.b.h - y, m * 2));
  const now = new PixelBuffer(was.w, was.h);
  now.px.set(was.px);
  const cx = w.x + pic.x - x;
  const cy = w.y + pic.y - y;
  // what the same salvo did beside it, then the breach
  const small: Wound[] = [
    [cx + R(w.r * 1.7), cy - R(w.r * 0.9), Math.max(4, R(w.r * 0.2)), 1],
    [cx - R(w.r * 1.5), cy + R(w.r * 1.2), Math.max(3, R(w.r * 0.15)), 1],
  ];
  holes(now, small, 1, { shell: PLATE, inside: HULL });
  breach(now, cx, cy, w.r);
  for (let i = 0; i < now.px.length; i++) if (now.px[i] === was.px[i]) now.px[i] = TRANSPARENT;
  const r = painted(now, 0, 0, now.w, now.h) ?? { x: 0, y: 0, w: 1, h: 1 };
  const [px, py] = [x + r.x - pic.x, y + r.y - pic.y];
  const far = near && (px > near.x + near.w || px + r.w < near.x);
  return { x: px, y: py, ...develop(now, r, far ? 2 : 1) };
}

// --- by the picture's name, for the worker ----------------------------------------------------------------------
export interface HullJob extends HullPaint {
  /** What is seen close to, round the rooms' corner. */
  near: Rect;
  /** The wounds to paint, each under its number. */
  wounds: readonly (HullWound & { i: number })[];
}
/** What comes back: a piece of the hull, or the picture of one wound. */
export type HullPart = { kind: 'piece' | 'wound'; i: number } & Piece;

/** All of it in steps: a part now and then, null between. */
export function* paintJob(o: HullJob): Generator<HullPart | null, void> {
  const steps = hullSteps(o);
  let r = steps.next();
  while (!r.done) {
    yield null;
    r = steps.next();
  }
  const pic = r.value;
  let i = 0;
  for (const p of hullPieces(pic, o.iw, o.ih, o.near)) yield { kind: 'piece', i: i++, ...p };
  for (const w of o.wounds) yield { kind: 'wound', i: w.i, ...hullWound(pic, w, o.near) };
}
