/** The three ships the ship-battle tests and the balance harness fight with. */
import { createColony } from '../../src/shared/colony/state';
import { autoAssignColonists } from '../../src/shared/colony/autoassign';
import { generateColonists } from '../../src/shared/colony/colonists';
import { Rng } from '../../src/shared/rng';
import type { ColonyState, RoomTypeId, Tier } from '../../src/shared/colony/types';

type Plan = readonly [RoomTypeId, layer: number, x: number, cells: number, tier: Tier];

/** The prologue's ship: the starting rooms, with the Reactor lit. */
const WEAK: readonly Plan[] = [];
/** Around the end of Act I. */
const NORMAL: readonly Plan[] = [
  ['barracks', 1, 4, 2, 1],
  ['mine_shaft', 1, 6, 1, 1],
  ['lab', 0, 3, 1, 1],
  ['medbay', 0, 4, 1, 1],
  ['mess_hall', 0, 5, 2, 1],
];
/** A grown ship: the same rooms and Point Defense, better built. */
const STRONG: readonly Plan[] = [
  ['barracks', 1, 4, 2, 2],
  ['mine_shaft', 1, 6, 2, 2],
  ['lab', 0, 3, 1, 2],
  ['medbay', 0, 4, 1, 2],
  ['point_defense', 0, 5, 2, 2],
  ['mess_hall', 2, 0, 2, 1],
  ['quarters', 2, 2, 2, 2],
];

export type ShipId = 'weak' | 'normal' | 'strong';
export const SHIP_IDS: readonly ShipId[] = ['weak', 'normal', 'strong'];

export function shipColony(id: ShipId, seed = 1): ColonyState {
  const s = createColony(seed, 0);
  const extra = { weak: WEAK, normal: NORMAL, strong: STRONG }[id];
  for (const [type, layer, x, cells, tier] of extra) {
    s.rooms.push({
      id: `r${s.nextId++}`,
      type,
      layer,
      x,
      cells,
      tier,
      tray: 0,
      powered: true,
    });
  }
  if (id === 'strong') {
    const reactor = s.rooms.find((r) => r.type === 'reactor');
    if (reactor) reactor.tier = 2;
    s.layersOpen = 3;
    // A ship this big has woken more people than it started with.
    const rng = new Rng(seed + 1);
    s.colonists.push(...generateColonists(rng, 10, s.nextId));
    s.nextId += 10;
  }
  for (const c of s.colonists) c.roomId = null;
  autoAssignColonists(s);
  return s;
}
