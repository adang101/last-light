import { describe, expect, it, vi } from 'vitest';
import { SALVAGE_CAP } from '../../src/data/colony/balance';
import { simulate } from '../../src/shared/colony/sim';
import { serializeColony } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { researchColony, queue } from './helpers';

vi.setConfig({ testTimeout: 60_000 });

function busy(): ColonyState {
  let s = researchColony(2);
  for (const id of ['fireteam_doctrine', 'ballistics_i', 'body_armor_i', 'combat_medicine']) {
    s = queue(s, id).state;
  }
  s.resources.data = 100; // enough to start the next two, not the fourth
  return s;
}

describe('research runs on the clock, not on the player', () => {
  it('one jump equals any split (a minute at a time, by the hour, by the day)', () => {
    const s = busy();
    const end = s.minute + 3 * 1440;
    const jump = serializeColony(simulate(s, end).state);
    let min = s;
    for (let m = s.minute + 1; m <= end; m++) min = simulate(min, m).state;
    expect(serializeColony(min)).toBe(jump);
    let hour = s;
    for (let m = s.minute + 60; m < end; m += 60) hour = simulate(hour, m).state;
    expect(serializeColony(simulate(hour, end).state)).toBe(jump);
  });

  it('the queue runs while the player is away and starts the next node by itself', () => {
    const s = busy();
    const r = simulate(s, s.minute + 3 * 60);
    expect(r.state.research.done).toEqual(['fireteam_doctrine', 'ballistics_i', 'body_armor_i']);
    const done = r.events.filter((e) => e.type === 'research_done');
    expect(done.map((e) => e.minute)).toEqual([s.minute + 30, s.minute + 60, s.minute + 90]);
    // The fourth waits for Data, then starts as soon as it is there.
    expect(r.state.research.queue.map((q) => q.id)).toEqual(['combat_medicine']);
    const topped = structuredClone(r.state);
    topped.resources.data += 100;
    const later = simulate(topped, topped.minute + 40).state;
    expect(later.research.done).toContain('combat_medicine');
  });

  it('nobody dies and nothing is lost offline: a long absence with research running', () => {
    const s = busy();
    const r = simulate(s, s.minute + 7 * 1440);
    expect(r.state.colonists.length).toBe(s.colonists.length);
    expect(r.events.some((e) => e.type === 'research_done')).toBe(true);
    expect(r.state.resources.salvage).toBeLessThanOrEqual(SALVAGE_CAP);
    for (const k of ['rations', 'alloys', 'data', 'cryo', 'salvage'] as const) {
      expect(r.state.resources[k]).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(r.state.resources[k])).toBe(true);
    }
  });
});
