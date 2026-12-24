/** Chapter goals, checked from the state (never from a log): each gives its progress and whether it is met right now. */
import { getRoomDef, slotsOf, takesCrew } from '../../data/colony/rooms';
import { CREWED_NEEDED, STAFFED_SHARE } from '../../data/campaign/balance';
import type { GoalDef } from '../../data/campaign/chapters';
import { HELD_RING_RADIUS } from '../../data/eden/balance';
import type { ColonyState, Room } from '../colony/types';
import { hexDistance, hexKey, parseHexKey } from '../eden/hex';
import { linkedGroups } from '../eden/roads';
import { hasFlag } from './state';
import { crewOf, edenIndex, heldKeys } from '../eden/rules';
import { isWrecked } from '../vault/rooms';

export interface GoalProgress {
  have: number;
  need: number;
  done: boolean;
}

const once = (met: boolean): GoalProgress => ({ have: met ? 1 : 0, need: 1, done: met });
const standing = (r: Room): boolean => !r.construction && !isWrecked(r);

/** Crew places aboard (rooms that are standing and take crew), and how many are filled. */
export function crewPlaces(s: ColonyState): { slots: number; filled: number } {
  let slots = 0;
  let filled = 0;
  for (const r of s.rooms) {
    const def = getRoomDef(r.type);
    if (!standing(r) || !takesCrew(def)) continue;
    const n = slotsOf(def, r.cells);
    slots += n;
    filled += Math.min(n, s.colonists.filter((c) => c.roomId === r.id && !c.building).length);
  }
  return { slots, filled };
}

/** Finished, crewed Farms, Mines and Dig Sites across the settlements. */
export function crewedCount(s: ColonyState): number {
  const index = edenIndex(s.eden);
  let n = 0;
  for (const st of s.eden.settlements) {
    const crewed = crewOf(s, st);
    for (const key of crewed) {
      const imp = index.get(key)?.improvement;
      if (imp === 'farm' || imp === 'mine' || imp === 'dig_site') n++;
    }
  }
  return n;
}

/** A finished Mine on held land beyond the founding ring. */
export function hasNewMine(s: ColonyState): boolean {
  const index = edenIndex(s.eden);
  return s.eden.settlements.some((st) =>
    st.held.some((key) => {
      const at = parseHexKey(key);
      return (
        at !== null &&
        index.get(key)?.improvement === 'mine' &&
        hexDistance(st, at) > HELD_RING_RADIUS
      );
    }),
  );
}

export function goalProgress(s: ColonyState, goal: GoalDef): GoalProgress {
  const c = s.campaign;
  switch (goal.kind) {
    case 'restored':
    case 'built': {
      const have = goal.rooms.filter((t) =>
        s.rooms.some((r) => r.type === t && standing(r)),
      ).length;
      return { have, need: goal.rooms.length, done: have >= goal.rooms.length };
    }
    case 'founded': {
      const have = Math.min(1, s.eden.settlements.length);
      return { have, need: 1, done: have >= 1 };
    }
    case 'story': {
      const home =
        goal.orKindling !== undefined &&
        s.kindlings.wing.some((k) => k.no === goal.orKindling && k.status === 'recovered');
      return once(c.won.includes(goal.story) || home);
    }
    case 'staffed': {
      const { slots, filled } = crewPlaces(s);
      const need = Math.ceil(slots * STAFFED_SHARE);
      return { have: filled, need, done: slots > 0 && filled >= need };
    }
    case 'crewed': {
      const have = crewedCount(s);
      const need = goal.need ?? CREWED_NEEDED;
      return { have: Math.min(have, need), need, done: have >= need };
    }
    case 'new_mine': {
      const have = hasNewMine(s) ? 1 : 0;
      return { have, need: 1, done: have === 1 };
    }
    case 'stock': {
      const have = Math.floor(s.resources[goal.resource]);
      return { have: Math.min(have, goal.need), need: goal.need, done: have >= goal.need };
    }
    case 'population': {
      const have = s.colonists.length;
      return { have: Math.min(have, goal.need), need: goal.need, done: have >= goal.need };
    }
    case 'choice': {
      const have = c.choices[goal.choice] !== undefined ? 1 : 0;
      return { have, need: 1, done: have === 1 };
    }
    case 'held_feature': {
      const nodes = s.eden.hexes.filter((h) => h.feature === goal.feature);
      const held = heldKeys(s.eden);
      const met = nodes.length === 0 || nodes.some((h) => held.has(hexKey(h.q, h.r)));
      return once(met);
    }
    case 'linked': {
      const together = Math.max(0, ...linkedGroups(s.eden).map((g) => g.length));
      return { have: Math.min(2, together), need: 2, done: together >= 2 };
    }
    case 'flag':
      return once(hasFlag(c, goal.flag));
    case 'vigil_silent':
      return once(!s.vault.vigils.some((v) => v.id === goal.vigil && v.active));
    case 'research':
      return once(s.research.done.includes(goal.node));
    case 'restored_ash': {
      const restored = s.eden.hexes.some((h) => h.restored === true);
      const possible = s.eden.hexes.some((h) => h.terrain === 'ash' && h.feature === undefined);
      return once(restored || !possible);
    }
  }
}
