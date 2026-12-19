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
import { t } from '../../src/i18n';
import { applyAction as applyBattle } from '../../src/shared/battle';
import {
  battleResultFrom,
  buildMissionBattle,
  buildMissionMap,
  killsFromLog,
  squadFromSpec,
} from '../../src/game/battle/missionBattle';
import {
  fileDueReport,
  prepareMission,
  queueReport,
  readPending,
  type MissionHost,
} from '../../src/game/battle/missionHandoff';
import { OBJECTIVE_BOTS } from '../battle/balance';
import { withAbilities } from '../battle/abilityBot';
import type { ClassId } from '../../src/shared/types';
import { replayBattle } from '../../src/shared/battle';
import { missionBattleSpec } from '../../src/shared/missions';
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
    expect(m.result!.loot).toEqual({ alloys: 80, rations: 60, salvage: 5 });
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
    expect(mission(out).result!.loot).toEqual({ alloys: 40, rations: 30, salvage: 2 }); // half loot on a partial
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

/** A battle just opened (the floor has not passed), with a result ready to file. */
function justOpened(seed = 21) {
  const { s, ids } = baseWithSquad(seed);
  const key = target(s, 2, 0, 'canyon');
  let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
  out = stepTo(out, mission(out).arriveAt).state;
  out = must(out, { type: 'openBattle', missionId: mission(out).id });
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
  return {
    s: out,
    ids: ids.slice(0, 4),
    id: m.id,
    result,
    floor: m.openedAt! + MIN_BATTLE_MINUTES,
  };
}

describe('a result filed before the floor is held, then applied (never lost)', () => {
  it('is accepted at any minute from the opening: held on the mission, applied by the sim at the floor', () => {
    const { s, id, result, floor } = justOpened();
    for (let at = s.minute; at < floor; at++) {
      const r = applyAction(s, report(id, result), at);
      expect(r.ok, `minute ${at}`).toBe(true);
      expect(r.events).toEqual([]);
      expect(mission(r.state).status).toBe('in_battle');
      expect(mission(r.state).pendingResult).toEqual(result);
      expect(mission(r.state).result).toBeUndefined();
    }
    const held = must(s, report(id, result));
    const one = simulate(held, floor - 1);
    expect(mission(one.state).pendingResult).toBeDefined();
    const done = simulate(held, floor);
    const m = mission(done.state);
    expect(m.pendingResult).toBeUndefined();
    expect(m.status).toBe('returning');
    expect(m.returnAt).toBe(floor + m.travelBack);
    const resolved = done.events.filter((e) => e.type === 'mission_resolved');
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toMatchObject({ minute: floor, auto: false, outcome: 'success' });
  });

  it('gives exactly what a report filed at the floor gives, in one jump or any split', () => {
    const { s, id, result, floor } = justOpened(22);
    const held = must(s, report(id, result));
    const lateFile = must(stepTo(s, floor).state, report(id, result));
    const target = floor + 400;
    const viaHold = simulate(held, target).state;
    const resultOf = (st: ColonyState) => mission(simulate(st, floor + 1).state).result;
    expect(resultOf(held)).toEqual(resultOf(lateFile));
    expect(resultOf(held)).toBeDefined();
    let split = held;
    for (let at = held.minute + 1; at <= target; at += 7)
      split = simulate(split, Math.min(at, target)).state;
    split = simulate(split, target).state;
    expect(split).toEqual(viaHold);
    // Deterministic: the same inputs again give the byte-identical colony.
    expect(serializeColony(simulate(must(s, report(id, result)), target).state)).toBe(
      serializeColony(viaHold),
    );
  });

  it('is validated as strictly as a later one: seed, squad, caps; nothing is held for a bad result', () => {
    const { s, id, result } = justOpened(23);
    const bad = 'colony.error.mission_bad_result';
    const mutate = (f: (r: BattleResult) => void): unknown => {
      const copy = structuredClone(result);
      f(copy);
      return copy;
    };
    for (const c of [
      mutate((r) => (r.battleSeed += 1)),
      mutate((r) => r.soldiers.pop()),
      mutate((r) => (r.soldiers[1]!.id = 'c15')),
      mutate((r) => (r.soldiers[0]!.kills = 100)),
      mutate((r) => (r.soldiers[0]!.hp = 11)),
    ]) {
      const r = applyAction(s, report(id, c), s.minute);
      expect(r.error).toBe(bad);
      expect(r.state).toEqual(s);
    }
    // Only an opened battle takes one at all.
    const { s: waiting } = baseWithSquad(24);
    expect(errorOf(waiting, report('m1', result))).toBe('colony.error.mission_unknown');
  });

  it("keeps XP and kills the server's: the garrison caps the kills, and extra fields are not stored", () => {
    const { s, id, result, floor } = justOpened(25);
    const padded = structuredClone(result) as BattleResult & { xp?: number };
    padded.xp = 9999;
    (padded.soldiers[0] as unknown as Record<string, unknown>).xp = 9999;
    padded.soldiers[3]!.kills = 99;
    const held = must(s, report(id, padded));
    expect(JSON.stringify(mission(held).pendingResult)).not.toContain('9999');
    const m = mission(simulate(held, floor).state);
    const garrison = m.garrisonSize;
    const total = Object.values(m.result!.kills).reduce((n, k) => n + k, 0);
    expect(total).toBeLessThanOrEqual(garrison);
    expect(m.result!.xp[m.soldierIds[0]!]).toBeLessThan(500);
  });

  it('a second report while one is held changes nothing; a report after the cap is refused', () => {
    const { s, id, result } = justOpened(26);
    const held = must(s, report(id, result));
    const other = { ...result, outcome: 'failure' as const };
    const again = applyAction(held, report(id, other), held.minute);
    expect(again.ok).toBe(true);
    expect(mission(again.state).pendingResult).toEqual(result); // the first one stands
    // Held results always apply at the floor, long before the cap; one that arrives past the cap finds it resolved.
    const late = applyAction(s, report(id, result), s.minute + BATTLE_MAX_MINUTES);
    expect(late.error).toBe('colony.error.mission_not_in_battle');
    expect(mission(late.state).result?.auto).toBe(true);
  });

  it('survives a save and a reload, and replays through sync byte for byte', () => {
    const { s, id, result, floor } = justOpened(27);
    const held = must(s, report(id, result));
    const back = migrateColony(serializeColony(held));
    expect(mission(back).pendingResult).toEqual(result);
    expect(serializeColony(simulate(back, floor + 50).state)).toBe(
      serializeColony(simulate(held, floor + 50).state),
    );
    const row: ColonyRow = {
      state: serializeColony(s),
      minute: s.minute,
      seq: 0,
      version: s.version,
    };
    const req = {
      slot: 0,
      op: 'actions' as const,
      baseSeq: 0,
      actions: [{ seq: 1, minute: s.minute, action: report(id, result) }],
    };
    const serverMs = (floor + 30) * 60_000 + 5_000;
    const first = processSync(row, req, serverMs, 1);
    expect(first.response.rejected).toEqual([]);
    expect(mission(first.response.state).status).toBe('returning');
    expect(mission(first.response.state).result?.auto).toBe(false);
    expect(processSync(first.row, req, serverMs, 1).row.state).toBe(first.row.state); // a retry
    expect(processSync(row, req, serverMs, 1).row.state).toBe(first.row.state); // a replay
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

describe('a bot-played mission battle is written back exactly once', () => {
  /**
   * A colony host over a plain state, as the colony scene is one: dispatch applies at the current minute and takes
   * the next sequence number; the test says when the server acknowledges (`ack`).
   */
  function hostOf(start: ColonyState) {
    let s = start;
    let seq = 0;
    let acked = 0;
    const dispatched: string[] = [];
    const host: MissionHost = {
      slot: 0,
      state: () => s,
      minute: () => s.minute,
      seq: () => seq,
      acked: () => acked,
      dispatch: (a) => {
        dispatched.push(a.type);
        const r = applyAction(s, a, s.minute);
        s = r.state;
        if (r.ok) seq++;
        return r.ok ? null : (r.error as never);
      },
    };
    return {
      host,
      dispatched,
      now: () => s,
      advance: (to: number) => (s = stepTo(s, to).state),
      ack: () => (acked = seq),
      /** The server never took the last action: the colony is back to what the server holds. */
      lose: (back: ColonyState) => {
        s = back;
        acked = seq;
      },
    };
  }
  const memory = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { n: number } => {
    const m = new Map<string, string>();
    return {
      n: 0,
      getItem: (k) => m.get(k) ?? null,
      setItem(k, v) {
        this.n++;
        m.set(k, v);
      },
      removeItem: (k) => void m.delete(k),
    };
  };

  /** Capture on a Vael relay with four soldiers, opened through the handoff; the bot plays the battle to its end. */
  function playCapture(seed: number) {
    const { s, ids } = baseWithSquad(seed);
    const key = target(s, 2, 0, 'canyon', 'relay');
    s.intel[key] = 0;
    let out = must(s, launch('capture', key, ids.slice(0, 4), 'manual'));
    out = stepTo(out, mission(out).arriveAt).state;
    const h = hostOf(out);
    const prepared = prepareMission(h.host, mission(out).id, t);
    if (!prepared.ok) throw new Error(prepared.error);
    const { context } = prepared;
    const initial = buildMissionBattle(context.spec, context.names);
    let state = initial;
    for (let i = 0; i < 4000 && state.outcome === 'ongoing' && state.turn <= 80; i++) {
      const action = OBJECTIVE_BOTS.tactical(state) ?? { type: 'endTurn' as const };
      const r = applyBattle(state, action);
      if (!r.ok) throw new Error(`bot made an illegal move ${action.type}`);
      state = r.state;
    }
    return { h, context, initial, state, key };
  }

  it('opens the battle once, files the finished result once, and a second ending changes nothing', () => {
    const { h, context, initial, state } = playCapture(11);
    expect(state.outcome).not.toBe('ongoing');
    expect(h.dispatched).toEqual(['openBattle']);
    expect(mission(h.now()).status).toBe('in_battle');
    // Preparing the same mission again does not open it twice (a resume).
    const again = prepareMission(h.host, context.missionId, t);
    expect(again.ok).toBe(true);
    expect(h.dispatched).toEqual(['openBattle']);

    const result = battleResultFrom(
      state,
      context.spec,
      killsFromLog(
        initial,
        state.actionLog.map((l) => l.action),
      ),
    );
    const store = memory();
    // The scene ends twice: the result is queued once.
    expect(queueReport(store, 0, { missionId: context.missionId, result })).toBe(true);
    expect(queueReport(store, 0, { missionId: context.missionId, result })).toBe(false);
    expect(store.n).toBe(1);

    // Filed at once, even inside the floor: the colony holds it until the floor, and the entry stays queued
    // until the server has acknowledged the action.
    expect(fileDueReport(h.host, store)).toBe('sent');
    expect(h.dispatched).toEqual(['openBattle', 'reportBattle']);
    expect(mission(h.now()).pendingResult).toBeDefined();
    expect(mission(h.now()).status).toBe('in_battle');
    expect(readPending(store, 0)).not.toBeNull();
    expect(fileDueReport(h.host, store)).toBe('waiting'); // not dispatched twice
    expect(h.dispatched).toEqual(['openBattle', 'reportBattle']);
    h.ack();
    expect(fileDueReport(h.host, store)).toBe('filed');
    expect(readPending(store, 0)).toBeNull();
    expect(fileDueReport(h.host, store)).toBe('none');
    // The floor passes: the result applies.
    h.advance(mission(h.now()).openedAt! + MIN_BATTLE_MINUTES);
    const m = mission(h.now());
    expect(m.status).toBe('returning');
    expect(m.result).toMatchObject({ auto: false, outcome: result.outcome });
    expect(m.result!.dead).toEqual(result.soldiers.filter((x) => x.dead).map((x) => x.id));
    // Soldiers who got out alive are never dead; the dead are gone from the colony, the rest are on the mission.
    for (const x of result.soldiers) {
      expect(h.now().colonists.some((c) => c.id === x.id)).toBe(!x.dead);
    }
    // A stray second file of the same result (a crash between dispatch and cleanup) is refused by the rules.
    queueReport(store, 0, { missionId: context.missionId, result });
    expect(fileDueReport(h.host, store)).toBe('dropped');
    expect(mission(h.now()).result).toEqual(m.result);
  }, 60_000);

  it('a report the server did not take stays queued and is sent again; a result is never lost', () => {
    const { h, context, state, initial } = playCapture(13);
    const result = battleResultFrom(
      state,
      context.spec,
      killsFromLog(
        initial,
        state.actionLog.map((l) => l.action),
      ),
    );
    const store = memory();
    queueReport(store, 0, { missionId: context.missionId, result });
    const before = h.now();
    expect(fileDueReport(h.host, store)).toBe('sent');
    // The server acknowledged the log but refused the report: the colony is back to in_battle with no result.
    h.lose(before);
    expect(fileDueReport(h.host, store)).toBe('sent');
    expect(h.dispatched).toEqual(['openBattle', 'reportBattle', 'reportBattle']);
    expect(readPending(store, 0)?.tries).toBe(2);
    // A report the server keeps refusing is given up on after MAX_REPORT_TRIES, not retried forever.
    h.lose(before);
    expect(fileDueReport(h.host, store)).toBe('sent');
    h.lose(before);
    expect(fileDueReport(h.host, store)).toBe('dropped');
    expect(readPending(store, 0)).toBeNull();
  }, 60_000);

  it('replaying the same seed and the same inputs gives the same result', () => {
    const a = playCapture(12);
    const b = playCapture(12);
    expect(b.state).toEqual(a.state);
    const log = (r: ReturnType<typeof playCapture>) => r.state.actionLog.map((l) => l.action);
    const resultOf = (r: ReturnType<typeof playCapture>) =>
      battleResultFrom(r.state, r.context.spec, killsFromLog(r.initial, log(r)));
    expect(resultOf(b)).toEqual(resultOf(a));
    // Replaying the saved action log on a fresh battle reproduces the final state: a reload mid-battle loses nothing.
    let replay = buildMissionBattle(a.context.spec, a.context.names);
    for (const action of log(a)) replay = applyBattle(replay, action).state;
    expect(replay).toEqual(a.state);
  }, 60_000);

  it('a result for a mission that resolved meanwhile (the 24-hour cap) is dropped, not filed', () => {
    const { h, context, state, initial } = playCapture(14);
    const result = battleResultFrom(
      state,
      context.spec,
      killsFromLog(
        initial,
        state.actionLog.map((l) => l.action),
      ),
    );
    const store = memory();
    queueReport(store, 0, { missionId: context.missionId, result });
    h.advance(mission(h.now()).openedAt! + BATTLE_MAX_MINUTES);
    expect(mission(h.now()).result?.auto).toBe(true);
    expect(fileDueReport(h.host, store)).toBe('dropped');
    expect(h.dispatched).toEqual(['openBattle']);
  }, 60_000);
});

describe('a bot battle with every class and every new Aegis unit is written back once and replays the same (M4b)', () => {
  const SQUADS: readonly (readonly ClassId[])[] = [
    ['scout', 'engineer', 'medic', 'heavy', 'rifleman'],
    ['marksman', 'scout', 'engineer', 'medic', 'heavy'],
  ];
  const PODS = [
    ['sentry', 'stalker', 'warden'],
    ['colossus', 'skiff'],
    ['walker', 'hierarch'],
  ];

  SQUADS.forEach((classes, i) => {
    it(`squad ${i + 1}: ${classes.join(', ')}`, () => {
      const { s, ids } = baseWithSquad(20 + i, 0, classes);
      // Rank the squad so the abilities are in play.
      for (const id of ids) {
        const rec = soldier(s, id);
        rec.rank = 'sergeant';
        rec.xp = 500;
      }
      const key = target(s, 2, 0, 'canyon');
      let out = must(s, launch('gather', key, ids.slice(0, 5), 'manual'));
      out = stepTo(out, mission(out).arriveAt).state;
      const spec = missionBattleSpec(out, mission(out).id)!;
      out = must(out, { type: 'openBattle', missionId: mission(out).id });
      const m = mission(out);
      spec.pods = PODS.map((p) => [...p]);
      const names = Object.fromEntries(ids.map((id) => [id, `N${id}`]));
      const map = buildMissionMap(spec);
      const squad = squadFromSpec(spec, names);
      expect(squad.every((x) => x.rank === 4)).toBe(true);
      const initial = buildMissionBattle(spec, names);
      expect(new Set(initial.units.filter((u) => u.team === 'enemy').map((u) => u.defId))).toEqual(
        new Set(PODS.flat()),
      );
      let state = initial;
      for (let n = 0; n < 4000 && state.outcome === 'ongoing' && state.turn <= 80; n++) {
        const action = withAbilities(OBJECTIVE_BOTS.tactical)(state) ?? {
          type: 'endTurn' as const,
        };
        const r = applyBattle(state, action);
        if (!r.ok) throw new Error(`bot made an illegal move ${JSON.stringify(action)}`);
        state = r.state;
      }
      // The same inputs give the same battle.
      const replay = replayBattle(
        { seed: spec.battleSeed, map, squad },
        state.actionLog.map((l) => l.action),
      );
      expect(replay.units.map((u) => [u.id, u.status, u.hp, u.pos])).toEqual(
        state.units.map((u) => [u.id, u.status, u.hp, u.pos]),
      );
      // Written back once.
      const result = battleResultFrom(
        state,
        spec,
        killsFromLog(
          initial,
          state.actionLog.map((l) => l.action),
        ),
      );
      const filed = applyAction(
        stepTo(out, m.openedAt! + MIN_BATTLE_MINUTES).state,
        report(m.id, result),
        m.openedAt! + MIN_BATTLE_MINUTES,
      );
      expect(filed.ok).toBe(true);
      const again = applyAction(filed.state, report(m.id, result), filed.state.minute);
      expect(again.ok).toBe(false);
    }, 120_000);
  });
});
