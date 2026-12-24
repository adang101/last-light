/**
 * What holds a call's hex (M4k): the archetype's pods at the tier the call opened at, with what its twist adds or takes
 * away. The same pods are weighed by auto-resolve and fought by hand. Pure; data only.
 */
import { ELITE_PODS, getArchetype, TRAP_PODS, WAVE_UNITS } from '../../data/calls';
import { ENEMY_VALUE, garrisonAtTier, garrisonValue } from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import type { Call } from '../colony/types';

const byTier = <T>(list: readonly T[], tier: number): T =>
  list[Math.min(list.length, Math.max(1, tier)) - 1] as T;

/** The pods on the map at the start. `trap`: with the pod lying in wait, if the beacon is bait. */
export function callPods(
  c: Pick<Call, 'archetype' | 'twist' | 'tier' | 'trap'>,
  trap: boolean,
): Pod[] {
  let pods = garrisonAtTier(getArchetype(c.archetype).pods, c.tier);
  // Scavengers got there first: one guard fewer in every pod.
  if (c.twist === 'already_looted')
    pods = pods.map((p) => (p.length > 1 ? p.slice(0, -1) : [...p]));
  if (c.twist === 'double_prize') pods = [...pods, [...byTier(ELITE_PODS, c.tier)]];
  if (trap && c.twist === 'false_call' && c.trap === true) {
    pods = [...pods, [...byTier(TRAP_PODS, c.tier)]];
  }
  return pods;
}

/** The second wave that arrives on its turn, or null. */
export function callWave(c: Pick<Call, 'twist' | 'wave'>): Pod | null {
  if (c.twist !== 'second_wave' || c.wave === undefined) return null;
  return WAVE_UNITS[c.wave] ?? null;
}

/** G of a call: everything that will come at the squad. */
export function callStrength(
  c: Pick<Call, 'archetype' | 'twist' | 'tier' | 'trap' | 'wave'>,
  trap: boolean,
): number {
  const wave = callWave(c);
  return garrisonValue(callPods(c, trap)) + (wave ? garrisonValue([wave]) : 0);
}

/**
 * A force made stronger or weaker (a call's consequence): Motes join the last pod, or units leave it, until the value is
 * about `share` times what it was. A force always keeps one unit.
 */
export function scaledPods(pods: readonly Pod[], share: number): Pod[] {
  const out = pods.map((p) => [...p]);
  if (share === 1 || out.length === 0) return out;
  const want = garrisonValue(out) * share;
  const mote = ENEMY_VALUE.mote as number;
  if (share > 1) {
    const n = Math.max(1, Math.round((want - garrisonValue(out)) / mote));
    for (let i = 0; i < n; i++) out[out.length - 1]!.push('mote');
    return out;
  }
  while (garrisonValue(out) > want && out.reduce((n, p) => n + p.length, 0) > 1) {
    const last = out[out.length - 1]!;
    last.pop();
    if (last.length === 0) out.pop();
  }
  return out;
}
