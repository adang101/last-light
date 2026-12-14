/**
 * Body-local 3D space and the view projection shared by every figure (humans and Vael).
 *
 * A point is `Local3` = (f forward, u up, l lateral); lateral +1 is the figure's own right, the side nearest the
 * camera in the side view. A view is a facing angle `a` (0 = faces screen right, PI/2 = faces the camera,
 * negative = faces away). A point projects to x = f cos a - l sin a, depth z = f sin a + l cos a (bigger is
 * nearer) and y = -u + pitch * z: the camera looks down a little, so nearer things sit a little lower.
 */
import type { Pt3 } from './geom';
import type { View } from './types';
import { VIEW_ANGLE } from './types';

export const PITCH_BODY = 0.2;
export const PITCH_HEAD = 0.12;

export interface Local3 {
  f: number;
  u: number;
  l: number;
}

export interface View3 {
  a: number;
  ca: number;
  sa: number;
}

export function viewOf(view: View | number): View3 {
  const a = typeof view === 'number' ? view : VIEW_ANGLE[view];
  return { a, ca: Math.cos(a), sa: Math.sin(a) };
}

export function project(v: View3, p: Local3, pitch = PITCH_BODY): Pt3 {
  const z = p.f * v.sa + p.l * v.ca;
  return { x: p.f * v.ca - p.l * v.sa, y: -p.u + pitch * z, z };
}
