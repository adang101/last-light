/**
 * The server checks a hand-played battle (bible: "action log"). Every kind of battle is played here through the
 * client's own recording (the handoff, the engine's log, a save and a resume) and filed with the committed server
 * bundle, which must replay it to the same result. Edited logs and invented results are not taken as proof.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error the committed bundle is plain JavaScript
import { processSync } from '../../supabase/functions/_shared/colony.js';
import { ACT_TWO_SITES } from '../../src/data/campaign/actTwo';
import { SITES } from '../../src/data/campaign/chapters';
import { MAX_LOG_ACTIONS } from '../../src/data/missions/balance';
import {
  battleResultFrom,
  buildMissionBattle,
  killsFromLog,
} from '../../src/game/battle/missionBattle';
import { prepareMission, type MissionHost } from '../../src/game/battle/missionHandoff';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction, serializeColony, simulate } from '../../src/shared/colony';
import { cloneState } from '../../src/shared/colony/state';
import { at } from '../campaign/actTwoStates';
import type { BattleResult, ColonyState, SyncAction, SyncResponse } from '../../src/shared/colony';
import {
  applyAction as applyBattle,
  deserializeBattle,
  serializeBattle,
} from '../../src/shared/battle';
import { OBJECTIVE_BOTS } from '../battle/balance';
import { withAbilities } from '../battle/abilityBot';
import { garrisoned, must, strike } from '../aegisview/helpers';
import { launchCall, PAIRINGS, squad, stageOf, STAGE_GEAR, withCall } from '../calls/helpers';
import { baseWithSquad, launch, mission, soldier, stepTo, target } from './helpers';

const MS = 60_000;
const bot = withAbilities(OBJECTIVE_BOTS.tactical);

/** The client's side of one battle: open it through the handoff, play it (leaving and resuming once), score it. */
function handPlay(
  start: ColonyState,
  id: string,
): { result: BattleResult | null; opened: ColonyState } {
  let s = start;
  const host: MissionHost = {
    slot: 0,
    state: () => s,
    minute: () => s.minute,
    seq: () => 0,
    acked: () => 0,
    dispatch: (a) => {
      const r = applyAction(s, a, s.minute);
      s = r.state;
      return r.ok ? null : (r.error as never);
    },
  };
  const prepared = prepareMission(host, id, (k) => k);
  if (!prepared.ok) throw new Error(prepared.error);
  const { spec, names } = prepared.context;
  const initial = buildMissionBattle(spec, names);
  let state = initial;
  // A bot can stall on a map; a bolder one plays it then, from the start.
  for (const play of [bot, OBJECTIVE_BOTS.crude]) {
    state = initial;
    for (let n = 0; n < 600 && state.outcome === 'ongoing' && state.turn <= 40; n++) {
      if (n === 12) state = deserializeBattle(serializeBattle(state)); // left and resumed
      const r = applyBattle(state, play(state) ?? { type: 'endTurn' });
      if (!r.ok) throw new Error('the bot made an illegal move');
      state = r.state;
    }
    if (state.outcome !== 'ongoing') break;
  }
  if (state.outcome === 'ongoing') return { result: null, opened: s };
  const kills = killsFromLog(
    initial,
    state.actionLog.map((l) => l.action),
  );
  return { result: battleResultFrom(state, spec, kills), opened: s };
}

/** The server's side: the stored colony from before the opening, then the client's two actions. */
function file(before: ColonyState, id: string, ...reports: unknown[]): SyncResponse {
  const actions = [
    { seq: 1, minute: before.minute, action: { type: 'openBattle', missionId: id } },
    ...reports.map((result, i) => ({
      seq: 2 + i,
      minute: before.minute,
      action: { type: 'reportBattle', missionId: id, result },
    })),
  ] as SyncAction[];
  const row = {
    state: serializeColony(before),
    minute: before.minute,
    seq: 0,
    version: before.version,
  };
  // Long enough after the opening for a held result to apply.
  const request = { slot: 0, op: 'actions' as const, baseSeq: 0, actions };
  return processSync(row, request, (before.minute + 30) * MS, 1).response as SyncResponse;
}

const resultOn = (s: ColonyState, id: string) => s.missions.find((m) => m.id === id)?.result;

/** Play and file one battle: proven, applied, and the same result. False: no bot could finish it. */
function proven(before: ColonyState, id: string, what: string): boolean {
  const { result } = handPlay(before, id);
  if (!result) return false;
  expect(result.log, what).toBeDefined();
  const res = file(before, id, result, result);
  expect(res.battleFlags, what).toBeUndefined();
  expect(
    res.rejected.filter((r) => r.seq < 3),
    what,
  ).toEqual([]);
  const filed = resultOn(res.state, id);
  if (filed) {
    expect([filed.auto, filed.dead.length], what).toEqual([
      false,
      result.soldiers.filter((x) => x.dead).length,
    ]);
  }
  expect(res.state.aegis.attacks.find((a) => a.id === id)?.pendingResult, what).toBeUndefined();
  expect(serializeColony(res.state), what).not.toContain('"digest"');
  return true;
}

type Kind = 'gather' | 'scout' | 'capture' | 'assault';
function atContact(
  kind: Kind,
  seed: number,
  patch: (m: ColonyState['missions'][number]) => void = () => {},
): { s: ColonyState; id: string } {
  const { s, ids } = baseWithSquad(seed);
  const feature = kind === 'capture' ? 'relay' : kind === 'assault' ? 'stronghold' : undefined;
  const key = target(s, 2, 0, 'canyon', feature);
  s.intel[key] = 0;
  // Veterans, so the bot wins as often as it loses.
  for (const id of ids) {
    Object.assign(soldier(s, id), { rank: 'sergeant', xp: 500, weaponMark: 3, armorMark: 3 });
  }
  let out = must(s, launch(kind, key, ids.slice(0, 5), 'manual'));
  out = stepTo(out, mission(out).arriveAt).state;
  patch(mission(out));
  return { s: out, id: mission(out).id };
}

function defense(): { s: ColonyState; id: string } {
  const { s: base, ids, base: st, hex } = garrisoned();
  const s = must(base, { type: 'station', settlementId: st, soldierIds: ids.slice(0, 3) });
  const a = strike(s, hex, {
    status: 'awaiting_battle',
    contactAt: s.minute,
    soldierIds: ids.slice(0, 3),
    garrisonSize: 4,
    choice: 'defend',
  });
  return { s, id: a.id };
}

/** The Long Convoy's first ambush, defended: waiting at contact. */
function convoyAmbush(): { s: ColonyState; id: string } {
  let s = at('convoy');
  s.aegis.attacks = [];
  s.aegis.nextAt = s.minute + 40 * 1440;
  s.aegis.nextExtraAt = s.minute + 40 * 1440;
  s.signal!.sweep = null;
  s.signal!.sweepDay = Math.floor(s.minute / 1440) + 40;
  s.missions = [];
  const ids = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of ids) {
    Object.assign(c.soldier!, {
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  s = must(s, { type: 'startConvoy', route: 'river', soldierIds: ids.map((c) => c.id) });
  const attack = () => s.aegis.attacks.find((a) => a.story === 'convoy');
  for (let i = 0; i < 900 && attack()?.status !== 'awaiting_battle'; i++) {
    // the player at the screen
    s = simulate(markSeen(cloneState(s), s.minute + 1), s.minute + 1).state;
    const a = attack();
    if (a?.status === 'warning' && a.choice !== 'defend') {
      s = must(s, { type: 'respond', attackId: a.id, response: 'defend' });
    }
  }
  return { s, id: attack()!.id };
}

describe('the server replays every kind of hand-played battle to the same result', () => {
  const done = new Set<string>();
  (['scout', 'gather', 'capture', 'assault'] as const).forEach((kind, i) => {
    it(`a ${kind} mission`, () => {
      const { s, id } = atContact(kind, 3 + i);
      expect(proven(s, id, kind)).toBe(true);
    }, 60_000);
  });

  it('the ground war: a drop with a strike, support units, a storm, hostages', () => {
    const cases: [string, (m: ColonyState['missions'][number]) => void][] = [
      ['drop', (m) => (m.drop = true)],
      ['turret', (m) => (m.supportId = 'turret_kit')],
      ['mule', (m) => (m.supportId = 'mule')],
      ['storm', (m) => ((m.modifiers = ['storm', 'night']), (m.supportId = 'drone'))],
      ['hostages', (m) => (m.modifiers = ['hostages'])],
    ];
    cases.forEach(([name, patch], i) => {
      const { s, id } = atContact('gather', 11 + i, patch);
      expect(proven(s, id, name), name).toBe(true);
    });
  }, 60_000);

  const sites = [...SITES, ...ACT_TWO_SITES];
  const perPart = Math.ceil(sites.length / 6);
  [0, 1, 2, 3, 4, 5].forEach((part) => {
    it(`story sites and their bosses, of both acts, part ${part + 1}`, () => {
      sites.forEach((site, i) => {
        if (Math.floor(i / perPart) !== part) return;
        const { s, id } = atContact('assault', 21 + i, (m) => {
          m.story = site.id;
          m.kind = site.kind;
        });
        if (proven(s, id, site.id)) done.add(site.id);
      });
    }, 60_000);
  });

  it('proved every boss, and all but two sites', () => {
    expect(sites.some((x) => x.boss)).toBe(true);
    expect(sites.filter((x) => x.boss && !done.has(x.id))).toEqual([]);
    expect(sites.filter((x) => !done.has(x.id)).length).toBeLessThanOrEqual(2);
  });

  // Every archetype and every twist, each pairing adding one not yet seen.
  const seen = new Set<string>();
  const cover = PAIRINGS.filter(([a, t]) => {
    const fresh = !seen.has(a) || !seen.has(t);
    if (fresh) seen.add(a).add(t);
    return fresh;
  });
  const PARTS = 12;
  Array.from({ length: PARTS }, (_, part) => part).forEach((part) => {
    const list = cover.filter((_, i) => i % PARTS === part);
    it(`calls of every archetype and twist, part ${part + 1}`, () => {
      for (const [archetype, twist] of list) {
        const stage = stageOf(archetype);
        // Where the bots stall on one seed's map, another seed's call is tried.
        for (const from of [1, 40, 80]) {
          const { s, call } = withCall(stage, archetype, twist, from);
          const ids = squad(s, STAGE_GEAR[stage]);
          let out = must(s, launchCall(s, call, ids, { mode: 'manual' }));
          out = stepTo(out, out.missions.at(-1)!.arriveAt).state;
          const m = out.missions.find((x) => x.callId === call.id)!;
          // only a battle waiting at contact can be fought by hand
          if (m.status !== 'awaiting_battle') break;
          if (!proven(out, m.id, `${archetype}/${twist}`)) continue;
          done.add(archetype).add(twist);
          break;
        }
      }
    }, 60_000);
  });

  it('proved every kind of call and every twist at least once', () => {
    const wanted = new Set(PAIRINGS.flat());
    expect([...wanted].filter((x) => !done.has(x))).toEqual([]);
  });

  it('the Long Convoy, ambushed on the road', () => {
    const { s, id } = convoyAmbush();
    expect(proven(s, id, 'convoy')).toBe(true);
  }, 60_000);

  it('a counterattack, with relaxed timers', () => {
    const { s, id } = defense();
    const relaxed = must(s, { type: 'setRelaxedTimers', mode: 'doubled' });
    expect(proven(relaxed, id, 'defense')).toBe(true);
    expect(proven(s, id, 'defense')).toBe(true);
  }, 60_000);
});

describe('what the server does not take as proof', () => {
  let cache: { s: ColonyState; id: string; result: BattleResult } | undefined;
  /** A won battle, on the opened colony, with a Cryo-stock reward added after the setup was kept: only the loot changes. */
  const played = () => {
    if (cache) return cache;
    for (let seed = 3; seed < 12; seed++) {
      const { s: before, id } = atContact('scout', seed);
      const { result, opened } = handPlay(before, id);
      if (result?.outcome !== 'success') continue;
      // the stranded crew taken aboard: 5 Cryo-stock on a success
      opened.missions.find((m) => m.id === id)!.event = {
        kind: 'stranded',
        done: { choice: 0 },
      } as never;
      return (cache = { s: opened, id, result });
    }
    throw new Error('the bot won no battle');
  };
  const send = (patch: Partial<BattleResult>, clock?: () => number) => {
    const { s, id, result } = played();
    const res = processSync(
      { state: serializeColony(s), minute: s.minute, seq: 0, version: s.version },
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [
          {
            seq: 1,
            minute: s.minute,
            action: { type: 'reportBattle', missionId: id, result: { ...result, ...patch } },
          },
        ],
      },
      (s.minute + 30) * MS,
      1,
      undefined,
      clock,
    ).response as SyncResponse;
    return { flags: res.battleFlags?.map((f) => f.flag), filed: resultOn(res.state, id)!, res };
  };

  it('pays the Cryo-stock of a proven win', () => {
    expect(played().result.outcome).toBe('success');
    const honest = send({});
    expect(honest.flags).toBeUndefined();
    expect(honest.filed.loot.cryo).toBeGreaterThan(0);
  }, 60_000);

  it('takes the replay over an invented result', () => {
    const invented = send({
      outcome: 'failure',
      soldiers: played().result.soldiers.map((x) => ({ ...x, kills: 9 })),
    });
    expect(invented.flags).toEqual(['claim_overruled']);
    expect(invented.filed.outcome).toBe('success');
    expect(Object.values(invented.filed.kills)).not.toContain(9);
  }, 60_000);

  it('takes an edited, missing or oversized log as no proof: the result stands, without Cryo-stock', () => {
    const log = played().result.log!;
    const cases: [string, Partial<BattleResult>][] = [
      ['replay_mismatch', { log: log.slice(0, -3) }],
      ['replay_mismatch', { log: log.filter((_, i) => i !== 1) }],
      [
        'replay_mismatch',
        { log: [{ type: 'move', unitId: 'nobody', to: { x: 0, y: 0 } }] as never },
      ],
      ['replay_mismatch', { log: [null] as never }],
      ['replay_mismatch', { digest: '1' }],
      ['no_log', { log: undefined, digest: undefined }],
      ['log_too_big', { log: Array.from({ length: MAX_LOG_ACTIONS + 1 }, () => log[0]!) }],
    ];
    for (const [flag, patch] of cases) {
      const r = send(patch);
      expect(r.flags, flag).toEqual([flag]);
      expect(r.res.rejected, flag).toEqual([]);
      expect(r.filed.outcome, flag).toBe('success');
      expect(r.filed.loot.cryo ?? 0, flag).toBe(0);
    }
  }, 60_000);

  it('gives up a replay that takes too long, and still takes the report', () => {
    const { result } = played();
    let reads = 0;
    // Each look at the clock costs 100 ms, so the time runs out part way through the log.
    const slow = send({}, () => 100 * reads++);
    expect(slow.flags).toEqual(['out_of_time']);
    expect(reads).toBeLessThan(result.log!.length);
    expect(slow.res.rejected).toEqual([]);
    expect(slow.res.seq).toBe(1);
    expect(slow.filed.outcome).toBe('success');
    expect(slow.filed.loot.cryo ?? 0).toBe(0);
    expect(send({}, () => 0).flags).toBeUndefined();
  }, 60_000);

  it('does the same for a battle opened before its setup was kept', () => {
    const { s, id } = played();
    const mission = s.missions.find((m) => m.id === id)!;
    const setup = mission.battle;
    delete mission.battle;
    try {
      expect(send({}).flags).toEqual(['no_setup']);
    } finally {
      mission.battle = setup;
    }
  }, 60_000);

  it('keeps no setup on a mission once it has resolved', () => {
    const { res } = send({});
    expect(res.state.missions.every((m) => m.battle === undefined)).toBe(true);
    expect(simulate(res.state, res.state.minute + 1).state).toBeDefined();
  }, 60_000);
});
