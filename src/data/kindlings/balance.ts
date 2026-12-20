import type {
  KindlingLoad,
  KindlingPlace,
  KindlingRole,
  MissionOutcome,
  PodSpecialist,
} from '../../shared/colony/types';

/**
 * The lost wing's numbers (bible: "The Kindlings: the lost wing"). The rules in `src/shared/kindlings` read every
 * number from here.
 */

/** Each Kindling's complement, and the whole wing's. */
export const CREW_PER_KINDLING = 300;
export const OFFICERS_PER_KINDLING = 4;
export const TOTAL_CREW = 16 * CREW_PER_KINDLING; // 4,800
export const TOTAL_OFFICERS = 16 * OFFICERS_PER_KINDLING; // 64

/** A wreck that kept its crew has this share (percent, whole) of its 300 alive; a taken crew this much. */
export const SURVIVOR_PERCENT: readonly [number, number] = [20, 45];
export const TAKEN_PERCENT: readonly [number, number] = [35, 50];
/** The pilot survives this often (at least 2 in 3), the other officers this often; at least two of the four live. */
export const PILOT_SURVIVES_PERCENT = 75;
export const OFFICER_SURVIVES_PERCENT = 60;
export const MIN_OFFICERS_ALIVE = 2;

/** Exactly this many crews died in the crash, by region; exactly this many were taken (the story's K-12 among them). */
export const LOST_BY_PLACE: Readonly<Partial<Record<KindlingPlace, number>>> = {
  ashfall_canyon: 1,
  silverrun_basin: 1,
  glass_flats: 2,
};
export const TAKEN_BY_PLACE: Readonly<Partial<Record<KindlingPlace, number>>> = {
  silverrun_basin: 1,
  glass_flats: 1,
};

/** Where a wreck may lie: at least this far from the Landfall hex and from another wreck. */
export const MIN_LANDFALL_DISTANCE = 3;
export const MIN_WRECK_SPACING = 2;
/** The beacon fix is a point within this many hexes of the wreck, and its circle has this radius. */
export const FIX_OFFSET = 1;
export const FIX_RADIUS = 2;
/** Placement tries before the last one is taken as it falls (never reached on the Act I board). */
export const PLACEMENT_TRIES = 60;

/** The load: shares (percent, sum 100) and what each pays when brought home in full (half on a hard success, none on a partial). */
export const LOAD_SHARES: readonly (readonly [KindlingLoad, number])[] = [
  ['spares', 30],
  ['rations', 25],
  ['medical', 20],
  ['survey', 25],
];
export const LOAD_REWARD: Readonly<
  Record<KindlingLoad, Partial<Record<'alloys' | 'rations' | 'cryo' | 'data', number>>>
> = {
  spares: { alloys: 100 },
  rations: { rations: 150 },
  medical: { cryo: 10 },
  survey: { data: 40 },
};
/** A wreck's descent scan (the survey load): every hex within this far of the wreck is revealed. */
export const SURVEY_SCAN_RADIUS = 2;
/** The share of the load each outcome brings (the table: Clean and Success full, Hard half, Partial none). */
export const LOAD_SHARE_BY_OUTCOME: Readonly<Record<MissionOutcome, number>> = {
  clean: 1,
  success: 1,
  hard: 0.5,
  partial: 0,
  failure: 0,
};
/** The black box and the stripped hull come with any recovery that is not a failure. */
export const BOX_DATA = 30;
export const HULL_ALLOYS = 60;
/** Every this many boxes lower shuttle interception by 1 point, up to the cap (12 boxes). */
export const BOXES_PER_SWARM_POINT = 3;
export const SWARM_MAX_POINTS = 4;

/** Condition: survivors recovered after their wreck waited this long come home Wounded for this long (a Medic or a Medical load heals them). */
export const WOUNDED_AFTER_MINUTES = 3 * 24 * 60;
export const WOUNDED_MINUTES = 6 * 60;
export const FREED_WOUNDED_MINUTES = 12 * 60;

/** Free wakes: every this many survivors returned to cold sleep bank one, of this many colonists. */
export const SURVIVORS_PER_WAKE = 50;
export const WAKE_SIZE = 5;

/** Officers' skill ranges by post (the skill they are strongest in), and a pilot's flight rating. */
export const OFFICER_SKILL: Readonly<
  Record<
    KindlingRole,
    { skill: 'command' | 'engineering' | 'combat'; range: readonly [number, number] }
  >
> = {
  captain: { skill: 'command', range: [7, 9] },
  pilot: { skill: 'command', range: [6, 8] },
  engineer: { skill: 'engineering', range: [6, 8] },
  gunnery: { skill: 'combat', range: [6, 8] },
};
export const ROLES: readonly KindlingRole[] = ['captain', 'pilot', 'engineer', 'gunnery'];
export const FLIGHT_RATING: readonly [number, number] = [1, 3];

/** Pilots: interception points by flight rating 1, 2, 3; the run is this much shorter; a spotter in Point Defense adds block points. */
export const PILOT_INTERCEPT: readonly [number, number, number] = [2, 3, 4];
export const PILOT_RUN_FACTOR = 0.9;
export const SPOTTER_BLOCK = 5;

/** Escape pods. A Kindling's crew in pods: 5 to 15% of 300, in 2 to 4 clusters of 8 to 30 people. */
export const POD_PERCENT: readonly [number, number] = [5, 15];
export const POD_CLUSTERS: readonly [number, number] = [2, 4];
export const POD_CLUSTER_PEOPLE: readonly [number, number] = [8, 30];
/** Pods land within this many hexes of their wreck. */
export const POD_RADIUS = 3;
/** One cluster in this many carries a named specialist; one in this many carries a small load (half a wreck's). */
export const POD_SPECIALIST_ONE_IN = 4;
export const POD_LOAD_ONE_IN = 3;
export const POD_LOAD_REWARD: Readonly<
  Record<Exclude<KindlingLoad, 'survey'>, Partial<Record<'alloys' | 'rations' | 'cryo', number>>>
> = {
  spares: { alloys: 50 },
  rations: { rations: 75 },
  medical: { cryo: 5 },
};
export const POD_LOADS: readonly Exclude<KindlingLoad, 'survey'>[] = [
  'spares',
  'rations',
  'medical',
];
export const POD_SPECIALISTS: readonly PodSpecialist[] = [
  'medic',
  'engineer',
  'rifleman',
  'heavy',
  'marksman',
  'scout',
];
/** Pods of the Ember's own: 4 clusters of 3 pods, 9 to 11 people a pod (about 120 in all), 2 to 3 hexes from the Landfall hex. */
export const EMBER_CLUSTERS = 4;
export const EMBER_PODS_PER_CLUSTER = 3;
export const EMBER_PEOPLE_PER_POD: readonly [number, number] = [9, 11];
export const EMBER_POD_DISTANCE: readonly [number, number] = [2, 3];
/** A squad that finishes a mission this close to a found cluster brings it home for free. */
export const PICKUP_REACH = 1;
