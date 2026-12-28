/**
 * Where things stand in the Ember's picture, in its own art px (no Phaser): the whole ship of `emberBattleLayout` with her
 * 24 by 7 cells in it. The rules' positions (hundredths of a cell and of a deck) map onto it.
 */
import { DECK, emberBattleLayout, type EmberBattleLayout } from '../pixel/shipbattle/emberHull';
import { hullStage } from '../pixel/shipbattle';
import { hash } from '../pixel/tiles';
import type { Rect } from '../colony/layout';
import { YARD_LOOK, lookAfter, type HullLook } from '../colony/shipHull';
import { KINDLING_NUMBERS } from '../../data/hangar/balance';
import { BULKHEAD_PX } from '../../data/shipbattle/balance';
import { AFT_COLUMNS, FORWARD_SECTIONS } from '../../data/colony/shipGrid';
import { decksOf, rectsOverlap, roomRect } from '../../shared/colony/grid';
import type { RoomTypeId } from '../../shared/colony/types';

export const FLOOR = DECK.room - 8;

export interface EmberGeometry {
  /** The columns and decks she has rooms in, from the first: what the views are framed to. */
  cells: number;
  layers: number;
  hull: EmberBattleLayout;
  /** The first cell's left edge and the first deck's top. */
  x0: number;
  y0: number;
}

/** All of her is there; the views are framed to the aft columns and, past the lift, as far forward as she has rooms. */
export function emberGeometry(
  rooms: readonly { x: number; cells: number; layer: number; type: RoomTypeId }[],
): EmberGeometry {
  const cells = Math.max(AFT_COLUMNS, ...rooms.map((r) => r.x + r.cells));
  const layers = Math.max(2, ...rooms.map((r) => r.layer + decksOf(r.type)));
  const hull = emberBattleLayout({ cells, layers });
  return { cells, layers, hull, x0: hull.inner.x, y0: hull.inner.y };
}

/** A column's left edge: the bulkhead with the lift in it stands between columns 9 and 10. */
export const columnLeft = (g: EmberGeometry, x: number): number =>
  g.x0 + x * DECK.cell + (x >= AFT_COLUMNS ? DECK.bulkhead : 0);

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

/** A rules position along the deck; the bulkhead's stretch of it is drawn as wide as a cell. */
export function spotX(g: EmberGeometry, px: number): number {
  const lift = AFT_COLUMNS * 100;
  if (px <= lift) return g.x0 + (px / 100) * DECK.cell;
  const at = g.x0 + AFT_COLUMNS * DECK.cell;
  if (px <= lift + BULKHEAD_PX) return at + ((px - lift) / BULKHEAD_PX) * DECK.bulkhead;
  return at + DECK.bulkhead + ((px - lift - BULKHEAD_PX) / 100) * DECK.cell;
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

/** How far she is opened, and how she looks. */
export interface EmberState {
  layersOpen: number;
  sectionsOpen: number;
  look: HullLook;
  /**
   * Set where nothing has hit her yet: the hull she starts with. What is missing of her then was never fitted, so only what
   * she loses from there on is seen as damage, and her closed decks are unfinished, not burned.
   */
  unhurt?: number;
}
/**
 * What is open of her, read off the rooms she fights with: a deck or a section that holds one is, and every one before it.
 * `before` is before the Fall: her forward half unfinished, the wing in its hangars. After it, `wrecks` are the Kindlings that still
 * lie in theirs (`wrecksLying`).
 */
export function emberState(
  rooms: readonly { x: number; cells: number; layer: number; type: RoomTypeId }[],
  before: boolean,
  wrecks: readonly number[] = KINDLING_NUMBERS,
): EmberState {
  const aft = rooms.filter((r) => r.x < AFT_COLUMNS);
  const layersOpen = Math.max(1, ...aft.map((r) => r.layer + decksOf(r.type) - 1));
  const holds = FORWARD_SECTIONS.map((f) => rooms.some((r) => rectsOverlap(roomRect(r), f)));
  const sectionsOpen = holds.lastIndexOf(true) + 1;
  const look = before ? YARD_LOOK : lookAfter({ layersOpen, sectionsOpen }, 0, wrecks);
  return { layersOpen, sectionsOpen, look: { ...look, scars: true } };
}

/** How badly holed her hull is drawn, 0 to 3. */
export const holed = (her: EmberState, hull: number, hullMax: number): number =>
  hullStage(hull / (her.unhurt ?? hullMax));

/** Is a closed deck burned out here (col -1: the lift's shaft)? In the way out of the slip the fire takes them hit by hit. */
export function burned(her: EmberState, hull: number, layer: number, col: number): boolean {
  if (her.unhurt === undefined) return true;
  return hash(layer, col, 77) < (1 - hull / her.unhurt) * 1.6;
}
