/** Support units of the Hangar (M4e): taking one out for a sortie, bringing it home or into repair, and the Hangar's room for them. */
import { gearKey } from '../../data/gear/items';
import {
  MULE_TRAVEL_FACTOR,
  SUPPORT_GEAR,
  SUPPORT_REPAIR_MINUTES,
} from '../../data/ground/balance';
import type { ColonyErrorKey, ColonyState, Mission } from '../colony/types';
import { berthsUsed } from '../hangar/rules';
import { hangarCapacity, hangarTier } from './rules';

/** What keeps this support unit from going with a squad now, or null. */
export function supportUnitError(s: ColonyState, supportId: unknown): ColonyErrorKey | null {
  // A unit that is not one of the Hangar's four, or no Hangar to hold one: no support unit can go.
  if (
    typeof supportId !== 'string' ||
    !Object.prototype.hasOwnProperty.call(SUPPORT_GEAR, supportId) ||
    hangarTier(s) === 0
  ) {
    return 'colony.error.mission_no_support';
  }
  const gear = SUPPORT_GEAR[supportId] as string;
  if ((s.military.armory[gearKey(gear, 1)] ?? 0) < 1) return 'colony.error.support_unavailable';
  return null;
}

/** Take the unit out of the armory as the squad leaves (call after `supportUnitError` returned null). */
export function takeSupportUnit(s: ColonyState, supportId: string): void {
  const key = gearKey(SUPPORT_GEAR[supportId] as string, 1);
  s.military.armory[key] = (s.military.armory[key] ?? 0) - 1;
  if ((s.military.armory[key] as number) <= 0) delete s.military.armory[key];
}

/** The squad is home: its unit goes back to the armory, or into the Hangar's repair bay when the mission failed. */
export function returnSupportUnit(
  s: ColonyState,
  m: Pick<Mission, 'supportId'>,
  failed: boolean,
  now: number,
): void {
  if (m.supportId === null) return;
  const gear = SUPPORT_GEAR[m.supportId];
  if (gear === undefined) return;
  if (failed) s.ground.repair.push({ item: gear, readyAt: now + SUPPORT_REPAIR_MINUTES });
  else {
    const key = gearKey(gear, 1);
    s.military.armory[key] = (s.military.armory[key] ?? 0) + 1;
  }
}

/** Ground travel factor of a squad's unit: the Mule hauls the kit (20% less). */
export const supportTravelFactor = (supportId: string | null | undefined): number =>
  supportId === 'mule' ? MULE_TRAVEL_FACTOR : 1;

/** Can another support unit be held: a craft is refused when the Hangar is full (or there is none). */
export function hangarRefusal(
  s: ColonyState,
  berths = 1,
): 'colony.error.hangar_none' | 'colony.error.hangar_full' | null {
  if (hangarTier(s) === 0) return 'colony.error.hangar_none';
  return berthsUsed(s) + berths > hangarCapacity(s) ? 'colony.error.hangar_full' : null;
}
