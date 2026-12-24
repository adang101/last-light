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
  repair: g.repair.map((r) => ({ ...r })),
});
