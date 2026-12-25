/**
 * The Pale's recon sweeps (bible: "Detection"): from Detection 26 one passes each server day, at a seeded minute, for two
 * hours. Wren warns an hour ahead (the Sensor Suite adds its lead). While one passes the Aegis goes still: counterattacks
 * and Vigil passes that come due wait for its end, and none is lost.
 */
import {
  DETECTION_BANDS,
  SWEEP_FROM_DETECTION,
  SWEEP_MINUTES,
  SWEEP_WARNING_MINUTES,
} from '../../data/signal/balance';
import type { ColonyState } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { signalOn } from './state';

const DAY = 1440;

/** The minute of server day `day` a sweep would begin at. It leaves room for the warning before and the sweep after, inside the day. */
export function sweepSlot(seed: number, day: number): number {
  const lo = SWEEP_WARNING_MINUTES + 60; // the warning, with the Sensor Suite's lead, never reaches back into yesterday
  const hi = DAY - SWEEP_MINUTES - 1;
  return day * DAY + new Rng(seedFromString(`${seed}:sweep:${day}`)).int(lo, hi);
}

/** Is a sweep passing at `now`? Always false in Act I. */
export function sweeping(s: Pick<ColonyState, 'aegis' | 'signal'>, now: number): boolean {
  return signalOn(s) && s.signal?.sweep != null && now < s.signal.sweep.end;
}

/** Detection's band (0 to 4): 0 to 25, 26 to 50, 51 to 75, 76 to 90, 91 and up. */
export function bandOf(detection: number): number {
  let band = 0;
  for (let i = 0; i < DETECTION_BANDS.length; i++) {
    if (detection >= (DETECTION_BANDS[i] as number)) band = i;
  }
  return band;
}

/** Will the Pale sweep at Detection `d`? */
export const sweepsAt = (d: number): boolean => d >= SWEEP_FROM_DETECTION;

export interface NextSweep {
  /** The slot's minute: the day's seeded minute (today's if still ahead, else tomorrow's). */
  at: number;
  /** When Wren's warning opens: an hour ahead, plus the Sensor Suite's lead. */
  warnAt: number;
  /** True while Detection is high enough for the sweep to come at all. */
  coming: boolean;
  /** A sweep is passing now (and until `endsAt`). */
  active: boolean;
  endsAt: number | null;
}

/** The next sweep as the Signal sheet shows it; `sensorLead` is the Sensor Suite's early warning in minutes. */
export function nextSweep(
  s: ColonyState,
  sensorLead: number,
  now: number = s.minute,
): NextSweep | null {
  if (!signalOn(s) || !s.signal) return null;
  const g = s.signal;
  const lead = SWEEP_WARNING_MINUTES + sensorLead;
  if (g.sweep && now < g.sweep.end) {
    return {
      at: g.sweep.start,
      warnAt: g.sweep.start - lead,
      coming: true,
      active: true,
      endsAt: g.sweep.end,
    };
  }
  let day = Math.floor(now / DAY);
  let at = sweepSlot(s.seed, day);
  // Today's slot is taken once it has been settled (it passed or was skipped), or when its sweep would be over.
  if (g.sweepDay >= day || now >= at + SWEEP_MINUTES) {
    day = Math.max(day, g.sweepDay) + 1;
    at = sweepSlot(s.seed, day);
  }
  return {
    at,
    warnAt: at - lead,
    coming: sweepsAt(g.detection),
    active: false,
    endsAt: null,
  };
}
