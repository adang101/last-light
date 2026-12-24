/** Selectors of the ground war (M4e): the three rooms' tiers, Charge, the day's drops, Cinders and the Hangar's stock. */
import {
  CHARGE_CAP,
  CINDER_COURSE_MINUTES,
  DROPS_PER_DAY,
  HANGAR_CAPACITY,
  SUPPORT_GEAR,
} from '../../data/ground/balance';
import { gearKey } from '../../data/gear/items';
import type { Colonist, ColonyErrorKey, ColonyState, RegionId, Tier } from '../colony/types';
import { regionOfHex } from '../signal/spikes';
import { isCrewed, isWrecked } from '../vault/rooms';

export const DAY_MINUTES = 1440;

/** The best tier of a finished, powered, standing room of this type (0 when there is none). A wrecked room does not count. */
export function usableTier(s: Pick<ColonyState, 'rooms'>, type: string): 0 | Tier {
  let best = 0;
  for (const r of s.rooms) {
    if (r.type !== type || r.construction || r.down || !r.powered || isWrecked(r)) continue;
    if (r.tier > best) best = r.tier;
  }
  return best as 0 | Tier;
}

export const weaponsDeckTier = (s: Pick<ColonyState, 'rooms'>): 0 | Tier =>
  usableTier(s, 'weapons_deck');
export const dropBayTier = (s: Pick<ColonyState, 'rooms'>): 0 | Tier => usableTier(s, 'drop_bay');
export const hangarTier = (s: Pick<ColonyState, 'rooms'>): 0 | Tier => usableTier(s, 'hangar');

/** Charge the Weapons Deck holds at most: 3 / 4 / 5 by tier, 0 without one. */
export const chargeCap = (s: Pick<ColonyState, 'rooms'>): number => {
  const t = weaponsDeckTier(s);
  return t > 0 ? (CHARGE_CAP[t - 1] as number) : 0;
};

/**
 * Charge the Deck that is built can keep: by the best Weapons Deck standing or wrecked, powered or not (an upgrade keeps the
 * tier it upgrades from). Stored Charge is only lost with the Deck itself; refilling needs a working, staffed one.
 */
export const builtChargeCap = (s: Pick<ColonyState, 'rooms'>): number => {
  let best = 0;
  for (const r of s.rooms) {
    if (r.type !== 'weapons_deck' || r.construction?.kind === 'build') continue;
    if (r.tier > best) best = r.tier;
  }
  return best > 0 ? (CHARGE_CAP[best - 1] as number) : 0;
};

/** Is the Weapons Deck staffed: a finished, powered Deck with at least one worker at their post (the Charge refills only then). */
export function weaponsDeckStaffed(s: ColonyState, now: number): boolean {
  return s.rooms.some(
    (r) =>
      r.type === 'weapons_deck' &&
      !r.construction &&
      !r.down &&
      r.powered &&
      !isWrecked(r) &&
      isCrewed(s, r, now),
  );
}

/** A Cinder: Sgt. Hale is the first, the rest finish the Drop Bay's course. */
export const isCinder = (c: Colonist): boolean => c.named === 'hale' || c.soldier?.cinder === true;

/** Cinder drops made in the last 24 hours up to and including `now`. */
export const dropsInDay = (s: Pick<ColonyState, 'ground'>, now: number): number =>
  s.ground.drops.filter((t) => t > now - DAY_MINUTES).length;

/** Drops the Drop Bay allows in a rolling day. */
export const dropsAllowed = (s: Pick<ColonyState, 'rooms'>): number => {
  const t = dropBayTier(s);
  return t > 0 ? (DROPS_PER_DAY[t - 1] as number) : 0;
};

/** Is a Vigil passing over the region of this hex (no drop can go through its watch)? */
export function vigilOverHex(s: ColonyState, hex: string): boolean {
  const region: RegionId | undefined = regionOfHex(s, hex);
  return region !== undefined && s.vault.vigils.some((v) => v.active && v.region === region);
}

/** What keeps a Cinder drop into this hex from going now, or null. */
export function dropRefusal(
  s: ColonyState,
  hex: string,
  now: number,
  guided = false,
): ColonyErrorKey | null {
  if (dropBayTier(s) === 0) return 'colony.error.cinder_no_bay';
  if (dropsInDay(s, now) >= dropsAllowed(s)) return 'colony.error.cinder_no_drops';
  if (!guided && vigilOverHex(s, hex)) return 'colony.error.support_vigil';
  return null;
}

/** Support units the Hangar holds: the armory's, those out on a mission and those in repair. */
export function supportHeld(s: ColonyState): number {
  let n = s.ground.repair.length;
  for (const gear of Object.values(SUPPORT_GEAR)) n += s.military.armory[gearKey(gear, 1)] ?? 0;
  for (const m of s.missions) if (m.supportId !== null) n++;
  for (const j of s.military.queue) if (Object.values(SUPPORT_GEAR).includes(j.item)) n++;
  return n;
}

/** How many vehicles and drones the Hangar holds at most: 2 / 4 / 6 by tier, 0 without one. */
export const hangarCapacity = (s: Pick<ColonyState, 'rooms'>): number => {
  const t = hangarTier(s);
  return t > 0 ? (HANGAR_CAPACITY[t - 1] as number) : 0;
};

export const COURSE_MINUTES = CINDER_COURSE_MINUTES;
