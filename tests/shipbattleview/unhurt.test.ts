/** Before anything has hit her, what is missing of the Ember was never fitted: no holes, no burned decks. */
import { describe, expect, it } from 'vitest';
import { SHIP_COLUMNS, SHIP_DECKS } from '../../src/data/colony/shipGrid';
import { openSky } from '../../src/game/opening/harbour';
import { FLASH, LAMP, ALERT } from '../../src/game/pixel/palette';
import { CELL_H, CELL_W } from '../../src/game/pixel/ship/box';
import {
  YARD_CELLS,
  isBareDeck,
  yardCell,
  yardShaft,
  yardVariant,
} from '../../src/game/pixel/shipbattle/yardDecks';
import { devColony } from '../../src/game/shipbattle/devShips';
import { burned, emberState, holed } from '../../src/game/shipbattle/geometry';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { openingBattleSetup } from '../../src/shared/campaign/opening';

const colony = devColony('weak');
const setup = openingBattleSetup(colony, 'escape');
const her = { ...emberState(setup.rooms, true), unhurt: setup.hull };
const cells = Array.from({ length: SHIP_DECKS * (SHIP_COLUMNS + 1) }, (_, i) => ({
  layer: Math.floor(i / (SHIP_COLUMNS + 1)),
  col: (i % (SHIP_COLUMNS + 1)) - 1,
}));
const burning = (hull: number): number =>
  cells.filter((c) => burned(her, hull, c.layer, c.col)).length;

describe('the way out of the slip', () => {
  it('starts on half a hull with not one hole and not one burned deck', () => {
    expect(setup.hull).toBeLessThan(setup.hullMax);
    expect(holed(her, setup.hull, setup.hullMax)).toBe(0);
    expect(burning(setup.hull)).toBe(0);
  });
  it('shows what she loses from there on, and never takes it back as the hull falls', () => {
    let [stage, was] = [0, 0];
    for (let hull = setup.hull; hull >= 0; hull--) {
      const now = holed(her, hull, setup.hullMax);
      expect(now).toBeGreaterThanOrEqual(stage);
      expect(burning(hull)).toBeGreaterThanOrEqual(was);
      [stage, was] = [now, burning(hull)];
    }
    expect(stage).toBe(3);
    expect(was).toBe(cells.length);
    expect(burning(setup.hull - 1)).toBeGreaterThan(0);
  });
  it('counts by the whole hull in every other battle, her closed decks burned', () => {
    const later = emberState(setup.rooms, true);
    expect([34, 25, 17, 8].map((h) => holed(later, h, 34))).toEqual([0, 1, 2, 3]);
    expect(cells.every((c) => burned(later, 34, c.layer, c.col))).toBe(true);
  });
});

describe('her unfinished decks', () => {
  const has = (b: { px: Uint8Array | Uint16Array }, c: number): boolean =>
    b.px.includes(c as never);
  it('are lit by work lamps, or only by red ones once the power is gone', () => {
    for (let v = 0; v < YARD_CELLS; v++) {
      const [on, off] = [yardCell(v, true), yardCell(v, false)];
      expect([on.w, on.h]).toEqual([CELL_W, CELL_H]);
      expect([has(on, LAMP[3]!), has(on, ALERT[2]!)], `${v} lit`).toEqual([true, false]);
      expect([has(off, LAMP[3]!), has(off, FLASH[3]!), has(off, ALERT[2]!)], `${v} dark`).toEqual([false, false, true]); // prettier-ignore
    }
    expect(has(yardShaft(true), LAMP[3]!)).toBe(true);
    expect(has(yardShaft(false), ALERT[2]!)).toBe(true);
  });
  it('have no plate at all on the two lowest, and use every picture', () => {
    expect([...Array(SHIP_DECKS).keys()].filter(isBareDeck)).toHaveLength(2);
    // and never the same load twice side by side, or one over the other
    for (const { layer, col } of cells)
      for (const [l, c] of [
        [layer, col + 1],
        [layer + 1, col],
      ] as const)
        // prettier-ignore
        expect(yardVariant(l, c) % 4).not.toBe(yardVariant(layer, col) % 4);
    const used = new Set(cells.filter((c) => c.col >= 0).map((c) => yardVariant(c.layer, c.col)));
    expect([...used].sort((a, b) => a - b)).toEqual([...Array(YARD_CELLS).keys()]);
  });
});

describe("the harbour's sky", () => {
  it("is what the enemy's window leaves of a phone's screen", () => {
    for (const [w, h] of [
      [390, 844],
      [360, 640],
      [844, 390],
    ] as const) {
      // prettier-ignore
      const lay = battleLayout(w, h);
      const s = openSky(lay);
      const e = lay.enemy;
      const over = s.x < e.x + e.w && e.x < s.x + s.w && s.y < e.y + e.h && e.y < s.y + s.h;
      expect(over, `${w}x${h}`).toBe(false);
    }
  });
});
