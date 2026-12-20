/**
 * The shuttle run (bible: "The shuttle run"): what a clear run carries, and the interception roll. Every run rolls
 * once against the Aegis's orbital drones; the dice are seeded from the campaign seed and the run's minute (never
 * from `state.rngState`, which belongs to the ship), so a run resolves the same way live, offline or on the server.
 */
import { EDEN_RATIONS_PER_COLONIST_HOUR, SHUTTLE_RESERVE_HOURS } from '../../data/eden/balance';
import {
  DAMAGE_CARGO_MAX,
  DAMAGE_CARGO_MIN,
  INTERCEPT_BASE,
  INTERCEPT_CHAFF_AFTER,
  INTERCEPT_DARK,
  INTERCEPT_MAX,
  INTERCEPT_MIN,
  INTERCEPT_PASSENGERS,
  INTERCEPT_VIGIL,
  OUTCOME_DAMAGED,
  OUTCOME_EVADED,
  RUN_ORDERS,
  getUpgradeDef,
} from '../../data/eden/shuttle';
import { getImprovementDef } from '../../data/eden/improvements';
import { actOf, alertTierOf } from '../aegis/footprint';
import { isUnlocked } from '../campaign/state';
import { coveringReady } from '../vault/defense';
import { pilotIntercept } from '../kindlings/pilots';
import { swarmPoints } from '../kindlings/states';
import { START_REGION } from '../../data/eden/regions';
import { VIGIL_INTERCEPT_ACT1 } from '../../data/vault/balance';
import { isOnline } from '../aegis/online';
import { storageCap } from '../colony/core';
import { RESOURCE_IDS } from '../colony/types';
import type { ColonyState, RegionId, ResourceId, RunOrder, RunOutcome } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { hexKey } from './hex';
import { heldKeys, housingOf } from './rules';

export type { RunOutcome };

/** The region the run lands in: where the landing hex is (the Landfall Base's region). */
export function landingRegion(state: Pick<ColonyState, 'eden'>): RegionId {
  return (
    state.eden.hexes.find((h) => hexKey(h.q, h.r) === state.eden.landing)?.region ?? START_REGION
  );
}

/**
 * Is a Vigil active over the run's landing region (the +15% of the interception table)? Act II and later always;
 * in Act I the data's `VIGIL_INTERCEPT_ACT1` decides (default: once the story has opened the Shield Array, chapter 3).
 */
export function vigilActive(
  state: Pick<ColonyState, 'eden' | 'vault' | 'campaign' | 'aegis'>,
): boolean {
  const region = landingRegion(state);
  if (!state.vault.vigils.some((v) => v.active && v.region === region)) return false;
  if (actOf(state) >= 2) return true;
  if (VIGIL_INTERCEPT_ACT1 === 'from_start') return true;
  if (VIGIL_INTERCEPT_ACT1 === 'never') return false;
  return isUnlocked(state, 'shield_array');
}

/** Does the Ember run dark (Act III, the Signal)? Not before M4. */
export function runsDark(state: Pick<ColonyState, 'minute'>): boolean {
  void state;
  return false;
}

/** The order the run at `minute` will fly: the chosen one only while the player is online and can pay for it. */
export function effectiveOrder(state: Readonly<ColonyState>, minute: number): RunOrder {
  const order = state.eden.shuttle.order;
  if (order === 'standard') return order;
  if (!isOnline(state.aegis, minute)) return 'standard'; // a run that takes off offline flies Standard, free
  if (order === 'covering') return coveringReady(state, minute) ? order : 'standard'; // needs a staffed Point Defense
  return state.resources.alloys >= RUN_ORDERS[order].cost ? order : 'standard';
}

export interface InterceptionOdds {
  /** The chance in whole percent, clamped to 2 to 60. */
  chance: number;
  /** The factors that made it up, in points (the shuttle strip lists these). */
  parts: {
    base: number;
    vigil: number;
    pad: number;
    passengers: number;
    dark: number;
    order: number;
    chaff: number;
    upgrades: number;
    /** The swarm study (M4j): every 3 recovered black boxes take 1 point off, up to 4. */
    swarm: number;
    /** A recovered Kindling pilot at the stick takes 2, 3 or 4 points off (M4j). */
    pilot: number;
  };
  order: RunOrder;
}

/**
 * The interception chance of the run at `minute`, with its parts. `carries` says whether colonists or a settler
 * team are aboard (the run's plan decides when it flies; the strip passes what is queued).
 */
export function interceptionOdds(
  state: Readonly<ColonyState>,
  minute: number,
  carries: boolean,
  order: RunOrder = effectiveOrder(state, minute),
): InterceptionOdds {
  const shuttle = state.eden.shuttle;
  const held = heldKeys(state.eden);
  let pad = 0; // a finished Landing Pad on held land: the run lands there
  for (const h of state.eden.hexes) {
    if (h.improvement === undefined || !held.has(hexKey(h.q, h.r))) continue;
    pad = Math.min(pad, getImprovementDef(h.improvement).interception ?? 0);
  }
  let upgrades = 0;
  for (const id of shuttle.upgrades) upgrades += getUpgradeDef(id).chance ?? 0;
  const parts = {
    base: INTERCEPT_BASE[Math.min(INTERCEPT_BASE.length, alertTierOf(state)) - 1] as number,
    vigil: vigilActive(state) ? INTERCEPT_VIGIL : 0,
    pad,
    passengers: carries ? INTERCEPT_PASSENGERS : 0,
    dark: runsDark(state) ? INTERCEPT_DARK : 0,
    order: RUN_ORDERS[order].chance,
    chaff: shuttle.chaffNext ? INTERCEPT_CHAFF_AFTER : 0,
    upgrades,
    swarm: -swarmPoints(state.kindlings),
    pilot: pilotIntercept(state, minute),
  };
  const sum = Object.values(parts).reduce((a, b) => a + b, 0);
  return { chance: Math.min(INTERCEPT_MAX, Math.max(INTERCEPT_MIN, sum)), parts, order };
}

export interface RunRoll {
  outcome: RunOutcome;
  odds: InterceptionOdds;
  /** The share of the cargo a Damaged run loses (0 for any other outcome, or with an Escort drone). */
  cargoLost: number;
}

/** Steps an upgrade list moves a rolled outcome toward Evaded, and whether Armor plating stands. */
function defenceOf(state: Readonly<ColonyState>): {
  steps: number;
  armor: boolean;
  keepsCargo: boolean;
} {
  let steps = 0;
  let armor = false;
  let keepsCargo = false;
  for (const id of state.eden.shuttle.upgrades) {
    const def = getUpgradeDef(id);
    steps += def.steps ?? 0;
    armor ||= def.armor === true;
    keepsCargo ||= def.keepsCargo === true;
  }
  return { steps, armor, keepsCargo };
}

/**
 * Roll one shuttle run at `minute`. Pure and deterministic: three draws from a stream seeded by the campaign seed and
 * the minute (the interception, the outcome, the cargo lost). Upgrades then move the outcome toward Evaded, one
 * step each, and Armor plating turns a remaining Shot down into Damaged (once per run).
 */
export function rollRunDetail(
  state: Readonly<ColonyState>,
  minute: number,
  carries: boolean,
): RunRoll {
  const odds = interceptionOdds(state, minute, carries);
  const rng = new Rng(seedFromString(`${state.seed}:run:${minute}`));
  const hit = rng.int(1, 100) <= odds.chance;
  const pick = rng.next();
  const lost = DAMAGE_CARGO_MIN + rng.next() * (DAMAGE_CARGO_MAX - DAMAGE_CARGO_MIN);
  if (!hit) return { outcome: 'clear', odds, cargoLost: 0 };
  const def = defenceOf(state);
  // 0 evaded, 1 damaged, 2 shot down; each step lowers it by one.
  let grade = pick < OUTCOME_EVADED ? 0 : pick < OUTCOME_EVADED + OUTCOME_DAMAGED ? 1 : 2;
  grade = Math.max(0, grade - def.steps);
  if (grade === 2 && def.armor) grade = 1;
  const outcome: RunOutcome = grade === 0 ? 'evaded' : grade === 1 ? 'damaged' : 'shot_down';
  return { outcome, odds, cargoLost: outcome === 'damaged' && !def.keepsCargo ? lost : 0 };
}

/** The outcome alone (the run's minute and the Eden state decide it; `rollRunDetail` has the odds and cargo). */
export function rollRun(state: Readonly<ColonyState>, minute: number): RunOutcome {
  const plan = planShuttleRun(state);
  return rollRunDetail(state, minute, plan.up.length + plan.down.length > 0).outcome;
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
