/**
 * The arrow keys' cursor over things that are no buttons (M4h): rooms, hexes, tiles and units. Each view offers one;
 * `mirror.ts` draws the focus ring where it says and reads its words.
 */
import type { Rect } from './model';

export interface CursorSpot {
  label: string;
  rect: Rect;
}

export interface BoardCursor {
  /** Step one way (screen directions: -1, 0 or 1). Null when this view has nothing to step over now. */
  move(dx: number, dy: number): CursorSpot | null;
  /** Act on the spot; false when the key is not the cursor's (nothing is picked), so the game may have it. */
  press(): boolean;
  /** Where the spot is now (the camera may have moved), or null when there is none. */
  spot(): CursorSpot | null;
  clear(): void;
}

const KEY = 'a11y.cursor';

interface Holder {
  data: { get(key: string): unknown; set(key: string, value: unknown): unknown };
}

export function setCursor(scene: unknown, cursor: BoardCursor): void {
  (scene as Holder).data?.set(KEY, cursor);
}

export function cursorOf(scene: unknown): BoardCursor | null {
  return ((scene as Holder).data?.get(KEY) as BoardCursor | undefined) ?? null;
}

/**
 * The item of `items` that lies in a direction from `from`: the nearest one ahead, favouring those straight ahead.
 * From nothing, the one nearest `home`. Null when there is none that way.
 */
export function step<T>(
  items: readonly T[],
  from: T | null,
  at: (item: T) => { x: number; y: number },
  dx: number,
  dy: number,
  home: { x: number; y: number },
): T | null {
  const origin = from === null ? home : at(from);
  let best: T | null = null;
  let score = Infinity;
  for (const item of items) {
    if (item === from) continue;
    const p = at(item);
    const ahead = (p.x - origin.x) * dx + (p.y - origin.y) * dy;
    const aside = Math.abs((p.x - origin.x) * dy) + Math.abs((p.y - origin.y) * dx);
    const s = from === null ? Math.hypot(p.x - home.x, p.y - home.y) : ahead + aside * 2;
    if ((from === null || (ahead > 0.5 && aside <= ahead * 2)) && s < score) {
      score = s;
      best = item;
    }
  }
  return best;
}
