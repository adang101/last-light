import { PRESET_SLOTS } from '../../data/soldiers/balance';
import type { MilitaryState } from '../colony/types';

/** An empty armory, no crafting, no presets and both hull rooms at tier 1 (a new colony, and a v5 save after migration). */
export function newMilitary(): MilitaryState {
  return {
    armory: {},
    queue: [],
    presets: Array.from({ length: PRESET_SLOTS }, () => null),
    hull: { shuttle_bay: { tier: 1 }, cryo_bay: { tier: 1 } },
  };
}

export function cloneMilitary(m: MilitaryState): MilitaryState {
  return {
    armory: { ...m.armory },
    queue: m.queue.map((j) => ({ ...j })),
    presets: m.presets.map((p) => (p ? [...p] : null)),
    hull: {
      shuttle_bay: cloneHull(m.hull.shuttle_bay),
      cryo_bay: cloneHull(m.hull.cryo_bay),
    },
  };
}

const cloneHull = (h: MilitaryState['hull']['shuttle_bay']) => {
  const out = { ...h };
  if (h.upgrading) out.upgrading = { ...h.upgrading };
  if (h.thawing) out.thawing = { ...h.thawing };
  return out;
};
