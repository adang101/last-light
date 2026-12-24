/** Creating, copying and reading the Signal's state (M4d). Kept free of rules so the colony state can import it. */
import { ACT_DETECTION_CAP, SIGNAL_FROM_ACT } from '../../data/signal/balance';
import type { ColonyState, SignalState } from '../colony/types';

export const newSignal = (since: number): SignalState => ({
  detection: 0,
  since,
  sweep: null,
  sweepDay: -1,
  boosts: {},
  runUntil: 0,
});

export const cloneSignal = (g: SignalState): SignalState => ({
  ...g,
  sweep: g.sweep ? { ...g.sweep } : null,
  boosts: { ...g.boosts },
});

/** The act the story is in (1 to 5); until the campaign sets it, Act I. */
export const actOfState = (s: Pick<ColonyState, 'aegis'>): number => s.aegis.act ?? 1;

/** Does the Signal count at all: from Act II. In Act I everything here is hidden and inert. */
export const signalOn = (s: Pick<ColonyState, 'aegis'>): boolean =>
  actOfState(s) >= SIGNAL_FROM_ACT;

/** The most Detection the current act allows until its finale. */
export function detectionCap(s: Pick<ColonyState, 'aegis'>): number {
  const act = Math.min(ACT_DETECTION_CAP.length, Math.max(1, actOfState(s)));
  return ACT_DETECTION_CAP[act - 1] as number;
}

/**
 * The Signal's state, created on the first call once the act is II or later (a colony that begins Act II through the
 * campaign, a test or an old save gets it the same way). `now` is the minute the Signal begins at.
 */
export function ensureSignal(s: ColonyState, now: number): SignalState | undefined {
  if (!signalOn(s)) return undefined;
  if (!s.signal) s.signal = newSignal(now);
  return s.signal;
}
