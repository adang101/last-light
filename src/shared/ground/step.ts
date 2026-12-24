/**
 * The ground war's step (M4e, after the Signal): the Weapons Deck refills its Charge while staffed, the day's drops
 * age out, Cinder courses finish and the Hangar returns repaired support units. Depends only on the state and the
 * minute, so one long jump equals any split.
 */
import { CHARGE_REFILL_MINUTES } from '../../data/ground/balance';
import { gearKey } from '../../data/gear/items';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { stepCinderCourses } from './cinders';
import { builtChargeCap, chargeCap, DAY_MINUTES, weaponsDeckStaffed } from './rules';
import { tire } from '../soldiers/readiness';
import { MISSION_MINUTES } from '../../data/missions/balance';

export function stepGround(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const g = s.ground;
  const built = builtChargeCap(s);
  if (g.charge > built) g.charge = built;
  const cap = chargeCap(s);
  if (cap > 0 && g.charge < cap && weaponsDeckStaffed(s, now)) {
    g.chargeProgress += 1;
    if (g.chargeProgress >= CHARGE_REFILL_MINUTES) {
      g.chargeProgress = 0;
      g.charge += 1;
      events.push({ type: 'charge_gained', minute: now, charge: g.charge });
    }
  } else if (g.charge >= built) {
    g.chargeProgress = 0;
  }
  if (g.drops.length > 0) g.drops = g.drops.filter((t) => t > now - DAY_MINUTES);
  if (g.repair.length > 0) {
    const rest = [];
    for (const r of g.repair) {
      if (r.readyAt <= now) {
        const key = gearKey(r.item, 1);
        s.military.armory[key] = (s.military.armory[key] ?? 0) + 1;
        events.push({ type: 'support_repaired', minute: now, item: r.item });
      } else rest.push(r);
    }
    g.repair = rest;
  }
  // Cinders who dropped to a defense are aboard again when their shuttle docks, tired from the fight.
  for (const c of s.colonists) {
    const rec = c.soldier;
    if (!rec || rec.homeAt === undefined || rec.homeAt > now) continue;
    delete rec.homeAt;
    tire(s, rec, now, MISSION_MINUTES.assault);
  }
  stepCinderCourses(s, now, events);
}
