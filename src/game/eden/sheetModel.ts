/**
 * What the Eden sheets hand to the view (pure): the rows to print and the actions to offer. An action says what it
 * does as a `command`; the scene runs it (a colony action through `dispatch`, or opens a picker).
 */
import type { MessageVars } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyState, MissionKind } from '../../shared/colony';
import { canPerform } from '../../shared/colony';
import type { Row } from '../colony/colonyText';

export type SheetCommand =
  | { kind: 'dispatch'; action: ColonyAction }
  /** Open the improvement picker for a hex. */
  | { kind: 'build'; hex: string }
  | { kind: 'send'; settlementId: string }
  | { kind: 'recall'; settlementId: string }
  /** Open the Garrison picker of a settlement: station and relieve soldiers (M3d). */
  | { kind: 'garrison'; settlementId: string }
  /** Open the Shuttle Bay sheet: the transport upgrades (M3d). */
  | { kind: 'bay' }
  /** Select another hex (a settlement centre). */
  | { kind: 'select'; hex: string }
  /** Open the briefing for a mission kind against a hex (M3c). */
  | { kind: 'brief'; hex: string; missionKind: MissionKind; drop?: boolean }
  /** Open the sheet of a mission in the field. */
  | { kind: 'mission'; missionId: string }
  /** Fight (or resume) the hand-played battle of a mission. */
  | { kind: 'fight'; missionId: string }
  /** A step inside a sheet (the briefing's pickers, the enlist flow): the view that owns the sheet reads `id`. */
  | { kind: 'ui'; id: string; arg?: string };

export interface SheetAction {
  /** Stable id for tests and the dev hook. */
  id: string;
  labelKey: string;
  vars?: MessageVars;
  enabled: boolean;
  reasonKey?: ColonyErrorKey | string;
  /** Variables of the reason line (a shortfall that names the amount). */
  reasonVars?: MessageVars;
  /** A warning under the button while it can be pressed. */
  noteKey?: string;
  primary?: boolean;
  danger?: boolean;
  /** A second choice: a narrower button. */
  small?: boolean;
  command: SheetCommand;
}

export interface SheetModel {
  rows: Row[];
  actions: SheetAction[];
  /** How much of a phone's screen the sheet may take, when it needs more than usual. */
  sheetFrac?: number;
}

/** Whether the shared rules would accept an action now, and why not. */
export function availability(
  state: ColonyState,
  action: ColonyAction,
  minute: number,
): { enabled: boolean; reasonKey?: ColonyErrorKey } {
  const r = canPerform(state, action, minute);
  return r.ok ? { enabled: true } : { enabled: false, reasonKey: r.error };
}

/** The minute actions are checked at: never behind the colony's own. */
export const checkMinute = (state: ColonyState, clockMinute: number): number =>
  Math.max(state.minute, clockMinute);
