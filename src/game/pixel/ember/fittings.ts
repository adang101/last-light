/**
 * What is bolted to the Ember's plate: trenches with pipes in them, stepped plates, hatches, vents, sensor blisters,
 * docking lights, patched and scorched panels. It is set in clusters along edges, seams and trenches with calm plate between
 * them, at one size whatever the ship's: a bigger ship has more of it, not larger. Every fitting goes only where bare
 * plate is free for it, so none runs over a stencil, a window or an edge. DOM-free and deterministic.
 */
import { AMBER, HAZARD, HULL, IVORY, ORANGE, OUTLINE, ROCK, RUST } from '../palette';
import { hash } from '../tiles';
import type { HullShape } from './cutawayShape';
import { G, tone, Z, type Plater } from './plater';

const R = Math.round;

/** Bare plate under all of it? */
function bare(p: Plater, x: number, y: number, w: number, h: number): boolean {
  for (let j = -2; j <= h + 2; j += 2)
    for (let i = -2; i <= w + 2; i += 2) {
      const at = p.at(R(x) + i, R(y) + j);
      if (at < 0 || p.zone[at] !== Z.plate) return false;
      const t = ROCK.indexOf(p.b.px[at] as number);
      if (t < 1 || t > 4) return false;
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
function run(p: Plater, x: number, y: number, w: number, h: number, seed: number): void {
  if (bare(p, x, y, w, h)) trench(p, x, y, w, h, seed);
}

/** A plate on a plate, bolted at the corners. */
function stepped(p: Plater, x: number, y: number, w: number, h: number, t = 3): void {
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
): void {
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

/** A panel that has been replaced: another tone, new bolts, sometimes a stripe of tape. */
function patch(p: Plater, x: number, y: number, w: number, h: number, seed: number): void {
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
function onEdge(p: Plater, x0: number, x1: number, y: number, seed: number): void {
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

/** All of it: called on finished plate, before what is missing or cut away is taken off. */
export function fittings(
  p: Plater,
  s: HullShape,
  k: number,
  decks: readonly { a: number; f: number; y0: number; y1: number }[],
): void {
  const u = (v: number): number => R(v * k);
  const { iw, gap } = s;
  const bow = s.tip - iw;
  const J = (f: number): number => iw + bow * f;
  const line = (
    a: readonly [number, number],
    b: readonly [number, number],
    n: number,
    f: (x: number, y: number, i: number) => void,
  ): void => {
    // prettier-ignore
    for (let i = 0; i < n; i++) {
      const v = n > 1 ? i / (n - 1) : 0.5;
      f(a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, i);
    }
  };

  // --- the engine block ---------------------------------------------------------------------------------------------
  const bl = s.block[0]![0];
  const bw = s.block[4]![0] - bl;
  const by = s.block[2]![1];
  const bh = s.block[6]![1] - by;
  const at = (f: number): number => bl + bw * f;
  const up = (f: number): number => by + bh * f;
  // feed lines from the belt to the bells, in the well between the collar and the radiators
  const well = R(bw * 0.05);
  if (well >= 8)
    for (const [a, z, i] of [
      [0.09, 0.45, 1],
      [0.56, 0.93, 2],
    ] as const)
      // prettier-ignore
      for (let y = up(a); y < up(z) - 40; y += 150)
        run(p, at(0.182), y, well, Math.min(132, up(z) - y), i + R(y / 150));
  // over and under the radiators: stepped plates and what serves them
  const row = Math.max(14, Math.min(24, bh * 0.026));
  if (bare(p, at(0.27), up(0.028), bw * 0.3, bh * 0.045)) stepped(p, at(0.27), up(0.028), bw * 0.3, bh * 0.045); // prettier-ignore
  cluster(p, at(0.25), up(0.128) - row - 3, bw * 0.48, row, 3, true);
  cluster(p, at(0.6), up(0.035), bw * 0.32, row, 5);
  cluster(p, at(0.25), up(0.458) - 1, bw * 0.46, Math.min(row, bh * 0.012), 7);
  cluster(p, at(0.25), up(0.866), bw * 0.46, row, 9);
  run(p, at(0.24), up(0.915), bw * 0.68, 14, 4);
  cluster(p, at(0.26), up(0.945), bw * 0.6, row, 12);
  // the belt: a trench along it, a row of lights
  run(p, at(0.2), up(0.505) - 6, bw * 0.5, 13, 5);
  cluster(p, at(0.74), up(0.505) - 9, bw * 0.22, 18, 15);
  cluster(p, at(0.05), up(0.505) - 8, bw * 0.12, 16, 16);
  // a second skin over the lower bank's aft half, and round the upper one's foot
  for (const [f, w, y, h] of [
    [0.27, 0.17, 0.6, 0.075],
    [0.5, 0.19, 0.33, 0.09],
  ] as const) {
    // prettier-ignore
    const [px, py, pw, ph] = [at(f), up(y), bw * w, bh * h];
    p.slab([[px, py], [px + pw - 8, py], [px + pw, py + 8], [px + pw, py + ph], [px + 8, py + ph], [px, py + ph - 8]], { tone: 3, c: 3, drop: 3 }); // prettier-ignore
    cluster(p, px + 8, py + ph / 2 - 9, pw - 16, 14, R(f * 100));
  }
  // the forward column between the primer plates, a cluster to each hundred px
  for (let y = up(0.375), i = 0; y < up(0.46); y += row + 7, i++)
    cluster(p, at(0.77), y, bw * 0.19, row, 20 + i);
  for (let y = up(0.61), i = 0; y < up(0.67); y += row + 7, i++)
    cluster(p, at(0.77), y, bw * 0.19, row, 30 + i);
  // the collar: ribs across it, its hatches, and soot where the bells burn
  for (let y = up(0.12), i = 0; y < up(0.88); y += 74, i++) {
    cluster(p, at(0.03), y, bw * 0.12, 18, 40 + i);
    if (i % 2) p.seam(at(0.02), y + 36, at(0.15), y + 36);
  }
  for (const b of s.bells) scorch(p, bl + bw * 0.06, b.y, R(b.r * 0.7), b.y | 0);
  onEdge(p, at(0.62), at(0.92), by, 3);

  // --- the tower: each deck has a catwalk on its shoulder, ducts aft and a trench along its foot ------------------------------
  decks.forEach((d, i) => {
    const h = d.y1 - d.y0;
    const next = decks[i + 1];
    if (next) onEdge(p, next.f + 6, d.f - u(4), d.y0, 11 + i);
    if (i < 3) run(p, d.a + u(i === 0 ? 14 : 58), d.y1 - 12, (d.f - d.a) * (i === 0 ? 0.55 : 0.4), 9, i); // prettier-ignore
    if (i === 3) run(p, d.a + u(14), d.y1 - 14, (d.f - d.a) * 0.6, 9, 3);
    if (i < 2) cluster(p, d.f - u(108) - i * 6, d.y0 + 5, u(74), Math.min(18, h * 0.34), 50 + i);
    if (i === 0) {
      cluster(p, d.a + u(16), d.y0 + 5, u(120), Math.min(18, h * 0.34), 55);
      patch(p, d.a + u(190), d.y0 + h * 0.1, u(52), h * 0.3, 3);
    }
    p.seam(d.a + (d.f - d.a) * 0.62, d.y0 + 3, d.a + (d.f - d.a) * 0.64, d.y1 - 2);
  });

  // --- the terraces -----------------------------------------------------------------------------------------------------
  const [T0, T1] = [s.terraces[0]!, s.terraces[1]!];
  onEdge(p, decks[0]!.f + 10, T0.x - 12, T0.y, 21);
  for (let x = u(70), i = 0; x < T0.x - 60; x += 230, i++) {
    run(p, x, T0.y + u(26), 120, 11, 60 + i);
    cluster(p, x + 128, T0.y + 6, 84, Math.min(18, u(15)), 64 + i);
  }
  for (let x = T1.x + u(40), i = 0; x < J(0.02); x += 190, i++) cluster(p, x, s.dorsal(x) + 5, 90, 13, 80 + i); // prettier-ignore

  // --- the bow --------------------------------------------------------------------------------------------------------
  // the seams of the upper jaw: a cluster either side of each, high up; a long trench along the jaw's lower edge
  const steps = Math.max(1, R(bow / 900));
  for (const [f, i] of [
    [0.5, 1],
    [0.64, 2],
    [0.78, 3],
    [0.88, 4],
  ] as const) {
    // prettier-ignore
    const x = J(f);
    const y = s.dorsal(x) + u(12);
    cluster(p, x + 6, y + 12, 58 + 20 * steps, 15, 90 + i);
    if (i < 3) patch(p, x - u(70), s.dorsal(x - u(70)) + u(22), u(44), u(20), i);
  }
  const jaw = gap.y0 - u(14) - 11;
  for (let x = J(0.41), i = 0; x < J(0.55) - 60; x += 150, i++) run(p, x, jaw - u(3), Math.min(128, J(0.55) - x), 11, 70 + i); // prettier-ignore
  for (let x = J(0.76), i = 0; x < J(0.9) - 30; x += 118, i++) cluster(p, x, jaw - 6, 96, 13, 74 + i); // prettier-ignore
  // the cheek
  const cx = J(0.205);
  const tall = gap.y0 - s.dorsal(cx) - u(150);
  for (let i = 0; i < Math.max(1, R(tall / 90)); i++) cluster(p, cx, gap.y0 - u(24) - i * 90, bow * 0.12, 18, 100 + i, true); // prettier-ignore
  line([J(0.3), s.dorsal(J(0.3)) + u(62)], [J(0.42), gap.y0 - u(70)], 2 + steps, (x, y, i) =>
    cluster(p, x, y, 70, 16, 110 + i),
  );
  // the lower jaw and the flank under the throat
  for (const [f, w, i] of [
    [0.45, 110, 1],
    [0.6, 80, 2],
    [0.74, 80, 3],
    [0.84, 60, 4],
  ] as const)
    // prettier-ignore
    cluster(p, J(f), gap.y1 + 8, w, 13, 120 + i);
  for (let x = J(0.42), i = 0; x < J(0.62) - 100; x += 170, i++) run(p, x, s.belly(x + 130) - u(16), 126, 10, 77 + i); // prettier-ignore
  const deep = s.belly(J(0.2)) - gap.y1 - u(90);
  for (let i = 0; i < Math.max(1, R(deep / 80)); i++) cluster(p, J(0.15) + i * 14, gap.y1 + u(88) + i * 80, bow * 0.13, 18, 130 + i); // prettier-ignore
  scorch(p, J(0.93), gap.y0 - u(9), u(9), 5);
  scorch(p, J(0.88), gap.y1 + u(12), u(8), 6);

  // --- the keel's upper edge and the gallery -------------------------------------------------------------------------------
  const [k0, k1, ky] = [s.keel[0]![0], s.keel[1]![0], s.keel[0]![1]];
  for (let x = k0 + 18, i = 0; x < k1 - 130; x += 210, i++) cluster(p, x, ky + 6, 92, 12, 140 + i);
}
