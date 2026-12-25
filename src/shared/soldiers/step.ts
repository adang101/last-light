/**
 * The soldiers' step of the colony simulation (step 13, M4b): crafting queues, the Training Range's hourly XP and the
 * Shuttle Bay's and Cryo Bay's upgrades. Every change depends only on the state and the minute, so one jump equals any split.
 */
import { TRAINING_XP_PER_HOUR } from '../../data/soldiers/balance';
import type { ColonyEvent, ColonyState, Tier } from '../colony/types';
import { isAboard } from '../colony/colonists';
import { promotedRank } from '../missions/squad';
import { stepCrafting } from './gear';
import { roomTier } from './readiness';
import { rangeCapacity } from './actions';
import { TRAINING_CAP_XP } from './ranks';

const HOUR = 60;

/** Runs one minute (`now` is the minute just reached). Returns true when a colonist's state changed beyond XP (never at present). */
export function stepSoldiers(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  stepCrafting(s, now, events);

  for (const key of ['shuttle_bay', 'cryo_bay'] as const) {
    const h = s.military.hull[key];
    if (!h.upgrading) continue;
    h.upgrading.remaining -= 1;
    if (h.upgrading.remaining <= 0) {
      delete h.upgrading;
      h.tier = (h.tier + 1) as Tier;
      events.push({ type: 'hull_upgraded', minute: now, room: key, tier: h.tier });
    }
  }

  if (now % HOUR === 0) {
    const tier = roomTier(s, 'training_range');
    if (tier > 0) {
      let seats = rangeCapacity(s);
      const gain = TRAINING_XP_PER_HOUR[tier - 1] as number;
      for (const c of s.colonists) {
        const rec = c.soldier;
        if (!rec?.training) continue;
        // Whoever has learned all the Range teaches leaves it, so their place is never held for nothing.
        if (rec.xp >= TRAINING_CAP_XP) {
          delete rec.training;
          continue;
        }
        if (!rec.active || seats <= 0) continue;
        if (rec.missionId !== null || !isAboard(s, c)) continue;
        seats--;
        rec.xp += Math.min(gain, TRAINING_CAP_XP - rec.xp);
        if (rec.xp >= TRAINING_CAP_XP) delete rec.training;
        const rank = promotedRank(rec.rank, rec.xp);
        if (rank !== rec.rank) {
          rec.rank = rank;
          events.push({ type: 'soldier_promoted', minute: now, colonistId: c.id, rank });
        }
      }
    }
  }
  return false;
}
