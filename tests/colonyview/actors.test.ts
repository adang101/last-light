import { describe, expect, it } from 'vitest';
import { createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { IDLE_PER_CELL, assignIdleHomes, planActors } from '../../src/game/colony/colonyActors';
import { roomRect } from '../../src/game/colony/layout';
import { roomNumbers, roomStatuses, signText } from '../../src/game/colony/roomStatus';

/** The starting colony with `n` colonists left idle. */
function withIdle(n: number): ColonyState {
  const start = createColony(11, 0);
  const base: ColonyState = {
    ...start,
    rooms: [
      ...start.rooms,
      { id: 'r90', type: 'mess_hall', layer: 1, x: 4, cells: 2, tier: 1, tray: 0, powered: true },
    ],
  };
  return {
    ...base,
    colonists: base.colonists.map((c, i) => ({
      ...c,
      roomId: i < n ? null : base.rooms.find((r) => r.type === 'hydroponics')!.id,
      building: false,
    })),
  };
}

function countBy(state: ColonyState, homes: Map<string, string>): Map<string, number> {
  const count = new Map<string, number>();
  for (const id of homes.values()) {
    const type = state.rooms.find((r) => r.id === id)!.type;
    count.set(type, (count.get(type) ?? 0) + 1);
  }
  return count;
}

describe('idle spread', () => {
  it('spreads idle colonists over Quarters and the Mess Hall, not into one room', () => {
    const state = withIdle(6);
    const homes = assignIdleHomes(state);
    expect(homes.size).toBe(6);
    const rooms = new Set(homes.values());
    expect(rooms.size).toBeGreaterThan(1);
    const types = countBy(state, homes);
    expect(types.get('command_bunker') ?? 0).toBe(0);
    expect((types.get('quarters') ?? 0) + (types.get('mess_hall') ?? 0)).toBe(6);
  });

  it('fills by free space: the bigger room takes more', () => {
    const state = withIdle(6);
    const homes = assignIdleHomes(state);
    const load = new Map<string, number>();
    for (const id of homes.values()) load.set(id, (load.get(id) ?? 0) + 1);
    for (const [id, n] of load) {
      const room = state.rooms.find((r) => r.id === id)!;
      expect(n).toBeLessThanOrEqual(room.cells * IDLE_PER_CELL);
    }
  });

  it('uses the Command Bunker once Quarters and Mess are full', () => {
    const state = withIdle(20);
    const homes = assignIdleHomes(state);
    const types = countBy(state, homes);
    const primaryCells = state.rooms
      .filter((r) => r.type === 'quarters' || r.type === 'mess_hall')
      .reduce((n, r) => n + r.cells, 0);
    expect(types.get('command_bunker') ?? 0).toBeGreaterThan(0);
    expect((types.get('quarters') ?? 0) + (types.get('mess_hall') ?? 0)).toBe(
      primaryCells * IDLE_PER_CELL,
    );
  });

  it('keeps people where they were when one more becomes idle', () => {
    const before = assignIdleHomes(withIdle(4));
    const after = assignIdleHomes(withIdle(5), before);
    for (const [id, home] of before) expect(after.get(id)).toBe(home);
    expect(after.size).toBe(5);
  });

  it('plans idle colonists inside their home room', () => {
    const state = withIdle(8);
    const plans = planActors(state);
    for (const c of state.colonists.filter((x) => x.roomId === null)) {
      const plan = plans.get(c.id)!;
      const room = state.rooms.find((r) => r.id === plan.roomId)!;
      const r = roomRect(room);
      expect(plan.x0).toBeGreaterThanOrEqual(r.x);
      expect(plan.x1).toBeLessThanOrEqual(r.x + r.w);
      expect(plan.active).toBe(false);
    }
  });
});

describe('room status for sign plates and bars', () => {
  const state = createColony(11, 0);

  it('numbers rooms per type in id order and formats the sign text', () => {
    const rooms = [
      { ...state.rooms[0]!, id: 'r2', type: 'quarters' as const },
      { ...state.rooms[0]!, id: 'r10', type: 'quarters' as const },
      { ...state.rooms[0]!, id: 'r3', type: 'lab' as const },
    ];
    const n = roomNumbers(rooms);
    expect(n.get('r2')).toBe(1);
    expect(n.get('r10')).toBe(2);
    expect(n.get('r3')).toBe(1);
    expect(signText('HAB', 1)).toBe('HAB-01');
    expect(signText('STR', 12)).toBe('STR-12');
  });

  it('shows a pip per workstation, green when running, amber when idle, red without power', () => {
    const statuses = roomStatuses(state);
    const hydro = state.rooms.find((r) => r.type === 'hydroponics')!;
    const quarters = state.rooms.find((r) => r.type === 'quarters')!;
    const hs = statuses.get(hydro.id)!;
    expect(hs.pips.total).toBeGreaterThan(0);
    expect(quarters && statuses.get(quarters.id)!.pips.total).toBe(0);
    expect(statuses.get(quarters.id)!.light).toBe('green');
    // nobody works there: amber
    const idle = {
      ...state,
      colonists: state.colonists.map((c) => (c.roomId === hydro.id ? { ...c, roomId: null } : c)),
    };
    expect(roomStatuses(idle).get(hydro.id)!.light).toBe('amber');
    expect(roomStatuses(idle).get(hydro.id)!.pips.staffed).toBe(0);
    // unpowered: red
    const dark = {
      ...state,
      rooms: state.rooms.map((r) => (r.id === hydro.id ? { ...r, powered: false } : r)),
    };
    expect(roomStatuses(dark).get(hydro.id)!.light).toBe('red');
  });

  it('fills the production bar towards a full tray and turns amber when it is full', () => {
    const hydro = state.rooms.find((r) => r.type === 'hydroponics')!;
    const staffed = state.colonists.filter((c) => c.roomId === hydro.id).length;
    expect(staffed).toBeGreaterThan(0);
    const at = (tray: number) =>
      roomStatuses({
        ...state,
        rooms: state.rooms.map((r) => (r.id === hydro.id ? { ...r, tray } : r)),
      }).get(hydro.id)!;
    expect(at(0).fill).toBe(0);
    const half = at(1).fill!;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    expect(at(1e6).fill).toBe(1);
    expect(at(1e6).light).toBe('amber');
    expect(at(1e6).trayFull).toBe(true);
  });

  it('leaves no bar on rooms without a tray', () => {
    const statuses = roomStatuses(state);
    const reactor = state.rooms.find((r) => r.type === 'reactor')!;
    expect(statuses.get(reactor.id)!.fill).toBeNull();
  });

  it('skips rooms under construction', () => {
    const rooms = state.rooms.map((r, i) =>
      i === 0
        ? { ...r, construction: { kind: 'build' as const, remaining: 5, builderId: 'x' } }
        : r,
    );
    expect(roomStatuses({ ...state, rooms }).has(rooms[0]!.id)).toBe(false);
  });
});
