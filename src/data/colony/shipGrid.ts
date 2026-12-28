/**
 * The Ember's room grid (bible: "The rooms follow the ship: 24 by 7 round the gun"): 24 columns by 7 decks, with the
 * Dawnbreaker through the forward half and a bow that narrows. Column 0 is aft, deck 0 is the top (the hull ring).
 * Columns 0 to 9 are the grid every ship had before; they open deck by deck. The forward half opens in four sections.
 */

export const SHIP_COLUMNS = 24;
export const SHIP_DECKS = 7;

/** Columns before the bulkhead that holds the ship's one lift: it stands between this column and the one before it. */
export const LIFT_BEFORE_COLUMN = 10;
/** The aft half's columns: the grid every ship had before the 24 by 7 one, opened deck by deck. */
export const AFT_COLUMNS = LIFT_BEFORE_COLUMN;

/** A block of cells; `cols` and `decks` count from `x` and `deck`. */
export interface CellBlock {
  x: number;
  deck: number;
  cols: number;
  decks: number;
}

/** The Dawnbreaker: nothing can be built here. The barrel runs on past the last column and out of the prow. */
export const GUN_BREECH: CellBlock = { x: 10, deck: 2, cols: 3, decks: 3 };
export const GUN_BARREL: CellBlock = { x: 13, deck: 3, cols: 11, decks: 1 };

/** The corners the narrowing bow takes. */
export const BOW_CUTS: readonly CellBlock[] = [
  { x: 22, deck: 0, cols: 2, decks: 1 },
  { x: 22, deck: 6, cols: 2, decks: 1 },
];

export type ForwardSectionId = 'upper_mid' | 'lower_mid' | 'upper_bow' | 'lower_bow';

export interface ForwardSection extends CellBlock {
  id: ForwardSectionId;
  /** Alloys and minutes to open it. */
  cost: number;
  minutes: number;
}

/** The forward half's sections, in the order they open (from Act II). Cells of the gun and the bow cuts are not in them. */
export const FORWARD_SECTIONS: readonly ForwardSection[] = [
  { id: 'upper_mid', x: 10, deck: 0, cols: 7, decks: 3, cost: 1000, minutes: 4 * 60 },
  { id: 'lower_mid', x: 10, deck: 4, cols: 7, decks: 3, cost: 1500, minutes: 6 * 60 },
  { id: 'upper_bow', x: 17, deck: 0, cols: 7, decks: 3, cost: 2000, minutes: 8 * 60 },
  { id: 'lower_bow', x: 17, deck: 4, cols: 7, decks: 3, cost: 2500, minutes: 10 * 60 },
];

/**
 * Every Hangar is one space of this size: four columns long by two decks tall, as a frigate lies. Four decks would not
 * fit above or below the gun.
 */
export const HANGAR_COLUMNS = 4;
export const HANGAR_DECKS = 2;

const inside = (b: CellBlock, deck: number, x: number): boolean =>
  x >= b.x && x < b.x + b.cols && deck >= b.deck && deck < b.deck + b.decks;

/** Is there a cell a room could ever stand in: in the grid, clear of the gun and of the bow's cut corners. */
export function isShipCell(deck: number, x: number): boolean {
  if (!Number.isInteger(deck) || !Number.isInteger(x)) return false;
  if (deck < 0 || deck >= SHIP_DECKS || x < 0 || x >= SHIP_COLUMNS) return false;
  return ![GUN_BREECH, GUN_BARREL, ...BOW_CUTS].some((b) => inside(b, deck, x));
}

/** The forward section a cell belongs to, or null (aft, the gun, a cut corner, outside). */
export function forwardSectionOf(deck: number, x: number): ForwardSectionId | null {
  if (!isShipCell(deck, x)) return null;
  return FORWARD_SECTIONS.find((f) => inside(f, deck, x))?.id ?? null;
}
