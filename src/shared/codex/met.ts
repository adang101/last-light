/**
 * The Aegis units the colony has met (M4h: the Codex's files). Kept as a sorted list of unit ids, added to at the
 * minute a squad reaches a garrison or a force reaches held land, so one jump and many steps give the same list.
 * Optional on the state: a save from before it loads without it.
 */
import type { ColonyState } from '../colony/types';

export function meetUnits(s: Pick<ColonyState, 'met'>, ids: readonly string[]): void {
  const fresh = ids.filter((id) => !s.met?.includes(id));
  if (fresh.length === 0) return;
  s.met = [...new Set([...(s.met ?? []), ...fresh])].sort();
}
