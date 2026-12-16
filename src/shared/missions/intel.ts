import { INTEL_FULL_MINUTES } from '../../data/missions/balance';
import { SENSOR_MAST_SIGHT } from '../../data/eden/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { hexDistance, parseHexKey } from '../eden/hex';
import type { ColonyState, IntelLevel } from '../colony/types';

/**
 * Intel on a hex at `minute` (bible: "Auto-resolve and manual play"): Full when a Scout mission finished on it in
 * the last 24 hours; Partial when it was scouted longer ago or lies within 3 of a finished Sensor Mast; else None.
 */
export function intelOf(
  s: Pick<ColonyState, 'intel' | 'eden'>,
  key: string,
  minute: number,
): IntelLevel {
  const at = s.intel[key];
  if (at !== undefined) return minute - at < INTEL_FULL_MINUTES ? 'full' : 'partial';
  const a = parseHexKey(key);
  if (!a) return 'none';
  for (const h of s.eden.hexes) {
    if (h.improvement === undefined || !getImprovementDef(h.improvement).reveals) continue;
    if (hexDistance(h, a) <= SENSOR_MAST_SIGHT) return 'partial';
  }
  return 'none';
}
