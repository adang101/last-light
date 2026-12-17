/**
 * The people half of the detail panel's action buttons (M2d): what a colonist sheet and a room panel offer for
 * assigning, unassigning and locking. Every colony change goes through `host.dispatch`; the pick lists are
 * opened through the `PeopleUi` the scene binds here (the host contract has no list opener).
 */
import { getRoomDef, slotsOf, takesCrew } from '../../data/colony/rooms';
import { isStriking } from '../../shared/colony';
import type { ColonyUiHost, PanelAction } from './interaction';
import { staffedCount, workerCandidates } from './assignPlan';

/** What the actions need from the scene's people UI. */
export interface PeopleUiApi {
  openRoomList(colonistId: string): void;
  openWorkerList(roomId: string): void;
  openRoster(): void;
  /** The Send crew list of a room with an incident (M3e). */
  openCrewList(roomId: string): void;
}

let ui: PeopleUiApi | null = null;

/** The scene binds its people UI when it starts and passes null when it shuts down. */
export function bindPeopleUi(api: PeopleUiApi | null): void {
  ui = api;
}

/** Actions for a selected colonist: Assign (tap a room), Pick room (list), Unassign, Lock / Unlock. */
export function colonistPanelActions(host: ColonyUiHost, colonistId: string): PanelAction[] {
  const c = host.state.colonists.find((x) => x.id === colonistId);
  if (!c) return [];
  const blocked = c.building
    ? 'ui.colony.people.assign_reason_building'
    : isStriking(c)
      ? 'ui.colony.people.assign_reason_strike'
      : undefined;
  const picking = host.mode.kind === 'assign' && host.mode.colonistId === c.id;
  const actions: PanelAction[] = [
    {
      id: 'assign',
      labelKey: picking ? 'ui.colony.people.assign_cancel' : 'ui.colony.people.assign',
      enabled: picking || blocked === undefined,
      ...(!picking && blocked ? { reasonKey: blocked } : {}),
      primary: !picking,
      onClick: () =>
        host.setMode(picking ? { kind: 'browse' } : { kind: 'assign', colonistId: c.id }),
    },
    {
      id: 'pick_room',
      labelKey: 'ui.colony.people.pick_room',
      enabled: blocked === undefined,
      ...(blocked ? { reasonKey: blocked } : {}),
      onClick: () => {
        if (host.mode.kind !== 'browse') host.setMode({ kind: 'browse' });
        ui?.openRoomList(c.id);
      },
    },
  ];
  if (c.roomId !== null) {
    actions.push({
      id: 'unassign',
      labelKey: 'ui.colony.people.unassign',
      enabled: !c.building,
      ...(c.building ? { reasonKey: 'ui.colony.people.assign_reason_building' } : {}),
      onClick: () => void host.dispatch({ type: 'assign', colonistId: c.id, roomId: null }),
    });
  }
  actions.push({
    id: 'lock',
    labelKey: c.locked ? 'ui.colony.people.unlock' : 'ui.colony.people.lock',
    enabled: true,
    onClick: () => void host.dispatch({ type: 'lock', colonistId: c.id, locked: !c.locked }),
  });
  return actions;
}

/** Actions for a room that takes workers and is finished: Add worker (opens the list sorted by fit). */
export function roomPeopleActions(host: ColonyUiHost, roomId: string): PanelAction[] {
  const room = host.state.rooms.find((r) => r.id === roomId);
  if (!room || room.construction) return [];
  const def = getRoomDef(room.type);
  if (!takesCrew(def)) return [];
  const full = staffedCount(host.state, roomId) >= slotsOf(def, room.cells);
  const nobody = !full && workerCandidates(host.state, roomId).length === 0;
  return [
    {
      id: 'add_worker',
      labelKey: 'ui.colony.people.add_worker',
      enabled: !full && !nobody,
      ...(full
        ? { reasonKey: 'ui.colony.people.add_worker_full' }
        : nobody
          ? { reasonKey: 'ui.colony.people.add_worker_none' }
          : {}),
      onClick: () => ui?.openWorkerList(roomId),
    },
  ];
}

/** Open the Send crew list through the bound people UI (nothing when the scene has none). */
export function openCrewList(roomId: string): void {
  ui?.openCrewList(roomId);
}
