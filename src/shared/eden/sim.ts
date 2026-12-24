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
} from '../../data/eden/balance';
import { STEP_MINUTES, TURRET_SALVAGE } from '../../data/colony/balance';
import { autoAssignColonists } from '../colony/autoassign';
import type { ColonyEvent, ColonyState, ResourceId, Settlement } from '../colony/types';
import {
  crewedHexes,
  farmsFirst,
  heldKeys,
  nearestSettlement,
  revealAll,
  settlementPops,
  settlementYield,
} from './rules';
import type { HexIndex } from './rules';
import { nextRunOf } from './generate';
import { planShuttleRun, rollRunDetail } from './shuttle';
import { SHUTTLE_RUN_MINUTES } from '../../data/signal/balance';
import { ensureSignal, signalOn } from '../signal/state';
import { isHereNow } from '../aegis/online';
import { rationsMult } from '../research/effects';
import { addSalvage, stepSalvage } from '../research/salvage';
import { shuttlePeriod, shuttlePilot } from '../kindlings/pilots';
import { returnGear } from '../soldiers/gear';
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
    hex.improvement = job.improvement;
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

/**
 * The shuttle run at `now`: the interception roll, then colonists up, colonists down, then the stockpiles (see the
 * spec's order). Evaded or clear runs arrive on time; Damaged loses part of the cargo and the next run is late;
 * Shot down loses the cargo and the shuttle and hurts everyone aboard (online, each also has a 10% chance to die).
 */
function flyShuttle(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const eden = s.eden;
  const shuttle = eden.shuttle;
  if (shuttle.destroyed || now < shuttle.readyAt) return false; // no shuttle to fly: the run is skipped

  // A run is heard for the hour after it flies (M4d, Act II).
  if (signalOn(s)) {
    const g = ensureSignal(s, now);
    if (g) g.runUntil = now + SHUTTLE_RUN_MINUTES;
  }
  const plan = planShuttleRun(s);
  const roll = rollRunDetail(s, now, plan.up.length + plan.down.length > 0);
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
  const lostShare = shotDown ? 1 : roll.cargoLost;
  const byId = new Map(s.colonists.map((c) => [c.id, c]));
  const injured: string[] = [];
  const dead = new Set<string>();

  // Everyone aboard a shot-down shuttle is hurt; online, each also draws a 10% chance to die. Offline: injury only.
  if (shotDown) {
    const rng = new Rng(seedFromString(`${s.seed}:run:${now}:crew`));
    // Only a player who is really here (an action or heartbeat in the last 5 minutes) can lose someone.
    const online = isHereNow(s.aegis, now);
    // The pilot at the stick is aboard too (last, so the draws of everyone before them are as they were).
    const pilot = shuttlePilot(s, now)?.id;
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
    const settlement = eden.settlements.find((x) => x.id === take.settlementId)!;
    const kept = Math.floor(take.amount * (1 - lostShare));
    s.resources[take.resource] += kept;
    delivered[take.resource] += kept;
    settlement.stockpile[take.resource] -= take.amount; // the fractional rest (and any excess over the cap) stays
  }
  const up = plan.up.filter((id) => !dead.has(id));
  const down = shotDown ? [] : plan.down;
  events.push({
    type: 'shuttle_run',
    minute: now,
    delivered,
    down,
    up,
    ...(outcome !== 'clear' ? { outcome } : {}),
  });
  if (outcome !== 'clear') {
    events.push({
      type: 'shuttle_intercepted',
      minute: now,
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
    shuttle.flyAt =
      nextRunOf({ flyAt: null, readyAt: shuttle.readyAt }, now, shuttlePeriod(s)) + REPAIR_MINUTES;
  } else if (shotDown) {
    shuttle.destroyed = true;
    events.push({ type: 'shuttle_grounded', minute: now });
  }
  return up.length > 0 || down.length > 0 || dead.size > 0;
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
  const shuttle = s.eden.shuttle;
  if (!shuttle.destroyed) return 'not_grounded';
  const cost = salvage ? SALVAGE_REBUILD_ALLOYS : REBUILD_ALLOYS;
  // The salvage rebuild is for a ship that cannot pay the full price.
  if (salvage && s.resources.alloys >= REBUILD_ALLOYS) return 'not_salvage';
  if (s.resources.alloys < cost) return 'poor';
  s.resources.alloys -= cost;
  shuttle.destroyed = false;
  shuttle.readyAt = now + (salvage ? SALVAGE_REBUILD_MINUTES : REBUILD_MINUTES);
  events.push({ type: 'shuttle_rebuilt', minute: now, readyAt: shuttle.readyAt });
  return 'ok';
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
  const pops = settlementPops(s.colonists);
  let reveal = false;
  const hourly = now % HOUR === 0;
  const allCrewed = new Set<string>(); // the crewed hexes of every settlement, for the hourly salvage rolls
  const rations = rationsMult(s);

  for (const settlement of eden.settlements) {
    const pop = pops.get(settlement.id) ?? 0;

    // Crews: the settlement's colonists fill its improvements in priority order (Farms first while Rations are
    // short). Production into the stockpile, then the settlement eats from it. A settlement with nobody in it
    // makes nothing, not even its centre (it still holds its land).
    const crewed = crewedHexes(index, settlement, pop, farmsFirst(s, settlement));
    const y = settlementYield(index, settlement, pop, crewed, rations);
    if (hourly) for (const k of crewed) allCrewed.add(k);
    const stock = settlement.stockpile;
    stock.rations = Math.min(STOCKPILE_CAP, stock.rations + (y.rations * STEP_MINUTES) / HOUR);
    stock.alloys = Math.min(STOCKPILE_CAP, stock.alloys + (y.alloys * STEP_MINUTES) / HOUR);
    stock.data = Math.min(STOCKPILE_CAP, stock.data + (y.data * STEP_MINUTES) / HOUR);
    const need = (pop * EDEN_RATIONS_PER_COLONIST_HOUR * STEP_MINUTES) / HOUR;
    const hungry = stock.rations < need;
    stock.rations = hungry ? 0 : stock.rations - need;
    if (hungry !== settlement.hungry) {
      settlement.hungry = hungry;
      events.push({
        type: hungry ? 'eden_hungry' : 'eden_fed',
        minute: now,
        settlementId: settlement.id,
      });
    }

    if (progressJob(s, index, settlement, now, events)) reveal = true;
  }
  if (reveal) revealAll(eden, index);
  if (hourly) stepSalvage(s, now, events, allCrewed);

  // A damaged shuttle's next run flies late (at `flyAt`) instead of at the regular minute.
  const shuttle = eden.shuttle;
  let fly = now % shuttlePeriod(s) === 0;
  if (shuttle.flyAt !== null) {
    fly = now >= shuttle.flyAt;
    if (fly) shuttle.flyAt = null;
  }
  const moved = fly ? flyShuttle(s, now, events) : false;
  return moved || healed;
}
