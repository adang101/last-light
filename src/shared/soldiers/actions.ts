/**
 * Soldier actions (M4b): picks, respec, training, presets, crafting, the armory and the hull rooms' upgrades. Like the
 * other action families they run inside colony `applyAction`, which simulates first, validates on a copy and applies,
 * so this file only validates and changes the state it is given.
 */
import {
  FIXED_TIER3_SALVAGE,
  FIXED_UPGRADE_ALLOYS,
  FIXED_UPGRADE_MINUTES,
  HULL_ROOMS,
  PRESET_SLOTS,
  RESPEC_MINUTES,
  TRAINEES_PER_CELL,
} from '../../data/soldiers/balance';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
  Tier,
} from '../colony/types';
import { isAboard } from '../colony/colonists';
import { MAX_SQUAD } from '../../data/missions/balance';
import { TRAINING_CAP_XP, applyPick, pickRefusal, respecCost } from './ranks';
import {
  cancelCraft,
  convertSalvage,
  craftRefusal,
  equip,
  equipRefusal,
  queueCraft,
  unequip,
} from './gear';
import type { Slot } from './gear';
import { roomTier } from './readiness';

export type SoldierAction = Extract<
  ColonyAction,
  {
    type:
      | 'pickAbility'
      | 'respec'
      | 'trainSoldier'
      | 'setPreset'
      | 'craft'
      | 'cancelCraft'
      | 'equip'
      | 'unequip'
      | 'convertSalvage'
      | 'upgradeHull';
  }
>;

export const SOLDIER_ACTION_TYPES: readonly SoldierAction['type'][] = [
  'pickAbility',
  'respec',
  'trainSoldier',
  'setPreset',
  'craft',
  'cancelCraft',
  'equip',
  'unequip',
  'convertSalvage',
  'upgradeHull',
];

export const isSoldierAction = (a: ColonyAction): a is SoldierAction =>
  (SOLDIER_ACTION_TYPES as readonly string[]).includes(a.type);

export type SoldierOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): SoldierOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): SoldierOutcome => ({ ok: true, events });

const SLOTS: readonly string[] = ['weapon', 'armor', 'gadget', 'utility', 'attachment'];

function soldierOf(
  s: ColonyState,
  id: unknown,
): { c: Colonist; rec: NonNullable<Colonist['soldier']> } | ColonyErrorKey {
  const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
  if (!c) return 'colony.error.unknown_colonist';
  if (!c.soldier?.active) return 'colony.error.soldier_not_enlisted';
  return { c, rec: c.soldier };
}

/** Trainees the Training Range(s) hold: `TRAINEES_PER_CELL` per cell of a working range. */
export function rangeCapacity(s: Pick<ColonyState, 'rooms'>): number {
  let cells = 0;
  for (const r of s.rooms) {
    if (r.type === 'training_range' && !r.construction && !r.down && r.powered) cells += r.cells;
  }
  return cells * TRAINEES_PER_CELL;
}

/** The cost of the next tier of a fixed room (the Bridge, the Shuttle Bay, the Cryo Bay) from `tier`. */
export function fixedUpgrade(
  tier: Tier,
): { alloys: number; salvage: number; minutes: number } | null {
  if (tier >= 3) return null;
  return {
    alloys: FIXED_UPGRADE_ALLOYS[tier - 1] as number,
    salvage: tier === 2 ? FIXED_TIER3_SALVAGE : 0,
    minutes: FIXED_UPGRADE_MINUTES[tier - 1] as number,
  };
}

export function performSoldier(s: ColonyState, a: SoldierAction): SoldierOutcome {
  switch (a.type) {
    case 'pickAbility': {
      const who = soldierOf(s, a.colonistId);
      if (typeof who === 'string') return fail(who);
      if (who.rec.missionId !== null) return fail('colony.error.soldier_not_aboard');
      const bad = pickRefusal(who.rec, a.slot, a.id);
      if (bad) return fail(bad);
      applyPick(who.rec, a.slot, a.id);
      return ok();
    }
    case 'respec': {
      const who = soldierOf(s, a.colonistId);
      if (typeof who === 'string') return fail(who);
      const { c, rec } = who;
      if (rec.missionId !== null || !isAboard(s, c)) return fail('colony.error.soldier_not_aboard');
      if ((rec.respecUntil ?? 0) > s.minute) return fail('colony.error.soldier_resting');
      if (!rec.picks) return fail('colony.error.soldier_bad_pick');
      const cost = respecCost(rec);
      if (s.resources.data < cost) return fail('colony.error.cannot_afford');
      s.resources.data -= cost;
      delete rec.picks;
      delete rec.training;
      rec.respecUntil = s.minute + RESPEC_MINUTES;
      return ok();
    }
    case 'trainSoldier': {
      const who = soldierOf(s, a.colonistId);
      if (typeof who === 'string') return fail(who);
      const { c, rec } = who;
      if (typeof a.training !== 'boolean') return fail('colony.error.soldier_bad_pick');
      if (!a.training) {
        delete rec.training;
        return ok();
      }
      if (rec.missionId !== null || !isAboard(s, c)) return fail('colony.error.soldier_not_aboard');
      if (roomTier(s, 'training_range') === 0) return fail('colony.error.soldier_no_range');
      if (rec.xp >= TRAINING_CAP_XP) return fail('colony.error.soldier_range_capped');
      if (rec.training) return ok();
      // a trainee away on a mission does not hold a seat (the hourly step skips them too)
      const training = s.colonists.filter(
        (x) =>
          x.soldier?.training &&
          x.soldier.xp < TRAINING_CAP_XP &&
          x.soldier.missionId === null &&
          isAboard(s, x),
      ).length;
      if (training >= rangeCapacity(s)) return fail('colony.error.soldier_range_full');
      rec.training = true;
      return ok();
    }
    case 'setPreset': {
      if (!Number.isInteger(a.slot) || a.slot < 0 || a.slot >= PRESET_SLOTS) {
        return fail('colony.error.preset_bad');
      }
      if (!Array.isArray(a.soldierIds) || a.soldierIds.length > MAX_SQUAD) {
        return fail('colony.error.preset_bad');
      }
      if (a.soldierIds.length === 0) {
        s.military.presets[a.slot] = null;
        return ok();
      }
      const seen = new Set<string>();
      for (const id of a.soldierIds) {
        const who = soldierOf(s, id);
        if (typeof who === 'string' || seen.has(id)) return fail('colony.error.preset_bad');
        seen.add(id);
      }
      s.military.presets[a.slot] = [...a.soldierIds];
      return ok();
    }
    case 'craft': {
      const bad = craftRefusal(s, a.item, a.mark);
      if (bad) return fail(bad);
      queueCraft(s, a.item, a.mark);
      return ok();
    }
    case 'cancelCraft': {
      const bad = cancelCraft(s, a.jobId);
      return bad ? fail(bad) : ok();
    }
    case 'equip': {
      const who = soldierOf(s, a.colonistId);
      if (typeof who === 'string') return fail(who);
      if (!SLOTS.includes(a.slot)) return fail('colony.error.gear_unknown');
      const mark = a.mark ?? 1;
      const bad = equipRefusal(s, who.rec, a.slot as Slot, a.item, mark);
      if (bad) return fail(bad);
      equip(s, who.rec, a.slot as Slot, a.item, mark);
      return ok();
    }
    case 'unequip': {
      const who = soldierOf(s, a.colonistId);
      if (typeof who === 'string') return fail(who);
      if (!SLOTS.includes(a.slot)) return fail('colony.error.gear_unknown');
      if (who.rec.missionId !== null) return fail('colony.error.soldier_not_aboard');
      return unequip(s, who.rec, a.slot as Slot, a.item) ? ok() : fail('colony.error.gear_none');
    }
    case 'convertSalvage': {
      const bad = convertSalvage(s, a.amount);
      return bad ? fail(bad) : ok();
    }
    case 'upgradeHull': {
      if (!(HULL_ROOMS as readonly string[]).includes(a.room))
        return fail('colony.error.unknown_room');
      const hull = s.military.hull[a.room];
      if (hull.upgrading) return fail('colony.error.hull_busy');
      const next = fixedUpgrade(hull.tier);
      if (!next) return fail('colony.error.hull_max');
      if (s.resources.alloys < next.alloys || s.resources.salvage < next.salvage) {
        return fail('colony.error.cannot_afford');
      }
      s.resources.alloys -= next.alloys;
      s.resources.salvage -= next.salvage;
      hull.upgrading = { remaining: next.minutes };
      return ok();
    }
  }
}
