/** Where the ending's picture and its marks land on a screen (pure). */
import { CARD_ART_PX, ENDING, ENDING_CORE, ENDING_TEXT } from './art';

/** The line over Act I's ending buttons: "to be continued" only where there is nothing to continue with yet. */
export const actOneClosingKey = (canBegin: boolean): string =>
  canBegin ? 'campaign.ending.on' : 'campaign.ending.tbc';

/** Wider than this, the picture is shown whole. */
const WIDE = (ENDING.w / ENDING.h) * 1.5;

/**
 * Act II's pages (M4g): pixel art at whole device px per art px. A tall screen is covered, as above; a wide one
 * shows the whole picture in the middle, so the words in its sky stay on screen.
 */
export function actTwoEndingLayout(
  w: number,
  h: number,
  dpr: number,
): { k: number; x: number; y: number; text: { x: number; y: number; w: number } } {
  const wide = w / h > WIDE;
  const unit = CARD_ART_PX * dpr;
  const fit = wide ? h / ENDING.h : Math.max(w / ENDING.w, h / ENDING.h);
  const k = Math.max(1, (wide ? Math.floor : Math.ceil)(fit * unit - 1e-6)) / unit;
  const x = (w - ENDING.w * k) / 2;
  const y = h - ENDING.h * k;
  const tw = Math.min(w - 32, Math.max(280, Math.min(ENDING_TEXT.w * k, 420)));
  return {
    k,
    x,
    y,
    // the whole picture on a wide screen: its sky is short, so the words start higher in it
    text: { x: (w - tw) / 2, y: Math.max(24, y + (wide ? 60 : ENDING_TEXT.y) * k), w: tw },
  };
}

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

/**
 * Act I's ending on this screen: it covers a tall one, and on a wide one the whole picture stands in the middle, as
 * Act II's does. Covering a wide screen left the sky, and every word in it, above the top edge.
 */
export function actOneEndingLayout(
  w: number,
  h: number,
  dpr: number,
): ReturnType<typeof endingLayout> {
  const L = endingLayout(w, h);
  if (w / h > WIDE) {
    const { k, x, y, text } = actTwoEndingLayout(w, h, dpr);
    return { k, x, y, text, core: { x: x + ENDING_CORE.x * k, y: y + ENDING_CORE.y * k } };
  }
  return { ...L, text: { ...L.text, y: Math.max(24, L.text.y) } };
}
