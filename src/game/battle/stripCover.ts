/** Health strips under the controls (pure, no Phaser). All rectangles in screen units. */
import type { Rect } from './landmark';

export interface Box {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** The part (0..1) of a strip that lies under a control. */
export function coveredShare(box: Box, rects: readonly Rect[]): number {
  const area = (box.r - box.l) * (box.b - box.t);
  if (area <= 0) return 0;
  let under = 0;
  for (const c of rects) {
    const w = Math.min(box.r, c.x + c.w) - Math.max(box.l, c.x);
    const h = Math.min(box.b, c.y + c.h) - Math.max(box.t, c.y);
    if (w > 0 && h > 0) under += w * h;
  }
  return Math.min(1, under / area);
}

/** Past this share of it covered, another unit's strip is put away; less than that and it shows what it can. */
export const STRIP_HIDE_SHARE = 0.6;

const overlapArea = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
  Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

/**
 * Which of a strip's places to take, in the order of preference: the first that is on no other strip and over no other
 * unit's face; failing that, clear of the strips and over as little face as can be. Strips come first, since a strip
 * under another cannot be read at all.
 */
export function pickPlace(
  places: readonly Box[],
  strips: readonly Box[],
  faces: readonly Box[],
): number {
  let best = 0;
  let bestScore = Infinity;
  for (const [i, box] of places.entries()) {
    const onStrip = strips.reduce((sum, s) => sum + overlapArea(box, s), 0);
    const onFace = faces.reduce((sum, f) => sum + overlapArea(box, f), 0);
    const score = onStrip * 1000 + onFace;
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
    if (score === 0) break;
  }
  return best;
}

const GAP = 2;

/**
 * The smallest move that takes the selected soldier's strip clear of every control, staying inside `area`.
 * No move when it is clear already, or when there is nowhere to go.
 */
export function clearShift(box: Box, rects: readonly Rect[], area: Rect): { x: number; y: number } {
  const none = { x: 0, y: 0 };
  if (coveredShare(box, rects) === 0) return none;
  const xs = [0];
  const ys = [0];
  for (const c of rects) {
    xs.push(c.x + c.w + GAP - box.l, c.x - GAP - box.r);
    ys.push(c.y + c.h + GAP - box.t, c.y - GAP - box.b);
  }
  let best = none;
  let bestD = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const to = { l: box.l + x, r: box.r + x, t: box.t + y, b: box.b + y };
      if (to.l < area.x || to.r > area.x + area.w || to.t < area.y || to.b > area.y + area.h)
        continue;
      if (coveredShare(to, rects) > 0) continue;
      const d = x * x + y * y;
      if (d < bestD) {
        best = { x, y };
        bestD = d;
      }
    }
  }
  return best;
}
