/** A point-defence mount, small: part of the hull's own paint, and a picture for the rooms that have one. */
import type { PixelBuffer } from '../buffer';
import { OUTLINE, TRANSPARENT } from '../palette';
import { Plater } from './plater';

export function mount(p: Plater, x: number, y: number): void {
  p.box(x - 10, y - 6, 20, 7, 2);
  p.box(x - 7, y - 14, 14, 9, 3);
  p.tube(x + 6, x + 24, y - 11, 1);
}

/** The picture: the middle of the mount's foot is at (ax, ay). */
export const MOUNT = { w: 56, h: 26, ax: 18, ay: 21 } as const;
export function mountPicture(): PixelBuffer {
  const p = new Plater(MOUNT.w, MOUNT.h, MOUNT.ax, MOUNT.ay);
  mount(p, 0, 0);
  outline(p);
  return p.b;
}

/** One dark px round everything. */
export function outline(p: Plater): void {
  const { px } = p.b;
  const { w, h } = p;
  const add: number[] = [];
  for (let i = 0; i < px.length; i++) {
    if (px[i] !== TRANSPARENT) continue;
    const x = i % w;
    if ((x > 0 && px[i - 1]) || (x < w - 1 && px[i + 1]) || (i >= w && px[i - w]) || (i < w * (h - 1) && px[i + w])) add.push(i); // prettier-ignore
  }
  for (const i of add) px[i] = OUTLINE;
}
