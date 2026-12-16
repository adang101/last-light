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
  STATION_RADIUS,
} from '../../data/aegis/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import type { Colonist, ColonyState, Settlement } from '../colony/types';
import { hexDistance, parseHexKey } from '../eden/hex';
import { crewOf, edenIndex, ownerOf, settlementKey, settlementPops } from '../eden/rules';
import { soldierStrength } from '../missions/squad';

/** The soldiers stationed at a settlement, in colonist order (wounded ones included: they count half). */
export function stationedAt(s: Pick<ColonyState, 'colonists'>, settlementId: string): Colonist[] {
  return s.colonists.filter((c) => c.soldier?.active && c.soldier.stationedAt === settlementId);
}

/** What a stationed soldier adds to a hex: full strength near the centre, half beyond `STATION_RADIUS`. */
function stationShare(settlement: Settlement, key: string): number {
  const at = parseHexKey(key);
  if (!at) return 0;
  return hexDistance(settlement, at) <= STATION_RADIUS ? 1 : STATION_FAR_FACTOR;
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
 * the caller already worked out which of the settlement's improvements are crewed.
 */
export function hexGarrison(
  s: ColonyState,
  key: string,
  minute: number = s.minute,
  crewed?: ReadonlySet<string>,
): GarrisonParts {
  const at = parseHexKey(key);
  const owner = at ? ownerOf(s.eden, at.q, at.r) : undefined;
  if (!owner) return { militia: 0, soldiers: 0, wall: 0, turret: 0, story: 0, total: 0 };
  const pop = settlementPops(s.colonists).get(owner.id) ?? 0;
  const militia = MILITIA_BASE + MILITIA_PER_COLONIST * pop;
  const share = stationShare(owner, key);
  let soldiers = 0;
  for (const c of stationedAt(s, owner.id)) {
    soldiers += soldierStrength(c.soldier as NonNullable<Colonist['soldier']>, minute) * share;
  }
  let wall = 0;
  let turret = 0;
  const h = edenIndex(s.eden).get(key);
  if (h?.improvement !== undefined) {
    const def = getImprovementDef(h.improvement);
    if (def.garrison !== undefined) {
      if (def.crew === undefined) wall = def.garrison;
      else if ((crewed ?? crewOf(s, owner)).has(key)) turret = def.garrison;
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
    for (const key of st.held) {
      if (skip.has(key) || index.get(key)?.contested !== undefined) continue;
      const garrison = hexGarrison(s, key, s.minute, crewed).total;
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
