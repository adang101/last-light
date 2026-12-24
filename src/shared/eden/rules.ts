/**
 * Eden rules as pure functions of the map: who holds a hex, which improvements are crewed, what a settlement
 * yields, how much it houses, and what is revealed. Nothing here changes a state except `revealAll`, which
 * is called on a copy by the simulation and by actions.
 */
import {
  AEGIS_ZONE_RADIUS,
  PYLON_ZONE_EXTENSION,
  PYLON_ZONE_REACH,
  EMBER_RATIONS_ALARM_HOURS,
  HELD_RING_RADIUS,
  HELD_SIGHT,
  SETTLEMENT_SIGHT,
  HOUSING_BASE,
  HOUSING_BASE_CHARTER,
  HOUSING_MAX,
  SENSOR_MAST_SIGHT,
  MAX_SETTLEMENTS,
  MAX_SETTLEMENTS_ACT_TWO,
  FOUND_COST_ALLOYS,
  FOUND_COST_CHARTER,
} from '../../data/eden/balance';
import { RATIONS_PER_COLONIST_HOUR } from '../../data/colony/balance';
import { CREWED_IMPROVEMENTS, getImprovementDef } from '../../data/eden/improvements';
import { getTerrainDef } from '../../data/eden/terrain';
import type {
  Colonist,
  ColonyState,
  EdenHex,
  EdenState,
  ImprovementId,
  Settlement,
} from '../colony/types';
import { hexDistance, hexKey, neighbours, parseHexKey, range } from './hex';
import type { Axial } from './hex';
import { frontier, hasNode } from '../research/effects';

export type HexIndex = ReadonlyMap<string, EdenHex>;

/** Hex lookup by key. Hexes are mutated in place by the simulation, so one index serves a whole run. */
export function edenIndex(eden: { hexes: readonly EdenHex[] }): Map<string, EdenHex> {
  return new Map(eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
}

/** Colonists living in each settlement (queued or not: only `settlementId` counts). */
export function settlementPops(colonists: readonly Colonist[]): Map<string, number> {
  const pops = new Map<string, number>();
  for (const c of colonists) {
    if (c.settlementId !== null) pops.set(c.settlementId, (pops.get(c.settlementId) ?? 0) + 1);
  }
  return pops;
}

/** Order colonist ids like `c2` < `c10` (shorter first, then plain order): deterministic and clock-free. */
const byId = (a: Colonist, b: Colonist): number =>
  a.id.length - b.id.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Who has a bed on Eden: in each settlement the first `housing` colonists by id; the rest take the no-bed
 * penalty. Colonists aboard the ship are not in the set (the ship counts its own beds).
 */
export function edenBedHolders(
  s: Pick<ColonyState, 'eden' | 'colonists' | 'research'>,
): ReadonlySet<string> {
  const { eden, colonists } = s;
  const out = new Set<string>();
  for (const home of eden.settlements) {
    const housing = housingOf(s, home);
    colonists
      .filter((c) => c.settlementId === home.id)
      .sort(byId)
      .slice(0, housing)
      .forEach((c) => out.add(c.id));
  }
  return out;
}

export const settlementKey = (s: Pick<Settlement, 'q' | 'r'>): string => hexKey(s.q, s.r);

/** The settlement that holds a hex, if any. Each held hex belongs to exactly one settlement. */
export function ownerOf(
  eden: Pick<EdenState, 'settlements'>,
  q: number,
  r: number,
): Settlement | undefined {
  const key = hexKey(q, r);
  return eden.settlements.find((s) => s.held.includes(key));
}

/** True when a settlement stands on the hex. */
export function isCentre(eden: Pick<EdenState, 'settlements'>, key: string): boolean {
  return eden.settlements.some((s) => settlementKey(s) === key);
}

/** Every held hex of every settlement. */
export function heldKeys(eden: Pick<EdenState, 'settlements'>): Set<string> {
  const out = new Set<string>();
  for (const s of eden.settlements) for (const k of s.held) out.add(k);
  return out;
}

/**
 * The settlement that takes a newly held hex: the one whose centre is nearest, ties to the older (the one
 * founded first, which is earlier in the list).
 */
export function nearestSettlement(
  eden: Pick<EdenState, 'settlements'>,
  q: number,
  r: number,
): Settlement | undefined {
  let best: Settlement | undefined;
  let bestDistance = Infinity;
  for (const s of eden.settlements) {
    const d = hexDistance(s, { q, r });
    if (d < bestDistance) {
      best = s;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * Can a hex be held without capturing it? Aegis nodes, the Foundry and the stronghold are held only once
 * captured, so neither a founding ring nor a migration takes them; ruins and plain ground may be held.
 */
export function holdableWithoutCapture(h: EdenHex | undefined): boolean {
  return !!h && (h.feature === undefined || h.feature === 'ruin');
}

/**
 * The hexes held from the day a settlement is founded: its centre, then the ring around it, on the map. The ring
 * leaves out Aegis sites (until captured) and any hex in `busy` (a job under way).
 */
export function foundingLand(
  index: HexIndex,
  centre: Axial,
  busy: ReadonlySet<string> = new Set(),
): string[] {
  const own = hexKey(centre.q, centre.r);
  return range(centre, HELD_RING_RADIUS)
    .map((c) => hexKey(c.q, c.r))
    .filter((k) => k === own || (holdableWithoutCapture(index.get(k)) && !busy.has(k)))
    .filter((k) => index.has(k));
}

/** Is this pylon feeding a zone: a Foundry stands within `AEGIS_ZONE_RADIUS + PYLON_ZONE_REACH` of it? */
function pylonLive(hexes: readonly EdenHex[], pylon: Axial): boolean {
  return hexes.some(
    (f) => f.feature === 'foundry' && hexDistance(f, pylon) <= AEGIS_ZONE_RADIUS + PYLON_ZONE_REACH,
  );
}

/**
 * Keys of every hex inside an Aegis zone: `AEGIS_ZONE_RADIUS` around each Foundry the player has seen, and one hex
 * more around each pylon (M4e) that feeds a Foundry's zone. A destroyed Foundry takes its zone with it, pylons' share
 * included.
 */
export function aegisZoneKeys(hexes: readonly EdenHex[]): Set<string> {
  const known = new Set(hexes.map((h) => hexKey(h.q, h.r)));
  const zone = new Set<string>();
  const add = (centre: Axial, radius: number): void => {
    for (const c of range(centre, radius)) {
      const k = hexKey(c.q, c.r);
      if (known.has(k)) zone.add(k);
    }
  };
  for (const h of hexes) {
    if (!h.revealed) continue;
    if (h.feature === 'foundry') add(h, AEGIS_ZONE_RADIUS);
    else if (h.feature === 'pylon' && pylonLive(hexes, h)) add(h, PYLON_ZONE_EXTENSION);
  }
  return zone;
}

/** Does this hex lie inside an Aegis zone: within `AEGIS_ZONE_RADIUS` of a Foundry (or one of its pylons' hex), known to the player or not? */
export function inAegisZone(hexes: readonly EdenHex[], at: { q: number; r: number }): boolean {
  return hexes.some(
    (h) =>
      (h.feature === 'foundry' && hexDistance(h, at) <= AEGIS_ZONE_RADIUS) ||
      (h.feature === 'pylon' && hexDistance(h, at) <= PYLON_ZONE_EXTENSION && pylonLive(hexes, h)),
  );
}

/** A hex that no settlement holds yet but that touches land this settlement holds: it can be built on. */
export function isEdgeOf(
  eden: Pick<EdenState, 'settlements'>,
  settlement: Settlement,
  q: number,
  r: number,
): boolean {
  if (heldKeys(eden).has(hexKey(q, r))) return false;
  const mine = new Set(settlement.held);
  return neighbours({ q, r }).some((n) => mine.has(hexKey(n.q, n.r)));
}

export interface Yield {
  rations: number;
  alloys: number;
  data: number;
}

const ZERO: Yield = { rations: 0, alloys: 0, data: 0 };

/** The terrain's own yield per hour (river bonus included), without any improvement. */
export function terrainYield(h: EdenHex): Yield {
  const t = getTerrainDef(h.terrain);
  return { rations: t.rations + (h.river ? t.riverRations : 0), alloys: t.alloys, data: t.data };
}

/** Per-hour yield of one hex when crewed: its terrain (river bonus included) plus its finished improvement. */
export function hexYield(h: EdenHex): Yield {
  const out = terrainYield(h);
  if (h.improvement !== undefined) {
    const y = getImprovementDef(h.improvement).yields;
    if (y) {
      out.rations += y.rations ?? 0;
      out.alloys += y.alloys ?? 0;
      out.data += y.data ?? 0;
    }
  }
  return out;
}

/** The saved crew order, then any crewed kind it does not name yet (added after the save), in catalog order. */
export function fullCrewOrder(settlement: Pick<Settlement, 'crewOrder'>): ImprovementId[] {
  const order = [...settlement.crewOrder];
  for (const kind of CREWED_IMPROVEMENTS) if (!order.includes(kind)) order.push(kind);
  return order;
}

/** The order the settlement crews its improvements in: Farms first while Rations are short, else its priority. */
export function crewPriority(settlement: Settlement, rationsShort: boolean): ImprovementId[] {
  const order = fullCrewOrder(settlement);
  if (!rationsShort) return [...order];
  return ['farm', ...order.filter((id) => id !== 'farm')];
}

/** Is the Ember holding fewer than `EMBER_RATIONS_ALARM_HOURS` hours of its own Rations upkeep? */
export function emberRationsShort(s: Pick<ColonyState, 'colonists' | 'resources'>): boolean {
  let aboard = 0;
  for (const c of s.colonists) if (c.settlementId === null) aboard++;
  return s.resources.rations < aboard * RATIONS_PER_COLONIST_HOUR * EMBER_RATIONS_ALARM_HOURS;
}

/** How many settlements the act allows (M4f): 3 in Act I, 6 from Act II. */
export const settlementCap = (s: Pick<ColonyState, 'aegis'>): number =>
  (s.aegis.act ?? 1) >= 2 ? MAX_SETTLEMENTS_ACT_TWO : MAX_SETTLEMENTS;

/** What founding the next settlement costs (the first is free): 300 Alloys, 200 with the Settler Charter. */
export const foundCost = (s: Pick<ColonyState, 'research'>): number =>
  hasNode(s, 'settler_charter') ? FOUND_COST_CHARTER : FOUND_COST_ALLOYS;

/** Should this settlement serve its Farms first (it is Hungry, or the Ember's Rations are short)? */
export const farmsFirst = (
  s: Pick<ColonyState, 'colonists' | 'resources'>,
  settlement: Settlement,
): boolean => settlement.hungry || emberRationsShort(s);

/**
 * Which held improvements are crewed. The settlement's colonists fill crews of `def.crew` in priority order
 * (kind by kind, and within a kind in the order the land was taken). When the colonists left cannot fill the
 * next crew of a kind, that kind stops there; a later kind may still be filled.
 */
export function crewedHexes(
  index: HexIndex,
  settlement: Settlement,
  pop: number,
  rationsShort: boolean,
): Set<string> {
  const crewed = new Set<string>();
  let free = pop;
  for (const kind of crewPriority(settlement, rationsShort)) {
    const need = getImprovementDef(kind).crew ?? 0;
    if (need <= 0) continue;
    for (const key of settlement.held) {
      const h = index.get(key);
      if (h?.improvement !== kind || h.contested !== undefined) continue; // a Contested hex has no crew
      if (free < need) break;
      free -= need;
      crewed.add(key);
    }
  }
  return crewed;
}

/** Every crewed hex of a settlement right now (what the sim yields and the view draws pips from). */
export function crewOf(s: ColonyState, settlement: Settlement): Set<string> {
  const pop = settlementPops(s.colonists).get(settlement.id) ?? 0;
  return crewedHexes(edenIndex(s.eden), settlement, pop, farmsFirst(s, settlement));
}

/** Improvements that need a crew, with how many of each stand and how many are crewed (the settlement panel). */
export function crewSummary(
  index: HexIndex,
  settlement: Settlement,
  crewed: ReadonlySet<string>,
): { kind: ImprovementId; built: number; crewed: number }[] {
  return fullCrewOrder(settlement).map((kind) => {
    const keys = settlement.held.filter((k) => index.get(k)?.improvement === kind);
    return { kind, built: keys.length, crewed: keys.filter((k) => crewed.has(k)).length };
  });
}

/**
 * Per-hour yield of a settlement: its centre (terrain only) while at least one colonist lives there, plus every
 * crewed hex. Unimproved and uncrewed hexes make nothing, and neither does a Contested one. `rationsMult` is research's
 * say on Rations (Hydroponics II).
 */
export function settlementYield(
  index: HexIndex,
  settlement: Settlement,
  pop: number,
  crewed: ReadonlySet<string>,
  rationsMult = 1,
): Yield {
  if (pop < 1) return { ...ZERO };
  const total: Yield = { ...ZERO };
  const centre = index.get(settlementKey(settlement));
  if (centre && centre.contested === undefined) {
    const y = terrainYield(centre);
    total.rations += y.rations;
    total.alloys += y.alloys;
    total.data += y.data;
  }
  for (const key of crewed) {
    const h = index.get(key);
    if (!h || h.contested !== undefined) continue; // nothing is made on a Contested hex
    const y = hexYield(h);
    total.rations += y.rations;
    total.alloys += y.alloys;
    total.data += y.data;
  }
  total.rations *= rationsMult; // Hydroponics II (M4a): Rations +10% on Eden too
  return total;
}

/** Housing: 12 (18 with the Settler Charter) plus each finished Habitat on the settlement's land, at most 30. */
export function housingOf(
  s: Pick<ColonyState, 'eden' | 'research'>,
  settlement: Settlement,
): number {
  const { eden } = s;
  let housing = hasNode(s, 'settler_charter') ? HOUSING_BASE_CHARTER : HOUSING_BASE;
  const held = new Set(settlement.held);
  for (const h of eden.hexes) {
    if (h.improvement === undefined) continue;
    const add = getImprovementDef(h.improvement).housing;
    if (add && held.has(hexKey(h.q, h.r))) housing += add;
  }
  return Math.min(HOUSING_MAX, housing);
}

/**
 * Reveal (never re-fog) every hex within `SETTLEMENT_SIGHT` of a settlement centre, `HELD_SIGHT` of other held
 * land and `SENSOR_MAST_SIGHT` of a finished Sensor Mast. Mutates the hexes it is given.
 */
export function revealAll(eden: EdenState, index: HexIndex): void {
  const reveal = (centre: { q: number; r: number }, radius: number): void => {
    for (const c of range(centre, radius)) {
      const h = index.get(hexKey(c.q, c.r));
      if (h) h.revealed = true;
    }
  };
  for (const s of eden.settlements) {
    reveal(s, SETTLEMENT_SIGHT);
    for (const key of s.held) {
      const a = parseHexKey(key);
      if (a) reveal(a, HELD_SIGHT);
    }
  }
  for (const h of eden.hexes) {
    if (h.improvement !== undefined && getImprovementDef(h.improvement).reveals) {
      reveal(h, SENSOR_MAST_SIGHT);
    }
  }
}

/** Parse a hex key that must be on the map. */
export function hexAt(index: HexIndex, key: unknown): EdenHex | undefined {
  const a = parseHexKey(key);
  return a ? index.get(hexKey(a.q, a.r)) : undefined;
}

/**
 * What an improvement costs and how long it takes on a hex (M4a): Open Frontier takes 25% off the cost and 50% off the
 * time on new land, a hex nobody holds yet (a hex is held only once its job is done, so a running job reads the same).
 * The rules, the build list and the progress bars all read this one place.
 */
export function improveTerms(
  state: Pick<ColonyState, 'research' | 'eden'>,
  key: string,
  def: { cost: number; minutes: number },
): { cost: number; minutes: number } {
  const at = parseHexKey(key);
  const held = at !== null && ownerOf(state.eden, at.q, at.r) !== undefined;
  const f = held ? { cost: 1, time: 1 } : frontier(state);
  return { cost: Math.ceil(def.cost * f.cost), minutes: Math.ceil(def.minutes * f.time) };
}
