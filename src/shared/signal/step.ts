/**
 * The Signal's step (one minute, after research): recon sweeps begin and end, then Detection follows Signature. Every
 * transition depends only on the state and the minute, so one long jump equals any split. Inert in Act I.
 */
import {
  DETECTION_FALL_PER_HOUR,
  DETECTION_RISE_PER_POINT_HOUR,
  GHOST_REFIT_FLOOR,
  GRACE_FACTOR,
  GRACE_MINUTES,
  NOISE_FLOOR,
  SWEEP_MINUTES,
} from '../../data/signal/balance';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { hasNode } from '../research/effects';
import { signatureMemo } from './signature';
import { detectionCap, ensureSignal, signalOn } from './state';
import { sweepSlot, sweepsAt } from './sweeps';

const HOUR = 60;
const DAY = 1440;

/** The noise floor: 8, and 2 more with the Ghost Refit (Act III's research). */
export const noiseFloorOf = (s: Pick<ColonyState, 'research'>): number =>
  NOISE_FLOOR + (hasNode(s, 'ghost_refit') ? GHOST_REFIT_FLOOR : 0);

/** Is the Signal in its grace day (the first 24 hours, Detection rising at half rate)? */
export const inGrace = (g: { since: number }, now: number): boolean =>
  now < g.since + GRACE_MINUTES;

/**
 * Detection's change per hour at a Signature: +0.1 per point above the floor (half in the grace day), or -0.25 at or below
 * it. This is the one place the rate is worked out; the step and the Signal sheet both read it.
 */
export function detectionRatePerHour(signature: number, floor: number, grace: boolean): number {
  if (signature > floor) {
    return (signature - floor) * DETECTION_RISE_PER_POINT_HOUR * (grace ? GRACE_FACTOR : 1);
  }
  return -DETECTION_FALL_PER_HOUR;
}

export function stepSignal(s: ColonyState, now: number, events: ColonyEvent[]): void {
  if (!signalOn(s)) return;
  const g = ensureSignal(s, now);
  if (!g) return;

  // Sweeps: one ends; the day's slot is settled once it is reached (a sweep comes only at Detection 26 and up).
  if (g.sweep && now >= g.sweep.end) {
    g.sweep = null;
    events.push({ type: 'sweep_ended', minute: now });
  }
  const day = Math.floor(now / DAY);
  if (g.sweepDay < day) {
    const slot = sweepSlot(s.seed, day);
    if (now >= slot) {
      g.sweepDay = day;
      if (sweepsAt(g.detection) && now < slot + SWEEP_MINUTES) {
        g.sweep = { start: slot, end: slot + SWEEP_MINUTES };
        events.push({ type: 'sweep_started', minute: now, endsAt: g.sweep.end });
      }
    }
  }
  for (const [region, until] of Object.entries(g.boosts)) {
    if (until !== undefined && now >= until) delete g.boosts[region as keyof typeof g.boosts];
  }

  // Detection follows Signature.
  const rate = detectionRatePerHour(signatureMemo(s), noiseFloorOf(s), inGrace(g, now));
  g.detection = Math.max(0, Math.min(detectionCap(s), g.detection + rate / HOUR));
}
