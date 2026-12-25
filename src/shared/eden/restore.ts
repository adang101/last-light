/** Ash Restoration (M4f): may this hex be restored now? One place for the action and the hex sheet. */
import { RESTORE_COST_ALLOYS } from '../../data/eden/balance';
import type { ColonyErrorKey, ColonyState } from '../colony/types';
import { hasNode } from '../research/effects';
import { hexKey, neighbours } from './hex';
import { aegisZoneKeys, edenIndex, heldKeys, hexAt } from './rules';

export function restoreRefusal(s: ColonyState, key: unknown): ColonyErrorKey | null {
  if (!hasNode(s, 'ash_restoration')) return 'colony.error.restore_locked';
  const h = hexAt(edenIndex(s.eden), key);
  if (!h) return 'colony.error.eden_bad_hex';
  if (!h.revealed) return 'colony.error.eden_not_revealed';
  if (h.restoring !== undefined) return 'colony.error.restore_busy';
  if (h.terrain !== 'ash' || h.feature !== undefined) return 'colony.error.restore_not_ash';
  const at = hexKey(h.q, h.r);
  if (s.eden.settlements.some((x) => x.job?.hex === at)) return 'colony.error.eden_hex_blocked';
  // Held land, or the edge of it.
  const held = heldKeys(s.eden);
  if (!held.has(at) && !neighbours(h).some((n) => held.has(hexKey(n.q, n.r)))) {
    return 'colony.error.eden_outside_border';
  }
  if (aegisZoneKeys(s.eden.hexes).has(at)) return 'colony.error.eden_aegis_zone';
  if (s.resources.alloys < RESTORE_COST_ALLOYS) return 'colony.error.cannot_afford';
  return null;
}
