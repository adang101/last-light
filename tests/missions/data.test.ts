import { BOSS_UNITS, PLOUGH_UNITS } from '../../src/data/enemies';
import { describe, expect, it } from 'vitest';
import { CLASSES, RANKS } from '../../src/data/classes';
import { ENEMIES } from '../../src/data/enemies';
import { BIOMES } from '../../src/data/mapgen/biomes';
import { getMissionType } from '../../src/data/mapgen/missions';
import {
  ASSAULT_FEATURES,
  CAPTURE_FEATURES,
  CASUALTIES,
  CLASS_BASE,
  MISSION_MINUTES,
  RANK_LEVEL,
  RANK_XP,
  SUPPORT_STRENGTH,
  TERRAIN_TRAVEL_MINUTES,
} from '../../src/data/missions/balance';
import {
  AEGIS_SITE_BIOME,
  BATTLE_MISSION,
  BIOME_BY_TERRAIN,
  ENEMY_VALUE,
  FEATURE_GARRISON,
  garrisonPods,
  garrisonValue,
} from '../../src/data/missions/garrison';
import { FEATURE_IDS, TERRAIN_IDS } from '../../src/data/eden/terrain';
import { tables } from '../../src/i18n';
import { MISSION_KINDS } from '../../src/shared/colony';
import { rankForXp } from '../../src/shared/missions';

describe('mission data', () => {
  it('uses the M1 class ids, ranks and enemy ids', () => {
    expect(Object.keys(CLASS_BASE).sort()).toEqual(CLASSES.map((c) => c.id).sort());
    expect(Object.keys(RANK_LEVEL).sort()).toEqual(RANKS.map((r) => r.id).sort());
    const enemies = new Set([...ENEMIES, ...BOSS_UNITS, ...PLOUGH_UNITS].map((e) => e.id));
    for (const id of Object.keys(ENEMY_VALUE)) expect(enemies.has(id), id).toBe(true);
    for (const kind of MISSION_KINDS) {
      for (const pod of garrisonPods(kind, kind === 'gather' ? undefined : 'relay', 2)) {
        for (const id of pod) expect(ENEMY_VALUE[id], id).toBeGreaterThan(0);
      }
    }
    for (const feature of FEATURE_IDS) {
      expect(FEATURE_GARRISON[feature].length, feature).toBeGreaterThan(0);
      for (const pod of FEATURE_GARRISON[feature])
        for (const id of pod) expect(enemies.has(id)).toBe(true);
    }
  });

  it("matches the bible's strength table", () => {
    expect(CLASS_BASE).toEqual({
      rifleman: 20,
      marksman: 20,
      heavy: 24,
      engineer: 16,
      medic: 16,
      scout: 18,
    });
    expect(RANK_LEVEL.recruit).toBe(1);
    expect(RANK_LEVEL.captain).toBe(6);
    expect(SUPPORT_STRENGTH).toMatchObject({
      drone: 10,
      turret_kit: 10,
      mule: 20,
      bulldog: 30,
      walker_suit: 35,
      ironclad: 50,
    });
    expect(CASUALTIES).toEqual({
      clean: { injury: 0, death: 0 },
      success: { injury: 15, death: 0 },
      hard: { injury: 35, death: 5 },
      partial: { injury: 40, death: 5 },
      failure: { injury: 50, death: 12 },
    });
  });

  it('ranks need ever more XP, and rankForXp follows the ladder up to Captain', () => {
    for (let i = 1; i < RANK_XP.length; i++)
      expect(RANK_XP[i]![1]).toBeGreaterThan(RANK_XP[i - 1]![1]);
    expect(rankForXp(0)).toBe('recruit');
    expect(rankForXp(99)).toBe('recruit');
    expect(rankForXp(100)).toBe('private');
    expect(rankForXp(10_000)).toBe('captain');
  });

  it('every terrain has a travel cost and every battle id exists in the map generator registries', () => {
    for (const t of TERRAIN_IDS) expect(TERRAIN_TRAVEL_MINUTES[t], t).toBeGreaterThan(0);
    const biomes = new Set(BIOMES.map((b) => b.id));
    expect(biomes.has(AEGIS_SITE_BIOME)).toBe(true);
    for (const b of Object.values(BIOME_BY_TERRAIN)) expect(biomes.has(b), b).toBe(true);
    for (const id of Object.values(BATTLE_MISSION)) expect(getMissionType(id), id).toBeDefined();
  });

  it("keeps durations inside the bible's ranges", () => {
    expect(MISSION_MINUTES.scout).toBeGreaterThanOrEqual(5);
    expect(MISSION_MINUTES.scout).toBeLessThanOrEqual(30);
    expect(MISSION_MINUTES.gather).toBeGreaterThanOrEqual(30);
    expect(MISSION_MINUTES.gather).toBeLessThanOrEqual(240);
    expect(MISSION_MINUTES.capture).toBeGreaterThanOrEqual(60);
    expect(MISSION_MINUTES.capture).toBeLessThanOrEqual(240);
    expect(MISSION_MINUTES.assault).toBeGreaterThanOrEqual(120);
    expect(MISSION_MINUTES.assault).toBeLessThanOrEqual(360);
  });

  it('garrisons grow with the threat: nodes, then the Foundry, then the stronghold; Gather with distance', () => {
    const g = (f: keyof typeof FEATURE_GARRISON) => garrisonValue(FEATURE_GARRISON[f]);
    expect(g('ruin')).toBeLessThan(g('relay'));
    expect(g('relay')).toBeLessThanOrEqual(g('vault'));
    expect(g('vault')).toBeLessThan(g('foundry'));
    expect(g('foundry')).toBeLessThan(g('stronghold'));
    const gather = (d: number) => garrisonValue(garrisonPods('gather', undefined, d));
    expect(gather(1)).toBeLessThan(gather(2));
    expect(gather(2)).toBeLessThan(gather(3));
    expect(garrisonValue(garrisonPods('scout', undefined, 3))).toBeLessThan(gather(1));
  });

  it('targets: Capture takes nodes and Ruins, Assault clears strongholds', () => {
    expect([...CAPTURE_FEATURES].sort()).toEqual(['dampener', 'relay', 'ruin', 'uplink', 'vault']);
    expect(ASSAULT_FEATURES).toEqual(['stronghold']);
  });

  it('every mission string key exists', () => {
    for (const k of MISSION_KINDS) expect(tables.en[`mission.kind.${k}`], k).toBeTruthy();
    for (const o of ['clean', 'success', 'hard', 'partial', 'failure']) {
      expect(tables.en[`mission.outcome.${o}`], o).toBeTruthy();
    }
  });
});
