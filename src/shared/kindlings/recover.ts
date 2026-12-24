/**
 * Bringing the lost wing home (bible: "Kindling recovery missions", "Escape pods"). A recovery that is not a failure
 * brings home the wreck's black box and hull, its load (full, half or none by the grade), and by its fate: the
 * survivors (Recovered), the dead's names for the Memorial Wall (Lost) or the box that names the site holding the crew
 * (Taken). Nobody is ever harmed by an Auto or failed recovery; the worst a wait does is Wounded.
 */
import { MORALE_START } from '../../data/colony/balance';
import {
  BOX_DATA,
  FREED_WOUNDED_MINUTES,
  HULL_ALLOYS,
  LOAD_REWARD,
  LOAD_SHARE_BY_OUTCOME,
  POD_LOAD_REWARD,
  SURVEY_SCAN_RADIUS,
  WOUNDED_AFTER_MINUTES,
  WOUNDED_MINUTES,
} from '../../data/kindlings/balance';
import { HALE_KINDLING } from '../../data/kindlings/wing';
import { joinHale, nextColonistNo } from '../campaign/people';
import { autoAssignColonists } from '../colony/autoassign';
import { storageCap } from '../colony/core';
import type {
  Colonist,
  ColonyEvent,
  ColonyState,
  Kindling,
  Mission,
  MissionOutcome,
  PodCluster,
  PodPerson,
  SoldierRecord,
  StockId,
} from '../colony/types';
import { hexDistance, hexKey, parseHexKey, range } from '../eden/hex';
import { recordFallen } from '../vault/fallen';
import { PICKUP_REACH } from '../../data/kindlings/balance';
import { kindlingAtHex, kindlingById, locateRevealed, mapSurvivors } from './states';

type Loot = Partial<Record<StockId, number>>;

/** The share of a wreck's load a grade brings home. */
export const loadShare = (outcome: MissionOutcome): number => LOAD_SHARE_BY_OUTCOME[outcome];

/**
 * What a recovery brings in goods: the hull (60 Alloys) and the black box (30 Data) with any grade but a failure, and
 * the load by the grade's share (Clean and Success full, Hard half, Partial none). Nothing on a failure.
 */
export function kindlingLoot(k: Pick<Kindling, 'load'>, outcome: MissionOutcome): Loot {
  if (outcome === 'failure') return {};
  const out: Loot = { alloys: HULL_ALLOYS, data: BOX_DATA };
  const share = loadShare(outcome);
  if (share <= 0) return out;
  for (const [id, amount] of Object.entries(LOAD_REWARD[k.load]) as [StockId, number][]) {
    out[id] = (out[id] ?? 0) + Math.floor(amount * share);
  }
  return out;
}

/** Add goods to the ship's stores, never lowering a stock already over its cap. */
function stock(s: ColonyState, goods: Loot): void {
  for (const [id, amount] of Object.entries(goods) as [StockId, number][]) {
    const cap = storageCap(s.rooms, id);
    s.resources[id] = Math.max(s.resources[id], Math.min(cap, s.resources[id] + amount));
  }
}

/** An officer or a pod specialist comes aboard as an awake colonist. */
function colonistOf(
  s: Pick<ColonyState, 'colonists'>,
  p: PodPerson,
  extra: Partial<Colonist>,
  injuredFor: number,
  now: number,
): Colonist {
  const c: Colonist = {
    id: `c${nextColonistNo(s)}`,
    givenKey: p.givenKey,
    familyKey: p.familyKey,
    age: p.age,
    traits: [...p.traits],
    skills: { ...p.skills },
    morale: MORALE_START,
    roomId: null,
    building: false,
    locked: false,
    settlementId: null,
    ...extra,
  };
  if (injuredFor > 0) c.injuredUntil = now + injuredFor;
  s.colonists.push(c);
  return c;
}

/** The Kindling's alive officers come aboard (`wounded` minutes hurt), whatever the beds. Returns the new colonist ids. */
export function officersAboard(
  s: Pick<ColonyState, 'colonists'>,
  k: Kindling,
  injuredFor: number,
  now: number,
  limit = Infinity,
): string[] {
  const ids: string[] = [];
  for (const o of k.officers) {
    if (ids.length >= limit) break;
    if (!o.alive || o.colonistId !== undefined) continue;
    const c = colonistOf(
      s,
      o,
      {
        kindling: {
          id: k.id,
          role: o.role,
          ...(o.rating !== undefined ? { rating: o.rating } : {}),
        },
      },
      injuredFor,
      now,
    );
    o.colonistId = c.id;
    ids.push(c.id);
  }
  return ids;
}

/** A Lost crew's officers go on the Memorial Wall, "lost in the Eden ambush" (they were never aboard). */
function mournOfficers(s: ColonyState, k: Kindling, now: number): void {
  for (const o of k.officers) {
    recordFallen(
      s,
      { id: `${k.id}:${o.role}`, givenKey: o.givenKey, familyKey: o.familyKey, skills: o.skills },
      'ambush',
      now,
    );
  }
}

/** A recovered officer saw a cluster fall: the wreck names its first cluster that is not found yet. */
function nameACluster(k: Kindling, now: number, events: ColonyEvent[]): void {
  const c = k.pods.find((p) => !p.found && !p.home && p.hex !== null);
  if (!c) return;
  c.found = true;
  events.push({ type: 'pods_found', minute: now, clusterIds: [c.id] });
}

/** The survey load's descent scan: every hex within 2 of the wreck is revealed (which can locate another wreck). */
function descentScan(s: ColonyState, k: Kindling, now: number, events: ColonyEvent[]): void {
  const at = k.hex === null ? null : parseHexKey(k.hex);
  if (!at) return;
  const index = new Map(s.eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
  for (const c of range(at, SURVEY_SCAN_RADIUS)) {
    const h = index.get(hexKey(c.q, c.r));
    if (h) h.revealed = true;
  }
  locateRevealed(s.kindlings, (key) => index.get(key)?.revealed === true, now, events);
}

export interface Homecoming {
  outcome: MissionOutcome;
  /** A Medic was in the squad (or the recovery is the story's): survivors come home healthy whatever the wait. */
  medic: boolean;
  /**
   * A hand-played recovery's count of the wreck's map survivors who reached the evac zone. The crew come home in that
   * share (of `mapSurvivors`); those left standing on the map stay with the wreck. Absent: every survivor comes home.
   */
  out?: number;
}

/**
 * The squad is home with a recovery of `k`: move the Kindling to Recovered, Lost or Taken by its fate, bring its people
 * aboard and its survivors back into cold sleep, take the black box and (with a survey load) scan. The goods are the
 * mission's loot (`kindlingLoot`), delivered by the caller. Returns the new colonist ids.
 */
export function bringHome(
  s: ColonyState,
  k: Kindling,
  how: Homecoming,
  now: number,
  events: ColonyEvent[],
): string[] {
  const waited = k.locatedAt !== null && now - k.locatedAt > WOUNDED_AFTER_MINUTES;
  // A Medical load heals the wait only if the grade brought the load home (a Partial one leaves it in the wreck).
  const medical = k.load === 'medical' && loadShare(how.outcome) > 0;
  const wounded = waited && !how.medic && !medical;
  const ids: string[] = [];
  k.box = true;
  k.doneAt = now;
  let survivors = 0;
  let partial = false;
  // A taken crew whose site was cleared before the wreck was reached is not held any more: it comes home freed.
  const freed = k.fate === 'taken' && siteCleared(s, k);
  if (k.fate === 'survived' || freed) {
    const onMap = mapSurvivors(k);
    const out =
      how.out === undefined || onMap === 0 ? onMap : Math.max(0, Math.min(how.out, onMap));
    // Those left standing on the map stay with the wreck, to be recovered by another squad: it stays Located, with
    // the crew that is still there (the officers come in the same share).
    partial = out < onMap;
    const share = onMap === 0 ? 1 : out / onMap;
    const homeNow = partial ? Math.round(k.survivors * share) : k.survivors;
    const waiting = k.officers.filter((o) => o.alive && o.colonistId === undefined).length;
    const officerShare = partial ? Math.round(waiting * share) : waiting;
    k.home += homeNow;
    k.survivors -= partial ? homeNow : 0;
    if (homeNow > 0 || !partial) k.wounded = freed || wounded;
    survivors = homeNow;
    s.kindlings.asleep += survivors;
    const hurt = freed ? FREED_WOUNDED_MINUTES : wounded ? WOUNDED_MINUTES : 0;
    ids.push(...officersAboard(s, k, hurt, now, officerShare));
    if (partial) {
      // the box is out, but the wreck is not finished with
      k.doneAt = null;
    } else k.status = 'recovered';
    // A recovered officer saw a cluster fall.
    if (ids.length > 0 || !partial) nameACluster(k, now, events);
  } else if (k.fate === 'lost') {
    k.status = 'lost';
    mournOfficers(s, k, now);
  } else {
    k.status = 'taken';
  }
  // Go quiet is an order for a wreck that is still out there: once it leaves `located` there is nothing left to silence.
  if (k.status !== 'located') delete k.quiet;
  if (k.story === 'hale') {
    const hale = joinHale(s, now, events);
    if (hale !== null) ids.push(hale);
  }
  if (loadShare(how.outcome) > 0 && k.load === 'survey') descentScan(s, k, now, events);
  if (ids.length > 0) autoAssignColonists(s, new Set(ids));
  events.push({
    type: 'kindling_recovered',
    minute: now,
    kindlingId: k.id,
    fate:
      k.status === 'lost'
        ? 'lost'
        : k.status === 'taken'
          ? 'taken'
          : partial
            ? 'partial'
            : 'recovered',
    survivors,
    officers: ids,
    wounded: survivors > 0 && k.wounded,
  });
  return ids;
}

/**
 * A Kindling recovery mission has come home: apply it. Does nothing for a failure (the wreck stays Located and its
 * crew wait unharmed) or if the wreck was already dealt with.
 */
export function applyRecovery(
  s: ColonyState,
  m: Mission,
  outcome: MissionOutcome,
  now: number,
  events: ColonyEvent[],
  out?: number,
): void {
  if (outcome === 'failure' || m.kindlingId === undefined) return;
  const k = kindlingById(s, m.kindlingId);
  if (!k || k.status !== 'located') return;
  const medic = m.soldierIds.some(
    (id) => s.colonists.find((c) => c.id === id)?.soldier?.classId === 'medic',
  );
  bringHome(s, k, { outcome, medic, ...(out !== undefined ? { out } : {}) }, now, events);
}

/** Chapter 2's story recovery of K-03 (Hale's crew): the same homecoming, healthy, whatever the wreck's state. */
export function recoverStoryKindling(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const k = s.kindlings.wing.find((x) => x.no === HALE_KINDLING);
  if (!k || k.status === 'recovered' || k.status === 'lost' || k.status === 'taken') return;
  bringHome(s, k, { outcome: 'success', medic: true }, now, events);
  stock(s, kindlingLoot(k, 'success')); // the story recovery brings the hull, the box's Data and the load home too
}

/** The Kindling that is Located on a hex: a recovery's target. */
export function recoveryTarget(
  s: Pick<ColonyState, 'kindlings' | 'campaign'>,
  hex: string,
): Kindling | undefined {
  const k = kindlingAtHex(s, hex);
  if (!k || k.status !== 'located') return undefined;
  // K-03 is chapter 2's story recovery until it is won: Hale's crew come home with the story's pod, not by an ordinary mission.
  if (k.story === 'hale' && !s.campaign.won.includes('pod')) return undefined;
  return k;
}

// ---- taken crews ---------------------------------------------------------------------------------------------------

/** Has the Aegis site holding a taken crew been cleared (its feature is gone from the board)? */
function siteCleared(s: Pick<ColonyState, 'eden'>, k: Kindling): boolean {
  if (k.site === null) return false;
  const at = parseHexKey(k.site);
  if (!at) return false;
  const h = s.eden.hexes.find((x) => x.q === at.q && x.r === at.r);
  return h !== undefined && h.feature === undefined;
}

/**
 * The site holding a taken crew was cleared (a Sabotage of its Foundry or an Assault on its stronghold that ended in a
 * success): every Taken Kindling held at `hex` becomes Recovered, its survivors go back into cold sleep and its
 * officers come aboard Wounded for 12 hours (stasis sickness). Returns the freed Kindlings' ids.
 */
export function freeTakenAt(
  s: ColonyState,
  hex: string,
  now: number,
  events: ColonyEvent[],
  share = 1,
): string[] {
  const freed: string[] = [];
  if (share <= 0) return freed;
  for (const k of s.kindlings.wing) {
    if (k.status !== 'taken' || k.site === null || k.site !== hex) continue;
    // A part of the crew: those who came out go home, the rest stay Taken at the site.
    const partial = share < 1 && Math.round(k.survivors * share) < k.survivors;
    const homeNow = partial ? Math.round(k.survivors * share) : k.survivors;
    const waiting = k.officers.filter((o) => o.alive && o.colonistId === undefined).length;
    k.home += homeNow;
    s.kindlings.asleep += homeNow;
    const ids = officersAboard(
      s,
      k,
      FREED_WOUNDED_MINUTES,
      now,
      partial ? Math.round(waiting * share) : waiting,
    );
    if (ids.length > 0) autoAssignColonists(s, new Set(ids));
    if (partial) k.survivors -= homeNow;
    else {
      k.status = 'recovered';
      delete k.quiet;
      k.doneAt = now;
    }
    freed.push(k.id);
    events.push({ type: 'kindling_freed', minute: now, kindlingId: k.id, survivors: homeNow });
  }
  return freed;
}

// ---- escape pods -----------------------------------------------------------------------------------------------------

/** A named specialist of a pod cluster joins awake: a Medic, an Engineer, or a Marine with a class (not yet on the roster). */
function specialistAboard(s: ColonyState, c: PodCluster): string | null {
  if (!c.specialist) return null;
  const soldier: SoldierRecord = {
    classId: c.specialist.kind,
    rank: 'private',
    xp: 100,
    kills: 0,
    weaponMark: 1,
    armorMark: 1,
    active: false,
    missionId: null,
    woundedUntil: 0,
  };
  return colonistOf(s, c.specialist.person, { soldier }, 0, s.minute).id;
}

/**
 * Bring these found clusters home: their people go back into cold sleep (the named specialist joins awake), and a
 * cluster's small load (half a wreck's) comes to the stores by the grade's `share` (1 for a free pickup). Pods follow
 * the same fairness as wrecks: nobody in a pod dies waiting. Returns whether anything came home.
 */
export function bringPodsHome(
  s: ColonyState,
  clusters: readonly PodCluster[],
  share: number,
  now: number,
  events: ColonyEvent[],
): boolean {
  const home = clusters.filter((c) => !c.home);
  if (home.length === 0) return false;
  const named: string[] = [];
  let people = 0;
  for (const c of home) {
    c.home = true;
    c.found = true;
    const id = specialistAboard(s, c);
    if (id !== null) named.push(id);
    people += c.people;
    s.kindlings.asleep += c.people - (id !== null ? 1 : 0);
    if (c.load !== null && c.load !== 'survey' && share > 0) {
      const goods: Loot = {};
      for (const [id2, amount] of Object.entries(POD_LOAD_REWARD[c.load]) as [StockId, number][]) {
        goods[id2] = Math.floor(amount * share);
      }
      stock(s, goods);
    }
  }
  if (named.length > 0) autoAssignColonists(s, new Set(named));
  events.push({
    type: 'pods_home',
    minute: now,
    clusterIds: home.map((c) => c.id),
    people,
    named,
  });
  return true;
}

/** Every found cluster, home or not. */
const podsOf = (s: ColonyState): PodCluster[] => [
  ...s.kindlings.emberPods,
  ...s.kindlings.wing.flatMap((k) => k.pods),
];

/** Found clusters not yet home, on a hex. */
export function podsAt(s: ColonyState, hex: string): PodCluster[] {
  return podsOf(s).filter((c) => c.found && !c.home && c.hex === hex);
}

/**
 * Any squad that finishes a mission on or next to a found cluster picks it up for free (bible: "Brought home on the
 * way"). `share` is the share of each cluster's small load it brings (1 for a squad on some other errand, the
 * mission's own grade for a pod pickup). Returns whether any came home.
 */
export function pickUpNear(
  s: ColonyState,
  hex: string,
  now: number,
  events: ColonyEvent[],
  share = 1,
): boolean {
  const at = parseHexKey(hex);
  if (!at || s.kindlings.wing.length === 0) return false;
  const near = podsOf(s).filter((c) => {
    const there = c.hex === null ? null : parseHexKey(c.hex);
    return c.found && !c.home && there !== null && hexDistance(at, there) <= PICKUP_REACH;
  });
  return bringPodsHome(s, near, share, now, events);
}

/** A pod pickup mission has come home: every found cluster on its hex, by the grade's share of their loads. */
export function applyPickup(
  s: ColonyState,
  m: Mission,
  outcome: MissionOutcome,
  now: number,
  events: ColonyEvent[],
): void {
  if (outcome === 'failure') return;
  bringPodsHome(s, podsAt(s, m.hex), loadShare(outcome), now, events);
}
