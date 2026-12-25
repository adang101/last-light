/**
 * No pay to win. Every action type a client may send is listed here as spending Cryo-stock or not (a new one fails to
 * compile and fails the test until it is listed), the places in the rules that write Cryo-stock are pinned, and every
 * spender is run against a colony to show it moves no seeded roll, odds, garrison, Alert or Detection.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS } from '../../src/data/campaign/actTwo';
import { EVENTS } from '../../src/data/campaign/events';
import { applyAction } from '../../src/shared/colony/actions';
import { SYNC_ACTION_TYPES } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { alertTierOf, footprintOf } from '../../src/shared/aegis/footprint';
import { hexGarrison } from '../../src/shared/aegis/garrison';
import { interceptionOdds, rollRunDetail } from '../../src/shared/eden/shuttle';
import { briefingOdds, garrisonOf } from '../../src/shared/missions/plan';
import { signatureBreakdown } from '../../src/shared/signal/signature';
import { adSpeedMinutes } from '../../src/shared/store/grants';
import { speedTimers } from '../../src/shared/store/timers';
import { everyTimer, START } from './helpers';

type ActionType = ColonyAction['type'];

/** `true`: it can spend Cryo-stock. The type makes a new action impossible to leave out. */
const SPENDS: Record<ActionType, boolean> = {
  speedUp: true,
  wake: true,
  chooseWake: true,
  answerEvent: true,
  abortConvoy: false,
  answerMissionEvent: false,
  armCrew: false,
  assign: false,
  assignPilot: false,
  autoAssign: false,
  beginActTwo: false,
  beginPrologue: false,
  build: false,
  callSupport: false,
  cancelCraft: false,
  cancelShuttle: false,
  chooseWreck: false,
  collect: false,
  collectAll: false,
  convertSalvage: false,
  craft: false,
  crewOrder: false,
  demolish: false,
  dig: false,
  dropToDefend: false,
  engage: false,
  enlist: false,
  equip: false,
  extractSquad: false,
  found: false,
  freeWake: false,
  goQuiet: false,
  holdSacrifice: false,
  improve: false,
  launchMission: false,
  letGoCall: false,
  lock: false,
  move: false,
  openBattle: false,
  overclock: false,
  pickAbility: false,
  playLiveFire: false,
  queueResearch: false,
  rebuildShuttle: false,
  recall: false,
  relieve: false,
  repairRoom: false,
  reportBattle: false,
  respec: false,
  respond: false,
  restore: false,
  runOrder: false,
  sendCrew: false,
  sendDown: false,
  setPreset: false,
  setPriorities: false,
  setRelaxedTimers: false,
  standDown: false,
  startConvoy: false,
  startHold: false,
  station: false,
  tellSignal: false,
  tightBeam: false,
  trainCinder: false,
  trainSoldier: false,
  unequip: false,
  unqueueResearch: false,
  upgrade: false,
  upgradeHull: false,
  upgradeShip: false,
  upgradeShuttle: false,
};

/** Every seeded number and every ground-war figure a purchase must leave alone. */
function fingerprint(s: ColonyState) {
  const revealed = s.eden.hexes.filter((h) => h.revealed).slice(0, 12);
  const squad = s.colonists.filter((c) => c.soldier?.active).map((c) => c.id);
  const hexes = revealed.map((h) => `${h.q},${h.r}`);
  return {
    seeds: [s.seed, s.rngState],
    missions: s.missions.map((m) => [
      m.battleSeed,
      m.garrisonSize,
      m.result ?? null,
      m.modifiers ?? null,
    ]),
    attacks: s.aegis.attacks,
    alert: [s.aegis.tier, alertTierOf(s), footprintOf(s)],
    detection: [s.signal?.detection ?? null, signatureBreakdown(s)],
    garrisons: hexes.map((h) => [hexGarrison(s, h), garrisonOf(s, 'assault', h)]),
    odds: hexes.map((h) =>
      briefingOdds(
        s,
        { kind: 'assault', hex: h, soldierIds: squad, supportId: null, doctrine: 'standard' },
        s.minute,
      ),
    ),
    shuttle: [
      interceptionOdds(s, s.minute + 180, true),
      rollRunDetail(s, s.minute + 180, true).outcome,
    ],
  };
}

const spend = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = applyAction(s, a, s.minute);
  expect(r.error, a.type).toBeUndefined();
  expect(r.state.resources.cryo, a.type).toBeLessThan(s.resources.cryo);
  return r.state;
};
const unchanged = (before: ColonyState, after: ColonyState) =>
  expect(fingerprint(after)).toEqual(fingerprint(before));

describe('no pay to win', () => {
  it('lists every action a client may send', () => {
    expect(Object.keys(SPENDS).sort()).toEqual([...SYNC_ACTION_TYPES].sort());
    expect(
      Object.keys(SPENDS)
        .filter((k) => SPENDS[k as ActionType])
        .sort(),
    ).toEqual(['answerEvent', 'chooseWake', 'speedUp', 'wake']);
  });

  it('knows every place the rules write Cryo-stock', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
        d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`],
      );
    const writes: Record<string, number> = {};
    // A named write of the stock, or a write through a computed resource id.
    const write = /resources(\.cryo|\[[^\]]+\])\s*([-+*]?=)(?!=)/g;
    for (const file of walk('src/shared')) {
      const n = readFileSync(file, 'utf8').match(write)?.length ?? 0;
      if (n) writes[file.replace('src/shared/', '')] = n;
    }
    expect(writes).toEqual({
      'campaign/actions.ts': 1, // chooseWake
      'campaign/effects.ts': 1, // answerEvent (and story rewards)
      'campaign/step.ts': 1, // chapter grants
      'colony/actions.ts': 1, // collect: trays, never Cryo-stock
      'colony/sim.ts': 1, // the daily gift
      'eden/cryo.ts': 1, // wake
      'eden/sim.ts': 1, // shuttle cargo
      'kindlings/recover.ts': 1, // recovery loot
      'missions/resolve.ts': 1, // mission loot
      'store/actions.ts': 1, // speedUp
      'store/grants.ts': 2, // the server's grants
    });
  });

  it('speeding up any timer moves no seeded roll, odds, garrison, Alert or Detection', () => {
    const s = everyTimer();
    const keys = speedTimers(s)
      .filter((t) => t.removable > 0)
      .map((t) => t.key);
    expect(keys.length).toBeGreaterThanOrEqual(8);
    for (const key of keys) {
      unchanged(s, spend(s, { type: 'speedUp', timer: key, cryo: 1000 }));
      // and the ad's speed-up, the same
      const copy = structuredClone(s);
      const timer = speedTimers(copy).find((t) => t.key === key)!;
      timer.remove(adSpeedMinutes(timer));
      unchanged(s, copy);
    }
  });

  it('the other three spenders buy people and story, not the ground war', () => {
    const s = everyTimer();
    delete s.military.hull.cryo_bay.thawing;
    s.rooms.push({
      id: 'q9',
      type: 'quarters',
      layer: 2,
      x: 0,
      cells: 3,
      tier: 2,
      tray: 0,
      powered: true,
    });
    unchanged(s, spend(s, { type: 'wake' }));

    const story = everyTimer();
    Object.assign(story.campaign, { mode: 'story', phase: 'chapter', chapter: 4, act: 1 });
    unchanged(story, spend(story, { type: 'chooseWake', choice: 'needed' }));

    const costly = [...EVENTS, ...ACT_TWO_EVENTS].flatMap((e) =>
      e.choices.flatMap((c, i) =>
        c.effects.some((f) => f.kind === 'resource' && f.resource === 'cryo' && f.amount < 0)
          ? [{ id: e.id, choice: i }]
          : [],
      ),
    );
    expect(costly.length).toBeGreaterThan(0);
    for (const { id, choice } of costly) {
      const card = everyTimer();
      card.campaign.mode = 'story';
      card.campaign.events.pending = { id, since: START };
      unchanged(card, spend(card, { type: 'answerEvent', eventId: id, choice }));
    }
  });
});
