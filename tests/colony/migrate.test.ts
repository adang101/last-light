import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import {
  createColony,
  deserializeColony,
  migrateColony,
  serializeColony,
} from '../../src/shared/colony';

describe('colony save migration', () => {
  it('passes a current save through unchanged (string or object)', () => {
    const state = createColony(3, 100);
    expect(COLONY_VERSION).toBe(COLONY_VERSION);
    expect(migrateColony(serializeColony(state))).toEqual(state);
    expect(migrateColony(state)).toEqual(state);
    expect(deserializeColony(serializeColony(state))).toEqual(state);
  });

  it('refuses unreadable, versionless and newer saves', () => {
    expect(() => migrateColony('null')).toThrow();
    expect(() => migrateColony('[]')).toThrow();
    expect(() => migrateColony({ minute: 1 })).toThrow(/no version/);
    expect(() => migrateColony({ version: COLONY_VERSION + 1 })).toThrow(/newer/);
  });

  it('runs each step in order up to the target version', () => {
    const steps = {
      1: (s: Record<string, unknown>) => ({ ...s, extra: 'two' }),
      2: (s: Record<string, unknown>) => ({ ...s, extra: `${String(s.extra)}-three` }),
    };
    expect(migrateColony({ version: 1 }, steps, 3)).toEqual({ version: 3, extra: 'two-three' });
    expect(migrateColony({ version: 2, extra: 'x' }, steps, 3)).toEqual({
      version: 3,
      extra: 'x-three',
    });
    expect(() => migrateColony({ version: 1 }, { 1: steps[1] }, 3)).toThrow(/no migration from/);
  });
});
