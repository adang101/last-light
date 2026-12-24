/**
 * The board grows (M4f): when Act II begins, Silverrun Basin and the Glass Flats join Ashfall Canyon as fogged
 * regions of 37 hexes, and Ashfall gains the six-hex Canyon rim. Where each sits and what is on it come from the
 * campaign seed and the Ashfall board alone, through streams of their own, so a colony migrated from an
 * older save grows the same board as one that reaches Act II today. A Road can always reach both new regions from the
 * Landfall hex (see `actTwoHexes`); nothing the player holds ever changes.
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
import type {
  ColonyState,
  EdenHex,
  EdenState,
  KindlingsState,
  RegionId,
  TerrainId,
} from '../colony/types';
import { placeKindlings } from '../kindlings/generate';
import { Rng, seedFromString } from '../rng';
import { HEX_DIRECTIONS, hex, hexDistance, hexKey, neighbours, range } from './hex';
import type { Axial } from './hex';
import { hasRoad } from './roads';
import { edenIndex, heldKeys, inAegisZone, revealAll, settlementKey } from './rules';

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

/** The regions that must have a road-legal way from the Landfall hex on the day the board grows. */
const ROAD_REGIONS = [SILVERRUN.region, GLASS_FLATS.region] as const;

type Board = Pick<EdenState, 'hexes'> & Partial<Pick<EdenState, 'settlements'>>;

/**
 * Where a Road runs or could be laid as the board stands: the player's roads and centres, and any hex clear of
 * Aegis zones that has no feature and is not ash (held land: ash too, and a feature hex once it is improved).
 */
function roadGround(hexes: readonly EdenHex[], eden: Board): (h: EdenHex) => boolean {
  const settlements = eden.settlements ?? [];
  const held = heldKeys({ settlements });
  const centres = new Set(settlements.map(settlementKey));
  return (h) => {
    const key = hexKey(h.q, h.r);
    if (centres.has(key) || (held.has(key) && hasRoad(h))) return true;
    if (inAegisZone(hexes, h)) return false;
    if (held.has(key)) return h.feature === undefined || h.improvement !== undefined;
    return h.feature === undefined && h.terrain !== 'ash';
  };
}

/**
 * The cheapest way from the Landfall hex into `region`, counted in hexes that would have to be cleared: ground for a
 * Road costs nothing, a hex `clearable` allows costs one. Returns the hexes to clear, or null when there is no way.
 */
function wayTo(
  hexes: readonly EdenHex[],
  region: RegionId,
  road: (h: EdenHex) => boolean,
  clearable: (h: EdenHex) => boolean,
): EdenHex[] | null {
  const at = edenIndex({ hexes });
  const seen = new Set<string>();
  type Step = { to: Axial; cleared: EdenHex[] };
  let round: Step[] = [{ to: ORIGIN, cleared: [] }];
  // Each round walks everything that one more cleared hex opens up.
  while (round.length > 0) {
    const next: Step[] = [];
    for (let i = 0; i < round.length; i++) {
      const { to, cleared } = round[i] as Step;
      const key = hexKey(to.q, to.r);
      if (seen.has(key)) continue;
      seen.add(key);
      if (at.get(key)?.region === region) return cleared;
      for (const n of neighbours(to)) {
        const h = at.get(hexKey(n.q, n.r));
        if (!h || seen.has(hexKey(n.q, n.r))) continue;
        if (road(h)) round.push({ to: n, cleared });
        else if (clearable(h)) next.push({ to: n, cleared: [...cleared, h] });
      }
    }
    round = next;
  }
  return null;
}

/** Can a Road reach both new regions once `added` joins the board, with nothing cleared? */
function reachable(eden: Board, added: readonly EdenHex[]): boolean {
  const hexes = [...eden.hexes, ...added];
  const road = roadGround(hexes, eden);
  return ROAD_REGIONS.every((region) => wayTo(hexes, region, road, () => false) !== null);
}

/**
 * The hexes Act II adds to this board: Silverrun and the Glass Flats beside each other on two tiles clear of
 * Ashfall's extra hexes, and the rim on a third. The seed picks the tiles; where no Road could then run from the
 * Landfall hex to both regions, the first other choice (in a seeded order) that allows it is taken instead.
 */
export function actTwoHexes(seed: number, eden: Board): EdenHex[] {
  const taken = new Set(eden.hexes.map((h) => hexKey(h.q, h.r)));
  const free = REGION_CENTRES.map((c) =>
    range(c, REGION_RADIUS).every((x) => !taken.has(hexKey(x.q, x.r))),
  );
  const rng = new Rng(seedFromString(`${seed ^ EDEN_SEED_SALT}:board`));
  const tiles = [0, 1, 2, 3, 4, 5];
  const pairs = tiles.filter((i) => free[i] && free[(i + 1) % 6]);
  const at = rng.pick(pairs);
  const [a, b] = rng.chance(50) ? [at, (at + 1) % 6] : [(at + 1) % 6, at];
  const rim = rng.pick(tiles.filter((i) => free[i] && i !== a && i !== b));
  const build = ([x, y, z]: readonly number[]): EdenHex[] => [
    ...buildRegion(seed, SILVERRUN, REGION_CENTRES[x as number] as Axial),
    ...buildRegion(seed, GLASS_FLATS, REGION_CENTRES[y as number] as Axial),
    ...buildRim(seed, REGION_CENTRES[z as number] as Axial),
  ];
  const first = build([a, b, rim]);
  if (reachable(eden, first)) return first;
  const others = pairs
    .flatMap((i) => [
      [i, (i + 1) % 6],
      [(i + 1) % 6, i],
    ])
    .flatMap(([x, y]) =>
      tiles.filter((z) => free[z] && z !== x && z !== y).map((z) => [x!, y!, z]),
    );
  for (const choice of rng.shuffle(others)) {
    const added = build(choice);
    if (reachable(eden, added)) return added;
  }
  return first; // no choice of tiles is enough: `openWays` clears the way
}

/**
 * Where no choice of tiles let a Road through, clear the fewest ash hexes that do, to open canyon: never a hex the
 * player holds, nor one with a feature, a wreck or a pod. (No seed's own board has needed this; it is for a saved
 * board that differs from what its seed would make today.) Zones are left alone.
 */
function openWays(eden: Board, kindlings: KindlingsState): void {
  const held = heldKeys({ settlements: eden.settlements ?? [] });
  const kept = new Set<string>(
    [
      ...kindlings.wing.map((k) => k.hex),
      ...kindlings.wing.flatMap((k) => k.pods.map((c) => c.hex)),
      ...kindlings.emberPods.map((c) => c.hex),
    ].filter((k): k is string => k !== null),
  );
  for (const region of ROAD_REGIONS) {
    const way = wayTo(eden.hexes, region, roadGround(eden.hexes, eden), (h) => {
      const key = hexKey(h.q, h.r);
      return (
        h.terrain === 'ash' &&
        h.feature === undefined &&
        h.restoring === undefined &&
        !held.has(key) &&
        !kept.has(key) &&
        !inAegisZone(eden.hexes, h)
      );
    });
    for (const h of way ?? []) h.terrain = 'canyon';
  }
}

/**
 * Add the Act II board to a colony and place the lost wing's Act II wrecks, pods and holding sites on it (the M4j
 * recipe, keeping off held land), with a road-legal way from the Landfall hex to both new regions. Does nothing on a
 * board that already has it. Returns whether the board grew.
 */
export function growBoard(s: Pick<ColonyState, 'seed' | 'eden' | 'kindlings'>): boolean {
  if (hasActTwoBoard(s.eden)) return false;
  s.eden.hexes.push(...actTwoHexes(s.seed, s.eden));
  openWays(s.eden, s.kindlings);
  revealAll(s.eden, edenIndex(s.eden)); // whatever held land and Sensor Masts already see
  if (s.kindlings.wing.length > 0) placeKindlings(s.kindlings, s.seed, s.eden);
  return true;
}
