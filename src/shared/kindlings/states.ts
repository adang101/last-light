/**
 * The Kindlings' states and what they count (bible: "States", "Finding them"). Missing: down, beacon not heard.
 * Heard: a beacon fix is on the board. Located: the wreck's hex was revealed, by anything, and that is permanent.
 * Recovered, Lost and Taken are what a recovery makes of a Located wreck (see `recover.ts`). Pure helpers over the
 * state; the step is `stepKindlings`.
 */
import {
  BOXES_PER_SWARM_POINT,
  SURVIVORS_PER_WAKE,
  SWARM_MAX_POINTS,
} from '../../data/kindlings/balance';
import type {
  ColonyEvent,
  ColonyState,
  Kindling,
  KindlingPlace,
  KindlingsState,
  PodCluster,
} from '../colony/types';
import { HEARD_AT_CHAPTER } from '../../data/kindlings/wing';
import type { HexIndex } from '../eden/rules';

export const kindlingById = (
  state: Pick<ColonyState, 'kindlings'>,
  id: string,
): Kindling | undefined => state.kindlings.wing.find((k) => k.id === id);

/** The Kindling whose wreck lies on a hex. */
export const kindlingAtHex = (
  state: Pick<ColonyState, 'kindlings'>,
  hex: string,
): Kindling | undefined => state.kindlings.wing.find((k) => k.hex === hex);

/** Every pod cluster, the Ember's and the Kindlings'. */
export const allPods = (state: Pick<KindlingsState, 'wing' | 'emberPods'>): PodCluster[] => [
  ...state.emberPods,
  ...state.wing.flatMap((k) => k.pods),
];

/** Can a recovery be launched at this wreck: it is Located and nobody has come home from it yet. */
export const isLocated = (k: Kindling): boolean => k.status === 'located';

/** Is the wreck still out there (not aboard and not brought home, lost or taken)? */
export const isDown = (k: Kindling): boolean => k.place !== 'aboard';

/**
 * Mark every Kindling whose hex is revealed as Located (from Missing or Heard) at `minute`, and every pod cluster whose
 * hex is revealed as found. `revealed` answers for a hex key. Returns whether anything moved.
 */
export function locateRevealed(
  state: KindlingsState,
  revealed: (hex: string) => boolean,
  minute: number,
  events?: ColonyEvent[],
): boolean {
  let moved = false;
  for (const k of state.wing) {
    if ((k.status !== 'missing' && k.status !== 'heard') || k.hex === null || !revealed(k.hex)) {
      continue;
    }
    k.status = 'located';
    k.locatedAt = minute;
    moved = true;
    events?.push({ type: 'kindling_located', minute, kindlingId: k.id });
  }
  const found: string[] = [];
  for (const c of allPods(state)) {
    if (c.found || c.home || c.hex === null || !revealed(c.hex)) continue;
    c.found = true;
    found.push(c.id);
  }
  if (found.length > 0) {
    moved = true;
    events?.push({ type: 'pods_found', minute, clusterIds: found });
  }
  return moved;
}

/**
 * Hear every beacon whose chapter the story has reached (Act II onwards), so a colony that is already past a place's
 * chapter (a save from before the wing, or one that skipped ahead) does not wait for a moment that has gone by.
 * Idempotent: only Missing Kindlings of a due place change. Returns how many were heard.
 */
export function hearDueKindlings(
  s: Pick<ColonyState, 'kindlings' | 'campaign'>,
  now: number,
  events: ColonyEvent[] = [],
): number {
  const c = s.campaign;
  if (c.mode !== 'story' || c.act < 2) return 0;
  let n = 0;
  for (const [place, chapter] of Object.entries(HEARD_AT_CHAPTER) as [KindlingPlace, number][]) {
    if (c.chapter >= chapter) n += hearKindlings(s, place, now, events);
  }
  return n;
}

/** One minute of locating (step 14): anything revealed since the last minute is found. Cheap once everything is found. */
export function stepKindlings(
  s: ColonyState,
  now: number,
  events: ColonyEvent[],
  index: HexIndex,
): void {
  const state = s.kindlings;
  if (state.wing.length === 0) return;
  hearDueKindlings(s, now, events);
  locateRevealed(state, (key) => index.get(key)?.revealed === true, now, events);
}

/**
 * A region's beacons are heard (Wren starts listening in chapter 5 for Silverrun and the Glass Flats; the Shardspine's
 * in Act III): every Missing Kindling of the place becomes Heard with its fix on the board. Located ones stay Located.
 */
export function hearKindlings(
  s: Pick<ColonyState, 'kindlings'>,
  place: KindlingPlace,
  now: number,
  events: ColonyEvent[] = [],
): number {
  let n = 0;
  for (const k of s.kindlings.wing) {
    if (k.place !== place || k.status !== 'missing') continue;
    k.status = 'heard';
    k.heardAt = now;
    n++;
    events.push({ type: 'kindling_heard', minute: now, kindlingId: k.id });
  }
  return n;
}

// ---- the counts ---------------------------------------------------------------------------------------------------

/** People of a Kindling's crew who are home: the wreck's survivors and its pods' (the 4,800 count). */
export const crewHome = (k: Kindling): number =>
  k.home + k.pods.reduce((n, c) => n + (c.home ? c.people : 0), 0);

/** Officers of a Kindling who are home (with a colonist id), or already aboard for the hangar pair: the log's 64. */
export const officersHome = (k: Kindling): number =>
  k.place === 'aboard'
    ? k.officers.filter((o) => o.alive).length
    : k.officers.filter((o) => o.colonistId !== undefined).length;

/** Black boxes recovered. */
export const boxesHome = (state: Pick<KindlingsState, 'wing'>): number =>
  state.wing.filter((k) => k.box).length;

/** The swarm study: every 3 boxes lower shuttle interception by 1 point, up to 4 (12 boxes). */
export const swarmPoints = (state: Pick<KindlingsState, 'wing'>): number =>
  Math.min(SWARM_MAX_POINTS, Math.floor(boxesHome(state) / BOXES_PER_SWARM_POINT));

/** Free wakes banked on the Cryo Bay: every 50 survivors returned to cold sleep earn one, less those spent. */
export const bankedWakes = (state: Pick<KindlingsState, 'asleep' | 'wakesUsed'>): number =>
  Math.max(0, Math.floor(state.asleep / SURVIVORS_PER_WAKE) - state.wakesUsed);

/** The most crew a recovery map seats at the wreck. */
export const MAP_SURVIVORS_MAX = 4;
/** Crew alive at a wreck per soldier-guarded survivor standing on the map. */
const CREW_PER_MAP_SURVIVOR = 30;

/**
 * Survivors standing at a wreck on the hand-played recovery map: none for a Lost crew, a Taken one (held at an Aegis site) or a wreck with no record,
 * else one for each 30 alive, from one to four.
 */
export function mapSurvivors(k: Pick<Kindling, 'survivors' | 'fate'> | undefined): number {
  if (!k || k.fate !== 'survived' || k.survivors <= 0) return 0;
  return Math.max(1, Math.min(MAP_SURVIVORS_MAX, Math.ceil(k.survivors / CREW_PER_MAP_SURVIVOR)));
}

/** How many captives stand on the map of the site holding taken crews (0 when it holds none, M4e). */
export function takenSurvivorsAt(wing: readonly Kindling[], hex: string): number {
  const held = wing.filter((k) => k.status === 'taken' && k.site === hex);
  if (held.length === 0) return 0;
  const crew = held.reduce((n, k) => n + k.survivors, 0);
  return Math.max(1, Math.min(MAP_SURVIVORS_MAX, Math.ceil(crew / CREW_PER_MAP_SURVIVOR)));
}
