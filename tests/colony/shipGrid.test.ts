import { describe, expect, it } from 'vitest';
import {
  FORWARD_SECTIONS,
  LIFT_BEFORE_COLUMN,
  SHIP_COLUMNS,
  SHIP_DECKS,
  forwardSectionOf,
  isShipCell,
} from '../../src/data/colony/shipGrid';

const cells: [number, number][] = [];
for (let deck = 0; deck < SHIP_DECKS; deck++)
  for (let x = 0; x < SHIP_COLUMNS; x++) if (isShipCell(deck, x)) cells.push([deck, x]);

describe('the 24 by 7 ship', () => {
  it('has 144 cells: 70 aft and 74 forward', () => {
    const aft = cells.filter(([, x]) => x < LIFT_BEFORE_COLUMN);
    expect(cells).toHaveLength(144);
    expect(aft).toHaveLength(70);
  });

  it('puts every forward cell in one section, and no aft cell in any', () => {
    for (const [deck, x] of cells)
      expect(forwardSectionOf(deck, x) !== null).toBe(x >= LIFT_BEFORE_COLUMN);
    const count = (id: string): number =>
      cells.filter(([deck, x]) => forwardSectionOf(deck, x) === id).length;
    expect(FORWARD_SECTIONS.map((f) => count(f.id))).toEqual([18, 18, 19, 19]);
  });

  it('keeps the gun and the cut corners clear', () => {
    expect(isShipCell(3, 23)).toBe(false); // the barrel
    expect(isShipCell(2, 12)).toBe(false); // the breech
    expect(isShipCell(1, 12)).toBe(true);
    expect(isShipCell(0, 22)).toBe(false);
    expect(isShipCell(6, 23)).toBe(false);
    expect(isShipCell(1, 23)).toBe(true);
  });
});
