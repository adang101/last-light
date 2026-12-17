import type { FeatureId, MissionKind, TerrainId } from '../../shared/colony/types';

/**
 * Garrisons (bible: "Auto-resolve and manual play", the formula). A garrison is a list of pods, each a list of
 * M1 enemy ids; its value G is the sum of the unit values, and a hand-played mission fights these pods.
 * The bible's unit values (Mote 8, Picket 10, Lancer 18, Sentinel 20, Stalker 22, Skiff 35, Castellan 45,
 * Breaker 50) are mapped onto the M1 enemy ids the battle already has.
 */
export const ENEMY_VALUE: Readonly<Record<string, number>> = {
  mote: 8,
  skitter: 10,
  sentry: 18,
  warden: 20,
  stalker: 22,
  skiff: 35,
  colossus: 45,
  walker: 50,
  hierarch: 60,
  kel_vas: 100,
};

export type Pod = readonly string[];

const GATHER_POD: Pod = ['skitter', 'sentry', 'warden'];
/** A Gather target has `1 + distance` pods, `distance` being hexes from the nearest settlement (or the landing hex). */
export const GATHER_BASE_PODS = 1;

const SCOUT_PATROL: readonly Pod[] = [
  ['mote', 'mote', 'skitter'],
  ['mote', 'skitter', 'skitter'],
];

/** Garrison of each feature hex. A Foundry is listed for the Sabotage mission that arrives in M4. */
export const FEATURE_GARRISON: Readonly<Record<FeatureId, readonly Pod[]>> = {
  ruin: [
    ['skitter', 'skitter', 'warden'],
    ['skitter', 'skitter', 'sentry', 'sentry'],
    ['warden', 'sentry'],
  ],
  relay: [
    ['warden', 'sentry', 'sentry'],
    ['warden', 'sentry', 'stalker'],
    ['warden', 'stalker', 'skiff'],
  ],
  dampener: [
    ['warden', 'sentry', 'sentry'],
    ['warden', 'sentry', 'stalker'],
    ['warden', 'stalker', 'skiff'],
  ],
  vault: [
    ['warden', 'sentry', 'stalker'],
    ['warden', 'sentry', 'stalker', 'skiff'],
    ['warden', 'stalker', 'skiff', 'colossus'],
  ],
  uplink: [
    ['warden', 'stalker', 'skiff'],
    ['warden', 'stalker', 'colossus'],
    ['stalker', 'skiff', 'colossus'],
  ],
  foundry: [
    ['sentry', 'sentry', 'stalker', 'skiff'],
    ['sentry', 'sentry', 'stalker', 'colossus'],
    ['stalker', 'skiff', 'colossus', 'walker'],
  ],
  stronghold: [
    ['warden', 'warden', 'sentry', 'sentry', 'stalker'],
    ['warden', 'warden', 'sentry', 'sentry', 'stalker', 'skiff'],
    ['stalker', 'stalker', 'skiff', 'colossus', 'walker'],
    ['colossus', 'walker', 'hierarch'],
    ['stalker', 'stalker', 'colossus'],
  ],
};

/** The garrison of a mission target. `distance` only matters for Gather. */
export function garrisonPods(
  kind: MissionKind,
  feature: FeatureId | undefined,
  distance: number,
): Pod[] {
  if (kind === 'scout') return SCOUT_PATROL.map((p) => [...p]);
  if (kind === 'gather' || feature === undefined) {
    const n = GATHER_BASE_PODS + Math.max(1, distance);
    return Array.from({ length: n }, () => [...GATHER_POD]);
  }
  return FEATURE_GARRISON[feature].map((p) => [...p]);
}

/** G: the sum of the garrison's unit values. */
export function garrisonValue(pods: readonly Pod[]): number {
  let total = 0;
  for (const pod of pods) for (const id of pod) total += ENEMY_VALUE[id] ?? 0;
  return total;
}

/** Battle biome (ids from the map generator's registry) for a target hex. */
export const BIOME_BY_TERRAIN: Readonly<Record<TerrainId, string>> = {
  flats: 'farmland',
  coast: 'farmland',
  canyon: 'canyon',
  mountains: 'canyon',
  glass: 'canyon',
  forest: 'outskirts',
  ash: 'outskirts',
};
export const AEGIS_SITE_BIOME = 'vael_site';
/** Features that make the hex an Aegis site (the Vael biome); a Ruin keeps its terrain's biome. */
export const AEGIS_SITE_FEATURES: readonly FeatureId[] = [
  'relay',
  'dampener',
  'vault',
  'uplink',
  'foundry',
  'stronghold',
];
/**
 * Mission type (map generator registry) a hand-played mission uses. Capture takes the node console (a hack that wins on
 * the spot); Scout, Gather and Assault clear the map's garrison (Scout and Gather are the closest existing type).
 */
export const BATTLE_MISSION: Readonly<Record<MissionKind, string>> = {
  scout: 'eliminate',
  gather: 'eliminate',
  capture: 'capture_node',
  assault: 'eliminate',
};
