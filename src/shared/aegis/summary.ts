/**
 * What the Alert sheet and the top bar show: one dial, visible from both tabs. Pure selectors of the state.
 */
import { TIER_FROM } from '../../data/aegis/balance';
import type { Attack, ColonyState } from '../colony/types';
import { cadenceOf } from './schedule';
import {
  alertTierOf,
  extraAttacksFor,
  footprintBreakdown,
  pressureFor,
  tierCap,
} from './footprint';
import type { FootprintBreakdown } from './footprint';
import { isOnline } from './online';

export interface AlertSummary {
  /** The tier in force (1 to 5) and the highest the act allows. */
  tier: number;
  cap: number;
  footprint: FootprintBreakdown;
  /** Footprint at which the next tier starts, or null at the top tier or at the cap. */
  nextTierAt: number | null;
  /** Footprint beyond the cap's range, and the extra counterattacks a day it adds. */
  pressure: number;
  extraPerDay: number;
  /** The tier's cadence in minutes, and the minute the next counterattack is due (0 when there is no held land). */
  cadence: number;
  nextAt: number;
  /** Is the player online by the rules' definition (counterattacks start only then)? */
  online: boolean;
  /** Attacks with a warning running, a battle waiting or one that waits for the player's return. */
  attacks: readonly Attack[];
}

export function alertSummary(s: ColonyState): AlertSummary {
  const footprint = footprintBreakdown(s);
  const cap = tierCap(s);
  const tier = alertTierOf(s);
  const pressure = pressureFor(footprint.total, cap);
  const next = TIER_FROM[tier];
  return {
    tier,
    cap,
    footprint,
    nextTierAt: tier < cap && next !== undefined ? next : null,
    pressure,
    extraPerDay: extraAttacksFor(pressure),
    cadence: cadenceOf(tier),
    nextAt: s.aegis.nextAt,
    online: isOnline(s.aegis, s.minute),
    attacks: s.aegis.attacks,
  };
}
