/**
 * Gear (M4b): the shared armory, crafting queues and what a soldier carries. Crafting is paid when it is queued; a job
 * works only while it is among the first `queues` jobs of its room, one minute at a time, so one long jump equals any
 * split. Gear is never used up and is lost only with a soldier who dies on a failed mission.
 */
import { CLASSES } from '../../data/classes';
import {
  CRAFT_QUEUES,
  CRAFT_WAITING,
  ARMORY_STACK_MAX,
  MK2_ARMORY_TIER,
  MK3_ARMORY_TIER,
  SALVAGE_TO_ALLOYS,
} from '../../data/soldiers/balance';
import {
  ATTACHMENT_SLOTS,
  craftCost,
  gearKey,
  getGear,
  MARK_RESEARCH,
  parseGearKey,
} from '../../data/gear/items';
import type { GearDef } from '../../data/gear/items';
import { CLASS_STATS } from '../battle/constants';
import { craftCostFactor } from '../campaign/trust';
import { storageCap } from '../colony/core';
import { hasNode } from '../research/effects';
import type {
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  CraftJob,
  SoldierRecord,
} from '../colony/types';
import { roomTier } from './readiness';
import { BERTHS } from '../../data/hangar/balance';
import { groundWarOn } from '../ground/effects';
import { isSmallCraft } from '../hangar/rules';
import { hangarRefusal } from '../ground/units';
import { branchOf } from './ranks';

export const armoryCount = (s: Pick<ColonyState, 'military'>, id: string, mark = 1): number =>
  s.military.armory[gearKey(id, mark)] ?? 0;

/** Queues a crafting room runs at once: 1 / 2 / 3 by its best working tier, 0 with none. */
export const queuesOf = (s: Pick<ColonyState, 'rooms'>, room: CraftJob['room']): number => {
  const t = roomTier(s, room);
  return t > 0 ? (CRAFT_QUEUES[t - 1] as number) : 0;
};

/** The Armory's attachment slots by its tier (none without one). */
export const attachmentSlots = (s: Pick<ColonyState, 'rooms'>): number => {
  const t = roomTier(s, 'armory');
  return t > 0 ? (ATTACHMENT_SLOTS[t - 1] as number) : 0;
};

/** What a job really costs: the catalog's cost less Moreau's 15% at High trust (Alloys, rounded up). */
export function jobCost(s: Pick<ColonyState, 'campaign'>, id: string, mark: number) {
  const c = craftCost(id, mark);
  if (!c) return null;
  return { ...c, alloys: Math.ceil(c.alloys * craftCostFactor(s)) };
}

export type CraftRefusal =
  | 'colony.error.gear_unknown'
  | 'colony.error.gear_no_room'
  | 'colony.error.gear_locked'
  | 'colony.error.gear_queue_full'
  | 'colony.error.gear_stack'
  | 'colony.error.craft_needs_act_two'
  | 'colony.error.hangar_none'
  | 'colony.error.hangar_full'
  | 'colony.error.cannot_afford';

/**
 * Mk I armor and a class's own Mk I weapon are issued free to every soldier of the class (nothing is taken from the
 * armory to carry them), so a crafted copy would be dead stock: they cannot be crafted or issued from stock.
 */
function isFree(def: GearDef, mark: number): boolean {
  if (mark !== 1) return false;
  if (def.kind === 'armor') return true;
  if (def.kind !== 'weapon') return false;
  const classes = def.classes === 'any' ? CLASSES.map((c) => c.id) : def.classes;
  return classes.length > 0 && classes.every((c) => baseWeaponId(c) === def.id);
}

/** What keeps an item and mark from being queued now, or null. */
export function craftRefusal(
  s: Pick<ColonyState, 'rooms' | 'military' | 'research' | 'resources' | 'campaign'>,
  item: string,
  mark: number,
): CraftRefusal | null {
  const def = getGear(item);
  const cost = jobCost(s, item, mark);
  if (!def || !cost || !Number.isInteger(mark)) return 'colony.error.gear_unknown';
  if (def.later || isFree(def, mark)) return 'colony.error.gear_unknown';
  if (queuesOf(s, def.room) === 0) return 'colony.error.gear_no_room';
  if (mark >= 2) {
    const need = mark === 2 ? MK2_ARMORY_TIER : MK3_ARMORY_TIER;
    if (roomTier(s, 'armory') < need) return 'colony.error.gear_no_room';
    const research = def.kind === 'weapon' || def.kind === 'armor' ? MARK_RESEARCH[def.kind] : null;
    if (research && !hasNode(s, research[mark - 2] as string)) return 'colony.error.gear_locked';
  }
  // Flints and Lanterns (K8): Act II, and a Hangar with room for them.
  if (def.kind === 'craft') {
    if (!groundWarOn(s as ColonyState)) return 'colony.error.craft_needs_act_two';
    const why = hangarRefusal(s as ColonyState, BERTHS[item as 'flint' | 'lantern']);
    if (why) return why;
  }
  // A drone, a kit or a vehicle needs a Hangar with room for it (M4e).
  if (def.kind === 'support') {
    const why = hangarRefusal(s as ColonyState);
    if (why) return why;
  }
  const mine = s.military.queue.filter((j) => j.room === def.room).length;
  if (mine >= queuesOf(s, def.room) + CRAFT_WAITING) return 'colony.error.gear_queue_full';
  const key = gearKey(item, mark);
  const queued = s.military.queue.filter((j) => gearKey(j.item, j.mark) === key).length;
  if ((s.military.armory[key] ?? 0) + queued >= ARMORY_STACK_MAX) return 'colony.error.gear_stack';
  if (s.resources.alloys < cost.alloys || s.resources.salvage < cost.salvage) {
    return 'colony.error.cannot_afford';
  }
  return null;
}

/** Queue a job (call after `craftRefusal` returned null). */
export function queueCraft(s: ColonyState, item: string, mark: number): CraftJob {
  const def = getGear(item) as GearDef;
  const cost = jobCost(s, item, mark) as NonNullable<ReturnType<typeof jobCost>>;
  s.resources.alloys -= cost.alloys;
  s.resources.salvage -= cost.salvage;
  const job: CraftJob = {
    id: `j${s.nextId++}`,
    item,
    mark,
    room: def.room,
    remaining: cost.minutes,
    total: cost.minutes,
    paid: { alloys: cost.alloys, salvage: cost.salvage },
  };
  s.military.queue.push(job);
  return job;
}

/** Is the job being worked now: among the first `queues` jobs of its room? */
export function isRunning(s: Pick<ColonyState, 'rooms' | 'military'>, job: CraftJob): boolean {
  const queues = queuesOf(s, job.room);
  let n = 0;
  for (const j of s.military.queue) {
    if (j.room !== job.room) continue;
    if (j === job || j.id === job.id) return n < queues;
    n++;
  }
  return false;
}

/** The step: every running job loses a minute; a finished one goes into the armory. Returns true when something finished. */
export function stepCrafting(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  if (s.military.queue.length === 0) return false;
  const slots: Record<string, number> = {
    fabricator: queuesOf(s, 'fabricator'),
    foundry: queuesOf(s, 'foundry'),
  };
  const used: Record<string, number> = { fabricator: 0, foundry: 0 };
  let finished = false;
  const rest: CraftJob[] = [];
  for (const j of s.military.queue) {
    if ((used[j.room] as number) < (slots[j.room] as number)) {
      used[j.room] = (used[j.room] as number) + 1;
      j.remaining -= 1;
      if (j.remaining <= 0) {
        if (isSmallCraft(j.item)) {
          s.hangar.craft.push({ id: `c-${j.id}`, kind: j.item, post: 'stood_down', until: 0 });
        } else {
          const key = gearKey(j.item, j.mark);
          s.military.armory[key] = (s.military.armory[key] ?? 0) + 1;
        }
        events.push({ type: 'craft_done', minute: now, item: j.item, mark: j.mark });
        finished = true;
        continue;
      }
    }
    rest.push(j);
  }
  s.military.queue = rest;
  return finished;
}

/** Refund and remove a waiting job. Null when it is unknown or already being worked. */
export function cancelCraft(s: ColonyState, jobId: string): ColonyErrorKey | null {
  const job = s.military.queue.find((j) => j.id === jobId);
  if (!job) return 'colony.error.gear_unknown';
  if (isRunning(s, job)) return 'colony.error.gear_not_waiting';
  const c = job.paid ?? jobCost(s, job.item, job.mark);
  if (c) {
    s.resources.alloys += c.alloys;
    s.resources.salvage += c.salvage;
  }
  s.military.queue = s.military.queue.filter((j) => j.id !== jobId);
  return null;
}

// ---- carrying gear ------------------------------------------------------------------------------------------------

export type Slot = 'weapon' | 'armor' | 'gadget' | 'utility' | 'attachment';

/** The weapon a class carries when nothing else is issued: its own Mk I. */
export const baseWeaponId = (classId: SoldierRecord['classId']): string =>
  (CLASS_STATS[classId]?.defaultWeaponId as string) ?? 'cr7';

const takeFromArmory = (s: ColonyState, id: string, mark: number): boolean => {
  const key = gearKey(id, mark);
  const n = s.military.armory[key] ?? 0;
  if (n <= 0) return false;
  if (n === 1) delete s.military.armory[key];
  else s.military.armory[key] = n - 1;
  return true;
};
const giveToArmory = (s: ColonyState, id: string, mark: number): void => {
  const key = gearKey(id, mark);
  s.military.armory[key] = (s.military.armory[key] ?? 0) + 1;
};

export type EquipRefusal =
  | 'colony.error.gear_unknown'
  | 'colony.error.gear_class'
  | 'colony.error.gear_none'
  | 'colony.error.gear_slots'
  | 'colony.error.soldier_not_aboard';

/** Can this soldier carry the item in this slot? The armory must hold it; weapons and armor must suit the class and branch. */
export function equipRefusal(
  s: ColonyState,
  rec: SoldierRecord,
  slot: Slot,
  item: string,
  mark: number,
): EquipRefusal | null {
  const def = getGear(item);
  const kindOf: Record<Slot, GearDef['kind']> = {
    weapon: 'weapon',
    armor: 'armor',
    gadget: 'gadget',
    utility: 'utility',
    attachment: 'attachment',
  };
  if (
    !def ||
    def.kind !== kindOf[slot] ||
    !Number.isInteger(mark) ||
    mark < 1 ||
    mark > def.marks ||
    (slot === 'armor' && mark === 1)
  ) {
    return 'colony.error.gear_unknown';
  }
  if (def.classes !== 'any' && !def.classes.includes(rec.classId)) return 'colony.error.gear_class';
  if (def.branch && branchOf(rec) !== def.branch) return 'colony.error.gear_class';
  if (rec.missionId !== null) return 'colony.error.soldier_not_aboard';
  const base = slot === 'weapon' && item === baseWeaponId(rec.classId) && mark === 1;
  if (!base && armoryCount(s, item, mark) <= 0) return 'colony.error.gear_none';
  if (slot === 'attachment') {
    if ((rec.attachments?.length ?? 0) >= attachmentSlots(s)) return 'colony.error.gear_slots';
    if (rec.attachments?.includes(item)) return 'colony.error.gear_slots';
  }
  return null;
}

/** Is a weapon at this id and mark the class's free Mk I? */
const isBaseWeapon = (rec: SoldierRecord): boolean =>
  (rec.weaponId ?? baseWeaponId(rec.classId)) === baseWeaponId(rec.classId) && rec.weaponMark <= 1;
const isBaseArmor = (rec: SoldierRecord): boolean => rec.armorMark <= 1;

/** Give the soldier the item, returning what they carried in that slot to the armory. */
export function equip(
  s: ColonyState,
  rec: SoldierRecord,
  slot: Slot,
  item: string,
  mark: number,
): void {
  if (!(slot === 'weapon' && item === baseWeaponId(rec.classId) && mark === 1)) {
    takeFromArmory(s, item, mark);
  }
  switch (slot) {
    case 'weapon':
      if (!isBaseWeapon(rec))
        giveToArmory(s, rec.weaponId ?? baseWeaponId(rec.classId), rec.weaponMark);
      rec.weaponId = item;
      rec.weaponMark = mark;
      break;
    case 'armor':
      if (!isBaseArmor(rec)) giveToArmory(s, armorIdOf(rec.classId), rec.armorMark);
      rec.armorMark = mark;
      break;
    case 'gadget':
      if (rec.gadget) giveToArmory(s, rec.gadget, 1);
      rec.gadget = item;
      break;
    case 'utility':
      if (rec.utility) giveToArmory(s, rec.utility, 1);
      rec.utility = item;
      break;
    case 'attachment':
      rec.attachments = [...(rec.attachments ?? []), item];
      break;
  }
}

/** The armor id a class wears. */
export const armorIdOf = (classId: SoldierRecord['classId']): string =>
  CLASSES.find((c) => c.id === classId)?.armorId ?? 'medium';

/** Put an item back. A weapon or armor goes back to the free Mk I; returns false when the soldier carries nothing there. */
export function unequip(s: ColonyState, rec: SoldierRecord, slot: Slot, item?: string): boolean {
  switch (slot) {
    case 'weapon':
      if (isBaseWeapon(rec)) return false;
      giveToArmory(s, rec.weaponId ?? baseWeaponId(rec.classId), rec.weaponMark);
      delete rec.weaponId;
      rec.weaponMark = 1;
      return true;
    case 'armor':
      if (isBaseArmor(rec)) return false;
      giveToArmory(s, armorIdOf(rec.classId), rec.armorMark);
      rec.armorMark = 1;
      return true;
    case 'gadget':
    case 'utility': {
      const have = rec[slot];
      if (!have) return false;
      giveToArmory(s, have, 1);
      delete rec[slot];
      return true;
    }
    case 'attachment': {
      const list = rec.attachments ?? [];
      const at = item ? list.indexOf(item) : list.length - 1;
      if (at < 0) return false;
      giveToArmory(s, list[at] as string, 1);
      rec.attachments = list.filter((_, i) => i !== at);
      if (rec.attachments.length === 0) delete rec.attachments;
      return true;
    }
  }
}

/** Everything a soldier carries goes back to the armory (standing down, or a death that was not a failed mission). */
export function returnGear(s: ColonyState, rec: SoldierRecord): void {
  for (const slot of ['weapon', 'armor', 'gadget', 'utility'] as const) unequip(s, rec, slot);
  while (unequip(s, rec, 'attachment')) {
    /* keep going */
  }
}

/** Is the item stocked as the key says (for the screens' lists)? */
export const stockEntries = (s: Pick<ColonyState, 'military'>) =>
  Object.entries(s.military.armory).flatMap(([key, count]) => {
    const k = parseGearKey(key);
    return k && count > 0 ? [{ ...k, count }] : [];
  });

/** The Foundry's 1 S for 5 A. Returns the refusal key or null. */
export function convertSalvage(s: ColonyState, amount: number): ColonyErrorKey | null {
  if (!Number.isInteger(amount) || amount < 1) return 'colony.error.gear_unknown';
  if (roomTier(s, 'foundry') === 0) return 'colony.error.gear_no_room';
  if (s.resources.salvage < amount) return 'colony.error.cannot_afford';
  const gain = amount * SALVAGE_TO_ALLOYS;
  if (s.resources.alloys + gain > storageCap(s.rooms, 'alloys')) return 'colony.error.storage_full';
  s.resources.salvage -= amount;
  s.resources.alloys += gain;
  return null;
}
