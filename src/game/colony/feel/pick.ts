/** Who a press picks up. Pure: the scene hands over where everyone stands and how fast each is walking. */
import { COLONIST_H, COLONIST_W } from '../art';

/** How long ago a walker may still be reached where they were: the eye aims, then the finger lands. */
export const TRAIL_S = 0.3;

export interface Pickable {
  id: string;
  /** Their feet, in world pixels. */
  x: number;
  y: number;
  /** World pixels a second along the floor: below 0 going left, 0 when not walking. */
  vx: number;
}

/**
 * The person under a world point at this zoom, if any: the one standing nearest under the press, and failing that the
 * walker who passed nearest to it in the last `TRAIL_S`. Reach is 22 screen px to each side, 44 up from the feet.
 */
export function pickPerson(
  people: Iterable<Pickable>,
  wx: number,
  wy: number,
  zoom: number,
): string | null {
  const hw = Math.max(COLONIST_W / 2, 22 / zoom);
  const hh = Math.max(COLONIST_H, 44 / zoom);
  let best: string | null = null;
  let bestD = Infinity;
  let trailing: string | null = null;
  let trailD = Infinity;
  for (const p of people) {
    if (wy > p.y + 6 / zoom || wy < p.y - hh) continue;
    const dx = wx - p.x;
    const d = Math.abs(dx);
    if (d <= hw) {
      if (d < bestD) [best, bestD] = [p.id, d];
    } else if (dx * p.vx < 0 && d <= hw + Math.abs(p.vx) * TRAIL_S) {
      // behind them, where they have just been
      if (d < trailD) [trailing, trailD] = [p.id, d];
    }
  }
  return best ?? trailing;
}
