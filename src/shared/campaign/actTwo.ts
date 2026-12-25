/**
 * Act II, *The Quiet Frontier* (M4g): the door into the act, its story sites, the probe wreck, the first Cinder drop,
 * the first boarding and the end of the act. The Long Convoy is in `convoy.ts`. Pure functions of the state.
 */
import {
  ACT_TWO_FIRST_CHAPTER,
  COURIER_KINDLING,
  WRECK_DETECTION,
  WRECK_RACE_MINUTES,
  WRECK_SALVAGE,
} from '../../data/campaign/actTwo';
import { EVENT_FIRST_MINUTES } from '../../data/campaign/balance';
import { TRUST_STORY_CHOICE } from '../../data/campaign/trust';
import { EDEN_ACT_TWO_ROOMS, GROUND_WAR_ROOMS, SALVAGE_CAP } from '../../data/colony/balance';
import { SWEEP_MINUTES } from '../../data/signal/balance';
import { isOnline } from '../aegis/online';
import type {
  ColonyEvent,
  ColonyState,
  EdenHex,
  Mission,
  RegionId,
  WreckChoice,
} from '../colony/types';
import { growBoard } from '../eden/regions';
import { hexDistance, hexKey, parseHexKey } from '../eden/hex';
import { heldKeys } from '../eden/rules';
import { freeTakenAt } from '../kindlings/recover';
import { Rng, seedFromString } from '../rng';
import { addSpike } from '../signal/spikes';
import { ensureSignal } from '../signal/state';
import { sweeping } from '../signal/sweeps';
import { clampTarget } from '../vault/boarding';
import { startIncident } from '../vault/incidents';
import { activateVigil, unlockRoom } from '../vault/selectors';
import { startChapter, story } from './chapterStart';
import { addFlag, hasFlag } from './state';
import { moveTrust } from './trust';

export { ACT_TWO_FIRST_CHAPTER };
export const ACT_TWO_VIGIL_ID = 'v2';

/** Act I is complete and Act II has not started. */
export function canStartActTwo(s: ColonyState): boolean {
  const c = s.campaign;
  return (
    c.mode === 'story' && c.phase === 'complete' && c.act === 1 && hasFlag(c, 'act_1_complete')
  );
}

/**
 * Where Act II's story is on the board, chosen once from the seed: the node features where the board has them, the
 * site of K-12's taken crew, and open ground for the rest. A feature the player has already dealt with keeps its
 * hex (a story site goes in whatever stands there).
 */
export function pickActTwoSites(
  s: Pick<ColonyState, 'seed' | 'eden' | 'kindlings'>,
): Record<string, string> {
  const rng = new Rng(seedFromString(`${s.seed}:story:act2:sites`));
  const landing = parseHexKey(s.eden.landing) ?? { q: 0, r: 0 };
  const used = new Set<string>();
  const out: Record<string, string> = {};
  const key = (h: EdenHex): string => hexKey(h.q, h.r);
  const inRegion = (region: RegionId): EdenHex[] => s.eden.hexes.filter((h) => h.region === region);
  const held = heldKeys(s.eden);
  const plain = (region: RegionId, far: boolean): string | undefined => {
    const free = inRegion(region).filter((h) => !used.has(key(h)) && !held.has(key(h)));
    const open = free.filter((h) => h.feature === undefined && h.terrain !== 'ash' && !h.river);
    // Held land only where the region has nothing else.
    const pool =
      open.length > 0
        ? open
        : free.length > 0
          ? free
          : inRegion(region).filter((h) => !used.has(key(h)));
    const sorted = [...pool].sort(
      (a, b) =>
        (far ? -1 : 1) * (hexDistance(a, landing) - hexDistance(b, landing)) ||
        a.q - b.q ||
        a.r - b.r,
    );
    const top = sorted.slice(0, 5);
    return top.length > 0 ? key(rng.pick(top)) : undefined;
  };
  const feature = (region: RegionId, f: EdenHex['feature']): string | undefined => {
    const h = inRegion(region).find((x) => x.feature === f && !used.has(key(x)));
    return h ? key(h) : undefined;
  };
  const put = (id: string, hex: string | undefined): void => {
    if (hex === undefined) return;
    out[id] = hex;
    used.add(hex);
  };
  put('dampener_node', feature('silverrun_basin', 'dampener') ?? plain('silverrun_basin', false));
  put('probe_wreck', feature('glass_flats', 'probe') ?? plain('glass_flats', false));
  put('uplink_v1', feature('ashfall_canyon', 'uplink') ?? plain('ashfall_canyon', true));
  const k12 = s.kindlings.wing.find((k) => k.no === 12);
  put(
    'cinderfall',
    (k12?.site ?? undefined) || feature('glass_flats', 'foundry') || plain('glass_flats', true),
  );
  put('survey_team', plain('glass_flats', false));
  put('plough', plain('silverrun_basin', true));
  return out;
}

/** The first of the story's own state, its sites and its first chapter, on a colony already standing in Act II. */
export function openActTwoStory(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  growBoard(s);
  c.act2 = { boarding: 'none', boardingId: null, convoy: null };
  c.sites = { ...c.sites, ...pickActTwoSites(s) };
  addFlag(c, 'act_2_started');
  c.events.nextAt = now + EVENT_FIRST_MINUTES;
  story(events, now, 'act_two_started');
  startChapter(s, ACT_TWO_FIRST_CHAPTER, now, events);
}

/**
 * Begin Act II on a finished Act I colony: the act counters move on, a second Vigil appears overhead, Detection starts
 * and chapter 5 opens. Returns false (and changes nothing) when Act I is not done or Act II already began.
 */
export function startActTwo(s: ColonyState, now: number, events: ColonyEvent[] = []): boolean {
  if (!canStartActTwo(s)) return false;
  const c = s.campaign;
  c.act = 2;
  s.aegis.act = 2;
  activateVigil(s, ACT_TWO_VIGIL_ID, now);
  // The Signal begins (M4d): Detection at 0 with its grace day, and the Dampener Core opens for building.
  ensureSignal(s, now);
  unlockRoom(s, 'dampener_core');
  // The ground war's rooms (M4e).
  for (const gate of GROUND_WAR_ROOMS) unlockRoom(s, gate);
  // Eden grows (M4f): the new regions, their wrecks, and Act II's two rooms.
  for (const gate of EDEN_ACT_TWO_ROOMS) unlockRoom(s, gate);
  openActTwoStory(s, now, events);
  return true;
}

/** Land taken since the act began may have swallowed the survey team's hex: they are pinned somewhere else. */
export function moveSurveyOffHeld(s: ColonyState): void {
  const c = s.campaign;
  const at = c.sites.survey_team;
  if (at === undefined || !heldKeys(s.eden).has(at)) return;
  const others = { ...c.sites };
  delete others.survey_team;
  const next = pickActTwoSites(s).survey_team;
  if (next !== undefined && !Object.values(others).includes(next)) c.sites.survey_team = next;
}

// ---- the probe wreck ---------------------------------------------------------------------------------------------------

/** Chapter 6: a squad has been to the wreck, or a Skiff got there first. */
export function stepWreck(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  if (c.chapter !== 6 || hasFlag(c, 'wreck_reached')) return;
  const hex = c.sites.probe_wreck;
  // Once the Skiff is there, looking is not enough: the site has to be taken.
  const seen = !hasFlag(c, 'wreck_skiff') && hex !== undefined && s.intel[hex] !== undefined;
  if (c.won.includes('probe_wreck') || seen) {
    addFlag(c, 'wreck_reached');
    story(events, now, 'wreck_reached');
  } else if (!hasFlag(c, 'wreck_skiff') && now - c.chapterStartedAt >= WRECK_RACE_MINUTES) {
    addFlag(c, 'wreck_skiff');
    story(events, now, 'wreck_skiff');
  }
}

/** Is the choice over the probe wreck open now? */
export const wreckChoiceOpen = (s: Pick<ColonyState, 'campaign'>): boolean => {
  const c = s.campaign;
  return (
    c.mode === 'story' &&
    c.act === 2 &&
    c.phase === 'chapter' &&
    c.chapter === 6 &&
    hasFlag(c, 'wreck_reached') &&
    c.choices.wreck === undefined
  );
};

/** Strip the wreck or bury it. The caller has checked `wreckChoiceOpen`. */
export function chooseWreck(
  s: ColonyState,
  choice: WreckChoice,
  now: number,
  events: ColonyEvent[],
): void {
  const c = s.campaign;
  c.choices.wreck = choice;
  addFlag(c, 'wreck_chosen');
  const strip = choice === 'strip';
  addFlag(c, strip ? 'probe_stripped' : 'probe_buried');
  if (strip) {
    s.resources.salvage = Math.max(
      s.resources.salvage,
      Math.min(SALVAGE_CAP, s.resources.salvage + WRECK_SALVAGE),
    );
    addSpike(s, 'probe_wreck', WRECK_DETECTION, now, events, 'glass_flats', { flat: true });
  } else {
    if (s.signal) s.signal.detection = Math.max(0, s.signal.detection - WRECK_DETECTION);
    const at = s.eden.hexes.find((h) => hexKey(h.q, h.r) === c.sites.probe_wreck);
    if (at?.feature === 'probe') delete at.feature;
  }
  moveTrust(s, 'moreau', strip ? TRUST_STORY_CHOICE : -TRUST_STORY_CHOICE, 'story', now, events);
  moveTrust(s, 'takeda', strip ? -TRUST_STORY_CHOICE : TRUST_STORY_CHOICE, 'story', now, events);
  story(events, now, 'wreck_chosen', choice);
}

// ---- the first drop ----------------------------------------------------------------------------------------------------

/** Kindling `no`'s taken crew comes home, wherever its wreck or its story stood. */
export function freeStoryCrew(
  s: ColonyState,
  no: number,
  hex: string,
  now: number,
  events: ColonyEvent[],
): void {
  const k = s.kindlings.wing.find((x) => x.no === no);
  if (!k || k.status === 'recovered' || k.status === 'lost') return;
  k.status = 'taken';
  k.box = true;
  k.site ??= hex;
  freeTakenAt(s, k.site, now, events);
  story(events, now, 'crew_freed', k.id);
}

/** The drop behind the lines won: K-12's crew come home with the team, and the first Cinder is named. */
export function firstDrop(
  s: ColonyState,
  m: Pick<Mission, 'soldierIds' | 'hex'>,
  now: number,
  events: ColonyEvent[],
): void {
  freeStoryCrew(s, 12, m.hex, now, events);
  addFlag(s.campaign, 'first_drop');
  const hale = m.soldierIds.find((id) => s.colonists.find((c) => c.id === id)?.named === 'hale');
  const first = hale ?? m.soldierIds[0];
  if (hale) addFlag(s.campaign, 'hale_first_cinder');
  story(events, now, 'first_cinder', first);
}

// ---- the first boarding --------------------------------------------------------------------------------------------------

/**
 * The first Skiff boarding, a story incident: once the drop is made it comes while the player is here, past Point
 * Defense, and it is repelled when its party is gone.
 */
export function stepBoarding(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const a = c.act2;
  if (!a) return;
  if (a.boarding === 'active') {
    if (!s.vault.incidents.some((i) => i.id === a.boardingId)) {
      a.boarding = 'repelled';
      a.boardingId = null;
      addFlag(c, 'boarding_repelled');
      story(events, now, 'boarding_repelled');
    }
    return;
  }
  if (a.boarding !== 'pending' || !c.done.includes('cinderfall')) return;
  if (!isOnline(s.aegis, now) || sweeping(s, now)) return;
  if (s.vault.incidents.some((i) => i.kind === 'boarding')) return;
  const rng = new Rng(seedFromString(`${s.seed}:boarding:story`));
  const target = clampTarget(s, rng);
  if (!target) return;
  const incident = startIncident(s, 'boarding', target, 'boarding', now, events);
  incident.fought = now;
  a.boarding = 'active';
  a.boardingId = incident.id;
  story(events, now, 'boarding_story');
}

// ---- the end -------------------------------------------------------------------------------------------------------------

/** The Plough is down: the act ends, and a Pale sweep passes through Harrow itself. */
export function completeActTwo(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  c.phase = 'complete';
  c.completedAt = now;
  addFlag(c, 'plough_down');
  addFlag(c, 'act_2_complete');
  const g = s.signal;
  if (g && !g.sweep) {
    g.sweep = { start: now, end: now + SWEEP_MINUTES };
    events.push({ type: 'sweep_started', minute: now, endsAt: g.sweep.end });
  }
  story(events, now, 'act_two_complete');
}

/** K-07 has been reached (its box is out): the courier case is found. */
export const courierFound = (s: Pick<ColonyState, 'kindlings'>): boolean =>
  s.kindlings.wing.some((k) => k.no === COURIER_KINDLING && k.box);
