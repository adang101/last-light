/**
 * The ship defense screens (M4c): the Ship status sheet (tabs: Defense, Vigils; the Kindling log joins in M4j), the
 * Memorial Wall's list of the fallen, and the list of crew to arm first. All three are `PickList`s built from the pure
 * rows in `shipModel.ts` and `boardersModel.ts`; the choices run through `host.dispatch`.
 */
import { gesture } from '../ui/pointer';
import type Phaser from 'phaser';
import { t } from '../../i18n';
import { armPlaces, armRows, togglePin } from './boardersModel';
import { PickList } from './PickList';
import type { PickOptions, PickPlace, PickRow } from './PickList';
import type { ColonyUiHost } from './interaction';
import { SHIP_TABS, memorialRows, shipRows, shipTabList } from './shipModel';
import type { ShipRow, ShipTab } from './shipModel';
import { colonyKeys } from './art';
import { signalOn } from '../../shared/signal/state';
import { settingsRows, type SettingsContext } from '../ui/settingsModel';
import { settingsPickRows, settingsSheetOptions } from '../ui/settingsSheet';
import { isTouchPrimary } from '../settings';

type View = 'status' | 'memorial' | 'arm' | 'settings' | 'leave' | 'page' | null;

/** A sheet another module words and fills (M4h: the bell's list and the Codex). */
export interface SheetPage {
  name: string;
  options(): PickOptions;
  /** A line under the header. */
  notice?: string | undefined;
  /** Changes when the rows would: the open sheet is filled again. */
  sig(): string;
}

export class ShipUi {
  readonly list: PickList;
  private tab: ShipTab = 'defense';
  private view: View = null;
  private ofShip = false;
  private sig = '';
  private page: SheetPage | null = null;
  /** Open the Codex (M4h): the Ship status and Settings sheets have a button for it once this is set. */
  onCodex?: () => void;

  constructor(
    scene: Phaser.Scene,
    private readonly host: ColonyUiHost,
    private readonly placeFn: () => PickPlace,
    /** Show a line on the event line. */
    private readonly note: (line: string) => void,
  ) {
    this.list = new PickList(scene);
  }

  get isOpen(): boolean {
    return this.list.isOpen && this.view !== null;
  }

  /** The sheet on screen is the Ship's (its status, or a page reached from it): its tab is the one marked. */
  get onShip(): boolean {
    return this.isOpen && this.ofShip;
  }

  get current(): View {
    return this.list.isOpen ? this.view : null;
  }

  private codexAction(): Pick<PickOptions, 'action'> {
    return this.onCodex
      ? { action: { labelKey: 'ui.codex.title', onClick: () => this.onCodex?.() } }
      : {};
  }

  openPage(page: SheetPage): void {
    this.ofShip = false;
    this.host.setMode({ kind: 'browse' });
    this.list.open(page.options(), this.placeFn());
    this.view = 'page';
    this.page = page;
    if (page.notice) this.list.setNotice(page.notice);
    this.sig = this.signature();
  }

  /** The open page's name (dev hook and tests). */
  get pageName(): string | null {
    return this.current === 'page' ? (this.page?.name ?? null) : null;
  }

  close(): void {
    if (this.view !== null) this.list.close_();
    this.view = null;
  }

  relayout(): void {
    if (this.isOpen) this.list.layout(this.placeFn());
  }

  // --- rows ------------------------------------------------------------------------------------------------
  private pickRow(r: ShipRow): PickRow {
    const a = r.action;
    return {
      id: r.id,
      label: r.label,
      detail: r.detail,
      ...(r.tag ? { tag: r.tag } : {}),
      ...(r.tagWarn ? { tagWarn: true } : {}),
      ...(r.art ? { art: r.art } : {}),
      ...(r.dim ? { dim: true } : {}),
      ...(a.kind === 'dispatch' || a.kind === 'none' ? { keepOpen: true } : {}),
      onPick: () => {
        switch (a.kind) {
          case 'room':
            this.view = null;
            this.host.select({ kind: 'room', id: a.roomId });
            break;
          case 'dispatch':
            this.buy(a.action);
            break;
          case 'memorial':
            this.openMemorial();
            break;
          case 'arm':
            this.openArm();
            break;
          case 'board':
            this.close();
            this.host.showHex?.(a.hex);
            break;
          case 'recover':
            this.close();
            this.host.launchRecovery?.(a.hex);
            break;
          default:
            break;
        }
      },
    };
  }

  private buy(action: Parameters<ColonyUiHost['dispatch']>[0]): void {
    const err = this.host.dispatch(action);
    if (err) return;
    // Only the Pressure doors are "fitted"; the Kindling log's buttons (a free wake, a pilot, Go quiet) say nothing more.
    const said =
      action.type === 'goQuiet'
        ? t(action.on ? 'ui.kindling.quiet_said' : 'ui.kindling.quiet_said_off')
        : t('ui.ship.doors_bought');
    this.note(said);
    this.rebuild();
    this.list.setNotice(said);
  }

  // --- Ship status -----------------------------------------------------------------------------------------
  private statusRows(): PickRow[] {
    return shipRows(this.host.state, this.tab).map((r) => this.pickRow(r));
  }

  openStatus(tab?: string): void {
    this.ofShip = true;
    if (tab && (SHIP_TABS as readonly string[]).includes(tab)) this.tab = tab as ShipTab;
    this.host.setMode({ kind: 'browse' });
    this.view = 'status';
    this.list.open(
      {
        title: t('ui.ship.title'),
        rows: this.statusRows(),
        tabs: shipTabList(),
        activeTab: this.tab,
        onTab: (id) => {
          this.tab = id as ShipTab;
          this.list.setRows(this.statusRows(), id);
        },
        emptyText: t('ui.ship.empty'),
        ...this.codexAction(),
      },
      this.placeFn(),
    );
    this.sig = this.signature();
  }

  // --- the Memorial Wall -----------------------------------------------------------------------------------
  private memorialPickRows(): PickRow[] {
    return memorialRows(this.host.state).map((r) => ({
      id: r.id,
      label: r.label,
      detail: r.detail,
      ...(r.art ? { art: r.art } : {}),
      keepOpen: true,
      onPick: () => undefined,
    }));
  }

  openMemorial(): void {
    this.ofShip = this.view === 'status';
    const rows = this.memorialPickRows();
    this.view = 'memorial';
    this.list.open(
      {
        title: t('ui.ship.memorial'),
        rows,
        emptyText:
          this.host.state.vault.fallen.length === 0
            ? t('ui.ship.memorial_empty')
            : t('ui.ship.memorial_none'),
      },
      this.placeFn(),
    );
    this.sig = this.signature();
  }

  // --- who is armed first ----------------------------------------------------------------------------------
  private armPickRows(): PickRow[] {
    const state = this.host.state;
    return armRows(state, state.minute).map((r): PickRow => {
      const tag = r.soldier
        ? t('ui.boarders.tag_soldier')
        : r.pinned > 0
          ? t('ui.boarders.tag_pinned', { n: r.pinned })
          : r.armed
            ? t('ui.boarders.tag_armed')
            : undefined;
      return {
        id: r.id,
        label: r.name,
        detail: r.detail,
        ...(tag ? { tag } : {}),
        art: colonyKeys.defenseIcon(r.armed ? 'armed' : 'boarders'),
        dim: !r.armed && r.pinned === 0,
        keepOpen: true,
        onPick: () => this.toggleArm(r.id, r.soldier),
      };
    });
  }

  openArm(): void {
    this.ofShip = this.view === 'status';
    const state = this.host.state;
    this.view = 'arm';
    this.list.open(
      {
        title: t('ui.boarders.arm_title', { n: armPlaces(state, state.minute) }),
        rows: this.armPickRows(),
        action: {
          labelKey: 'ui.boarders.arm_clear',
          onClick: () => {
            if (this.host.dispatch({ type: 'armCrew', colonistIds: [] }) === null) this.rebuild();
          },
        },
        emptyText: t('ui.boarders.arm_none'),
      },
      this.placeFn(),
    );
    this.list.setNotice(
      armPlaces(state, state.minute) === 0
        ? t('ui.boarders.arm_no_places')
        : gesture('ui.boarders.arm_hint'),
    );
    this.sig = this.signature();
  }

  private toggleArm(id: string, soldier: boolean): void {
    if (soldier) {
      this.list.setNotice(t('ui.boarders.arm_soldier'));
      return;
    }
    const ids = togglePin(this.host.state, id);
    if (this.host.dispatch({ type: 'armCrew', colonistIds: ids }) === null) this.rebuild();
  }

  // --- leaving a hex to the Aegis (M4h) ---------------------------------------------------------------------
  /** The strike the confirm sheet asks about, and whether it can still be left. */
  private leaving: (() => boolean) | null = null;

  openLeave(text: string, open: () => boolean, leave: () => void): void {
    this.ofShip = false;
    this.view = 'leave';
    this.leaving = open;
    this.list.open(
      {
        title: t('ui.strike.leave.title'),
        rows: [
          {
            id: 'leave',
            label: t('ui.strike.action.leave_confirm'),
            detail: t('ui.strike.leave.detail'),
            tagWarn: true,
            onPick: () => {
              this.view = null;
              leave();
            },
          },
          {
            id: 'stay',
            label: t('ui.strike.leave.stay'),
            detail: t('ui.strike.leave.stay_detail'),
            onPick: () => {
              this.view = null;
            },
          },
        ],
      },
      this.placeFn(),
    );
    this.list.setNotice(text);
    this.sig = this.signature();
  }

  // --- Settings (M4h) --------------------------------------------------------------------------------------
  private settingsContext(): SettingsContext {
    const state = this.host.state;
    return {
      keyboard: !isTouchPrimary(),
      signal: signalOn(state),
      timers: {
        mode: state.ground.relaxed ?? 'standard',
        set: (mode) => void this.host.dispatch({ type: 'setRelaxedTimers', mode }),
      },
    };
  }

  openSettings(): void {
    this.ofShip = false;
    this.view = 'settings';
    this.list.open(
      {
        ...settingsSheetOptions(
          this.settingsContext(),
          () => this.rebuild(),
          () => this.host.restartForSettings?.(),
        ),
        ...this.codexAction(),
      },
      this.placeFn(),
    );
    this.sig = this.signature();
  }

  // --- keeping an open list in step with the colony ----------------------------------------------------------
  private rebuild(): void {
    if (!this.isOpen) return;
    if (this.view === 'status') this.list.setRows(this.statusRows());
    else if (this.view === 'memorial') this.list.setRows(this.memorialPickRows());
    else if (this.view === 'arm') this.list.setRows(this.armPickRows());
    else if (this.view === 'page') this.list.setRows(this.page!.options().rows);
    else if (this.view === 'settings')
      this.list.setRows(
        settingsPickRows(
          this.settingsContext(),
          () => this.rebuild(),
          () => this.host.restartForSettings?.(),
        ),
      );
    this.sig = this.signature();
  }

  private signature(): string {
    const s = this.host.state;
    if (this.view === 'page') return this.page!.sig();
    if (this.view === 'settings')
      return settingsRows(this.settingsContext())
        .map((r) => `${r.id}|${r.value}`)
        .join('\n');
    if (this.view === 'status')
      return shipRows(s, this.tab)
        .map((r) => `${r.id}|${r.detail}|${r.tag ?? ''}`)
        .join('\n');
    if (this.view === 'memorial')
      return memorialRows(s)
        .map((r) => r.id)
        .join('|');
    return s.vault.armed.join(',') + '|' + s.minute;
  }

  /** Per second: the sheet's words (countdowns, readiness) follow the colony while it is open. */
  refresh(): void {
    if (this.view === 'leave' && this.isOpen && !this.leaving?.()) this.close(); // answered or landed
    if (!this.isOpen || this.view === 'arm' || this.view === 'leave') return;
    const sig = this.signature();
    if (sig !== this.sig) this.rebuild();
  }

  /** The labels of the open list (dev hook and tests). */
  debug() {
    return {
      view: this.current,
      tab: this.tab,
      rows: this.list.rowIds(),
      title: this.list.title_(),
    };
  }
}
