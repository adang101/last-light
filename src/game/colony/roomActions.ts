/**
 * The action buttons of a room's detail panel: Collect, Upgrade, Move, Demolish (and the people actions of the
 * other half of M2d). Every enabled flag and reason comes from `canPerform`, so the buttons never promise what
 * the rules would refuse.
 */
import { gestureKey } from '../ui/pointer';
import { craftActions } from './hangarSheet';
import { DEMOLISH_REFUND } from '../../data/colony/balance';
import { getRoomDef } from '../../data/colony/rooms';
import { buildCost, canPerform, paidFor } from '../../shared/colony';
import type { ColonyAction, ColonyState, Room } from '../../shared/colony';
import { trayResource } from '../../shared/colony/core';
import { upgradeButton } from '../research/researchModel';
import { pickBuilder, validMoveSpots } from './buildPlan';
import { resourceName, whole } from './colonyText';
import type { ColonyUiHost, PanelAction } from './interaction';
import { incidentActions } from './incidentModel';
import { openCrewList, roomPeopleActions } from './peopleActions';
import { soldierRoomSheet } from '../soldiers/armoryModel';
import type { SheetAction } from '../eden/sheetModel';
import { boardersInRoom, hasChapel } from '../../shared/vault';

/** How long the second tap on Demolish stays valid. */
export const DEMOLISH_CONFIRM_MS = 3000;

/** A two-tap confirmation: `arm` it on the first tap, `isArmed` on the second. Time is injectable for tests. */
export class ConfirmArm {
  private id: string | null = null;
  private at = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  arm(id: string): void {
    this.id = id;
    this.at = this.now();
  }

  isArmed(id: string): boolean {
    return this.id === id && this.now() - this.at <= DEMOLISH_CONFIRM_MS;
  }

  disarm(): void {
    this.id = null;
  }
}

export const demolishArm = new ConfirmArm();

/** What demolishing a room would refund (the same figure the rules pay out, before the storage cap). */
export function demolishRefund(room: Room): number {
  return Math.floor(DEMOLISH_REFUND * paidFor(room));
}

const check = (state: ColonyState, action: ColonyAction) => canPerform(state, action, state.minute);

/** Collect / Upgrade / Move / Demolish for a room, in that order; fixed rooms only offer Collect. */
export function roomPanelActions(
  host: ColonyUiHost,
  roomId: string,
  arm: ConfirmArm = demolishArm,
): PanelAction[] {
  const state = host.state;
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const def = getRoomDef(room.type);
  const out: PanelAction[] = [];
  // M3e: Send crew and Repair come first on a struck room; Overclock is the last of the room's own buttons
  const incident = incidentActions(
    {
      state,
      dispatch: (a) => host.dispatch(a),
      openCrewList,
    },
    room,
    state.minute,
  );
  const overclock = incident.filter((a) => a.id === 'overclock');
  out.push(...incident.filter((a) => a.id !== 'overclock'));

  const resource = trayResource(def);
  if (resource && !room.construction && Math.floor(room.tray + 1e-9) >= 1) {
    const r = check(state, { type: 'collect', roomId });
    out.push({
      id: 'collect',
      labelKey: 'ui.colony.action.collect',
      vars: { amount: whole(room.tray), resource: resourceName(resource) },
      enabled: r.ok,
      ...(r.error ? { reasonKey: r.error } : {}),
      primary: true,
      onClick: () => void host.dispatch({ type: 'collect', roomId }),
    });
  }

  if (
    (room.type === 'lab' || room.type === 'precursor_vault') &&
    !room.construction &&
    host.openResearch
  ) {
    out.push({
      id: 'research',
      labelKey: 'ui.research.action.open_lab',
      enabled: true,
      primary: out.length === 0,
      onClick: () => host.openResearch?.(),
    });
  }

  if (!def.fixed) {
    const builderId = pickBuilder(state);
    // Tier 3 (M4a) goes through the same button: its label, cost and the research it waits for come from the model
    const up = upgradeButton(state, room, builderId);
    out.push({
      id: 'upgrade',
      labelKey: up.labelKey,
      vars: up.vars,
      enabled: up.enabled,
      ...(up.reasonKey ? { reasonKey: up.reasonKey } : {}),
      ...(up.reasonVars ? { reasonVars: up.reasonVars } : {}),
      onClick: () => {
        const b = pickBuilder(host.state);
        if (b !== null) void host.dispatch({ type: 'upgrade', roomId, builderId: b });
      },
    });

    // Probing a move to the room's own cells asks the rules about fixed, busy and staffed rooms.
    const probe = check(state, { type: 'move', roomId, layer: room.layer, x: room.x });
    let moveError: string | undefined = probe.error;
    if (!moveError && validMoveSpots(state, roomId).length === 0) {
      moveError = 'ui.colony.action.no_spot';
    }
    out.push({
      id: 'move',
      labelKey: 'ui.colony.action.move',
      enabled: moveError === undefined,
      ...(moveError ? { reasonKey: moveError } : {}),
      onClick: () => host.setMode({ kind: 'move', roomId }),
    });

    const demolishError = check(state, { type: 'demolish', roomId }).error;
    const armed = demolishError === undefined && arm.isArmed(roomId);
    out.push({
      id: 'demolish',
      labelKey: armed
        ? gestureKey('ui.colony.action.demolish_confirm')
        : 'ui.colony.action.demolish',
      ...(armed ? { vars: { amount: demolishRefund(room) } } : {}),
      enabled: demolishError === undefined,
      ...(demolishError ? { reasonKey: demolishError } : {}),
      danger: true,
      onClick: () => {
        if (arm.isArmed(roomId)) {
          arm.disarm();
          if (host.dispatch({ type: 'demolish', roomId }) === null) host.select(null);
        } else {
          arm.arm(roomId);
          host.select({ kind: 'room', id: roomId }); // redraw the button as "tap again"
        }
      },
    });
  }

  const soldier = soldierRoomSheet(state, room, state.minute)?.actions ?? [];
  const soldierButtons = soldier.map((a) => soldierPanelAction(host, a));
  const craft = room.type === 'hangar' && !room.construction ? craftActions(host, arm, roomId) : [];
  return [
    ...craft,
    ...defenseButtons(host, room),
    ...soldierButtons,
    ...out,
    ...overclock,
    ...roomPeopleActions(host, roomId),
  ];
}

/**
 * M4c: the Bridge opens the Ship status sheet, a room with boarders offers arming, the Armory lists who is armed first,
 * and the Chapel opens its Memorial Wall.
 */
function defenseButtons(host: ColonyUiHost, room: Room): PanelAction[] {
  const state = host.state;
  const out: PanelAction[] = [];
  if (room.construction) return out;
  if (boardersInRoom(state, room.id).length > 0 && host.openArmList) {
    out.push({
      id: 'arm_crew',
      labelKey: 'ui.ship.action.arm',
      enabled: true,
      onClick: () => host.openArmList?.(),
    });
  }
  if (room.type === 'command_bunker' && host.openShip) {
    out.push({
      id: 'ship_status',
      labelKey: 'ui.ship.action.open',
      enabled: true,
      primary: out.length === 0,
      onClick: () => host.openShip?.(),
    });
  }
  if (room.type === 'armory' && host.openArmList && boardersInRoom(state, room.id).length === 0) {
    out.push({
      id: 'arm_list',
      labelKey: 'ui.ship.action.arm_list',
      enabled: true,
      onClick: () => host.openArmList?.(),
    });
  }
  if (room.type === 'chapel' && host.openMemorial) {
    const standing = hasChapel(state);
    out.push({
      id: 'memorial',
      labelKey: 'ui.ship.action.memorial',
      vars: { n: state.vault.fallen.length },
      enabled: standing,
      ...(standing ? {} : { reasonKey: 'ui.ship.memorial_none' }),
      primary: true,
      onClick: () => host.openMemorial?.(),
    });
  }
  return out;
}

/** A soldier room's sheet action as a panel button: a colony action goes through the host, a screen opens in it. */
function soldierPanelAction(host: ColonyUiHost, a: SheetAction): PanelAction {
  return {
    id: a.id,
    labelKey: a.labelKey,
    ...(a.vars ? { vars: a.vars } : {}),
    enabled: a.enabled,
    ...(a.reasonKey ? { reasonKey: a.reasonKey } : {}),
    ...(a.reasonVars ? { reasonVars: a.reasonVars } : {}),
    ...(a.primary ? { primary: true } : {}),
    ...(a.danger ? { danger: true } : {}),
    onClick: () => {
      const c = a.command;
      if (c.kind === 'dispatch') void host.dispatch(c.action);
      else if (c.kind === 'ui') host.openSoldierUi?.(c.id, c.arg);
    },
  };
}

/** The cost line of a build, for the menu and tests. */
export const buildCostOf = (roomType: Room['type'], cells: number): number =>
  buildCost(getRoomDef(roomType), cells);
