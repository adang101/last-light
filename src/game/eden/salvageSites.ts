/**
 * Which hexes yield Precursor salvage right now (M4a), for the war table's salvage-site decal: a crewed Dig Site and a
 * held Fabrication vault, neither contested (the same test `stepSalvage` in the rules runs each hour). Pure.
 */
import type { EdenHex } from '../../shared/colony/types';
import { hexKey } from '../../shared/eden/hex';
import type { CrewPips } from './mapPlan';

export function salvageSites(
  hexes: readonly EdenHex[],
  held: ReadonlySet<string>,
  crew: ReadonlyMap<string, CrewPips>,
): Set<string> {
  const out = new Set<string>();
  for (const h of hexes) {
    if (!h.revealed || h.contested !== undefined) continue;
    const key = hexKey(h.q, h.r);
    if (h.improvement === 'dig_site') {
      if (crew.get(key)?.crewed === true) out.add(key);
    } else if (h.feature === 'vault' && held.has(key)) {
      out.add(key);
    }
  }
  return out;
}
