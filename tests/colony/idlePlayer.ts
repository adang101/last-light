/**
 * A scripted idle player for the balance and deadlock tests: three short sessions a day. Each session does
 * collectAll and autoAssign, builds at most one 1-cell room by a simple rule, and five minutes later (when
 * the room is done) assigns again. It uses only the public colony API.
 */
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { getRoomDef } from '../../src/data/colony/rooms';
import { applyAction } from '../../src/shared/colony/actions';
import { bedCount, buildRuntime, fullRatePerHour, isStriking } from '../../src/shared/colony/core';
import { powerStatus } from '../../src/shared/colony/power';
import type {
  ColonyAction,
  ColonyEvent,
  ColonyState,
  RoomTypeId,
} from '../../src/shared/colony/types';

export const SESSION_MINUTES = [8 * 60, 13 * 60, 20 * 60];

export interface PlayerLog {
  events: ColonyEvent[];
  built: { minute: number; type: RoomTypeId }[];
  upgrades: { minute: number; type: RoomTypeId }[];
  failures: { minute: number; action: string; error: string }[];
}

/** Alloys the idle player keeps in hand before it spends on upgrades. */
const UPGRADE_RESERVE = 700;

function idleBuilder(s: ColonyState) {
  return s.colonists
    .filter((c) => c.roomId === null && !c.building && !c.locked && !isStriking(c))
    .sort((a, b) => b.skills.engineering - a.skills.engineering)[0];
}

function freeSpot(s: ColonyState): { layer: number; x: number } | null {
  for (let layer = 1; layer <= s.layersOpen; layer++) {
    for (let x = 0; x < AFT_COLUMNS; x++) {
      if (!s.rooms.some((r) => r.layer === layer && x >= r.x && x < r.x + r.cells))
        return { layer, x };
    }
  }
  return null;
}

/** What the idle player wants next, or null. */
export function wantedRoom(s: ColonyState): RoomTypeId | null {
  const rts = buildRuntime(s);
  const power = powerStatus(s);
  const rationsRate = rts
    .filter((r) => r.def.id === 'hydroponics' && !r.room.construction)
    .reduce((sum, r) => sum + fullRatePerHour(r), 0);
  const has = (t: RoomTypeId) => s.rooms.some((r) => r.type === t);
  const pending = (t: RoomTypeId) => s.rooms.some((r) => r.type === t && r.construction);
  const n = s.colonists.length;
  if (bedCount(s.rooms) < n && !pending('quarters')) return 'quarters';
  if ((power.shutdown.length > 0 || power.demand + 6 > power.supply) && !pending('reactor'))
    return 'reactor';
  // A tray holds 3 hours of output and the longest gap between sessions is 12 hours: want 12 h of food in trays.
  if (rationsRate * 3 < n * 12 && !pending('hydroponics')) return 'hydroponics';
  if (!has('mine_shaft')) return 'mine_shaft';
  if (!has('lab')) return 'lab';
  return null;
}

function tryAct(s: ColonyState, action: ColonyAction, minute: number, log: PlayerLog): ColonyState {
  const r = applyAction(s, action, minute);
  log.events.push(...r.events);
  if (!r.ok && r.error !== 'colony.error.nothing_to_collect') {
    log.failures.push({ minute, action: action.type, error: r.error as string });
  }
  return r.state;
}

export function playSession(state: ColonyState, minute: number, log: PlayerLog): ColonyState {
  let s = tryAct(state, { type: 'collectAll' }, minute, log);
  s = tryAct(s, { type: 'autoAssign' }, minute, log);
  const want = wantedRoom(s);
  const spot = freeSpot(s);
  if (want && spot) {
    const def = getRoomDef(want);
    const builder = idleBuilder(s);
    if (builder && s.resources.alloys >= def.cost) {
      const before = s.rooms.length;
      s = tryAct(
        s,
        {
          type: 'build',
          roomType: want,
          layer: spot.layer,
          x: spot.x,
          cells: 1,
          builderId: builder.id,
        },
        minute,
        log,
      );
      if (s.rooms.length > before) log.built.push({ minute, type: want });
    }
  }
  // With nothing left to build and Alloys to spare, upgrade the most useful tier 1 room.
  if (!want && s.resources.alloys >= UPGRADE_RESERVE) {
    // Never the only Reactor: its 2-hour upgrade would black the colony out.
    const order: RoomTypeId[] = ['hydroponics', 'mine_shaft', 'lab'];
    const target = order
      .map((t) => s.rooms.find((r) => r.type === t && r.tier === 1 && !r.construction))
      .find((r) => r !== undefined);
    const builder = idleBuilder(s);
    if (target && builder) {
      s = tryAct(s, { type: 'upgrade', roomId: target.id, builderId: builder.id }, minute, log);
      log.upgrades.push({ minute, type: target.type });
    }
  }
  // Five minutes later the 1-cell room is finished: staff it and collect.
  s = tryAct(s, { type: 'autoAssign' }, minute + 5, log);
  return s;
}

export function newLog(): PlayerLog {
  return { events: [], built: [], upgrades: [], failures: [] };
}
