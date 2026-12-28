/**
 * Eden's player actions. They run inside colony `applyAction` (which simulates first, validates on a copy and
 * applies), so this file only validates and changes the state it is given. Costs are paid from the ship's stores.
 */
import { fliesKindling } from '../hangar/rules';
import { onTheRoad } from '../colony/colonists';
import { isUnlocked } from '../campaign/state';
import { SPIKES } from '../../data/signal/balance';
import { addSpike } from '../signal/spikes';
import { actOfState } from '../signal/state';
import { upgradeUnlocked } from '../research/upgrades';
import { coveringReady } from '../vault/defense';
import {
  RESTORE_COST_ALLOYS,
  RESTORE_MINUTES,
  SETTLEMENT_MIN_DISTANCE,
} from '../../data/eden/balance';
import {
  CREWED_IMPROVEMENTS,
  getImprovementDef,
  IMPROVEMENT_IDS,
} from '../../data/eden/improvements';
import { RUN_ORDERS, SHUTTLE_UPGRADE_IDS, getUpgradeDef } from '../../data/eden/shuttle';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
  EdenHex,
  RegionId,
  Settlement,
} from '../colony/types';
import { hexDistance, hexKey, neighbours } from './hex';
import { rebuildShuttle } from './sim';
import {
  aegisZoneKeys,
  edenIndex,
  foundingLand,
  fullCrewOrder,
  hexAt,
  heldKeys,
  isCentre,
  isEdgeOf,
  ownerOf,
  improveTerms,
  revealAll,
  settlementPops,
  settlementCap,
  foundCost,
} from './rules';
import type { HexIndex } from './rules';
import { restoreRefusal } from './restore';

export type EdenAction = Extract<
  ColonyAction,
  {
    type:
      | 'found'
      | 'crewOrder'
      | 'improve'
      | 'sendDown'
      | 'recall'
      | 'cancelShuttle'
      | 'runOrder'
      | 'upgradeShuttle'
      | 'rebuildShuttle'
      | 'restore';
  }
>;

export const EDEN_ACTION_TYPES: readonly EdenAction['type'][] = [
  'found',
  'crewOrder',
  'improve',
  'sendDown',
  'recall',
  'cancelShuttle',
  'runOrder',
  'upgradeShuttle',
  'rebuildShuttle',
  'restore',
];

export type EdenOutcome = { error: ColonyErrorKey } | { ok: true; events?: ColonyEvent[] };

const fail = (error: ColonyErrorKey): EdenOutcome => ({ error });
const ok: EdenOutcome = { ok: true };

const settlementOf = (s: ColonyState, id: unknown): Settlement | undefined =>
  s.eden.settlements.find((x) => x.id === id);

function found(s: ColonyState, a: Extract<EdenAction, { type: 'found' }>): EdenOutcome {
  const eden = s.eden;
  if (!Number.isInteger(a.q) || !Number.isInteger(a.r)) return fail('colony.error.eden_bad_hex');
  const index = edenIndex(eden);
  const key = hexKey(a.q, a.r);
  const h = index.get(key);
  if (!h) return fail('colony.error.eden_bad_hex');
  if (eden.settlements.length >= settlementCap(s)) {
    return fail('colony.error.eden_max_settlements');
  }
  const first = eden.settlements.length === 0;
  if (first) {
    if (key !== eden.landing) return fail('colony.error.eden_first_landing');
  } else {
    if (!h.revealed) return fail('colony.error.eden_not_revealed');
    const busy = eden.settlements.some((x) => x.job?.hex === key);
    if (h.feature !== undefined || h.terrain === 'ash' || h.improvement !== undefined || busy) {
      return fail('colony.error.eden_hex_blocked');
    }
    if (aegisZoneKeys(eden.hexes).has(key)) return fail('colony.error.eden_aegis_zone');
    if (eden.settlements.some((x) => hexDistance(x, h) < SETTLEMENT_MIN_DISTANCE)) {
      return fail('colony.error.eden_too_close');
    }
    if (heldKeys(eden).has(key)) return fail('colony.error.eden_hex_held');
    const cost = foundCost(s);
    if (s.resources.alloys < cost) return fail('colony.error.cannot_afford');
    s.resources.alloys -= cost;
  }
  return settle(s, index, h);
}

/**
 * Could a settlement ever stand on this hex, leaving aside the fog and the cost? Clear ground away from the Aegis and
 * from every other settlement, under the act's cap. The Long Convoy picks its destination by this.
 */
export function settleable(s: ColonyState, h: EdenHex): boolean {
  const eden = s.eden;
  const key = hexKey(h.q, h.r);
  return (
    eden.settlements.length < settlementCap(s) &&
    h.feature === undefined &&
    h.terrain !== 'ash' &&
    h.improvement === undefined &&
    !eden.settlements.some((x) => x.job?.hex === key) &&
    !aegisZoneKeys(eden.hexes).has(key) &&
    !eden.settlements.some((x) => hexDistance(x, h) < SETTLEMENT_MIN_DISTANCE) &&
    !heldKeys(eden).has(key)
  );
}

/** Found the settlement on `h` (the rules have allowed it): its land, its stores, the fog it lifts and the noise. */
export function settle(
  s: ColonyState,
  index: HexIndex,
  a: { q: number; r: number; region: RegionId },
): { ok: true; events: ColonyEvent[] } {
  const eden = s.eden;
  const taken = heldKeys(eden);
  const working = new Set(eden.settlements.flatMap((x) => (x.job ? [x.job.hex] : [])));
  eden.settlements.push({
    id: `s${s.nextId++}`,
    q: a.q,
    r: a.r,
    foundedAt: s.minute,
    held: foundingLand(index, a, working).filter((k) => !taken.has(k)),
    crewOrder: [...CREWED_IMPROVEMENTS],
    stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
    hungry: false,
  });
  revealAll(eden, index);
  // Founding is heard (M4d, Act II): +3 Detection. Landfall, the first settlement, was founded in Act I.
  const events: ColonyEvent[] = [];
  addSpike(s, 'founding', SPIKES.founding, s.minute, events, a.region);
  return { ok: true, events };
}

function crewOrder(s: ColonyState, a: Extract<EdenAction, { type: 'crewOrder' }>): EdenOutcome {
  const settlement = settlementOf(s, a.settlementId);
  if (!settlement) return fail('colony.error.eden_unknown_settlement');
  // The order names crewed improvements without repeating one, and every kind the first release had (Turret Nests,
  // added in M3d, may be left off: they are crewed last).
  const order = a.order;
  const required = CREWED_IMPROVEMENTS.filter((id) => id !== 'turret_nest');
  if (
    !Array.isArray(order) ||
    order.length > CREWED_IMPROVEMENTS.length ||
    !order.every((id) => CREWED_IMPROVEMENTS.includes(id)) ||
    !required.every((id) => order.includes(id)) ||
    new Set(order).size !== order.length
  ) {
    return fail('colony.error.eden_bad_order');
  }
  settlement.crewOrder = fullCrewOrder({ crewOrder: [...order] });
  return ok;
}

function improve(s: ColonyState, a: Extract<EdenAction, { type: 'improve' }>): EdenOutcome {
  const settlement = settlementOf(s, a.settlementId);
  if (!settlement) return fail('colony.error.eden_unknown_settlement');
  if (!IMPROVEMENT_IDS.includes(a.improvement)) return fail('colony.error.eden_terrain');
  const def = getImprovementDef(a.improvement);
  // The story opens Walls and Turret Nests in chapter 4 (M3e part 2).
  const gate =
    a.improvement === 'wall' ? 'walls' : a.improvement === 'turret_nest' ? 'turret_nests' : null;
  if (gate && !isUnlocked(s, gate)) return fail('colony.error.story_locked');
  if (def.fromAct !== undefined && actOfState(s) < def.fromAct) {
    return fail('colony.error.signal_locked');
  }
  const index = edenIndex(s.eden);
  const h = hexAt(index, a.hex);
  if (!h) return fail('colony.error.eden_bad_hex');
  const key = hexKey(h.q, h.r);
  if (!h.revealed) return fail('colony.error.eden_not_revealed');
  if (isCentre(s.eden, key)) return fail('colony.error.eden_hex_blocked');
  // A Road may also be laid beside an improvement that already stands (M4f): nothing can be moved out of its way.
  const beside =
    def.id === 'road' && h.improvement !== undefined && h.improvement !== 'road' && !h.road;
  if (h.improvement !== undefined && !beside) return fail('colony.error.eden_improved');
  if (h.restoring !== undefined) return fail('colony.error.eden_hex_blocked');
  // One job per hex across every settlement.
  if (s.eden.settlements.some((x) => x.job?.hex === key))
    return fail('colony.error.eden_hex_blocked');
  // Where: the settlement's own land, or a hex nobody holds that touches it (building on the edge).
  const owner = ownerOf(s.eden, h.q, h.r);
  if (owner) {
    if (owner.id !== settlement.id) return fail('colony.error.eden_outside_border');
  } else {
    if (!isEdgeOf(s.eden, settlement, h.q, h.r)) return fail('colony.error.eden_outside_border');
    if (h.terrain === 'ash') return fail('colony.error.eden_hex_blocked');
  }
  if (aegisZoneKeys(s.eden.hexes).has(key)) return fail('colony.error.eden_aegis_zone');
  // A Dig Site works a Ruin the settlement already holds (taken in the founding ring or captured), never one at the edge.
  if (def.feature === 'ruin' && h.feature === 'ruin' && owner?.id !== settlement.id) {
    return fail('colony.error.eden_ruin_not_held');
  }
  // Terrain rule: a feature hex takes only the improvement made for it; a plain hex takes the rest.
  if (def.feature !== undefined ? h.feature !== def.feature : h.feature !== undefined && !beside) {
    return fail('colony.error.eden_terrain');
  }
  if (def.terrains && !def.terrains.includes(h.terrain)) return fail('colony.error.eden_terrain');
  if (def.nextToCentre && (h.terrain === 'ash' || hexDistance(settlement, h) !== 1)) {
    return fail('colony.error.eden_terrain');
  }
  // A Wall goes on a border hex: one with a neighbour on the map that nobody holds (ash cannot be built on).
  if (def.border) {
    const held = heldKeys(s.eden);
    const onBorder = neighbours(h).some((n) => {
      const k = hexKey(n.q, n.r);
      return index.has(k) && !held.has(k) && k !== key;
    });
    if (!onBorder) return fail('colony.error.eden_not_border');
  }
  if ((settlementPops(s.colonists).get(settlement.id) ?? 0) < 1)
    return fail('colony.error.eden_no_pop');
  if (settlement.job) return fail('colony.error.eden_job_busy');
  // Open Frontier (M4a): on new land (a hex nobody holds yet) improvements cost 25% less and build 50% faster.
  const { cost, minutes } = improveTerms(s, key, def);
  if (s.resources.alloys < cost) return fail('colony.error.cannot_afford');
  if (def.salvage !== undefined && s.resources.salvage < def.salvage) {
    return fail('colony.error.cannot_afford');
  }
  s.resources.alloys -= cost;
  if (def.salvage !== undefined) s.resources.salvage -= def.salvage;
  settlement.job = { hex: key, improvement: def.id, remaining: minutes };
  // The quarter floor needs the job's own length (Open Frontier may halve it). Only a colony with the store open.
  if (s.store?.on) settlement.job.total = minutes;
  return ok;
}

/** The colonists named by `ids`, or the error for the first bad one. Each must exist; duplicates are refused. */
function colonistsNamed(s: ColonyState, ids: unknown): Colonist[] | ColonyErrorKey {
  if (!Array.isArray(ids) || ids.length === 0) return 'colony.error.unknown_colonist';
  const out: Colonist[] = [];
  for (const id of ids) {
    const c = s.colonists.find((x) => x.id === id);
    if (!c) return 'colony.error.unknown_colonist';
    if (out.includes(c)) return 'colony.error.eden_queued';
    out.push(c);
  }
  return out;
}

function sendDown(s: ColonyState, a: Extract<EdenAction, { type: 'sendDown' }>): EdenOutcome {
  const settlement = settlementOf(s, a.settlementId);
  if (!settlement) return fail('colony.error.eden_unknown_settlement');
  const named = colonistsNamed(s, a.colonistIds);
  if (typeof named === 'string') return fail(named);
  const shuttle = s.eden.shuttle;
  for (const c of named) {
    if (c.settlementId !== null) return fail('colony.error.eden_away');
    if (onTheRoad(c)) return fail('colony.error.on_the_road');
    if (c.soldier?.active) return fail('colony.error.soldier_enlisted'); // soldiers stand down before they settle
    if (c.building) return fail('colony.error.builder_busy');
    if (shuttle.down.includes(c.id)) return fail('colony.error.eden_queued');
    if (shuttle.pilot === c.id) return fail('colony.error.kindling_at_stick'); // the pilot flies, not rides
    if (fliesKindling(s, c.id)) return fail('colony.error.pilot_taken');
  }
  for (const c of named) {
    c.roomId = null; // they wait in the Shuttle Bay
    c.locked = false; // a lock is a ship assignment; it does not follow them down
    shuttle.down.push(c.id);
    shuttle.bound[c.id] = settlement.id;
  }
  return ok;
}

function recall(s: ColonyState, a: Extract<EdenAction, { type: 'recall' }>): EdenOutcome {
  const named = colonistsNamed(s, a.colonistIds);
  if (typeof named === 'string') return fail(named);
  const shuttle = s.eden.shuttle;
  for (const c of named) {
    if (c.settlementId === null) return fail('colony.error.eden_not_on_eden');
    if (shuttle.up.includes(c.id)) return fail('colony.error.eden_queued');
  }
  for (const c of named) shuttle.up.push(c.id);
  return ok;
}

function cancelShuttle(
  s: ColonyState,
  a: Extract<EdenAction, { type: 'cancelShuttle' }>,
): EdenOutcome {
  if (!s.colonists.some((c) => c.id === a.colonistId)) return fail('colony.error.unknown_colonist');
  const shuttle = s.eden.shuttle;
  if (shuttle.down.includes(a.colonistId)) {
    shuttle.down = shuttle.down.filter((id) => id !== a.colonistId);
    delete shuttle.bound[a.colonistId];
    return ok;
  }
  if (shuttle.up.includes(a.colonistId)) {
    shuttle.up = shuttle.up.filter((id) => id !== a.colonistId);
    return ok;
  }
  return fail('colony.error.eden_not_queued');
}

function runOrder(s: ColonyState, a: Extract<EdenAction, { type: 'runOrder' }>): EdenOutcome {
  if (!Object.prototype.hasOwnProperty.call(RUN_ORDERS, a.order)) {
    return fail('colony.error.shuttle_bad_order');
  }
  if (s.resources.alloys < RUN_ORDERS[a.order].cost) return fail('colony.error.cannot_afford');
  if (a.order === 'covering' && !coveringReady(s)) return fail('colony.error.no_point_defense');
  s.eden.shuttle.order = a.order; // paid when the run takes off; resets to Standard after it
  return ok;
}

function upgradeShuttle(
  s: ColonyState,
  a: Extract<EdenAction, { type: 'upgradeShuttle' }>,
): EdenOutcome {
  if (!(SHUTTLE_UPGRADE_IDS as readonly string[]).includes(a.upgrade)) {
    return fail('colony.error.shuttle_unknown_upgrade');
  }
  const def = getUpgradeDef(a.upgrade);
  if (s.eden.shuttle.upgrades.includes(def.id)) return fail('colony.error.shuttle_upgrade_owned');
  // The research ones (M4a) need the node that names them: the Tail turret needs Ballistics I, the Escort drone Drone
  // Hijack and the Baffled hull Emission Discipline. Their Precursor salvage is paid from the ship's stock.
  if (def.unlock === 'research' && !upgradeUnlocked(s, def.id)) {
    return fail('colony.error.shuttle_upgrade_locked');
  }
  const salvage = def.salvage ?? 0;
  if (s.resources.alloys < def.cost || s.resources.salvage < salvage) {
    return fail('colony.error.cannot_afford');
  }
  s.resources.alloys -= def.cost;
  s.resources.salvage -= salvage;
  s.eden.shuttle.upgrades.push(def.id);
  if (def.id === 'second_shuttle') {
    s.eden.shuttle.second = { flyAt: null, readyAt: 0, destroyed: false };
  }
  return ok;
}

/** A shot-down shuttle is rebuilt only when the player says so: 300 Alloys now, 6 hours before it can fly again. */
function rebuild(s: ColonyState, salvage: boolean): EdenOutcome {
  const events: ColonyEvent[] = [];
  const done = rebuildShuttle(s, s.minute, events, salvage);
  if (done === 'not_grounded') return fail('colony.error.shuttle_not_grounded');
  if (done === 'not_salvage') return fail('colony.error.shuttle_salvage_rich');
  if (done === 'poor') return fail('colony.error.cannot_afford');
  return { ok: true, events };
}

/** Ash Restoration (M4f): the Alloys are paid now and the hex is grassland 24 hours later. */
function restore(s: ColonyState, a: Extract<EdenAction, { type: 'restore' }>): EdenOutcome {
  const error = restoreRefusal(s, a.hex);
  if (error !== null) return fail(error);
  s.resources.alloys -= RESTORE_COST_ALLOYS;
  hexAt(edenIndex(s.eden), a.hex)!.restoring = RESTORE_MINUTES;
  return ok;
}

export function isEdenAction(a: ColonyAction): a is EdenAction {
  return (EDEN_ACTION_TYPES as readonly string[]).includes(a.type);
}

export function performEden(s: ColonyState, a: EdenAction): EdenOutcome {
  switch (a.type) {
    case 'found':
      return found(s, a);
    case 'crewOrder':
      return crewOrder(s, a);
    case 'improve':
      return improve(s, a);
    case 'sendDown':
      return sendDown(s, a);
    case 'recall':
      return recall(s, a);
    case 'cancelShuttle':
      return cancelShuttle(s, a);
    case 'runOrder':
      return runOrder(s, a);
    case 'upgradeShuttle':
      return upgradeShuttle(s, a);
    case 'rebuildShuttle':
      return rebuild(s, a.salvage === true);
    case 'restore':
      return restore(s, a);
  }
}
