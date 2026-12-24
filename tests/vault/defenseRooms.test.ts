/**
 * The defensive rooms, the ship upgrade, the regions and the read models of M4c (bible: "Defensive rooms", "Regions",
 * "Chapel and Memorial"), plus the v6 to v7 save migration.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { CHAPTERS } from '../../src/data/campaign/chapters';
import { START_REGION, VIGIL_REGIONS, regionName } from '../../src/data/eden/regions';
import {
  ARMORY_ARMS,
  CHAPEL_MORALE,
  COVERING_FIRE_MINUTES,
  POINT_DEFENSE_STOP,
  SHIP_UPGRADES,
} from '../../src/data/vault/balance';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction, canPerform } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyState, Room } from '../../src/shared/colony/types';
import { startChapter } from '../../src/shared/campaign/step';
import { effectiveOrder, interceptionOdds, vigilActive } from '../../src/shared/eden/shuttle';
import {
  activateVigil,
  armedIds,
  armoryCapacity,
  chapelBonus,
  coveringReady,
  memorialWall,
  pointDefenseStop,
  recordFallen,
  shieldCapacity,
  sensorLead,
  shieldView,
  shipStatus,
  vigilSchedule,
  boardersInRoom,
  coveringFireView,
  defensiveRooms,
} from '../../src/shared/vault';
import { addRoom } from '../colony/helpers';
import { addDefense, scenario } from './scenarios';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const roomOfType = (s: ColonyState, type: string): Room =>
  s.rooms.find((r) => r.type === type) as Room;

function defended(tier = 1): ColonyState {
  const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1', 'v2'], chapter: 8 });
  const rooms = addDefense(s);
  for (const r of rooms) if (r.type !== 'reactor') r.tier = tier as Room['tier'];
  return s;
}

describe('Point Defense', () => {
  it('stops the tier chance with a full crew, less with a thin one, nothing unstaffed', () => {
    for (const tier of [1, 2, 3]) {
      const s = defended(tier);
      const pd = roomOfType(s, 'point_defense');
      pd.cells = 2;
      const slots = 4;
      const crew = s.colonists.filter((c) => c.roomId === pd.id);
      for (const c of s.colonists) if (c.roomId === pd.id) c.roomId = null;
      for (const c of s.colonists.filter((x) => x.roomId === null).slice(0, slots))
        c.roomId = pd.id;
      expect(crew.length).toBeGreaterThan(0);
      expect(pointDefenseStop(s)).toBeCloseTo(POINT_DEFENSE_STOP[tier - 1]!, 6);
      for (const c of s.colonists.filter((x) => x.roomId === pd.id).slice(2)) c.roomId = null;
      expect(pointDefenseStop(s)).toBeCloseTo(POINT_DEFENSE_STOP[tier - 1]! / 2, 6);
      for (const c of s.colonists) if (c.roomId === pd.id) c.roomId = null;
      expect(pointDefenseStop(s)).toBe(0);
    }
  });

  it('is built only once the story opens it, and the chapter 4 list names it', () => {
    expect(CHAPTERS.find((c) => c.n === 4)!.unlocks).toContain('point_defense');
    const s = scenario({ seed: 5, act: 1, tier: 1, vigils: ['v1'] });
    s.vault.unlocks = s.vault.unlocks.filter((u) => u !== 'point_defense');
    s.campaign.unlocks = s.campaign.unlocks.filter((u) => u !== 'point_defense');
    const build = {
      builderId: s.colonists[0]!.id,
      type: 'build',
      roomType: 'point_defense',
      layer: 0,
      x: 3,
      cells: 1,
    } as const;
    expect(canPerform(s, build, s.minute).ok).toBe(false);
    startChapter(s, 4, s.minute, []);
    expect(s.vault.unlocks).toContain('point_defense');
    expect(s.campaign.unlocks).toContain('point_defense');
    expect((canPerform(s, build, s.minute) as { error?: string }).error).toBeUndefined();
  });
});

describe('Covering fire', () => {
  it('is ready only with crew at a standing Point Defense, and the shuttle then flies it at -8', () => {
    const s = defended();
    markSeen(s, s.minute);
    expect(coveringReady(s)).toBe(true);
    s.eden.shuttle.order = 'covering';
    expect(effectiveOrder(s, s.minute)).toBe('covering');
    const odds = interceptionOdds(s, s.minute, false);
    expect(odds.parts.order).toBe(-8);
    // away: the run flies Standard
    expect(effectiveOrder(s, s.minute + 600)).toBe('standard');
    const pd = roomOfType(s, 'point_defense');
    for (const c of s.colonists) if (c.roomId === pd.id) c.roomId = null;
    expect(coveringReady(s)).toBe(false);
    expect(effectiveOrder(s, s.minute)).toBe('standard');
    expect(applyAction(s, { type: 'runOrder', order: 'covering' }, s.minute).ok).toBe(false);
  });

  it('flying it takes the Point Defense offline for 30 minutes', () => {
    const s = defended();
    markSeen(s, s.minute);
    const r = applyAction(s, { type: 'runOrder', order: 'covering' }, s.minute);
    expect(r.ok).toBe(true);
    const t = r.state;
    const next = t.eden.shuttle.nextRun;
    markSeen(t, next);
    const out = simulate(t, next);
    const ev = out.events.find((e) => e.type === 'covering_fire');
    expect(ev).toBeDefined();
    expect(out.state.vault.coveringUntil).toBe(next + COVERING_FIRE_MINUTES);
    expect(coveringReady(out.state, next + 1)).toBe(false);
    expect(coveringFireView(out.state).cooldownUntil).toBe(next + COVERING_FIRE_MINUTES);
    expect(pointDefenseStop(out.state, next + 1)).toBe(0);
    expect(coveringReady(out.state, next + COVERING_FIRE_MINUTES)).toBe(true);
  });
});

describe('Shield Array, Sensor Suite, Armory', () => {
  it('Shield Array tier 3 holds 3 charges and Sensor Suite tier 3 warns 30 minutes ahead', () => {
    const s = defended(3);
    expect(shieldCapacity(s)).toBe(3);
    expect(shieldView(s).capacity).toBe(3);
    expect(sensorLead(s)).toBe(30);
    const v = vigilSchedule(s)[0]!;
    expect(v.nextPassAt - v.warnAt).toBe(30);
  });

  it('the Armory arms 4, 8 or 12 by tier, only while someone works in it', () => {
    for (const tier of [1, 2, 3]) {
      const s = defended(tier);
      expect(armoryCapacity(s)).toBe(ARMORY_ARMS[tier - 1]);
      expect(armedIds(s).size).toBe(Math.min(ARMORY_ARMS[tier - 1]!, s.colonists.length));
      const arm = roomOfType(s, 'armory');
      for (const c of s.colonists) if (c.roomId === arm.id) c.roomId = null;
      expect(armoryCapacity(s)).toBe(0);
      expect(armedIds(s).size).toBe(0);
    }
  });

  it('arms soldiers always, then the pinned crew, then the best Combat', () => {
    const s = defended();
    const [a, b, c, d, e, f] = s.colonists.filter((x) => x.roomId === null || true);
    a!.skills = { ...a!.skills, combat: 9 };
    f!.skills = { ...f!.skills, combat: 10 };
    b!.soldier = {
      classId: 'rifleman',
      rank: 'private',
      xp: 0,
      kills: 0,
      weaponMark: 1,
      armorMark: 1,
      active: true,
      missionId: null,
      woundedUntil: 0,
    } as never;
    for (const x of s.colonists) if (x !== a && x !== f) x.skills = { ...x.skills, combat: 0 };
    const pins = applyAction(s, { type: 'armCrew', colonistIds: [e!.id, d!.id] }, s.minute);
    expect(pins.ok).toBe(true);
    const armed = armedIds(pins.state);
    expect(armed.has(b!.id)).toBe(true); // soldier
    expect(armed.has(e!.id) && armed.has(d!.id)).toBe(true); // pins
    expect(armed.size).toBe(ARMORY_ARMS[0]! + 1); // the soldier does not take a place
    expect(armed.has(f!.id)).toBe(true); // best Combat fills the rest
    expect(armed.has(c!.id) || armed.has(a!.id)).toBe(true);
    expect(applyAction(s, { type: 'armCrew', colonistIds: ['nobody'] }, s.minute).ok).toBe(false);
  });
});

describe('Pressure doors', () => {
  it('need Damage Control, cost 300 Alloys and are bought once', () => {
    const s = scenario({ seed: 5, act: 2, tier: 1, vigils: ['v1'], chapter: 8 });
    const cost = SHIP_UPGRADES.pressure_doors.cost;
    const buy = { type: 'upgradeShip', upgrade: 'pressure_doors' } as const;
    expect(applyAction(s, buy, s.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.ship_upgrade_locked',
    });
    s.research.done.push('damage_control');
    const poor = cloneState(s);
    poor.resources.alloys = cost - 1;
    expect(applyAction(poor, buy, s.minute).ok).toBe(false);
    const r = applyAction(s, buy, s.minute);
    expect(r.ok).toBe(true);
    expect(r.state.vault.pressureDoors).toBe(true);
    expect(s.resources.alloys - r.state.resources.alloys).toBe(cost);
    expect(applyAction(r.state, buy, s.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.ship_upgrade_owned',
    });
    expect(
      applyAction(s, { type: 'upgradeShip', upgrade: 'warp' as never }, s.minute),
    ).toMatchObject({ ok: false, error: 'colony.error.ship_upgrade_unknown' });
  });
});

describe('Chapel and the Memorial Wall', () => {
  it('lifts morale by the tier on every loss, once, and the wall lists the fallen newest first', () => {
    for (const tier of [1, 2, 3]) {
      const s = defended();
      const chapel = addRoom(s, 'chapel', 1, 8, 1, { tier: tier as Room['tier'] });
      expect(chapel.type).toBe('chapel');
      expect(chapelBonus(s)).toBe(CHAPEL_MORALE[tier - 1]);
      for (const c of s.colonists) c.morale = 40;
      const [first, second, ...rest] = s.colonists;
      recordFallen(s, first!, 'boarding', 100);
      recordFallen(s, first!, 'boarding', 100); // already on the wall
      expect(rest[0]!.morale).toBe(40 + CHAPEL_MORALE[tier - 1]!);
      recordFallen(s, second!, 'mission', 200);
      const wall = memorialWall(s);
      expect(wall.available).toBe(true);
      expect(wall.entries.map((x) => x.id)).toEqual([second!.id, first!.id]);
      expect(wall.entries[0]!.cause).toBe('mission');
    }
    const bare = defended();
    for (const c of bare.colonists) c.morale = 40;
    recordFallen(bare, bare.colonists[0]!, 'defense', 5);
    expect(bare.colonists[1]!.morale).toBe(40);
    expect(memorialWall(bare).available).toBe(false);
  });
});

describe('regions and the Vigil over the landing', () => {
  it('every hex and Vigil names a region; Act I has only Ashfall Canyon', () => {
    const s = scenario({ seed: 5, act: 1, tier: 1, vigils: ['v1'] });
    expect(s.eden.hexes.every((h) => h.region === START_REGION)).toBe(true);
    expect(s.vault.vigils.find((v) => v.id === 'v1')!.region).toBe(VIGIL_REGIONS.v1);
    expect(VIGIL_REGIONS.v1).toBe(START_REGION);
    expect(regionName(START_REGION)).toBeTruthy();
  });

  it('the +15% needs an active Vigil over the landing region', () => {
    const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    expect(vigilActive(s)).toBe(true);
    expect(interceptionOdds(s, s.minute, false).parts.vigil).toBe(15);
    const quiet = cloneState(s);
    quiet.vault.vigils[0]!.active = false;
    expect(vigilActive(quiet)).toBe(false);
    const elsewhere = cloneState(s);
    elsewhere.vault.vigils[0]!.region = 'silverrun_basin';
    expect(vigilActive(elsewhere)).toBe(false);
    expect(vigilSchedule(s)[0]!.overLanding).toBe(true);
    expect(vigilSchedule(elsewhere)[0]!.overLanding).toBe(false);
  });

  it('in the story, Act I gets the +15% only once the Shield Array has opened (chapter 3)', () => {
    const s = scenario({ seed: 5, act: 1, tier: 1, vigils: ['v1'] });
    s.campaign.mode = 'story';
    s.campaign.unlocks = s.campaign.unlocks.filter((u) => u !== 'shield_array');
    expect(vigilActive(s)).toBe(false);
    s.campaign.unlocks.push('shield_array');
    expect(vigilActive(s)).toBe(true);
    activateVigil(s, 'v2', s.minute);
    expect(vigilSchedule(s).map((v) => v.id)).toContain('v2');
  });
});

describe('read models', () => {
  it('shipStatus gathers the sheet', () => {
    const s = defended();
    markSeen(s, s.minute);
    const st = shipStatus(s);
    expect(st.rooms.map((r) => r.type)).toEqual(
      expect.arrayContaining(['point_defense', 'shield_array', 'armory', 'sensor_suite']),
    );
    expect(st.rooms.every((r) => r.readiness === 'ready' || r.readiness === 'unstaffed')).toBe(
      true,
    );
    expect(st.boardings).toMatchObject({ open: true, sharePercent: 10, active: 0 });
    expect(st.pressureDoors.owned).toBe(false);
    expect(st.armory.capacity).toBe(4);
    expect(st.pointDefenseStop).toBeGreaterThan(0);
    expect(st.vigils).toHaveLength(2);
    expect(defensiveRooms(s)).toEqual(st.rooms);
    expect(boardersInRoom(s, roomOfType(s, 'reactor').id)).toEqual([]);
  });
});

describe('sync shape checks', () => {
  const ok = (action: object) =>
    parseSyncRequest({
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: 0, action }],
    });
  it('accepts the new actions and rejects bad ones', () => {
    expect(() => ok({ type: 'armCrew', colonistIds: ['c1', 'c2'] })).not.toThrow();
    expect(() => ok({ type: 'armCrew', colonistIds: [1] })).toThrow();
    expect(() => ok({ type: 'armCrew', colonistIds: Array(25).fill('c1') })).toThrow();
    expect(() => ok({ type: 'upgradeShip', upgrade: 'pressure_doors' })).not.toThrow();
    expect(() => ok({ type: 'upgradeShip', upgrade: 'x' })).toThrow();
    expect(() => ok({ type: 'runOrder', order: 'covering' })).not.toThrow();
  });
});

describe('the v6 to v7 migration', () => {
  it('keeps the save, adds regions and the vault fields, and opens Point Defense from chapter 4', () => {
    const raw = fixture('v6-act2.json') as { version: number; vault: { vigils: object[] } };
    expect(raw.version).toBe(6);
    expect(raw.vault.vigils.every((v) => !('region' in v))).toBe(true);
    const s = migrateColony(raw);
    expect(s.version).toBe(COLONY_VERSION);
    // Every hex the save had is Ashfall's (v11 adds other regions' hexes after them).
    const had = (raw as unknown as { eden: { hexes: unknown[] } }).eden.hexes.length;
    expect(s.eden.hexes.slice(0, had).every((h) => h.region === START_REGION)).toBe(true);
    expect(s.vault.vigils.map((v) => v.region)).toEqual(
      s.vault.vigils.map((v) => VIGIL_REGIONS[v.id as 'v1' | 'v2']),
    );
    expect(s.vault.fallen).toEqual([]);
    expect(s.vault.armed).toEqual([]);
    expect(s.vault.pressureDoors).toBe(false);
    expect(s.vault.coveringUntil).toBe(0);
    expect(s.vault.unlocks).toContain('point_defense');
    expect(s.campaign.unlocks).toContain('point_defense');
    const out = simulate(markSeen(s, s.minute), s.minute + 600);
    expect(out.state.minute).toBe(s.minute + 600);
  });

  it('migrates the roster fixture without losing anyone', () => {
    const raw = fixture('v6-roster.json') as { colonists: unknown[] };
    const s = migrateColony(raw);
    expect(s.colonists).toHaveLength(raw.colonists.length);
    expect(s.version).toBe(COLONY_VERSION);
  });
});
