/**
 * Where things stand in the Ember's picture, in its own art px (no Phaser): the hull of `emberBattleLayout` with the
 * colony's cutaway in its box. The rules' positions (hundredths of a cell and of a deck) map onto it.
 */
import { DECK, emberBattleLayout, type EmberBattleLayout } from '../pixel/shipbattle/emberHull';
import type { Rect } from '../colony/layout';
import { LIFT_X } from '../../data/shipbattle/balance';

export const FLOOR = DECK.room - 8;

export interface EmberGeometry {
  cells: number;
  layers: number;
  hull: EmberBattleLayout;
  /** The first cell's left edge and the first deck's top. */
  x0: number;
  y0: number;
}

export function emberGeometry(
  rooms: readonly { x: number; cells: number; layer: number }[],
): EmberGeometry {
  const cells = Math.max(4, ...rooms.map((r) => r.x + r.cells));
  const layers = Math.max(2, ...rooms.map((r) => r.layer + 1));
  const hull = emberBattleLayout({ cells, layers });
  return { cells, layers, hull, x0: hull.inner.x + DECK.lift, y0: hull.inner.y };
}

export const cellBox = (g: EmberGeometry, layer: number, x: number, cells = 1): Rect => ({
  x: g.x0 + x * DECK.cell,
  y: g.y0 + layer * DECK.pitch,
  w: cells * DECK.cell,
  h: DECK.room,
});

/** A rules position along the deck; left of the first cell is the lift. */
export const spotX = (g: EmberGeometry, px: number): number =>
  px >= 0 ? g.x0 + (px / 100) * DECK.cell : g.x0 + (px / -LIFT_X) * (DECK.lift / 2);
export const spotY = (g: EmberGeometry, py: number): number =>
  g.y0 + (py / 100) * DECK.pitch + FLOOR;

/** Where the `i`th of `n` people in a room stands from its middle, so that nobody hides anybody. */
export function slotOffset(i: number, n: number, roomWidth: number): { dx: number; dy: number } {
  if (n <= 1) return { dx: 0, dy: 0 };
  const gap = Math.min(40, (roomWidth - 56) / (n - 1));
  // close ranks stand in two rows
  const dy = gap < 30 && i % 2 === 1 ? -14 : 0;
  return { dx: (i - (n - 1) / 2) * gap, dy };
}
