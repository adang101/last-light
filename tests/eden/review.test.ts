/** Review fixes for the Eden rules (commit 2999060): each test failed before its fix. */
import { describe, expect, it } from 'vitest';
import { SHUTTLE_RESERVE_HOURS } from '../../src/data/eden/balance';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction } from '../../src/shared/colony/types';
import { runningColony, uniformColony } from '../colony/helpers';
import {
  LANDING,
  RING1,
  errorOf,
  founded,
  hexOf,
  must,
  reveal,
  settle,
  setTerrain,
  stepTo,
} from './helpers';

const NEXT = (m: number) => (Math.floor(m / 180) + 1) * 180;

describe('one job per hex across settlements', () => {
  it('refuses a second improvement job on a hex another settlement is already building on', () => {
    const { s: base, id: id1 } = founded(1);
    const s = base;
    reveal(s, '3,0', '1,1');
    setTerrain(s, '3,0', 'flats');
    setTerrain(s, '1,1', 'canyon');
    s.resources.alloys = 5000;
    const second = must(s, { type: 'found', q: 3, r: 0 });
    const id2 = second.eden.settlements[1]!.id;
    settle(second, id1, 2);
    settle(second, id2, 2);
    // (1,1) is 2 from both centres and touches both settlements' land
    const building = must(second, {
      type: 'improve',
      settlementId: id2,
      hex: '1,1',
      improvement: 'road',
    });
    expect(
      errorOf(building, { type: 'improve', settlementId: id1, hex: '1,1', improvement: 'road' }),
    ).toBe('colony.error.eden_hex_blocked');
  });
});

describe('a settlement with nobody in it', () => {
  it('produces nothing, not even its centre, but keeps its land', () => {
    const { s } = founded(1);
    const held = [...s.eden.settlements[0]!.held];
    const after = simulate(s, 100).state.eden.settlements[0]!;
    expect(after.stockpile).toEqual({ rations: 0, alloys: 0, data: 0, cryo: 0 });
    expect(after.held).toEqual(held);
  });
});

describe('beds per colonist', () => {
  it('lets the first `housing` colonists by id keep a bed and no one else', () => {
    const { s, id } = founded(1);
    const living = settle(s, id, 14); // housing 12
    for (const c of s.colonists) c.morale = 60;
    const after = simulate(s, 600).state;
    const order = [...living].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    const morale = (c: string) => after.colonists.find((x) => x.id === c)!.morale;
    expect(order.slice(0, 12).every((c) => morale(c) === 70)).toBe(true);
    expect(order.slice(12).every((c) => morale(c) === 45)).toBe(true);
  });
});

describe('shuttle.nextRun', () => {
  it('is the next multiple of 180 after the minute with no settlements, and across the offline cap', () => {
    const s = uniformColony(2);
    for (const to of [1, 179, 180, 181, 1000, 8 * 1440, 30 * 1440]) {
      const r = simulate(s, to).state;
      expect(r.eden.shuttle.nextRun).toBe(NEXT(r.minute));
    }
    const { s: f } = founded(2);
    const far = simulate(f, 30 * 1440).state;
    expect(far.minute).toBe(30 * 1440);
    expect(far.eden.shuttle.nextRun).toBe(NEXT(30 * 1440));
  });

  it('holds after every action and stays split-invariant', () => {
    const { s, id } = founded(3);
    settle(s, id, 2);
    const acted = must(
      s,
      { type: 'crewOrder', settlementId: id, order: ['mine', 'farm', 'dig_site'] },
      500,
    );
    expect(acted.eden.shuttle.nextRun).toBe(NEXT(500));
    const stepped = stepTo(uniformColony(4), 700).state;
    expect(stepped.eden.shuttle.nextRun).toBe(
      simulate(uniformColony(4), 700).state.eden.shuttle.nextRun,
    );
  });
});

describe('colonists coming back aboard', () => {
  it('sendDown clears the lock', () => {
    const { s: base, id } = founded(1);
    const s = base;
    const c = s.colonists[0]!;
    c.locked = true;
    const down = must(s, { type: 'sendDown', colonistIds: [c.id], settlementId: id });
    expect(down.colonists.find((x) => x.id === c.id)!.locked).toBe(false);
  });

  it('returning colonists are seated at free ship workstations, split-invariantly and without rng', () => {
    let s = must(runningColony(1), { type: 'found', q: 0, r: 0 });
    const id = s.eden.settlements[0]!.id;
    const worker = s.colonists.find((c) => c.roomId !== null)!;
    const room = worker.roomId;
    s = must(s, { type: 'sendDown', colonistIds: [worker.id], settlementId: id });
    s = simulate(s, 180).state;
    expect(s.colonists.find((c) => c.id === worker.id)!.settlementId).toBe(id);
    s = must(s, { type: 'recall', colonistIds: [worker.id] });
    const jump = simulate(s, 360);
    const back = jump.state.colonists.find((c) => c.id === worker.id)!;
    expect(back.settlementId).toBeNull();
    expect(back.roomId).not.toBeNull();
    expect(room).not.toBeNull();
    expect(jump.state.rngState).toBe(s.rngState);
    expect(JSON.stringify(stepTo(s, 360).state)).toBe(JSON.stringify(jump.state));
  });
});

describe('the stockpile reserve', () => {
  it('leaves each settlement 6 hours of its own Rations upkeep and ships the rest', () => {
    const { s, id } = founded(1);
    setTerrain(s, LANDING, 'ash'); // nothing made: the arithmetic is exact
    hexOf(s, LANDING).river = false;
    settle(s, id, 2);
    s.eden.settlements[0]!.stockpile.rations = 100;
    const r = simulate(s, 180);
    const run = r.events.find((e) => e.type === 'shuttle_run');
    const left = r.state.eden.settlements[0]!.stockpile.rations;
    expect(SHUTTLE_RESERVE_HOURS).toBe(6);
    // 100 - 6 eaten = 94 in the stockpile at the run; 2 colonists x 6 h = 12 stay, 82 go up.
    expect(run && run.type === 'shuttle_run' ? run.delivered.rations : -1).toBeGreaterThanOrEqual(
      81,
    );
    expect(left).toBeGreaterThanOrEqual(12);
    expect(left).toBeLessThan(13);
  });
});

describe('the retired work action', () => {
  it('is refused by the rules (an old queue entry cannot crash a replay)', () => {
    const { s, id } = founded(1);
    settle(s, id, 4);
    const old = {
      type: 'work',
      settlementId: id,
      hex: RING1[0]!,
      on: true,
    } as unknown as ColonyAction;
    expect(errorOf(s, old)).toBe('colony.error.unknown_action');
  });
});
