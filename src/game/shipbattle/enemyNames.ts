/**
 * Where the names of the enemy's five rooms go. A name tells the player what a shot is aimed at, so it may never stand
 * on, or nearer to, any room but its own, however small the enemy is drawn. Pure: `EnemyView` draws what this says.
 */
import type { Rect } from '../colony/layout';

/** A name's box: `x` its middle, `y` its top. The bar of the room's state is part of its height. */
export interface NameSpot {
  x: number;
  y: number;
  w: number;
}

const middle = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** How far a point is from an opening; nought inside it. */
const away = (r: Rect, x: number, y: number): number =>
  Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));

/** Whether a name at `c` could be read as belonging to a room other than `i`. */
export function namesAnother(rooms: readonly Rect[], i: number, c: NameSpot, h: number): boolean {
  const own = rooms[i]!;
  return rooms.some((r, j) => {
    if (j === i) return false;
    const over = Math.min(r.y + r.h, c.y + h) - Math.max(r.y, c.y);
    const across = Math.min(r.x + r.w, c.x + c.w / 2) - Math.max(r.x, c.x - c.w / 2);
    if (over > h * 0.35 && across > Math.min(c.w, r.w) * 0.35) return true;
    return away(r, c.x, c.y + h / 2) < away(own, c.x, c.y + h / 2);
  });
}

/**
 * The place for room `i`'s name, `w` by `h`: under its opening, else over it, else a little off to either side, clear of
 * the names already `placed` and of the weapons' numbers on the openings' top edges. It covers a number's place
 * only when nowhere else is free, and with no room at all it stands on its own opening.
 */
export function enemyNameSpot(
  rooms: readonly Rect[],
  i: number,
  w: number,
  h: number,
  placed: readonly NameSpot[],
  area: Rect,
): NameSpot {
  const r = rooms[i]!;
  const { x } = middle(r);
  const under = r.y + r.h + 2;
  const over = r.y - h - 2;
  const at = (cx: number, y: number): NameSpot => ({
    x: Math.min(Math.max(cx, area.x + w / 2), area.x + area.w - w / 2),
    y: Math.min(Math.max(y, area.y), area.y + area.h - h),
    w,
  });
  const clear = (c: NameSpot, of: readonly NameSpot[]) =>
    of.every((p) => Math.abs(p.x - c.x) >= (p.w + w) / 2 + 2 || Math.abs(p.y - c.y) >= h);
  const numbers = rooms.map((o) => ({ x: middle(o).x, y: o.y - h / 2, w: h }));
  const rows = [under, over, under + h, over - h, under + h * 2, over - h * 2];
  const near = [0, -w * 0.55, w * 0.55, -w, w, -w * 1.6, w * 1.6]
    .flatMap((dx) => rows.map((y) => at(x + dx, y)))
    .concat(
      [-1, 1].flatMap((side) =>
        [0, 0.5, 1].map((f) => at(x + side * (r.w / 2 + w / 2 + 3), r.y + (r.h - h) * f)),
      ),
    )
    .filter((c) => !namesAnother(rooms, i, c, h));
  const own = [r.y + r.h - h, middle(r).y - h / 2, r.y].map((y) => at(x, y));
  /** The nearest of the places clear of the names, and of the numbers too when `all`. */
  const nearest = (all: boolean): NameSpot | null => {
    let best: NameSpot | null = null;
    let least = Infinity;
    for (const c of near) {
      if (!clear(c, placed) || (all && !clear(c, numbers))) continue;
      const cost = away(r, c.x, c.y + h / 2) + Math.abs(c.x - x) * 0.3;
      if (cost < least - 0.01) [best, least] = [c, cost];
    }
    return best;
  };
  return nearest(true) ?? nearest(false) ?? own.find((c) => clear(c, placed)) ?? own[0]!;
}

/** The scale and place of an enemy `d` in its area: whole device px per art px when that costs little size. */
export function enemyPlace(
  d: { w: number; h: number },
  area: Rect,
  dpr: number,
): { k: number; x: number; y: number } {
  const fit = Math.min(area.w / (d.w + 90), (area.h - 30) / d.h, 1.5);
  const crisp = Math.floor(fit * dpr * 2) / (dpr * 2);
  const k = crisp > fit * 0.86 ? crisp : fit;
  return {
    k,
    x: Math.round(area.x + (area.w - d.w * k) / 2 + 18 * k),
    y: Math.round(area.y + (area.h - 30 - d.h * k) / 2 + 8),
  };
}
