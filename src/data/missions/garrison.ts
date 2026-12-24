import type { FeatureId, MissionKind, RegionId, TerrainId } from '../../shared/colony/types';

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
  colossus: 22.5, // one of a Bulwark pair (the pair is 45)
  walker: 50,
  hierarch: 60,
  kel_vas: 100,
  plough_core: 200, // the bible gives the machine no value: set so Auto judges a squad as the map does
  plough_leg: 60,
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
  // An Aegis pylon (M4e) is guarded by a small pod.
  pylon: [
    ['skitter', 'warden', 'sentry'],
    ['warden', 'sentry', 'sentry'],
  ],
  // The Pale probe (M4f): a few Aegis watchers circle the wreck (chapter 6 gives it its mission).
  probe: [
    ['warden', 'sentry'],
    ['skitter', 'warden', 'sentry'],
  ],
  stronghold: [
    ['warden', 'warden', 'sentry', 'sentry', 'stalker'],
    ['warden', 'warden', 'sentry', 'sentry', 'stalker', 'skiff'],
    ['stalker', 'stalker', 'skiff', 'colossus', 'walker'],
    ['colossus', 'walker', 'hierarch'],
    ['stalker', 'stalker', 'colossus'],
  ],
};

/** The Alert tier at which each Aegis unit first garrisons (bible: the escalation table). */
export const GARRISON_TIER_FROM: Readonly<Record<string, number>> = {
  mote: 1,
  skitter: 1,
  warden: 1,
  sentry: 2, // a Lancer in every pod after the first
  colossus: 3, // the Bulwark pair
  stalker: 3, // one guards every stronghold
  walker: 4, // Breakers join counterattacks (Act III's tier)
  hierarch: 4, // a Castellan commands every stronghold (never before Act III: tier 4 needs it)
};
/** Skiffs are dropships of the counterattacks: a garrison never fields one. */

/**
 * A garrison as it stands at an Alert tier. `FEATURE_GARRISON` lists the full roster; units that appear only at a
 * higher tier stand in as Sentinels at the tier below (a Bulwark pair as two Sentinels, a Breaker as two, the rest
 * one each), so the garrison's value stays close. Tier 2 puts one Lancer in each pod after the first, tier 3 a
 * Stalker in every stronghold and the Bulwark pair, tier 4 a Castellan in every stronghold.
 */
export function garrisonAtTier(pods: readonly Pod[], tier: number, feature?: FeatureId): Pod[] {
  const out: string[][] = pods.map((pod, i) => {
    const units: string[] = [];
    let lancers = 0;
    for (const id of pod) {
      if (id === 'sentry') {
        if (tier >= GARRISON_TIER_FROM.sentry! && i > 0 && lancers === 0) {
          units.push('sentry');
          lancers++;
        } else units.push('warden');
      } else if (id === 'colossus') {
        // an entry in the table is a pair
        if (tier >= GARRISON_TIER_FROM.colossus!) units.push('colossus', 'colossus');
        else units.push('warden', 'warden');
      } else if (id === 'skiff') units.push('warden');
      else if (id === 'stalker') {
        units.push(tier >= GARRISON_TIER_FROM.stalker! && feature === 'stronghold' ? id : 'warden');
      } else if (id === 'walker') {
        if (tier >= GARRISON_TIER_FROM.walker!) units.push(id);
        else units.push('warden', 'warden');
      } else if (id === 'hierarch') {
        units.push(
          tier >= GARRISON_TIER_FROM.hierarch! && feature === 'stronghold' ? id : 'warden',
        );
      } else units.push(id);
    }
    return units;
  });
  if (feature === 'stronghold' && out.length > 0) {
    const all = out.flat();
    if (tier >= GARRISON_TIER_FROM.stalker! && !all.includes('stalker')) out[0]!.push('stalker');
    if (tier >= GARRISON_TIER_FROM.hierarch! && !all.includes('hierarch')) out[0]!.push('hierarch');
    // one Stalker per stronghold, one Castellan
    for (const id of ['stalker', 'hierarch']) {
      let seen = false;
      for (const pod of out)
        for (let k = 0; k < pod.length; k++)
          if (pod[k] === id) {
            if (seen) pod[k] = 'warden';
            seen = true;
          }
    }
  }
  return out;
}

/** The garrison of a mission target at an Alert tier (default 1). `distance` only matters for Gather. */
export function garrisonPods(
  kind: MissionKind,
  feature: FeatureId | undefined,
  distance: number,
  tier = 1,
): Pod[] {
  if (kind === 'scout') return SCOUT_PATROL.map((p) => [...p]);
  if (kind === 'gather' || feature === undefined) {
    const n = GATHER_BASE_PODS + Math.max(1, distance);
    return garrisonAtTier(
      Array.from({ length: n }, () => [...GATHER_POD]),
      tier,
    );
  }
  return garrisonAtTier(FEATURE_GARRISON[feature], tier, feature);
}

/**
 * The Aegis's scavengers at a crash site (bible: Kindling recovery missions): one pod of the current Alert tier's
 * forces, never a heavy (Motes and Pickets at tier 1, a Sentinel added at tier 2, a Lancer at tier 3), and a second
 * pod if the wreck lies inside an Aegis zone. A pod pickup meets one light pod at most (Motes, a Picket from tier 2).
 */
export function scavengerPods(kind: 'recovery' | 'pickup', tier: number, inZone: boolean): Pod[] {
  if (kind === 'pickup') return [tier >= 2 ? ['mote', 'mote', 'skitter'] : ['mote', 'mote']];
  const pod = ['mote', 'mote', 'skitter'];
  if (tier >= 2) pod.push('warden');
  if (tier >= 3) pod.push('sentry');
  return inZone ? [pod, [...pod]] : [pod];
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
/** The new regions' own ground (M4f): Silverrun's plain fights as farmland, the Glass Flats' glass as a precursor site. */
export const REGION_BIOME: Readonly<Partial<Record<RegionId, Partial<Record<TerrainId, string>>>>> =
  {
    silverrun_basin: { flats: 'farmland', forest: 'farmland' },
    glass_flats: { glass: 'vael_site' },
  };
/** Features that make the hex an Aegis site (the Vael biome); a Ruin keeps its terrain's biome. */
export const AEGIS_SITE_FEATURES: readonly FeatureId[] = [
  'relay',
  'dampener',
  'vault',
  'uplink',
  'foundry',
  'pylon',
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
  // Sabotage (M4e): the pylon or Foundry core is charged and blown, then the squad evacuates.
  sabotage: 'sabotage',
  // Kindling recovery: the crash-site map (wreck, black box, survivors, reinforcements). A pod pickup is still fought
  // on the plain clear-the-garrison map.
  recovery: 'kindling_recovery',
  pickup: 'eliminate',
};

/** The battle map's biome for a hex: an Aegis site's, else the new region's own ground, else its terrain's. */
export function biomeOf(
  h: { terrain: TerrainId; region: RegionId; feature?: FeatureId } | undefined,
): string {
  if (!h) return BIOME_BY_TERRAIN.canyon;
  if (h.feature !== undefined && AEGIS_SITE_FEATURES.includes(h.feature)) return AEGIS_SITE_BIOME;
  return REGION_BIOME[h.region]?.[h.terrain] ?? BIOME_BY_TERRAIN[h.terrain];
}
