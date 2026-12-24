/**
 * The board grows (M4f): when Act II begins, Silverrun Basin and the Glass Flats join Ashfall Canyon as fogged
 * regions of 37 hexes, and Ashfall gains the six-hex Canyon rim. Where each sits and what is on it come from the
 * campaign seed and the shape of the Ashfall board alone, through streams of their own, so a colony migrated from an
 * older save grows the same board as one that reaches Act II today. Nothing already on the board changes.
 */
import { EDEN_SEED_SALT, MAP_RADIUS } from '../../data/eden/balance';
import {
  GLASS_FLATS,
  REGION_RADIUS,
  RIM_HEXES,
  RIM_TERRAIN,
  SILVERRUN,
  START_REGION,
} from '../../data/eden/regions';
import type { RegionRecipe } from '../../data/eden/regions';
import type { ColonyState, EdenHex, EdenState, TerrainId } from '../colony/types';
import { placeKindlings } from '../kindlings/generate';
import { Rng, seedFromString } from '../rng';
import { HEX_DIRECTIONS, hex, hexDistance, hexKey, range } from './hex';
import type { Axial } from './hex';
import { edenIndex, revealAll } from './rules';

const ORIGIN: Axial = hex(0, 0);

/**
 * The centres of the six hexagons of `REGION_RADIUS` that tile around the first one, going round. Ashfall Canyon is
 * the hexagon in the middle (plus its three extra hexes, which lie in one or two of these).
 */
export const REGION_CENTRES: readonly Axial[] = (() => {
  const out: Axial[] = [];
  let c = hex(2 * MAP_RADIUS + 1, -MAP_RADIUS);
  for (let i = 0; i < 6; i++) {
    out.push(c);
    c = hex(-c.r, c.q + c.r); // a sixth of a turn
  }
  return out;
})();

export const hasActTwoBoard = (eden: Pick<EdenState, 'hexes'>): boolean =>
  eden.hexes.some((h) => h.region === SILVERRUN.region);

function terrainMix(rng: Rng, mix: readonly (readonly [TerrainId, number])[]): TerrainId[] {
  const out: TerrainId[] = [];
  for (const [terrain, count] of mix) for (let i = 0; i < count; i++) out.push(terrain);
  return rng.shuffle(out);
}

/** One of the two new regions, around `centre`. */
function buildRegion(seed: number, recipe: RegionRecipe, centre: Axial): EdenHex[] {
  const rng = new Rng(seedFromString(`${seed ^ EDEN_SEED_SALT}:region:${recipe.region}`));
  const cells = range(centre, REGION_RADIUS).sort((a, b) => a.q - b.q || a.r - b.r);
  const river = new Set<string>();
  if (recipe.river) {
    const dir = HEX_DIRECTIONS[rng.int(0, 2)] as Axial;
    for (let k = -REGION_RADIUS; k <= REGION_RADIUS; k++) {
      river.add(hexKey(centre.q + dir.q * k, centre.r + dir.r * k));
    }
  }
  const mix = terrainMix(rng, recipe.terrain);
  let next = 0;
  const hexes: EdenHex[] = cells.map((c) => {
    const onRiver = river.has(hexKey(c.q, c.r));
    return {
      q: c.q,
      r: c.r,
      region: recipe.region,
      terrain: onRiver ? 'flats' : (mix[next++] as TerrainId),
      river: onRiver,
      revealed: false,
    };
  });
  // Features keep off the river. Each goes where its rule says; the recipes leave room for every one of them.
  for (const rule of recipe.features) {
    for (let i = 0; i < rule.count; i++) {
      const foundry = hexes.find((h) => h.feature === 'foundry');
      const fits = hexes.filter((h) => {
        if (h.feature !== undefined || h.river) return false;
        const d = hexDistance(h, ORIGIN);
        if (d < rule.from || d > rule.to) return false;
        if (!rule.byFoundry) return true;
        const near = foundry ? hexDistance(h, foundry) : Infinity;
        return near >= rule.byFoundry[0] && near <= rule.byFoundry[1];
      });
      if (fits.length > 0) rng.pick(fits).feature = rule.feature;
    }
  }
  return hexes;
}

/** The Canyon rim: the four ring-4 hexes facing one empty tile, and two more behind them; the Uplink on the outer two. */
function buildRim(seed: number, centre: Axial): EdenHex[] {
  const rng = new Rng(seedFromString(`${seed ^ EDEN_SEED_SALT}:region:rim`));
  const facing = range(centre, REGION_RADIUS);
  const inner = facing.filter((c) => hexDistance(c, ORIGIN) === MAP_RADIUS + 1);
  const outer = facing
    .filter((c) => hexDistance(c, ORIGIN) === MAP_RADIUS + 2)
    // The two in the middle of the arc: the ones touching most of the inner four.
    .map((c) => ({ c, touching: inner.filter((i) => hexDistance(i, c) === 1).length }))
    .sort((a, b) => b.touching - a.touching || a.c.q - b.c.q || a.c.r - b.c.r)
    .slice(0, RIM_HEXES - inner.length)
    .map((x) => x.c);
  const cells = [...inner, ...outer].sort((a, b) => a.q - b.q || a.r - b.r);
  const mix = terrainMix(rng, RIM_TERRAIN);
  const hexes: EdenHex[] = cells.map((c, i) => ({
    q: c.q,
    r: c.r,
    region: START_REGION,
    terrain: mix[i] as TerrainId,
    river: false,
    revealed: false,
  }));
  const far = hexes.filter((h) => hexDistance(h, ORIGIN) === MAP_RADIUS + 2);
  rng.pick(far).feature = 'uplink';
  return hexes;
}

/**
 * The hexes Act II adds to this board: Silverrun and the Glass Flats beside each other on two tiles clear of
 * Ashfall's extra hexes, and the rim on a third.
 */
export function actTwoHexes(seed: number, eden: Pick<EdenState, 'hexes'>): EdenHex[] {
  const taken = new Set(eden.hexes.map((h) => hexKey(h.q, h.r)));
  const free = REGION_CENTRES.map((c) =>
    range(c, REGION_RADIUS).every((x) => !taken.has(hexKey(x.q, x.r))),
  );
  const rng = new Rng(seedFromString(`${seed ^ EDEN_SEED_SALT}:board`));
  const pairs = [0, 1, 2, 3, 4, 5].filter((i) => free[i] && free[(i + 1) % 6]);
  const at = rng.pick(pairs);
  const [a, b] = rng.chance(50) ? [at, (at + 1) % 6] : [(at + 1) % 6, at];
  const rim = rng.pick([0, 1, 2, 3, 4, 5].filter((i) => free[i] && i !== a && i !== b));
  return [
    ...buildRegion(seed, SILVERRUN, REGION_CENTRES[a] as Axial),
    ...buildRegion(seed, GLASS_FLATS, REGION_CENTRES[b] as Axial),
    ...buildRim(seed, REGION_CENTRES[rim] as Axial),
  ];
}

/**
 * Add the Act II board to a colony and place the lost wing's Act II wrecks, pods and holding sites on it (the M4j
 * recipe, keeping off held land). Does nothing on a board that already has it. Returns whether the board grew.
 */
export function growBoard(s: Pick<ColonyState, 'seed' | 'eden' | 'kindlings'>): boolean {
  if (hasActTwoBoard(s.eden)) return false;
  s.eden.hexes.push(...actTwoHexes(s.seed, s.eden));
  revealAll(s.eden, edenIndex(s.eden)); // whatever held land and Sensor Masts already see
  if (s.kindlings.wing.length > 0) placeKindlings(s.kindlings, s.seed, s.eden);
  return true;
}
