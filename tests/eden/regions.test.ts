/**
 * The Act II regions (M4f): over many seeds, each generates to its recipe beside Ashfall, without touching it, and
 * the eight Act II wrecks, their pods and the taken crews' sites land on legal hexes.
 */
import { describe, expect, it } from 'vitest';
import { GLASS_FLATS, SILVERRUN } from '../../src/data/eden/regions';
import type { RegionRecipe } from '../../src/data/eden/regions';
import { STORY_TAKEN } from '../../src/data/kindlings/wing';
import type { ColonyState, EdenHex } from '../../src/shared/colony/types';
import { biomeOf } from '../../src/data/missions/garrison';
import { generateEden } from '../../src/shared/eden/generate';
import { hexDistance, hexKey, neighbours } from '../../src/shared/eden/hex';
import { actTwoHexes, growBoard } from '../../src/shared/eden/regions';
import { inAegisZone } from '../../src/shared/eden/rules';
import { generateKindlings } from '../../src/shared/kindlings/generate';
import { BIOMES } from '../../src/data/mapgen/biomes';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const ORIGIN = { q: 0, r: 0 };

function board(seed: number) {
  const eden = generateEden(seed, 0);
  const kindlings = generateKindlings(seed, eden, 0);
  const old = structuredClone(eden.hexes);
  const oldWing = structuredClone(kindlings);
  const s = { seed, eden, kindlings } as Pick<ColonyState, 'seed' | 'eden' | 'kindlings'>;
  expect(growBoard(s)).toBe(true);
  return { ...s, old, oldWing };
}

const count = <T>(list: readonly T[], of: (x: T) => string): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const x of list) out[of(x)] = (out[of(x)] ?? 0) + 1;
  return out;
};

function checkRecipe(hexes: readonly EdenHex[], recipe: RegionRecipe, seed: number): void {
  const mine = hexes.filter((h) => h.region === recipe.region);
  expect(mine, `seed ${seed}`).toHaveLength(37);
  const river = mine.filter((h) => h.river);
  expect(river).toHaveLength(recipe.river ? 7 : 0);
  expect(river.every((h) => h.terrain === 'flats' && h.feature === undefined)).toBe(true);
  expect(
    count(
      mine.filter((h) => !h.river),
      (h) => h.terrain,
    ),
  ).toEqual(Object.fromEntries(recipe.terrain));
  const features = mine.filter((h) => h.feature !== undefined);
  expect(
    count(features, (h) => h.feature!),
    `seed ${seed}`,
  ).toEqual(Object.fromEntries(recipe.features.map((f) => [f.feature, f.count])));
  const foundry = mine.find((h) => h.feature === 'foundry')!;
  for (const h of features) {
    const rule = recipe.features.find((f) => f.feature === h.feature)!;
    const d = hexDistance(h, ORIGIN);
    expect(d).toBeGreaterThanOrEqual(rule.from);
    expect(d).toBeLessThanOrEqual(rule.to);
    // A pylon stands where it extends its Foundry's zone.
    if (h.feature === 'pylon') {
      expect(hexDistance(h, foundry)).toBeGreaterThanOrEqual(2);
      expect(hexDistance(h, foundry)).toBeLessThanOrEqual(3);
    }
  }
}

/** The regions a Road laid from the Landfall hex could reach at once: no feature, no ash, outside every Aegis zone. */
function roadRegions(hexes: readonly EdenHex[]): Set<string> {
  const at = new Map(hexes.map((h) => [hexKey(h.q, h.r), h]));
  const out = new Set<string>();
  const seen = new Set(['0,0']);
  const queue = [ORIGIN];
  while (queue.length > 0) {
    for (const n of neighbours(queue.pop()!)) {
      const h = at.get(hexKey(n.q, n.r));
      if (!h || seen.has(hexKey(n.q, n.r))) continue;
      if (h.feature !== undefined || h.terrain === 'ash' || inAegisZone(hexes, h)) continue;
      seen.add(hexKey(n.q, n.r));
      queue.push(n);
      out.add(h.region);
    }
  }
  return out;
}

describe('the Act II board (M4f)', () => {
  it('leaves a road-legal way from the Landfall hex to Silverrun and the Glass Flats, over many seeds', () => {
    const stuck: number[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      const regions = roadRegions(board(seed).eden.hexes);
      if (!regions.has('silverrun_basin') || !regions.has('glass_flats')) stuck.push(seed);
    }
    expect(stuck).toEqual([]);
  }, 60_000);

  it('clears ash for a road where no choice of tiles has one, and nothing held, featured or with a wreck', () => {
    const eden = generateEden(1, 0);
    const kindlings = generateKindlings(1, eden, 0);
    // A board walled in by ash all round the Landfall hex.
    for (const h of eden.hexes) if (hexDistance(h, ORIGIN) === 1) h.terrain = 'ash';
    const before = structuredClone(eden.hexes);
    const kept = new Set(
      [
        ...kindlings.wing.map((k) => k.hex),
        ...kindlings.wing.flatMap((k) => k.pods.map((c) => c.hex)),
        ...kindlings.emberPods.map((c) => c.hex),
      ].filter((k) => k !== null),
    );
    expect(growBoard({ seed: 1, eden, kindlings })).toBe(true);
    expect([...roadRegions(eden.hexes)]).toEqual(
      expect.arrayContaining(['silverrun_basin', 'glass_flats']),
    );
    const changed = before.filter((h, i) => eden.hexes[i]!.terrain !== h.terrain);
    expect(changed.length).toBeGreaterThan(0);
    for (const h of changed) {
      expect(h.terrain).toBe('ash');
      expect(h.feature).toBeUndefined();
      expect(kept.has(hexKey(h.q, h.r))).toBe(false);
    }
  });

  it('adds Silverrun, the Glass Flats and the rim to their recipes, over many seeds', () => {
    for (const seed of SEEDS) {
      const { eden, old } = board(seed);
      expect(eden.hexes.slice(0, old.length), `seed ${seed}`).toEqual(old); // Ashfall is untouched
      expect(eden.hexes).toHaveLength(40 + 37 + 37 + 6);
      expect(new Set(eden.hexes.map((h) => hexKey(h.q, h.r))).size).toBe(eden.hexes.length);
      checkRecipe(eden.hexes, SILVERRUN, seed);
      checkRecipe(eden.hexes, GLASS_FLATS, seed);

      const rim = eden.hexes.slice(old.length).filter((h) => h.region === 'ashfall_canyon');
      expect(rim).toHaveLength(6);
      expect(rim.filter((h) => h.feature === 'uplink')).toHaveLength(1);
      expect(rim.filter((h) => h.feature !== undefined)).toHaveLength(1);
      expect(eden.hexes.slice(old.length).every((h) => !h.revealed)).toBe(true);

      // One board: every hex can be walked to from the Landfall hex.
      const all = new Set(eden.hexes.map((h) => hexKey(h.q, h.r)));
      const seen = new Set(['0,0']);
      const queue = [ORIGIN];
      while (queue.length > 0) {
        for (const n of neighbours(queue.pop()!)) {
          const k = hexKey(n.q, n.r);
          if (all.has(k) && !seen.has(k)) {
            seen.add(k);
            queue.push(n);
          }
        }
      }
      expect(seen.size).toBe(all.size);

      // No new Aegis zone reaches the Act I board.
      const added = eden.hexes.slice(old.length);
      expect(
        old.some((h) => inAegisZone(added, h)),
        `seed ${seed}`,
      ).toBe(false);
    }
  }, 60_000);

  it('places the eight Act II wrecks, their pods and sites legally, and moves nothing already placed', () => {
    for (const seed of SEEDS) {
      const { eden, kindlings, oldWing } = board(seed);
      const at = new Map(eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
      const act2 = kindlings.wing.filter(
        (k) => k.place === 'silverrun_basin' || k.place === 'glass_flats',
      );
      expect(act2).toHaveLength(8);
      for (const k of act2) {
        const h = at.get(k.hex!)!;
        expect(h, `seed ${seed} ${k.id}`).toBeDefined();
        expect(h.region).toBe(k.place);
        expect(h.feature).toBeUndefined();
        expect(hexDistance(h, ORIGIN)).toBeGreaterThanOrEqual(3);
        expect(k.fix).not.toBeNull();
        expect(hexDistance(at.get(k.fix!)!, h)).toBeLessThanOrEqual(1);
        for (const c of k.pods) {
          const pod = at.get(c.hex!)!;
          expect(pod, `seed ${seed} ${c.id}`).toBeDefined();
          expect(pod.region).toBe(k.place);
          expect(pod.feature).toBeUndefined();
          expect(hexDistance(pod, h)).toBeLessThanOrEqual(3);
        }
        if (k.fate === 'taken') {
          const site = at.get(k.site!)!;
          expect(site.region).toBe(k.place);
          expect(['foundry', 'stronghold']).toContain(site.feature);
          if (k.no === STORY_TAKEN) expect(site.feature).toBe('foundry');
        }
      }
      const wrecks = kindlings.wing.filter((k) => k.hex !== null);
      for (const a of wrecks) {
        for (const b of wrecks) {
          if (a === b) continue;
          expect(hexDistance(at.get(a.hex!)!, at.get(b.hex!)!)).toBeGreaterThanOrEqual(2);
        }
      }
      expect(act2.filter((k) => k.fate === 'taken')).toHaveLength(2);
      for (const before of oldWing.wing) {
        const after = kindlings.wing.find((k) => k.id === before.id)!;
        if (before.hex !== null)
          expect([after.hex, after.status]).toEqual([before.hex, before.status]);
        expect(after.fate).toBe(before.fate);
      }
    }
  }, 60_000);

  it('is the same board every time, and grows only once', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const eden = generateEden(seed, 0);
      expect(actTwoHexes(seed, eden)).toEqual(actTwoHexes(seed, structuredClone(eden)));
      const once = board(seed);
      expect(growBoard(once)).toBe(false);
    }
  });

  it('fights Silverrun as farmland and the glass as a precursor site, on biomes that exist', () => {
    expect(biomeOf({ region: 'silverrun_basin', terrain: 'forest' })).toBe('farmland');
    expect(biomeOf({ region: 'silverrun_basin', terrain: 'canyon' })).toBe('canyon');
    expect(biomeOf({ region: 'glass_flats', terrain: 'glass' })).toBe('vael_site');
    expect(biomeOf({ region: 'ashfall_canyon', terrain: 'forest' })).toBe('outskirts');
    const ids = BIOMES.map((b) => b.id);
    expect(ids).toContain('farmland');
    expect(ids).toContain('vael_site');
  });
});
