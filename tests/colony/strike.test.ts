import { describe, expect, it } from 'vitest';
import { simulate } from '../../src/shared/colony/sim';
import { addRoom, colonist, uniformColony } from './helpers';

describe('strikes', () => {
  it('a hungry colony without beds drifts below 15, strikes, and recovers once fed and bedded', () => {
    const s = uniformColony();
    s.resources.rations = 0;
    s.hungry = true;
    // c17..c20 have no bed (16 beds): target 50 - 25 - 15 = 10. Morale 60 falls 5 per hour and is below 15
    // after 9 hours (60 - 45 = 15 exactly, then below). c1 has a bed: target 50 - 25 + 10 = 35, no strike.
    const r = simulate(s, 11 * 60);
    const strikes = r.events.filter((e) => e.type === 'strike');
    expect(strikes.map((e) => (e as { colonistId: string }).colonistId)).toEqual([
      'c17',
      'c18',
      'c19',
      'c20',
    ]);
    // 60 - 5/60 x m is exactly 15 at m = 540; float rounding can tip the crossing one step early.
    expect([540, 541]).toContain(strikes[0]!.minute);
    expect(colonist(r.state, 'c20').morale).toBeLessThan(15);
    expect(colonist(r.state, 'c1').morale).toBeGreaterThanOrEqual(35 - 1e-9);

    // Food and a new Quarters (8 more beds) lift the target to 70: 15 -> past the line within 1 hour.
    const fed = { ...r.state, resources: { ...r.state.resources, rations: 1000 } };
    addRoom(fed, 'quarters', 1, 5, 1);
    const r2 = simulate(fed, r.state.minute + 6 * 60);
    const ends = r2.events.filter((e) => e.type === 'strike_end');
    expect(ends.map((e) => (e as { colonistId: string }).colonistId).sort()).toEqual([
      'c17',
      'c18',
      'c19',
      'c20',
    ]);
    expect(r2.state.hungry).toBe(false);
  });
});
