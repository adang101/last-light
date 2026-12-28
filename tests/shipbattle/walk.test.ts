/** Walking the 24 by 7 ship in a battle: the lift amidships, the ladder round the gun, tall rooms. */
import { describe, expect, it } from 'vitest';
import { LIFT_X } from '../../src/data/shipbattle/balance';
import { SHIP_COLUMNS, SHIP_DECKS, isShipCell } from '../../src/data/colony/shipGrid';
import { createColony } from '../../src/shared/colony';
import { shipBattleSetup } from '../../src/shared/shipbattle/setup';
import { walkTicks } from '../../src/shared/shipbattle/orders';
import { LADDER_PX, columnPx, nextLeg, roomSpot } from '../../src/shared/shipbattle/ship';
import type { RoomState } from '../../src/shared/shipbattle/types';

const room = (layer: number, x: number, type = 'quarters', cells = 1): RoomState =>
  ({ type, layer, x, cells }) as RoomState;

/** The column under a position, or null in the lift's bulkhead. */
function column(px: number): number | null {
  if (px >= 1000 && px < 1100) return null;
  return Math.floor((px >= 1100 ? px - 100 : px) / 100);
}

/** Walk in steps no longer than a tick's and check every cell passed. Returns the ticks taken. */
function walk(from: { px: number; py: number }, to: { px: number; py: number }): number {
  const at = { ...from };
  let ticks = 0;
  for (let leg = nextLeg(at, to); leg; leg = nextLeg(at, to)) {
    const step = leg.climbs ? 10 : 16;
    const was = at[leg.axis];
    at[leg.axis] = was < leg.to ? Math.min(leg.to, was + step) : Math.max(leg.to, was - step);
    ticks++;
    if (leg.axis === 'py' && at.px !== LIFT_X && at.px !== LADDER_PX)
      expect.fail(`up or down away from the lift and ladder at ${at.px}`);
    const col = column(at.px);
    if (col !== null) {
      for (const deck of [Math.floor(at.py / 100), Math.ceil(at.py / 100)])
        if (!isShipCell(deck, col))
          expect.fail(`${from.px},${from.py} to ${to.px},${to.py} crosses ${deck},${col}`);
    }
    expect(ticks).toBeLessThan(1000);
  }
  expect(at).toEqual(to);
  return ticks;
}

const places: RoomState[] = [];
for (let layer = 0; layer < SHIP_DECKS; layer++)
  for (let x = 0; x < SHIP_COLUMNS; x++) if (isShipCell(layer, x)) places.push(room(layer, x));
places.push(room(0, 13, 'hangar', 4), room(4, 13, 'hangar', 4), room(2, 4, 'hangar', 4));

describe('walking in a battle', () => {
  it('gets between any two rooms without crossing the gun, in the time the order says', () => {
    for (const a of places) {
      for (const b of places) {
        const from = roomSpot(a);
        const ticks = walk(from, roomSpot(b));
        const said = walkTicks(from, b);
        // a tick ends at a corner it reaches: the estimate counts each leg's ticks alike
        expect(ticks).toBe(said);
      }
    }
  }, 60_000);

  it('stands people in the middle of a room, the lift bulkhead counted', () => {
    expect(roomSpot(room(0, 13, 'hangar', 4))).toEqual({ px: columnPx(13) + 200, py: 100 });
    expect(roomSpot(room(3, 9))).toEqual({ px: 950, py: 300 });
    expect(roomSpot(room(1, 10))).toEqual({ px: 1150, py: 100 });
    expect(LIFT_X).toBe(1050);
  });

  it('can turn back half way up the ladder', () => {
    const half = { px: LADDER_PX, py: 160 };
    walk(half, roomSpot(room(2, 4)));
    walk(half, roomSpot(room(2, 15)));
    walk(half, roomSpot(room(5, 15)));
  });
});

describe('the rooms of a battle', () => {
  it('are all the ship has, forward and tall ones too', () => {
    const s = createColony(4, 0);
    s.layersOpen = 6;
    s.sectionsOpen = 4;
    for (let x = 0; x < 10; x++)
      for (let layer = 2; layer < 7; layer++)
        s.rooms.push({ id: `r${100 + s.rooms.length}`, type: 'quarters', layer, x, cells: 1, tier: 1, tray: 0, powered: true }); // prettier-ignore
    s.rooms.push({ id: 'r999', type: 'hangar', layer: 0, x: 13, cells: 4, tier: 1, tray: 0, powered: true }); // prettier-ignore
    const setup = shipBattleSetup(s, 'aegis_harrier');
    expect(setup.rooms).toHaveLength(s.rooms.length);
    expect(setup.rooms.find((r) => r.id === 'r999')).toMatchObject({ layer: 0, x: 13, cells: 4 });
  });
});
