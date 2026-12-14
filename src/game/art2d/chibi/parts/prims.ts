/**
 * Small 3D primitives for gear that is not part of the body rig (weapons, packs, Vael shells): a primitive is
 * defined by points in body-local `Local3` space (f forward, u up, l lateral), projected by whatever
 * projection the caller passes, sorted far to near and painted with the kit's `paint` (outline, flat fill,
 * one shade, one highlight). Because everything is projected from 3D, a rifle or a drone looks right in every
 * view without per-view art.
 */
import type { Ctx, PaintOpts, Pt, Pt3 } from '../geom';
import {
  capsuleShape,
  circleShape,
  hull,
  ngonShape,
  paint,
  polyShape,
  slabShape,
  strokeLine,
} from '../geom';
import type { Local3 } from '../space';
import { BODY } from '../rig';

export type Proj = (p: Local3) => Pt3;

interface Base {
  col: number;
  o?: PaintOpts;
  /** Added to the sort depth (draw a decal after the part it sits on). */
  bias?: number;
}
export interface HullPrim extends Base {
  k: 'hull';
  pts: readonly Local3[];
  round?: number;
}
export interface CapPrim extends Base {
  k: 'cap';
  a: Local3;
  b: Local3;
  r0: number;
  r1: number;
}
export interface DotPrim extends Base {
  k: 'dot';
  c: Local3;
  r: number;
}
export interface LinePrim {
  k: 'line';
  pts: readonly Local3[];
  col: number;
  w: number;
  bias?: number;
  smooth?: boolean;
  outline?: boolean;
  alpha?: number;
}
export type Prim = HullPrim | CapPrim | DotPrim | LinePrim;

/** An orthonormal frame in body space: `at(x, y, z)` maps frame coordinates (x forward along ex) to body space. */
export interface Frame {
  o: Local3;
  ex: Local3;
  ey: Local3;
  ez: Local3;
}

export function frameAt(o: Local3, ex: Local3, ey: Local3, ez: Local3): Frame {
  return { o, ex, ey, ez };
}

/** A frame whose x axis points along the facing, pitched up by `pitch` and yawed toward +l by `yaw`. */
export function gunFrame(o: Local3, pitch: number, yaw: number): Frame {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return {
    o,
    ex: { f: cp * cy, u: sp, l: cp * sy },
    ey: { f: -sp * cy, u: cp, l: -sp * sy },
    ez: { f: -sy, u: 0, l: cy },
  };
}

export function at(fr: Frame, x: number, y: number, z: number): Local3 {
  return {
    f: fr.o.f + x * fr.ex.f + y * fr.ey.f + z * fr.ez.f,
    u: fr.o.u + x * fr.ex.u + y * fr.ey.u + z * fr.ez.u,
    l: fr.o.l + x * fr.ex.l + y * fr.ey.l + z * fr.ez.l,
  };
}

/** A rounded box centred at (x, y, z) of the frame with half-sizes (hx, hy, hz). */
export function box(
  fr: Frame,
  x: number,
  y: number,
  z: number,
  hx: number,
  hy: number,
  hz: number,
  col: number,
  o?: PaintOpts,
  round = 0.25,
): HullPrim {
  const pts: Local3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) pts.push(at(fr, x + sx * hx, y + sy * hy, z + sz * hz));
  return { k: 'hull', pts, col, o, round };
}

/** A tapered rod between two frame points. */
export function rod(
  fr: Frame,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  r0: number,
  r1: number,
  col: number,
  o?: PaintOpts,
): CapPrim {
  return { k: 'cap', a: at(fr, ...a), b: at(fr, ...b), r0, r1, col, o };
}

export function ball(c: Local3, r: number, col: number, o?: PaintOpts): DotPrim {
  return { k: 'dot', c, r, col, o };
}

/** An ellipsoid (axes along the frame) as the hull of three great circles. */
export function ellipsoid(
  fr: Frame,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  col: number,
  o?: PaintOpts,
): HullPrim {
  const pts: Local3[] = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    pts.push(at(fr, x + rx * c, y + ry * s, z));
    pts.push(at(fr, x + rx * c, y, z + rz * s));
    pts.push(at(fr, x, y + ry * c, z + rz * s));
  }
  return { k: 'hull', pts, col, o, round: 0.6 };
}

function depthOf(p: Prim, proj: Proj): number {
  const bias = p.bias ?? 0;
  switch (p.k) {
    case 'hull': {
      let s = 0;
      for (const q of p.pts) s += proj(q).z;
      return s / p.pts.length + bias;
    }
    case 'cap':
      return (proj(p.a).z + proj(p.b).z) / 2 + bias;
    case 'dot':
      return proj(p.c).z + bias;
    case 'line': {
      let s = 0;
      for (const q of p.pts) s += proj(q).z;
      return s / p.pts.length + bias;
    }
  }
}

/** Paints primitives far to near. */
export function paintPrims(ctx: Ctx, proj: Proj, prims: readonly Prim[]): void {
  const order = prims
    .map((p, i) => ({ p, i, z: depthOf(p, proj) }))
    .sort((a, b) => a.z - b.z || a.i - b.i);
  for (const { p } of order) {
    switch (p.k) {
      case 'hull': {
        const pts: Pt[] = p.pts.map(proj);
        paint(ctx, polyShape(hull(pts), p.round ?? 0.05), p.col, { k: 1, h: 0.8, lw: 1, ...p.o });
        break;
      }
      case 'cap': {
        // hard-edged by default; organic parts (the Vael) ask for soft round ends
        const soft = (p.o as { soft?: boolean } | undefined)?.soft;
        const sh = soft
          ? capsuleShape(proj(p.a), proj(p.b), p.r0, p.r1)
          : slabShape(proj(p.a), proj(p.b), p.r0, p.r1, 0.35);
        paint(ctx, sh, p.col, {
          k: 0.9,
          h: 0.7,
          lw: 1,
          ...p.o,
        });
        break;
      }
      case 'dot': {
        const c = proj(p.c);
        const soft = (p.o as { soft?: boolean } | undefined)?.soft;
        const sh = soft ? circleShape(c.x, c.y, p.r) : ngonShape(c.x, c.y, p.r, 8, Math.PI / 8);
        paint(ctx, sh, p.col, { k: 0.9, h: 0.7, lw: 1, ...p.o });
        break;
      }
      case 'line': {
        strokeLine(ctx, p.pts.map(proj), p.col, p.w, {
          smooth: p.smooth,
          outline: p.outline,
          alpha: p.alpha,
        });
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- arm solver

export interface ArmSol {
  sh: number;
  el: number;
  abd: number;
}

/** Hand position of the rig's arm model for given angles (mirrors solveRig). */
export function armHand(
  shoulder: Local3,
  side: 1 | -1,
  a: ArmSol,
  body: { upperArm: number; foreArm: number } = BODY,
): { elbow: Local3; hand: Local3 } {
  const UPPER = body.upperArm;
  const FORE = body.foreArm;
  const abd = Math.sin(a.abd);
  const elbow: Local3 = {
    f: shoulder.f + UPPER * Math.sin(a.sh),
    u: shoulder.u - UPPER * Math.cos(a.sh),
    l: shoulder.l + side * UPPER * abd,
  };
  const fa = a.sh + a.el;
  const hand: Local3 = {
    f: elbow.f + FORE * Math.sin(fa),
    u: elbow.u - FORE * Math.cos(fa),
    l: elbow.l + side * FORE * abd * 0.5,
  };
  return { elbow, hand };
}

/** Finds arm angles that put the hand on `target` (elbows kept low and in). Deterministic grid search. */
export function solveArm(
  shoulder: Local3,
  side: 1 | -1,
  target: Local3,
  body: { upperArm: number; foreArm: number } = BODY,
): ArmSol {
  let best: ArmSol = { sh: 0.1, el: 0.2, abd: 0.1 };
  let bestE = Infinity;
  const score = (a: ArmSol): number => {
    const { elbow, hand } = armHand(shoulder, side, a, body);
    const d = Math.hypot(hand.f - target.f, hand.u - target.u, hand.l - target.l);
    // prefer the elbow below the shoulder line and not far out sideways
    const high = Math.max(0, elbow.u - shoulder.u + 2);
    const out = Math.max(0, (elbow.l - shoulder.l) * side);
    return d + 0.06 * high + 0.04 * out + 0.02 * Math.abs(a.abd);
  };
  const search = (
    s0: number,
    s1: number,
    e0: number,
    e1: number,
    b0: number,
    b1: number,
    n: number,
  ) => {
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n; k++) {
          const a: ArmSol = {
            sh: s0 + ((s1 - s0) * i) / n,
            el: e0 + ((e1 - e0) * j) / n,
            abd: b0 + ((b1 - b0) * k) / n,
          };
          const e = score(a);
          if (e < bestE) {
            bestE = e;
            best = a;
          }
        }
  };
  search(-0.8, 2.6, 0, 2.6, -1.3, 0.8, 24);
  const s = 0.14;
  search(
    best.sh - s,
    best.sh + s,
    Math.max(0, best.el - s),
    best.el + s,
    best.abd - s,
    best.abd + s,
    10,
  );
  return best;
}
