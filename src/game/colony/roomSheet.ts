/**
 * The room sheet's rows with the vault's words in them (M3e part 4): the plain room rows (`roomRows`) with the room's
 * incidents, damage, repair, Medbay beds, Shield Array charges and the Overclock note put in under its description.
 */
import type { ColonyState } from '../../shared/colony';
import { labRows } from '../research/researchModel';
import { roomRows } from './colonyText';
import type { Row } from './colonyText';
import { incidentRows, overclockRows } from './incidentModel';
import { soldierRoomSheet } from '../soldiers/armoryModel';

/** Rows that stay at the head of the sheet: the title, the tier line and the description. */
const HEAD: ReadonlySet<Row['kind']> = new Set(['title', 'sub', 'dim']);

export function roomSheetRows(state: ColonyState, roomId: string, minute: number): Row[] | null {
  const base = roomRows(state, roomId);
  if (!base) return null;
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return base;
  const extra = incidentRows(state, room, minute);
  const tail = [
    ...overclockRows(room),
    ...(room.type === 'lab' ? labRows(state) : []),
    ...(soldierRoomSheet(state, room, minute)?.rows ?? []),
  ];
  let at = 0;
  while (at < base.length && HEAD.has(base[at]!.kind)) at++;
  return [...base.slice(0, at), ...extra, ...base.slice(at), ...tail];
}
