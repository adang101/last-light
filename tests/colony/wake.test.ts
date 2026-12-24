/** The Cryo Bay's standard wake (M4f): 25 Cryo-stock, 5 to 7 colonists by tier, only with beds, thawed in an hour. */
import { describe, expect, it } from 'vitest';
import { THAW_MINUTES, WAKE_COST_CRYO, WAKE_COUNT } from '../../src/data/eden/cryo';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyState, Tier } from '../../src/shared/colony/types';
import { cryoBayView } from '../../src/shared/eden/views';
import { addRoom, runningColony } from './helpers';
import { errorOf, must } from '../eden/helpers';

/** A running colony with room to spare: beds for far more than it has. */
function roomy(seed = 1): ColonyState {
  const s = runningColony(seed, 0);
  addRoom(s, 'quarters', 2, 0, 3, { tier: 3 });
  s.resources.cryo = 100;
  return s;
}

describe('the standard wake', () => {
  it('costs 25 Cryo-stock and brings 5, 6 or 7 by the Cryo Bay’s tier, an hour later', () => {
    for (const tier of [1, 2, 3] as Tier[]) {
      const s = roomy();
      s.military.hull.cryo_bay.tier = tier;
      const ordered = must(s, { type: 'wake' });
      expect(ordered.resources.cryo).toBe(s.resources.cryo - WAKE_COST_CRYO);
      expect(ordered.colonists).toHaveLength(s.colonists.length);
      const early = simulate(ordered, ordered.minute + THAW_MINUTES - 1);
      expect(early.state.colonists).toHaveLength(s.colonists.length);
      const done = simulate(early.state, ordered.minute + THAW_MINUTES);
      const n = WAKE_COUNT[tier - 1]!;
      expect(done.state.colonists).toHaveLength(s.colonists.length + n);
      expect(done.events).toContainEqual({ type: 'wake_done', minute: done.state.minute, n });
      expect(done.state.military.hull.cryo_bay.thawing).toBeUndefined();
      expect(new Set(done.state.colonists.map((c) => c.id)).size).toBe(done.state.colonists.length);
    }
  });

  it('is refused without beds for all of them, without the Cryo-stock, and while one is thawing', () => {
    const s = roomy();
    const full = cloneState(s);
    full.rooms = full.rooms.filter((r) => r.type !== 'quarters');
    expect(errorOf(full, { type: 'wake' })).toBe('colony.error.cryo_no_beds');
    const poor = cloneState(s);
    poor.resources.cryo = WAKE_COST_CRYO - 1;
    expect(errorOf(poor, { type: 'wake' })).toBe('colony.error.cannot_afford');
    const going = must(s, { type: 'wake' });
    expect(errorOf(going, { type: 'wake' })).toBe('colony.error.cryo_busy');
    expect(cryoBayView(going)).toMatchObject({
      refusal: 'colony.error.cryo_busy',
      thawing: { count: 5, remaining: THAW_MINUTES },
    });
  });

  it('wakes the same people however the time is split, and a copy does not share the thaw', () => {
    const s = must(roomy(4), { type: 'wake' });
    const copy = cloneState(s);
    copy.military.hull.cryo_bay.thawing!.remaining = 1;
    expect(s.military.hull.cryo_bay.thawing!.remaining).toBe(THAW_MINUTES);
    const whole = simulate(s, s.minute + 200).state;
    let split = s;
    for (let m = s.minute + 7; m < s.minute + 200; m += 7) split = simulate(split, m).state;
    expect(simulate(split, s.minute + 200).state).toEqual(whole);
  }, 60_000);

  it('passes the sync check', () => {
    const body = {
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: 5, action: { type: 'wake' } }],
    };
    expect(() => parseSyncRequest(body)).not.toThrow();
  });
});
