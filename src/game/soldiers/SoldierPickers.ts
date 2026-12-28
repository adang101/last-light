/**
 * The soldier pickers (Phaser glue): the craft list of a crafting room, the Training Range's trainees, a soldier's
 * equip list, a squad preset and the armory's stock, all on one `PickList`. The rows and what a tap does come from
 * `pickerRows` (pure); this routes the tap through `host.dispatch` and keeps the list in step with the colony.
 */
import { gesture } from '../ui/pointer';
import { groundWarOn } from '../../shared/ground/effects';
import type Phaser from 'phaser';
import { t } from '../../i18n';
import type { GearKind } from '../../data/gear/items';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import type { Slot } from '../../shared/soldiers/gear';
import { PickList } from '../colony/PickList';
import type { PickPlace, PickRow, PickTab } from '../colony/PickList';
import type { CraftRoom } from './armoryModel';
import { armoryRows, craftRows, craftTabs, equipRows, presetRows, traineeRows } from './pickerRows';
import type { PickDesc } from './pickerRows';

export interface PickerHost {
  readonly state: ColonyState;
  nowMinute(): number;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
}

interface Source {
  title: string;
  tabs?: PickTab[];
  rows(tab: string | undefined): PickDesc[];
  empty: string;
  notice?: string;
}

export class SoldierPickers {
  readonly list: PickList;
  private source: Source | null = null;
  private tab: string | undefined;

  constructor(
    scene: Phaser.Scene,
    private readonly host: PickerHost,
    private readonly placeFn: () => PickPlace,
    list?: PickList,
  ) {
    this.list = list ?? new PickList(scene);
  }

  get isOpen(): boolean {
    return this.list.isOpen && this.source !== null;
  }

  close(): void {
    this.source = null;
    this.list.close_();
  }

  relayout(): void {
    if (this.isOpen) this.list.layout(this.placeFn());
  }

  /** Rebuild the rows of an open picker (the colony moved on). */
  refresh(): void {
    if (this.isOpen && this.source) this.list.setRows(this.rowsOf(this.source), this.tab);
  }

  // --- the lists ---------------------------------------------------------------------------------------
  openCraft(room: CraftRoom): void {
    const kinds = craftTabs(room).filter((k) => k !== 'craft' || groundWarOn(this.host.state));
    const tabs =
      kinds.length > 1 ? kinds.map((k) => ({ id: k, labelKey: `ui.craft.kind.${k}` })) : undefined;
    this.tab = kinds[0];
    this.show({
      title: t(`ui.craft.title.${room}`),
      ...(tabs ? { tabs } : {}),
      rows: (tab) => craftRows(this.host.state, room, (tab ?? kinds[0]) as GearKind),
      empty: t('ui.craft.empty'),
    });
  }

  openTrainees(): void {
    this.tab = undefined;
    this.show({
      title: t('ui.range.title'),
      rows: () => traineeRows(this.host.state),
      empty: t('ui.squads.reason.no_roster'),
      notice: gesture('ui.range.picker_note'),
    });
  }

  openEquip(colonistId: string, slot: Slot): void {
    this.tab = undefined;
    this.show({
      title: t(`ui.soldier.equip_title.${slot}`),
      rows: () => equipRows(this.host.state, colonistId, slot),
      empty: t('ui.soldier.equip_empty'),
      notice: gesture('ui.soldier.equip_note'),
    });
  }

  openPreset(slot: number): void {
    this.tab = undefined;
    this.show({
      title: t('ui.squads.preset_title', { n: slot + 1 }),
      rows: () => presetRows(this.host.state, this.host.nowMinute(), slot),
      empty: t('ui.squads.reason.no_roster'),
      notice: gesture('ui.squads.preset_note'),
    });
  }

  openArmory(): void {
    this.tab = undefined;
    this.show({
      title: t('ui.armory.stock'),
      rows: () => armoryRows(this.host.state),
      empty: t('ui.armory.stock_empty'),
    });
  }

  // --- plumbing ----------------------------------------------------------------------------------------
  private show(src: Omit<Source, 'rows'> & { rows: Source['rows'] }): void {
    this.source = src;
    this.list.open(
      {
        title: src.title,
        rows: this.rowsOf(src),
        ...(src.tabs ? { tabs: src.tabs, activeTab: this.tab } : {}),
        onTab: (id) => {
          this.tab = id;
          this.list.setRows(this.rowsOf(src), id);
        },
        emptyText: src.empty,
      },
      this.placeFn(),
    );
    if (src.notice) this.list.setNotice(src.notice);
  }

  private rowsOf(src: Source): PickRow[] {
    return src.rows(this.tab).map((d): PickRow => ({
      id: d.id,
      label: d.label,
      detail: d.detail,
      ...(d.tag ? { tag: d.tag } : {}),
      ...(d.tagWarn ? { tagWarn: true } : {}),
      ...(d.dim ? { dim: true } : {}),
      ...(d.art ? { art: d.art } : {}),
      keepOpen: true,
      onPick: () => this.pick(d),
    }));
  }

  private pick(d: PickDesc): void {
    if (d.note) {
      this.list.setNotice(t(d.note));
      return;
    }
    if (!d.action) return;
    const err = this.host.dispatch(d.action);
    if (err) {
      this.list.setNotice(t(err));
    } else {
      this.list.setNotice(
        d.action.type === 'craft'
          ? t('ui.craft.queued_note', { name: d.label })
          : (this.source?.notice ?? ''),
      );
    }
    this.refresh();
  }
}
