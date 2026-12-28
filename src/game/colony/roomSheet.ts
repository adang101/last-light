/**
 * The room sheet's rows with the vault's words in them (M3e part 4): the plain room rows (`roomRows`) with the room's
 * incidents, damage, repair, Medbay beds, Shield Array charges and the Overclock note put in under its description.
 */
import { gesture } from '../ui/pointer';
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
import { REACTIVATION_PERCENT } from '../../data/vault/balance';
import type { Room } from '../../shared/colony';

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
  const rows = [...base.slice(0, at), ...extra, ...base.slice(at), ...tail];
  return actTwoRoom(state, room, rows);
}

/**
 * The Rec Deck and the Precursor Vault (M4f): their icon on the title, what each does, and for the Vault its
 * reactivation surge and what to do about it (the warning at the head while one is on).
 */
function actTwoRoom(state: ColonyState, room: Room, rows: Row[]): Row[] {
  if (room.type !== 'rec_deck' && room.type !== 'precursor_vault') return rows;
  const art = { key: colonyKeys.regionIcon(`room.${room.type}`) };
  const [title, ...rest] = rows.map((r, i): Row => (i === 0 ? { ...r, art } : r));
  if (room.type === 'rec_deck') {
    return [title!, ...rest, { kind: 'dim', text: t('ui.rec_deck.note') }];
  }
  const surging = state.vault.incidents.some((i) => i.roomId === room.id && i.kind === 'surge');
  const woken: Row[] = surging ? [{ kind: 'warn', text: t('ui.vault_room.woken') }] : [];
  return [
    title!,
    ...woken,
    ...rest,
    { kind: 'head', text: t('ui.vault_room.head') },
    { kind: 'dim', text: t('ui.vault_room.surge', { percent: REACTIVATION_PERCENT }) },
  ];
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
    {
      kind: 'dim',
      text: gesture(wall.available ? 'ui.ship.memorial_hint' : 'ui.ship.memorial_none'),
    },
  ];
}
