/**
 * What is bolted to the Ember's plate: trenches with pipes in them, stepped plates, hatches, vents, sensor blisters,
 * docking lights, patched and scorched panels. It is set in clusters along edges, seams and trenches with calm plate between
 * them, at one size whatever the ship's: a bigger ship has more of it, not larger. Every fitting goes only where bare
 * plate is free for it, so none runs over a stencil, a window or an edge. DOM-free and deterministic.
 */
import { AMBER, HAZARD, HULL, IVORY, ORANGE, OUTLINE, ROCK, RUST } from '../palette';
import { hash } from '../tiles';
import { G, Plater, tone, Z } from './plater';

const R = Math.round;

/** Bare plate under all of it? */
export function bare(p: Plater, x: number, y: number, w: number, h: number): boolean {
  // one plate, not the edge of two: seams and a joint's shade pass, a bevel, a drop shadow or an outline does not
  let lo = 9;
  let hi = 0;
  for (let j = -2; j <= h + 2; j += 2)
    for (let i = -2; i <= w + 2; i++) {
      const at = p.at(R(x) + i, R(y) + j);
      if (at < 0 || p.zone[at] !== Z.plate) return false;
      const t = ROCK.indexOf(p.b.px[at] as number);
      if (t < 1 || t > 4) return false;
      if (t < lo) lo = t;
      if (t > hi) hi = t;
      if (hi - lo > 1) return false;
    }
  return true;
}

/** A trench cut into the plate, with pipes and their brackets lying in it. */
export function trench(p: Plater, x: number, y: number, w: number, h: number, seed = 0): void {
  const flat = w >= h;
  const [len, deep] = flat ? [w, h] : [h, w];
  const put = (a: number, d: number, c: number): void =>
    flat ? p.put(R(x) + a, R(y) + d, c, Z.recess) : p.put(R(x) + d, R(y) + a, c, Z.recess);
  // pipes: a thick one and thin ones beside it, a gap of dark between
  const lay: number[] = [];
  lay[0] = 0;
  let d = 2;
  for (let i = 0; d < deep - 2; i++) {
    const r = i === (seed & 1) ? 4 : 2;
    for (let q = 0; q < r && d < deep - 1; q++, d++)
      lay[d] = r === 4 ? [4, 5, 3, 2][q]! : [4, 2][q]!;
    d++;
  }
  const rust = 1 + (seed % 3);
  for (let a = 0; a < len; a++) {
    const clamp = (a + seed * 7) % 38;
    const cut = a < 3 ? 3 - a : a > len - 4 ? a - len + 4 : 0;
    for (let q = 0; q < deep; q++) {
      if (q < cut || q >= deep - cut) continue;
      const t = lay[q];
      let c = q === 0 ? OUTLINE : tone(HULL, 0);
      if (t) c = q >> 1 === rust && seed % 2 ? tone(RUST, t - 1) : tone(HULL, t);
      if (clamp < 4 && q > 0) c = tone(HULL, clamp === 0 ? 5 : clamp < 3 ? 3 : 1);
      if (q === deep - 1) c = G(5);
      put(a, q, c);
    }
  }
}
/** Lay a trench only as far as there is plate for it. */
export function run(p: Plater, x: number, y: number, w: number, h: number, seed: number): void {
  if (bare(p, x, y, w, h)) trench(p, x, y, w, h, seed);
}

/** A plate on a plate, bolted at the corners. */
export function stepped(p: Plater, x: number, y: number, w: number, h: number, t = 3): void {
  const c = Math.min(6, h >> 2);
  const cut = (d: number): [number, number][] => [
    [x + d, y + d],
    [x + w - d - c, y + d],
    [x + w - d, y + d + c],
    [x + w - d, y + h - d],
    [x + d + c, y + h - d],
    [x + d, y + h - d - c],
  ];
  p.slab(cut(0), { tone: t, c: 2, drop: 2 });
  if (w > 34 && h > 26) p.slab(cut(6), { tone: t, c: 2 });
  for (const [i, j] of [[3, 3], [w - c - 4, 3], [w - 4, h - 4], [c + 3, h - 4]] as const) p.rect(x + i, y + j, 1, 1, G(1), Z.recess); // prettier-ignore
}

type Fit = (p: Plater, x: number, y: number, h: number, seed: number) => void;
/** The lamp is the last of them. */
const LAMP = 6;
/** Each with its width, for a strip `h` high. */
const FITS: readonly (readonly [number, Fit])[] = [
  // a hatch with its hinges, handle and frame
  [22, (p, x, y, h) => {
    p.box(x, y, 22, h, 2);
    p.rect(x + 3, y + 3, 16, h - 6, G(0), Z.recess);
    p.rect(x + 4, y + 4, 14, h - 8, G(3), Z.recess);
    p.rect(x + 4, y + 4, 14, 1, G(5), Z.recess);
    p.rect(x + 14, y + (h >> 1), 3, 1, tone(ORANGE, 3), Z.recess);
    p.rect(x + 1, y + 5, 2, 2, G(5), Z.recess);
    p.rect(x + 1, y + h - 7, 2, 2, G(5), Z.recess);
  }],
  // slats
  [28, (p, x, y, h) => p.vent(R(x), R(y), 28, h)],
  // two boxes joined by a cable
  [30, (p, x, y, h) => {
    p.box(x, y, 12, h, 3);
    p.box(x + 18, y + 4, 12, h - 4, 2);
    p.rect(x + 12, y + (h >> 1), 6, 2, tone(HULL, 1), Z.recess);
    p.rect(x + 3, y + 4, 5, 2, G(1), Z.recess);
    p.rect(x + 21, y + 8, 2, 2, tone(AMBER, 1), Z.recess);
  }],
  // a sensor blister
  [18, (p, x, y, h) => {
    const r = Math.min(8, h >> 1);
    const cy = R(y) + (h >> 1);
    const cx = R(x) + 9;
    for (let j = -r - 1; j <= r + 1; j++)
      for (let i = -r - 1; i <= r + 1; i++) {
        const d = Math.hypot(i, j);
        if (d > r + 1) continue;
        const v = (i + j) / r;
        p.put(cx + i, cy + j, d > r ? OUTLINE : v < -0.75 ? G(5) : v < -0.1 ? G(4) : v < 0.7 ? G(3) : G(1), Z.recess); // prettier-ignore
      }
  }],
  // rungs
  [10, (p, x, y, h) => {
    for (let j = 1; j < h; j += 4) {
      p.rect(x + 1, y + j, 8, 1, G(5), Z.recess);
      p.rect(x + 1, y + j + 1, 8, 1, G(1), Z.recess);
    }
  }],
  // a rack of bottles
  [24, (p, x, y, h) => {
    p.rect(x, y, 24, h, G(0), Z.recess);
    for (let i = 0; i < 4; i++) {
      p.rect(x + 1 + i * 6, y + 2, 1, h - 4, G(5), Z.recess);
      p.rect(x + 2 + i * 6, y + 1, 2, h - 2, i === 2 ? tone(RUST, 3) : G(3), Z.recess);
      p.rect(x + 4 + i * 6, y + 2, 1, h - 4, G(1), Z.recess);
    }
  }],
  // a lamp in a bezel, for boats coming alongside
  [8, (p, x, y, h) => {
    p.rect(x, y + (h >> 1) - 4, 8, 8, G(0), Z.recess);
    p.rect(x + 2, y + (h >> 1) - 2, 4, 4, tone(AMBER, 2), Z.recess);
    p.rect(x + 2, y + (h >> 1) - 2, 2, 1, tone(IVORY, 5), Z.recess);
  }],
]; // prettier-ignore

/**
 * A row of fittings from x on, as many as go into `w`: a bay sunk a step into the plate, the fittings of different heights
 * standing on its foot. Where the plate ends sooner the bay is shorter.
 */
export function cluster(
  p: Plater,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  up = false,
  /** Drawn at twice its size, for the parts of a deep ship that are only seen from far off. */
  big = false,
): void {
  if (big) return void twice(p, x, y, w, h, (q) => cluster(q, 0, 0, w / 2, h / 2, seed, up));
  const list: { at: number; w: number; h: number; fit: Fit }[] = [];
  let at = 5;
  let was = -1;
  for (let i = 0; i < 40; i++) {
    let n = Math.floor(hash(i, seed, 131) * FITS.length);
    // one lamp to a bay, and never the same thing twice running
    if (n === was || (n === LAMP && (i === 0 || list.some((q) => q.w === FITS[LAMP]![0])))) n = (n + 1) % LAMP; // prettier-ignore
    was = n;
    const [fw, fit] = FITS[n]!;
    if (at + fw + 5 > w) break;
    list.push({ at, w: fw, h: R(h * (hash(i, seed, 137) < 0.55 ? 1 : 0.68)), fit });
    at += fw + (hash(i, seed, 139) < 0.3 ? 7 : 3);
  }
  const top = up ? y - 4 : y;
  while (list.length > 0) {
    const last = list[list.length - 1]!;
    const wide = last.at + last.w + 5;
    if (bare(p, x, top, wide, h + 6)) {
      const t = ROCK.indexOf(p.get(R(x + wide / 2), R(top + h / 2)));
      const c = 5;
      p.slab([[x, top + c], [x + c, top], [x + wide - c, top], [x + wide, top + c], [x + wide, top + h + 6], [x, top + h + 6]], { tone: Math.max(1, t - 1), c: 1 }); // prettier-ignore
      // the wall over it throws its shadow in, the foot catches the light
      for (let i = c; i < wide - c; i++) p.shade(R(x) + i, R(top) + 1, -1);
      p.rect(x + 1, top + h + 6, wide - 2, 1, G(Math.min(5, t + 1)), Z.recess);
      list.forEach((q, i) => q.fit(p, R(x + q.at), R(top + 3 + h - q.h), q.h, seed + i));
      return;
    }
    list.pop();
  }
}

/** Paint something in half the size and lay it on the plate with every px doubled. */
function twice(
  p: Plater,
  x: number,
  y: number,
  w: number,
  h: number,
  f: (q: Plater) => void,
): void {
  const m = 8;
  const q = new Plater(Math.ceil(w / 2) + m * 2, Math.ceil(h / 2) + m * 2 + 8, m, m);
  const [X, Y] = [R(x), R(y)];
  for (let j = -m; j < q.h - m; j++)
    for (let i = -m; i < q.w - m; i++) {
      const at = p.at(X + i * 2, Y + j * 2);
      if (at >= 0) q.put(i, j, p.b.px[at] as number, p.zone[at]);
    }
  const was = q.b.px.slice();
  f(q);
  for (let i = 0; i < was.length; i++) {
    if (was[i] === q.b.px[i]) continue;
    const [a, b] = [X + ((i % q.w) - m) * 2, Y + (Math.floor(i / q.w) - m) * 2];
    p.rect(a, b, 2, 2, q.b.px[i] as number, q.zone[i]);
  }
}

/** A panel that has been replaced: another tone, new bolts, sometimes a stripe of tape. */
export function patch(p: Plater, x: number, y: number, w: number, h: number, seed: number): void {
  if (!bare(p, x, y, w, h)) return;
  const t = ROCK.indexOf(p.get(R(x + w / 2), R(y + h / 2)));
  p.slab([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { tone: t + (seed % 2 ? 1 : -1) || 1, c: 1 }); // prettier-ignore
  for (let i = 4; i < w - 2; i += 9)
    for (const j of [2, h - 3]) p.rect(x + i, y + j, 1, 1, G(0), Z.recess);
  if (seed % 3 === 0)
    for (let i = 0; i < w - 4; i++)
      p.rect(x + 2 + i, y + h - 7, 1, 3, (i >> 2) % 2 ? tone(HAZARD, 2) : OUTLINE, Z.recess);
}

/** Burnt plate: a ragged patch a tone down, streaked aft. */
export function scorch(p: Plater, x: number, y: number, r: number, seed: number): void {
  for (let j = -r; j <= r; j++) {
    const reach = Math.sqrt(1 - (j / (r + 1)) ** 2) * r;
    const a = reach * (1.1 + 1.6 * hash((j + 999) >> 1, seed, 141));
    const b = reach * (0.6 + 0.5 * hash((j + 999) >> 1, seed, 143));
    for (let i = -R(a); i <= b; i++) {
      p.shade(R(x) + i, R(y) + j, -1);
      if (i > -a * 0.35 && i < b * 0.6 && Math.abs(j) < r * 0.5) p.shade(R(x) + i, R(y) + j, -1);
    }
  }
}

/** Rails, boxes and lamps standing on a level edge from x0 to x1: what breaks the ship's outline close to. */
export function onEdge(p: Plater, x0: number, x1: number, y: number, seed: number): void {
  for (let x = x0, i = 0; x < x1 - 24; i++) {
    const h = hash(i, seed, 151);
    if (h < 0.42) {
      const w = 34 + R(h * 60);
      const end = Math.min(x + w, x1);
      for (let q = x; q <= end; q += 11) p.rect(q, y - 8, 1, 8, G(3));
      p.rect(x, y - 8, end - x, 1, G(4));
      x += w + 8;
    } else if (h < 0.62) {
      p.box(x, y - 7, 18, 9, 3);
      p.box(x + 5, y - 12, 9, 6, 2);
      x += 26;
    } else if (h < 0.76) {
      p.rect(x, y - 17, 2, 17, G(4));
      p.rect(x - 2, y - 13, 6, 1, G(3));
      p.rect(x, y - 18, 2, 2, tone(AMBER, 2));
      x += 14;
    } else x += 50 + R(h * 50);
  }
}
