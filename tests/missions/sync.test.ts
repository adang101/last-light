/** Every M3c action goes through sync parsing (the server's front door), malicious input included. */
import { describe, expect, it } from 'vitest';
import {
  SyncError,
  createColony,
  dropUnknownActions,
  parseSyncRequest,
  processSync,
  serializeColony,
} from '../../src/shared/colony';
import type { ColonyRow } from '../../src/shared/colony';
import { Rng } from '../../src/shared/rng';

const wrap = (action: unknown) => ({
  slot: 0,
  op: 'actions',
  baseSeq: 0,
  actions: [{ seq: 1, minute: 5, action }],
});
const accepts = (action: unknown): boolean => {
  try {
    parseSyncRequest(wrap(action));
    return true;
  } catch (e) {
    expect(e).toBeInstanceOf(SyncError);
    return false;
  }
};

const result = (extra: Record<string, unknown> = {}) => ({
  battleSeed: 123,
  outcome: 'success',
  soldiers: [{ id: 'c1', hp: 3, maxHp: 10, wounded: true, dead: false, kills: 2 }],
  ...extra,
});
const launchBody = (extra: Record<string, unknown> = {}) => ({
  type: 'launchMission',
  kind: 'scout',
  hex: '1,0',
  soldierIds: ['c1', 'c2', 'c3', 'c4'],
  mode: 'auto',
  ...extra,
});

describe('parseSyncRequest: the soldier and mission actions', () => {
  it('accepts well-formed actions', () => {
    expect(accepts({ type: 'enlist', colonistId: 'c1', classId: 'engineer' })).toBe(true);
    expect(accepts({ type: 'standDown', colonistId: 'c1' })).toBe(true);
    expect(accepts(launchBody())).toBe(true);
    expect(
      accepts(launchBody({ supportId: 'drone', doctrine: 'aggressive', mode: 'manual' })),
    ).toBe(true);
    expect(accepts({ type: 'reportBattle', missionId: 'm9', result: result() })).toBe(true);
    expect(accepts({ type: 'openBattle', missionId: 'm9' })).toBe(true);
    expect(accepts({ type: 'openBattle' })).toBe(false);
    expect(accepts({ type: 'openBattle', missionId: 9 })).toBe(false);
    // XP is the server's: a client that still sends it is not refused, and the field is ignored.
    expect(
      accepts({
        type: 'reportBattle',
        missionId: 'm9',
        result: result({
          soldiers: [{ id: 'c1', hp: 3, maxHp: 10, wounded: true, dead: false, kills: 2, xp: 500 }],
        }),
      }),
    ).toBe(true);
  });

  it('rejects enlist and standDown with bad ids and classes', () => {
    expect(accepts({ type: 'enlist', colonistId: 'c1', classId: 'wizard' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: 'c1' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: '', classId: 'scout' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: 'x'.repeat(65), classId: 'scout' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: 7, classId: 'scout' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: 'c1', classId: '__proto__' })).toBe(false);
    expect(accepts({ type: 'enlist', colonistId: 'c1', classId: 'constructor' })).toBe(false);
    expect(accepts({ type: 'standDown' })).toBe(false);
    expect(accepts({ type: 'standDown', colonistId: { $ne: 1 } })).toBe(false);
  });

  it('rejects launchMission with bad kinds, hexes, squads, modes, supports and doctrines', () => {
    expect(accepts(launchBody({ kind: 'sabotage' }))).toBe(true); // M4e
    expect(accepts(launchBody({ kind: 'raid' }))).toBe(false);
    expect(accepts(launchBody({ kind: '__proto__' }))).toBe(false);
    expect(accepts(launchBody({ kind: undefined }))).toBe(false);
    expect(accepts(launchBody({ hex: 5 }))).toBe(false);
    expect(accepts(launchBody({ hex: '' }))).toBe(false);
    expect(accepts(launchBody({ hex: 'x'.repeat(100) }))).toBe(false);
    expect(accepts(launchBody({ soldierIds: 'c1' }))).toBe(false);
    expect(accepts(launchBody({ soldierIds: [] }))).toBe(true); // the rules refuse a short squad; parsing keeps shape only
    expect(accepts(launchBody({ soldierIds: Array.from({ length: 6 }, (_, i) => `c${i}`) }))).toBe(
      false,
    );
    expect(
      accepts(launchBody({ soldierIds: Array.from({ length: 5000 }, (_, i) => `c${i}`) })),
    ).toBe(false);
    expect(accepts(launchBody({ soldierIds: ['c1', 2, 'c3', 'c4'] }))).toBe(false);
    expect(accepts(launchBody({ soldierIds: ['c1', {}, 'c3', 'c4'] }))).toBe(false);
    expect(accepts(launchBody({ mode: 'turbo' }))).toBe(false);
    expect(accepts(launchBody({ mode: undefined }))).toBe(false);
    expect(accepts(launchBody({ supportId: 'tank' }))).toBe(false);
    expect(accepts(launchBody({ supportId: '__proto__' }))).toBe(false);
    expect(accepts(launchBody({ supportId: 'constructor' }))).toBe(false);
    expect(accepts(launchBody({ supportId: 3 }))).toBe(false);
    expect(accepts(launchBody({ doctrine: 'reckless' }))).toBe(false);
    expect(accepts(launchBody({ doctrine: 'toString' }))).toBe(false);
  });

  it('rejects reportBattle with a bad id or a malformed result', () => {
    const report = (r: unknown, id: unknown = 'm1') =>
      accepts({ type: 'reportBattle', missionId: id, result: r });
    expect(report(result(), 7)).toBe(false);
    expect(report(result(), '')).toBe(false);
    expect(report(undefined)).toBe(false);
    expect(report(null)).toBe(false);
    expect(report([])).toBe(false);
    expect(report('win')).toBe(false);
    expect(report(result({ battleSeed: -1 }))).toBe(false);
    expect(report(result({ battleSeed: 1.5 }))).toBe(false);
    expect(report(result({ battleSeed: 2 ** 33 }))).toBe(false);
    expect(report(result({ battleSeed: '1' }))).toBe(false);
    expect(report(result({ outcome: 'clean' }))).toBe(false);
    expect(report(result({ outcome: 'victory' }))).toBe(false);
    expect(report(result({ soldiers: 'x' }))).toBe(false);
    expect(
      report(result({ soldiers: Array.from({ length: 11 }, () => result().soldiers[0]) })),
    ).toBe(false);
    const one = result().soldiers[0]!;
    for (const bad of [
      { id: 5 },
      { id: '' },
      { hp: -1 },
      { hp: 1.5 },
      { hp: '3' },
      { hp: 1e9 },
      { maxHp: 0 },
      { maxHp: 1e9 },
      { wounded: 'true' },
      { dead: 1 },
      { kills: -1 },
      { kills: 1e6 },
      { kills: NaN },
    ]) {
      expect(report(result({ soldiers: [{ ...one, ...bad }] })), JSON.stringify(bad)).toBe(false);
    }
    expect(report(result({ soldiers: [null] }))).toBe(false);
    expect(report(result({ soldiers: [7] }))).toBe(false);
  });

  it('drops queued mission actions this build cannot read, and keeps the good ones', () => {
    const list = [
      { seq: 1, minute: 0, action: { type: 'enlist', colonistId: 'c1', classId: 'scout' } },
      { seq: 2, minute: 0, action: { type: 'enlist', colonistId: 'c1', classId: 'nope' } },
      { seq: 3, minute: 0, action: launchBody({ mode: 'x' }) },
      { seq: 4, minute: 0, action: launchBody() },
      { seq: 5, minute: 0, action: { type: 'reportBattle', missionId: 'm1', result: 3 } },
    ] as never[];
    expect(dropUnknownActions(list).map((a) => a.seq)).toEqual([1, 4]);
  });
});

describe('the server never throws on an action that parses', () => {
  it('shapes that pass parsing but make no sense are rejected by the rules, state intact', () => {
    const s = createColony(3, 100);
    const row: ColonyRow = { state: serializeColony(s), minute: 100, seq: 0, version: s.version };
    const rng = new Rng(77);
    const ids = ['c1', 'c2', 'c3', 'c4', 'c5', 'c999', 'm1', 'm5'];
    const pick = () => ids[rng.int(0, ids.length - 1)]!;
    const actions: unknown[] = [];
    for (let i = 0; i < 200; i++) {
      actions.push(
        rng.pick([
          () => ({
            type: 'enlist',
            colonistId: pick(),
            classId: rng.pick(['rifleman', 'medic', 'scout']),
          }),
          () => ({ type: 'standDown', colonistId: pick() }),
          () =>
            launchBody({
              kind: rng.pick(['scout', 'gather', 'capture', 'assault']),
              hex: rng.pick(['0,0', '1,0', '99,99', '-3,2', '2,-1']),
              soldierIds: Array.from({ length: rng.int(0, 5) }, pick),
              mode: rng.pick(['auto', 'manual']),
            }),
          () => ({ type: 'reportBattle', missionId: pick(), result: result() }),
          () => ({ type: 'openBattle', missionId: pick() }),
        ])(),
      );
    }
    const body = {
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: actions.slice(0, 200).map((action, i) => ({ seq: i + 1, minute: 100 + i, action })),
    };
    const req = parseSyncRequest(body);
    const out = processSync(row, req, 200 * 60_000, 1);
    expect(out.response.state.colonists).toHaveLength(s.colonists.length);
    expect(out.response.rejected.length).toBeGreaterThan(0);
  });

  it('fuzz: random JSON never crashes the parser with anything but a SyncError', () => {
    const rng = new Rng(5);
    const junk = (): unknown =>
      rng.pick<() => unknown>([
        () => null,
        () => rng.int(-5, 1e9),
        () => 'x'.repeat(rng.int(0, 70)),
        () => [],
        () => ({}),
        () => ({ __proto__: { polluted: true } }),
        () => ['a', 1, null],
        () => true,
      ])();
    for (let i = 0; i < 500; i++) {
      const action = {
        type: rng.pick(['enlist', 'standDown', 'launchMission', 'reportBattle']),
        colonistId: junk(),
        classId: junk(),
        kind: junk(),
        hex: junk(),
        soldierIds: junk(),
        supportId: junk(),
        mode: junk(),
        doctrine: junk(),
        missionId: junk(),
        result: junk(),
      };
      try {
        parseSyncRequest(wrap(action));
      } catch (e) {
        expect(e).toBeInstanceOf(SyncError);
      }
    }
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});
