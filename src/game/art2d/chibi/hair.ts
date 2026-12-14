/**
 * Hair, hats and head accessories of a human figure, in head-local space (see face.ts).
 *
 * Hair is sculpted in the Fallout Shelter manner: one solid, smooth mass with a clear silhouette that sits
 * up off the skull (a pompadour or swept top rising above the forehead, fuller at the back of the head),
 * a crisp hairline with sideburns down in front of the ears, a few curved strand lines showing which way
 * it is combed, and, for longer styles, a swept fringe lock over the forehead and a rounded mass falling
 * behind the head. The cap is the hull of an inflated skull plus a front mass (convex, so the hull is
 * exact), clipped to everything above the visible hairline. Tails, buns, braids and puffs are extra masses
 * placed in 3D and drawn behind or in front of the head by depth.
 * Hats are caps of an inflated ellipsoid above a height plus brims and bands.
 */
import type { Ctx, Pt, Shape } from './geom';
import {
  INK,
  ellipseShape,
  tubeShape,
  fillFlat,
  hull,
  lightOf,
  mix,
  paint,
  polyShape,
  shadeOf,
  strokeLine,
} from './geom';
import { STEEL } from './palette';
import type { HeadFrame } from './rig';
import type { Local3 } from './space';
import type { ChibiSpec, HairStyle } from './types';

const TAU = Math.PI * 2;

/** An ellipsoid of hair: centre (f, u, l) and semi-axes a (forward), b (up), w (lateral). */
interface Lump {
  f: number;
  u: number;
  l: number;
  a: number;
  b: number;
  w: number;
}

interface HairDef {
  /** Hairline heights (u, rig units from the skull centre) at the front, the temples and the back. */
  front: number;
  temple: number;
  back: number;
  /** Sideburns: how far down the hairline comes in front of the ears. */
  side?: number;
  /** Inflation of the skull for the cap, extra height on the crown and extra fullness at the back. */
  infl: number;
  crown: number;
  bulge: number;
  /** The front mass (pompadour, swept top), part of the cap's silhouette. */
  quiff?: Lump;
  /** Volume at the temples (mirrored to both sides), bulging out past the head's outline. */
  sides?: Lump;
  /** A fringe lock over the forehead, drawn over the cap with its own outline. */
  lock?: Lump;
  /** Bare crown: hair only below this height (a horseshoe round the sides and back). */
  top?: number;
  curls?: boolean;
  /** Which way the strand lines run. */
  sweep: 'back' | 'side' | 'down' | 'none';
}

// Hair is sculpted volume on top of the skull, not a coat of paint on it: the front masses rise well above the
// crown and overhang the forehead, and the temples puff out past the head's outline, so the hair has its own
// silhouette (head dims: Rf 15, Ru 18.6, Rl 16.4).
const SIDES: Lump = { f: -1.5, u: 8, l: 13.6, a: 10.5, b: 9, w: 4.4 };
const SIDES_SM: Lump = { f: -2, u: 8, l: 13.4, a: 9.5, b: 8, w: 3.6 };

const HAIR: Readonly<Record<HairStyle, HairDef | null>> = {
  bald: null,
  buzz: {
    front: 10.5,
    temple: 3,
    back: -11,
    side: -0.5,
    infl: 1.03,
    crown: 0.4,
    bulge: 0.6,
    sweep: 'none',
  },
  short: {
    front: 9,
    temple: 2.5,
    back: -12,
    side: -1.5,
    infl: 1.08,
    crown: 1.5,
    bulge: 2,
    quiff: { f: 7.5, u: 18.5, l: 1, a: 11, b: 8, w: 12 },
    sides: SIDES,
    sweep: 'back',
  },
  sidepart: {
    front: 8.5,
    temple: 2,
    back: -12,
    side: -1.5,
    infl: 1.08,
    crown: 2,
    bulge: 2,
    quiff: { f: 6.5, u: 18, l: 5.5, a: 11, b: 7.5, w: 11.5 },
    sides: SIDES,
    sweep: 'side',
  },
  receding: {
    front: 14,
    temple: 2,
    back: -10,
    side: -1,
    infl: 1.06,
    crown: 0,
    bulge: 1.4,
    top: 7,
    sides: SIDES_SM,
    sweep: 'none',
  },
  curly: {
    front: 8.5,
    temple: 2,
    back: -12,
    side: -1,
    infl: 1.16,
    crown: 4,
    bulge: 2,
    quiff: { f: 3, u: 18.5, l: 0, a: 13, b: 8, w: 14.5 },
    sides: { f: -1, u: 4.5, l: 15.5, a: 10, b: 8, w: 5 },
    curls: true,
    sweep: 'none',
  },
  afro: {
    front: 9,
    temple: 1,
    back: -12,
    infl: 1.22,
    crown: 5,
    bulge: 1,
    curls: true,
    sweep: 'none',
  },
  puffs: {
    front: 9.5,
    temple: 2,
    back: -11,
    infl: 1.06,
    crown: 1.5,
    bulge: 0.6,
    quiff: { f: 5.5, u: 17.5, l: 2, a: 10.5, b: 6, w: 12 },
    sides: SIDES_SM,
    sweep: 'back',
  },
  highpony: {
    front: 9.5,
    temple: 2,
    back: -10,
    infl: 1.06,
    crown: 2,
    bulge: 0.6,
    quiff: { f: 5, u: 17, l: 0, a: 10, b: 5.5, w: 11 },
    sides: SIDES_SM,
    sweep: 'back',
  },
  bob: {
    front: 9,
    temple: -3,
    back: -14,
    infl: 1.12,
    crown: 4,
    bulge: 2.4,
    quiff: { f: 5, u: 19.5, l: 3, a: 11, b: 7, w: 12.5 },
    sides: { f: -2, u: 1, l: 15, a: 11, b: 10, w: 5 },
    lock: { f: 10.5, u: 10, l: -4.5, a: 6, b: 5.5, w: 9.5 },
    sweep: 'down',
  },
  long: {
    front: 9,
    temple: -1,
    back: -14,
    infl: 1.1,
    crown: 4,
    bulge: 2,
    quiff: { f: 5, u: 19.5, l: -3, a: 11, b: 7, w: 12.5 },
    sides: { f: -2, u: 2, l: 14.8, a: 10.5, b: 9, w: 4.5 },
    lock: { f: 10.5, u: 10.5, l: 5, a: 6, b: 5, w: 9 },
    sweep: 'down',
  },
  ponytail: {
    front: 9,
    temple: 1.5,
    back: -11,
    infl: 1.07,
    crown: 2.5,
    bulge: 0.8,
    quiff: { f: 5.5, u: 19, l: -3, a: 10.5, b: 6.5, w: 11.5 },
    sides: SIDES_SM,
    sweep: 'back',
  },
  bun: {
    front: 9,
    temple: 1.5,
    back: -11,
    infl: 1.07,
    crown: 2.5,
    bulge: 0.8,
    quiff: { f: 5.5, u: 19, l: 3, a: 10.5, b: 6.5, w: 11.5 },
    sides: SIDES_SM,
    sweep: 'back',
  },
  braid: {
    front: 8.5,
    temple: 1,
    back: -11,
    infl: 1.07,
    crown: 2.5,
    bulge: 0.8,
    quiff: { f: 5.5, u: 19, l: -3, a: 10.5, b: 6.5, w: 11.5 },
    sides: SIDES_SM,
    sweep: 'back',
  },
};

/** Hairline height at azimuth phi (0 = forward, +PI/2 = the figure's right, PI = back). */
function hairline(d: HairDef, phi: number): number {
  const c = Math.cos(phi);
  let u: number;
  if (c >= 0) u = d.temple + (d.front - d.temple) * c ** 1.6;
  else {
    u = d.temple + (d.back - d.temple) * (-c) ** 1.2;
    // pointed locks along the nape
    const f = ((((phi * 12) / TAU) % 1) + 1) % 1;
    u -= 2.2 * -c * (1 - Math.abs(f * 2 - 1));
  }
  if (d.side !== undefined) {
    // sideburns: a tongue of hair down in front of each ear
    const a = Math.abs(Math.atan2(Math.sin(phi), c));
    const k = Math.max(0, 1 - Math.abs(a - 1.28) / 0.22);
    u = Math.min(u, u + (d.side - u) * Math.min(1, k * 1.6));
  }
  return u;
}

/** Projected silhouette of an ellipsoid (centre + semi-axes) in head space, flattened below uMin. */
function ellipsoidPts(
  h: HeadFrame,
  c: Local3,
  a: number,
  b: number,
  w: number,
  uMin = -99,
  res: readonly [number, number] = [12, 20],
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= res[0]; i++) {
    const th = (i / res[0]) * Math.PI - Math.PI / 2;
    for (let j = 0; j < res[1]; j++) {
      const ph = (j / res[1]) * TAU;
      const u = Math.max(uMin, c.u + b * Math.sin(th));
      const q = Math.cos(th);
      pts.push(h.P({ f: c.f + a * q * Math.cos(ph), u, l: c.l + w * q * Math.sin(ph) }));
    }
  }
  return pts;
}

const lumpPts = (h: HeadFrame, k: Lump, res?: readonly [number, number]): Pt[] =>
  ellipsoidPts(h, { f: k.f, u: k.u, l: k.l }, k.a, k.b, k.w, -99, res);

/** A small oval part (lamps, lenses, ear cups, buttons, knots). */
const oct = (x: number, y: number, rx: number, ry: number): Shape => ellipseShape(x, y, rx, ry);

/**
 * Cuts the bottom of a convex outline into pointed locks: the lowest `depth` is replaced by `teeth`
 * points hanging down to the original bottom.
 */
function jagged(hp: Pt[], depth: number, teeth: number): Pt[] {
  if (hp.length < 3) return hp;
  const maxY = Math.max(...hp.map((p) => p.y));
  const yc = maxY - depth;
  const out: Pt[] = [];
  for (let i = 0; i < hp.length; i++) {
    const cur = hp[i]!;
    const prev = hp[(i + hp.length - 1) % hp.length]!;
    const ci = cur.y <= yc;
    const pi = prev.y <= yc;
    if (ci !== pi) {
      const t = (yc - prev.y) / (cur.y - prev.y);
      out.push({ x: prev.x + (cur.x - prev.x) * t, y: yc, cut: true } as Pt);
    }
    if (ci) out.push(cur);
  }
  const k = out.findIndex(
    (p, i) =>
      (p as Pt & { cut?: boolean }).cut &&
      (out[(i + 1) % out.length] as Pt & { cut?: boolean }).cut,
  );
  if (k < 0) return hp;
  const a = out[k]!;
  const b = out[(k + 1) % out.length]!;
  const mid: Pt[] = [];
  const n = teeth * 2;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    mid.push({ x: a.x + (b.x - a.x) * t, y: yc + (i % 2 === 1 ? depth : 0) });
  }
  return [...out.slice(0, k + 1), ...mid, ...out.slice(k + 1)];
}

/** A scalloped closed outline around the hull of points (curly hair). */
function scallop(pts: Pt[], bumps: number, amp: number): Shape {
  const hp = hull(pts);
  const cx = hp.reduce((s, p) => s + p.x, 0) / hp.length;
  const cy = hp.reduce((s, p) => s + p.y, 0) / hp.length;
  const out: Pt[] = [];
  const n = bumps * 4;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const ang = t * TAU;
    let best = hp[0]!;
    let bestD = -Infinity;
    for (const p of hp) {
      const d = (p.x - cx) * Math.cos(ang) + (p.y - cy) * Math.sin(ang);
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    const r = Math.hypot(best.x - cx, best.y - cy);
    const ph = (t * bumps) % 1;
    const rr = r + amp * (1 - Math.abs(ph * 2 - 1)) * 1.2;
    out.push({ x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr });
  }
  return polyShape(out, 0.55);
}

/** Is the skull surface at azimuth phi and height u facing the camera? */
function vis(h: HeadFrame, phi: number, u: number): boolean {
  const q = Math.sqrt(Math.max(0, 1 - (u / h.Ru) ** 2));
  const nf = (q * Math.cos(phi)) / h.Rf;
  const nl = (q * Math.sin(phi)) / h.Rl;
  return nf * h.v.sa + nl * h.v.ca > 0.002;
}

/** The visible arc of a line round the skull at height fn(phi), walked so the arc is contiguous. */
function visibleArc(h: HeadFrame, fn: (phi: number) => number, infl = 1.01): Pt[] {
  const N = 96;
  let start = 0;
  for (let j = 0; j < N; j++)
    if (!vis(h, (j / N) * TAU, 0)) {
      start = j;
      break;
    }
  const out: Pt[] = [];
  for (let j = 0; j <= N; j++) {
    const phi = ((start + j) / N) * TAU;
    const u = fn(phi);
    if (!vis(h, phi, u)) continue;
    const q = Math.sqrt(Math.max(0, 1 - (u / h.Ru) ** 2));
    out.push(h.P({ f: h.Rf * infl * q * Math.cos(phi), u, l: h.Rl * infl * q * Math.sin(phi) }));
  }
  return out;
}

/** Everything above (or below) a visible arc, as a clip region. */
function regionOf(line: Pt[], above: boolean): Shape {
  if (line.length < 2) return (cx, dx, dy) => cx.rect(-60 + dx, -60 + dy, 120, 120);
  const a = line[0]!;
  const b = line[line.length - 1]!;
  const dir = Math.sign(b.x - a.x) || 1;
  const far = above ? -80 : 80;
  return polyShape(
    [
      { x: a.x - dir * 40, y: a.y + (above ? 2 : -2) },
      ...line,
      { x: b.x + dir * 40, y: b.y + (above ? 2 : -2) },
      { x: b.x + dir * 40, y: far },
      { x: a.x - dir * 40, y: far },
    ],
    0,
  );
}

/** The cap ellipsoid of a style. */
function capLump(h: HeadFrame, d: HairDef): Lump {
  return {
    f: -d.bulge * 0.5,
    u: d.crown * 0.5,
    l: 0,
    a: h.Rf * d.infl + d.bulge * 0.5,
    b: h.Ru * d.infl + d.crown * 0.5,
    w: h.Rl * d.infl,
  };
}

/** Height of the top surface of a lump at (f, l), or -Infinity outside it. */
function topOf(k: Lump, f: number, l: number): number {
  const q = 1 - ((f - k.f) / k.a) ** 2 - ((l - k.l) / k.w) ** 2;
  return q <= 0 ? -Infinity : k.u + k.b * Math.sqrt(q);
}

/** Does the lump's surface at p face the camera (with a little allowance for the view from above)? */
function faces(h: HeadFrame, k: Lump, p: Local3): boolean {
  const nf = (p.f - k.f) / (k.a * k.a);
  const nu = (p.u - k.u) / (k.b * k.b);
  const nl = (p.l - k.l) / (k.w * k.w);
  const n = Math.hypot(nf, nu, nl) || 1;
  return (nf * h.v.sa + nl * h.v.ca + nu * 0.22) / n > 0.06;
}

/** Curved strand lines across the hair, showing which way it is combed. */
function strands(h: HeadFrame, d: HairDef, cap: Lump, quiff: Lump | null): Pt[][] {
  const lines: Pt[][] = [];
  const surfTop = (f: number, l: number): { p: Local3; k: Lump } | null => {
    const uc = topOf(cap, f, l);
    const uq = quiff ? topOf(quiff, f, l) : -Infinity;
    if (!Number.isFinite(uc) && !Number.isFinite(uq)) return null;
    const k = uq > uc && quiff ? quiff : cap;
    const u = Math.max(uc, uq);
    // pull slightly inside so the line sits on the surface, not the rim
    return { p: { f: f * 0.97, u: u - 0.4, l: l * 0.97 }, k };
  };
  const run = (samples: Array<{ p: Local3; k: Lump } | null>): void => {
    let cur: Pt[] = [];
    for (const s of samples) {
      if (s && faces(h, s.k, s.p) && s.p.u > hairline(d, Math.atan2(s.p.l, s.p.f)) + 1) {
        cur.push(h.P(s.p));
      } else {
        if (cur.length > 2) lines.push(cur);
        cur = [];
      }
    }
    if (cur.length > 2) lines.push(cur);
  };
  if (d.sweep === 'back') {
    // combed back: two waves following the front edge of the hair, as in a pompadour's roll
    const contour = (off: number, p0: number, p1: number): void => {
      const s: Array<{ p: Local3; k: Lump } | null> = [];
      for (let i = 0; i <= 12; i++) {
        const phi = p0 + ((p1 - p0) * i) / 12;
        const u = hairline(d, phi) + off;
        const k = quiff && u > quiff.u - quiff.b * 0.5 && Math.cos(phi) > 0.3 ? quiff : cap;
        const q = Math.sqrt(Math.max(0, 1 - ((u - k.u) / k.b) ** 2));
        s.push({
          p: {
            f: k.f + k.a * 0.97 * q * Math.cos(phi),
            u,
            l: k.l + k.w * 0.97 * q * Math.sin(phi),
          },
          k,
        });
      }
      run(s);
    };
    contour(3.2, -1.1, 0.45);
    contour(6.8, -0.35, 1.15);
  } else if (d.sweep === 'side') {
    // from the part across the top and down over the far side
    for (const f0 of [0.7, 0.3, -0.15]) {
      const s: Array<{ p: Local3; k: Lump } | null> = [];
      for (let i = 0; i <= 12; i++) {
        const l = h.Rl * (-0.32 + (i / 12) * 1.25);
        s.push(surfTop(h.Rf * f0 - (i / 12) * 3, l));
      }
      run(s);
    }
  } else if (d.sweep === 'down') {
    // from the crown down the sides and back
    for (const phi of [0.95, 1.7, 2.45, -0.95, -1.7, -2.45]) {
      const s: Array<{ p: Local3; k: Lump } | null> = [];
      for (let i = 0; i <= 10; i++) {
        const t = 0.35 + (i / 10) * 1.1; // polar angle from the top
        const p: Local3 = {
          f: cap.f + cap.a * 0.98 * Math.sin(t) * Math.cos(phi),
          u: cap.u + cap.b * 0.98 * Math.cos(t),
          l: cap.l + cap.w * 0.98 * Math.sin(t) * Math.sin(phi),
        };
        s.push({ p, k: cap });
      }
      run(s);
    }
  }
  return lines;
}

interface Mass {
  /** Anchor in head space (depth sorts it behind or in front of the head). */
  at: Local3;
  draw(ctx: Ctx): void;
}

function hairMasses(h: HeadFrame, spec: ChibiSpec, swing: number): Mass[] {
  const col = spec.hairColor;
  const P = h.P;
  const out: Mass[] = [];
  const st = spec.hair;
  if (st === 'long' || st === 'bob') {
    // a rounded mass falling behind the head: to the jaw (bob) or past the shoulders (long)
    const long = st === 'long';
    const c: Local3 = long ? { f: -4, u: -9, l: 0 } : { f: -2.5, u: -3, l: 0 };
    const a = long ? h.Rf * 0.92 : h.Rf * 1.02;
    const b = long ? h.Ru * 1.05 : h.Ru * 0.78;
    const w = long ? h.Rl * 1.13 : h.Rl * 1.17;
    const uMin = long ? -31 : -17;
    out.push({
      at: { f: -6, u: -4, l: 0 },
      draw: (ctx) => {
        const shape = polyShape(
          jagged(
            hull([
              ...ellipsoidPts(h, c, a, b, w, uMin),
              // the ends flip out at the bottom: a bell, not an oval round the head
              ...[1, -1].flatMap((sg) => [
                P({ f: c.f - a * 0.15, u: uMin + 1.5, l: sg * w * 1.24 }),
                P({ f: c.f + a * 0.55, u: uMin + 2, l: sg * w * 1.12 }),
                P({ f: c.f - a * 0.7, u: uMin + 1.5, l: sg * w * 0.95 }),
              ]),
            ]),
            long ? 3.4 : 2.4,
            long ? 4 : 3,
          ),
          0.45,
        );
        paint(ctx, shape, col, { k: 1.6, h: 0.9 });
        // a few strands falling down, and the ends flicking at the bottom
        for (const s of [-0.55, 0, 0.55]) {
          const t = P({ f: c.f - a * 0.4, u: c.u + b * 0.55, l: s * w });
          const e = P({ f: c.f - a * 0.4, u: uMin + 2.5, l: s * w * 1.05 });
          strokeLine(
            ctx,
            [t, { x: (t.x + e.x) / 2 + 0.8, y: (t.y + e.y) / 2 }, e],
            shadeOf(col),
            0.75,
            {
              smooth: true,
              clip: shape,
            },
          );
        }
      },
    });
  }
  if (st === 'afro') {
    out.push({
      at: { f: -3, u: 6, l: 0 },
      draw: (ctx) => {
        const pts = ellipsoidPts(h, { f: -2, u: 5, l: 0 }, h.Rf * 1.25, h.Ru * 1.15, h.Rl * 1.32);
        paint(ctx, scallop(pts, 11, 1.8), col, { k: 2, h: 1.4 });
      },
    });
  }
  if (st === 'puffs') {
    for (const s of [1, -1]) {
      const at: Local3 = { f: -2, u: h.Ru * 0.75, l: s * h.Rl * 0.78 };
      out.push({
        at,
        draw: (ctx) => {
          const pts = ellipsoidPts(h, at, 6.5, 6, 6.5);
          paint(ctx, scallop(pts, 7, 1.1), col, { k: 1.3, h: 1 });
        },
      });
    }
  }
  if (st === 'bun') {
    const at: Local3 = { f: -h.Rf * 0.62, u: h.Ru * 0.8, l: 0 };
    out.push({
      at,
      draw: (ctx) => {
        const shape = polyShape(hull(ellipsoidPts(h, at, 6.2, 5.6, 6.4, -99)), 0.6);
        paint(ctx, shape, col, { k: 1.3, h: 1 });
        const p = P(at);
        strokeLine(
          ctx,
          [
            { x: p.x - 4, y: p.y - 1.5 },
            { x: p.x, y: p.y + 0.5 },
            { x: p.x + 3, y: p.y + 3 },
          ],
          shadeOf(col),
          0.75,
          { smooth: true, clip: shape },
        );
      },
    });
  }
  if (st === 'ponytail' || st === 'highpony' || st === 'braid') {
    const high = st === 'highpony';
    const root: Local3 = high
      ? { f: -h.Rf * 0.55, u: h.Ru * 0.78, l: 0 }
      : { f: -h.Rf * 0.98, u: 1, l: 0 };
    const braid = st === 'braid';
    const tipL: Local3 = braid
      ? { f: h.Rf * 0.25, u: -h.Ru - 16, l: h.Rl * 0.85 }
      : { f: root.f - 7 - swing * 3, u: root.u - (high ? 20 : 17), l: 0 };
    const midL: Local3 = braid
      ? { f: -h.Rf * 0.1, u: -h.Ru + 1, l: h.Rl * 1.0 }
      : { f: root.f - 8 - swing * 2, u: root.u - (high ? 8 : 7), l: 0 };
    const at: Local3 = braid ? { f: -1, u: -6, l: h.Rl } : root;
    out.push({
      at,
      draw: (ctx) => {
        const r = braid ? { f: -h.Rf * 0.6, u: -2, l: h.Rl * 0.7 } : root;
        const a = P(r);
        const m = P(midL);
        const t = P(tipL);
        if (braid) {
          // overlapping plaited lobes, each leaning along the braid, drawn tip first so they stack down
          const segs = 7;
          const at = (q: number): Pt => ({
            x: a.x + (t.x - a.x) * q + (m.x - (a.x + t.x) / 2) * Math.sin(q * Math.PI),
            y: a.y + (t.y - a.y) * q + (m.y - (a.y + t.y) / 2) * Math.sin(q * Math.PI),
          });
          for (let i = segs - 1; i >= 0; i--) {
            const q = i / segs;
            const p = at(q + 0.5 / segs);
            const p0 = at(q);
            const p1 = at(q + 1 / segs);
            const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + (i % 2 === 0 ? 0.35 : -0.35);
            paint(ctx, ellipseShape(p.x, p.y, 3.4 - q * 1.2, 2.3 - q * 0.6, ang), col, {
              k: 0.7,
              h: 0.5,
              lw: 0.85,
            });
          }
          fillFlat(ctx, ellipseShape(t.x, t.y + 1, 1.9, 1.5), spec.accent);
        } else {
          const tail = [tubeShape([a, m, t], [4.2, 5, 0.8], 0.9)];
          paint(ctx, tail, col, { k: 1.2, h: 0.9 });
          strokeLine(ctx, [a, m, t], shadeOf(col), 0.75, { smooth: true });
          fillFlat(ctx, oct(a.x, a.y + 1, 3.2, 2), spec.accent);
        }
      },
    });
  }
  return out;
}

/** Hair parts that sit behind the head (long hair, tails behind, the far puff). */
export function paintHairBack(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, swing: number): void {
  for (const m of hairMasses(h, spec, swing)) if (h.P(m.at).z < 0) m.draw(ctx);
}

/** The hair cap, its strands and fringe, and the masses in front of the head. */
export function paintHairFront(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, swing: number): void {
  const raw = HAIR[spec.hair];
  // a hat presses the hair flat: no front mass or fringe, only the sides and back show under it
  const hatted =
    spec.headgear !== 'none' && spec.headgear !== 'headset' && spec.headgear !== 'bandana';
  const d: HairDef | null =
    raw && hatted
      ? {
          ...raw,
          infl: Math.min(raw.infl, 1.06),
          crown: 0,
          quiff: undefined,
          sides: undefined,
          lock: undefined,
          sweep: 'none',
        }
      : raw;
  const col = spec.hairColor;
  if (d) {
    const cap = capLump(h, d);
    const quiff = d.quiff ?? null;
    // in front views the front mass is its own sculpted lump over the cap (drawn below), so the hair's outline
    // dips where they meet instead of running round as one oval; from behind it is part of the cap
    const ownQuiff = !!quiff && h.facing && !d.curls;
    // the temple volume widens the cap itself, so the hair is broader than the head there (one mass, not
    // separate lumps)
    const sidePts = d.sides
      ? [1, -1].flatMap((sg) => lumpPts(h, { ...d.sides!, l: d.sides!.l * sg }, [8, 14]))
      : [];
    const pts = [...lumpPts(h, cap), ...sidePts, ...(quiff && !ownQuiff ? lumpPts(h, quiff) : [])];
    const shape = d.curls ? scallop(pts, 10, 1.5) : polyShape(hull(pts), 0.5);
    const line = visibleArc(h, (phi) => hairline(d, phi));
    const buzz = spec.hair === 'buzz';
    const c = buzz ? mix(col, spec.skin, 0.3) : col;
    ctx.save();
    ctx.beginPath();
    regionOf(line, true)(ctx, 0, 0);
    ctx.clip();
    if (d.top !== undefined) {
      // a bare crown: keep only the band below the top line (rising a little at the back)
      const top = d.top;
      const tl = visibleArc(h, (phi) => top - Math.max(0, -Math.cos(phi)) * 4, 1.04);
      ctx.beginPath();
      regionOf(tl, false)(ctx, 0, 0);
      ctx.clip();
    }
    paint(ctx, shape, c, { k: 1.8, h: 1.2, lw: buzz ? 1.1 : 1.25 });
    ctx.restore();
    if (quiff && ownQuiff) {
      // the front roll sits on the cap as its own mass, overhanging the forehead
      const qp = [
        ...lumpPts(h, quiff, [4, 10]),
        h.P({
          f: quiff.f + quiff.a + 1.5,
          u: quiff.u - quiff.b * 0.55,
          l: quiff.l - quiff.w * 0.25,
        }),
      ];
      paint(ctx, polyShape(hull(qp), 0.45), c, { k: 1.3, h: 1.1, lw: 1.1 });
    }
    // strand lines in the shade colour, each with a glossy streak of light beside it on the upper part of
    // the sweep (sculpted, shiny cartoon hair)
    const gloss = lightOf(lightOf(c));
    for (const s of strands(h, d, cap, quiff)) {
      strokeLine(ctx, s, shadeOf(c), 0.8, { smooth: true, clip: shape });
      if (buzz || s.length < 3) continue;
      const top = s
        .slice(0, Math.ceil(s.length * 0.55))
        .map((p) => ({ x: p.x - 1.1, y: p.y - 0.9 }));
      strokeLine(ctx, top, gloss, 1.1, { smooth: true, clip: shape, alpha: 0.5 });
    }
    if (spec.hair === 'sidepart' && !hatted && h.facing) {
      // the parting: a short groove on the far side of the swept top
      const a = h.P({
        f: h.Rf * 0.75,
        u: topOf(cap, h.Rf * 0.75, -h.Rl * 0.34) - 0.3,
        l: -h.Rl * 0.34,
      });
      const b = h.P({
        f: h.Rf * 0.1,
        u: topOf(cap, h.Rf * 0.1, -h.Rl * 0.36) - 0.3,
        l: -h.Rl * 0.36,
      });
      strokeLine(ctx, [a, b], INK, 0.8, { clip: shape });
    }
    // the hairline itself, crisp
    if (line.length > 1 && !buzz) {
      const crisp = d.top === undefined ? line : [];
      if (crisp.length > 1) strokeLine(ctx, crisp, INK, 0.9, { smooth: true, clip: shape });
    }
    if (d.lock && h.facing) {
      // a swept fringe lock over the forehead, ending in a point
      const L = d.lock;
      const sd = Math.sign(L.l) || 1;
      const lk = polyShape(
        [
          h.P({ f: L.f - 3, u: L.u + L.b + 2, l: L.l - sd * L.w }),
          h.P({ f: L.f - 2, u: L.u + L.b + 3, l: L.l + sd * L.w * 0.6 }),
          h.P({ f: L.f + 1.5, u: L.u + 1, l: L.l + sd * L.w * 1.05 }),
          h.P({ f: L.f + 2.5, u: L.u - L.b - 0.5, l: L.l + sd * L.w * 0.55 }),
          h.P({ f: L.f + 2, u: L.u - 0.5, l: L.l - sd * L.w * 0.1 }),
          h.P({ f: L.f, u: L.u + L.b * 0.6, l: L.l - sd * L.w * 0.75 }),
        ],
        0.1,
      );
      paint(ctx, lk, col, { k: 1.1, h: 1, lw: 1.1 });
      const a = h.P({ f: L.f - 1, u: L.u + L.b + 1.5, l: L.l });
      const b = h.P({ f: L.f + 2, u: L.u - L.b * 0.4, l: L.l + sd * L.w * 0.5 });
      strokeLine(ctx, [a, b], shadeOf(col), 0.75, { clip: lk });
    }
  }
  for (const m of hairMasses(h, spec, swing)) if (h.P(m.at).z >= 0) m.draw(ctx);
}

// ------------------------------------------------------------------ hats and head accessories

/** A dome of an inflated head ellipsoid above height u0 (convex: the hull is exact). */
export function dome(h: HeadFrame, u0: number, infl: number, vol = 0, df = 0): Shape {
  return polyShape(
    hull(
      ellipsoidPts(
        h,
        { f: df, u: vol * 0.5, l: 0 },
        h.Rf * infl,
        h.Ru * infl + vol * 0.5,
        h.Rl * infl,
        u0,
      ),
    ),
    0.5,
  );
}

/** The visible part of a ring around the head at height u (for bands and brims). */
export function headRing(h: HeadFrame, u: number, infl: number, near = true): Pt[] {
  const q = Math.sqrt(Math.max(0, 1 - (u / (h.Ru * infl)) ** 2));
  const out: Pt[] = [];
  const N = 40;
  let start = 0;
  for (let j = 0; j < N; j++)
    if (!vis(h, (j / N) * TAU, u)) {
      start = j;
      break;
    }
  for (let j = 0; j <= N; j++) {
    const phi = ((start + j) / N) * TAU;
    if (vis(h, phi, u) !== near) continue;
    out.push(h.P({ f: h.Rf * infl * q * Math.cos(phi), u, l: h.Rl * infl * q * Math.sin(phi) }));
  }
  return out;
}

/** Brims and hat backs that show behind the head. */
export function paintHeadgearBack(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  if (spec.headgear === 'bandana') {
    const k = h.P({ f: -h.Rf * 1.1, u: 8, l: 0 });
    paint(
      ctx,
      polyShape(
        [
          { x: k.x - 1, y: k.y },
          { x: k.x - 4, y: k.y + 9 },
          { x: k.x + 1, y: k.y + 8 },
        ],
        0.4,
      ),
      spec.headgearColor,
      { k: 0.6, h: 0.5 },
    );
  }
}

export function paintHeadgearFront(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const col = spec.headgearColor;
  switch (spec.headgear) {
    case 'none':
      return;
    case 'hardhat': {
      // brim: a flat ellipse round the head, then the dome with a ridge
      const brim: Pt[] = [];
      for (let j = 0; j < 32; j++) {
        const phi = (j / 32) * TAU;
        const ext = Math.cos(phi) > 0 ? 1.62 : 1.42;
        brim.push(h.P({ f: h.Rf * ext * Math.cos(phi), u: 7.4, l: h.Rl * 1.5 * Math.sin(phi) }));
        brim.push(h.P({ f: h.Rf * ext * Math.cos(phi), u: 5.6, l: h.Rl * 1.5 * Math.sin(phi) }));
      }
      paint(ctx, polyShape(hull(brim), 0.4), mix(col, 0x000000, 0.12), { k: 0.8, h: 0.6 });
      // a tall dome that sits up off the head, with a raised ridge standing out of its top
      const d = dome(h, 8, 1.18, 5);
      paint(ctx, d, col, { k: 2, h: 1.6 });
      const top = h.Ru * 1.18 + 5;
      const ridge: Pt[] = [];
      for (let i = 0; i <= 4; i++) {
        const a = 0.25 + (i / 4) * 2.6;
        const p = { f: h.Rf * 1.2 * Math.cos(a), u: 8 + (top - 8 + 1.6) * Math.sin(a), l: 0 };
        const nz = Math.cos(a) * h.v.sa + Math.sin(a) * 0.3;
        if (nz > -0.05) ridge.push(h.P(p));
      }
      if (ridge.length > 1) strokeLine(ctx, ridge, lightOf(col), 2.6, { outline: true });
      if (h.facing) {
        const lamp = h.P({ f: h.Rf * 1.24, u: 12, l: 0 });
        if (spec.accessories.includes('lamp')) {
          paint(ctx, oct(lamp.x, lamp.y, 3.2, 2.6), STEEL, { k: 0.6, h: 0.5, lw: 0.9 });
          fillFlat(ctx, oct(lamp.x, lamp.y, 2, 1.6), 0xfff2b0);
        } else {
          paint(ctx, oct(lamp.x, lamp.y + 1, 3, 1.6), mix(col, 0xffffff, 0.35), {
            flat: true,
            lw: 0.6,
          });
        }
      }
      return;
    }
    case 'beanie': {
      const d = dome(h, 3, 1.17, 7, -1.5);
      paint(ctx, d, col, { k: 1.8, h: 1.3 });
      for (let i = -2; i <= 2; i++) {
        const a = h.P({ f: h.Rf * 1.1, u: 7, l: i * 3.5 });
        const b = h.P({ f: h.Rf * 0.6, u: h.Ru * 1.05, l: i * 2.4 });
        strokeLine(ctx, [a, b], shadeOf(col), 0.6, { clip: d });
      }
      const fold = headRing(h, 4.6, 1.17);
      if (fold.length > 1) {
        const lo = headRing(h, 2.4, 1.17);
        paint(ctx, polyShape([...fold, ...lo.reverse()], 0.3), mix(col, 0x000000, 0.1), {
          k: 0.6,
          h: 0.6,
          lw: 1,
        });
      }
      return;
    }
    case 'cap': {
      const d = dome(h, 5.5, 1.1, 1.2);
      paint(ctx, d, col, { k: 1.8, h: 1.3 });
      // the bill sticks forward
      const bill: Pt[] = [];
      for (let j = -6; j <= 6; j++) {
        const t = j / 6;
        bill.push(
          h.P({
            f: h.Rf * 1.06 + 12.5 * Math.cos(t * 1.1),
            u: 4.8 - Math.abs(t) * 0.8,
            l: t * h.Rl * 0.82,
          }),
        );
        bill.push(h.P({ f: h.Rf * 0.7, u: 5.2, l: t * h.Rl * 0.9 }));
      }
      paint(ctx, polyShape(hull(bill), 0.4), mix(col, 0x000000, 0.1), { k: 0.8, h: 0.6 });
      if (h.facing) {
        const b = h.P({ f: h.Rf * 1.05, u: 10, l: 0 });
        fillFlat(ctx, oct(b.x, b.y, 2.2, 2.2), spec.accent, d);
      }
      const top = h.P({ f: 0, u: h.Ru * 1.1 + 1.5, l: 0 });
      fillFlat(ctx, oct(top.x, top.y, 1.2, 1.2), shadeOf(col));
      return;
    }
    case 'headset': {
      const band: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = -Math.PI / 2 + (i / 12) * Math.PI;
        band.push(h.P({ f: -1, u: h.Ru * 1.08 * Math.cos(t), l: h.Rl * 1.08 * Math.sin(t) }));
      }
      strokeLine(ctx, band, 0x2a2c30, 2.2, { outline: true, smooth: true });
      for (const s of [1, -1]) {
        const toward = s * h.v.ca;
        if (toward < -0.6) continue;
        const p = h.P({ f: -1.5, u: -3, l: s * (h.Rl + 1.5) });
        paint(ctx, oct(p.x, p.y, 3.8 * (toward > 0.5 ? 1 : 0.7), 4.8), 0x2a2c30, {
          k: 0.8,
          h: 0.8,
        });
        fillFlat(ctx, oct(p.x, p.y, 2, 2.6), col);
        if (s === 1 && h.facing) {
          const m = h.P({ f: h.Rf * 0.9, u: -12, l: h.Rl * 0.55 });
          strokeLine(ctx, [p, { x: (p.x + m.x) / 2, y: m.y + 1 }, m], 0x2a2c30, 1.1, {
            smooth: true,
          });
          paint(ctx, oct(m.x, m.y, 1.7, 1.7), 0x2a2c30, { flat: true, lw: 0.6 });
        }
      }
      return;
    }
    case 'bandana': {
      // a headband tied round the head: the hair shows above it, the knot and tails at the back
      const hi = headRing(h, 10.5, 1.09);
      const lo = headRing(h, 5.5, 1.1);
      if (hi.length > 1 && lo.length > 1) {
        const band = polyShape([...hi, ...[...lo].reverse()], 0.3);
        paint(ctx, band, col, { k: 0.8, h: 0.7, lw: 1 });
        for (const [l, u] of [
          [-8, 8],
          [-2, 7],
          [4, 8.5],
          [10, 7.5],
        ] as const) {
          const p = h.surf(l, u, 1.1);
          if (p.nz > 0.2) fillFlat(ctx, oct(p.x, p.y, 0.8, 0.8), mix(col, 0xffffff, 0.6), band);
        }
      }
      if (h.P({ f: -h.Rf, u: 8, l: 0 }).z >= 0) {
        const k = h.P({ f: -h.Rf * 1.1, u: 8, l: 0 });
        paint(ctx, oct(k.x, k.y, 2.4, 2.4), col, { k: 0.6, h: 0.5 });
      }
      return;
    }
  }
}

/** Goggles, glasses and a head lamp (on a strap when there is no hard hat). */
export function paintHeadAccessories(ctx: Ctx, h: HeadFrame, spec: ChibiSpec): void {
  const acc = spec.accessories;
  if (acc.includes('goggles')) {
    const u = spec.headgear === 'hardhat' ? 8.6 : 9;
    const strap = headRing(h, u, 1.1);
    if (strap.length > 1) strokeLine(ctx, strap, 0x3a3030, 2.2, { outline: true });
    if (h.facing) {
      for (const s of [1, -1]) {
        const p = h.surf(s * 5.4, u, 1.12);
        if (p.nz < 0.2) continue;
        const k = Math.max(0.5, p.nz);
        paint(ctx, oct(p.x, p.y, 3.4 * k, 3), 0x8a8478, { k: 0.6, h: 0.6, lw: 0.9 });
        paint(ctx, oct(p.x, p.y, 2.3 * k, 2), 0x7fc4d6, { k: 0.5, h: 0.9, lw: 0.5 });
      }
    }
  }
  if (acc.includes('glasses') && h.facing) {
    const pts: Pt[] = [];
    for (const s of [1, -1] as const) {
      const p = h.surf(s * 6.6, -2.2);
      if (p.nz < 0.3) continue;
      const k = Math.max(0.5, p.nz);
      ctx.save();
      ctx.strokeStyle = 'rgb(33,26,30)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      oct(p.x, p.y, 3.8 * k, 3.4)(ctx, 0, 0);
      ctx.stroke();
      ctx.restore();
      fillFlat(ctx, oct(p.x - 1, p.y - 1, 1.2 * k, 0.8), 0xffffff, undefined, 0.5);
      pts.push(p);
    }
    if (pts.length === 2)
      strokeLine(
        ctx,
        [
          { x: pts[0]!.x - 3.4, y: pts[0]!.y - 0.6 },
          { x: pts[1]!.x + 3.4, y: pts[1]!.y - 0.6 },
        ],
        INK,
        0.8,
      );
  }
  if (acc.includes('lamp') && spec.headgear !== 'hardhat') {
    const strap = headRing(h, 9, 1.08);
    if (strap.length > 1) strokeLine(ctx, strap, 0x3a3030, 1.8, { outline: true });
    if (h.facing) {
      const p = h.P({ f: h.Rf * 1.02, u: 9, l: 0 });
      paint(ctx, oct(p.x, p.y, 2.8, 2.3), STEEL, { k: 0.5, h: 0.5, lw: 0.8 });
      fillFlat(ctx, oct(p.x, p.y, 1.7, 1.4), 0xfff2b0);
    }
  }
}
