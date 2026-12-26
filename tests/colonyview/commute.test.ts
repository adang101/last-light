import { describe, expect, it } from 'vitest';
import { CELL_W } from '../../src/game/colony/art';
import {
  CROWD_LIMIT,
  LIFT_CAPACITY,
  LIFT_DWELL_MS,
  LIFT_SPEED,
  LiftCar,
  commuteMode,
  planCommute,
  walkLength,
} from '../../src/game/colony/commute';
import type { Spot } from '../../src/game/colony/commute';
import { LAYER_PITCH, LIFT_BOARD_X, columnX, doorX, roomRect } from '../../src/game/colony/layout';

const roomA = { type: 'quarters' as const, layer: 1, x: 3, cells: 2 };
const roomB = { type: 'quarters' as const, layer: 3, x: 5, cells: 1 };

function spotIn(room: typeof roomA, frac: number): Spot {
  const r = roomRect(room);
  return { layer: room.layer, x: r.x + r.w * frac, room };
}

describe('commute path planning', () => {
  it('walks to the door, to the lift, rides, then walks in through the new room door', () => {
    const from = spotIn(roomA, 0.7);
    const to = spotIn(roomB, 0.5);
    const steps = planCommute(from, to);
    expect(steps.map((s) => s.kind)).toEqual(['walk', 'walk', 'ride', 'walk', 'walk']);
    expect(steps[0]).toEqual({ kind: 'walk', layer: 1, x: doorX(roomA, 'right') });
    expect(steps[1]).toEqual({ kind: 'walk', layer: 1, x: LIFT_BOARD_X });
    expect(steps[2]).toEqual({ kind: 'ride', from: 1, to: 3 });
    expect(steps[3]).toEqual({ kind: 'walk', layer: 3, x: doorX(roomB, 'right') });
    expect(steps[4]).toEqual({ kind: 'walk', layer: 3, x: to.x });
    // the lift stands amidships, between columns 9 and 10
    expect(LIFT_BOARD_X).toBeGreaterThan(columnX(9) + CELL_W);
    expect(LIFT_BOARD_X).toBeLessThan(columnX(10));
  });

  it('starts at the lift when the colonist stands in the open', () => {
    const steps = planCommute({ layer: 0, x: 600, room: null }, spotIn(roomA, 0.5));
    expect(steps[0]).toEqual({ kind: 'walk', layer: 0, x: LIFT_BOARD_X });
    expect(steps[1]).toMatchObject({ kind: 'ride', from: 0, to: 1 });
  });

  it('stays on the layer between two rooms of one layer, through their doors', () => {
    const other = { type: 'quarters' as const, layer: 1, x: 7, cells: 1 };
    const steps = planCommute(spotIn(roomA, 0.5), spotIn(other, 0.5));
    expect(steps.some((s) => s.kind === 'ride')).toBe(false);
    expect(steps[0]).toEqual({ kind: 'walk', layer: 1, x: doorX(roomA, 'right') });
    expect(steps[1]).toEqual({ kind: 'walk', layer: 1, x: doorX(other, 'left') });
    const goingLeft = planCommute(spotIn(other, 0.5), spotIn(roomA, 0.5));
    expect(goingLeft[0]).toEqual({ kind: 'walk', layer: 1, x: doorX(other, 'left') });
  });

  it('plans nothing when already there, and only a short walk inside one room', () => {
    const here = spotIn(roomA, 0.5);
    expect(planCommute(here, here)).toEqual([]);
    const inRoom = planCommute(here, spotIn(roomA, 0.9));
    expect(inRoom).toHaveLength(1);
    expect(walkLength(here, inRoom)).toBeGreaterThan(0);
  });

  it('lets the extras fade in once about eight are travelling', () => {
    expect(commuteMode(0)).toBe('walk');
    expect(commuteMode(CROWD_LIMIT - 1)).toBe('walk');
    expect(commuteMode(CROWD_LIMIT)).toBe('fade');
  });
});

/** Run the car for `ms`, collecting events with the time they happened (1 ms steps are exact enough). */
function run(car: LiftCar, ms: number, step = 10) {
  const out: { t: number; type: string; id: string; layer: number }[] = [];
  for (let t = 0; t < ms; t += step) {
    for (const e of car.update(step)) out.push({ t: t + step, ...e });
  }
  return out;
}

describe('the lift car', () => {
  it('boards a rider, pauses, carries them at the ride speed and lets them off', () => {
    const car = new LiftCar(0);
    car.request('a', 0, 3);
    const events = run(car, 6000);
    expect(events.map((e) => [e.type, e.id, e.layer])).toEqual([
      ['board', 'a', 0],
      ['alight', 'a', 3],
    ]);
    const ride = ((3 * LAYER_PITCH) / LIFT_SPEED) * 1000;
    const boardAt = events[0]!.t;
    const alightAt = events[1]!.t;
    expect(alightAt - boardAt).toBeGreaterThanOrEqual(LIFT_DWELL_MS + ride - 20);
    expect(alightAt - boardAt).toBeLessThan(LIFT_DWELL_MS + ride + 60);
    expect(car.pos).toBe(3);
    expect(car.busy).toBe(false);
  });

  it('fetches the car from another layer first', () => {
    const car = new LiftCar(4);
    car.request('a', 1, 0);
    const events = run(car, 8000);
    expect(events.map((e) => e.type)).toEqual(['board', 'alight']);
    const fetch = ((3 * LAYER_PITCH) / LIFT_SPEED) * 1000;
    expect(events[0]!.t).toBeGreaterThanOrEqual(fetch - 20);
  });

  it('carries at most four riders at once; the rest wait for the next trip', () => {
    const car = new LiftCar(0);
    for (let i = 0; i < 6; i++) car.request(`c${i}`, 0, 2);
    car.update(10);
    expect(car.riders()).toHaveLength(LIFT_CAPACITY);
    expect(car.waitingCount()).toBe(2);
    const events = run(car, 20_000);
    expect(events.filter((e) => e.type === 'alight')).toHaveLength(6);
    expect(events.filter((e) => e.type === 'board')).toHaveLength(2);
    expect(car.waitingCount()).toBe(0);
    expect(car.riders()).toHaveLength(0);
  });

  it('serves riders on different layers in turn and drops each at their stop', () => {
    const car = new LiftCar(0);
    car.request('a', 0, 2);
    car.request('b', 0, 1);
    const events = run(car, 10_000);
    const alights = events.filter((e) => e.type === 'alight').map((e) => [e.id, e.layer]);
    expect(alights).toContainEqual(['a', 2]);
    expect(alights).toContainEqual(['b', 1]);
  });

  it('forgets a cancelled rider', () => {
    const car = new LiftCar(0);
    car.request('a', 2, 0);
    car.cancel('a');
    expect(run(car, 2000)).toEqual([]);
    expect(car.busy).toBe(false);
  });
});
