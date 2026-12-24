/**
 * The Long Convoy (M4g): eight settlers and an escort squad cross the basin to found the third settlement. The road
 * is counted in online minutes, like Hold the Landfall; its ambushes are story attacks answered like counterattacks,
 * launched only while the player is here. A lost ambush sends the column back a waypoint and injures the settlers:
 * nobody dies, and the column waits while the player is away. Pure and deterministic.
 */
import {
  CONVOY_AMBUSH_TIER,
  CONVOY_DISTANCE,
  CONVOY_INJURY_MINUTES,
  CONVOY_ROUTES,
  CONVOY_SETTLERS,
  CONVOY_SETTLER_GARRISON,
  CONVOY_SUPPLIES,
  CONVOY_TIME_FACTOR,
} from '../../data/campaign/actTwo';
import { TERRAIN_TRAVEL_MINUTES } from '../../data/missions/balance';
import { MAX_SQUAD, MIN_SQUAD, RANK_LEVEL } from '../../data/missions/balance';
import { LEADER_RANK_LEVEL } from '../../data/soldiers/balance';
import { attackPods, attackUnits, warningMinutes } from '../aegis/counterattack';
import { isHereNow, isOnline } from '../aegis/online';
import { tierCap } from '../aegis/footprint';
import { autoAssignColonists } from '../colony/autoassign';
import { isAboard } from '../colony/colonists';
import type {
  Attack,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
  ConvoyRoute,
  ConvoyState,
  EdenHex,
  RegionId,
} from '../colony/types';
import { settle, settleable } from '../eden/actions';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../eden/hex';
import type { Axial } from '../eden/hex';
import { aegisZoneKeys, edenIndex, ownerOf, revealAll } from '../eden/rules';
import type { HexIndex } from '../eden/rules';
import { teamStrength } from '../ground/cinders';
import { groundRoute, hexTravelMinutes } from '../missions/travel';
import { seedFromString } from '../rng';
import { addSpike } from '../signal/spikes';
import { sweeping } from '../signal/sweeps';
import { notReady } from '../soldiers/readiness';
import { story } from './chapterStart';
import { addFlag, hasFlag } from './state';
import { moveTrust } from './trust';

/** An empty column waiting for the player to send it. */
export const newConvoy = (): ConvoyState => ({
  status: 'ready',
  route: null,
  path: [],
  costs: [],
  total: 0,
  progress: 0,
  ambushAt: [],
  passed: 0,
  attackId: null,
  soldierIds: [],
  settlerIds: [],
});

/** Where the column starts: the Landfall Base, or the landing hex with no settlement standing. */
const originOf = (s: ColonyState): { q: number; r: number } =>
  s.eden.settlements[0] ?? parseHexKey(s.eden.landing) ?? { q: 0, r: 0 };

const REGION_ORDER: readonly RegionId[] = ['silverrun_basin', 'glass_flats', 'ashfall_canyon'];

/**
 * The column's destination: open basin ground about `CONVOY_DISTANCE` hexes out (the Glass Flats or Ashfall if the
 * basin has none). With no room for another settlement, the settlers join the one farthest from the start.
 */
export function convoyDestination(s: ColonyState): { q: number; r: number; found: boolean } {
  const from = originOf(s);
  const off = (h: { q: number; r: number }) => Math.abs(hexDistance(h, from) - CONVOY_DISTANCE);
  for (const region of REGION_ORDER) {
    const best = s.eden.hexes
      .filter((h: EdenHex) => h.region === region && settleable(s, h))
      .sort((a, b) => off(a) - off(b) || a.q - b.q || a.r - b.r)[0];
    if (best) return { q: best.q, r: best.r, found: true };
  }
  const far = [...s.eden.settlements].sort(
    (a, b) => hexDistance(b, from) - hexDistance(a, from),
  )[0];
  return far ? { q: far.q, r: far.r, found: false } : { ...from, found: false };
}

export interface ConvoyPlan {
  path: string[];
  costs: number[];
  total: number;
  ambushAt: number[];
}

type Way = Axial[];

/**
 * The cheapest way over the board's hexes by a cost compared part by part (ties to the hex found first), or null when
 * the board has none.
 */
function cheapestWay(
  index: HexIndex,
  from: Axial,
  to: Axial,
  cost: (h: EdenHex, key: string) => number[],
): Way | null {
  interface Node {
    at: Axial;
    total: number[] | null;
    prev: Node | null;
    done: boolean;
  }
  const less = (a: number[], b: number[]): boolean => {
    const i = a.findIndex((n, j) => n !== b[j]);
    return i >= 0 && a[i]! < b[i]!;
  };
  const goal = hexKey(to.q, to.r);
  const nodes = new Map<string, Node>([
    [hexKey(from.q, from.r), { at: from, total: null, prev: null, done: false }],
  ]);
  for (;;) {
    let next: Node | undefined;
    for (const n of nodes.values()) {
      if (!n.done && (!next || less(n.total ?? [], next.total ?? []))) next = n;
    }
    if (!next) return null;
    if (hexKey(next.at.q, next.at.r) === goal) break;
    next.done = true;
    for (const at of neighbours(next.at)) {
      const key = hexKey(at.q, at.r);
      const h = index.get(key);
      if (!h) continue;
      const step = cost(h, key);
      const total = step.map((n, i) => n + (next!.total?.[i] ?? 0));
      const seen = nodes.get(key);
      if (!seen) nodes.set(key, { at, total, prev: next, done: false });
      else if (!seen.done && seen.total && less(total, seen.total))
        Object.assign(seen, { total, prev: next });
    }
  }
  const path: Way = [];
  for (let n: Node | null = nodes.get(goal)!; n; n = n.prev) path.unshift(n.at);
  return path;
}

/**
 * The road a route takes. Both keep to revealed hexes outside Aegis zones, crossing others only when there is no way
 * round. The highway is the quickest such way; the river road leaves the highway's hexes where the board allows and
 * follows the water. The time on the road is the quickest way's, at twice each hex's travel time and the route's
 * pace, so the river road is half again as long and the highway 30% quicker whatever ground each one crosses.
 */
export function planConvoy(s: ColonyState, route: ConvoyRoute): ConvoyPlan {
  const def = CONVOY_ROUTES[route];
  const from = originOf(s);
  const to = convoyDestination(s);
  const index = edenIndex(s.eden);
  const zone = aegisZoneKeys(s.eden.hexes);
  const goal = hexKey(to.q, to.r);
  const unsafe = (h: EdenHex, key: string): number =>
    key !== goal && (!h.revealed || zone.has(key)) ? 1 : 0;
  const highway =
    cheapestWay(index, from, to, (h, key) => [unsafe(h, key), hexTravelMinutes(h), 1]) ??
    groundRoute(index, from, to).path;
  let way = highway;
  if (route === 'river') {
    const taken = new Set(highway.map((h) => hexKey(h.q, h.r)));
    way =
      cheapestWay(index, from, to, (h, key) => [
        unsafe(h, key),
        key !== goal && taken.has(key) ? 1 : 0,
        hexTravelMinutes(h) * (h.river ? 1 : 2),
        1,
      ]) ?? highway;
  }
  const walk = (path: Way): number[] =>
    path.slice(1).map((at) => {
      const h = index.get(hexKey(at.q, at.r));
      return h ? hexTravelMinutes(h) : TERRAIN_TRAVEL_MINUTES.flats;
    });
  const sum = (ns: number[]): number => ns.reduce((n, c) => n + c, 0);
  const total = Math.max(
    def.ambushes + 1,
    Math.ceil(sum(walk(highway)) * CONVOY_TIME_FACTOR * def.time),
  );
  // Each hex of this way takes its share of that time.
  const raw = walk(way);
  const whole = sum(raw) || 1;
  let done = 0;
  let spent = 0;
  const costs = raw.map((c) => {
    done += c;
    const upTo = Math.round((total * done) / whole);
    const share = upTo - spent;
    spent = upTo;
    return share;
  });
  const ambushAt = Array.from({ length: def.ambushes }, (_, i) =>
    Math.floor((total * (i + 1)) / (def.ambushes + 1)),
  );
  return { path: way.map((h) => hexKey(h.q, h.r)), costs, total, ambushAt };
}

/** The hex the column is on. */
export function convoyHex(v: Pick<ConvoyState, 'path' | 'costs' | 'progress'>): string {
  let left = v.progress;
  let i = 0;
  while (i < v.costs.length && left >= v.costs[i]!) left -= v.costs[i++]!;
  return v.path[i] ?? v.path[v.path.length - 1] ?? '0,0';
}

/** Settlers who can set out: idle crew first, then the working ones; never soldiers, builders or the pilot. */
export function settlerPool(s: ColonyState): Colonist[] {
  return s.colonists
    .filter(
      (c) =>
        isAboard(s, c) &&
        !c.soldier?.active &&
        !c.building &&
        !c.locked &&
        (c.injuredUntil ?? 0) <= s.minute &&
        s.eden.shuttle.pilot !== c.id &&
        !s.vault.responders.some((r) => r.id === c.id),
    )
    .sort(
      (a, b) =>
        Number(a.roomId !== null) - Number(b.roomId !== null) ||
        a.id.length - b.id.length ||
        (a.id < b.id ? -1 : 1),
    );
}

/** Why these soldiers cannot escort the column, or null. */
export function escortRefusal(s: ColonyState, ids: unknown): ColonyErrorKey | null {
  if (!Array.isArray(ids) || ids.length < MIN_SQUAD || ids.length > MAX_SQUAD) {
    return 'colony.error.mission_bad_squad';
  }
  if (new Set(ids).size !== ids.length) return 'colony.error.mission_bad_squad';
  const squad: Colonist[] = [];
  for (const id of ids) {
    const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
    if (!c) return 'colony.error.unknown_colonist';
    if (!c.soldier?.active) return 'colony.error.soldier_not_enlisted';
    if (!isAboard(s, c)) return 'colony.error.mission_busy';
    const why = notReady(c.soldier, s.minute);
    if (why) return why;
    squad.push(c);
  }
  const leads = (c: Colonist) => RANK_LEVEL[c.soldier!.rank] >= LEADER_RANK_LEVEL;
  // The leader rule, waived when nobody on the roster could lead (the story never locks).
  if (!squad.some(leads) && s.colonists.some((c) => c.soldier?.active === true && leads(c))) {
    return 'colony.error.mission_no_leader';
  }
  return null;
}

export function startConvoy(
  s: ColonyState,
  route: ConvoyRoute,
  soldierIds: string[],
  events: ColonyEvent[],
): ColonyErrorKey | null {
  const c = s.campaign;
  const v = c.act2?.convoy;
  if (c.phase !== 'convoy' || !v || v.status !== 'ready') return 'colony.error.convoy_not_ready';
  if (route !== 'river' && route !== 'highway') return 'colony.error.convoy_bad_route';
  const why = escortRefusal(s, soldierIds);
  if (why) return why;
  const settlers = settlerPool(s).slice(0, CONVOY_SETTLERS);
  if (settlers.length < CONVOY_SETTLERS) return 'colony.error.convoy_away';
  const plan = planConvoy(s, route);
  Object.assign(v, {
    ...newConvoy(),
    ...plan,
    status: 'moving',
    route,
    soldierIds: [...soldierIds],
    settlerIds: settlers.map((x) => x.id),
  });
  for (const x of settlers) {
    x.convoy = true;
    x.roomId = null;
    x.locked = false;
  }
  for (const id of soldierIds) {
    const x = s.colonists.find((y) => y.id === id)!;
    x.roomId = null;
    x.soldier!.missionId = 'convoy';
    delete x.soldier!.training;
  }
  const def = CONVOY_ROUTES[route];
  // The road's card says what it costs: exactly that, sweep or no sweep (as the wreck's does).
  if (def.spike > 0) {
    addSpike(s, 'convoy', def.spike, s.minute, events, 'silverrun_basin', { flat: true });
  }
  // Trust moves with the first choice of road only, so turning back and setting out again earns nothing.
  if (!hasFlag(c, 'convoy_route_chosen')) {
    addFlag(c, 'convoy_route_chosen');
    moveTrust(s, def.trust.who, def.trust.points * 5, 'story', s.minute, events);
  }
  c.choices.route = route;
  story(events, s.minute, 'convoy_started', route);
  return null;
}

/** Everyone on the road goes free again (arrived or turned back). */
function release(s: ColonyState, v: ConvoyState, settlementId: string | null): void {
  const back = new Set<string>();
  for (const c of s.colonists) {
    if (v.settlerIds.includes(c.id) && c.convoy) {
      delete c.convoy;
      c.roomId = null;
      c.locked = false;
      back.add(c.id);
      if (settlementId !== null) c.settlementId = settlementId;
    }
    if (v.soldierIds.includes(c.id) && c.soldier?.missionId === 'convoy') {
      c.soldier.missionId = null;
      back.add(c.id);
    }
  }
  autoAssignColonists(s, back);
}

/** Turn the column round: everyone comes home, and it can set out again. */
export function abortConvoy(s: ColonyState, events: ColonyEvent[]): ColonyErrorKey | null {
  const v = s.campaign.act2?.convoy;
  if (s.campaign.phase !== 'convoy' || !v || v.status !== 'moving') {
    return 'colony.error.convoy_not_moving';
  }
  if (v.attackId !== null) return 'colony.error.convoy_under_attack';
  release(s, v, null);
  Object.assign(v, newConvoy());
  story(events, s.minute, 'convoy_turned_back');
  return null;
}

/** The escort who can still fight. */
const escort = (s: ColonyState, v: ConvoyState): Colonist[] =>
  v.soldierIds.flatMap((id) => {
    const c = s.colonists.find((x) => x.id === id);
    return c?.soldier?.active && c.soldier.missionId === 'convoy' ? [c] : [];
  });

/** An ambush on the column: a story attack on the hex it stands on, answered like any counterattack. */
function ambush(s: ColonyState, v: ConvoyState, now: number, events: ColonyEvent[]): void {
  const guards = escort(s, v);
  const hex = convoyHex(v);
  const tier = Math.min(CONVOY_AMBUSH_TIER, tierCap(s));
  const id = `a${s.nextId++}`;
  const ids = guards.map((c) => c.id);
  const attack: Attack = {
    id,
    status: 'warning',
    tier,
    hex,
    dueAt: now,
    landAt: now + warningMinutes(s),
    choice: 'none',
    soldierIds: ids,
    garrison: teamStrength(s, ids, now) + CONVOY_SETTLER_GARRISON * v.settlerIds.length,
    garrisonSize: attackUnits(attackPods(tier)),
    battleSeed: seedFromString(`${s.seed}:${id}`),
    contactAt: null,
    openedAt: null,
    story: 'convoy',
  };
  s.aegis.attacks.push(attack);
  v.attackId = id;
  events.push({
    type: 'counterattack_warning',
    minute: now,
    attackId: id,
    hex,
    tier,
    landAt: attack.landAt,
  });
  story(events, now, 'convoy_ambush', undefined, v.passed + 1);
}

/** The ambush is over: held, the column moves on; lost, it falls back a waypoint and the settlers are hurt. */
export function ambushResolved(
  s: ColonyState,
  held: boolean,
  now: number,
  events: ColonyEvent[],
): void {
  const v = s.campaign.act2?.convoy;
  if (!v || v.status !== 'moving') return;
  v.attackId = null;
  if (held) {
    v.passed++;
    story(events, now, 'convoy_ambush_won', undefined, v.passed);
    return;
  }
  v.progress = v.passed > 0 ? (v.ambushAt[v.passed - 1] as number) : 0;
  for (const c of s.colonists) {
    if (v.settlerIds.includes(c.id)) {
      c.injuredUntil = Math.max(c.injuredUntil ?? 0, now + CONVOY_INJURY_MINUTES);
    }
  }
  story(events, now, 'convoy_lost_ground');
}

/** The column is in: found the settlement (or join one), and the Plough stands in the way of the basin. */
function arrive(s: ColonyState, v: ConvoyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const index = edenIndex(s.eden);
  const end = parseHexKey(v.path[v.path.length - 1] ?? '');
  const hex = end ? index.get(hexKey(end.q, end.r)) : undefined;
  let home: string | null;
  // The ground may have changed while the column walked: take the destination as it stands now.
  const spot = hex && settleable(s, hex) ? hex : undefined;
  const chosen =
    spot ??
    (() => {
      const to = convoyDestination(s);
      return to.found ? index.get(hexKey(to.q, to.r)) : undefined;
    })();
  if (chosen) {
    chosen.revealed = true;
    events.push(...settle(s, index, chosen).events);
    const founded = s.eden.settlements[s.eden.settlements.length - 1]!;
    founded.stockpile.rations = CONVOY_SUPPLIES;
    home = founded.id;
  } else {
    const near =
      (end && ownerOf(s.eden, end.q, end.r)) ?? s.eden.settlements[s.eden.settlements.length - 1];
    home = near?.id ?? null;
  }
  release(s, v, home);
  revealAll(s.eden, index);
  v.status = 'arrived';
  v.attackId = null;
  story(events, now, 'convoy_arrived');
  c.phase = 'plough';
  c.done = [];
  c.chapterStartedAt = now;
  const lair = c.sites.plough;
  const at = lair === undefined ? undefined : index.get(lair);
  if (at) at.revealed = true;
  story(events, now, 'plough_open');
}

/** One minute of the road. Returns true when colonists moved (the arrival). */
export function stepConvoy(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const v = s.campaign.act2?.convoy;
  if (!v || v.status !== 'moving') return false;
  if (v.attackId !== null) {
    if (!s.aegis.attacks.some((a) => a.id === v.attackId)) v.attackId = null;
    return false;
  }
  // With no escort left to guard it, the column turns back.
  if (escort(s, v).length === 0) {
    release(s, v, null);
    Object.assign(v, newConvoy());
    story(events, now, 'convoy_turned_back');
    return true;
  }
  if (!isOnline(s.aegis, now)) return false; // the column waits for the player
  const next = v.ambushAt[v.passed];
  if (next !== undefined && v.progress >= next) {
    if (isHereNow(s.aegis, now) && !sweeping(s, now)) ambush(s, v, now, events);
    return false;
  }
  v.progress = Math.min(next ?? v.total, v.progress + 1);
  if (v.progress >= v.total) {
    arrive(s, v, now, events);
    return true;
  }
  return false;
}
