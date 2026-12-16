import { describe, expect, it } from 'vitest';
import { ROSTER_MAX } from '../../src/data/missions/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { isAboard } from '../../src/shared/colony/colonists';
import { simulate } from '../../src/shared/colony/sim';
import { deepFreeze, uniformColony } from '../colony/helpers';
import { errorOf, founded, must } from '../eden/helpers';
import { baseWithSquad, launch, mission, soldier, target } from './helpers';

describe('enlist and stand down (one population)', () => {
  it('enlists an aboard colonist as a Recruit with 0 XP, keeping their identity', () => {
    const s = uniformColony(2);
    const before = s.colonists[3]!;
    const out = must(s, { type: 'enlist', colonistId: before.id, classId: 'heavy' });
    const after = out.colonists.find((c) => c.id === before.id)!;
    expect(after.soldier).toMatchObject({
      classId: 'heavy',
      rank: 'recruit',
      xp: 0,
      kills: 0,
      active: true,
      missionId: null,
      woundedUntil: 0,
    });
    for (const k of ['id', 'givenKey', 'familyKey', 'age', 'traits', 'skills', 'morale'] as const) {
      expect(after[k]).toEqual(before[k]);
    }
    expect(out.colonists).toHaveLength(s.colonists.length); // the same population
    expect(isAboard(out, after)).toBe(true); // a soldier in the barracks is aboard
  });

  it('takes the soldier off the crew lists: no room, no assignment, no auto-assign, no building', () => {
    let s = uniformColony(2);
    const room = s.rooms.find((r) => r.type === 'reactor')!;
    s = must(s, { type: 'assign', colonistId: 'c1', roomId: room.id });
    s = must(s, { type: 'enlist', colonistId: 'c1', classId: 'rifleman' });
    expect(s.colonists[0]!.roomId).toBeNull();
    expect(errorOf(s, { type: 'assign', colonistId: 'c1', roomId: room.id })).toBe(
      'colony.error.soldier_enlisted',
    );
    const auto = must(s, { type: 'autoAssign' });
    expect(auto.colonists[0]!.roomId).toBeNull();
    expect(
      errorOf(s, {
        type: 'build',
        roomType: 'quarters',
        layer: 1,
        x: 4,
        cells: 1,
        builderId: 'c1',
      }),
    ).toBe('colony.error.soldier_enlisted');
  });

  it('refuses unknown colonists and classes, repeats, Eden settlers, queued colonists and builders', () => {
    const { s } = founded(3);
    expect(errorOf(s, { type: 'enlist', colonistId: 'nope', classId: 'scout' })).toBe(
      'colony.error.unknown_colonist',
    );
    expect(errorOf(s, { type: 'enlist', colonistId: 'c1', classId: 'wizard' as never })).toBe(
      'colony.error.soldier_bad_class',
    );
    const e = must(s, { type: 'enlist', colonistId: 'c1', classId: 'scout' });
    expect(errorOf(e, { type: 'enlist', colonistId: 'c1', classId: 'scout' })).toBe(
      'colony.error.soldier_enlisted',
    );
    const home = s.eden.settlements[0]!.id;
    const queued = must(s, { type: 'sendDown', colonistIds: ['c2'], settlementId: home });
    expect(errorOf(queued, { type: 'enlist', colonistId: 'c2', classId: 'scout' })).toBe(
      'colony.error.eden_queued',
    );
    const down = structuredClone(s);
    down.colonists[3]!.settlementId = home;
    expect(errorOf(down, { type: 'enlist', colonistId: 'c4', classId: 'scout' })).toBe(
      'colony.error.eden_away',
    );
    const built = must(s, {
      type: 'build',
      roomType: 'quarters',
      layer: 1,
      x: 4,
      cells: 1,
      builderId: 'c5',
    });
    expect(errorOf(built, { type: 'enlist', colonistId: 'c5', classId: 'scout' })).toBe(
      'colony.error.builder_busy',
    );
  });

  it('caps the roster', () => {
    let s = uniformColony(4);
    for (let i = 1; i <= ROSTER_MAX; i++) {
      s = must(s, { type: 'enlist', colonistId: `c${i}`, classId: 'rifleman' });
    }
    expect(
      errorOf(s, { type: 'enlist', colonistId: `c${ROSTER_MAX + 1}`, classId: 'rifleman' }),
    ).toBe('colony.error.soldier_roster_full');
  });

  it('soldiers do not settle: sendDown refuses an enlisted colonist until they stand down', () => {
    const { s, ids, base } = baseWithSquad(5);
    expect(errorOf(s, { type: 'sendDown', colonistIds: [ids[0]!], settlementId: base })).toBe(
      'colony.error.soldier_enlisted',
    );
    const out = must(s, { type: 'standDown', colonistId: ids[0]! });
    expect(errorOf(out, { type: 'sendDown', colonistIds: [ids[0]!], settlementId: base })).toBe(
      undefined,
    );
  });

  it('stands down, keeping rank and XP for a later return (the class chosen again is ignored)', () => {
    const { s, ids } = baseWithSquad(6);
    soldier(s, ids[0]!).rank = 'corporal';
    soldier(s, ids[0]!).xp = 300;
    expect(errorOf(s, { type: 'standDown', colonistId: 'c99' })).toBe(
      'colony.error.unknown_colonist',
    );
    const down = must(s, { type: 'standDown', colonistId: ids[0]! });
    expect(soldier(down, ids[0]!).active).toBe(false);
    expect(errorOf(down, { type: 'standDown', colonistId: ids[0]! })).toBe(
      'colony.error.soldier_not_enlisted',
    );
    // back on the crew lists
    const crewed = must(down, { type: 'autoAssign' });
    expect(crewed.colonists.find((c) => c.id === ids[0])!.roomId).not.toBeNull();
    const back = must(down, { type: 'enlist', colonistId: ids[0]!, classId: 'medic' });
    expect(soldier(back, ids[0]!)).toMatchObject({
      classId: 'rifleman',
      rank: 'corporal',
      xp: 300,
      active: true,
    });
  });

  it('a soldier on a mission is not aboard and cannot stand down or be reassigned', () => {
    const { s, ids } = baseWithSquad(7);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    for (const id of ids.slice(0, 4)) {
      const c = out.colonists.find((x) => x.id === id)!;
      expect(isAboard(out, c)).toBe(false);
      expect(errorOf(out, { type: 'standDown', colonistId: id })).toBe('colony.error.mission_busy');
    }
    const home = out.colonists.find((x) => x.id === ids[4])!;
    expect(isAboard(out, home)).toBe(true);
    expect(mission(out).soldierIds).toEqual(ids.slice(0, 4));
  });

  it('never mutates its input', () => {
    const s = deepFreeze(uniformColony(8));
    expect(() =>
      applyAction(s, { type: 'enlist', colonistId: 'c1', classId: 'scout' }, 0),
    ).not.toThrow();
    expect(() => simulate(s, 100)).not.toThrow();
  });
});
