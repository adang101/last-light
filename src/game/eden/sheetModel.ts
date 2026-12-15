/**
 * What the Eden sheets hand to the view (pure): the rows to print and the actions to offer. An action says what it
 * does as a `command`; the scene runs it (a colony action through `dispatch`, or opens a picker).
 */
import type { MessageVars } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { canPerform } from '../../shared/colony';
import type { Row } from '../colony/colonyText';

export type SheetCommand =
  | { kind: 'dispatch'; action: ColonyAction }
  /** Open the improvement picker for a hex. */
  | { kind: 'build'; hex: string }
  | { kind: 'send'; settlementId: string }
  | { kind: 'recall'; settlementId: string }
  /** Select another hex (a settlement centre). */
  | { kind: 'select'; hex: string };

export interface SheetAction {
  /** Stable id for tests and the dev hook. */
  id: string;
  labelKey: string;
  vars?: MessageVars;
  enabled: boolean;
  reasonKey?: ColonyErrorKey | string;
  primary?: boolean;
  danger?: boolean;
  command: SheetCommand;
}

export interface SheetModel {
  rows: Row[];
  actions: SheetAction[];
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
