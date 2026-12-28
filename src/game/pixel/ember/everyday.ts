/**
 * The Ember as the colony shows her every day: the hull round the rooms (hull.ts), her wounds as small pictures over the
 * plate, the gun and the wing's hangars before them, all of it cut into pieces no larger than they need be. What is only ever seen from far
 * off (the engines, the prow) is kept at half its size. DOM-free and deterministic; loaded with a dynamic import.
 */
import { PixelBuffer } from '../buffer';
import { EMBER, HULL, OUTLINE, PALETTE, RUST, TRANSPARENT, rgba } from '../palette';
import { tn } from '../shipbattle/sculpt';
import { holes, type Wound } from '../shipbattle/wounds';
import type { ForwardSectionId } from '../../../data/colony/shipGrid';
import { GUN_BOX, gunSteps, type GunState } from './dawnbreaker';
import { wingHangars, wrecks } from './forward';
import { hullSteps, type HullPicture } from './hull';
import { BATTLE_WOUNDS, type HullWound, type Rect } from './shipPlan';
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
const TILE = 384;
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
          const f = c[3] / 255;
          cr += c[0] * f;
          cg += c[1] * f;
          cb += c[2] * f;
          ca += f;
        }
      if (!ca) continue;
      px[o] = cr / ca;
      px[o + 1] = cg / ca;
      px[o + 2] = cb / ca;
      px[o + 3] = (255 * ca) / (step * step);
    }
  return { step, w, h, px };
}

/** Where a picture's px lie, and where the ship is seen close to. */
export interface Placed {
  b: PixelBuffer;
  /** Its corner, round the rooms' corner. */
  x: number;
  y: number;
}

/**
 * A picture cut up for the screen's memory: inside `near` it is kept as it is painted; what lies beyond is never seen close
 * to and is kept at half the size. Empty tiles are left out, the rest cut to what is painted.
 */
/** The widest piece of a picture, in its own px (even, so that a half-size piece meets the next). */
const PIECE = 640;
export function* cutUp({ b, x, y }: Placed, near: Rect): Generator<Piece, void> {
  const clamp = (v: number, hi: number): number => Math.max(0, Math.min(hi, v));
  const n0 = clamp(near.x - x, b.w);
  const n1 = clamp(near.x + near.w - x, b.w);
  const m0 = clamp(near.y - y, b.h);
  const m1 = clamp(near.y + near.h - y, b.h);
  const strips: readonly (readonly [number, number, number, number, 1 | 2])[] = [
    [n0, m0, n1, m1, 1],
    [0, 0, n0, b.h, 2],
    [n1, 0, b.w, b.h, 2],
    [n0, 0, n1, m0, 2],
    [n0, m1, n1, b.h, 2],
  ];
  // no piece wider than a phone takes: the Hangar's pictures are four cells long
  const narrow = strips.flatMap(([x0, y0, x1, y1, step]) =>
    Array.from({ length: Math.max(1, Math.ceil((x1 - x0) / PIECE)) }, (_, i) => {
      const from = x0 + i * PIECE;
      return [from, y0, Math.min(x1, from + PIECE), y1, step] as const;
    }),
  );
  for (const [x0, y0, x1, y1, step] of narrow) {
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
      if (a >= x1 || c >= y1) continue;
      for (const r of tight(b, a, c, Math.min(x1, a + pw), Math.min(y1, c + ph))) {
        if (step === 2) {
          // back onto the grid of two
          const [dx, dy] = [(r.x - a) % 2, (r.y - c) % 2];
          Object.assign(r, { x: r.x - dx, y: r.y - dy, w: r.w + dx, h: r.h + dy });
        }
        yield { x: r.x + x, y: r.y + y, ...develop(b, r, step) };
      }
    }
  }
}

/** A tile's painted parts: split where a run of empty rows or columns of some size goes through it, as the rooms' hole does. */
function tight(b: PixelBuffer, x0: number, y0: number, x1: number, y1: number, turn = 0): Rect[] {
  const r = painted(b, x0, y0, x1, y1);
  if (!r) return [];
  const GAP = 24;
  const flat = turn % 2 === 0;
  const [from, to] = flat ? [r.y, r.y + r.h] : [r.x, r.x + r.w];
  const empty = (q: number): boolean => {
    if (flat) {
      for (let k = q * b.w + r.x; k < q * b.w + r.x + r.w; k++) if (b.px[k]) return false;
    } else for (let v = r.y; v < r.y + r.h; v++) if (b.px[v * b.w + q]) return false;
    return true;
  };
  for (let q = from, n = 0; q < to; q++) {
    n = empty(q) ? n + 1 : 0;
    if (n < GAP) continue;
    let e = q + 1;
    while (e < to && empty(e)) e++;
    const cut = q + 1 - n;
    return flat
      ? [
          ...tight(b, r.x, r.y, r.x + r.w, cut, turn),
          ...tight(b, r.x, e, r.x + r.w, r.y + r.h, turn),
        ]
      : [
          ...tight(b, r.x, r.y, cut, r.y + r.h, turn),
          ...tight(b, e, r.y, r.x + r.w, r.y + r.h, turn),
        ];
  }
  return turn < 2 ? tight(b, r.x, r.y, r.x + r.w, r.y + r.h, turn + 1) : [r];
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

// --- by the pictures' names, for the worker ---------------------------------------------------------------------
/**
 * One picture of her, by its name: the hull as the yard left it or whole; the gun, so far mended; the wing's hangars before
 * the Fall; the wrecked hangars of a section.
 */
export type SheetId = 'hull.half' | 'hull.whole' | 'scars.half' | 'scars.whole' | `gun.${GunState}` | 'hangars' | `wreck.${ForwardSectionId}`; // prettier-ignore
export interface HullJob {
  sheets: readonly SheetId[];
  /** What is seen close to, round the rooms' corner. */
  near: Rect;
  /** The wounds to paint with the whole hull, each under its number. */
  wounds: readonly (HullWound & { i: number })[];
}
/** What comes back: a piece of a sheet, the picture of one wound, or one of the wing's boats (1 to 16), whole or burnt. */
export type HullPart = {
  sheet: SheetId;
  kind: 'piece' | 'wound' | 'boat';
  i: number;
  /** The picture is that of the sheet's piece with this number, which came before it; there are no px here. */
  same?: number;
} & Piece;

/** All of it in steps: a part now and then, null between. */
export function* paintJob(o: HullJob): Generator<HullPart | null, void> {
  // her wounds of a battle are cut from the hull they lie on: painted once when both are wanted
  let hull = null as { half: boolean; pic: HullPicture } | null;
  for (const sheet of o.sheets) {
    let i = 0;
    const cut = function* (pic: Placed): Generator<HullPart, void> {
      for (const p of cutUp(pic, o.near)) yield { sheet, kind: 'piece', i: i++, ...p };
    };
    if (sheet === 'hangars') {
      const kept: number[] = [];
      for (const c of wingHangars()) {
        if (c.boat)
          for (const p of cutUp(c, o.near)) yield { sheet, kind: 'boat', i: c.boat, ...p }; // prettier-ignore
        else if (c.again) {
          // the empty hangar is kept once, in halves no wider than a piece may be, and shown four times
          for (const side of [0, 1]) {
            const half = c.b.w / 2;
            const x = c.x + side * half;
            if (c.again === 'first') {
              kept[side] = i;
              yield { sheet, kind: 'piece', i: i++, x, y: c.y, ...develop(c.b, { x: side * half, y: 0, w: half, h: c.b.h }, 1) }; // prettier-ignore
            } else {
              yield { sheet, kind: 'piece', i: i++, same: kept[side]!, x, y: c.y, step: 1, w: half, h: c.b.h, px: new Uint8ClampedArray(0) }; // prettier-ignore
            }
          }
        } else yield* cut(c);
      }
    } else if (sheet.startsWith('wreck.')) {
      for (const c of wrecks(sheet.slice(6) as ForwardSectionId))
        if (c.boat)
          for (const p of cutUp(c, o.near)) yield { sheet, kind: 'boat', i: c.boat, ...p };
        else yield* cut(c);
    } else if (sheet.startsWith('gun.')) {
      const n = sheet.slice(4);
      const p = yield* steps(gunSteps(n === 'new' ? n : (Number(n) as GunState)));
      yield* cut({ b: p.b, x: GUN_BOX.x, y: GUN_BOX.y });
    } else {
      const half = sheet.endsWith('.half');
      if (hull?.half !== half) hull = { half, pic: yield* steps(hullSteps({ half })) };
      const { pic } = hull;
      if (sheet.startsWith('scars.')) {
        for (const [n, w] of BATTLE_WOUNDS.entries())
          yield { sheet, kind: 'wound', i: n, ...hullWound(pic, w, o.near) };
        continue;
      }
      yield* cut({ b: pic.b, x: -pic.x, y: -pic.y });
      if (sheet === 'hull.whole')
        for (const w of o.wounds) yield { sheet, kind: 'wound', i: w.i, ...hullWound(pic, w, o.near) }; // prettier-ignore
    }
  }
}
function* steps<T>(g: Generator<void, T>): Generator<null, T> {
  for (let r = g.next(); ; r = g.next()) {
    if (r.done) return r.value;
    yield null;
  }
}
