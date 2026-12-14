/**
 * Eden's player actions. They run inside colony `applyAction` (which simulates first, validates on a copy and
 * applies), so this file only validates and changes the state it is given. Costs are paid from the ship's stores.
 */
import {
  FOUND_COST_ALLOYS,
  MAX_SETTLEMENTS,
  SETTLEMENT_MIN_DISTANCE,
} from '../../data/eden/balance';
import { getImprovementDef, IMPROVEMENT_IDS } from '../../data/eden/improvements';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyState,
  Colonist,
  Settlement,
} from '../colony/types';
import { hexDistance, hexKey } from './hex';
import {
  edenIndex,
  hexAt,
  isCentre,
  isWorkable,
  maxWorked,
  ownerOf,
  revealAll,
  settlementPops,
} from './rules';

export type EdenAction = Extract<
  ColonyAction,
  { type: 'found' | 'work' | 'improve' | 'sendDown' | 'recall' | 'cancelShuttle' }
>;

export const EDEN_ACTION_TYPES: readonly EdenAction['type'][] = [
  'found',
  'work',
  'improve',
  'sendDown',
  'recall',
  'cancelShuttle',
];

export type EdenOutcome = { error: ColonyErrorKey } | { ok: true };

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
  if (eden.settlements.length >= MAX_SETTLEMENTS) return fail('colony.error.eden_max_settlements');
  const first = eden.settlements.length === 0;
  if (first) {
    if (key !== eden.landing) return fail('colony.error.eden_first_landing');
  } else {
    if (!h.revealed) return fail('colony.error.eden_not_revealed');
    const busy = eden.settlements.some((x) => x.job?.hex === key);
    if (h.feature !== undefined || h.terrain === 'ash' || h.improvement !== undefined || busy) {
      return fail('colony.error.eden_hex_blocked');
    }
    if (eden.settlements.some((x) => hexDistance(x, h) < SETTLEMENT_MIN_DISTANCE)) {
      return fail('colony.error.eden_too_close');
    }
    if (s.resources.alloys < FOUND_COST_ALLOYS) return fail('colony.error.cannot_afford');
    s.resources.alloys -= FOUND_COST_ALLOYS;
  }
  eden.settlements.push({
    id: `s${s.nextId++}`,
    q: a.q,
    r: a.r,
    foundedAt: s.minute,
    radius: 1,
    worked: [],
    stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
    hungry: false,
  });
  revealAll(eden, index);
  return ok;
}

function work(s: ColonyState, a: Extract<EdenAction, { type: 'work' }>): EdenOutcome {
  const settlement = settlementOf(s, a.settlementId);
  if (!settlement) return fail('colony.error.eden_unknown_settlement');
  const index = edenIndex(s.eden);
  const h = hexAt(index, a.hex);
  if (!h) return fail('colony.error.eden_bad_hex');
  const key = hexKey(h.q, h.r);
  if (!a.on) {
    if (!settlement.worked.includes(key)) return fail('colony.error.eden_not_worked');
    settlement.worked = settlement.worked.filter((k) => k !== key);
    return ok;
  }
  if (settlement.worked.includes(key)) return ok;
  if (!isWorkable(s.eden, index, settlement, key)) return fail('colony.error.eden_not_workable');
  const pop = settlementPops(s.colonists).get(settlement.id) ?? 0;
  if (settlement.worked.length >= maxWorked(pop)) return fail('colony.error.eden_work_limit');
  settlement.worked.push(key);
  return ok;
}

function improve(s: ColonyState, a: Extract<EdenAction, { type: 'improve' }>): EdenOutcome {
  const settlement = settlementOf(s, a.settlementId);
  if (!settlement) return fail('colony.error.eden_unknown_settlement');
  if (!IMPROVEMENT_IDS.includes(a.improvement)) return fail('colony.error.eden_terrain');
  const def = getImprovementDef(a.improvement);
  const index = edenIndex(s.eden);
  const h = hexAt(index, a.hex);
  if (!h) return fail('colony.error.eden_bad_hex');
  const key = hexKey(h.q, h.r);
  if (!h.revealed) return fail('colony.error.eden_not_revealed');
  if (ownerOf(s.eden, h.q, h.r)?.id !== settlement.id)
    return fail('colony.error.eden_outside_border');
  if (isCentre(s.eden, key)) return fail('colony.error.eden_hex_blocked');
  if (h.improvement !== undefined) return fail('colony.error.eden_improved');
  // One job per hex across every settlement (neighbouring borders can overlap).
  if (s.eden.settlements.some((x) => x.job?.hex === key))
    return fail('colony.error.eden_hex_blocked');
  // Terrain rule: a feature hex takes only the improvement made for it; a plain hex takes the rest.
  if (def.feature !== undefined ? h.feature !== def.feature : h.feature !== undefined) {
    return fail('colony.error.eden_terrain');
  }
  if (def.terrains && !def.terrains.includes(h.terrain)) return fail('colony.error.eden_terrain');
  if (def.nextToCentre && (h.terrain === 'ash' || hexDistance(settlement, h) !== 1)) {
    return fail('colony.error.eden_terrain');
  }
  if ((settlementPops(s.colonists).get(settlement.id) ?? 0) < 1)
    return fail('colony.error.eden_no_pop');
  if (settlement.job) return fail('colony.error.eden_job_busy');
  if (s.resources.alloys < def.cost) return fail('colony.error.cannot_afford');
  s.resources.alloys -= def.cost;
  settlement.job = { hex: key, improvement: def.id, remaining: def.minutes };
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
    if (c.building) return fail('colony.error.builder_busy');
    if (shuttle.down.includes(c.id)) return fail('colony.error.eden_queued');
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

export function isEdenAction(a: ColonyAction): a is EdenAction {
  return (EDEN_ACTION_TYPES as readonly string[]).includes(a.type);
}

export function performEden(s: ColonyState, a: EdenAction): EdenOutcome {
  switch (a.type) {
    case 'found':
      return found(s, a);
    case 'work':
      return work(s, a);
    case 'improve':
      return improve(s, a);
    case 'sendDown':
      return sendDown(s, a);
    case 'recall':
      return recall(s, a);
    case 'cancelShuttle':
      return cancelShuttle(s, a);
  }
}
