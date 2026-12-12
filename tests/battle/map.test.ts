import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH, M1_SKIRMISH_SMALL, MAPS } from '../../src/data';
import { defineMap } from '../../src/data/maps/ascii';
import {
  VISION_RANGE,
  canSeeFrom,
  createBattle,
  getVisibleEnemies,
  parseMap,
  validateMap,
} from '../../src/shared/battle';

describe('map format', () => {
  it('ASCII maps may be any size, square or not, and produce spawns, landing zone and pods', () => {
    const m = defineMap({
      id: 'wide',
      nameKey: 'map.m1_skirmish.name',
      rows: [
        '..........................F...',
        '._SSSS_..........h....M.M.....',
        '.________.................^...',
        '........................~.....',
      ],
    });
    expect(m.width).toBe(30);
    expect(m.height).toBe(4);
    expect(m.soldierSpawns).toHaveLength(4);
    expect(m.landingZone?.length).toBe(14);
    expect(m.pods).toHaveLength(1);
    expect(m.pods[0]?.units.map((u) => u.defId)).toEqual(['mote', 'mote']);
    const grid = parseMap(m);
    expect(grid.width).toBe(30);
    expect(grid.height).toBe(4);
    expect(grid.tiles[0]?.[26]).toBe('full');
    // Markers are stripped from the terrain.
    expect(m.rows.join('')).not.toMatch(/[SMKW_]/);
  });

  it('rejects ragged rows and unknown characters', () => {
    expect(() => defineMap({ id: 'x', nameKey: 'k', rows: ['...', '..'] })).toThrow(/wide/);
    expect(() => defineMap({ id: 'x', nameKey: 'k', rows: ['.?.'] })).toThrow(/unknown/);
  });

  it('pods group by proximity and a Warden leads a mixed pod', () => {
    const m = defineMap({
      id: 'groups',
      nameKey: 'k',
      rows: ['S...............', '..W.K...........', '...............M', '..............MM'],
    });
    expect(m.pods).toHaveLength(2);
    const mixed = m.pods.find((p) => p.units.some((u) => u.defId === 'warden'));
    expect(mixed?.units.find((u) => u.leader)?.defId).toBe('warden');
    expect(m.pods.find((p) => p.units.length === 3)?.units.every((u) => u.defId === 'mote')).toBe(
      true,
    );
  });
});

describe('M1 skirmish content', () => {
  it('is registered and 56 x 56 with a small 10 x 10 test map alongside', () => {
    expect(MAPS).toContain(M1_SKIRMISH);
    expect(MAPS).toContain(M1_SKIRMISH_SMALL);
    expect([M1_SKIRMISH.width, M1_SKIRMISH.height]).toEqual([56, 56]);
    expect([M1_SKIRMISH_SMALL.width, M1_SKIRMISH_SMALL.height]).toEqual([10, 10]);
  });

  it.each(MAPS.map((m) => [m.id, m] as const))('%s passes map validation', (_id, map) => {
    const errors = validateMap(map);
    // The small test map predates the landing zone rules: everything else must hold.
    expect(errors.filter((e) => !(map === M1_SKIRMISH_SMALL && /spawns|landing/.test(e)))).toEqual(
      [],
    );
  });

  it('has 5 to 8 pods built from Motes (threes), Wardens (pairs) and Skitters with a Warden leader', () => {
    const pods = M1_SKIRMISH.pods;
    expect(pods.length).toBeGreaterThanOrEqual(5);
    expect(pods.length).toBeLessThanOrEqual(8);
    for (const pod of pods) {
      const kinds = pod.units.map((u) => u.defId);
      expect(kinds.every((k) => ['mote', 'skitter', 'warden'].includes(k))).toBe(true);
      if (kinds.every((k) => k === 'mote')) expect(kinds).toHaveLength(3);
      else if (kinds.every((k) => k === 'warden')) expect(kinds).toHaveLength(2);
      else {
        expect(kinds.filter((k) => k === 'warden').length).toBeGreaterThanOrEqual(1);
        expect(pod.units.some((u) => u.leader && u.defId === 'warden')).toBe(true);
      }
    }
    expect(pods.some((p) => p.patrol)).toBe(true);
    expect(pods.filter((p) => p.patrol).length).toBeLessThanOrEqual(1);
  });

  it('has a small landing zone, cover, high ground and hazards', () => {
    expect(M1_SKIRMISH.landingZone!.length).toBeGreaterThanOrEqual(12);
    expect(M1_SKIRMISH.landingZone!.length).toBeLessThanOrEqual(40);
    const rows = M1_SKIRMISH.rows.join('');
    const count = (ch: string) => [...rows].filter((c) => c === ch).length;
    expect(count('h')).toBeGreaterThan(20);
    expect(count('F')).toBeGreaterThan(30);
    expect(count('^')).toBeGreaterThan(10);
    expect(count('~')).toBeGreaterThanOrEqual(3);
  });

  it('no pod unit is visible from any landing-zone tile (or any spawn) at battle start', () => {
    const state = createBattle({ seed: 1, map: M1_SKIRMISH });
    const enemies = state.units.filter((u) => u.team === 'enemy');
    expect(enemies.length).toBeGreaterThan(10);
    for (const tile of M1_SKIRMISH.landingZone!) {
      for (const e of enemies) {
        expect(
          canSeeFrom(state, tile, e.pos, VISION_RANGE),
          `${e.id} visible from ${tile.x},${tile.y}`,
        ).toBe(false);
      }
    }
    expect(getVisibleEnemies(state)).toEqual([]);
    // Every pod starts asleep and unrevealed.
    expect(state.pods.every((p) => !p.active && !p.revealed)).toBe(true);
  });
});
