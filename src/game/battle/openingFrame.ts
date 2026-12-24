/**
 * The first sighting of a boss (M4g, pure): a zoom and a pan that show the squad and the whole boss at once, clear of the controls and the minimap in the top-left corner.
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
  level: 1 | 2 | 3;
  /** The board point to put in the middle of the area. */
  view: { x: number; y: number };
}

const MARGIN = 6;
const STEPS = 6;

const overlaps = (a: FrameRect, b: FrameRect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * The closest of `levels` at which every figure is inside `area` and under none of `avoid`, or null when none does
 * that (the camera then stays on the squad). The board is never turned for it: `rotation` is the player's.
 */
export function openingFrame(
  points: readonly FramePoint[],
  area: FrameRect,
  avoid: readonly FrameRect[],
  dims: GridDims,
  scaleOf: (level: 1 | 2 | 3) => number,
  rotation: Rotation = 0,
  levels: readonly (1 | 2 | 3)[] = [2, 1],
): Frame | null {
  if (points.length === 0) return null;
  const boxes = (): FrameRect[] =>
    points.map((p) => {
      const at = gridToScreen(p.gx, p.gy, 0, rotation, dims);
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
  for (const level of levels) {
    const s = scaleOf(level);
    {
      const bs = boxes();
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
            return { level, view: { x: centre.x - dx / s, y: centre.y - dy / s } };
          }
        }
      }
    }
  }
  return null;
}

/**
 * The one framing a boss gets: the first time the squad really sees it, at the zoom the player chose if they chose
 * one. A sighting is spent whether or not a view could hold both.
 */
export class FirstSighting {
  private spent = false;
  private chosen: 1 | 2 | 3 | null = null;

  /** The player picked a zoom: it is theirs from now on. */
  choose(level: 1 | 2 | 3): void {
    this.chosen = level;
  }

  take(seen: boolean, build: (levels: readonly (1 | 2 | 3)[]) => Frame | null): Frame | null {
    if (this.spent || !seen) return null;
    this.spent = true;
    return build(this.chosen ? [this.chosen] : [2, 1]);
  }
}
