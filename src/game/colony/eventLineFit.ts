/** Where the recent-events line may stand without covering a button (pure, no Phaser). Screen units. */
import type { Rect } from './layout';

/** Narrower than this and the line is better not shown than squeezed. */
export const EVENT_MIN_W = 150;

const meets = (a: Rect, b: Rect): boolean =>
  b.w > 0 && b.h > 0 && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * The width the line may take at (`x`, `y`): `maxW` when nothing is in its way, else what is free to the left of the
 * buttons it would cover, and null when that is not enough. `heightAt` says how tall it stands at a width.
 */
export function eventLineWidth(
  x: number,
  y: number,
  maxW: number,
  heightAt: (width: number) => number,
  buttons: readonly Rect[],
): number | null {
  let w = maxW;
  for (;;) {
    const box = { x, y, w, h: heightAt(w) };
    const hit = buttons.filter((b) => meets(box, b));
    if (hit.length === 0) return w;
    const narrower = Math.min(...hit.map((b) => b.x)) - x - 6;
    if (narrower < EVENT_MIN_W || narrower >= w) return null;
    w = narrower;
  }
}
