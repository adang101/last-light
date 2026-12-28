/** Rooms on the 24 by 7 ship: which cells are open, the lift's bulkhead, tall rooms, opening the forward half. */
import { describe, expect, it } from 'vitest';
import {
  FORWARD_SECTIONS,
  SHIP_COLUMNS,
  SHIP_DECKS,
  isShipCell,
} from '../../src/data/colony/shipGrid';
import { getRoomDef } from '../../src/data/colony/rooms';
import { DEEP_EXTRA_POWER, POWER_PER_CELL, MAX_LAYERS } from '../../src/data/colony/balance';
import { applyAction, buildCost } from '../../src/shared/colony/actions';
import { powerDraw } from '../../src/shared/colony/core';
import { mergeFinished } from '../../src/shared/colony/merge';
import { simulate } from '../../src/shared/colony/sim';
import {
  cellOpen,
  forwardSectionsOpen,
  rectsOverlap,
  roomRect,
  touching,
} from '../../src/shared/colony/grid';
import { distanceToBridge, linked } from '../../src/shared/vault/route';
import { neighboursOnDeck } from '../../src/shared/vault/rooms';
import { Rng } from '../../src/shared/rng';
import type { ColonyAction, ColonyState, Room, RoomTypeId } from '../../src/shared/colony/types';
import { uniformColony } from './helpers';

/** A sandbox colony with every aft deck and `sections` forward sections open, and money for anything. */
function ship(sections = 4, start = true): ColonyState {
  const s = uniformColony();
  s.layersOpen = MAX_LAYERS;
  s.sectionsOpen = sections;
  s.resources.alloys = 1_000_000;
  s.vault.unlocks = [...s.vault.unlocks, 'hangar', 'drop_bay'];
  if (!start) s.rooms = s.rooms.filter((r) => r.type === 'command_bunker');
  return s;
}

const room = (id: number, type: RoomTypeId, layer: number, x: number, cells = 1): Room => ({
  id: `r${id}`,
  type,
  layer,
  x,
  cells,
  tier: 1,
  tray: 0,
  powered: true,
});

const build = (roomType: RoomTypeId, layer: number, x: number, cells = 1): ColonyAction => ({
  type: 'build',
  roomType,
  layer,
  x,
  cells,
  builderId: '',
});

const tryBuild = (s: ColonyState, a: ColonyAction) => {
  const builder = s.colonists.find((c) => !c.building)!.id;
  return applyAction(s, { ...(a as object), builderId: builder } as ColonyAction, s.minute);
};

describe('cells a room may stand in', () => {
  it('needs the deck aft and the section forward', () => {
    const s = ship(1);
    s.layersOpen = 2;
    expect(tryBuild(s, build('quarters', 2, 5)).ok).toBe(true);
    expect(tryBuild(s, build('quarters', 3, 5)).error).toBe('colony.error.layer_closed');
    expect(tryBuild(s, build('quarters', 0, 10)).ok).toBe(true); // upper middle
    expect(tryBuild(s, build('quarters', 4, 13)).error).toBe('colony.error.layer_closed');
    expect(tryBuild(s, build('quarters', 0, 17)).error).toBe('colony.error.layer_closed');
  });

  it('refuses the gun, the cut corners and the outside', () => {
    const s = ship();
    for (const [deck, x] of [
      [2, 10],
      [3, 20],
      [0, 22],
      [6, 23],
      [0, 24],
      [7, 3],
      [-1, 3],
    ] as const) {
      expect(tryBuild(s, build('quarters', deck, x)).ok, `${deck},${x}`).toBe(false);
    }
  });

  it('lets no room span the lift bulkhead or merge across it', () => {
    const s = ship(4, false);
    expect(tryBuild(s, build('quarters', 1, 9, 2)).error).toBe('colony.error.bad_cells');
    s.rooms.push(room(90, 'quarters', 1, 9), room(91, 'quarters', 1, 10));
    mergeFinished(s, 'r91');
    expect(s.rooms.map((r) => r.id)).toContain('r91');
    s.rooms.push(room(92, 'quarters', 1, 11));
    mergeFinished(s, 'r92'); // forward of the bulkhead they merge as anywhere
    expect(s.rooms.find((r) => r.id === 'r91')!.cells).toBe(2);
  });

  it('moves a room only to open cells, and a hull-ring room only along the ring', () => {
    const s = ship(1, false);
    s.rooms.push(room(90, 'drop_bay', 0, 4, 2));
    const move = (layer: number, x: number) =>
      applyAction(s, { type: 'move', roomId: 'r90', layer, x }, s.minute);
    expect(move(0, 14).ok).toBe(true);
    expect(move(1, 14).error).toBe('colony.error.hull_ring_only');
    expect(move(0, 9).error).toBe('colony.error.bad_cells');
    expect(move(0, 18).error).toBe('colony.error.layer_closed');
  });
});

describe('the Hangar, four cells long and two decks tall', () => {
  it('covers 4 by 2 cells and costs and draws as 2 cells', () => {
    const def = getRoomDef('hangar');
    expect([def.decks, def.minCells, def.maxCells]).toEqual([2, 4, 4]);
    const s = ship(4, false);
    const before = s.resources.alloys;
    const r = tryBuild(s, build('hangar', 0, 13, 4));
    expect(r.ok).toBe(true);
    expect(before - r.state.resources.alloys).toBe(buildCost(def, 4));
    expect(buildCost(def, 4)).toBe(2 * def.cost); // priced as two cells, as it always was
    const h = r.state.rooms.find((x) => x.type === 'hangar')!;
    delete h.construction;
    expect(roomRect(h)).toEqual({ x: 13, deck: 0, cols: 4, decks: 2 });
    expect(powerDraw(h, def)).toBe(2 * POWER_PER_CELL);
    expect(powerDraw({ ...h, layer: 4 }, def)).toBe(2 * (POWER_PER_CELL + DEEP_EXTRA_POWER));
  });

  it('blocks all eight cells, and does not fit beside the gun or off the bottom', () => {
    const s = ship(4, false);
    s.rooms.push(room(90, 'hangar', 0, 13, 4));
    for (const deck of [0, 1])
      expect(tryBuild(s, build('quarters', deck, 16)).error).toBe('colony.error.occupied');
    expect(tryBuild(s, build('quarters', 4, 16)).ok).toBe(true); // below the barrel
    expect(tryBuild(s, build('hangar', 2, 13, 4)).error).toBe('colony.error.bad_cells');
    expect(tryBuild(s, build('hangar', 6, 2, 4)).error).toBe('colony.error.layer_closed');
    expect(tryBuild(s, build('hangar', 4, 13, 4)).ok).toBe(true);
  });

  it('is beside, above and below by its whole rectangle', () => {
    const s = ship(4, false);
    const hangar = room(90, 'hangar', 0, 13, 4);
    s.rooms.push(
      hangar,
      room(91, 'quarters', 1, 17), // beside its lower deck
      room(92, 'quarters', 0, 12), // beside its upper deck
      room(93, 'quarters', 3, 0), // nowhere near
    );
    expect(
      linked(s, hangar)
        .map((r) => r.id)
        .sort(),
    ).toEqual(['r91', 'r92']);
    expect(neighboursOnDeck(s, hangar).map((r) => r.id)).toEqual(['r92', 'r91']);
    expect(
      linked(
        s,
        s.rooms.find((r) => r.id === 'r91')!,
      ).map((r) => r.id),
    ).toEqual(['r90']);
  });
});

describe('opening the forward half', () => {
  const forward: ColonyAction = { type: 'dig', forward: true };

  it('opens the four sections in order at their prices and times', () => {
    let s = ship(0);
    for (const f of FORWARD_SECTIONS) {
      const before = s.resources.alloys;
      const r = applyAction(s, forward, s.minute);
      expect(r.ok).toBe(true);
      expect(before - r.state.resources.alloys).toBe(f.cost);
      const early = simulate(r.state, s.minute + f.minutes - 1).state;
      expect(early.sectionsOpen).toBe(s.sectionsOpen);
      const done = simulate(r.state, s.minute + f.minutes);
      expect(done.events).toContainEqual(
        expect.objectContaining({ type: 'section_opened', section: f.id }),
      );
      s = done.state;
      expect(forwardSectionsOpen(s)).toContain(f.id);
    }
    expect(applyAction(s, forward, s.minute).error).toBe('colony.error.max_sections');
  }, 60_000);

  it('shares one job with the aft decks', () => {
    const s = ship(0);
    s.layersOpen = 5;
    s.campaign.mode = 'story';
    s.campaign.act = 2;
    s.research.done.push('deck_restoration');
    const aft = applyAction(s, { type: 'dig' }, s.minute);
    expect(aft.ok).toBe(true);
    expect(applyAction(aft.state, forward, s.minute).error).toBe('colony.error.dig_busy');
    const fwd = applyAction(s, forward, s.minute);
    expect(fwd.ok).toBe(true);
    expect(applyAction(fwd.state, { type: 'dig' }, s.minute).error).toBe('colony.error.dig_busy');
  });

  it('needs Act II in the story, and every aft deck outside it', () => {
    const s = ship(0);
    s.campaign.mode = 'story';
    s.campaign.act = 1;
    expect(applyAction(s, forward, s.minute).error).toBe('colony.error.section_needs_act_two');
    const sandbox = ship(0);
    sandbox.layersOpen = MAX_LAYERS - 1;
    expect(applyAction(sandbox, forward, 0).error).toBe('colony.error.section_needs_decks');
  });

  it('gives the same state in one jump or many steps', () => {
    const s = applyAction(ship(0), forward, 0).state;
    let many = s;
    for (let m = 37; m <= 600; m += 37) many = simulate(many, m).state;
    many = simulate(many, 600).state;
    expect(many).toEqual(simulate(s, 600).state);
  }, 60_000);
});

/** Any layout the build rules take, Hangars included. */
function layout(seed: number): Room[] {
  const rng = new Rng(seed);
  const rooms = [room(1, 'command_bunker', 0, rng.int(0, 7), 3)];
  const open = ship(4);
  const want = rng.int(2, 60);
  for (let tries = 0; rooms.length < want && tries < 500; tries++) {
    const type: RoomTypeId = rng.int(0, 5) === 0 ? 'hangar' : 'quarters';
    const cells = type === 'hangar' ? 2 : rng.int(1, 3);
    const at = room(rooms.length + 1, type, rng.int(0, SHIP_DECKS - 1), 0, cells);
    at.x = rng.int(0, SHIP_COLUMNS - cells);
    const rect = roomRect(at);
    let fits = !(rect.x < 10 && rect.x + rect.cols > 10);
    for (let d = rect.deck; d < rect.deck + rect.decks; d++)
      for (let x = rect.x; x < rect.x + rect.cols; x++) fits &&= cellOpen(open, d, x);
    if (fits && !rooms.some((r) => rectsOverlap(roomRect(r), rect))) rooms.push(at);
  }
  return rooms;
}

/** The oracle: which rooms a walk over touching occupied cells reaches from the Bridge. */
function reachedByCells(rooms: Room[]): Set<string> {
  const cell = new Map<string, string>();
  for (const r of rooms) {
    const b = roomRect(r);
    for (let d = b.deck; d < b.deck + b.decks; d++)
      for (let x = b.x; x < b.x + b.cols; x++) {
        expect(isShipCell(d, x)).toBe(true); // nothing stands in the gun
        cell.set(`${d},${x}`, r.id);
      }
  }
  const seen = new Set(['r1']);
  const queue = [...cell].filter(([, id]) => id === 'r1').map(([k]) => k);
  const visited = new Set(queue);
  for (const key of queue) {
    const [d, x] = key.split(',').map(Number) as [number, number];
    for (const [dd, dx] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      const next = `${d + dd},${x + dx}`;
      const id = cell.get(next);
      if (id === undefined || visited.has(next)) continue;
      visited.add(next);
      queue.push(next);
      if (!seen.has(id)) {
        seen.add(id);
        for (const [k, other] of cell) {
          if (other !== id || visited.has(k)) continue;
          visited.add(k);
          queue.push(k);
        }
      }
    }
  }
  return seen;
}

describe('ways to the Bridge', () => {
  it('has one for exactly the rooms a walk through the ship reaches, over 1500 layouts', () => {
    let across = 0;
    let cutOff = 0;
    for (let seed = 1; seed <= 1500; seed++) {
      const rooms = layout(seed);
      const reached = reachedByCells(rooms);
      const dist = distanceToBridge({ rooms });
      expect([...dist.keys()].sort(), `seed ${seed}`).toEqual([...reached].sort());
      cutOff += rooms.length - reached.size;
      for (const a of rooms)
        for (const b of linked({ rooms }, a)) {
          expect(touching(roomRect(a), roomRect(b))).toBe(true);
          if (a.x < 10 !== b.x < 10) across++;
        }
    }
    expect(across).toBeGreaterThan(0); // neighbours through the lift's bulkhead
    expect(cutOff).toBeGreaterThan(0); // a room behind empty cells has no way, as before
  }, 60_000);
});
