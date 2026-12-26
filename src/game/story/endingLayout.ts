/** Where the ending's picture and its marks land on a screen (pure). */
import { CARD_ART_PX, ENDING, ENDING_CORE, ENDING_TEXT } from './art';

/** The line over Act I's ending buttons: "to be continued" only where there is nothing to continue with yet. */
export const actOneClosingKey = (canBegin: boolean): string =>
  canBegin ? 'campaign.ending.on' : 'campaign.ending.tbc';

/** Wider than this, the picture is shown whole. */
const WIDE = (ENDING.w / ENDING.h) * 1.5;

/**
 * The endings' pages: pixel art at whole device px per art px. A tall screen is covered, anchored at the bottom; a wide one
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

/** Act I's ending, placed as Act II's pages are, and where the core is then. */
export function actOneEndingLayout(
  w: number,
  h: number,
  dpr: number,
): ReturnType<typeof actTwoEndingLayout> & { core: { x: number; y: number } } {
  const L = actTwoEndingLayout(w, h, dpr);
  return { ...L, core: { x: L.x + ENDING_CORE.x * L.k, y: L.y + ENDING_CORE.y * L.k } };
}

/** The widest a ring of the pulse gets, in art px, and how flat it lies on the ground. */
export const PULSE_R = 150;
const PULSE_FLAT = 0.4;
/** The ground of the picture ends this many art px above the core. */
const PULSE_TOP = -40;

/**
 * One ring of the pulse as pixels of the picture, from the core (art px): `u` is its age, 0 to 1. It thins out as it
 * goes, and it never climbs into the sky.
 */
export function pulsePixels(u: number): [x: number, y: number][] {
  const rx = 12 + u * (PULSE_R - 12);
  const ry = rx * PULSE_FLAT;
  const keep = u < 0.35 ? 4 : u < 0.6 ? 3 : u < 0.8 ? 2 : 1;
  const out: [number, number][] = [];
  const n = Math.ceil(rx * 5);
  let last = '';
  for (let i = 0, lit = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.round(Math.cos(a) * rx);
    const y = Math.round(Math.sin(a) * ry);
    if (`${x},${y}` === last) continue;
    last = `${x},${y}`;
    if (lit++ % 4 < keep && y > PULSE_TOP) out.push([x, y]);
  }
  return out;
}
