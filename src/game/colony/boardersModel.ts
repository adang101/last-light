/**
 * Boarders on a room's sheet and the arming list (pure, M4c): how strong the party is, who answers it armed and
 * unarmed, when it cuts through to the next room, and the crew the player may ask the Armory to arm first. Numbers
 * come from `boardersInRoom` and the arming rules in `src/shared/vault`; nothing here changes the state.
 */
import { ARMED_BOARDER_MULT, ARMED_INJURY_PERCENT, INCIDENTS } from '../../data/vault/balance';
import { t } from '../../i18n';
import type { Colonist, ColonyState, Room } from '../../shared/colony';
import { isAboard } from '../../shared/colony/colonists';
import { armedIds, armoryCapacity } from '../../shared/vault/defense';
import { isInjured } from '../../shared/vault/rooms';
import { nextTowardBridge } from '../../shared/vault/route';
import { boardersInRoom } from '../../shared/vault/view';
import { MAX_ARMED_REQUESTS } from '../../shared/vault/actions';
import { colonyKeys } from './art';
import { fullName, roomName } from './colonyText';
import type { Row } from './colonyText';
import { bestSkill } from './assignPlan';
import { spanText } from '../squads/squadText';

/** The names of some colonists ("Ana, Bo and 2 more"), at most three shown. */
function names(state: ColonyState, ids: readonly string[]): string {
  const byId = new Map(state.colonists.map((c) => [c.id, c]));
  const shown = ids.slice(0, 3).map((id) => {
    const c = byId.get(id);
    return c ? fullName(c) : id;
  });
  const more = ids.length - shown.length;
  return more > 0
    ? t('ui.boarders.names_more', { names: shown.join(', '), n: more })
    : shown.join(', ');
}

/** The Boarders section of a room's sheet (empty when no boarding party is in the room). */
export function boarderRows(state: ColonyState, room: Room, minute: number): Row[] {
  const parties = boardersInRoom(state, room.id);
  if (parties.length === 0) return [];
  const rows: Row[] = [{ kind: 'head', text: t('ui.boarders.head') }];
  for (const p of parties) {
    rows.push({
      kind: 'kv',
      text: t('ui.boarders.strength'),
      value: t('ui.colony.incident.strength', { cur: Math.ceil(p.strength), max: p.max }),
      art: { key: colonyKeys.defenseIcon('boarders') },
    });
    rows.push({
      kind: 'kv',
      text: t('ui.boarders.armed'),
      value: String(p.armed.length),
      art: { key: colonyKeys.defenseIcon('armed') },
    });
    if (p.armed.length > 0) rows.push({ kind: 'dim', text: names(state, p.armed) });
    rows.push({ kind: 'kv', text: t('ui.boarders.unarmed'), value: String(p.unarmed.length) });
    if (p.unarmed.length > 0) rows.push({ kind: 'dim', text: names(state, p.unarmed) });
    const next = nextTowardBridge(state, room);
    if (p.cutsThroughAt === null || !next) {
      rows.push({ kind: 'warn', text: t('ui.boarders.at_bridge') });
    } else {
      rows.push({
        kind: 'warn',
        text: t('ui.boarders.cuts_through', {
          room: roomName(next),
          span: spanText(Math.max(1, p.cutsThroughAt - minute)),
        }),
      });
    }
  }
  rows.push({
    kind: 'dim',
    text: t('ui.boarders.note', {
      mult: ARMED_BOARDER_MULT,
      injury: ARMED_INJURY_PERCENT,
      base: INCIDENTS.boarding.injuryPercent,
    }),
  });
  return rows;
}

/** One crew member in the arming list. */
export interface ArmRow {
  id: string;
  name: string;
  /** "Combat 4" and a soldier's standing. */
  detail: string;
  /** The player asked for them to be armed first (1 is first). 0: not asked. */
  pinned: number;
  /** Armed right now (soldiers always are). */
  armed: boolean;
  /** A soldier aboard: armed with no place used and no asking. */
  soldier: boolean;
}

/** Crew aboard who can be asked for, in the list's order: soldiers, then the pinned ones, then the best Combat. */
export function armRows(state: ColonyState, minute: number): ArmRow[] {
  const armed = armedIds(state, minute);
  const candidates = state.colonists.filter((c) => isAboard(state, c));
  const rows = candidates.map((c: Colonist): ArmRow => {
    const best = bestSkill(c);
    const hurt = isInjured(c, minute);
    return {
      id: c.id,
      name: fullName(c),
      detail: hurt
        ? t('ui.boarders.arm_injured')
        : best.skill === 'combat'
          ? t('ui.boarders.arm_combat', { level: best.level })
          : t('ui.boarders.arm_detail', {
              skill: t(`skill.${best.skill}.name`),
              level: best.level,
              combat: c.skills.combat,
            }),
      pinned: state.vault.armed.indexOf(c.id) + 1,
      armed: armed.has(c.id),
      soldier: c.soldier?.active === true,
    };
  });
  const combat = new Map(candidates.map((c) => [c.id, c.skills.combat]));
  return rows.sort(
    (a, b) =>
      Number(b.soldier) - Number(a.soldier) ||
      (a.pinned || 1e9) - (b.pinned || 1e9) ||
      (combat.get(b.id) ?? 0) - (combat.get(a.id) ?? 0) ||
      Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );
}

/** The pinned list after a tap on `id`: pinned crew are unpinned, others join at the end (capped by the rules). */
export function togglePin(state: ColonyState, id: string): string[] {
  const list = state.vault.armed.filter((x) => x !== id);
  if (list.length === state.vault.armed.length) list.push(id);
  return list.slice(0, MAX_ARMED_REQUESTS);
}

/** How many places the Armory has to arm crew, for the list's title. */
export const armPlaces = (state: ColonyState, minute: number): number =>
  armoryCapacity(state, minute);
