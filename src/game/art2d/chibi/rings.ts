/** Helpers for the elliptical rings that build the torso, coats, belts and bands. */
import type { Pt, Pt3, Shape } from './geom';
import { polyShape } from './geom';
import type { Ring, Rig } from './rig';
import { ringPt } from './rig';

const TAU = Math.PI * 2;

/** Is the ring surface at angle th facing the camera? */
export function ringFacing(rig: Rig, r: Ring, th: number): boolean {
  return Math.cos(th) * rig.v.sa * r.W + Math.sin(th) * rig.v.ca * r.D > 1e-6;
}

/** Angles of the camera-facing half of the ring, ordered from the left silhouette tangent to the right. */
export function nearThetas(rig: Rig, r: Ring, n = 9): number[] {
  const A = r.D * rig.v.ca;
  const B = r.W * rig.v.sa;
  const delta = Math.atan2(B, A);
  const thR = -delta;
  const mid = thR + Math.PI / 2;
  const up = ringFacing(rig, r, mid);
  const out: number[] = [];
  // Increasing from thR (right tangent) by PI is one half; decreasing by PI is the other.
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    out.push(up ? thR + Math.PI * (1 - s) : thR - Math.PI * (1 - s));
  }
  return out;
}

/** The far half of the ring, ordered right to left. */
export function farThetas(rig: Rig, r: Ring, n = 9): number[] {
  const A = r.D * rig.v.ca;
  const B = r.W * rig.v.sa;
  const delta = Math.atan2(B, A);
  const thR = -delta;
  const mid = thR + Math.PI / 2;
  const up = ringFacing(rig, r, mid);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    out.push(up ? thR - Math.PI * s : thR + Math.PI * s);
  }
  return out;
}

export function wrap(th: number): number {
  let t = th % TAU;
  if (t > Math.PI) t -= TAU;
  if (t <= -Math.PI) t += TAU;
  return t;
}

export function ringPts(rig: Rig, r: Ring, thetas: readonly number[]): Pt3[] {
  return thetas.map((t) => ringPt(rig, r, t));
}

/** Silhouette of a lofted body through the rings (top to bottom): sides, near bottom arc, far top arc. */
export function loftShape(rig: Rig, rings: readonly Ring[], round = 0.7): Shape {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (const r of rings) {
    const A = r.D * rig.v.ca;
    const B = r.W * rig.v.sa;
    const delta = Math.atan2(B, A);
    left.push(ringPt(rig, r, Math.PI - delta));
    right.push(ringPt(rig, r, -delta));
  }
  const top = rings[0]!;
  const bot = rings[rings.length - 1]!;
  const pts: Pt[] = [];
  const farTop = ringPts(rig, top, farThetas(rig, top, 6));
  const nearBot = ringPts(rig, bot, nearThetas(rig, bot, 6));
  pts.push(...farTop.slice().reverse()); // left -> right across the back of the neck
  pts.push(...right); // down the right side
  pts.push(...nearBot.slice().reverse()); // right -> left along the near bottom edge
  pts.push(...left.slice().reverse()); // up the left side
  return polyShape(dedupe(pts), round);
}

function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 0.15) out.push(p);
  }
  return out;
}

/**
 * A band around the body between two heights (fully around: the visible part is drawn), or only over
 * the front arc `front` radians either side of the chest line (an apron). Heights are spine heights.
 */
export function bandShape(
  rig: Rig,
  hBot: number,
  hTop: number,
  o: { growBot?: number; growTop?: number; front?: number; frontBot?: number } = {},
): Shape | null {
  const top = rig.ring(hTop, o.growTop ?? 0);
  const bot = rig.ring(hBot, o.growBot ?? 0);
  const mid = rig.ring((hTop + hBot) / 2);
  const th = nearThetas(rig, mid, 12).filter((t) => {
    if (o.front === undefined) return true;
    return Math.abs(wrap(t)) <= Math.max(o.front, o.frontBot ?? o.front);
  });
  if (th.length < 2) return null;
  const tTop = th.filter((t) => o.front === undefined || Math.abs(wrap(t)) <= o.front);
  const tBot = th.filter(
    (t) => o.front === undefined || Math.abs(wrap(t)) <= (o.frontBot ?? o.front),
  );
  if (tTop.length < 2 || tBot.length < 2) return null;
  const pts = [...ringPts(rig, top, tTop), ...ringPts(rig, bot, tBot).reverse()];
  return polyShape(pts, 0);
}

/** A point on the front (or back) surface of the torso: `lamb` in -1..1 across the width, spine height h. */
export function torsoPt(rig: Rig, h: number, lamb: number, back = false): Pt3 {
  const r = rig.ring(h);
  const th = Math.asin(Math.max(-1, Math.min(1, lamb)));
  return ringPt(rig, r, back ? Math.PI - th : th);
}
