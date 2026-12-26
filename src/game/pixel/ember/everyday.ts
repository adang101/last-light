/**
 * The Ember as the colony shows her every day: the hull of `cutaway.ts` round the cutaway's box of rooms, the wrecked bays of
 * her sealed decks painted into the hole in her belly, her wounds as small pictures over the plate, and all of it cut
 * into pieces no larger than they need be. DOM-free and deterministic; loaded with a dynamic import.
 */
import { PixelBuffer } from '../buffer';
import { EMBER, HULL, OUTLINE, RUST, TRANSPARENT } from '../palette';
import { rockCell, slab } from '../ship/cells';
import { tn } from '../shipbattle/sculpt';
import { holes, type Wound } from '../shipbattle/wounds';
import { hullSteps, type HullPaint, type HullPicture } from './cutaway';
import { hullShape, type HullWound } from './cutawayShape';
import { PLATE } from './side';
import { hash } from '../tiles';

const R = Math.round;

const CELL = { w: 176, h: 136, pitch: 180, x0: 112 } as const;

export interface EverydayPaint extends HullPaint {
  /** The look of a sealed cell (art.ts `rockVariant`). */
  variant: (layer: number, col: number) => number;
}

/** Her hull in steps, the sealed decks behind the hole in her belly. */
export function* everydayHull(o: EverydayPaint): Generator<void, HullPicture> {
  const pic = yield* hullSteps(o);
  const s = hullShape(o.iw, o.ih, o.sealed);
  if (s.wreck) {
    yield;
    const rock = new Map<number, PixelBuffer>();
    const beam = slab();
    const xs = s.wreck.map((p) => p[0]);
    const ys = s.wreck.map((p) => p[1]);
    const [x0, x1] = [Math.min(...xs) - 2, Math.max(...xs) + 2];
    for (let y = Math.min(...ys) - 2; y <= Math.max(...ys) + 2; y++) {
      const layer = Math.floor(y / CELL.pitch);
      const dy = y - layer * CELL.pitch;
      for (let x = x0; x <= x1; x++) {
        const i = (y + pic.y) * pic.b.w + x + pic.x;
        if (pic.b.px[i] !== TRANSPARENT || !inside(s.wreck, x, y)) continue;
        const col = Math.floor((x - CELL.x0) / CELL.w);
        const dx = x - CELL.x0 - col * CELL.w;
        if (dy >= CELL.h) pic.b.px[i] = beam.get(dx, dy - CELL.h);
        else {
          const v = o.variant(layer, col);
          let c = rock.get(v);
          if (!c) rock.set(v, (c = rockCell(v)));
          pic.b.px[i] = c.get(dx, dy);
        }
      }
    }
  }
  return pic;
}

function inside(poly: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]!;
    const [bx, by] = poly[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax + 1.5) on = !on;
  }
  return on;
}

export interface Piece {
  /** Its corner, round the rooms' corner. */
  x: number;
  y: number;
  b: PixelBuffer;
}

/** A piece is at most this wide and high: a phone's memory holds no more of the empty corners than that. */
const TILE = 512;

function crop(from: PixelBuffer, x: number, y: number, w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let j = 0; j < h; j++) {
    const at = (y + j) * from.w + x;
    b.px.set(from.px.subarray(at, at + w), j * w);
  }
  return b;
}

/** The hull cut up round the box of rooms (`live` high), each piece trimmed to what is painted on it. */
export function* hullPieces(pic: HullPicture, iw: number, live: number): Generator<Piece, void> {
  const { b } = pic;
  const strips = [
    { x: 0, y: 0, w: b.w, h: pic.y },
    { x: 0, y: pic.y, w: pic.x, h: live },
    { x: pic.x + iw, y: pic.y, w: b.w - pic.x - iw, h: live },
    { x: 0, y: pic.y + live, w: b.w, h: b.h - pic.y - live },
  ];
  for (const s of strips) {
    const nx = Math.ceil(s.w / TILE);
    const ny = Math.ceil(s.h / TILE);
    const pw = Math.ceil(s.w / nx);
    const ph = Math.ceil(s.h / ny);
    for (let i = 0; i < nx * ny; i++) {
      let x0 = s.x + (i % nx) * pw;
      let y0 = s.y + Math.floor(i / nx) * ph;
      let x1 = Math.min(s.x + s.w, x0 + pw);
      let y1 = Math.min(s.y + s.h, y0 + ph);
      const row = (y: number): boolean => {
        for (let k = y * b.w + x0; k < y * b.w + x1; k++) if (b.px[k]) return true;
        return false;
      };
      while (y0 < y1 && !row(y0)) y0++;
      while (y1 > y0 && !row(y1 - 1)) y1--;
      if (y0 >= y1) continue;
      const col = (x: number): boolean => {
        for (let y = y0; y < y1; y++) if (b.px[y * b.w + x]) return true;
        return false;
      };
      while (!col(x0)) x0++;
      while (!col(x1 - 1)) x1--;
      yield { x: x0 - pic.x, y: y0 - pic.y, b: crop(b, x0, y0, x1 - x0, y1 - y0) };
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
export function hullWound(pic: HullPicture, w: HullWound): Piece {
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
  return { x: x - pic.x, y: y - pic.y, b: now };
}

// --- by the picture's name, for the worker ----------------------------------------------------------------------
export interface HullJob {
  iw: number;
  ih: number;
  live: number;
  sealed: number;
  half: boolean;
  guns: readonly { x: number }[];
  doors: readonly { x: number }[];
  /** The looks of the sealed cells, ten to a deck, from deck 0. */
  cells: readonly number[];
  wounds: readonly HullWound[];
}
/** What comes back: a piece of the hull, or the picture of one wound. */
export type HullPart = { kind: 'piece' | 'wound'; i: number } & Piece;

/** All of it in steps: a part now and then, null between. */
export function* paintJob(o: HullJob): Generator<HullPart | null, void> {
  const steps = everydayHull({ ...o, variant: (l, c) => o.cells[l * 10 + c] ?? 0 });
  let r = steps.next();
  while (!r.done) {
    yield null;
    r = steps.next();
  }
  const pic = r.value;
  let i = 0;
  for (const p of hullPieces(pic, o.iw, o.live)) yield { kind: 'piece', i: i++, ...p };
  for (const [n, w] of o.wounds.entries()) yield { kind: 'wound', i: n, ...hullWound(pic, w) };
}
