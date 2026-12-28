/** The view of the 24 by 7 ship: walks round the gun, tall rooms under the finger, opening the forward half. */
import { describe, expect, it, vi } from 'vitest';
import { ActionCluster } from '../../src/game/colony/ColonyControls';
import { fakeScene } from '../accessibility/fakePhaser';
import { CELL_W } from '../../src/game/colony/art';
import {
  buildMenuItems,
  pickSpot,
  sectionModel,
  validBuildSpots,
  validMoveSpots,
} from '../../src/game/colony/buildPlan';
import { planActors } from '../../src/game/colony/colonyActors';
import { LADDER_X, planCommute, type Spot } from '../../src/game/colony/commute';
import {
  LAYER_PITCH,
  LIFT_BOARD_X,
  cellAt,
  cellRect,
  columnAt,
  columnX,
  floorDeck,
  footCover,
  layerTop,
  inRoom,
  roomRect,
} from '../../src/game/colony/layout';
import { MAX_LAYERS } from '../../src/data/colony/balance';
import { SHIP_COLUMNS, SHIP_DECKS, isShipCell } from '../../src/data/colony/shipGrid';
import { createColony } from '../../src/shared/colony';
import type { ColonyState, Room } from '../../src/shared/colony';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

/** Walk a plan and report every cell it goes through (the lift's bulkhead apart) as deck and column. */
function cellsWalked(from: Spot, to: Spot): [number, number][] {
  const out: [number, number][] = [];
  let deck = from.layer;
  let x = from.x;
  const at = (d: number, wx: number): void => {
    const col = columnAt(wx);
    if (col !== null) out.push([d, col]);
  };
  for (const step of planCommute(from, to)) {
    if (step.kind === 'walk') {
      expect(step.layer).toBe(deck);
      const dir = Math.sign(step.x - x);
      for (let wx = x; (step.x - wx) * dir > 0; wx += dir * 8) at(deck, wx);
      x = step.x;
      at(deck, x);
    } else if (step.kind === 'climb') {
      expect(step.from).toBe(deck);
      expect(x).toBe(LADDER_X);
      for (let d = deck; d !== step.to; d += Math.sign(step.to - deck)) at(d, x);
      deck = step.to;
      at(deck, x);
    } else {
      expect(step.from).toBe(deck);
      expect(x).toBe(LIFT_BOARD_X);
      deck = step.to;
    }
  }
  expect([deck, x]).toEqual([to.layer, to.x]);
  return out;
}

const places: Spot[] = [];
for (let layer = 0; layer < SHIP_DECKS; layer++)
  for (let x = 0; x < SHIP_COLUMNS; x++)
    if (isShipCell(layer, x))
      places.push({
        layer,
        x: cellRect(layer, x).x + CELL_W / 2,
        room: { type: 'quarters', layer, x, cells: 1 },
      });

describe('walks', () => {
  it('never go through the gun or off the ship, between any two of her 144 cells', () => {
    expect(places).toHaveLength(144);
    for (const from of places) {
      for (const to of places) {
        for (const [deck, col] of cellsWalked(from, to)) {
          if (!isShipCell(deck, col))
            expect.fail(`${from.layer},${from.x} to ${to.layer},${to.x} crosses ${deck},${col}`);
        }
      }
    }
  }, 60_000);

  it('reach the decks beside the breech from one deck further out, by the ladder', () => {
    const spot = (layer: number, x: number): Spot => ({ layer, x: columnX(x) + 60, room: null });
    expect(
      planCommute(spot(2, 4), spot(2, 15)).flatMap((s) =>
        s.kind === 'walk' ? [] : [[s.kind, s.from, s.to]],
      ),
    ).toEqual([
      ['ride', 2, 1],
      ['climb', 1, 2],
    ]);
    // along the same deck behind the breech there is no detour
    expect(planCommute(spot(4, 14), spot(4, 18)).map((s) => s.kind)).toEqual(['walk']);
  });
});

/** A sandbox colony with everything open and money for anything. */
function ship(): ColonyState {
  const s = createColony(2, 0);
  delete s.campaign.opening;
  s.campaign.mode = 'sandbox';
  s.layersOpen = MAX_LAYERS;
  s.sectionsOpen = 4;
  s.resources.alloys = 100_000;
  s.vault.unlocks = [...s.vault.unlocks, 'hangar'];
  return s;
}

const hangar = (layer: number, x: number): Room => ({
  id: 'h1',
  type: 'hangar',
  layer,
  x,
  cells: 2,
  tier: 1,
  tray: 0,
  powered: true,
});

describe('a tall room under the finger', () => {
  const room = hangar(0, 13);

  it('covers three decks and the floors between them', () => {
    const r = roomRect(room);
    expect(r).toEqual({
      x: columnX(13),
      y: cellRect(0, 13).y,
      w: 2 * CELL_W,
      h: 2 * LAYER_PITCH + 136,
    });
    expect(inRoom(room, r.x + 5, cellRect(2, 13).y + 5)).toBe(true);
    expect(inRoom(room, r.x + 5, cellRect(0, 13).y + 150)).toBe(true); // the deck floor inside it
    expect(cellAt(r.x + 5, cellRect(0, 13).y + 150)).toBeNull();
    expect(inRoom(room, r.x + 5, cellRect(3, 13).y + 5)).toBe(false);
    expect(floorDeck(room)).toBe(2);
  });

  it('is offered only where all six cells are free, above and below the barrel', () => {
    const s = ship();
    const spots = validBuildSpots(s, 'hangar', 2);
    const has = (layer: number, x: number) => spots.some((p) => p.layer === layer && p.x === x);
    expect(has(0, 13)).toBe(true);
    expect(has(4, 13)).toBe(true);
    expect(has(1, 13)).toBe(false); // the barrel
    expect(has(0, 9)).toBe(false); // the bulkhead
    expect(has(0, 21)).toBe(false); // the cut corner
    expect(has(1, 22)).toBe(false); // deck 4 is the barrel
    expect(has(5, 2)).toBe(false); // off the bottom
    s.rooms.push(hangar(0, 13));
    expect(validBuildSpots(s, 'quarters', 1).some((p) => p.layer === 2 && p.x === 14)).toBe(false);
    expect(validMoveSpots(s, 'h1').some((p) => p.layer === 4 && p.x === 13)).toBe(true);
    expect(buildMenuItems(s).find((i) => i.type === 'hangar')!.enabled).toBe(true);
  }, 60_000);

  it('is picked by a tap on any of its cells, the tap nearest its middle', () => {
    const spots = [0, 1, 2].map((layer) => ({ layer, x: 4 }));
    expect(pickSpot(spots, 2, 2, 5, 3)).toEqual({ layer: 1, x: 4 });
    expect(pickSpot(spots, 2, 4, 4, 3)).toEqual({ layer: 2, x: 4 });
    expect(pickSpot(spots, 2, 5, 4, 3)).toBeNull();
  });

  it('keeps its crew on the floor of its lowest deck', () => {
    const s = ship();
    s.rooms.push(hangar(0, 13));
    const who = s.colonists[0]!;
    who.roomId = 'h1';
    expect(planActors(s).get(who.id)!.layer).toBe(2);
  });
});

describe('the control that opens the forward half', () => {
  it('names the next section, its cells, price and time', () => {
    const s = ship();
    s.sectionsOpen = 0;
    expect(sectionModel(s)).toEqual({
      id: 'upper_mid',
      cells: 18,
      cost: 1000,
      minutes: 240,
      enabled: true,
    });
    s.resources.alloys = 10;
    expect(sectionModel(s)).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
  });

  it('is not offered before Act II, or while aft decks are shut outside the story', () => {
    const s = ship();
    s.sectionsOpen = 0;
    s.layersOpen = 2;
    expect(sectionModel(s)).toBeNull();
    s.campaign.mode = 'story';
    s.campaign.act = 1;
    s.layersOpen = MAX_LAYERS;
    expect(sectionModel(s)).toBeNull();
    s.campaign.act = 2;
    expect(sectionModel(s)).not.toBeNull();
  });

  it('shows its progress, waits for the deck work and ends when every section is open', () => {
    const s = ship();
    s.sectionsOpen = 1;
    s.dig = { section: 'lower_mid', remaining: 180 };
    expect(sectionModel(s)).toMatchObject({ id: 'lower_mid', enabled: false, progress: 0.5 });
    s.dig = { layer: 3, remaining: 10 };
    expect(sectionModel(s)).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.dig_busy',
    });
    s.sectionsOpen = 4;
    expect(sectionModel(s)).toBeNull();
  });
});

describe('the foot of the ship', () => {
  const vp = { x: 0, y: 50, w: 390, h: 700 };
  const buttons = { x: 8, y: 550, w: 370, h: 192 };
  const foot = layerTop(MAX_LAYERS) + 136;
  /** Where the lowest deck's foot shows with the view pulled as far down as it goes. */
  const at = (under: number, zoom: number): number => {
    const bottom = foot + under;
    const scroll = bottom - vp.h / zoom + footCover(vp, buttons, bottom, zoom) / zoom;
    return vp.y + (foot - scroll) * zoom;
  };

  it('can be pulled clear of the buttons, whatever hull lies under it', () => {
    for (const under of [0, 40, 120]) {
      for (const zoom of [0.5, 1, 1.5]) expect(at(under, zoom)).toBeLessThanOrEqual(buttons.y);
    }
    expect(at(0, 1)).toBe(buttons.y - 8);
  });

  it('pulls no further where the hull already leaves the room, or with no buttons', () => {
    expect(footCover(vp, buttons, foot + 500, 1)).toBe(0);
    expect(footCover(vp, { ...buttons, h: 0 }, foot, 1)).toBe(0);
  });
});

describe('the section button under the banners', () => {
  it('waits while it would cover them, and comes back when they are gone', () => {
    const s = ship();
    s.layersOpen = 2;
    s.sectionsOpen = 0;
    s.campaign.mode = 'story';
    s.campaign.act = 2;
    const scene = fakeScene(360, 640);
    const nothing = () => {};
    const cluster = new ActionCluster(scene as unknown as Phaser.Scene, {
      onBuild: nothing,
      onCollectAll: nothing,
      onDig: nothing,
      onSection: nothing,
    });
    cluster.update(s);
    const vp = { x: 0, y: 100, w: 360, h: 484 };
    cluster.layout(vp, true);
    expect(cluster.section.visible).toBe(true);
    const whole = cluster.rect.h;
    const banner = cluster.rect.y + 10;
    cluster.layout(vp, true, banner);
    expect(cluster.section.visible).toBe(false);
    expect(cluster.rect.y).toBeGreaterThanOrEqual(banner);
    expect(cluster.build.visible).toBe(true);
    cluster.layout(vp, true);
    expect([cluster.section.visible, cluster.rect.h]).toEqual([true, whole]);
  });
});
