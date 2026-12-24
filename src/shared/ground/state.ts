/** Creating and copying the ground war's state (M4e). Kept free of rules so the colony state can import it. */
import type { GroundState, MissionKind } from '../colony/types';
import { MODIFIERS_FOR } from '../../data/missions/modifiers';

export const newGround = (): GroundState => ({
  charge: 0,
  chargeProgress: 0,
  drops: [],
  repair: [],
});

export const cloneGround = (g: GroundState): GroundState => ({
  ...g,
  drops: [...g.drops],
  ...(g.runs ? { runs: { ...g.runs } } : {}),
  repair: g.repair.map((r) => ({ ...r })),
});

/** The key `runs` counts under: a hex and a kind, so one kind's missions never move on what another rolls there. */
export const runKey = (kind: MissionKind, hex: string): string => `${hex}:${kind}`;

/**
 * Keep what a stored `runs` should hold: `hex:kind` keys with whole, positive counts, so at most one a kind for each hex.
 * A count saved for a bare hex (before the kinds were counted apart) is given to every kind there, so what each one was
 * going to roll stands.
 */
export function cleanRuns(g: GroundState): GroundState {
  const raw: unknown = g.runs;
  if (raw === undefined) return g;
  const entries =
    raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : [];
  const kinds = Object.keys(MODIFIERS_FOR) as MissionKind[];
  const good: Record<string, number> = {};
  let changed = entries.length === 0;
  for (const [k, v] of entries) {
    const at = /^(-?\d+,-?\d+)(?::([a-z]+))?$/.exec(k);
    const kind = at?.[2] as MissionKind | undefined;
    if (!at || !Number.isSafeInteger(v) || (v as number) <= 0) changed = true;
    else if (kind === undefined) {
      changed = true;
      for (const x of kinds) good[runKey(x, at[1]!)] ??= v as number;
    } else if (kinds.includes(kind)) good[k] = v as number;
    else changed = true;
  }
  if (!changed) return g;
  const rest = { ...g };
  delete rest.runs;
  return Object.keys(good).length > 0 ? { ...rest, runs: good } : rest;
}
