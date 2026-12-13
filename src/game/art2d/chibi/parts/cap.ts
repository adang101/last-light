/**
 * A "cap" is the region of the head ellipsoid above a hairline ring, drawn with a little extra volume.
 * Hair, hats, beanies, bandanas and helmets are all caps with different hairlines and inflation, so they
 * stay correct in every view.
 */
import type { Ctx, Pt, Pt3, Shape } from '../geom';
import { paint, polyShape, strokeLine } from '../geom';
import type { PaintOpts } from '../geom';
import type { HeadFrame } from '../rig';
import { PITCH_HEAD } from '../rig';
import type { JawShape } from '../types';
import { headShape } from './head';

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Hairline elevation (radians above the equator) by azimuth: front at phi = 0, sides at +-PI/2, back at PI. */
export function elevBy(front: number, side: number, back: number): (phi: number) => number {
  return (phi) => {
    const a = Math.abs(((phi + Math.PI * 3) % (Math.PI * 2)) - Math.PI); // angle from the front: 0 front .. PI back
    if (a < 0.95) return front;
    if (a < 1.7) return front + (side - front) * smooth((a - 0.95) / 0.75);
    if (a < 2.2) return side;
    return side + (back - side) * smooth((a - 2.2) / (Math.PI - 2.2));
  };
}

/** A point on (or above) the head: forward, up, lateral from the ellipsoid centre, projected. */
export function headPt(h: HeadFrame, f: number, u: number, l: number): Pt3 {
  const z = f * h.v.sa + l * h.v.ca;
  return { x: f * h.v.ca - l * h.v.sa, y: -u + PITCH_HEAD * z, z };
}

export interface RingPt extends Pt3 {
  vis: boolean;
  phi: number;
}

/** A ring on the inflated ellipsoid at elevation `elev(phi)`. */
export function headRing(
  h: HeadFrame,
  elev: (phi: number) => number,
  infl: number,
  n = 72,
  dy = 0,
): RingPt[] {
  const out: RingPt[] = [];
  for (let i = 0; i < n; i++) {
    const phi = -Math.PI + (i / n) * Math.PI * 2;
    const e = elev(phi);
    const ce = Math.cos(e);
    const f = h.Rf * infl * ce * Math.cos(phi);
    const l = h.Rl * infl * ce * Math.sin(phi);
    const u = h.Ru * infl * Math.sin(e) - dy;
    const p = headPt(h, f, u, l);
    const nz = (ce * Math.cos(phi) * h.v.sa) / h.Rf + (ce * Math.sin(phi) * h.v.ca) / h.Rl;
    out.push({ ...p, vis: nz > 0, phi });
  }
  return out;
}

/** The camera-facing arc of a ring, ordered left to right on screen. */
export function visibleArc(ring: readonly RingPt[]): RingPt[] {
  const n = ring.length;
  let start = -1;
  for (let i = 0; i < n; i++) {
    if (ring[i]!.vis && !ring[(i + n - 1) % n]!.vis) {
      start = i;
      break;
    }
  }
  if (start < 0) return ring.every((p) => p.vis) ? [...ring] : [];
  const arc: RingPt[] = [];
  for (let k = 0; k < n; k++) {
    const p = ring[(start + k) % n]!;
    if (!p.vis) break;
    arc.push(p);
  }
  if (arc.length > 1 && arc[0]!.x > arc[arc.length - 1]!.x) arc.reverse();
  return arc;
}

export interface CapOpts {
  elev: (phi: number) => number;
  infl: number;
  inflY?: number;
  color: number;
  jaw: JawShape;
  bumps?: number;
  bumpAmp?: number;
  /** Draw the hairline stroke (default true). */
  hairline?: boolean;
  paint?: PaintOpts;
  /** Only clip the fill to this extra shape (e.g. keep the cap off the face). */
  strands?: number;
}

export interface CapResult {
  shape: Shape;
  region: Shape | null;
  arc: Pt[];
}

/** Draws the cap and returns its pieces so callers can add details clipped to it. */
export function paintCap(ctx: Ctx, h: HeadFrame, o: CapOpts): CapResult {
  const shape = headShape(h, o.jaw, {
    infl: o.infl,
    inflY: o.inflY,
    bumps: o.bumps,
    bumpAmp: o.bumpAmp,
  });
  const arc = visibleArc(headRing(h, o.elev, o.infl));
  if (arc.length < 2) return { shape, region: null, arc: [] };
  const first = arc[0]!;
  const last = arc[arc.length - 1]!;
  const region = polyShape(
    [
      ...arc,
      { x: last.x + 18, y: last.y },
      { x: last.x + 18, y: -160 },
      { x: first.x - 18, y: -160 },
      { x: first.x - 18, y: first.y },
    ],
    0,
  );
  paint(ctx, shape, o.color, { clip: region, k: 2.2, h: 1.5, ...o.paint });
  if (o.hairline !== false) strokeLine(ctx, arc, 0x211a1e, 1.3, { smooth: true, clip: shape });
  if (o.strands) {
    for (let s = 1; s <= o.strands; s++) {
      const ring = visibleArc(headRing(h, (p) => o.elev(p) + 0.28 * s, o.infl * 1.005));
      if (ring.length > 3)
        strokeLine(ctx, ring, shadeOfLocal(o.color), 0.8, {
          smooth: true,
          clip: shape,
          alpha: 0.55,
        });
    }
  }
  return { shape, region, arc };
}

function shadeOfLocal(c: number): number {
  const r = ((c >> 16) & 255) * 0.62;
  const g = ((c >> 8) & 255) * 0.62;
  const b = (c & 255) * 0.66;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
