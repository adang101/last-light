import { describe, expect, it } from 'vitest';
import {
  FAR_FEATURE_DISTANCE,
  FEATURE_MIN_DISTANCE,
  TERRAIN_MIX,
} from '../../src/data/eden/balance';
import { generateColonists } from '../../src/shared/colony/colonists';
import { createColony } from '../../src/shared/colony/state';
import type { EdenHex, EdenState, TerrainId } from '../../src/shared/colony/types';
import { generateEden, nextShuttleRun } from '../../src/shared/eden/generate';
import { hexDistance, hexKey } from '../../src/shared/eden/hex';
import { Rng } from '../../src/shared/rng';
import { START_COLONISTS } from '../../src/data/colony/balance';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const landing = { q: 0, r: 0 };
const count = (hexes: EdenHex[], terrain: TerrainId): number =>
  hexes.filter((h) => h.terrain === terrain).length;

function checkValid(seed: number, eden: EdenState): void {
  const who = `seed ${seed}`;
  const { hexes } = eden;
  expect(hexes, who).toHaveLength(40);
  expect(new Set(hexes.map((h) => hexKey(h.q, h.r))).size, who).toBe(40);
  // 37 hexes within radius 3, then 3 more on one edge at distance 4, all touching the radius-3 region.
  expect(
    hexes.filter((h) => hexDistance(h, landing) <= 3),
    who,
  ).toHaveLength(37);
  const extra = hexes.filter((h) => hexDistance(h, landing) === 4);
  expect(extra, who).toHaveLength(3);
  for (const e of extra) {
    expect(
      hexes.some((h) => hexDistance(h, e) === 1 && hexDistance(h, landing) === 3),
      who,
    ).toBe(true);
  }
  expect(eden.landing).toBe('0,0');
  const home = hexes.find((h) => h.q === 0 && h.r === 0) as EdenHex;
  expect(home.terrain, who).toBe('flats');
  expect(home.river, who).toBe(true);
  expect(home.feature, who).toBeUndefined();
  // Terrain mix (flats: the landing hex and four river flats; no coast).
  expect(count(hexes, 'flats'), who).toBe(5);
  for (const [terrain, n] of TERRAIN_MIX)
    expect(count(hexes, terrain), `${who} ${terrain}`).toBe(n);
  expect(count(hexes, 'coast'), who).toBe(0);
  // The river is a straight run of seven hexes through the landing hex; the river flats flank it.
  const river = hexes.filter((h) => h.river);
  expect(river, who).toHaveLength(7);
  const dir = river.find((h) => hexDistance(h, landing) === 1) as EdenHex;
  for (const h of river) {
    const k = hexDistance(h, landing);
    const sign = (h.q === 0 && h.r === 0 ? 0 : h.q * dir.q + h.r * dir.r >= 0 ? 1 : -1) * k;
    expect(h.q, who).toBe(dir.q * sign + 0);
    expect(h.r, who).toBe(dir.r * sign + 0);
    if (k <= 2) expect(h.terrain, who).toBe('flats');
  }
  // Features.
  const features = hexes.filter((h) => h.feature !== undefined);
  expect(features, who).toHaveLength(6);
  const of = (f: string) => features.filter((h) => h.feature === f);
  expect(of('ruin'), who).toHaveLength(2);
  for (const f of ['relay', 'dampener', 'foundry', 'stronghold'])
    expect(of(f), who).toHaveLength(1);
  for (const h of features) {
    expect(hexDistance(h, landing), who).toBeGreaterThanOrEqual(FEATURE_MIN_DISTANCE);
    expect(h.river && h.terrain === 'flats', who).toBe(false);
  }
  for (const f of ['foundry', 'stronghold']) {
    expect(hexDistance(of(f)[0] as EdenHex, landing), who).toBe(FAR_FEATURE_DISTANCE);
  }
  // Fog: only the landing hex and its neighbours start revealed.
  for (const h of hexes) expect(h.revealed, who).toBe(hexDistance(h, landing) <= 1);
  expect(eden.settlements).toEqual([]);
  expect(eden.shuttle).toEqual({
    nextRun: nextShuttleRun(0),
    down: [],
    bound: {},
    up: [],
    order: 'standard',
    chaffNext: false,
    flyAt: null,
    readyAt: 0,
    destroyed: false,
    upgrades: [],
    pilot: null,
  });
}

describe('Eden map generation', () => {
  it('every seed from 1 to 200 gives a valid Ashfall Canyon', () => {
    for (const seed of SEEDS) checkValid(seed, generateEden(seed, 0));
  });

  it('is deterministic per seed and differs between seeds', () => {
    for (const seed of [1, 7, 99, 2024]) {
      expect(generateEden(seed, 500)).toEqual(generateEden(seed, 500));
    }
    const maps = new Set(SEEDS.map((s) => JSON.stringify(generateEden(s, 0).hexes)));
    expect(maps.size).toBeGreaterThan(150);
  });

  it('only the shuttle schedule depends on the minute', () => {
    expect(generateEden(5, 0).hexes).toEqual(generateEden(5, 100_000).hexes);
    expect(generateEden(5, 0).shuttle.nextRun).toBe(180);
    expect(generateEden(5, 179).shuttle.nextRun).toBe(180);
    expect(generateEden(5, 180).shuttle.nextRun).toBe(360);
    expect(generateEden(5, 1000).shuttle.nextRun).toBe(1080);
  });

  it('uses its own random stream: the ship rng ends where the colonist roll leaves it', () => {
    for (const seed of [1, 2, 3, 50]) {
      const rng = new Rng(seed);
      generateColonists(rng, START_COLONISTS, 1);
      const s = createColony(seed, 0);
      expect(s.rngState).toBe(rng.getState());
      expect(s.colonists).toEqual(createColony(seed, 77).colonists);
    }
  });
});
