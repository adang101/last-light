/**
 * The hand-play handoff (bible: M3c gate): a hand-played mission pauses at contact, and the battle's result is
 * written back exactly once. `reportBattle` is validated, idempotent through replays and replay-safe through sync.
 */
import { describe, expect, it } from 'vitest';
import { MAX_REPORT_HP } from '../../src/shared/missions/actions';
import {
  applyAction,
  createColony,
  migrateColony,
  processSync,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyRow, ColonyState, BattleResult } from '../../src/shared/colony';
import { BATTLE_MAX_MINUTES, MIN_BATTLE_MINUTES } from '../../src/data/missions/balance';
import { errorOf } from '../eden/helpers';
import { baseWithSquad, launch, mission, must, soldier, stepTo, target } from './helpers';

function contact(seed = 1): { s: ColonyState; ids: string[]; id: string; result: BattleResult } {
  const { s, ids } = baseWithSquad(seed);
  const key = target(s, 2, 0, 'canyon');
  let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
  out = stepTo(out, mission(out).arriveAt).state;
  out = must(out, { type: 'openBattle', missionId: mission(out).id });
  out = stepTo(out, out.minute + MIN_BATTLE_MINUTES).state;
  const m = mission(out);
  const result: BattleResult = {
    battleSeed: m.battleSeed,
    outcome: 'success',
    soldiers: m.soldierIds.map((id, i) => ({
      id,
      hp: i === 0 ? 3 : 10,
      maxHp: 10,
      wounded: i === 0,
      dead: false,
      kills: i,
    })),
  };
  return { s: out, ids: ids.slice(0, 4), id: m.id, result };
}

const report = (missionId: string, result: unknown) =>
  ({ type: 'reportBattle', missionId, result }) as never;

describe('reportBattle', () => {
  it('applies a result once: the mission resolves, with the reported outcome, XP, kills and wounds', () => {
    const { s, ids, id, result } = contact();
    const r = applyAction(s, report(id, result), s.minute);
    expect(r.ok).toBe(true);
    const m = mission(r.state);
    expect(m.status).toBe('returning');
    expect(m.result).toMatchObject({
      outcome: 'success',
      auto: false,
      roll: null,
      chance: null,
      injured: [ids[0]],
      dead: [],
    });
    expect(m.result!.xp[ids[1]!]).toBe(25 + 10); // Gather 25 plus 10 per kill
    expect(m.result!.kills[ids[3]!]).toBe(3);
    // Hand-played: full loot (a 90% auto-resolve would give less).
    expect(m.result!.loot).toEqual({ alloys: 80, rations: 60 });
    const ev = r.events.filter((e) => e.type === 'mission_resolved');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ auto: false, outcome: 'success', injured: [ids[0]] });
  });

  it('rejects a replay: the second report finds the mission already resolved', () => {
    const { s, id, result } = contact();
    const once = must(s, report(id, result));
    const twice = applyAction(once, report(id, result), once.minute);
    expect(twice.ok).toBe(false);
    expect(twice.error).toBe('colony.error.mission_not_in_battle');
    expect(twice.state).toEqual(once);
    // ...and once the squad is home the mission is gone.
    const home = stepTo(once, mission(once).returnAt!).state;
    expect(errorOf(home, report(id, result))).toBe('colony.error.mission_unknown');
    // XP landed exactly once.
    expect(soldier(home, result.soldiers[1]!.id).xp).toBe(35);
  });

  it('rejects a result for a mission that is not at contact, or does not exist', () => {
    const { s, ids } = baseWithSquad(2);
    const key = target(s, 2, 0, 'canyon');
    const out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    const m = mission(out);
    const fake: BattleResult = {
      battleSeed: m.battleSeed,
      outcome: 'success',
      soldiers: ids
        .slice(0, 4)
        .map((id) => ({ id, hp: 1, maxHp: 1, wounded: false, dead: false, kills: 0 })),
    };
    expect(errorOf(out, report(m.id, fake))).toBe('colony.error.mission_not_in_battle'); // still on the road
    expect(errorOf(out, report('m999', fake))).toBe('colony.error.mission_unknown');
    expect(errorOf(out, report(7 as never, fake))).toBe('colony.error.mission_unknown');
    // An auto mission is never waiting for a battle.
    const auto = must(s, launch('gather', key, ids.slice(0, 4), 'auto'));
    const waiting = stepTo(auto, mission(auto).arriveAt).state;
    expect(errorOf(waiting, report(mission(waiting).id, fake))).toBe(
      'colony.error.mission_not_in_battle',
    );
    // A battle that was never opened takes no report either.
    const manual = stepTo(out, mission(out).arriveAt).state;
    expect(mission(manual).status).toBe('awaiting_battle');
    expect(errorOf(manual, report(mission(manual).id, fake))).toBe(
      'colony.error.mission_not_in_battle',
    );
  });

  it('rejects bad input, leaving the mission waiting and the state untouched', () => {
    const { s, id, result } = contact();
    const bad = 'colony.error.mission_bad_result';
    const mutate = (f: (r: BattleResult) => void): unknown => {
      const copy = structuredClone(result);
      f(copy);
      return copy;
    };
    const cases: unknown[] = [
      null,
      'win',
      [],
      {},
      mutate((r) => (r.battleSeed += 1)), // another battle's result
      mutate((r) => ((r as { outcome: string }).outcome = 'clean')),
      mutate((r) => ((r as { outcome: string }).outcome = 'victory')),
      mutate((r) => r.soldiers.pop()), // a soldier missing
      mutate((r) => r.soldiers.push({ ...r.soldiers[0]! })),
      mutate((r) => (r.soldiers[1]!.id = r.soldiers[0]!.id)), // the same soldier twice
      mutate((r) => (r.soldiers[1]!.id = 'c15')), // somebody who was not there
      mutate((r) => (r.soldiers[0]!.hp = 11)), // more HP than the maximum
      mutate((r) => (r.soldiers[0]!.hp = -1)),
      mutate((r) => (r.soldiers[0]!.hp = 1.5)),
      mutate((r) => (r.soldiers[0]!.maxHp = MAX_REPORT_HP + 1)),
      mutate((r) => (r.soldiers[0]!.maxHp = 0)),
      mutate((r) => ((r.soldiers[0]!.dead = true), (r.soldiers[0]!.hp = 5))), // dead with HP left
      mutate((r) => (r.soldiers[0]!.kills = 100)),
      mutate((r) => (r.soldiers[0]!.kills = 0.5)),
      mutate((r) => ((r.soldiers[0] as { wounded: unknown }).wounded = 'yes')),
      mutate((r) => ((r.soldiers as unknown) = 'all')),
    ];
    for (const c of cases) {
      const r = applyAction(s, report(id, c), s.minute);
      expect(r.ok, JSON.stringify(c)).toBe(false);
      expect(r.error, JSON.stringify(c)).toBe(bad);
      expect(mission(r.state).status, JSON.stringify(c)).toBe('in_battle');
      expect(r.state).toEqual(s);
    }
  });

  it('a hand-played result can kill; the dead leave the roster and everything else is kept', () => {
    const { s, ids, id, result } = contact();
    const lost = structuredClone(result);
    lost.outcome = 'partial';
    lost.soldiers[2] = { ...lost.soldiers[2]!, hp: 0, dead: true, wounded: true };
    const out = must(s, report(id, lost));
    expect(out.colonists.some((c) => c.id === ids[2])).toBe(false);
    expect(mission(out).result!.dead).toEqual([ids[2]]);
    expect(mission(out).soldierIds).toEqual([ids[0], ids[1], ids[3]]);
    expect(mission(out).result!.loot).toEqual({ alloys: 40, rations: 30 }); // half loot on a partial
  });

  it('a failure brings no loot and the squad still comes home', () => {
    const { s, id, result } = contact();
    const lost = { ...result, outcome: 'failure' as const };
    const out = must(s, report(id, lost));
    expect(mission(out).result!.loot).toEqual({});
    const home = stepTo(out, mission(out).returnAt!);
    expect(home.state.missions).toHaveLength(0);
  });

  it('a result that arrives after the 24-hour cap is refused: the mission already auto-resolved', () => {
    const { s, id, result } = contact();
    const late = s.minute + BATTLE_MAX_MINUTES;
    const r = applyAction(s, report(id, result), late);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.mission_not_in_battle');
    expect(mission(r.state).result?.auto).toBe(true);
    expect(mission(r.state).result?.dead).toEqual([]);
    expect(mission(r.state).doctrine).toBe('cautious');
  });
});

describe('replays through sync', () => {
  const T0 = 20_000_000;
  const ms = (minute: number) => minute * 60_000 + 5_000;

  it('a replayed sync log gives the same state, and a retried report applies once', () => {
    const { s, ids, id, result } = contact(4);
    const row: ColonyRow = {
      state: serializeColony(s),
      minute: s.minute,
      seq: 0,
      version: s.version,
    };
    const actions = [
      { seq: 1, minute: s.minute, action: report(id, result) },
      { seq: 2, minute: s.minute + 1, action: { type: 'standDown' as const, colonistId: ids[0]! } },
    ];
    const serverMs = ms(s.minute + 600);
    const first = processSync(row, { slot: 0, op: 'actions', baseSeq: 0, actions }, serverMs, 1);
    expect(first.response.rejected.map((r) => r.error)).toEqual(['colony.error.mission_busy']);
    // A retry of the same batch (the client did not hear back) changes nothing.
    const retry = processSync(
      first.row,
      { slot: 0, op: 'actions', baseSeq: 0, actions },
      serverMs,
      1,
    );
    expect(retry.row.state).toBe(first.row.state);
    expect(retry.response.rejected).toEqual([]);
    // Replaying the log from the original row gives the byte-identical state.
    const replay = processSync(row, { slot: 0, op: 'actions', baseSeq: 0, actions }, serverMs, 1);
    expect(replay.row.state).toBe(first.row.state);
    // The same action under a new seq is a real replay: refused, state unchanged.
    const again = processSync(
      first.row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 2,
        actions: [{ seq: 3, minute: s.minute + 2, action: report(id, result) }],
      },
      serverMs,
      1,
    );
    expect(again.response.rejected).toHaveLength(1);
    expect(again.row.state).toBe(first.row.state);
    expect(soldier(migrateColony(first.row.state), result.soldiers[1]!.id).xp).toBe(
      soldier(s, result.soldiers[1]!.id).xp + 35,
    );
    expect(createColony(1, T0).missions).toEqual([]);
  });

  it('simulating after the report equals simulating in any split', () => {
    const { s, id, result } = contact(5);
    const out = must(s, report(id, result));
    const jump = simulate(out, out.minute + 500);
    let step = out;
    for (let m = 1; m <= 500; m++) step = simulate(step, out.minute + m).state;
    expect(step).toEqual(jump.state);
  });
});
