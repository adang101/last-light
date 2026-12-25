/**
 * The rows of the soldier pickers (pure): the craft list of a crafting room, the Training Range's trainees, a soldier's
 * equip list, a squad preset's members and the armory's stock. Each row says what a tap does (`action`, or a refusal
 * `note` to show) so the picker only draws them and routes the tap.
 */
import { t } from '../../i18n';
import type { ColonyAction, ColonyState } from '../../shared/colony';
import { PRESET_SLOTS } from '../../data/soldiers/balance';
import { colonistName } from '../../shared/colony/colonists';
import { isLeader, notReady, rangeCapacity } from '../../shared/soldiers';
import type { GearKind } from '../../data/gear/items';
import type { Slot } from '../../shared/soldiers/gear';
import { TRAINING_CAP_XP } from '../../shared/soldiers/ranks';
import { CRAFT_KINDS, craftCatalog, stockLines } from './armoryModel';
import type { CraftRoom } from './armoryModel';
import { equipCandidates, slotView } from './loadoutModel';
import { gearIcon, gearName } from './gearText';
import { soldierKeys } from './art';

export interface PickDesc {
  id: string;
  label: string;
  detail: string;
  tag?: string;
  tagWarn?: boolean;
  dim?: boolean;
  /** The picker stays open after the tap (a toggle, or a craft that may be repeated). */
  keepOpen?: boolean;
  art?: string;
  /** What the tap does. */
  action?: ColonyAction;
  /** A string key to show instead (the tap is refused). */
  note?: string;
}

/** The tabs of a crafting room's picker (one tab: none shown). */
export const craftTabs = (room: CraftRoom): readonly GearKind[] => CRAFT_KINDS[room];

export function craftRows(state: ColonyState, room: CraftRoom, kind: GearKind): PickDesc[] {
  return craftCatalog(state, room, kind).map((c): PickDesc => {
    const owned = [
      c.stock > 0 ? t('ui.craft.stock', { n: c.stock }) : '',
      c.queued > 0 ? t('ui.craft.queued', { n: c.queued }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      id: `${c.item}:${c.mark}`,
      label: c.name,
      detail: c.refusal ? t(c.refusal) : c.cost,
      ...(owned ? { tag: owned } : {}),
      art: c.art,
      dim: c.refusal !== null,
      keepOpen: true,
      ...(c.refusal
        ? { note: c.refusal }
        : { action: { type: 'craft', item: c.item, mark: c.mark } }),
    };
  });
}

/** The roster as the Training Range sees it: who trains, who could. */
export function traineeRows(state: ColonyState): PickDesc[] {
  const cap = rangeCapacity(state);
  const trainees = state.colonists.filter((c) => c.soldier?.active && c.soldier.training).length;
  return state.colonists.flatMap((c): PickDesc[] => {
    const rec = c.soldier;
    if (!rec?.active) return [];
    const capped = !rec.training && rec.xp >= TRAINING_CAP_XP;
    const away = !rec.training && rec.missionId !== null;
    const full = !rec.training && trainees >= cap;
    const note = capped
      ? 'colony.error.soldier_range_capped'
      : away
        ? 'colony.error.soldier_not_aboard'
        : full
          ? 'colony.error.soldier_range_full'
          : undefined;
    return [
      {
        id: c.id,
        label: colonistName(c, t),
        detail: t(rec.training ? 'ui.range.training' : (note ?? 'ui.range.can_train')),
        tag: rec.training ? t('ui.range.tag_training') : undefined,
        dim: Boolean(note),
        keepOpen: true,
        art: soldierKeys.classMark(rec.classId),
        ...(note
          ? { note }
          : { action: { type: 'trainSoldier', colonistId: c.id, training: !rec.training } }),
      },
    ];
  });
}

/** The equip list for one slot of one soldier: take it back first, then what the armory holds. */
export function equipRows(state: ColonyState, colonistId: string, slot: Slot): PickDesc[] {
  const c = state.colonists.find((x) => x.id === colonistId);
  const rec = c?.soldier;
  if (!c || !rec) return [];
  const view = slotView(state, rec, slot);
  const out: PickDesc[] = [];
  if (slot === 'attachment') {
    for (const id of view.attachments) {
      out.push({
        id: `off:${id}`,
        label: gearName(id, 1),
        detail: t('ui.soldier.take_off'),
        tag: t('ui.soldier.tag_fitted'),
        art: gearIcon(id, 1),
        keepOpen: true,
        action: { type: 'unequip', colonistId, slot, item: id },
      });
    }
  } else if (view.itemId && !view.base) {
    out.push({
      id: 'off',
      label: view.name,
      detail: t('ui.soldier.take_off'),
      tag: t('ui.soldier.tag_carried'),
      art: view.art,
      keepOpen: true,
      action: { type: 'unequip', colonistId, slot },
    });
  }
  for (const e of equipCandidates(state, rec, slot)) {
    out.push({
      id: `${e.item}:${e.mark}`,
      label: e.name,
      detail: e.refusal ? t(e.refusal) : t('ui.soldier.in_armory', { n: e.count }),
      tag: t('ui.soldier.in_armory_tag', { n: e.count }),
      art: e.art,
      dim: e.refusal !== null,
      keepOpen: true,
      ...(e.refusal
        ? { note: e.refusal }
        : {
            action: {
              type: 'equip',
              colonistId,
              slot,
              item: e.item,
              ...(slot === 'weapon' || slot === 'armor' ? { mark: e.mark } : {}),
            },
          }),
    });
  }
  return out;
}

/** Everyone on the roster, in or out of preset `slot`, and a row that empties it. */
export function presetRows(state: ColonyState, minute: number, slot: number): PickDesc[] {
  if (slot < 0 || slot >= PRESET_SLOTS) return [];
  const saved = state.military.presets[slot] ?? [];
  const out: PickDesc[] = [];
  for (const c of state.colonists) {
    const rec = c.soldier;
    if (!rec?.active) continue;
    const inSet = saved.includes(c.id);
    const held = notReady(rec, minute);
    const next = inSet ? saved.filter((id) => id !== c.id) : [...saved, c.id];
    out.push({
      id: c.id,
      label: colonistName(c, t),
      detail: held ? t(held) : t(`ui.squads.class_short.${rec.classId}`),
      tag: inSet
        ? t('ui.squads.tag_in_preset')
        : isLeader(rec)
          ? t('ui.soldier.tag_leader')
          : undefined,
      dim: !inSet,
      keepOpen: true,
      art: soldierKeys.classMark(rec.classId),
      action: { type: 'setPreset', slot, soldierIds: next },
    });
  }
  if (saved.length > 0) {
    out.push({
      id: 'clear',
      label: t('ui.squads.preset_clear'),
      detail: '',
      keepOpen: true,
      action: { type: 'setPreset', slot, soldierIds: [] },
    });
  }
  return out;
}

/** The armory's stock, as a read-only list. */
export function armoryRows(state: ColonyState): PickDesc[] {
  return stockLines(state).map((l) => ({
    id: `${l.item}:${l.mark}`,
    label: l.name,
    detail: t(`ui.armory.kind.${l.kind}`),
    tag: `x${l.count}`,
    art: l.art,
    keepOpen: true,
  }));
}
