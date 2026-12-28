/**
 * What stands in the Ember's Hangars while she fights (pure): `hangarBays` of the colony that fights, as its caller hands it
 * over, less the Kindlings that have flown.
 */
import { hangarBays, wrecksLying, type HangarBay } from '../../shared/hangar/rules';
import type { ColonyState } from '../../shared/colony/types';

/** Where the colony's craft are as the battle begins. */
export interface Aboard {
  bays: readonly HangarBay[];
  /** The Kindlings that still lie burnt in the forward hangars. */
  wrecks: readonly number[];
}
export const aboardOf = (s: ColonyState): Aboard => ({
  bays: hangarBays(s),
  wrecks: wrecksLying(s),
});

/** The Kindlings (1 or 2) that fly when a wing of `wing` is launched: those ready for it, K-01 first. */
export const flyers = (bays: readonly HangarBay[], wing: number): number[] =>
  bays
    .flatMap((b) => b.craft)
    .flatMap((c) => (c.kind === 'kindling' && c.state === 'ready' && c.no !== null ? [c.no] : []))
    .sort((a, b) => a - b)
    .slice(0, Math.max(0, wing));

/** Is this craft of a Hangar out with the wing? What is drawn in the sky is not drawn in its bay too. */
export const isOut = (craftId: string, out: readonly number[]): boolean =>
  out.some((no) => craftId === `k${no}`);
