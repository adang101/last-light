/**
 * The opening view of a boss battle (M4g, pure): a turn of the camera and a zoom that show the squad and the whole
 * boss at once, clear of the controls and the minimap in the top-left corner.
 */
import { gridToScreen, type GridDims, type Rotation } from './iso';

export interface FramePoint {
  /** The grid point under the figure's feet. */
  gx: number;
  gy: number;
  /** How far its picture reaches from the feet, in board px. */
  half: number;
  up: number;
  down: number;
}

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Frame {
  rotation: Rotation;
  level: 1 | 2 | 3;
  /** The board point to put in the middle of the area. */
  view: { x: number; y: number };
}

const MARGIN = 6;
const STEPS = 6;

const overlaps = (a: FrameRect, b: FrameRect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * The closest zoom (then the smallest turn) at which every figure is inside `area` and under none of `avoid`, or null
 * when no view does that (the camera then stays on the squad).
 */
export function openingFrame(
  points: readonly FramePoint[],
  area: FrameRect,
  avoid: readonly FrameRect[],
  dims: GridDims,
  scaleOf: (level: 1 | 2 | 3) => number,
  from: Rotation = 0,
): Frame | null {
  if (points.length === 0) return null;
  const turns = [0, 1, 2, 3].map((k) => ((from + k) % 4) as Rotation);
  const boxes = (rot: Rotation): FrameRect[] =>
    points.map((p) => {
      const at = gridToScreen(p.gx, p.gy, 0, rot, dims);
      return { x: at.x - p.half, y: at.y - p.up, w: p.half * 2, h: p.up + p.down };
    });
  const span = (bs: readonly FrameRect[]) => {
    const x = Math.min(...bs.map((b) => b.x));
    const y = Math.min(...bs.map((b) => b.y));
    return {
      x,
      y,
      w: Math.max(...bs.map((b) => b.x + b.w)) - x,
      h: Math.max(...bs.map((b) => b.y + b.h)) - y,
    };
  };
  for (const level of [2, 1] as const) {
    const s = scaleOf(level);
    for (const rotation of turns) {
      const bs = boxes(rotation);
      const all = span(bs);
      const centre = { x: all.x + all.w / 2, y: all.y + all.h / 2 };
      const slackX = (area.w - MARGIN * 2 - all.w * s) / 2;
      const slackY = (area.h - MARGIN * 2 - all.h * s) / 2;
      if (slackX < 0 || slackY < 0) continue;
      // slide the group within the room there is, the middle first, until nothing is under a control
      const slides = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS)
        .flatMap((k) => [k, -k])
        .filter((k, i, a) => a.indexOf(k) === i);
      for (const ky of slides) {
        for (const kx of slides) {
          const dx = kx * slackX;
          const dy = ky * slackY;
          const onScreen = bs.map((b) => ({
            x: area.x + area.w / 2 + (b.x - centre.x) * s + dx,
            y: area.y + area.h / 2 + (b.y - centre.y) * s + dy,
            w: b.w * s,
            h: b.h * s,
          }));
          if (onScreen.every((b) => avoid.every((a) => !overlaps(a, b)))) {
            return { rotation, level, view: { x: centre.x - dx / s, y: centre.y - dy / s } };
          }
        }
      }
    }
  }
  return null;
}
