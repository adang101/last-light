/**
 * The counterattack schedule: a fixed cadence per Alert tier (bible: "Timing"), with each attack's exact minute
 * seeded inside its period, so the same campaign gets the same counterattacks however time is simulated.
 */
import { CADENCE_MINUTES } from '../../data/aegis/balance';
import type { AegisState } from '../colony/types';
import { Rng, seedFromString } from '../rng';

export const cadenceOf = (tier: number): number =>
  CADENCE_MINUTES[Math.min(CADENCE_MINUTES.length, Math.max(1, tier)) - 1] as number;

/** The seeded minute inside period `k` of `cadence` for a stream ('main' or 'extra'). */
function offsetIn(seed: number, stream: string, cadence: number, k: number): number {
  return new Rng(seedFromString(`${seed}:atk:${stream}:${cadence}:${k}`)).int(0, cadence - 1);
}

/**
 * The first attack minute strictly after `after` on a stream: each period of `cadence` minutes (aligned to minute 0)
 * holds exactly one, at a seeded minute, so the same campaign gets the same counterattacks however time is simulated.
 */
export function scheduleAfter(
  seed: number,
  stream: string,
  cadence: number,
  after: number,
): number {
  let k = Math.floor(Math.max(0, after) / cadence);
  for (;;) {
    const t = k * cadence + offsetIn(seed, stream, cadence, k);
    if (t > after) return t;
    k++;
  }
}

/** Initial schedule and online mark for a fresh colony or a save that lacks them. */
export function newAegis(seed: number, minute: number): AegisState {
  return {
    tier: 1,
    tierChangedAt: minute,
    lastSeen: minute,
    nextAt: scheduleAfter(seed, 'main', cadenceOf(1), minute),
    nextExtraAt: 0,
    extraRate: 0,
    foundriesDestroyed: 0,
    attacks: [],
  };
}
