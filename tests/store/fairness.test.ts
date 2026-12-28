/**
 * No pay to win. Every action type a client may send is listed here as spending Cryo-stock or not (a new one fails to
 * compile and fails the test until it is listed) and the places in the rules that write Cryo-stock are pinned. Every
 * free action is run from a real example and may never lower Cryo-stock. A speed-up may change Cryo-stock, its own
 * timer and that timer's ledger, and nothing else in the colony; the other spenders move no seeded roll, odds,
 * garrison, Alert or Detection.
 *
 * `fixtures/actions.json.gz` holds one successful {state, action, minute} of every action type, recorded from the test
 * suite (a hook on `applyAction` that kept the smallest state of each). A new action needs an entry there too.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ACT_TWO_EVENTS } from '../../src/data/campaign/actTwo';
import { EVENTS } from '../../src/data/campaign/events';
import { applyAction } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { serializeColony } from '../../src/shared/colony/state';
import { SYNC_ACTION_TYPES } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { alertTierOf, footprintOf } from '../../src/shared/aegis/footprint';
import { hexGarrison } from '../../src/shared/aegis/garrison';
import { interceptionOdds, rollRunDetail } from '../../src/shared/eden/shuttle';
import { briefingOdds, garrisonOf } from '../../src/shared/missions/plan';
import { signatureBreakdown } from '../../src/shared/signal/signature';
import { adSpeedMinutes } from '../../src/shared/store/grants';
import { setStore } from '../../src/shared/store/server';
import { speedTimers } from '../../src/shared/store/timers';
import type { TimerKind } from '../../src/shared/store/timers';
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
  setPost: false,
  repairKindling: true,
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
  openingTick: false,
  letBridgeChoose: false,
  continueOpening: false,
  reportOpeningBattle: false,
  leaveHangar: false,
  skipOpening: false,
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
  deferResearch: false,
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
    nextAttack: [s.aegis.nextAt, s.aegis.nextExtraAt],
    goods: [s.resources.rations, s.resources.alloys, s.resources.data, s.resources.salvage],
    xp: s.colonists.map((c) => c.soldier?.xp ?? null),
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

/** The paths at which two states differ; a value present on one side only is one path. */
function diff(a: unknown, b: unknown, path = ''): string[] {
  if (Object.is(a, b)) return [];
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return [path];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) =>
    diff(
      (a as Record<string, unknown>)[k],
      (b as Record<string, unknown>)[k],
      path ? `${path}.${k}` : k,
    ),
  );
}

/** What a speed-up of each kind of timer may write: the timer and its ledger. */
const TIMER_FIELDS: Record<TimerKind, RegExp> = {
  build: /^rooms\.\d+\.construction\.(remaining|sped)$/,
  upgrade: /^rooms\.\d+\.construction\.(remaining|sped)$/,
  repair: /^rooms\.\d+\.construction\.(remaining|sped)$/,
  dig: /^dig\.(remaining|sped)$/,
  eden_build: /^eden\.settlements\.\d+\.job\.(remaining|sped)$/,
  research: /^research\.active\.\d+\.(remaining|sped)$/,
  craft: /^military\.queue\.\d+\.(remaining|sped)$/,
  hull_upgrade: /^military\.hull\.(shuttle_bay|cryo_bay)\.upgrading\.(remaining|sped)$/,
  thaw: /^military\.hull\.cryo_bay\.thawing\.(remaining|sped)$/,
  healing: /^colonists\.\d+\.(injuredUntil|soldier\.woundedUntil|healSped(\..+)?)$/,
  hangar_repair: /^ground\.repair\.\d+\.(readyAt|sped(\..+)?)$/,
  // (`nextRun` is worked out from the flight and ready minutes)
  shuttle_rebuild: /^eden\.shuttle(\.second)?\.(readyAt|nextRun|rebuildSped(\..+)?)$/,
  shuttle_repair:
    /^eden\.shuttle(\.second)?\.(flyAt|nextRun|rollAt|repairSped(\..+)?|rollThreat(\..+)?)$/,
  squad_home:
    /^(missions\.\d+\.(returnAt|homeSped|homeMinutes)|colonists\.\d+\.soldier\.(homeAt|dropSped(\..+)?))$/,
};

/** Only Cryo-stock, the one timer's own fields, and the mark that the player is here. */
function onlyTheTimer(before: ColonyState, after: ColonyState, key: string, kind: TimerKind) {
  const changed = diff(before, after).filter(
    (p) => p !== 'resources.cryo' && p !== 'aegis.lastSeen',
  );
  expect(
    changed.filter((p) => !TIMER_FIELDS[kind].test(p)),
    key,
  ).toEqual([]);
  expect(changed.length, key).toBeGreaterThan(0);
  // one timer's record, except a dropped team, who share one
  const owners = new Set(changed.map((p) => /^.*?\.\d+(?=\.|$)/.exec(p)?.[0] ?? p.split('.')[0]));
  if (!key.startsWith('drop:')) expect(owners.size, key).toBe(1);
}

interface Example {
  state: ColonyState;
  action: ColonyAction;
  minute: number;
}
const examples = (): Record<string, Example> =>
  JSON.parse(gunzipSync(readFileSync('tests/store/fixtures/actions.json.gz')).toString()) as Record<
    string,
    Example
  >;

const spend = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = applyAction(s, a, s.minute);
  expect(r.error, a.type).toBeUndefined();
  expect(r.state.resources.cryo, a.type).toBeLessThan(s.resources.cryo);
  return r.state;
};
const unchanged = (before: ColonyState, after: ColonyState) =>
  expect(fingerprint(after)).toEqual(fingerprint(before));

/** `everyTimer` is assembled by hand: one free action first, so what every action tidies is already tidy. */
const settled = (): ColonyState =>
  applyAction(everyTimer(), { type: 'setRelaxedTimers', mode: 'doubled' }, START).state;

describe('no pay to win', () => {
  it('lists every action a client may send', () => {
    expect(Object.keys(SPENDS).sort()).toEqual([...SYNC_ACTION_TYPES].sort());
    expect(
      Object.keys(SPENDS)
        .filter((k) => SPENDS[k as ActionType])
        .sort(),
    ).toEqual(['answerEvent', 'chooseWake', 'repairKindling', 'speedUp', 'wake']);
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
      'hangar/actions.ts': 1, // repairKindling: her crew's wake
      'kindlings/recover.ts': 1, // recovery loot
      'missions/resolve.ts': 1, // mission loot
      'store/actions.ts': 1, // speedUp
      'store/grants.ts': 2, // the server's grants
    });
  });

  it('no free action ever lowers Cryo-stock', () => {
    const all = examples();
    for (const type of SYNC_ACTION_TYPES.filter((t) => !SPENDS[t as ActionType])) {
      const e = all[type];
      expect(e, `no example of ${type}`).toBeDefined();
      const state = migrateColony(serializeColony(e!.state));
      setStore(state, { on: true }, state.minute);
      state.resources.cryo = 400;
      const before = simulate(state, e!.minute).state.resources.cryo;
      const r = applyAction(state, e!.action, e!.minute);
      expect(r.error, type).toBeUndefined();
      expect(r.state.resources.cryo, type).toBeGreaterThanOrEqual(before);
    }
  }, 60_000);

  it('speeding up any timer changes that timer and nothing else', () => {
    const s = settled();
    const keys = speedTimers(s)
      .filter((t) => t.removable > 0)
      .map((t) => t.key);
    expect(keys.length).toBeGreaterThanOrEqual(8);
    const kinds = new Set<TimerKind>();
    for (const key of keys) {
      const { kind } = speedTimers(s).find((t) => t.key === key)!;
      kinds.add(kind);
      const paid = spend(s, { type: 'speedUp', timer: key, cryo: 1000 });
      onlyTheTimer(s, paid, key, kind);
      unchanged(s, paid);
      // and the ad's speed-up, the same
      const copy = structuredClone(s);
      const timer = speedTimers(copy).find((t) => t.key === key)!;
      timer.remove(adSpeedMinutes(timer));
      onlyTheTimer(s, copy, key, kind);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(9);
  });

  it('the other three spenders buy people and story, not the ground war', () => {
    const s = settled();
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
    const woken = spend(s, { type: 'wake' });
    unchanged(s, woken);
    expect(diff(s, woken).filter((p) => !/^(resources\.cryo|aegis\.lastSeen)$/.test(p))).toEqual([
      'military.hull.cryo_bay.thawing',
    ]);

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
