/**
 * Rooms on the Ember's grid (bible: "The rooms follow the ship: 24 by 7 round the gun"). The one place that says what
 * cells a room covers, which cells are usable, and when two rooms touch. `layer` is the deck and `x` the column.
 */
import {
  FORWARD_SECTIONS,
  LIFT_BEFORE_COLUMN,
  forwardSectionOf,
  isShipCell,
  type CellBlock,
  type ForwardSectionId,
} from '../../data/colony/shipGrid';
import { MAX_LAYERS } from '../../data/colony/balance';
import { ROOMS } from '../../data/colony/rooms';
import type { ColonyState, Room } from './types';

// asked for every person every tick of a battle, so the catalog is read once
const TALL: ReadonlyMap<Room['type'], number> = new Map(ROOMS.map((r) => [r.id, r.decks ?? 1]));

/** Decks a room type stands on. */
export const decksOf = (type: Room['type']): number => TALL.get(type) ?? 1;

/** What the grid needs of a room. */
export type Placed = Pick<Room, 'type' | 'layer' | 'x' | 'cells'>;

/** The cells a room covers: `cells` columns wide from `x`, and the type's decks down from `layer`. */
export const roomRect = (r: Placed): CellBlock => ({
  x: r.x,
  deck: r.layer,
  cols: r.cells,
  decks: decksOf(r.type),
});

export const columnsOverlap = (a: CellBlock, b: CellBlock): boolean =>
  a.x < b.x + b.cols && b.x < a.x + a.cols;

export const decksOverlap = (a: CellBlock, b: CellBlock): boolean =>
  a.deck < b.deck + b.decks && b.deck < a.deck + a.decks;

export const rectsOverlap = (a: CellBlock, b: CellBlock): boolean =>
  columnsOverlap(a, b) && decksOverlap(a, b);

export const covers = (r: Placed, deck: number, x: number): boolean =>
  rectsOverlap(roomRect(r), { deck, x, decks: 1, cols: 1 });

/** Side by side on a deck they share (the lift's bulkhead has a door). */
export const beside = (a: CellBlock, b: CellBlock): boolean =>
  decksOverlap(a, b) && (a.x + a.cols === b.x || b.x + b.cols === a.x);

/** One right above the other. */
export const stacked = (a: CellBlock, b: CellBlock): boolean =>
  columnsOverlap(a, b) && (a.deck + a.decks === b.deck || b.deck + b.decks === a.deck);

export const touching = (a: CellBlock, b: CellBlock): boolean => beside(a, b) || stacked(a, b);

/** Does a span of columns reach across the lift's bulkhead? No room may. */
export const straddlesLift = (x: number, cols: number): boolean =>
  x < LIFT_BEFORE_COLUMN && x + cols > LIFT_BEFORE_COLUMN;

type Opened = Pick<ColonyState, 'layersOpen' | 'sectionsOpen'>;

export const sectionOpen = (s: Pick<Opened, 'sectionsOpen'>, id: ForwardSectionId): boolean =>
  FORWARD_SECTIONS.findIndex((f) => f.id === id) < s.sectionsOpen;

/** Is there a cell here that a room can stand in now: a ship cell on an open aft deck or in an open forward section. */
export function cellOpen(s: Opened, deck: number, x: number): boolean {
  if (!isShipCell(deck, x)) return false;
  if (x < LIFT_BEFORE_COLUMN) return deck <= s.layersOpen;
  const section = forwardSectionOf(deck, x);
  return section !== null && sectionOpen(s, section);
}

/** Why a rectangle cannot hold a room, leaving other rooms aside; null when it can. */
export function placeRefusal(s: Opened, at: CellBlock): 'bad_cells' | 'layer_closed' | null {
  if (!Number.isInteger(at.x) || !Number.isInteger(at.deck)) return 'bad_cells';
  if (straddlesLift(at.x, at.cols)) return 'bad_cells';
  let closed = false;
  for (let deck = at.deck; deck < at.deck + at.decks; deck++) {
    for (let x = at.x; x < at.x + at.cols; x++) {
      if (!isShipCell(deck, x)) return deck < 0 || deck > MAX_LAYERS ? 'layer_closed' : 'bad_cells';
      if (!cellOpen(s, deck, x)) closed = true;
    }
  }
  return closed ? 'layer_closed' : null;
}

export const occupied = (rooms: readonly Room[], at: CellBlock, ignoreId?: string): boolean =>
  rooms.some((r) => r.id !== ignoreId && rectsOverlap(roomRect(r), at));

/** The forward sections that are open now, in order (the hull is painted from this). */
export const forwardSectionsOpen = (s: Pick<Opened, 'sectionsOpen'>): ForwardSectionId[] =>
  FORWARD_SECTIONS.slice(0, s.sectionsOpen).map((f) => f.id);

/** The forward section that opens next, or null when all are open. */
export const nextSection = (s: Pick<Opened, 'sectionsOpen'>) =>
  FORWARD_SECTIONS[s.sectionsOpen] ?? null;

/**
 * Why the next forward section cannot be opened, apart from price and a job already running. A story colony needs
 * Act II; a colony outside the story has no acts, so it opens the forward half after the last aft deck.
 */
export function sectionLock(
  s: Opened & { campaign: Pick<ColonyState['campaign'], 'mode' | 'act'> },
): 'max_sections' | 'section_needs_act_two' | 'section_needs_decks' | null {
  if (!nextSection(s)) return 'max_sections';
  if (s.campaign.mode === 'story') return s.campaign.act >= 2 ? null : 'section_needs_act_two';
  return s.layersOpen >= MAX_LAYERS ? null : 'section_needs_decks';
}
