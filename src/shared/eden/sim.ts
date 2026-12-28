/**
 * One minute of Eden (step 7 of the colony simulation, after cryo): settlements crew their improvements, make and eat,
 * improvements progress and add to held land, and the shuttle flies at every multiple of `SHUTTLE_PERIOD_MINUTES`. Deterministic and
 * identical whether it is called minute by minute or inside one long jump. With no settlement it does nothing.
 */
import {
  EDEN_RATIONS_PER_COLONIST_HOUR,
  IMPROVE_FAST_SKILL,
  IMPROVE_FAST_SPEED,
  STOCKPILE_CAP,
  SECOND_SHUTTLE_OFFSET,
  SHUTTLE_PERIOD_MINUTES,
} from '../../data/eden/balance';
import { STEP_MINUTES, TURRET_SALVAGE } from '../../data/colony/balance';
import { autoAssignColonists } from '../colony/autoassign';
import type {
  ColonyEvent,
  ColonyState,
  EdenState,
  ResourceId,
  Settlement,
  ShuttleHull,
} from '../colony/types';
import {
  crewedHexes,
  farmsFirst,
  heldKeys,
  nearestSettlement,
  revealAll,
  settlementPops,
  settlementYield,
} from './rules';
import { rebuildWouldStrand } from './income';
import type { HexIndex, Yield } from './rules';
import { hexKey } from './hex';
import { linkedGroups } from './roads';
import { runSeed } from './shuttle';
import type { ShuttleNo } from './shuttle';
import { nextRunOf, nextRunOfSecond } from './generate';
import { planShuttleRun, rollRunDetail } from './shuttle';
import { SHUTTLE_RUN_MINUTES } from '../../data/signal/balance';
import { ensureSignal, signalOn } from '../signal/state';
import { isHereNow } from '../aegis/online';
import { rationsMult } from '../research/effects';
import { addSalvage, stepSalvage } from '../research/salvage';
import { shuttlePeriod, shuttlePilot } from '../kindlings/pilots';
import { returnGear } from '../soldiers/gear';
import { hitEscort } from '../hangar/step';
import { recordFallen } from '../vault/fallen';
import { Rng, seedFromString } from '../rng';
import { COVERING_FIRE_MINUTES } from '../../data/vault/balance';
import {
  REBUILD_ALLOYS,
  SALVAGE_REBUILD_ALLOYS,
  SALVAGE_REBUILD_MINUTES,
  REBUILD_MINUTES,
  REPAIR_MINUTES,
  RUN_ORDERS,
  SHOT_DOWN_DEATH_PERCENT,
  INJURY_MINUTES,
} from '../../data/eden/shuttle';

const HOUR = 60;

function progressJob(
  s: ColonyState,
  index: HexIndex,
  settlement: Settlement,
  now: number,
  events: ColonyEvent[],
): boolean {
  const job = settlement.job;
  if (!job) return false;
  const fast = s.colonists.some(
    (c) => c.settlementId === settlement.id && c.skills.engineering >= IMPROVE_FAST_SKILL,
  );
  job.remaining -= (fast ? IMPROVE_FAST_SPEED : 1) * STEP_MINUTES;
  if (job.remaining > 0) return false;
  const hex = index.get(job.hex);
  if (hex) {
    if (job.improvement === 'road' && hex.improvement !== undefined) hex.road = true;
    else hex.improvement = job.improvement;
    // The new hex joins the nearest settlement's land (ties to the older), unless somebody already holds it.
    if (!heldKeys(s.eden).has(job.hex)) {
      const home = nearestSettlement(s.eden, hex.q, hex.r) ?? settlement;
      home.held.push(job.hex);
    }
  }
  delete settlement.job;
  events.push({
    type: 'improve_done',
    minute: now,
    settlementId: settlement.id,
    hex: job.hex,
    improvement: job.improvement,
  });
  return true; // new held land (or a Sensor Mast) reveals more of the map
}

/** Hurt passengers are off the crew lists until they recover. */
function injure(c: ColonyState['colonists'][number], now: number): void {
  c.injuredUntil = now + INJURY_MINUTES;
  c.roomId = null;
}

/** A shuttle's own record: the first is the shuttle state itself, the second its `second`. */
const hullOf = (s: ColonyState, which: ShuttleNo): ShuttleHull | undefined =>
  which === 1 ? s.eden.shuttle : s.eden.shuttle.second;

/**
 * A shuttle run at `now`: the interception roll, then colonists up, colonists down, then the stockpiles (see the
 * spec's order). Evaded or clear runs arrive on time; Damaged loses part of the cargo and the next run is late;
 * Shot down loses the cargo and the shuttle and hurts everyone aboard (online, each also has a 10% chance to die).
 */
function flyShuttle(s: ColonyState, now: number, events: ColonyEvent[], which: ShuttleNo): boolean {
  const eden = s.eden;
  const shuttle = eden.shuttle;
  const hull = hullOf(s, which);
  if (!hull || hull.destroyed || now < hull.readyAt) return false; // no shuttle to fly: the run is skipped
  const second = which === 2 ? { shuttle: 2 as const } : {};

  // A run is heard for the hour after it flies (M4d, Act II).
  if (signalOn(s)) {
    const g = ensureSignal(s, now);
    if (g) g.runUntil = now + SHUTTLE_RUN_MINUTES;
  }
  const plan = planShuttleRun(s, which, now);
  // A repair a speed-up shortened keeps the dice of the minute the run was due (M4i): paying never rerolls.
  const dice = hull.rollAt ?? now;
  delete hull.rollAt;
  const roll = rollRunDetail(s, now, plan.up.length + plan.down.length > 0, which, dice);
  delete hull.rollThreat; // read by the roll, then spent
  // The order is paid at takeoff and applies to this run only (one flown offline was Standard and cost nothing).
  const order = roll.odds.order;
  s.resources.alloys -= RUN_ORDERS[order].cost;
  if (order === 'covering') {
    // Covering fire: the Point Defense rooms stop nothing for the next 30 minutes.
    s.vault.coveringUntil = now + COVERING_FIRE_MINUTES;
    events.push({ type: 'covering_fire', minute: now, until: s.vault.coveringUntil });
  }
  shuttle.order = 'standard';
  shuttle.chaffNext = order === 'chaff';

  const outcome = roll.outcome;
  const shotDown = outcome === 'shot_down';
  // The first shuttle's escort takes its share of a hit (K8).
  if (which === 1 && (shotDown || outcome === 'damaged')) hitEscort(s, shotDown, now, events);
  const lostShare = shotDown ? 1 : roll.cargoLost;
  const byId = new Map(s.colonists.map((c) => [c.id, c]));
  const injured: string[] = [];
  const dead = new Set<string>();

  // Everyone aboard a shot-down shuttle is hurt; online, each also draws a 10% chance to die. Offline: injury only.
  if (shotDown) {
    const rng = new Rng(seedFromString(`${runSeed(s.seed, dice, which)}:crew`));
    // Only a player who is really here (an action or heartbeat in the last 5 minutes) can lose someone.
    const online = isHereNow(s.aegis, now);
    // The pilot at the stick is aboard too (last, so the draws of everyone before them are as they were).
    const pilot = which === 1 ? shuttlePilot(s, now)?.id : undefined;
    const aboard = [...plan.up, ...plan.down];
    if (pilot !== undefined && !aboard.includes(pilot)) aboard.push(pilot); // never drawn twice
    for (const id of aboard) {
      const death = rng.next() * 100 < SHOT_DOWN_DEATH_PERCENT;
      if (online && death) dead.add(id);
      else injured.push(id);
    }
  }

  for (const id of plan.up) {
    const c = byId.get(id)!;
    c.settlementId = null;
    c.roomId = null;
  }
  shuttle.up = [];
  for (const id of plan.dead) delete shuttle.bound[id]; // cannot happen through actions; never leave a dead entry
  if (shotDown) {
    // The people who were going down never leave the bay: back aboard, hurt, off the manifest.
    for (const id of plan.down) delete shuttle.bound[id];
    shuttle.down = plan.stay;
  } else {
    for (const id of plan.down) {
      const c = byId.get(id)!;
      c.settlementId = shuttle.bound[id]!;
      c.roomId = null;
      delete shuttle.bound[id];
    }
    shuttle.down = plan.stay;
  }
  for (const id of injured) injure(byId.get(id)!, now);
  if (dead.size > 0) {
    // A shuttle is not a mission: a soldier lost with it returns the gear to the armory.
    for (const c of s.colonists) if (dead.has(c.id) && c.soldier) returnGear(s, c.soldier);
    for (const c of s.colonists) if (dead.has(c.id)) recordFallen(s, c, 'shuttle', now);
    s.colonists = s.colonists.filter((c) => !dead.has(c.id));
    if (shuttle.pilot != null && dead.has(shuttle.pilot)) shuttle.pilot = null; // lost with the shuttle
  }

  // Back aboard: seat the returning colonists at free ship workstations (deterministic, no rng).
  const seated = plan.up.filter((id) => !dead.has(id));
  if (seated.length > 0) autoAssignColonists(s, new Set(seated));

  // Each settlement keeps a Rations reserve of its own upkeep for a few hours; only the rest is shipped. Cargo the
  // drones destroy still leaves the stockpile.
  const delivered = { rations: 0, alloys: 0, data: 0, cryo: 0 } as Record<ResourceId, number>;
  for (const take of plan.takes) {
    const kept = Math.floor(take.amount * (1 - lostShare));
    s.resources[take.resource] += kept;
    delivered[take.resource] += kept;
    // Drawn from the group as a whole, and what stays is shared out evenly: a road cut this minute leaves no
    // settlement emptied (the fractional rest, and any excess over the cap, stays).
    const stocks = take.from.map((id) => eden.settlements.find((x) => x.id === id)!.stockpile);
    const total = stocks.reduce((n, x) => n + x[take.resource], 0);
    for (const stock of stocks)
      stock[take.resource] = Math.max(0, total - take.amount) / stocks.length;
  }
  const up = plan.up.filter((id) => !dead.has(id));
  const down = shotDown ? [] : plan.down;
  events.push({
    type: 'shuttle_run',
    minute: now,
    ...second,
    delivered,
    down,
    up,
    ...(outcome !== 'clear' ? { outcome } : {}),
  });
  if (outcome !== 'clear') {
    events.push({
      type: 'shuttle_intercepted',
      minute: now,
      ...second,
      outcome,
      chance: roll.odds.chance,
      cargoLost: lostShare,
      injured: injured.filter((id) => !dead.has(id)),
      dead: [...dead],
    });
  }
  // The Tail turret (M4a) brings a drone down on every run the Aegis intercepts: 5 Precursor salvage.
  if (outcome !== 'clear' && shuttle.upgrades.includes('tail_turret')) {
    addSalvage(s, TURRET_SALVAGE, events, { source: 'turret', minute: now });
  }
  if (outcome === 'damaged') {
    const late =
      which === 1
        ? nextRunOf({ flyAt: null, readyAt: hull.readyAt }, now, shuttlePeriod(s))
        : nextRunOfSecond({ flyAt: null, readyAt: hull.readyAt }, now);
    hull.flyAt = late + REPAIR_MINUTES;
  } else if (shotDown) {
    hull.destroyed = true;
    events.push({ type: 'shuttle_grounded', minute: now, ...second });
  }
  return up.length > 0 || down.length > 0 || dead.size > 0;
}

/**
 * One minute of a shared stockpile: what its settlements make goes in (capped at 600 per settlement), they eat from
 * it, and what is left is shared out evenly, so a broken road leaves each with its part. All are Hungry together.
 */
function feed(
  group: readonly { settlement: Settlement; pop: number; y: Yield }[],
  now: number,
  events: ColonyEvent[],
): void {
  const cap = STOCKPILE_CAP * group.length;
  const pool = (r: 'rations' | 'alloys' | 'data'): number => {
    let held = 0;
    for (const m of group) held += m.settlement.stockpile[r];
    let made = 0;
    for (const m of group) made += m.y[r];
    return Math.min(cap, held + (made * STEP_MINUTES) / HOUR);
  };
  let rations = pool('rations');
  const alloys = pool('alloys');
  const data = pool('data');
  let people = 0;
  for (const m of group) people += m.pop;
  const need = (people * EDEN_RATIONS_PER_COLONIST_HOUR * STEP_MINUTES) / HOUR;
  const short = rations < need;
  rations = short ? 0 : rations - need;
  for (const { settlement, pop } of group) {
    const stock = settlement.stockpile;
    stock.rations = rations / group.length;
    stock.alloys = alloys / group.length;
    stock.data = data / group.length;
    const hungry = short && pop > 0;
    if (hungry !== settlement.hungry) {
      settlement.hungry = hungry;
      events.push({
        type: hungry ? 'eden_hungry' : 'eden_fed',
        minute: now,
        settlementId: settlement.id,
      });
    }
  }
}

/** Ash Restoration (M4f): one minute off every hex being restored; at the end the ash is grassland. */
function stepRestoration(eden: EdenState, now: number, events: ColonyEvent[]): void {
  for (const h of eden.hexes) {
    if (h.restoring === undefined) continue;
    h.restoring -= STEP_MINUTES;
    if (h.restoring > 0) continue;
    delete h.restoring;
    h.terrain = 'flats';
    h.restored = true;
    events.push({ type: 'hex_restored', minute: now, hex: hexKey(h.q, h.r) });
  }
}

/**
 * Colonists whose injury ends this minute are seated at a free ship workstation again (an injured colonist is taken
 * off the crew lists, and nothing else would put them back). Returns true when anyone was seated.
 */
function reseatHealed(s: ColonyState, now: number): boolean {
  const back = new Set(
    s.colonists
      .filter(
        (c) =>
          c.injuredUntil !== undefined &&
          c.injuredUntil <= now &&
          c.injuredUntil > now - STEP_MINUTES &&
          c.roomId === null,
      )
      .map((c) => c.id),
  );
  if (back.size === 0) return false;
  autoAssignColonists(s, back);
  return true;
}

/**
 * Rebuild a shot-down shuttle (the Rebuild action on the Shuttle Bay): the Alloys are paid now and it can fly again
 * after `REBUILD_MINUTES`. Nothing is ever spent on the player's behalf, offline or not.
 */
export function rebuildShuttle(
  s: ColonyState,
  now: number,
  events: ColonyEvent[],
  salvage = false,
): 'ok' | 'not_grounded' | 'poor' | 'not_salvage' {
  // The first shuttle first: it is the one the pilot flies.
  const which: ShuttleNo = s.eden.shuttle.destroyed ? 1 : 2;
  const hull = hullOf(s, which);
  if (!hull?.destroyed) return 'not_grounded';
  const cost = salvage ? SALVAGE_REBUILD_ALLOYS : REBUILD_ALLOYS;
  // The salvage rebuild is for a ship that cannot pay the full price, or that paying it would strand.
  if (salvage && s.resources.alloys >= REBUILD_ALLOYS && !rebuildWouldStrand(s)) {
    return 'not_salvage';
  }
  if (s.resources.alloys < cost) return 'poor';
  s.resources.alloys -= cost;
  hull.destroyed = false;
  hull.readyAt = now + (salvage ? SALVAGE_REBUILD_MINUTES : REBUILD_MINUTES);
  events.push({
    type: 'shuttle_rebuilt',
    minute: now,
    readyAt: hull.readyAt,
    ...(which === 2 ? { shuttle: 2 as const } : {}),
  });
  return 'ok';
}

/** Does this shuttle fly at `now`: on its schedule, or at the late minute a damaged one set. */
function due(hull: ShuttleHull, scheduled: boolean, now: number): boolean {
  if (hull.flyAt === null) return scheduled;
  if (now < hull.flyAt) return false;
  hull.flyAt = null;
  return true;
}

/**
 * Run Eden's step for the minute `now` on the (already cloned) state. Returns true when the number of
 * colonists aboard the ship changed, so the caller can refresh anything derived from it.
 */
export function stepEden(
  s: ColonyState,
  now: number,
  events: ColonyEvent[],
  index: HexIndex,
): boolean {
  const eden = s.eden;
  const healed = reseatHealed(s, now);
  if (eden.settlements.length === 0) return healed;
  stepRestoration(eden, now, events);
  const pops = settlementPops(s.colonists);
  let reveal = false;
  const hourly = now % HOUR === 0;
  const allCrewed = new Set<string>(); // the crewed hexes of every settlement, for the hourly salvage rolls
  const rations = rationsMult(s);

  // Settlements joined by road share one stockpile (M4f); a settlement on its own is a group of one.
  for (const group of linkedGroups(eden, index)) {
    // Crews: each settlement's colonists fill its improvements in priority order (Farms first while Rations are
    // short). Production into the stockpile, then the settlements eat from it. A settlement with nobody in it
    // makes nothing, not even its centre (it still holds its land).
    const made = group.map((settlement) => {
      const pop = pops.get(settlement.id) ?? 0;
      const crewed = crewedHexes(index, settlement, pop, farmsFirst(s, settlement));
      if (hourly) for (const k of crewed) allCrewed.add(k);
      return { settlement, pop, y: settlementYield(index, settlement, pop, crewed, rations) };
    });
    feed(made, now, events);
    for (const { settlement } of made) {
      if (progressJob(s, index, settlement, now, events)) reveal = true;
    }
  }
  if (reveal) revealAll(eden, index);
  if (hourly) stepSalvage(s, now, events, allCrewed);

  // A damaged shuttle's next run flies late (at `flyAt`) instead of at the regular minute.
  const shuttle = eden.shuttle;
  let moved = false;
  if (due(shuttle, now % shuttlePeriod(s) === 0, now)) moved = flyShuttle(s, now, events, 1);
  const second = shuttle.second;
  if (second && due(second, (now - SECOND_SHUTTLE_OFFSET) % SHUTTLE_PERIOD_MINUTES === 0, now)) {
    moved = flyShuttle(s, now, events, 2) || moved;
  }
  return moved || healed;
}
