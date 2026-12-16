/** Where the ending's picture and its marks land on a screen (pure). */
import { ENDING, ENDING_CORE, ENDING_TEXT } from './art';

/** Where the picture and its marks land on a screen: it covers the screen, anchored at the bottom. */
export function endingLayout(
  w: number,
  h: number,
): {
  k: number;
  x: number;
  y: number;
  core: { x: number; y: number };
  text: { x: number; y: number; w: number };
} {
  const k = Math.max(w / ENDING.w, h / ENDING.h);
  const x = (w - ENDING.w * k) / 2;
  const y = h - ENDING.h * k;
  return {
    k,
    x,
    y,
    core: { x: x + ENDING_CORE.x * k, y: y + ENDING_CORE.y * k },
    text: { x: x + ENDING_TEXT.x * k, y: y + ENDING_TEXT.y * k, w: ENDING_TEXT.w * k },
  };
}
