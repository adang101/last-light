/**
 * Eden's map generator ("Ashfall Canyon"). Seeded from `state.seed` with a generator of its own, so it never
 * touches `state.rngState` and ship rolls are the same with or without Eden.
 */
import {
  EDEN_SEED_SALT,
  FAR_FEATURES,
  FAR_FEATURE_DISTANCE,
  FEATURE_COUNTS,
  FEATURE_MIN_DISTANCE,
  MAP_EXTRA_HEXES,
  MAP_RADIUS,
  RIVER_FLATS_PER_SIDE,
  SHUTTLE_PERIOD_MINUTES,
  SECOND_SHUTTLE_OFFSET,
  START_REVEAL_RADIUS,
  TERRAIN_MIX,
} from '../../data/eden/balance';
import { START_REGION } from '../../data/eden/regions';
import { Rng } from '../rng';
import type { EdenHex, EdenState, FeatureId, ShuttleState, TerrainId } from '../colony/types';
import { HEX_DIRECTIONS, hex, hexDistance, hexKey, range, ring } from './hex';
import type { Axial } from './hex';

const LANDING: Axial = hex(0, 0);

/** The next shuttle run strictly after `minute` (`period`: the minutes between runs; a pilot at the stick shortens it). */
export function nextShuttleRun(minute: number, period: number = SHUTTLE_PERIOD_MINUTES): number {
  return (Math.floor(minute / period) + 1) * period;
}

/**
 * The minute the shuttle will next fly, as of `minute`: a damaged shuttle's late run, else the next regular run at or
 * after the minute the shuttle is ready again (repairs and rebuilds hold the regular runs back).
 */
export function nextRunOf(
  shuttle: { flyAt?: number | null; readyAt?: number },
  minute: number,
  period: number = SHUTTLE_PERIOD_MINUTES,
): number {
  if (shuttle.flyAt != null) return shuttle.flyAt;
  const next = nextShuttleRun(minute, period);
  const ready = shuttle.readyAt ?? 0;
  return ready > next ? Math.ceil(ready / period) * period : next;
}

/** The second shuttle's next regular run strictly after `minute`: the first's schedule, 90 minutes on. */
export function nextSecondRun(minute: number): number {
  return (
    nextShuttleRun(minute - SECOND_SHUTTLE_OFFSET, SHUTTLE_PERIOD_MINUTES) + SECOND_SHUTTLE_OFFSET
  );
}

/** The minute the second shuttle will next fly, as of `minute` (see `nextRunOf`). */
export function nextRunOfSecond(
  hull: { flyAt: number | null; readyAt: number },
  minute: number,
): number {
  if (hull.flyAt !== null) return hull.flyAt;
  const next = nextSecondRun(minute);
  return hull.readyAt > next ? nextSecondRun(hull.readyAt - 1) : next;
}

/** The minute the next shuttle leaves, with either hull (a shot-down one is not counted while the other flies). */
export function nextDeparture(
  shuttle: Pick<ShuttleState, 'flyAt' | 'readyAt' | 'destroyed' | 'second'>,
  minute: number,
  period: number = SHUTTLE_PERIOD_MINUTES,
): number {
  const first = nextRunOf(shuttle, minute, period);
  const second = shuttle.second;
  if (!second || second.destroyed) return first;
  const other = nextRunOfSecond(second, minute);
  return shuttle.destroyed ? other : Math.min(first, other);
}

/** The region's hex coordinates: radius 3 plus three hexes in the middle of one side of the next ring. */
function regionOf(rng: Rng): Axial[] {
  const cells = range(LANDING, MAP_RADIUS);
  const outer = ring(LANDING, MAP_RADIUS + 1);
  const side = rng.int(0, 5);
  const perSide = outer.length / 6;
  const first = 1 + Math.floor((perSide - 1 - MAP_EXTRA_HEXES) / 2); // centred between the side's corners
  for (let i = 0; i < MAP_EXTRA_HEXES; i++) {
    cells.push(outer[(side * perSide + first + i) % outer.length] as Axial);
  }
  return cells.sort((a, b) => a.q - b.q || a.r - b.r);
}

/**
 * Build the map for a seed: always 40 hexes, landing hex (0,0) flats with a river, the river a straight run of
 * seven hexes through it (the four hexes beside the landing hex are river flats), the rest mixed as
 * `TERRAIN_MIX` says, and the features placed by the distance rules. Hexes within `START_REVEAL_RADIUS` of the
 * landing hex start revealed.
 */
export function generateEden(seed: number, minute: number): EdenState {
  const rng = new Rng((seed ^ EDEN_SEED_SALT) >>> 0);
  const cells = regionOf(rng);

  const dir = HEX_DIRECTIONS[rng.int(0, 2)] as Axial;
  const riverKeys = new Set<string>();
  const flatKeys = new Set<string>([hexKey(0, 0)]);
  for (let k = -MAP_RADIUS; k <= MAP_RADIUS; k++) {
    const key = hexKey(dir.q * k, dir.r * k);
    riverKeys.add(key);
    if (Math.abs(k) <= RIVER_FLATS_PER_SIDE) flatKeys.add(key);
  }

  const mix: TerrainId[] = [];
  for (const [terrain, count] of TERRAIN_MIX) for (let i = 0; i < count; i++) mix.push(terrain);
  const shuffled = rng.shuffle(mix);

  let next = 0;
  const hexes: EdenHex[] = cells.map((c) => {
    const key = hexKey(c.q, c.r);
    const terrain: TerrainId = flatKeys.has(key) ? 'flats' : (shuffled[next++] as TerrainId);
    return {
      q: c.q,
      r: c.r,
      region: START_REGION,
      terrain,
      river: riverKeys.has(key),
      revealed: hexDistance(c, LANDING) <= START_REVEAL_RADIUS,
    };
  });

  // Features never sit on a river flat. The far ones go first, at exactly their distance.
  const free = (h: EdenHex): boolean =>
    h.feature === undefined && !(h.river && h.terrain === 'flats');
  const place = (feature: FeatureId, exactly?: number): void => {
    const candidates = hexes.filter((h) => {
      const d = hexDistance(h, LANDING);
      return free(h) && d >= FEATURE_MIN_DISTANCE && (exactly === undefined || d === exactly);
    });
    rng.pick(candidates).feature = feature;
  };
  for (const [feature, count] of FEATURE_COUNTS) {
    if (!FAR_FEATURES.includes(feature)) continue;
    for (let i = 0; i < count; i++) place(feature, FAR_FEATURE_DISTANCE);
  }
  for (const [feature, count] of FEATURE_COUNTS) {
    if (FAR_FEATURES.includes(feature)) continue;
    for (let i = 0; i < count; i++) place(feature);
  }

  return {
    hexes,
    landing: hexKey(0, 0),
    settlements: [],
    shuttle: {
      nextRun: nextShuttleRun(minute),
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
    },
  };
}
