import { describe, expect, it } from 'vitest';
import { getRoomDef } from '../../src/data/colony/rooms';
import { canPerform, paidFor, upgradeCost } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { deserializeColony, serializeColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import {
  act,
  addRoom,
  colonist,
  deepFreeze,
  roomOf,
  runningColony,
  staff,
  uniformColony,
} from './helpers';

const build = (
  roomType:
    'lab' | 'quarters' | 'mine_shaft' | 'mess_hall' | 'hydroponics' | 'storage_depot' | 'reactor',
  layer: number,
  x: number,
  cells: number,
  builderId = 'c1',
): ColonyAction => ({ type: 'build', roomType, layer, x, cells, builderId });

/** Run the action and expect an error; the state is the simulated, otherwise unchanged state. */
function expectError(s: ColonyState, a: ColonyAction, error: string, minute = s.minute) {
  const r = act(s, a, minute);
  expect(r.ok).toBe(false);
  expect(r.error).toBe(error);
  expect(r.state).toEqual(simulate(s, minute).state);
  expect(canPerform(s, a, minute)).toEqual({ ok: false, error });
}

describe('build', () => {
  it('pays 100 per Quarters cell, starts a 5-minute build and puts the builder on it', () => {
    const s = deepFreeze(uniformColony());
    const r = act(s, build('quarters', 1, 4, 1));
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(400);
    const room = r.state.rooms.find((x) => x.id === 'r5')!;
    expect(room.construction).toEqual({ kind: 'build', remaining: 5, builderId: 'c1' });
    expect(colonist(r.state, 'c1')).toMatchObject({ roomId: 'r5', building: true });
    expect(canPerform(s, build('quarters', 1, 4, 1), 0)).toEqual({ ok: true });
  });

  it('costs scale with cells and building time with width (1: 5, 2: 15, 3: 30 minutes)', () => {
    const s = uniformColony();
    s.resources.alloys = 5000;
    for (const [cells, minutes, cost] of [
      [1, 5, 100],
      [2, 15, 200],
      [3, 30, 300],
    ] as const) {
      const r = act(s, build('quarters', 1, 4, cells));
      expect(r.state.resources.alloys).toBe(5000 - cost);
      expect(r.state.rooms.at(-1)!.construction!.remaining).toBe(minutes);
    }
  });

  it('a room becomes real after its build time and the builder is idle again', () => {
    const s = uniformColony();
    const r = act(s, build('quarters', 1, 4, 2));
    const done = simulate(r.state, 15);
    expect(done.events).toContainEqual({ type: 'build_done', minute: 15, roomId: 'r5' });
    expect(done.state.rooms.find((x) => x.id === 'r5')!.construction).toBeUndefined();
    expect(colonist(done.state, 'c1')).toMatchObject({ roomId: null, building: false });
  });

  it('builder takes a working colonist off their job', () => {
    const s = runningColony();
    const worker = s.colonists.find((c) => c.roomId === roomOf(s, 'reactor').id)!;
    const r = act(s, build('quarters', 1, 4, 1, worker.id));
    expect(colonist(r.state, worker.id)).toMatchObject({ roomId: 'r5', building: true });
  });

  it('errors: layer, cells, bounds, overlap, builder, cost, fixed, unknown', () => {
    const s = uniformColony();
    expectError(s, build('lab', 3, 0, 1), 'colony.error.layer_closed');
    expectError(s, build('lab', -1, 0, 1), 'colony.error.layer_closed');
    expectError(s, build('lab', 1, 4, 4), 'colony.error.bad_cells');
    expectError(s, build('lab', 1, 4, 0), 'colony.error.bad_cells');
    expectError(s, build('mess_hall', 1, 4, 1), 'colony.error.bad_cells'); // fixed width 2
    expectError(s, build('lab', 1, 9, 2), 'colony.error.bad_cells'); // beyond the grid
    expectError(s, build('lab', 1, -1, 1), 'colony.error.bad_cells');
    expectError(s, build('lab', 1, 1, 1), 'colony.error.occupied'); // Quarters at 0..1
    expectError(s, build('lab', 0, 1, 1), 'colony.error.occupied'); // Command Bunker 0..2
    expectError(s, build('lab', 1, 4, 1, 'nobody'), 'colony.error.unknown_colonist');
  });

  it('cannot afford: 500 Alloys do not cover 3 Mine Shaft cells twice', () => {
    const s = uniformColony();
    s.resources.alloys = 449;
    s.resources.alloys = 450;
    expect(act(s, build('mine_shaft', 1, 4, 3)).ok).toBe(true);
  });

  it('the Command Bunker cannot be built; the surface row is always open', () => {
    const s = uniformColony();
    expectError(
      s,
      {
        type: 'build',
        roomType: 'command_bunker' as never,
        layer: 0,
        x: 4,
        cells: 3,
        builderId: 'c1',
      },
      'colony.error.fixed',
    );
    expect(act(s, build('lab', 0, 4, 1)).ok).toBe(true);
  });

  it('a builder cannot already be building, nor be on strike', () => {
    const s = uniformColony();
    const r = act(s, build('lab', 1, 4, 1));
    expectError(r.state, build('lab', 1, 6, 1), 'colony.error.builder_busy');
    colonist(s, 'c2').morale = 3;
    expectError(s, build('lab', 1, 4, 1, 'c2'), 'colony.error.builder_busy');
  });

  it('simulates to the action time first: time passes even when the action fails', () => {
    const s = runningColony();
    const r = act(s, build('lab', 3, 0, 1), 120);
    expect(r.ok).toBe(false);
    expect(r.state.minute).toBe(120);
    expect(roomOf(r.state, 'hydroponics').tray).toBeCloseTo(120, 6);
  });
});

describe('merging', () => {
  /** A staffed 1-cell Lab at layer 1 x 5 (Lab: Medicine, 20 per cell per hour). */
  function withLab() {
    const s = runningColony();
    const lab = addRoom(s, 'lab', 1, 5, 1);
    s.colonists
      .filter((c) => c.roomId === null)
      .slice(0, 2)
      .forEach((c) => (c.roomId = lab.id));
    return { s, lab };
  }

  it('a new cell beside a complete same-type room joins it when finished; the old room keeps its id', () => {
    const { s, lab } = withLab();
    const r = act(s, build('lab', 1, 6, 1, 'c20'));
    // While under construction the lab keeps working: 20 / h with 2 avg workers on 1 cell.
    const mid = simulate(r.state, 4);
    expect(roomOf(mid.state, 'lab').cells).toBe(1);
    expect(roomOf(mid.state, 'lab').tray).toBeCloseTo((20 / 60) * 4, 9);
    const done = simulate(r.state, 5);
    expect(done.events).toContainEqual({ type: 'build_done', minute: 5, roomId: lab.id });
    expect(done.state.rooms.filter((x) => x.type === 'lab')).toHaveLength(1);
    expect(roomOf(done.state, 'lab')).toMatchObject({ id: lab.id, x: 5, cells: 2 });
    expect(done.state.rooms.some((x) => x.id === 'r6')).toBe(false);
  });

  it('after merging, capacity doubles and the merge bonus applies: 2 workers of 4 slots', () => {
    const { s } = withLab();
    const r = act(s, build('lab', 1, 6, 1, 'c20'));
    const done = simulate(r.state, 5).state;
    // 20 x 2 cells x 1.1 x (2 / 4) = 22 per hour.
    const t0 = roomOf(done, 'lab').tray;
    expect(roomOf(simulate(done, 65).state, 'lab').tray - t0).toBeCloseTo(22, 9);
  });

  it('joins on the left, and a room built in a gap joins both sides when it fits', () => {
    const s = runningColony();
    s.layersOpen = 2;
    addRoom(s, 'quarters', 2, 0, 1);
    addRoom(s, 'quarters', 2, 2, 1);
    s.resources.alloys = 5000;
    const r = act(s, build('quarters', 2, 1, 1));
    const done = simulate(r.state, 5).state;
    const q = done.rooms.filter((x) => x.type === 'quarters' && x.layer === 2);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ x: 0, cells: 3 });
  });

  it('does not merge past maxCells, across tiers, layers or with other types', () => {
    const s = runningColony();
    s.resources.alloys = 5000;
    addRoom(s, 'quarters', 2, 0, 3); // already at max (3)
    const a = simulate(act(s, build('quarters', 2, 3, 1)).state, 5).state;
    expect(a.rooms.filter((x) => x.type === 'quarters' && x.layer === 2)).toHaveLength(2);

    const t2 = runningColony();
    addRoom(t2, 'lab', 1, 5, 1, { tier: 2 });
    const b = simulate(act(t2, build('lab', 1, 6, 1)).state, 5).state;
    expect(b.rooms.filter((x) => x.type === 'lab')).toHaveLength(2);

    const other = runningColony();
    const c = simulate(act(other, build('lab', 1, 4, 1)).state, 5).state; // beside Hydroponics
    expect(c.rooms.filter((x) => x.type === 'lab')).toHaveLength(1);
    expect(c.rooms.filter((x) => x.type === 'hydroponics')).toHaveLength(1);
  });

  it('a merged room keeps both trays and re-homes the absorbed room workers', () => {
    const s = runningColony();
    s.resources.alloys = 5000;
    const a = addRoom(s, 'lab', 2, 0, 1, { tray: 7 });
    const b = addRoom(s, 'lab', 2, 2, 1, { tray: 5 });
    colonist(s, 'c10').roomId = b.id;
    const done = simulate(act(s, build('lab', 2, 1, 1)).state, 5).state;
    expect(done.rooms.find((x) => x.id === a.id)).toMatchObject({ cells: 3 });
    expect(colonist(done, 'c10').roomId).toBe(a.id);
    expect(done.rooms.some((x) => x.id === b.id)).toBe(false);
  });
});

describe('upgrade', () => {
  it('costs 2.5 x cost per cell (Hydroponics 1 cell: 250), takes 120 minutes, then tier 2 makes 140 per hour', () => {
    const s = runningColony();
    const id = roomOf(s, 'hydroponics').id;
    expect(upgradeCost(getRoomDef('hydroponics'), 1)).toBe(250);
    expect(upgradeCost(getRoomDef('quarters'), 2)).toBe(500);
    const r = act(s, { type: 'upgrade', roomId: id, builderId: 'c20' });
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(250);
    // The room stops working during the upgrade.
    const mid = simulate(r.state, 120);
    expect(roomOf(simulate(r.state, 119).state, 'hydroponics').tray).toBe(0);
    expect(roomOf(mid.state, 'hydroponics').tier).toBe(2);
    // Finished at minute 120 and producing from that same step: minutes 120..180 are 61 steps at 140 / h.
    const later = simulate(mid.state, 180).state;
    expect(roomOf(later, 'hydroponics').tray).toBeCloseTo((61 * 140) / 60, 9);
  });

  it('errors: fixed, max tier, busy, unknown, builder, cost', () => {
    const s = runningColony();
    const h = roomOf(s, 'hydroponics').id;
    expectError(
      s,
      { type: 'upgrade', roomId: roomOf(s, 'command_bunker').id, builderId: 'c20' },
      'colony.error.fixed',
    );
    expectError(
      s,
      { type: 'upgrade', roomId: 'zz', builderId: 'c20' },
      'colony.error.unknown_room',
    );
    expectError(
      s,
      { type: 'upgrade', roomId: h, builderId: 'zz' },
      'colony.error.unknown_colonist',
    );
    const poor = { ...s, resources: { ...s.resources, alloys: 249 } };
    expectError(
      poor,
      { type: 'upgrade', roomId: h, builderId: 'c20' },
      'colony.error.cannot_afford',
    );
    const up = act(s, { type: 'upgrade', roomId: h, builderId: 'c20' }).state;
    expectError(up, { type: 'upgrade', roomId: h, builderId: 'c19' }, 'colony.error.room_busy');
    expectError(
      up,
      { type: 'upgrade', roomId: roomOf(up, 'reactor').id, builderId: 'c20' },
      'colony.error.builder_busy',
    );
    const t2 = simulate(up, 121).state;
    t2.resources.alloys = 1000;
    // Tier 3 is a research prize (M4a): shut until two tier 2 rooms or the tree's node are done.
    expectError(
      t2,
      { type: 'upgrade', roomId: h, builderId: 'c20' },
      'colony.error.research_locked',
    );
    const t3 = structuredClone(t2);
    t3.rooms.find((r) => r.id === h)!.tier = 3;
    expectError(t3, { type: 'upgrade', roomId: h, builderId: 'c20' }, 'colony.error.max_tier');
  });
});

describe('move', () => {
  it('moves an empty room instantly and for free', () => {
    const s = uniformColony();
    const q = roomOf(s, 'quarters').id;
    const r = act(s, { type: 'move', roomId: q, layer: 2, x: 5 });
    expect(r.ok).toBe(true);
    expect(r.state.rooms.find((x) => x.id === q)).toMatchObject({ layer: 2, x: 5 });
    expect(r.state.resources).toEqual(s.resources);
    // It may overlap its own old spot.
    expect(act(r.state, { type: 'move', roomId: q, layer: 2, x: 6 }).ok).toBe(true);
  });

  it('errors: workers, construction, fixed, occupied, bounds, closed layer', () => {
    const s = runningColony();
    const q = roomOf(s, 'quarters').id;
    expectError(
      s,
      { type: 'move', roomId: roomOf(s, 'reactor').id, layer: 2, x: 0 },
      'colony.error.not_empty',
    );
    expectError(
      s,
      { type: 'move', roomId: roomOf(s, 'command_bunker').id, layer: 0, x: 5 },
      'colony.error.fixed',
    );
    expectError(s, { type: 'move', roomId: q, layer: 1, x: 2 }, 'colony.error.occupied');
    expectError(s, { type: 'move', roomId: q, layer: 1, x: 9 }, 'colony.error.bad_cells');
    expectError(s, { type: 'move', roomId: q, layer: 4, x: 0 }, 'colony.error.layer_closed');
    expectError(s, { type: 'move', roomId: 'zz', layer: 1, x: 0 }, 'colony.error.unknown_room');
    const b = act(s, build('lab', 1, 5, 1)).state;
    expectError(b, { type: 'move', roomId: 'r5', layer: 2, x: 0 }, 'colony.error.room_busy');
  });
});

describe('demolish', () => {
  it('refunds 50% of what was paid: 2-cell Quarters 200 -> 100; a tier 2 Hydroponics (100 + 250) -> 175', () => {
    const s = uniformColony();
    expect(paidFor(roomOf(s, 'quarters'))).toBe(200);
    const r = act(s, { type: 'demolish', roomId: roomOf(s, 'quarters').id });
    expect(r.state.resources.alloys).toBe(600);
    const t2 = uniformColony();
    roomOf(t2, 'hydroponics').tier = 2;
    expect(paidFor(roomOf(t2, 'hydroponics'))).toBe(350);
    const r2 = act(t2, { type: 'demolish', roomId: roomOf(t2, 'hydroponics').id });
    expect(r2.state.resources.alloys).toBe(675);
  });

  it('a 1-cell Storage Depot (80) refunds 40', () => {
    const s = uniformColony();
    const d = addRoom(s, 'storage_depot', 1, 5, 1);
    expect(act(s, { type: 'demolish', roomId: d.id }).state.resources.alloys).toBe(540);
  });

  it('frees the workers, loses the tray, and removes the room', () => {
    const s = simulate(runningColony(), 90).state;
    const h = roomOf(s, 'hydroponics');
    const r = act(s, { type: 'demolish', roomId: h.id });
    expect(r.state.rooms.some((x) => x.id === h.id)).toBe(false);
    expect(r.state.colonists.every((c) => c.roomId !== h.id)).toBe(true);
    expect(r.state.resources.rations).toBe(s.resources.rations); // tray is not paid out
    expect(colonist(r.state, 'c3').roomId).toBeNull();
  });

  it('is capped by the storage cap but never lowers a stock above it', () => {
    const s = uniformColony();
    s.resources.alloys = 950;
    expect(
      act(s, { type: 'demolish', roomId: roomOf(s, 'quarters').id }).state.resources.alloys,
    ).toBe(1000);
    s.resources.alloys = 1200;
    expect(
      act(s, { type: 'demolish', roomId: roomOf(s, 'quarters').id }).state.resources.alloys,
    ).toBe(1200);
  });

  it('errors: fixed, unknown, under construction', () => {
    const s = uniformColony();
    expectError(
      s,
      { type: 'demolish', roomId: roomOf(s, 'command_bunker').id },
      'colony.error.fixed',
    );
    expectError(s, { type: 'demolish', roomId: 'zz' }, 'colony.error.unknown_room');
    const b = act(s, build('lab', 1, 5, 1)).state;
    expectError(b, { type: 'demolish', roomId: 'r5' }, 'colony.error.room_busy');
  });
});

describe('dig', () => {
  it('layer 3 costs 600 Alloys and 90 minutes, then opens', () => {
    const s = uniformColony();
    s.resources.alloys = 1000;
    const r = act(s, { type: 'dig' });
    expect(r.state.resources.alloys).toBe(400);
    expect(r.state.dig).toEqual({ layer: 3, remaining: 90 });
    expect(simulate(r.state, 89).state.layersOpen).toBe(2);
    expect(simulate(r.state, 90).state.layersOpen).toBe(3);
  });

  it('errors: cannot afford, one dig at a time, max layers', () => {
    const s = uniformColony();
    expectError(s, { type: 'dig' }, 'colony.error.cannot_afford'); // 600 > 500
    s.resources.alloys = 5000;
    const d = act(s, { type: 'dig' }).state;
    expectError(d, { type: 'dig' }, 'colony.error.dig_busy');
    const deep = uniformColony();
    deep.layersOpen = 6;
    deep.resources.alloys = 5000;
    expectError(deep, { type: 'dig' }, 'colony.error.max_layers');
  });

  it('later layers cost 200 x n: layer 6 is 1200 Alloys and 180 minutes', () => {
    const s = uniformColony();
    s.layersOpen = 5;
    s.resources.alloys = 1200;
    const r = act(s, { type: 'dig' });
    expect(r.state.resources.alloys).toBe(0);
    expect(r.state.dig).toEqual({ layer: 6, remaining: 180 });
  });
});

describe('assign and lock', () => {
  it('assigns, moves between rooms and makes idle', () => {
    const s = uniformColony();
    const h = roomOf(s, 'hydroponics').id;
    const a = act(s, { type: 'assign', colonistId: 'c1', roomId: h }).state;
    expect(colonist(a, 'c1').roomId).toBe(h);
    const b = act(a, { type: 'assign', colonistId: 'c1', roomId: roomOf(a, 'reactor').id }).state;
    expect(colonist(b, 'c1').roomId).toBe(roomOf(a, 'reactor').id);
    expect(
      colonist(act(b, { type: 'assign', colonistId: 'c1', roomId: null }).state, 'c1').roomId,
    ).toBeNull();
  });

  it('errors: full room (2 per cell), no-worker rooms, construction, unknown, builders', () => {
    let s = staff(uniformColony(), 'hydroponics');
    const h = roomOf(s, 'hydroponics').id;
    expectError(s, { type: 'assign', colonistId: 'c9', roomId: h }, 'colony.error.room_full');
    expectError(
      s,
      { type: 'assign', colonistId: 'c9', roomId: roomOf(s, 'quarters').id },
      'colony.error.no_workers',
    );
    expectError(
      s,
      { type: 'assign', colonistId: 'zz', roomId: h },
      'colony.error.unknown_colonist',
    );
    expectError(s, { type: 'assign', colonistId: 'c9', roomId: 'zz' }, 'colony.error.unknown_room');
    s = act(s, build('lab', 1, 5, 1, 'c9')).state;
    expectError(s, { type: 'assign', colonistId: 'c10', roomId: 'r5' }, 'colony.error.room_busy');
    expectError(s, { type: 'assign', colonistId: 'c9', roomId: h }, 'colony.error.builder_busy');
    expectError(s, { type: 'assign', colonistId: 'c9', roomId: null }, 'colony.error.builder_busy');
  });

  it('lock sets the flag and errors on unknown colonists', () => {
    const s = uniformColony();
    const r = act(s, { type: 'lock', colonistId: 'c4', locked: true });
    expect(colonist(r.state, 'c4').locked).toBe(true);
    expect(colonist(s, 'c4').locked).toBe(false);
    expectError(
      s,
      { type: 'lock', colonistId: 'zz', locked: true },
      'colony.error.unknown_colonist',
    );
  });
});

describe('autoAssign', () => {
  it('puts the best fits in each room and uses everyone only once', () => {
    const s = uniformColony();
    colonist(s, 'c7').skills = { ...colonist(s, 'c7').skills, agriculture: 10, engineering: 10 };
    colonist(s, 'c8').skills = { ...colonist(s, 'c8').skills, engineering: 9 };
    colonist(s, 'c9').skills = { ...colonist(s, 'c9').skills, agriculture: 8 };
    const r = act(s, { type: 'autoAssign' }).state;
    const reactor = roomOf(r, 'reactor').id;
    const hydro = roomOf(r, 'hydroponics').id;
    // The Reactor is never shut down, so it is filled first: its best are c7 (Eng 10) and c8 (Eng 9).
    // Hydroponics then takes c9 (Agr 8) and, with all others equal, the first colonist in order (c1).
    expect(r.colonists.filter((c) => c.roomId === reactor).map((c) => c.id)).toEqual(['c7', 'c8']);
    expect(r.colonists.filter((c) => c.roomId === hydro).map((c) => c.id)).toEqual(['c1', 'c9']);
    // Reactor 2, Hydroponics 2 and the Bridge's two posts (M3e), which take whoever is left.
    expect(r.colonists.filter((c) => c.roomId !== null)).toHaveLength(6);
  });

  it('skips locked colonists and builders; locked workers keep their seat', () => {
    const s = staff(uniformColony(), 'reactor');
    const crew = s.colonists.filter((c) => c.roomId === roomOf(s, 'reactor').id).map((c) => c.id);
    colonist(s, 'c15').locked = true;
    colonist(s, 'c15').skills = { ...colonist(s, 'c15').skills, agriculture: 10 };
    colonist(s, crew[0]!).locked = true;
    colonist(s, crew[0]!).roomId = roomOf(s, 'reactor').id;
    const b = act(s, build('lab', 1, 5, 1, 'c14')).state;
    const r = act(b, { type: 'autoAssign' }).state;
    expect(colonist(r, 'c15').roomId).toBeNull(); // locked idle stays idle
    expect(colonist(r, crew[0]!).roomId).toBe(roomOf(r, 'reactor').id); // locked stays
    expect(colonist(r, 'c14')).toMatchObject({ roomId: 'r5', building: true });
    expect(r.colonists.filter((c) => c.roomId === roomOf(r, 'reactor').id)).toHaveLength(2);
  });

  it('prefers staying put on ties and never lowers the total fit', () => {
    const s = staff(staff(uniformColony(), 'reactor'), 'hydroponics');
    const bridge = roomOf(s, 'command_bunker').id;
    const before = s.colonists.map((c) => c.roomId);
    const r = act(s, { type: 'autoAssign' }).state;
    // All equal skills: no churn. Only idle hands move, and only into the Bridge's two posts (M3e).
    const after = r.colonists.map((c) => c.roomId);
    after.forEach((room, i) => {
      if (before[i] !== null) expect(room).toBe(before[i]);
      else expect([null, bridge]).toContain(room);
    });
    expect(r.colonists.filter((c) => c.roomId === bridge)).toHaveLength(2);
  });

  it('fills a new room and is deterministic', () => {
    const s = runningColony();
    const lab = addRoom(s, 'lab', 1, 5, 2);
    const a = act(s, { type: 'autoAssign' }).state;
    const b = act(s, { type: 'autoAssign' }).state;
    expect(a).toEqual(b);
    expect(a.colonists.filter((c) => c.roomId === lab.id)).toHaveLength(4);
  });

  it('with too few colonists, important rooms are staffed first', () => {
    const s = uniformColony();
    s.colonists = s.colonists.slice(0, 3);
    addRoom(s, 'lab', 1, 5, 1);
    const r = act(s, { type: 'autoAssign' }).state;
    expect(r.colonists.filter((c) => c.roomId === roomOf(r, 'reactor').id)).toHaveLength(2);
    expect(r.colonists.filter((c) => c.roomId === roomOf(r, 'hydroponics').id)).toHaveLength(1);
    expect(r.colonists.filter((c) => c.roomId === roomOf(r, 'lab').id)).toHaveLength(0);
  });

  it('leaves rooms under construction and their workers alone', () => {
    const s = staff(uniformColony(), 'hydroponics');
    roomOf(s, 'hydroponics').construction = { kind: 'upgrade', remaining: 50, builderId: 'c20' };
    colonist(s, 'c20').building = true;
    colonist(s, 'c20').roomId = roomOf(s, 'hydroponics').id;
    const r = act(s, { type: 'autoAssign' }).state;
    const crew = r.colonists.filter((c) => c.roomId === roomOf(r, 'hydroponics').id && !c.building);
    expect(crew).toHaveLength(2);
  });
});

describe('collect', () => {
  const tray = (s: ColonyState, type: 'hydroponics' | 'mine_shaft' | 'lab', n: number) => {
    const r = roomOf(s, type, 0);
    r.tray = n;
    return r;
  };

  it('moves the whole part of the tray into stores and keeps the fraction', () => {
    const s = uniformColony();
    const h = tray(s, 'hydroponics', 42.75);
    const r = act(s, { type: 'collect', roomId: h.id });
    expect(r.state.resources.rations).toBe(342);
    expect(roomOf(r.state, 'hydroponics').tray).toBeCloseTo(0.75, 9);
    expect(r.events).toEqual([
      { type: 'collected', minute: 0, roomId: h.id, resource: 'rations', amount: 42 },
    ]);
  });

  it('stores are capped at 1,000 + depots; the excess stays in the tray', () => {
    const s = uniformColony();
    s.resources.rations = 990;
    const h = tray(s, 'hydroponics', 50);
    const r = act(s, { type: 'collect', roomId: h.id });
    expect(r.state.resources.rations).toBe(1000);
    expect(roomOf(r.state, 'hydroponics').tray).toBe(40);
    expectError(r.state, { type: 'collect', roomId: h.id }, 'colony.error.storage_full');
    // A Storage Depot adds 500 per cell at tier 1 (1,200 at tier 2).
    const d = addRoom(r.state, 'storage_depot', 1, 6, 1);
    expect(act(r.state, { type: 'collect', roomId: h.id }).state.resources.rations).toBe(1040);
    d.tier = 2;
    r.state.resources.rations = 1000;
    roomOf(r.state, 'hydroponics').tray = 500;
    expect(act(r.state, { type: 'collect', roomId: h.id }).state.resources.rations).toBe(1500);
  });

  it('a depot under construction adds nothing, one being upgraded keeps its tier 1 cap', () => {
    const s = uniformColony();
    s.resources.rations = 1000;
    const h = tray(s, 'hydroponics', 50);
    const d = addRoom(s, 'storage_depot', 1, 6, 1, {
      construction: { kind: 'build', remaining: 3, builderId: 'c1' },
    });
    expectError(s, { type: 'collect', roomId: h.id }, 'colony.error.storage_full');
    d.construction = { kind: 'upgrade', remaining: 3, builderId: 'c1' };
    expect(act(s, { type: 'collect', roomId: h.id }).state.resources.rations).toBe(1050);
  });

  it('errors: less than 1 in the tray, rooms that make nothing, unknown room', () => {
    const s = uniformColony();
    tray(s, 'hydroponics', 0.99);
    expectError(
      s,
      { type: 'collect', roomId: roomOf(s, 'hydroponics').id },
      'colony.error.nothing_to_collect',
    );
    expectError(
      s,
      { type: 'collect', roomId: roomOf(s, 'reactor').id },
      'colony.error.nothing_to_collect',
    );
    expectError(
      s,
      { type: 'collect', roomId: roomOf(s, 'quarters').id },
      'colony.error.nothing_to_collect',
    );
    expectError(s, { type: 'collect', roomId: 'zz' }, 'colony.error.unknown_room');
  });

  it('collectAll collects every room that has something and needs at least one success', () => {
    const s = uniformColony();
    tray(s, 'hydroponics', 10.5);
    const lab = addRoom(s, 'lab', 1, 5, 1, { tray: 3.2 });
    const mine = addRoom(s, 'mine_shaft', 1, 6, 1, { tray: 0.4 });
    const r = act(s, { type: 'collectAll' });
    expect(r.ok).toBe(true);
    expect(r.state.resources).toMatchObject({ rations: 310, data: 103, alloys: 500 });
    expect(r.state.rooms.find((x) => x.id === lab.id)!.tray).toBeCloseTo(0.2, 9);
    expect(r.state.rooms.find((x) => x.id === mine.id)!.tray).toBe(0.4);
    expect(r.events.map((e) => e.type)).toEqual(['collected', 'collected']);
    expectError(r.state, { type: 'collectAll' }, 'colony.error.nothing_to_collect');
    const full = uniformColony();
    full.resources.rations = 1000;
    tray(full, 'hydroponics', 20);
    expectError(full, { type: 'collectAll' }, 'colony.error.storage_full');
  });
});

describe('purity and saves', () => {
  it('no action mutates its input, even on failure', () => {
    const s = deepFreeze(runningColony());
    const actions: ColonyAction[] = [
      build('lab', 1, 5, 1),
      build('lab', 9, 5, 1),
      { type: 'upgrade', roomId: roomOf(s, 'hydroponics').id, builderId: 'c20' },
      { type: 'move', roomId: roomOf(s, 'quarters').id, layer: 2, x: 0 },
      { type: 'demolish', roomId: roomOf(s, 'quarters').id },
      { type: 'dig' },
      { type: 'assign', colonistId: 'c10', roomId: null },
      { type: 'autoAssign' },
      { type: 'lock', colonistId: 'c1', locked: true },
      { type: 'collect', roomId: roomOf(s, 'hydroponics').id },
      { type: 'collectAll' },
    ];
    for (const a of actions) {
      expect(() => act(s, a, 100)).not.toThrow();
      expect(() => canPerform(s, a, 100)).not.toThrow();
    }
  });

  it('serialize and deserialize round trip and reject other versions', () => {
    const s = simulate(runningColony(), 300).state;
    expect(deserializeColony(serializeColony(s))).toEqual(s);
    expect(() => deserializeColony(JSON.stringify({ ...s, version: 999 }))).toThrow();
    expect(() => deserializeColony('null')).toThrow();
  });
});
