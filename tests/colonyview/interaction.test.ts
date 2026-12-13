import { describe, expect, it } from 'vitest';
import { tapHitsControl } from '../../src/game/colony/interaction';

describe('double-tap on controls', () => {
  const passive = (o: string) => o === 'zone' || o === 'panel';
  it('lets a second tap on the world or a panel background zoom', () => {
    expect(tapHitsControl([], passive)).toBe(false);
    expect(tapHitsControl(['zone'], passive)).toBe(false);
    expect(tapHitsControl(['panel', 'zone'], passive)).toBe(false);
  });
  it('keeps a second tap on a button to its own action', () => {
    expect(tapHitsControl(['button', 'panel'], passive)).toBe(true);
  });
});
