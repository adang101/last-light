/**
 * The M2d contract for interacting with the colony: what a tap means right now (the mode), and the action
 * buttons the detail panel shows. The scene owns one `Mode`; every change to the colony goes through
 * `ColonyScene.dispatch`, which runs the shared rules (`applyAction`) at the clock's minute.
 */
import type { MessageVars } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyState, RoomTypeId } from '../../shared/colony';

export type Mode =
  /** Normal: a tap selects a room or a colonist. */
  | { kind: 'browse' }
  /** Building: valid spots for this room type and width glow; tapping one builds there. */
  | { kind: 'place'; roomType: RoomTypeId; cells: number }
  /** Moving an empty room: valid spots for its width glow; tapping one moves it there. */
  | { kind: 'move'; roomId: string }
  /** Tap-tap assign: a colonist is picked up; tapping a room assigns them there. */
  | { kind: 'assign'; colonistId: string };

/** A button in the detail panel's action area (below the rows). */
export interface PanelAction {
  /** Stable id for tests and the dev hook, e.g. 'collect', 'upgrade', 'assign'. */
  id: string;
  labelKey: string;
  vars?: MessageVars;
  /** Disabled buttons still show, dimmed, with `reasonKey` as a hint line when given. */
  enabled: boolean;
  reasonKey?: string;
  /** Variables of the reason line (a shortfall that names the amount: "Need 300 Alloys; you have 120"). */
  reasonVars?: MessageVars;
  /** A warning under an enabled button: what pressing it risks. */
  noteKey?: string;
  primary?: boolean;
  danger?: boolean;
  /** A second choice: a narrower button. */
  small?: boolean;
  /** A 16 px picture at the button's left (a texture already made). */
  icon?: string;
  onClick: () => void;
}

/** What the panel-action builders and pickers may use from the scene (implemented by `ColonyScene`). */
export interface ColonyUiHost {
  /** A setting that changes how everything is drawn was chosen: start the scene again, back in Settings (M4h). */
  restartForSettings?(): void;
  readonly state: ColonyState;
  readonly mode: Mode;
  /** Run an action through the shared rules; returns the error key on failure (already shown to the player). */
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  setMode(mode: Mode): void;
  /** Select a room or colonist (opens its panel), or null to close the panel. */
  select(sel: { kind: 'room' | 'colonist'; id: string } | null): void;
  /** Open the Research tab (the Lab's button); absent in hosts without one. */
  openResearch?(): void;
  /** Open a soldier screen from a room sheet (the craft picker, the trainees list); absent in hosts without one. */
  openSoldierUi?(id: string, arg?: string): void;
  /** Open the Ship status sheet (M4c), at a tab; absent in hosts without one. */
  openShip?(tab?: string): void;
  /** Open the Memorial Wall's list of the fallen (M4c). */
  openMemorial?(): void;
  /** Open the list of crew to arm first (M4c). */
  openArmList?(): void;
  /** Go to a hex on the war table with its sheet open (the Kindling log's Show on the board). */
  showHex?(hex: string): void;
  /** Go to a Located wreck's hex and open the recovery briefing (the Kindling log's Launch recovery). */
  launchRecovery?(hex: string): void;
}

/**
 * True when a tap landed on a control: any interactive object under the pointer that is not the world's
 * tap zone and not a passive panel background. A second tap on a control only runs its own action.
 */
export function tapHitsControl<T>(hits: readonly T[], isPassive: (o: T) => boolean): boolean {
  return hits.some((o) => !isPassive(o));
}
