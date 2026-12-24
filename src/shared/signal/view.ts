/**
 * The Signal's read models (M4d): what the screens of the slice after this one show, as pure data. The Signal sheet (the
 * sources, the floor, the rate a day, the next sweep), the top bar's meter, and the war table's Signature overlay. Every
 * one is null in Act I: nothing about the Signal is shown there.
 */
import { ACT_DETECTION_CAP } from '../../data/signal/balance';
import type { ColonyState, RegionId } from '../colony/types';
import { sensorLead } from '../vault/step';
import { signatureBreakdown } from './signature';
import type { HexSignature, SignatureBreakdown } from './signature';
import { detectionRatePerHour, inGrace, noiseFloorOf } from './step';
import { actOfState, detectionCap, signalOn } from './state';
import { bandOf, nextSweep } from './sweeps';
import type { NextSweep } from './sweeps';

const DAY = 24;

export interface SignalSourceRow {
  id: string;
  /** `signal.source.<id>`. */
  labelKey: string;
  amount: number;
  count: number;
}

export interface SignalSheetView {
  signature: number;
  floor: number;
  detection: number;
  cap: number;
  /** 0 (nothing) to 4 (the harvest fleet is inbound). */
  band: number;
  sources: SignalSourceRow[];
  /** What the ship adds and what Eden adds, after dampening. */
  ship: number;
  eden: number;
  /** Detection's change an hour and a day at the current Signature (negative: falling). */
  perHour: number;
  perDay: number;
  /** The first day's half-rate teaching period. */
  grace: boolean;
  graceLeft: number;
  /** Detection is at the act's cap (it holds there until the act's finale). */
  atCap: boolean;
  /** Days until Detection reaches the cap at the current rate; null when it is not rising or is there already. */
  daysToCap: number | null;
  sweep: NextSweep;
  /** Regions where the Aegis is riled, and until when. */
  riled: { region: RegionId; until: number }[];
}

export function signalSheet(s: ColonyState): SignalSheetView | null {
  if (!signalOn(s) || !s.signal) return null;
  const g = s.signal;
  const b = signatureBreakdown(s);
  const floor = noiseFloorOf(s);
  const grace = inGrace(g, s.minute);
  const perHour = detectionRatePerHour(b.total, floor, grace);
  const cap = detectionCap(s);
  const atCap = g.detection >= cap;
  return {
    signature: b.total,
    floor,
    detection: g.detection,
    cap,
    band: bandOf(g.detection),
    // (`signal.source.*` keys each have an icon; what calls add has none yet.)
    sources: b.lines.map((l) => ({
      ...l,
      labelKey: l.id === 'calls' ? 'signal.calls' : `signal.source.${l.id}`,
    })),
    ship: b.ship,
    eden: b.eden,
    perHour,
    perDay: perHour * DAY,
    grace,
    graceLeft: grace ? g.since + 1440 - s.minute : 0,
    atCap,
    daysToCap: perHour > 0 && !atCap ? (cap - g.detection) / (perHour * DAY) : null,
    sweep: nextSweep(s, sensorLead(s)) as NextSweep,
    riled: (Object.entries(g.boosts) as [RegionId, number][])
      .filter(([, until]) => until > s.minute)
      .map(([region, until]) => ({ region, until }))
      .sort((x, y) => (x.region < y.region ? -1 : 1)),
  };
}

/** The top bar's meter: Signature with Detection under it, from Act II. */
export interface SignalMeterView {
  signature: number;
  floor: number;
  detection: number;
  cap: number;
  band: number;
  /** Signature is above the floor: Detection is rising. */
  loud: boolean;
  /** A sweep is passing now. */
  sweeping: boolean;
}

export function signalMeter(s: ColonyState): SignalMeterView | null {
  if (!signalOn(s) || !s.signal) return null;
  const signature = signatureBreakdown(s).total;
  const floor = noiseFloorOf(s);
  return {
    signature,
    floor,
    detection: s.signal.detection,
    cap: ACT_DETECTION_CAP[Math.min(ACT_DETECTION_CAP.length, actOfState(s)) - 1] as number,
    band: bandOf(s.signal.detection),
    loud: signature > floor,
    sweeping: s.signal.sweep !== null && s.minute < s.signal.sweep.end,
  };
}

/** The war table's Signature overlay: the soft pulse round each noisy hex and the quiet zones the dampeners make. */
export interface SignalOverlayView {
  /** The ship's own part, shown at the Ember. */
  ship: number;
  pulses: HexSignature[];
  quiet: SignatureBreakdown['covered'];
}

export function signalOverlay(s: ColonyState): SignalOverlayView | null {
  if (!signalOn(s)) return null;
  const b = signatureBreakdown(s);
  return { ship: b.ship, pulses: b.hexes, quiet: b.covered };
}
