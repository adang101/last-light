/**
 * P4: the sculpting kit for the war table's models (rig.ts primitives through the table's own camera, EDEN_CAM).
 * World X east, Y south (toward the viewer), Z up, 1 unit = 1 art px; a hex is 32 units centre to corner. Models
 * are built facing the viewer and turned a little (`YAW`) so two faces of every block show, as the battle's props
 * do, then rendered once into their frame with a contact shadow. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { partIds, primMaker, xform } from '../model';
import { SHADOW, type Ramp } from '../palette';
import { I3, renderPrims, rotY, rotZ, type M3, type Prim, type V3 } from '../rig';
import { AF, EDEN_CAM, planDisc } from './inks';

/** The default turn of a model about its centre (radians): its front faces south-south-west. */
export const YAW = 0.42;

const part = partIds(6000);
const P = primMaker(part);

export interface Opt {
  round?: number;
  glow?: number;
  rim?: boolean;
  bias?: number;
  rot?: M3;
  lo?: number;
  hi?: number;
  cut?: boolean;
}

function extra(o: Opt): Partial<Prim> {
  const e: Partial<Prim> = {};
  if (o.round !== undefined) e.round = o.round;
  if (o.glow !== undefined) e.glow = o.glow;
  if (o.rim) e.rim = true;
  if (o.bias !== undefined) e.bias = o.bias;
  if (o.rot) e.rot = o.rot;
  if (o.lo !== undefined) e.lo = o.lo;
  if (o.hi !== undefined) e.hi = o.hi;
  if (o.cut) e.cut = true;
  return e;
}

/** A box: centre, half extents. */
export const box = (c: V3, h: V3, ramp: Ramp, name: string, o: Opt = {}): Prim =>
  P('box', c, h, ramp, name, { round: 0.4, ...extra(o) });
/** An ellipsoid: centre, radii. */
export const ell = (c: V3, r: V3, ramp: Ramp, name: string, o: Opt = {}): Prim =>
  P('ell', c, r, ramp, name, extra(o));
/** An upright capsule (radius, half length). */
export const cap = (c: V3, r: number, hl: number, ramp: Ramp, name: string, o: Opt = {}): Prim =>
  P('cap', c, [r, hl, 0], ramp, name, extra(o));

/** A thin strut from a to b (a capsule along the segment). */
export function strut(a: V3, b: V3, r: number, ramp: Ramp, name: string, o: Opt = {}): Prim {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const z: V3 = [d[0] / l, d[1] / l, d[2] / l];
  // a frame whose local z runs along the strut
  const ref: V3 = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const x0: V3 = [
    ref[1] * z[2] - ref[2] * z[1],
    ref[2] * z[0] - ref[0] * z[2],
    ref[0] * z[1] - ref[1] * z[0],
  ];
  const xl = Math.hypot(x0[0], x0[1], x0[2]) || 1;
  const x: V3 = [x0[0] / xl, x0[1] / xl, x0[2] / xl];
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return P(
    'cap',
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    [r, l / 2, 0],
    ramp,
    name,
    { ...extra(o), rot: [x, y, z] },
  );
}

/** Turn and move primitives (about the origin, then by t). */
export const place = (ps: readonly Prim[], yaw: number, t: V3 = [0, 0, 0]): Prim[] =>
  xform(ps, rotZ(yaw), t);
/** Tilt about the east-west axis (pitch) then turn. */
export const tilt = (ps: readonly Prim[], pitch: number): Prim[] =>
  xform(ps, rotY(pitch), [0, 0, 0]);
export { I3 };

export interface RenderOpt {
  /** The frame (default MODEL). */
  frame?: { w: number; h: number; ax: number; ay: number };
  /** Contact shadow radii in plan px (none when 0). */
  shadow?: [number, number];
  /** Shift the shadow (plan px). */
  shadowAt?: [number, number];
  /** Paint under the model, after the shadow (crop rows, a pit, a pad's markings). */
  under?: (b: PixelBuffer) => void;
  /** Paint over the model (markings, lights). */
  over?: (b: PixelBuffer) => void;
  /** Default yaw applied to the primitives. */
  yaw?: number;
  /** Raise the whole model (hovering craft), units. */
  lift?: number;
}

/** Render a model into its frame: contact shadow, the `under` paint, the rig pass, the `over` paint. */
export function renderModel(ps: readonly Prim[], o: RenderOpt = {}): PixelBuffer {
  const f = o.frame ?? AF.model;
  const b = new PixelBuffer(f.w, f.h);
  const [rx, ry] = o.shadow ?? [0, 0];
  if (rx > 0) {
    const [sx, sy] = o.shadowAt ?? [0, 0];
    planDisc(b, f.ax + sx, f.ay + sy * 0.75, rx, ry, SHADOW);
  }
  o.under?.(b);
  const prims = place(ps, o.yaw ?? YAW, [0, 0, o.lift ?? 0]);
  const m = renderPrims(prims, { w: f.w, h: f.h, ox: f.ax, oy: f.ay, cam: EDEN_CAM, steps: 220 });
  b.blit(m, 0, 0);
  o.over?.(b);
  return b;
}

/** The screen pixel of a model-space point after the default yaw (for `over` paint). */
export function screenOf(
  p: V3,
  o: { yaw?: number; frame?: { ax: number; ay: number } } = {},
): { x: number; y: number } {
  const f = o.frame ?? AF.model;
  const a = o.yaw ?? YAW;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // rotZ(a) as columns [c, s, 0], [-s, c, 0], [0, 0, 1]
  const x = c * p[0] - s * p[1];
  const y = s * p[0] + c * p[1];
  return { x: Math.floor(f.ax + x), y: Math.floor(f.ay + y * 0.75 - p[2] * Math.sqrt(1 - 0.5625)) };
}
