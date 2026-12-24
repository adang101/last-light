/** Creating and copying the ground war's state (M4e). Kept free of rules so the colony state can import it. */
import type { GroundState } from '../colony/types';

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

/** Drop what a stored `runs` should not hold: it must be hex keys with whole, non-negative counts. */
export function cleanRuns(g: GroundState): GroundState {
  const raw: unknown = g.runs;
  if (raw === undefined) return g;
  const entries =
    raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? Object.entries(raw) : [];
  const good = entries.filter(
    ([k, v]) => /^-?\d+,-?\d+$/.test(k) && Number.isSafeInteger(v) && (v as number) > 0,
  ) as [string, number][];
  if (good.length === entries.length && entries.length > 0) return g;
  const rest = { ...g };
  delete rest.runs;
  return good.length > 0 ? { ...rest, runs: Object.fromEntries(good) } : rest;
}
