/**
 * Eden rules as pure functions of the map: who owns a hex, what can be worked, what a settlement yields, how
 * big its border and housing are, and what is revealed. Nothing here changes a state except `revealAll`, which
 * is called on a copy by the simulation and by actions.
 */
import {
  BORDER_STEPS,
  COLONISTS_PER_WORKED_HEX,
  HOUSING_BASE,
  HOUSING_MAX,
  SENSOR_MAST_SIGHT,
  SETTLEMENT_SIGHT_BONUS,
} from '../../data/eden/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { getTerrainDef } from '../../data/eden/terrain';
import type { Colonist, EdenHex, EdenState, Settlement } from '../colony/types';
import { hexDistance, hexKey, parseHexKey, range } from './hex';

export type HexIndex = ReadonlyMap<string, EdenHex>;

/** Hex lookup by key. Hexes are mutated in place by the simulation, so one index serves a whole run. */
export function edenIndex(eden: Pick<EdenState, 'hexes'>): Map<string, EdenHex> {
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
  eden: EdenState,
  colonists: readonly Colonist[],
): ReadonlySet<string> {
  const out = new Set<string>();
  for (const home of eden.settlements) {
    const housing = housingOf(eden, home);
    colonists
      .filter((c) => c.settlementId === home.id)
      .sort(byId)
      .slice(0, housing)
      .forEach((c) => out.add(c.id));
  }
  return out;
}

export const settlementKey = (s: Pick<Settlement, 'q' | 'r'>): string => hexKey(s.q, s.r);

/** The settlement a hex belongs to: the nearest one whose border covers it; a tie goes to the older. */
export function ownerOf(
  eden: Pick<EdenState, 'settlements'>,
  q: number,
  r: number,
): Settlement | undefined {
  let best: Settlement | undefined;
  let bestDistance = Infinity;
  for (const s of eden.settlements) {
    const d = hexDistance(s, { q, r });
    if (d <= s.radius && d < bestDistance) {
      best = s;
      bestDistance = d;
    }
  }
  return best;
}

/** True when a settlement stands on the hex. */
export function isCentre(eden: Pick<EdenState, 'settlements'>, key: string): boolean {
  return eden.settlements.some((s) => settlementKey(s) === key);
}

/** Whole colonists a settlement can work hexes with. */
export const maxWorked = (pop: number): number => Math.floor(pop / COLONISTS_PER_WORKED_HEX);

/**
 * Can `settlement` work this hex: inside its own border, revealed, not a settlement centre, and no feature
 * unless it is a ruin with a finished Dig Site.
 */
export function isWorkable(
  eden: EdenState,
  index: HexIndex,
  settlement: Settlement,
  key: string,
): boolean {
  const h = index.get(key);
  if (!h || !h.revealed || isCentre(eden, key)) return false;
  if (ownerOf(eden, h.q, h.r)?.id !== settlement.id) return false;
  if (h.feature !== undefined && !(h.feature === 'ruin' && h.improvement === 'dig_site'))
    return false;
  return true;
}

export interface Yield {
  rations: number;
  alloys: number;
  data: number;
}

/** Per-hour yield of one hex: its terrain (river bonus included) plus its finished improvement. */
export function hexYield(h: EdenHex): Yield {
  const t = getTerrainDef(h.terrain);
  const out: Yield = {
    rations: t.rations + (h.river ? t.riverRations : 0),
    alloys: t.alloys,
    data: t.data,
  };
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

/** Per-hour yield of a settlement: its centre (terrain only) plus every worked hex. */
export function settlementYield(index: HexIndex, settlement: Settlement): Yield {
  const total: Yield = { rations: 0, alloys: 0, data: 0 };
  const centre = index.get(settlementKey(settlement));
  if (centre) {
    const t = getTerrainDef(centre.terrain);
    total.rations += t.rations + (centre.river ? t.riverRations : 0);
    total.alloys += t.alloys;
    total.data += t.data;
  }
  for (const key of settlement.worked) {
    const h = index.get(key);
    if (!h) continue;
    const y = hexYield(h);
    total.rations += y.rations;
    total.alloys += y.alloys;
    total.data += y.data;
  }
  return total;
}

/** Housing: 12 plus each finished Habitat inside the border, at most 30. */
export function housingOf(eden: EdenState, settlement: Settlement): number {
  let housing = HOUSING_BASE;
  for (const h of eden.hexes) {
    if (h.improvement === undefined) continue;
    const add = getImprovementDef(h.improvement).housing;
    if (add && ownerOf(eden, h.q, h.r)?.id === settlement.id) housing += add;
  }
  return Math.min(HOUSING_MAX, housing);
}

/** The border radius a settlement has earned (never below what it already has). */
export function borderRadiusFor(settlement: Settlement, pop: number, minute: number): 1 | 2 | 3 {
  let radius = settlement.radius;
  for (const step of BORDER_STEPS) {
    if (pop >= step.minPop && minute - settlement.foundedAt >= step.minAgeMinutes) {
      radius = Math.max(radius, step.radius) as 1 | 2 | 3;
    }
  }
  return radius;
}

/**
 * Reveal (never re-fog) every hex within a settlement's radius + 1 and within `SENSOR_MAST_SIGHT` of a
 * finished Sensor Mast. Mutates the hexes it is given.
 */
export function revealAll(eden: EdenState, index: HexIndex): void {
  const reveal = (centre: { q: number; r: number }, radius: number): void => {
    for (const c of range(centre, radius)) {
      const h = index.get(hexKey(c.q, c.r));
      if (h) h.revealed = true;
    }
  };
  for (const s of eden.settlements) reveal(s, s.radius + SETTLEMENT_SIGHT_BONUS);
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
