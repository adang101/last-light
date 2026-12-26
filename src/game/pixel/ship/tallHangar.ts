/**
 * The Hangar's picture, 2 cells by 3 decks: a plain placeholder until the artist paints it. `tallHangar` is the one
 * function to replace; keep its size (TALL_HANGAR_W x TALL_HANGAR_H) and its `ShipRoomArt` shape, and keep the floor
 * of the bottom deck where a one-deck room has its floor, since the crew stand there and the Hangar's support units
 * are parked on it (../../ground/GroundRoomFx.ts).
 */
import { PixelBuffer } from '../buffer';
import { AMBER, DECK, HAZARD, HULL, OUTLINE } from '../palette';
import type { ShipRoomArt } from './rooms';

const CELL_W = 176;
const CELL_H = 136;
const SLAB_H = 44;
const PAD_TOP = 12;

export const TALL_HANGAR_W = 2 * CELL_W;
export const TALL_HANGAR_H = PAD_TOP + 3 * CELL_H + 2 * SLAB_H;

export function tallHangar(tier: number): ShipRoomArt {
  const b = new PixelBuffer(TALL_HANGAR_W, TALL_HANGAR_H);
  const w = TALL_HANGAR_W;
  const h = TALL_HANGAR_H;
  const tone = (r: readonly number[], i: number): number => r[Math.min(i, r.length - 1)] as number;
  b.rect(0, 0, w, h, OUTLINE);
  b.rect(2, 2, w - 4, h - 4, tone(HULL, 2));
  b.rect(12, PAD_TOP + 8, w - 24, h - PAD_TOP - 22, tone(HULL, 1));
  // frames every half cell, and a walkway where each upper deck was
  for (let x = 12; x < w - 12; x += CELL_W / 2) b.vline(x, PAD_TOP + 8, h - 15, tone(HULL, 3));
  for (let deck = 1; deck < 3; deck++) {
    const y = PAD_TOP + deck * (CELL_H + SLAB_H) - SLAB_H / 2;
    b.rect(12, y, 46, 4, tone(HULL, 5));
    b.rect(w - 58, y, 46, 4, tone(HULL, 5));
    for (let x = 12; x < 58; x += 9) b.vline(x, y - 18, y, tone(HULL, 4));
    for (let x = w - 58; x < w - 12; x += 9) b.vline(x, y - 18, y, tone(HULL, 4));
  }
  // the crane: a rail under the ceiling, a trolley and its hook
  b.rect(12, PAD_TOP + 20, w - 24, 6, tone(HULL, 5));
  b.rect(w / 2 - 18, PAD_TOP + 26, 36, 12, tone(AMBER, 1));
  b.vline(w / 2, PAD_TOP + 38, PAD_TOP + 150, tone(HULL, 5));
  b.rect(w / 2 - 5, PAD_TOP + 150, 10, 8, tone(AMBER, 1));
  // one pip a tier
  for (let i = 0; i < tier; i++) b.rect(20 + i * 10, PAD_TOP + 34, 6, 6, tone(AMBER, 2));
  // the floor of the bottom deck, with its hazard edge
  b.rect(12, h - 14, w - 24, 12, tone(DECK, 2));
  for (let x = 12; x < w - 12; x++)
    b.set(x, h - 14, ((x >> 3) & 1) === 0 ? tone(HAZARD, 1) : OUTLINE);
  return { base: b, fg: new PixelBuffer(w, h), windows: [] };
}
