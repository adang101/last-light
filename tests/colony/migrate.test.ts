import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import {
  createColony,
  deserializeColony,
  migrateColony,
  serializeColony,
} from '../../src/shared/colony';
import { placeRefusal, rectsOverlap, roomRect } from '../../src/shared/colony/grid';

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

describe('v15: the 24 by 7 ship', () => {
  /** A v14 save: ten columns, a Hangar 2 by 1. */
  function old(hangars: number, extra: object = {}): Record<string, unknown> {
    const state = createColony(5, 100) as unknown as Record<string, unknown>;
    delete state.sectionsOpen;
    const rooms = structuredClone(state.rooms) as object[];
    for (let i = 0; i < hangars; i++) {
      rooms.push({
        id: `h${i}`,
        type: 'hangar',
        layer: 2 + Math.floor(i / 5),
        x: (i % 5) * 2,
        cells: 2,
        tier: 2,
        tray: 0,
        powered: true,
        integrity: 40,
        construction: { kind: 'upgrade', remaining: 33, builderId: 'c1' },
      });
    }
    return { ...state, ...extra, rooms, layersOpen: 6, version: 14 };
  }

  it('leaves a save with no Hangar as it was, with no section open', () => {
    const was = old(0, { dig: { layer: 3, remaining: 55 } });
    const s = migrateColony(was);
    expect(s).toEqual({ ...was, version: COLONY_VERSION, sectionsOpen: 0 });
    expect(s.dig).toEqual({ layer: 3, remaining: 55 });
  });

  it('moves a Hangar to the upper middle section, everything it held intact', () => {
    const was = old(1);
    const before = (was.rooms as { id: string }[]).find((r) => r.id === 'h0')!;
    const s = migrateColony(was);
    expect(s.sectionsOpen).toBe(1);
    expect(s.rooms.find((r) => r.id === 'h0')).toEqual({ ...before, layer: 0, x: 13, cells: 4 });
    expect(s.rooms.filter((r) => r.id !== 'h0')).toEqual(
      (was.rooms as { id: string }[]).filter((r) => r.id !== 'h0'),
    );
    expect(s.colonists).toEqual(was.colonists);
    expect(s.military).toEqual(was.military);
  });

  it('places every Hangar, opening the next section only when one is full', () => {
    const at = (n: number) => {
      const s = migrateColony(old(n));
      const h = s.rooms.filter((r) => r.type === 'hangar').map((r) => [r.layer, r.x]);
      return { h, open: s.sectionsOpen, s };
    };
    // one 4 by 2 to a section: the second goes to free decks aft rather than open another
    expect(at(2)).toMatchObject({ h: [[0, 13], [0, 6]], open: 1 }); // prettier-ignore
    expect(at(3)).toMatchObject({ h: [[0, 13], [0, 6], [4, 13]], open: 2 }); // prettier-ignore
    const many = at(10);
    expect(many.open).toBe(4);
    const rects = many.s.rooms.map(roomRect);
    expect(many.h).toHaveLength(10);
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++)
        expect(rectsOverlap(rects[i]!, rects[j]!), `${i} ${j}`).toBe(false);
    for (const r of many.s.rooms) expect(placeRefusal(many.s, roomRect(r)), r.id).toBeNull();
  });
});
