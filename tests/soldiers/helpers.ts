import { addRoom, staff, uniformColony } from '../colony/helpers';
import { must } from '../eden/helpers';
import type { ClassId } from '../../src/shared/types';
import type { ColonyState, RoomTypeId, SoldierRecord } from '../../src/shared/colony/types';

/** A colony with a base and an enlisted squad, and rooms laid by hand: `rooms` are [type, tier]. */
export function soldierColony(
  rooms: readonly (readonly [RoomTypeId, 1 | 2 | 3])[] = [],
  classes: readonly ClassId[] = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic'],
  seed = 1,
  minute = 0,
): { s: ColonyState; ids: string[] } {
  let s = staff(staff(uniformColony(seed, minute), 'reactor'), 'hydroponics');
  s = must(s, { type: 'found', q: 0, r: 0 });
  const ids: string[] = [];
  for (const classId of classes) {
    const c = s.colonists.find((x) => !x.soldier && x.settlementId === null && x.roomId === null)!;
    s = must(s, { type: 'enlist', colonistId: c.id, classId });
    ids.push(c.id);
  }
  rooms.forEach(([type, tier], i) => {
    addRoom(s, type, 2 + Math.floor(i / 6), (i % 6) * 2, 2, { tier });
  });
  s.resources.alloys = 20000;
  s.resources.salvage = 200;
  s.resources.data = 2000;
  return { s, ids };
}

export const rec = (s: ColonyState, id: string): SoldierRecord => {
  const r = s.colonists.find((c) => c.id === id)?.soldier;
  if (!r) throw new Error(`${id} is no soldier`);
  return r;
};

export { must };
