/** The ships a development link can fight with (three are the ideas of tests/shipbattle/ships.ts). */
import { createColony } from '../../shared/colony/state';
import { autoAssignColonists } from '../../shared/colony/autoassign';
import { generateColonists } from '../../shared/colony/colonists';
import { Rng } from '../../shared/rng';
import type { ColonyState, RoomTypeId, Tier } from '../../shared/colony/types';

type Plan = readonly [RoomTypeId, layer: number, x: number, cells: number, tier: Tier];

const PLANS: Readonly<Record<'weak' | 'normal' | 'strong' | 'hangar', readonly Plan[]>> = {
  weak: [],
  normal: [
    ['barracks', 1, 4, 2, 1],
    ['mine_shaft', 1, 6, 1, 1],
    ['lab', 0, 3, 1, 1],
    ['medbay', 0, 4, 1, 1],
    ['mess_hall', 0, 5, 2, 1],
  ],
  strong: [
    ['barracks', 1, 4, 2, 2],
    ['mine_shaft', 1, 6, 2, 2],
    ['lab', 0, 3, 1, 2],
    ['medbay', 0, 4, 1, 2],
    ['point_defense', 0, 5, 2, 2],
    ['mess_hall', 2, 0, 2, 1],
    ['quarters', 2, 2, 2, 2],
  ],
  // the normal ship once K-01 flies again: the section where her wreck lay is cleared (the Storage Depot stands there), and
  // she is in a Hangar with a Lantern over her
  hangar: [
    ['barracks', 1, 4, 2, 1],
    ['mine_shaft', 1, 6, 1, 1],
    ['lab', 0, 3, 1, 1],
    ['medbay', 0, 4, 1, 1],
    ['mess_hall', 0, 5, 2, 1],
    ['hangar', 0, 8, 2, 3],
    ['storage_depot', 0, 10, 1, 1],
  ],
};

export type DevShipId = keyof typeof PLANS;
export const isDevShip = (v: unknown): v is DevShipId =>
  typeof v === 'string' && Object.hasOwn(PLANS, v);

export function devColony(id: DevShipId, seed = 1): ColonyState {
  const s = createColony(seed, 0);
  for (const [type, layer, x, cells, tier] of PLANS[id])
    s.rooms.push({ id: `r${s.nextId++}`, type, layer, x, cells, tier, tray: 0, powered: true });
  if (id === 'strong') {
    const reactor = s.rooms.find((r) => r.type === 'reactor');
    if (reactor) reactor.tier = 2;
    s.layersOpen = 3;
    s.colonists.push(...generateColonists(new Rng(seed + 1), 10, s.nextId));
    s.nextId += 10;
  }
  if (id === 'hangar') {
    s.layersOpen = 3;
    s.sectionsOpen = 1;
    s.hangar.craft.push({ id: 'c1', kind: 'lantern', post: 'cargo', until: 0 });
    for (const k of s.hangar.kindlings) if (k.no === 1) k.status = 'ready';
  }
  for (const c of s.colonists) c.roomId = null;
  autoAssignColonists(s);
  return s;
}
