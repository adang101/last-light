/**
 * Hair, hats and head accessories of a human figure, in head-local space (see face.ts).
 *
 * Hair is a cap on the skull above a hairline (front, temple and back heights per style), drawn by filling
 * an inflated skull and clipping away everything below the visible part of the hairline; long hair, tails,
 * buns, braids and puffs are extra masses placed in 3D and drawn behind or in front of the head by depth.
 * Hats are caps of an inflated ellipsoid above a height (convex, so a hull is exact) plus brims and bands.
 */
import type { Ctx, Pt, Shape } from './geom';
import {
  INK,
  capsuleShape,
  circleShape,
  ellipseShape,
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

interface HairDef {
  /** Hairline heights (u, rig units from the skull centre) at the front, the temples and the back. */
  front: number;
  temple: number;
  back: number;
  /** Inflation of the skull for the hair cap, and extra height on top. */
  infl: number;
  vol: number;
  /** Bumpy outline (curls). */
  curls?: boolean;
  /** A side part: the front hairline dips on one side into a swoop. */
  part?: boolean;
}

const HAIR: Readonly<Record<HairStyle, HairDef | null>> = {
  bald: null,
  buzz: { front: 10, temple: 3, back: -11, infl: 1.04, vol: 0.6 },
  short: { front: 8.5, temple: 1.5, back: -12, infl: 1.13, vol: 5 },
  sidepart: { front: 7, temple: 1, back: -12, infl: 1.14, vol: 6.5, part: true },
  receding: { front: 14, temple: 4, back: -12, infl: 1.09, vol: 1.6 },
  curly: { front: 8, temple: 1, back: -12, infl: 1.18, vol: 5.5, curls: true },
  afro: { front: 9, temple: 1, back: -12, infl: 1.12, vol: 2, curls: true },
  puffs: { front: 9.5, temple: 2, back: -11, infl: 1.09, vol: 2 },
  highpony: { front: 9.5, temple: 2, back: -10, infl: 1.09, vol: 2.5 },
  bob: { front: 6.5, temple: -4, back: -14, infl: 1.15, vol: 4.5 },
  long: { front: 7.5, temple: -2, back: -14, infl: 1.13, vol: 4, part: true },
  ponytail: { front: 9, temple: 1.5, back: -11, infl: 1.11, vol: 3.5 },
  bun: { front: 9, temple: 1.5, back: -11, infl: 1.1, vol: 3 },
  braid: { front: 8.5, temple: 1, back: -11, infl: 1.11, vol: 3.5 },
};

/** Hairline height at azimuth phi (0 = forward, +PI/2 = the figure's right, PI = back). */
function hairline(d: HairDef, phi: number): number {
  const c = Math.cos(phi);
  let u: number;
  if (c >= 0) u = d.temple + (d.front - d.temple) * c ** 1.6;
  else u = d.temple + (d.back - d.temple) * (-c) ** 1.2;
  if (d.part && c > 0) u -= Math.max(0, Math.sin(phi)) * 2.5 * c; // the swoop falls to the figure's right
  return u;
}

/** Projected silhouette of an ellipsoid (centre + semi-axes) in head space. */
function ellipsoidPts(h: HeadFrame, c: Local3, a: number, b: number, w: number, uMin = -99): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const th = (i / 12) * Math.PI - Math.PI / 2;
    for (let j = 0; j < 20; j++) {
      const ph = (j / 20) * TAU;
      let u = c.u + b * Math.sin(th);
      const q = Math.cos(th);
      if (u < uMin) {
        // clamp onto the cut plane (a dome)
        u = uMin;
      }
      pts.push(h.P({ f: c.f + a * q * Math.cos(ph), u, l: c.l + w * q * Math.sin(ph) }));
    }
  }
  return pts;
}

function hairCol(spec: ChibiSpec): number {
  return spec.hairColor;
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
    // walk the hull perimeter by angle from the centre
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
    const rr = r + amp * (0.5 + 0.5 * Math.cos(t * bumps * TAU));
    out.push({ x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr });
  }
  return polyShape(out, 0.8);
}

/** The hair cap: its fill region (clipped below the hairline) and the visible hairline. */
/** A lump of hair that breaks the head's outline: an ellipsoid at (f, u, l) with semi-axes a, b, w. */
type Tuft = readonly [f: number, u: number, l: number, a: number, b: number, w: number];

/** Tufts per style (head units): quiffs, pompadours and side tufts poking out past the oval head. */
function tufts(style: HairStyle, hatted: boolean): Tuft[] {
  const sides = (u: number, r: number): Tuft[] => [
    [0, u, 15.4, r + 1, r, r * 0.7],
    [0, u, -15.4, r + 1, r, r * 0.7],
  ];
  if (style === 'bald' || style === 'buzz' || style === 'afro' || style === 'puffs') return [];
  if (hatted) return sides(4.5, 3.6);
  switch (style) {
    case 'short':
      return [[6, 19, -2.5, 8, 5, 8.5], ...sides(6, 4)];
    case 'sidepart':
      return [[7.5, 19.5, 3, 9.5, 6.5, 11], [1, 22, -2, 7, 4, 8], ...sides(5.5, 4)];
    case 'receding':
      return [...sides(3, 5.2), [-7, 10, 0, 6, 6, 12]];
    case 'curly':
      return [
        [6, 21, 6, 5.5, 5, 5.5],
        [6, 21, -6, 5.5, 5, 5.5],
        [-5, 21, 7, 5.5, 5, 5.5],
        [-5, 21, -7, 5.5, 5, 5.5],
        [1, 24, 0, 6, 5, 6],
        ...sides(6, 5),
      ];
    case 'bob':
      return [[2, 19.5, 0, 11, 5, 13], ...sides(1, 6)];
    case 'long':
      return [[4, 19.5, -3, 9.5, 5, 11.5], ...sides(3, 5)];
    default:
      return [[3, 19.5, 0, 9, 4, 10.5], ...sides(5, 3.6)];
  }
}

function hairCap(h: HeadFrame, d: HairDef): { shape: Shape; region: Shape; line: Pt[] } {
  const { Rf, Ru, Rl } = h;
  const c: Local3 = { f: -0.5, u: d.vol * 0.5, l: 0 };
  const pts = ellipsoidPts(h, c, Rf * d.infl, Ru * d.infl + d.vol * 0.5, Rl * d.infl);
  const all = [...pts, ...h.outline(d.infl * 0.99)];
  const shape = d.curls ? scallop(all, 9, 1.6) : polyShape(hull(all), 0.6);
  // the visible arc of the hairline
  const line: Pt[] = [];
  const N = 48;
  let start = 0;
  // start the walk at a hidden azimuth so the visible arc is contiguous
  for (let j = 0; j < N; j++) {
    const phi = (j / N) * TAU;
    if (!vis(h, phi, 0)) {
      start = j;
      break;
    }
  }
  for (let j = 0; j <= N; j++) {
    const phi = ((start + j) / N) * TAU;
    const u = hairline(d, phi);
    if (!vis(h, phi, u)) continue;
    const q = Math.sqrt(Math.max(0, 1 - (u / (Ru * 1.0)) ** 2));
    line.push(h.P({ f: Rf * 1.01 * q * Math.cos(phi), u, l: Rl * 1.01 * q * Math.sin(phi) }));
  }
  let region: Shape;
  if (line.length < 2) {
    region = (cx, dx, dy) => cx.rect(-60 + dx, -60 + dy, 120, 120);
  } else {
    const a = line[0]!;
    const b = line[line.length - 1]!;
    const dir = Math.sign(b.x - a.x) || 1;
    region = polyShape(
      [
        { x: a.x - dir * 40, y: a.y + 2 },
        ...line,
        { x: b.x + dir * 40, y: b.y + 2 },
        { x: b.x + dir * 40, y: -80 },
        { x: a.x - dir * 40, y: -80 },
      ],
      0,
    );
  }
  return { shape, region, line };
}

/** Is the skull surface at azimuth phi and height u facing the camera? */
function vis(h: HeadFrame, phi: number, u: number): boolean {
  const q = Math.sqrt(Math.max(0, 1 - (u / h.Ru) ** 2));
  const nf = (q * Math.cos(phi)) / h.Rf;
  const nl = (q * Math.sin(phi)) / h.Rl;
  return nf * h.v.sa + nl * h.v.ca > 0.002;
}

interface Mass {
  /** Anchor in head space (depth sorts it behind or in front of the head). */
  at: Local3;
  draw(ctx: Ctx): void;
}

function hairMasses(h: HeadFrame, spec: ChibiSpec, swing: number): Mass[] {
  const col = hairCol(spec);
  const P = h.P;
  const out: Mass[] = [];
  const st = spec.hair;
  if (st === 'long' || st === 'bob') {
    const low = st === 'long' ? -h.Ru - 12 : -h.Ru - 1;
    const at: Local3 = { f: -4, u: -4, l: 0 };
    out.push({
      at,
      draw: (ctx) => {
        const pts: Pt[] = [];
        for (const f of [-h.Rf * 0.9, h.Rf * 0.35])
          for (const l of [-h.Rl * 1.12, h.Rl * 1.12])
            for (const u of [h.Ru * 0.5, low]) pts.push(P({ f, u, l: l * (u < 0 ? 1.02 : 1) }));
        paint(ctx, polyShape(hull(pts), 0.9), col, { k: 1.6, h: 1 });
        // strands
        const b = P({ f: -h.Rf * 0.6, u: low + 3, l: 0 });
        strokeLine(
          ctx,
          [
            { x: b.x - 4, y: b.y - 8 },
            { x: b.x - 3, y: b.y },
          ],
          shadeOf(col),
          0.7,
        );
        strokeLine(
          ctx,
          [
            { x: b.x + 4, y: b.y - 8 },
            { x: b.x + 3, y: b.y },
          ],
          shadeOf(col),
          0.7,
        );
      },
    });
  }
  if (st === 'afro') {
    const at: Local3 = { f: -3, u: 6, l: 0 };
    out.push({
      at,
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
          const p = P(at);
          const pts: Pt[] = [];
          for (let i = 0; i < 16; i++)
            pts.push({
              x: p.x + Math.cos((i / 16) * TAU) * 7,
              y: p.y + Math.sin((i / 16) * TAU) * 6.4,
            });
          paint(ctx, scallop(pts, 7, 1.1), col, { k: 1.3, h: 1 });
        },
      });
    }
  }
  if (st === 'bun') {
    const at: Local3 = { f: -h.Rf * 0.55, u: h.Ru * 0.78, l: 0 };
    out.push({
      at,
      draw: (ctx) => {
        const p = P(at);
        paint(ctx, ellipseShape(p.x, p.y, 6.4, 5.6), col, { k: 1.3, h: 1 });
        strokeLine(
          ctx,
          [
            { x: p.x - 3.5, y: p.y - 1 },
            { x: p.x + 1, y: p.y + 2.6 },
          ],
          shadeOf(col),
          0.7,
          { smooth: true },
        );
      },
    });
  }
  if (st === 'ponytail' || st === 'highpony' || st === 'braid') {
    const high = st === 'highpony';
    const root: Local3 = high
      ? { f: -h.Rf * 0.55, u: h.Ru * 0.75, l: 0 }
      : { f: -h.Rf * 0.95, u: -1, l: 0 };
    const braid = st === 'braid';
    const tipL: Local3 = braid
      ? { f: h.Rf * 0.25, u: -h.Ru - 16, l: h.Rl * 0.85 }
      : { f: root.f - 6 - swing * 3, u: root.u - (high ? 19 : 15), l: 0 };
    const midL: Local3 = braid
      ? { f: -h.Rf * 0.1, u: -h.Ru + 1, l: h.Rl * 1.0 }
      : { f: root.f - 6.5 - swing * 2, u: root.u - (high ? 8 : 6), l: 0 };
    const at: Local3 = braid ? { f: -1, u: -6, l: h.Rl } : root;
    out.push({
      at,
      draw: (ctx) => {
        const r = braid ? { f: -h.Rf * 0.6, u: -2, l: h.Rl * 0.7 } : root;
        const a = P(r);
        const m = P(midL);
        const t = P(tipL);
        if (braid) {
          const segs = 5;
          for (let i = 0; i < segs; i++) {
            const s = i / segs;
            const p = {
              x: a.x + (t.x - a.x) * s + (m.x - (a.x + t.x) / 2) * Math.sin(s * Math.PI),
              y: a.y + (t.y - a.y) * s + (m.y - (a.y + t.y) / 2) * Math.sin(s * Math.PI),
            };
            paint(ctx, ellipseShape(p.x, p.y + 2, 3.3 - s * 0.6, 3.1), col, {
              k: 0.8,
              h: 0.6,
              lw: 0.9,
            });
          }
          fillFlat(ctx, circleShape(t.x, t.y + 1, 1.8), spec.accent);
        } else {
          paint(ctx, [capsuleShape(a, m, 4.3, 4.6), capsuleShape(m, t, 4.6, 1.6)], col, {
            k: 1.2,
            h: 0.9,
          });
          fillFlat(ctx, ellipseShape(a.x, a.y + 1, 3.2, 2), spec.accent);
          strokeLine(ctx, [a, m, t], shadeOf(col), 0.7, { smooth: true });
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

/** The hair cap and the masses in front of the head. */
export function paintHairFront(ctx: Ctx, h: HeadFrame, spec: ChibiSpec, swing: number): void {
  const raw = HAIR[spec.hair];
  // a hat presses the hair flat: no volume poking out round the crown
  const hatted = spec.headgear !== 'none' && spec.headgear !== 'headset';
  const d =
    raw && hatted ? { ...raw, infl: Math.min(raw.infl, 1.05), vol: Math.min(raw.vol, 1) } : raw;
  const col = hairCol(spec);
  if (d) {
    const { shape, region, line } = hairCap(h, d);
    const lumps = tufts(spec.hair, hatted).map((t) => {
      const pts = ellipsoidPts(h, { f: t[0], u: t[1], l: t[2] }, t[3], t[4], t[5]);
      return d.curls ? scallop(pts, 6, 0.9) : polyShape(hull(pts), 0.7);
    });
    const buzz = spec.hair === 'buzz';
    const c = buzz ? mix(col, spec.skin, 0.35) : col;
    ctx.save();
    ctx.beginPath();
    region(ctx, 0, 0);
    ctx.clip();
    paint(ctx, [shape, ...lumps], c, { k: 1.8, h: 1.3, lw: buzz ? 1.1 : 1.25 });
    // a few strand lines across the top
    if (!buzz) {
      const top = h.P({ f: h.Rf * 0.5, u: h.Ru * 0.9, l: 0 });
      for (const s of [-1, 1]) {
        strokeLine(
          ctx,
          [
            { x: top.x + s * 2, y: top.y + 2 },
            { x: top.x + s * 6, y: top.y + 6 },
          ],
          shadeOf(c),
          0.75,
          { clip: shape },
        );
      }
    }
    ctx.restore();
    if (line.length > 1 && !buzz) strokeLine(ctx, line, INK, 0.9, { smooth: true, clip: shape });
    if (d.part && h.facing) {
      // the swoop of the fringe falling to one side
      const a = h.P({ f: h.Rf * 0.7, u: h.Ru * 0.72, l: -h.Rl * 0.3 });
      const b = h.P({ f: h.Rf * 0.92, u: d.front - 1.5, l: h.Rl * 0.55 });
      const c2 = h.P({ f: h.Rf * 0.98, u: d.front + 3, l: -h.Rl * 0.05 });
      paint(ctx, polyShape([a, b, c2], 0.9), col, { k: 0.9, h: 1.1, lw: 1 });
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
  if (spec.headgear === 'bandana' && h.P({ f: -h.Rf, u: 2, l: 0 }).z < 0) {
    const k = h.P({ f: -h.Rf * 1.05, u: 2, l: 0 });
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
      for (let i = 0; i <= 8; i++) {
        const a = 0.25 + (i / 8) * 2.6;
        const p = { f: h.Rf * 1.2 * Math.cos(a), u: 8 + (top - 8 + 1.6) * Math.sin(a), l: 0 };
        const nz = Math.cos(a) * h.v.sa + Math.sin(a) * 0.3;
        if (nz > -0.05) ridge.push(h.P(p));
      }
      if (ridge.length > 1)
        strokeLine(ctx, ridge, lightOf(col), 2.6, { outline: true, smooth: true });
      if (h.facing) {
        const lamp = h.P({ f: h.Rf * 1.24, u: 12, l: 0 });
        if (spec.accessories.includes('lamp')) {
          paint(ctx, ellipseShape(lamp.x, lamp.y, 3.2, 2.6), STEEL, { k: 0.6, h: 0.5, lw: 0.9 });
          fillFlat(ctx, ellipseShape(lamp.x, lamp.y, 2, 1.6), 0xfff2b0);
        } else {
          paint(ctx, ellipseShape(lamp.x, lamp.y + 1, 3, 1.6), mix(col, 0xffffff, 0.35), {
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
      const d = dome(h, 4.5, 1.14, 3);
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
        fillFlat(ctx, circleShape(b.x, b.y, 2.2), spec.accent, d);
      }
      const top = h.P({ f: 0, u: h.Ru * 1.1 + 1.5, l: 0 });
      fillFlat(ctx, circleShape(top.x, top.y, 1.2), shadeOf(col));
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
        paint(ctx, ellipseShape(p.x, p.y, 3.8 * (toward > 0.5 ? 1 : 0.7), 4.8), 0x2a2c30, {
          k: 0.8,
          h: 0.8,
        });
        fillFlat(ctx, ellipseShape(p.x, p.y, 2, 2.6), col);
        if (s === 1 && h.facing) {
          const m = h.P({ f: h.Rf * 0.9, u: -12, l: h.Rl * 0.55 });
          strokeLine(ctx, [p, { x: (p.x + m.x) / 2, y: m.y + 1 }, m], 0x2a2c30, 1.1, {
            smooth: true,
          });
          paint(ctx, circleShape(m.x, m.y, 1.7), 0x2a2c30, { flat: true, lw: 0.6 });
        }
      }
      return;
    }
    case 'bandana': {
      const d = dome(h, 3.5, 1.12, 2.5);
      paint(ctx, d, col, { k: 1.6, h: 1.2 });
      // polka dots
      for (const [l, u] of [
        [-6, 10],
        [3, 13],
        [9, 7],
        [-2, 6],
      ] as const) {
        const s = h.surf(l, u, 1.1);
        if (s.nz > 0.2) fillFlat(ctx, circleShape(s.x, s.y, 0.9), mix(col, 0xffffff, 0.6), d);
      }
      if (h.P({ f: -h.Rf, u: 2, l: 0 }).z >= 0) {
        const k = h.P({ f: -h.Rf * 1.05, u: 3, l: 0 });
        paint(ctx, circleShape(k.x, k.y, 2.4), col, { k: 0.6, h: 0.5 });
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
        paint(ctx, ellipseShape(p.x, p.y, 3.4 * k, 3), 0x8a8478, { k: 0.6, h: 0.6, lw: 0.9 });
        paint(ctx, ellipseShape(p.x, p.y, 2.3 * k, 2), 0x7fc4d6, { k: 0.5, h: 0.9, lw: 0.5 });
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
      ellipseShape(p.x, p.y, 3.8 * k, 3.4)(ctx, 0, 0);
      ctx.stroke();
      ctx.restore();
      fillFlat(ctx, ellipseShape(p.x - 1, p.y - 1, 1.2 * k, 0.8), 0xffffff, undefined, 0.5);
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
      paint(ctx, ellipseShape(p.x, p.y, 2.8, 2.3), STEEL, { k: 0.5, h: 0.5, lw: 0.8 });
      fillFlat(ctx, ellipseShape(p.x, p.y, 1.7, 1.4), 0xfff2b0);
    }
  }
}
