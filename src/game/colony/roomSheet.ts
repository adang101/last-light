/**
 * The room sheet's rows with the vault's words in them (M3e part 4): the plain room rows (`roomRows`) with the room's
 * incidents, damage, repair, Medbay beds, Shield Array charges and the Overclock note put in under its description.
 */
import type { ColonyState } from '../../shared/colony';
import { labRows } from '../research/researchModel';
import { roomRows } from './colonyText';
import { colonyKeys } from './art';
import type { Row } from './colonyText';
import { incidentRows, overclockRows } from './incidentModel';
import { soldierRoomSheet } from '../soldiers/armoryModel';
import { groundRoomRows } from '../ground/groundModel';
import { t } from '../../i18n';
import { memorialWall } from '../../shared/vault/view';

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
    ...groundRoomRows(state, room, minute),
    ...(room.type === 'chapel' && !room.construction ? chapelRows(state) : []),
  ];
  let at = 0;
  while (at < base.length && HEAD.has(base[at]!.kind)) at++;
  return [...base.slice(0, at), ...extra, ...base.slice(at), ...tail];
}

/** The Chapel's section: how many are on the Memorial Wall and how to read it. */
function chapelRows(state: ColonyState): Row[] {
  const wall = memorialWall(state);
  return [
    { kind: 'head', text: t('ui.ship.memorial') },
    {
      kind: 'kv',
      text: t('ui.ship.memorial_lost'),
      value: String(state.vault.fallen.length),
      art: { key: colonyKeys.defenseIcon('fallen') },
    },
    { kind: 'dim', text: t(wall.available ? 'ui.ship.memorial_hint' : 'ui.ship.memorial_none') },
  ];
}
