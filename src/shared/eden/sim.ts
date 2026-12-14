/**
 * One minute of Eden (step 7 of the colony simulation, after cryo): borders grow, settlements make and eat,
 * improvements progress, and the shuttle flies at every multiple of `SHUTTLE_PERIOD_MINUTES`. Deterministic and
 * identical whether it is called minute by minute or inside one long jump. With no settlement it does nothing.
 */
import {
  EDEN_RATIONS_PER_COLONIST_HOUR,
  IMPROVE_FAST_SKILL,
  IMPROVE_FAST_SPEED,
  SHUTTLE_PERIOD_MINUTES,
  SHUTTLE_RESERVE_HOURS,
  STOCKPILE_CAP,
} from '../../data/eden/balance';
import { STEP_MINUTES } from '../../data/colony/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { autoAssignColonists } from '../colony/autoassign';
import { storageCap } from '../colony/core';
import { RESOURCE_IDS } from '../colony/types';
import type { ColonyEvent, ColonyState, ResourceId, Settlement } from '../colony/types';
import {
  borderRadiusFor,
  housingOf,
  isWorkable,
  maxWorked,
  revealAll,
  settlementPops,
  settlementYield,
} from './rules';
import type { HexIndex } from './rules';
import { nextShuttleRun } from './generate';
import { rollRun } from './shuttle';

const SHIPPED: readonly ResourceId[] = RESOURCE_IDS.filter((r) => r !== 'cryo');

/** Drop worked hexes that can no longer be worked, then the newest ones beyond the limit. */
export function trimWorked(
  s: Pick<ColonyState, 'eden'>,
  index: HexIndex,
  settlement: Settlement,
  pop: number,
): void {
  settlement.worked = settlement.worked.filter((key) => isWorkable(s.eden, index, settlement, key));
  const limit = maxWorked(pop);
  if (settlement.worked.length > limit) settlement.worked.length = limit;
}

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
  if (hex) hex.improvement = job.improvement;
  delete settlement.job;
  events.push({
    type: 'improve_done',
    minute: now,
    settlementId: settlement.id,
    hex: job.hex,
    improvement: job.improvement,
  });
  return getImprovementDef(job.improvement).reveals === true;
}

/** The shuttle run at `now`: colonists up, colonists down, then the stockpiles (see the spec's order). */
function flyShuttle(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const eden = s.eden;
  const shuttle = eden.shuttle;
  shuttle.nextRun = nextShuttleRun(now);
  if (rollRun(s, now) !== 'clear') return false;

  const byId = new Map(s.colonists.map((c) => [c.id, c]));
  const up: string[] = [];
  for (const id of shuttle.up) {
    const c = byId.get(id);
    if (c && c.settlementId !== null) {
      c.settlementId = null;
      c.roomId = null;
      up.push(id);
    }
  }
  shuttle.up = [];

  const pops = settlementPops(s.colonists);
  const down: string[] = [];
  const stay: string[] = [];
  for (const id of shuttle.down) {
    const c = byId.get(id);
    const target = eden.settlements.find((x) => x.id === shuttle.bound[id]);
    if (!c || c.settlementId !== null || !target) {
      delete shuttle.bound[id]; // cannot happen through actions; never leave a dead entry
      continue;
    }
    if ((pops.get(target.id) ?? 0) >= housingOf(eden, target)) {
      stay.push(id); // housing is full: waits for the next run
      continue;
    }
    c.settlementId = target.id;
    c.roomId = null;
    pops.set(target.id, (pops.get(target.id) ?? 0) + 1);
    delete shuttle.bound[id];
    down.push(id);
  }
  shuttle.down = stay;

  // Back aboard: seat the returning colonists at free ship workstations (deterministic, no rng).
  if (up.length > 0) autoAssignColonists(s, new Set(up));

  // Each settlement keeps a Rations reserve of its own upkeep for a few hours; only the rest is shipped.
  const livePops = settlementPops(s.colonists);
  const delivered = { rations: 0, alloys: 0, data: 0, cryo: 0 } as Record<ResourceId, number>;
  for (const settlement of eden.settlements) {
    for (const resource of SHIPPED) {
      const reserve =
        resource === 'rations'
          ? (livePops.get(settlement.id) ?? 0) *
            SHUTTLE_RESERVE_HOURS *
            EDEN_RATIONS_PER_COLONIST_HOUR
          : 0;
      const whole = Math.floor(Math.max(0, settlement.stockpile[resource] - reserve));
      const space = Math.max(0, storageCap(s.rooms, resource) - s.resources[resource]);
      const take = Math.min(whole, space);
      if (take < 1) continue;
      s.resources[resource] += take;
      settlement.stockpile[resource] -= take; // the fractional rest (and any excess over the cap) stays
      delivered[resource] += take;
    }
  }
  events.push({ type: 'shuttle_run', minute: now, delivered, down, up });
  return up.length > 0 || down.length > 0;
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
  if (eden.settlements.length === 0) return false;
  const pops = settlementPops(s.colonists);
  let reveal = false;

  for (const settlement of eden.settlements) {
    const pop = pops.get(settlement.id) ?? 0;

    // Border growth (never shrinks).
    const radius = borderRadiusFor(settlement, pop, now);
    if (radius > settlement.radius) {
      settlement.radius = radius;
      reveal = true;
    }
    trimWorked(s, index, settlement, pop);

    // Production into the stockpile, then the settlement eats from it.
    // A settlement with nobody in it makes nothing, not even its centre (it still holds its border).
    const y = pop > 0 ? settlementYield(index, settlement) : { rations: 0, alloys: 0, data: 0 };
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

  return now % SHUTTLE_PERIOD_MINUTES === 0 ? flyShuttle(s, now, events) : false;
}
