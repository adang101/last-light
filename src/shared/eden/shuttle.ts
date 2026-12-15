/** The shuttle hook (bible: "The shuttle run"). Interception is M3d: today every run is clear. */
import { EDEN_RATIONS_PER_COLONIST_HOUR, SHUTTLE_RESERVE_HOURS } from '../../data/eden/balance';
import { storageCap } from '../colony/core';
import { RESOURCE_IDS } from '../colony/types';
import type { ColonyState, ResourceId } from '../colony/types';
import { housingOf } from './rules';

/** How a run went. Only 'clear' exists until M3d adds interception rolls (evaded, damaged, shot down). */
export type RunOutcome = 'clear';

/**
 * Roll one shuttle run. Pure and deterministic: M3d will derive its dice from the seed and the run's minute
 * (never from `state.rngState`, which belongs to the ship). Today the shuttle always gets through.
 */
export function rollRun(state: Readonly<ColonyState>, minute: number): RunOutcome {
  void [state, minute]; // M3d reads the run's minute and the Eden state; today they change nothing
  return 'clear';
}

/** What one clear run will do, worked out without touching the state (the run and the strip's preview share it). */
export interface ShuttlePlan {
  /** Colonists leaving Eden for the ship, in queue order. */
  up: string[];
  /** Colonists landing, in queue order. */
  down: string[];
  /** Colonists whose settlement is full: they stay queued. */
  stay: string[];
  /** Queued colonists that no longer have a valid target or are not aboard: dropped from the queue. */
  dead: string[];
  /** Whole units each settlement sends (amounts under 1 are left out). */
  takes: { settlementId: string; resource: ResourceId; amount: number }[];
  /** The takes added up per resource. */
  delivered: Record<ResourceId, number>;
}

const SHIPPED: readonly ResourceId[] = RESOURCE_IDS.filter((r) => r !== 'cryo');

/**
 * Plan a clear run in the run's own order: colonists up, colonists down (housing permitting), then each
 * settlement ships whole units above its Rations reserve (its upkeep for a few hours, counted on the
 * population after the moves), limited by the room left in the ship's stores. Pure.
 */
export function planShuttleRun(state: Readonly<ColonyState>): ShuttlePlan {
  const eden = state.eden;
  const shuttle = eden.shuttle;
  const home = new Map<string, string | null>(state.colonists.map((c) => [c.id, c.settlementId]));

  const up: string[] = [];
  for (const id of shuttle.up) {
    if (home.get(id) != null) {
      home.set(id, null);
      up.push(id);
    }
  }

  const popsOf = (): Map<string, number> => {
    const pops = new Map<string, number>();
    for (const sid of home.values()) if (sid !== null) pops.set(sid, (pops.get(sid) ?? 0) + 1);
    return pops;
  };
  const pops = popsOf();
  const down: string[] = [];
  const stay: string[] = [];
  const dead: string[] = [];
  for (const id of shuttle.down) {
    const target = eden.settlements.find((x) => x.id === shuttle.bound[id]);
    if (!home.has(id) || home.get(id) !== null || !target) {
      dead.push(id);
      continue;
    }
    if ((pops.get(target.id) ?? 0) >= housingOf(eden, target)) {
      stay.push(id);
      continue;
    }
    home.set(id, target.id);
    pops.set(target.id, (pops.get(target.id) ?? 0) + 1);
    down.push(id);
  }

  const delivered = { rations: 0, alloys: 0, data: 0, cryo: 0 } as Record<ResourceId, number>;
  const takes: ShuttlePlan['takes'] = [];
  for (const settlement of eden.settlements) {
    for (const resource of SHIPPED) {
      const reserve =
        resource === 'rations'
          ? (pops.get(settlement.id) ?? 0) * SHUTTLE_RESERVE_HOURS * EDEN_RATIONS_PER_COLONIST_HOUR
          : 0;
      const whole = Math.floor(Math.max(0, settlement.stockpile[resource] - reserve));
      const space = Math.max(
        0,
        storageCap(state.rooms, resource) - state.resources[resource] - delivered[resource],
      );
      const amount = Math.min(whole, space);
      if (amount < 1) continue;
      takes.push({ settlementId: settlement.id, resource, amount });
      delivered[resource] += amount;
    }
  }
  return { up, down, stay, dead, takes, delivered };
}
