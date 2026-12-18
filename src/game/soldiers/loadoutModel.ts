/**
 * A soldier's loadout (pure): what they carry in each slot, and what the shared armory could put there. The picker and
 * the sheet draw it; `equip` and `unequip` do the work (shared/soldiers/gear).
 */
import { getGear } from '../../data/gear/items';
import type { ColonyState, SoldierRecord } from '../../shared/colony';
import {
  armorIdOf,
  attachmentSlots,
  baseWeaponId,
  equipRefusal,
  stockEntries,
} from '../../shared/soldiers';
import type { Slot } from '../../shared/soldiers/gear';
import { soldierKeys } from './art';
import { gearIcon, gearName } from './gearText';

export const LOADOUT_SLOTS: readonly Slot[] = [
  'weapon',
  'armor',
  'gadget',
  'utility',
  'attachment',
];

export interface SlotView {
  slot: Slot;
  /** What is carried (null: empty). Weapon and armor always carry something (the free Mk I at least). */
  itemId: string | null;
  mark: number;
  /** The icon texture: the item's or the empty-slot placeholder. */
  art: string;
  /** Printed name with its mark, "" when empty. */
  name: string;
  /** Attachments carried (the slot row of `attachment`). */
  attachments: string[];
  /** Attachment slots the Armory gives. */
  capacity: number;
  /** True when the free issue Mk I is carried (nothing to take back). */
  base: boolean;
}

export function slotView(state: ColonyState, rec: SoldierRecord, slot: Slot): SlotView {
  switch (slot) {
    case 'weapon': {
      const id = rec.weaponId ?? baseWeaponId(rec.classId);
      return {
        slot,
        itemId: id,
        mark: rec.weaponMark,
        art: gearIcon(id, rec.weaponMark),
        name: gearName(id, rec.weaponMark),
        attachments: [],
        capacity: 0,
        base: id === baseWeaponId(rec.classId) && rec.weaponMark <= 1,
      };
    }
    case 'armor': {
      const id = armorIdOf(rec.classId);
      return {
        slot,
        itemId: id,
        mark: rec.armorMark,
        art: gearIcon(id, rec.armorMark),
        name: gearName(id, rec.armorMark),
        attachments: [],
        capacity: 0,
        base: rec.armorMark <= 1,
      };
    }
    case 'gadget':
    case 'utility': {
      const id = rec[slot] ?? null;
      return {
        slot,
        itemId: id,
        mark: 1,
        art: id ? gearIcon(id, 1) : soldierKeys.gearSlot(slot),
        name: id ? gearName(id, 1) : '',
        attachments: [],
        capacity: 0,
        base: false,
      };
    }
    case 'attachment': {
      const list = rec.attachments ?? [];
      const first = list[0];
      return {
        slot,
        itemId: first ?? null,
        mark: 1,
        art: first ? gearIcon(first, 1) : soldierKeys.gearSlot('attachment'),
        name: list.map((id) => gearName(id, 1)).join(', '),
        attachments: list,
        capacity: attachmentSlots(state),
        base: false,
      };
    }
  }
}

export interface EquipCandidate {
  item: string;
  mark: number;
  count: number;
  name: string;
  art: string;
  /** Why it cannot be issued now (an error key), or null. */
  refusal: string | null;
}

/** What the armory holds that this soldier could carry in the slot (class-fit items only), best marks first. */
export function equipCandidates(
  state: ColonyState,
  rec: SoldierRecord,
  slot: Slot,
): EquipCandidate[] {
  const out: EquipCandidate[] = [];
  for (const e of stockEntries(state)) {
    const def = getGear(e.id);
    if (!def || def.kind !== slot) continue;
    const refusal = equipRefusal(state, rec, slot, e.id, e.mark);
    if (refusal === 'colony.error.gear_class' || refusal === 'colony.error.gear_unknown') continue;
    out.push({
      item: e.id,
      mark: e.mark,
      count: e.count,
      name: gearName(e.id, e.mark),
      art: gearIcon(e.id, e.mark),
      refusal,
    });
  }
  return out.sort((a, b) => b.mark - a.mark || a.name.localeCompare(b.name));
}
