import { describe, expect, it } from 'vitest';
import { shuttleBayModel } from '../../src/game/eden/shuttleBay';
import { garrisoned } from '../aegisview/helpers';

describe('the Shuttle Bay (L3)', () => {
  it('offers Rebuild only when grounded, and the run orders always', () => {
    const { s } = garrisoned();
    const well = shuttleBayModel(s, s.minute);
    expect(well.actions.some((a) => a.id === 'rebuild')).toBe(false);
    expect(well.actions.some((a) => a.id.startsWith('order_'))).toBe(true);
    s.eden.shuttle.destroyed = true;
    s.resources.alloys = 1000;
    const down = shuttleBayModel(s, s.minute);
    const rebuild = down.actions.find((a) => a.id === 'rebuild')!;
    expect(rebuild.enabled).toBe(true);
    expect(rebuild.command).toEqual({ kind: 'dispatch', action: { type: 'rebuildShuttle' } });
    s.resources.alloys = 0;
    expect(shuttleBayModel(s, s.minute).actions.find((a) => a.id === 'rebuild')!.enabled).toBe(
      false,
    );
  });
});
