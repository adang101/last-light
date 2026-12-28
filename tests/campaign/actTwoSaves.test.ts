import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { campaignView, objectives } from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { serializeColony } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { runActTwo } from './actTwoPlayer';

/**
 * Every existing save gets a story that can be finished (M4g, save v12). The fixtures were written by version 11,
 * before the bump; the staged states take a colony that was waiting in Act II and change what had already happened.
 * Each is then played to the end by the Act II gate's scripted player.
 */
const raw = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, 'fixtures', `v11-${name}.json`), 'utf8'));
const load = (name: string): ColonyState => migrateColony(raw(name));

/** Play it out: within 45 sessions, with nobody lost to a stuck story. */
function finishes(s: ColonyState, seed = 3): ColonyState {
  const run = runActTwo(seed, { from: s, maxSessions: 45 });
  expect(run.finishedSession, JSON.stringify(run.state.campaign.done)).not.toBeNull();
  expect(run.state.campaign.flags).toContain('act_2_complete');
  return run.state;
}

/** No small craft, K-01 and K-02 wrecks. */
const NO_CRAFT = {
  craft: [],
  kindlings: [1, 2].map((no) => ({
    no,
    status: 'wreck',
    post: 'stood_down',
    pilot: null,
    until: 0,
  })),
};

describe('version 11 saves', () => {
  it.each(['act2-fresh', 'act2-days', 'act2-progress', 'act2-no-hale'])(
    'v11-%s: gets Act II at chapter 5 with nothing lost, and finishes it',
    (name) => {
      const old = raw(name);
      const s = load(name);
      expect(s.version).toBe(COLONY_VERSION);
      expect(s.campaign).toMatchObject({ act: 2, chapter: 5, phase: 'chapter' });
      expect(s.colonists).toEqual(old.colonists);
      expect(s.eden.hexes).toEqual(old.eden.hexes);
      expect(s.resources).toEqual(old.resources);
      expect(migrateColony(serializeColony(s))).toEqual(s);
      finishes(s);
    },
    60_000,
  );

  it('counts at once what had already been done', () => {
    const s = load('act2-progress');
    const t = simulate(s, s.minute + 1).state;
    expect(objectives(t).find((g) => g.id === 'dampener')?.done).toBe(true);
    const end = finishes(s);
    expect(end.campaign.won).not.toContain('dampener_node');
    expect(end.campaign.won).not.toContain('uplink_v1');
    expect(end.campaign.won).not.toContain('cinderfall');
    expect(end.campaign.won).not.toContain('probe_wreck');
  }, 60_000);

  it('v11-act1-complete: offers Act II, which then finishes', () => {
    const s = load('act1-complete');
    expect(s.campaign.act).toBe(1);
    expect(campaignView(s).canBeginActTwo).toBe(true);
    expect(s.campaign.act2).toBeUndefined();
    finishes(s);
  }, 60_000);

  it('v11-act1-mid and v11-sandbox are left as they were', () => {
    for (const name of ['act1-mid', 'sandbox']) {
      const old = raw(name);
      const s = load(name);
      // v15 adds only the count of forward sections open (none in these), v16 the hangars' craft
      expect(s).toEqual({ ...old, version: COLONY_VERSION, sectionsOpen: 0, hangar: NO_CRAFT });
      expect(applyAction(s, { type: 'beginActTwo' }, s.minute).error).toBe(
        'colony.error.story_act_two_not_ready',
      );
    }
  });
});

describe('staged colonies already in Act II', () => {
  const staged: Record<string, (s: ColonyState) => void> = {
    'Hale lies wounded for a week': (s) => {
      const hale = s.colonists.find((c) => c.named === 'hale')!;
      hale.injuredUntil = s.minute + 7 * 1440;
      hale.soldier!.woundedUntil = s.minute + 7 * 1440;
    },
    'Hale is posted away from the ship': (s) => {
      const hale = s.colonists.find((c) => c.named === 'hale')!;
      hale.soldier!.stationedAt = s.eden.settlements[0]!.id;
    },
    'nobody outranks a recruit': (s) => {
      s.colonists = s.colonists.filter((c) => c.named !== 'hale');
      for (const c of s.colonists) {
        if (c.soldier) Object.assign(c.soldier, { rank: 'recruit', xp: 0 });
      }
    },
    'the only settlement is gone': (s) => {
      for (const c of s.colonists) {
        c.settlementId = null;
        if (c.soldier) c.soldier.stationedAt = null;
      }
      const held = new Set(s.eden.settlements.flatMap((x) => x.held));
      for (const h of s.eden.hexes) {
        if (held.has(`${h.q},${h.r}`)) delete h.improvement;
      }
      s.eden.settlements = [];
      s.eden.shuttle.down = [];
      s.eden.shuttle.up = [];
      s.eden.shuttle.bound = {};
    },
    'every squad is in the field': (s) => {
      const ids = s.colonists
        .filter((c) => c.soldier?.active)
        .slice(0, 4)
        .map((c) => c.id);
      for (const c of s.colonists) {
        if (ids.includes(c.id)) Object.assign(c.soldier!, { woundedUntil: 0, stationedAt: null });
      }
      const r = applyAction(
        s,
        { type: 'launchMission', kind: 'scout', hex: '3,0', soldierIds: ids, mode: 'auto' },
        s.minute,
      );
      expect(r.error).toBeUndefined();
      Object.assign(s, r.state);
    },
    'the K-12 and K-07 wrecks are long recovered': (s) => {
      for (const k of s.kindlings.wing) {
        if (k.no === 7 || k.no === 12) Object.assign(k, { status: 'recovered', box: true });
      }
    },
    'the player is gone for twelve days': (s) => {
      Object.assign(s, simulate(s, s.minute + 12 * 1440).state);
    },
  };

  it.each(Object.keys(staged))(
    '%s: the act can still be finished',
    (name) => {
      const s = load('act2-fresh');
      staged[name]!(s);
      finishes(s);
    },
    60_000,
  );
});
