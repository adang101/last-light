/**
 * Where things stand in the Ember's picture, in its own art px (no Phaser): the hull of `emberBattleLayout` with the
 * colony's cutaway in its box. The rules' positions (hundredths of a cell and of a deck) map onto it.
 */
import { DECK, emberBattleLayout, type EmberBattleLayout } from '../pixel/shipbattle/emberHull';
import type { Rect } from '../colony/layout';
import { BULKHEAD_PX } from '../../data/shipbattle/balance';
import { AFT_COLUMNS } from '../../data/colony/shipGrid';
import { decksOf } from '../../shared/colony/grid';
import type { RoomTypeId } from '../../shared/colony/types';

export const FLOOR = DECK.room - 8;

export interface EmberGeometry {
  cells: number;
  layers: number;
  hull: EmberBattleLayout;
  /** The first cell's left edge and the first deck's top. */
  x0: number;
  y0: number;
}

/** The battle shows every aft column and, past the lift, as far forward as she has rooms. */
export function emberGeometry(
  rooms: readonly { x: number; cells: number; layer: number; type: RoomTypeId }[],
): EmberGeometry {
  const cells = Math.max(AFT_COLUMNS, ...rooms.map((r) => r.x + r.cells));
  const layers = Math.max(2, ...rooms.map((r) => r.layer + decksOf(r.type)));
  const hull = emberBattleLayout({ cells, layers });
  return { cells, layers, hull, x0: hull.inner.x, y0: hull.inner.y };
}

/** A column's left edge: the lift stands between columns 9 and 10. */
export const columnLeft = (g: EmberGeometry, x: number): number =>
  g.x0 + x * DECK.cell + (x >= AFT_COLUMNS ? DECK.lift : 0);

export const cellBox = (
  g: EmberGeometry,
  layer: number,
  x: number,
  cells = 1,
  decks = 1,
): Rect => ({
  x: columnLeft(g, x),
  y: g.y0 + layer * DECK.pitch,
  w: cells * DECK.cell,
  h: (decks - 1) * DECK.pitch + DECK.room,
});

/** A rules position along the deck; the bulkhead's stretch of it is drawn as wide as the lift. */
export function spotX(g: EmberGeometry, px: number): number {
  const lift = AFT_COLUMNS * 100;
  if (px <= lift) return g.x0 + (px / 100) * DECK.cell;
  const at = g.x0 + AFT_COLUMNS * DECK.cell;
  if (px <= lift + BULKHEAD_PX) return at + ((px - lift) / BULKHEAD_PX) * DECK.lift;
  return at + DECK.lift + ((px - lift - BULKHEAD_PX) / 100) * DECK.cell;
}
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
