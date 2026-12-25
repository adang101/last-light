/** A battle's setup from a colony state: which rooms and people take part, and the hull. Never changes the colony. */
import { getRoomDef } from '../../data/colony/rooms';
import { TRAITS } from '../../data/colony/traits';
import { ENEMIES } from '../../data/shipbattle/enemies';
import {
  FULL,
  HULL_BASE,
  HULL_MAX_ROOMS,
  HULL_PER_ROOM,
  MAX_CREW,
  MAX_ROOMS,
  ROOM_ROLE,
  SKILL_NORM,
  SPARE_HANDS,
  WING_SIZE,
  WORTH_MAX,
  WORTH_MIN,
} from '../../data/shipbattle/balance';
import { isAboard } from '../colony/colonists';
import type { Colonist, ColonyState, Room, SkillId } from '../colony/types';
import { isInjured, integrityOf } from '../vault/rooms';
import { holdsOf } from './ship';
import type { EnemyId, SetupPerson, SetupRoom, ShipBattleSetup, Worth } from './types';

const numeric = (id: string): number => Number(id.slice(1)) || 0;

function setupRoom(r: Room): SetupRoom {
  // A room still being built has no working system, but it is there and can burn.
  const standing = !r.construction || r.construction.kind !== 'build';
  return {
    id: r.id,
    type: r.type,
    role: standing ? (ROOM_ROLE[r.type] ?? 'shelter') : 'shelter',
    tier: r.tier,
    layer: r.layer,
    x: r.x,
    cells: r.cells,
    integrity: Math.max(0, Math.min(FULL, Math.round(integrityOf(r) * 10))),
  };
}

function worthOf(c: Colonist, room: Pick<SetupRoom, 'type'> | undefined): Worth {
  const trait =
    room !== undefined &&
    getRoomDef(room.type).skill !== undefined &&
    c.traits.some((id) => TRAITS.find((t) => t.id === id)?.doublesIn === room.type);
  const of = (skill: SkillId): number => {
    const own = room && getRoomDef(room.type).skill === skill && trait ? 2 : 1;
    return Math.max(WORTH_MIN, Math.min(WORTH_MAX, (c.skills[skill] / SKILL_NORM) * own));
  };
  return {
    command: of('command'),
    engineering: of('engineering'),
    combat: of('combat'),
    medicine: of('medicine'),
  };
}

export interface SetupOptions {
  /** Kindling craft aboard; absent: what the enemy's data gives. */
  wing?: number;
}

/**
 * The battle this colony would fight. Of the crew aboard and well, everyone at a post stands in their room, soldiers
 * in the Barracks, and `SPARE_HANDS` of the idle wait in Quarters as a damage party; the other idle stay below.
 */
export function shipBattleSetup(
  colony: ColonyState,
  enemy: EnemyId,
  opts: SetupOptions = {},
): ShipBattleSetup {
  const def = ENEMIES[enemy];
  const rooms = [...colony.rooms]
    .sort((a, b) => numeric(a.id) - numeric(b.id))
    .slice(0, MAX_ROOMS)
    .map(setupRoom);
  const count = new Map<string, number>(rooms.map((r) => [r.id, 0]));
  const hasSpace = (r: SetupRoom): boolean => (count.get(r.id) as number) < holdsOf(r);
  const posted = (c: Colonist): boolean => c.roomId !== null && count.has(c.roomId);
  const barracks = rooms.some((r) => r.role === 'barracks');
  const stationed = (c: Colonist): boolean => posted(c) || (barracks && c.soldier?.active === true);
  const well = colony.colonists
    .filter((c) => isAboard(colony, c) && !isInjured(c, colony.minute))
    .sort((a, b) => Number(stationed(b)) - Number(stationed(a)) || numeric(a.id) - numeric(b.id));
  const able = well.slice(0, well.filter(stationed).length + SPARE_HANDS).slice(0, MAX_CREW);
  const crew: SetupPerson[] = [];
  for (const c of able) {
    const soldier = c.soldier?.active === true;
    const own = c.roomId === null ? undefined : rooms.find((r) => r.id === c.roomId);
    const wanted = [
      own,
      ...(soldier ? rooms.filter((r) => r.role === 'barracks') : []),
      ...rooms.filter((r) => r.type === 'quarters'),
      ...rooms.filter((r) => r.role === 'shelter'),
      ...rooms,
    ];
    const room = wanted.find((r) => r !== undefined && hasSpace(r));
    if (!room) continue; // no room left anywhere: they stay below
    count.set(room.id, (count.get(room.id) as number) + 1);
    crew.push({
      id: c.id,
      givenKey: c.givenKey,
      familyKey: c.familyKey,
      roomId: room.id,
      soldier,
      worth: worthOf(c, room),
    });
  }
  const hullMax = HULL_BASE + HULL_PER_ROOM * Math.min(HULL_MAX_ROOMS, rooms.length);
  return {
    enemy,
    rooms,
    crew,
    hullMax,
    hull: Math.max(1, Math.round((hullMax * def.emberHull) / 100)),
    wing: Math.max(0, Math.min(WING_SIZE, Math.trunc(opts.wing ?? def.wing) || 0)),
  };
}
