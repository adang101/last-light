import { describe, expect, it } from 'vitest';
import { OPENING_MAX_INJURED, OPENING_ROOM_FLOOR } from '../../src/data/campaign/opening';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import {
  OPENING_STEPS,
  hangarSeed,
  hangarSetup,
  openingBattleSetup,
  openingSeed,
} from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { serializeColony, createColony } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction, ColonyState, OpeningStep } from '../../src/shared/colony/types';
import { processSync, parseSyncRequest } from '../../src/shared/colony/sync';
import { autoShipBattle } from '../../src/shared/shipbattle';
import { isInjured, integrityOf } from '../../src/shared/vault/rooms';
import { playPrologue } from './prologuePlayer';
import { applyAction as battleAct, createBattle } from '../../src/shared/battle';
import { createFairPlayer } from '../battle/fairBot';

const M = 1000;
const at = (step: OpeningStep, seed = 7): ColonyState =>
  playPrologue(createColony(seed, M), M, { until: (s) => s.campaign.opening?.step === step }).state;
const ok = (s: ColonyState, a: ColonyAction, minute = M): ColonyState => {
  const r = applyAction(s, a, minute);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('the opening (M4k part 3)', () => {
  it('plays every step in order and ends in chapter 1 with nobody dead', () => {
    const seen: string[] = [];
    const run = playPrologue(createColony(7, M), M, {
      until: (s) => {
        const step = s.campaign.opening?.step;
        if (step && seen[seen.length - 1] !== step) seen.push(step);
        return false;
      },
    });
    expect(seen).toEqual([...OPENING_STEPS]);
    const s = run.state;
    expect(s.campaign.mode).toBe('story');
    expect(s.campaign.chapter).toBe(1);
    expect(s.colonists.some((c) => c.named === 'hale')).toBe(false);
    expect(s.kindlings.wing.length).toBe(16);
    expect(s.colonists.filter((c) => c.soldier?.active).length).toBe(3);
    expect(s.colonists.length).toBe(createColony(7, M).colonists.length);
    expect(s.colonists.filter((c) => isInjured(c, s.minute)).length).toBeLessThanOrEqual(
      OPENING_MAX_INJURED,
    );
    for (const r of s.rooms) {
      // the struck rooms are the lances' own business (one held, two wrecked); all others are patched up
      const struck = ['hydroponics', 'reactor', 'quarters'].includes(r.type);
      if (!struck) expect(integrityOf(r)).toBeGreaterThanOrEqual(OPENING_ROOM_FLOOR);
    }
  }, 60_000);

  it('costs nothing to leave: a week later every step is where it was', () => {
    for (const step of OPENING_STEPS) {
      const s = at(step);
      expect(simulate(s, M + 10_000).state).toEqual(s);
    }
  }, 60_000);

  it('takes a battle only as the log that replays to its end', () => {
    const s = at('escape');
    const seed = openingSeed(s, 'escape');
    const { log } = autoShipBattle(openingBattleSetup(s, 'escape'), seed);
    const report = (a: Partial<{ seed: number; log: unknown[] }>) =>
      applyAction(s, { type: 'reportOpeningBattle', battle: 'escape', seed, log, ...a }, M);
    expect(report({ seed: seed + 1 }).ok).toBe(false);
    expect(report({ log: [[0, { type: 'vent', roomId: 'nowhere', open: true }]] }).ok).toBe(false);
    expect(
      report({
        log: [
          [5, { type: 'wing' }],
          [1, { type: 'wing' }],
        ],
      }).ok,
    ).toBe(false);
    const good = report({});
    expect(good.ok).toBe(true);
    expect(good.state.campaign.opening?.step).toBe('eden');
    // sent again, nothing happens twice
    const again = applyAction(
      good.state,
      { type: 'reportOpeningBattle', battle: 'escape', seed, log },
      M,
    );
    expect(again.ok).toBe(true);
    expect(again.state.campaign.opening).toEqual(good.state.campaign.opening);
    expect(again.state.colonists).toEqual(good.state.colonists);
    // a later battle cannot be claimed early, and the hangar needs a finished fight
    expect(applyAction(s, { type: 'reportOpeningBattle', battle: 'eden', seed, log }, M).ok).toBe(
      false,
    );
    const h = at('hangar');
    expect(
      applyAction(
        h,
        { type: 'reportOpeningBattle', battle: 'hangar', seed: hangarSeed(h), log: [] },
        M,
      ).ok,
    ).toBe(false);
  }, 60_000);

  it('the server refuses a malformed or oversized report', () => {
    const body = (action: object) => ({
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: M, action }],
    });
    const base = { type: 'reportOpeningBattle', battle: 'escape', seed: 1, log: [] as unknown[] };
    expect(() => parseSyncRequest(body(base))).not.toThrow();
    expect(() => parseSyncRequest(body({ ...base, battle: 'x' }))).toThrow();
    expect(() => parseSyncRequest(body({ ...base, log: Array(2001).fill([0, {}]) }))).toThrow();
    const row = {
      state: serializeColony(at('escape')),
      minute: M,
      seq: 0,
      version: COLONY_VERSION,
    };
    const s = at('escape');
    const seed = openingSeed(s, 'escape');
    const { log } = autoShipBattle(openingBattleSetup(s, 'escape'), seed);
    const good = processSync(row, parseSyncRequest(body({ ...base, seed, log })), M * 60_000, 1);
    expect(good.response.rejected).toEqual([]);
    expect(good.response.state.campaign.opening?.step).toBe('eden');
    const bad = processSync(row, parseSyncRequest(body(base)), M * 60_000, 1);
    expect(bad.response.rejected.length).toBe(1);
  }, 60_000);

  it('a fire in the slip waits for the player: Hale holds it but cannot put it out alone', () => {
    let s = playPrologue(createColony(7, M), M, {
      until: (x) => x.campaign.opening?.step === 'slip' && x.campaign.opening.stage === 2,
    }).state;
    const before = s.vault.incidents.find((i) => i.source === 'drill')!.strength;
    for (let i = 0; i < 20; i++) s = ok(s, { type: 'openingTick' });
    expect(s.vault.incidents.find((i) => i.source === 'drill')!.strength).toBe(before);
    expect(s.campaign.opening!.stage).toBe(2);
  });

  it('skips from any step to first orbit', () => {
    for (const step of OPENING_STEPS) {
      let s = at(step);
      s = ok(s, { type: 'skipOpening' });
      expect(s.campaign.opening?.step).toBe('orbit');
      s = ok(s, { type: 'continueOpening' });
      expect(s.campaign.mode).toBe('story');
      expect(s.campaign.chapter).toBe(1);
      expect(s.kindlings.wing.length).toBe(16);
      expect(s.rooms.some((r) => r.type === 'reactor' && integrityOf(r) >= 0)).toBe(true);
    }
  }, 60_000);

  it('moves a save from every old step to the nearest new one', () => {
    const old = (opening: object): ColonyState => {
      const s = at('slip') as unknown as Record<string, unknown> & { campaign: object };
      return migrateColony({ ...s, version: 13, campaign: { ...s.campaign, opening } });
    };
    const cases: [object, string, number][] = [
      [{ step: 'rooms', stage: 0, t: 0 }, 'slip', 0],
      [{ step: 'rooms', stage: 1, t: 0 }, 'slip', 1],
      [{ step: 'exercise', stage: 3, t: 4 }, 'slip', 3],
      [{ step: 'live_fire', stage: 3, t: 4, squad: ['c1'] }, 'slip', 3],
      [{ step: 'fall', stage: 3, t: 4, engagement: { last: false } }, 'escape', 3],
      [{ step: 'ambush', stage: 3, t: 4, engagement: { last: false } }, 'eden', 3],
      [{ step: 'ambush', stage: 3, t: 4, engagement: { last: true } }, 'lances', 3],
    ];
    for (const [op, step, stage] of cases) {
      const s = old(op);
      expect(s.version).toBe(COLONY_VERSION);
      expect(s.campaign.opening).toEqual({ step, stage, t: (op as { t: number }).t });
      // and it can be played on to chapter 1
      const done = ok(ok(s, { type: 'skipOpening' }), { type: 'continueOpening' });
      expect(done.campaign.chapter).toBe(1);
    }
    const story = playPrologue(createColony(3, M), M).state;
    expect(migrateColony({ ...story, version: 13 })).toEqual({ ...story, version: COLONY_VERSION });
  }, 60_000);
});

describe('the hangar deck', () => {
  it('takes a fought battle as its log, winnable by a scripted player, and hurts only the fallen', () => {
    let wins = 0;
    for (const seed of [7, 8, 9]) {
      const s = at('hangar', seed);
      let battle = createBattle(hangarSetup(s));
      const player = createFairPlayer();
      for (let i = 0; i < 600 && battle.outcome === 'ongoing'; i++) {
        const action = player(battle) ?? { type: 'endTurn' as const };
        const next = battleAct(battle, action);
        if (!next.ok) break;
        battle = next.state;
      }
      expect(battle.outcome).not.toBe('ongoing');
      if (battle.outcome === 'victory') wins++;
      const log = battle.actionLog.map((l) => l.action);
      const done = ok(s, {
        type: 'reportOpeningBattle',
        battle: 'hangar',
        seed: hangarSeed(s),
        log,
      });
      expect(done.campaign.opening?.step).toBe('lances');
      expect(done.colonists.length).toBe(s.colonists.length);
      // one action short is not a finished battle
      expect(
        applyAction(
          s,
          {
            type: 'reportOpeningBattle',
            battle: 'hangar',
            seed: hangarSeed(s),
            log: log.slice(0, -1),
          },
          M,
        ).ok,
      ).toBe(false);
    }
    expect(wins).toBeGreaterThanOrEqual(2);
  }, 120_000);
});
