/**
 * Garrisons and the edge (bible: "Eden: the territory board", Garrisons and the edge). Every held hex has a
 * garrison strength (on the squad-strength scale) from its settlement's people, the soldiers stationed there, a
 * Wall on the hex and a crewed Turret Nest on it. The Aegis hits the hex whose garrison is weakest against its
 * local pressure (nearby Foundries); a settlement centre only when no other hex is weaker.
 */
import {
  FOUNDRY_PRESSURE_STEP,
  FOUNDRY_REACH,
  MILITIA_BASE,
  MILITIA_PER_COLONIST,
  STATION_FAR_FACTOR,
  STATION_FULL_RADIUS,
  STATION_HALF_RADIUS,
} from '../../data/aegis/balance';
import { MAX_SQUAD } from '../../data/missions/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import type { Colonist, ColonyState, Settlement } from '../colony/types';
import { hexDistance, parseHexKey } from '../eden/hex';
import { crewOf, edenIndex, ownerOf, settlementKey, settlementPops } from '../eden/rules';
import { isWounded, soldierStrength } from '../missions/squad';
import { fortressFactor } from '../research/effects';

/** The soldiers stationed at a settlement, in colonist order (wounded ones included: they count half). */
export function stationedAt(s: Pick<ColonyState, 'colonists'>, settlementId: string): Colonist[] {
  return s.colonists.filter((c) => c.soldier?.active && c.soldier.stationedAt === settlementId);
}

/** Has the soldier reached their post? A newly stationed soldier counts only after `STATION_ARRIVE_MINUTES`. */
export const hasArrived = (c: Colonist, minute: number): boolean =>
  minute >= (c.soldier?.arrivesAt ?? 0);

/**
 * The soldiers who would fight an attack on a settlement at `minute`: stationed and arrived, not already committed
 * to another defense (`taken`), healthy ones first, then the strongest, at most `MAX_SQUAD` (ties by id so the
 * list is the same however it is asked for).
 */
export function defendersAt(
  s: Pick<ColonyState, 'colonists'>,
  settlementId: string,
  minute: number,
  taken: ReadonlySet<string> = new Set(),
): Colonist[] {
  const rec = (c: Colonist) => c.soldier as NonNullable<Colonist['soldier']>;
  return stationedAt(s, settlementId)
    .filter((c) => hasArrived(c, minute) && !taken.has(c.id))
    .sort(
      (a, b) =>
        Number(isWounded(rec(a), minute)) - Number(isWounded(rec(b), minute)) ||
        soldierStrength(rec(b), minute) - soldierStrength(rec(a), minute) ||
        a.id.length - b.id.length ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .slice(0, MAX_SQUAD);
}

/** What a stationed soldier adds to a hex: full on the centre and its ring, half one ring further, nothing beyond. */
export function stationShare(settlement: Settlement, key: string): number {
  const at = parseHexKey(key);
  if (!at) return 0;
  const d = hexDistance(settlement, at);
  if (d <= STATION_FULL_RADIUS) return 1;
  return d <= STATION_HALF_RADIUS ? STATION_FAR_FACTOR : 0;
}

/** Is a strike on this settlement's land in its warning or fighting (so its garrison is fixed until it is over)? */
export function strikeAt(s: Pick<ColonyState, 'aegis' | 'eden'>, settlementId: string): boolean {
  return s.aegis.attacks.some((x) => {
    if (x.status === 'waiting' || x.hex === null) return false;
    const at = parseHexKey(x.hex);
    return !!at && ownerOf(s.eden, at.q, at.r)?.id === settlementId;
  });
}

export interface GarrisonParts {
  militia: number;
  soldiers: number;
  wall: number;
  turret: number;
  /** What the story adds (Hold the Landfall's sacrifice). */
  story: number;
  total: number;
}

/**
 * The garrison of a held hex at `minute`, by source. Zero parts for a hex nobody holds. `crewed` may be passed when
 * the caller already worked out which of the settlement's improvements are crewed, and `defenders` the soldiers
 * that count (otherwise the settlement's best `MAX_SQUAD` who have reached their post).
 */
export function hexGarrison(
  s: ColonyState,
  key: string,
  minute: number = s.minute,
  crewed?: ReadonlySet<string>,
  defenders?: readonly Colonist[],
): GarrisonParts {
  const at = parseHexKey(key);
  const owner = at ? ownerOf(s.eden, at.q, at.r) : undefined;
  if (!owner) return { militia: 0, soldiers: 0, wall: 0, turret: 0, story: 0, total: 0 };
  const pop = settlementPops(s.colonists).get(owner.id) ?? 0;
  const militia = MILITIA_BASE + MILITIA_PER_COLONIST * pop;
  const share = stationShare(owner, key);
  let soldiers = 0;
  for (const c of defenders ?? defendersAt(s, owner.id, minute)) {
    soldiers += soldierStrength(c.soldier as NonNullable<Colonist['soldier']>, minute) * share;
  }
  let wall = 0;
  let turret = 0;
  const h = edenIndex(s.eden).get(key);
  if (h?.improvement !== undefined) {
    const def = getImprovementDef(h.improvement);
    if (def.garrison !== undefined) {
      // Fortress Settlements (M4a): walls and crewed turrets count 50% more.
      const g = Math.round(def.garrison * fortressFactor(s));
      if (def.crew === undefined) wall = g;
      else if ((crewed ?? crewOf(s, owner)).has(key)) turret = g;
    }
  }
  const hold = s.campaign.hold;
  const story = hold?.status === 'running' && hold.hex === key ? hold.bonus : 0;
  return {
    militia,
    soldiers: Math.round(soldiers),
    wall,
    turret,
    story,
    total: Math.round(militia + soldiers + wall + turret + story),
  };
}

/**
 * Local pressure on a hex: 1, plus `FOUNDRY_PRESSURE_STEP` for each hex of closeness to every Foundry within
 * `FOUNDRY_REACH` (a Foundry the player has destroyed is gone from the map). The Alert itself sets the size of the
 * force, so it is the same for every hex and does not change which one is weakest.
 */
export function localPressure(s: Pick<ColonyState, 'eden'>, key: string): number {
  const at = parseHexKey(key);
  if (!at) return 1;
  let pressure = 1;
  for (const h of s.eden.hexes) {
    if (h.feature !== 'foundry') continue;
    const d = hexDistance(h, at);
    if (d <= FOUNDRY_REACH) pressure += (FOUNDRY_REACH + 1 - d) * FOUNDRY_PRESSURE_STEP;
  }
  return pressure;
}

export interface Weakness {
  hex: string;
  garrison: number;
  pressure: number;
  /** garrison / pressure: lower is weaker. */
  score: number;
  centre: boolean;
}

/**
 * Every held hex that can be hit, weakest first: by garrison against local pressure, then non-centres before
 * centres, then by key. Hexes in `skip` (already under attack) and Contested hexes are left out.
 */
export function weakestHexes(s: ColonyState, skip: ReadonlySet<string> = new Set()): Weakness[] {
  const out: Weakness[] = [];
  const index = edenIndex(s.eden);
  const centres = new Set(s.eden.settlements.map(settlementKey));
  for (const st of s.eden.settlements) {
    const crewed = crewOf(s, st);
    const defenders = defendersAt(s, st.id, s.minute);
    for (const key of st.held) {
      if (skip.has(key) || index.get(key)?.contested !== undefined) continue;
      const garrison = hexGarrison(s, key, s.minute, crewed, defenders).total;
      const pressure = localPressure(s, key);
      out.push({
        hex: key,
        garrison,
        pressure,
        score: garrison / pressure,
        centre: centres.has(key),
      });
    }
  }
  return out.sort(
    (a, b) =>
      a.score - b.score ||
      Number(a.centre) - Number(b.centre) ||
      (a.hex < b.hex ? -1 : a.hex > b.hex ? 1 : 0),
  );
}
