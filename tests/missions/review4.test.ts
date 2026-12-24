/**
 * Regression tests for the M3c review (round 4): the battle report is the server's to judge (XP, kills, opening,
 * timing), the auto-resolve seed cannot be shopped for, support units wait for the Hangar, the timeout is never
 * a shortcut, held targets pay nothing, and a home-coming still reports its loot.
 */
import { describe, expect, it } from 'vitest';
import {
  BATTLE_MAX_MINUTES,
  KILL_XP,
  MANUAL_WAIT_MINUTES,
  MIN_BATTLE_MINUTES,
  MISSION_MINUTES,
  MISSION_XP,
  LOOT,
  RANK_XP,
} from '../../src/data/missions/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { processSync } from '../../src/shared/colony/sync';
import { serializeColony } from '../../src/shared/colony/state';
import { buildColonyReport } from '../../src/shared/colony/report';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import type { BattleResult, ColonyState } from '../../src/shared/colony/types';
import type { ColonyRow } from '../../src/shared/colony';
import { autoXp, garrisonOf, lootFor } from '../../src/shared/missions';
import { manualXp } from '../../src/shared/missions/resolve';
import { errorOf, founded, settle } from '../eden/helpers';
import { baseWithSquad, launch, mission, must, soldier, stepTo, target } from './helpers';

const open = (s: ColonyState): { type: 'openBattle'; missionId: string } => ({
  type: 'openBattle',
  missionId: mission(s).id,
});

/** A manual gather at the hex 2 out, stepped to contact. */
function atContact(seed = 1, extra: Parameters<typeof launch>[4] = {}) {
  const { s, ids } = baseWithSquad(seed, 0);
  const hex = target(s, 2, 0, 'canyon');
  const squad = ids.slice(0, 4);
  let out = must(s, launch('gather', hex, squad, 'manual', extra));
  out = stepTo(out, mission(out).arriveAt).state;
  return { s: out, ids: squad, hex };
}

const resultOf = (
  s: ColonyState,
  per: (id: string, i: number) => Partial<BattleResult['soldiers'][number]> = () => ({}),
  outcome: BattleResult['outcome'] = 'success',
): BattleResult => ({
  battleSeed: mission(s).battleSeed,
  outcome,
  soldiers: mission(s).soldierIds.map((id, i) => ({
    id,
    hp: 5,
    maxHp: 10,
    wounded: false,
    dead: false,
    kills: 0,
    ...per(id, i),
  })),
});
const report = (s: ColonyState, result: unknown) =>
  ({ type: 'reportBattle', missionId: mission(s).id, result }) as never;

/** Open the battle and wait the minimum, so a report is allowed. */
function inBattle(s: ColonyState): ColonyState {
  const opened = must(s, open(s));
  return stepTo(opened, opened.minute + MIN_BATTLE_MINUTES).state;
}

describe("battle reports: XP and kills are the server's", () => {
  it('ignores the XP a client claims: it is the mission XP plus 10 per kill', () => {
    const { s, ids } = atContact(1);
    const fighting = inBattle(s);
    const cheat = resultOf(fighting, () => ({ kills: 0, xp: 500 }));
    const out = must(fighting, report(fighting, cheat));
    for (const id of ids) expect(mission(out).result!.xp[id]).toBe(MISSION_XP.gather);
    const home = stepTo(out, mission(out).returnAt!).state;
    expect(soldier(home, ids[0]!).xp).toBe(MISSION_XP.gather);
  });

  it('pays XP by outcome and by kill', () => {
    const { s, ids } = atContact(1);
    const fighting = inBattle(s);
    const out = must(
      fighting,
      report(
        fighting,
        resultOf(fighting, (_id, i) => ({ kills: i === 0 ? 2 : 0 }), 'partial'),
      ),
    );
    expect(mission(out).result!.xp[ids[0]!]).toBe(
      Math.floor(MISSION_XP.gather * 0.5) + 2 * KILL_XP,
    );
    expect(mission(out).result!.xp[ids[1]!]).toBe(Math.floor(MISSION_XP.gather * 0.5));
  });

  it("caps the squad's total kills at the garrison size stored at contact", () => {
    const { s, ids, hex } = atContact(1);
    const units = garrisonOf(s, 'gather', hex).reduce((n, pod) => n + pod.length, 0);
    expect(mission(s).garrisonSize).toBe(units);
    expect(units).toBeGreaterThan(0);
    const fighting = inBattle(s);
    const out = must(
      fighting,
      report(
        fighting,
        resultOf(fighting, () => ({ kills: 99 })),
      ),
    );
    const total = ids.reduce((n, id) => n + (mission(out).result!.kills[id] ?? 0), 0);
    expect(total).toBe(units);
    const xp = ids.reduce((n, id) => n + mission(out).result!.xp[id]!, 0);
    expect(xp).toBe(ids.length * MISSION_XP.gather + units * KILL_XP);
  });

  it('scouting is no XP farm: a cheating report earns the scout XP and nothing more', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 1, 0, 'flats');
    let out = must(s, launch('scout', hex, ids.slice(0, 4), 'manual'));
    out = stepTo(out, mission(out).arriveAt).state;
    out = inBattle(out);
    out = must(
      out,
      report(
        out,
        resultOf(out, () => ({ kills: 99 })),
      ),
    );
    const total = ids.slice(0, 4).reduce((n, id) => n + (mission(out).result!.xp[id] ?? 0), 0);
    expect(total).toBeLessThanOrEqual(4 * MISSION_XP.scout + mission(out).garrisonSize * KILL_XP);
  });
});

describe('battle reports: opening, timing and the caps', () => {
  it('openBattle moves a waiting mission to in_battle at the minute; nothing else opens', () => {
    const { s } = atContact(1);
    const out = must(s, open(s));
    expect(mission(out)).toMatchObject({ status: 'in_battle', openedAt: s.minute });
    expect(errorOf(out, open(out))).toBe('colony.error.mission_not_awaiting');
    expect(errorOf(s, { type: 'openBattle', missionId: 'm999' })).toBe(
      'colony.error.mission_unknown',
    );
  });

  it('a report needs an opened battle; one filed before MIN_BATTLE_MINUTES is held, not refused', () => {
    const { s } = atContact(1);
    expect(errorOf(s, report(s, resultOf(s)))).toBe('colony.error.mission_not_in_battle');
    const opened = must(s, open(s));
    const early = stepTo(opened, opened.minute + MIN_BATTLE_MINUTES - 1).state;
    const held = must(early, report(early, resultOf(early)));
    expect(mission(held).status).toBe('in_battle');
    expect(mission(held).pendingResult).toBeDefined();
    const ready = stepTo(opened, opened.minute + MIN_BATTLE_MINUTES).state;
    expect(errorOf(ready, report(ready, resultOf(ready)))).toBeUndefined();
  });

  it('a backdated report after the timeout is refused through sync (nothing was opened)', () => {
    const { s } = atContact(1);
    const m = mission(s);
    const row: ColonyRow = {
      state: serializeColony(s),
      minute: s.minute,
      seq: 0,
      version: COLONY_VERSION,
    };
    const late = (s.minute + 600) * 60_000;
    const out = processSync(
      row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: m.arriveAt + 1, action: report(s, resultOf(s)) }],
      },
      late,
      1,
    );
    expect(out.response.rejected.map((r) => r.error)).toEqual([
      'colony.error.mission_not_in_battle',
    ]);
    // The squad fought it on Cautious instead, with no hand-played result.
    const done = out.response.state.missions[0];
    expect(done?.result?.auto ?? true).toBe(true);
  });

  it('opening and reporting in one batch cannot skip the minimum: the minute clamps to the stored one', () => {
    const { s } = atContact(1);
    const row: ColonyRow = {
      state: serializeColony(s),
      minute: s.minute,
      seq: 0,
      version: COLONY_VERSION,
    };
    const fighting = must(s, open(s));
    const out = processSync(
      row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [
          { seq: 1, minute: s.minute, action: open(s) },
          { seq: 2, minute: s.minute - 50, action: report(fighting, resultOf(fighting)) },
        ],
      },
      (s.minute + 20) * 60_000,
      1,
    );
    // Accepted and held: it applies at the floor, never earlier, however it was backdated.
    expect(out.response.rejected).toEqual([]);
    const done = out.response.state.missions[0];
    expect(done?.result?.auto).toBe(false);
    expect(done?.returnAt).toBeGreaterThanOrEqual(s.minute + MIN_BATTLE_MINUTES + done!.travelBack);
  });

  it('an opened battle left alone for 24 hours resolves on Cautious with no deaths', () => {
    const { s } = atContact(1);
    for (const c of s.colonists) if (c.soldier) c.soldier.armorMark = 1;
    const opened = must(s, open(s));
    const before = stepTo(opened, opened.minute + BATTLE_MAX_MINUTES - 1).state;
    expect(mission(before).status).toBe('in_battle');
    const done = stepTo(before, opened.minute + BATTLE_MAX_MINUTES).state;
    const m = mission(done);
    expect(m.status).toBe('returning');
    expect(m.doctrine).toBe('cautious');
    expect(m.result).toMatchObject({ auto: true, dead: [] });
  });
});

describe('auto-resolve and the timeout', () => {
  it('the roll cannot be shopped for by launching at another minute', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'canyon');
    const seeds = new Set<number>();
    let later = s;
    for (let k = 0; k < 6; k++) {
      later = stepTo(later, later.minute + 7).state;
      seeds.add(mission(must(later, launch('gather', hex, ids, 'auto'))).battleSeed);
    }
    expect(seeds.size).toBe(1);
  });

  it('no support unit can be sent until the Hangar exists', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    for (const supportId of ['ironclad', 'drone', 'nonsense']) {
      expect(errorOf(s, launch('assault', hex, ids, 'auto', { supportId }))).toBe(
        'colony.error.mission_no_support',
      );
    }
    expect(errorOf(s, launch('assault', hex, ids, 'auto'))).toBeUndefined();
  });

  it('a battle nobody opens goes to work on Cautious: never faster than an auto mission', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'canyon');
    const manual = must(s, launch('gather', hex, ids, 'manual'));
    const auto = must(s, launch('gather', hex, ids, 'auto', { doctrine: 'cautious' }));
    const arrive = mission(manual).arriveAt;
    expect(mission(auto).arriveAt).toBe(arrive);
    const waiting = stepTo(manual, arrive + MANUAL_WAIT_MINUTES).state;
    const m = mission(waiting);
    expect(m.status).toBe('working');
    expect(m.completeAt).toBe(arrive + Math.ceil(MISSION_MINUTES.gather * 1.5));
    expect(m.completeAt!).toBeGreaterThanOrEqual(mission(auto).completeAt!);
    const resolved = stepTo(waiting, Math.max(m.completeAt!, waiting.minute + 1)).state;
    expect(mission(resolved).result?.auto).toBe(true);
  });

  it('the doctrine loot factor applies to auto results only', () => {
    const base = LOOT.gather;
    expect(lootFor('gather', 'success', false, 'aggressive')).toEqual(base);
    expect(lootFor('gather', 'success', false, 'cautious')).toEqual(base);
    expect(lootFor('gather', 'success', true, 'aggressive').alloys).toBeGreaterThan(
      lootFor('gather', 'success', true, 'cautious').alloys!,
    );
    const { s } = atContact(1, { doctrine: 'cautious' });
    const fighting = inBattle(s);
    const out = must(fighting, report(fighting, resultOf(fighting)));
    expect(mission(out).result!.loot).toEqual(base);
  });
});

describe('XP values', () => {
  it('Scout 20, Gather 25, Capture 60, Assault 100, and the rank thresholds 100/250/500/900/1500', () => {
    expect(MISSION_XP).toEqual({
      scout: 20,
      gather: 25,
      capture: 60,
      assault: 100,
      sabotage: 60, // M4e
      recovery: 40, // the old Rescue's 40 (M4j)
      pickup: 10,
    });
    expect(RANK_XP.map(([, xp]) => xp)).toEqual([0, 100, 250, 500, 900, 1500]);
    expect(autoXp('assault', 'success')).toBe(80);
    expect(manualXp('assault', 'success', 3)).toBe(100 + 3 * KILL_XP);
    expect(manualXp('assault', 'failure', 0)).toBe(25);
  });
});

describe('held targets', () => {
  it('a Gather on a hex that became held pays no loot, and the home-coming says why', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon');
    let out = must(s, launch('gather', hex, ids, 'auto'));
    const base = out.eden.settlements[0]!;
    base.held.push(hex); // land grew over the target while the squad was on its way
    const m = mission(out);
    out = stepTo(out, m.completeAt!).state;
    expect(mission(out).result).toMatchObject({ held: true, loot: {} });
    const home = stepTo(out, mission(out).returnAt!);
    const ev = home.events.find((e) => e.type === 'mission_returned');
    expect(ev).toMatchObject({ held: true, loot: {} });
  });

  it('a Dig Site needs a Ruin the settlement holds', () => {
    const { s, id } = founded(1, 0);
    settle(s, id, 2);
    s.resources.alloys = 1000;
    const home = s.eden.settlements[0]!;
    const edge = target(s, 2, 0, 'canyon', 'ruin'); // revealed, next to held land, not held
    home.held = home.held.filter((k) => k !== edge);
    const improve = {
      type: 'improve',
      settlementId: id,
      hex: edge,
      improvement: 'dig_site',
    } as const;
    expect(errorOf(s, improve)).toBe('colony.error.eden_ruin_not_held');
    home.held.push(edge); // held after a capture
    expect(errorOf(s, improve)).toBeUndefined();
  });
});

describe('the report shows loot when the squad comes home in the window', () => {
  it('a mission resolved before the window still has its entry, with loot', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'canyon');
    let out = must(s, launch('gather', hex, ids, 'auto'));
    out = stepTo(out, mission(out).completeAt!).state;
    expect(mission(out).status).toBe('returning');
    const window = stepTo(out, mission(out).returnAt!);
    const r = buildColonyReport(out, window.state, window.events);
    const entry = r.entries.find((e) => e.kind === 'mission');
    expect(entry).toMatchObject({ kind: 'mission', missionKind: 'gather', hex });
    expect(Object.keys((entry as { loot: object }).loot).length).toBeGreaterThan(0);
  });
});

describe('save v4 carries the new mission shape', () => {
  it('a launched mission starts with no garrison size and no opening', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const out = must(s, launch('gather', target(s, 2, 0, 'canyon'), ids, 'manual'));
    expect(mission(out)).toMatchObject({ garrisonSize: 0, openedAt: null });
    expect(applyAction(out, { type: 'autoAssign' }, out.minute).ok).toBe(true);
  });
});
