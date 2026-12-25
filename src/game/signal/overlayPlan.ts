/**
 * The Signal on the war table (M4d, pure): what the Signature overlay draws. A pulse round each noisy hex by
 * `signalLevel` of its net Signature, the dampened quiet wash and its edges, the Dampener Pylons' own field, the ship's
 * pulse, and the Pale recon sweep crossing the sky (with the recon craft closing in during Wren's warning). Nothing at
 * all in Act I. The view only turns this into sprites.
 */
import type { ColonyState } from '../../shared/colony';
import { hexKey, HEX_DIRECTIONS } from '../../shared/eden/hex';
import { signalOverlay, signalSheet } from '../../shared/signal/view';
import { quietLevel, signalLevel } from '../eden/art';

export interface PulseMark {
  key: string;
  q: number;
  r: number;
  /** 1..SIGNAL_LEVELS. */
  level: number;
}

export interface QuietMark {
  key: string;
  q: number;
  r: number;
  /** 1..QUIET_LEVELS. */
  level: number;
  /** The edge directions that face a hex outside the dampened area. */
  edges: number[];
}

export interface SignalOverlayPlan {
  pulses: PulseMark[];
  quiet: QuietMark[];
  /** Hexes with a standing Dampener Pylon (its field closes in on them). */
  fields: { key: string; q: number; r: number }[];
  /** The ship's own pulse level (0: none), drawn at the shuttle's berth. */
  ship: number;
}

/** The overlay's marks, or null in Act I. */
export function signalOverlayPlan(state: ColonyState): SignalOverlayPlan | null {
  const v = signalOverlay(state);
  if (!v) return null;
  const pulses: PulseMark[] = [];
  for (const h of v.pulses) {
    const level = signalLevel(h.net);
    if (level > 0) pulses.push({ key: h.key, q: h.q, r: h.r, level });
  }
  const area = new Set(v.quiet.map((c) => c.key));
  const quiet: QuietMark[] = [];
  for (const c of v.quiet) {
    const level = quietLevel(c.amount);
    if (level <= 0) continue;
    const edges: number[] = [];
    for (let d = 0; d < HEX_DIRECTIONS.length; d++) {
      const n = HEX_DIRECTIONS[d]!;
      if (!area.has(hexKey(c.q + n.q, c.r + n.r))) edges.push(d);
    }
    quiet.push({ key: c.key, q: c.q, r: c.r, level, edges });
  }
  const fields = state.eden.hexes
    .filter((h) => h.improvement === 'dampener_pylon')
    .map((h) => ({ key: hexKey(h.q, h.r), q: h.q, r: h.r }));
  return { pulses, quiet, fields, ship: signalLevel(v.ship) };
}

/** When the table's sky has something to show: a sweep passing (`start` to `end`) or Wren's warning before one. */
export type SweepWindow =
  { kind: 'sweep'; from: number; to: number } | { kind: 'warning'; from: number; to: number };

/** The sweep window now, or null (also in Act I). Worked out once a second: it reads the next sweep's slot. */
export function sweepWindow(state: ColonyState): SweepWindow | null {
  const sheet = signalSheet(state);
  if (!sheet) return null;
  const sw = sheet.sweep;
  if (sw.active && sw.endsAt !== null) return { kind: 'sweep', from: sw.at, to: sw.endsAt };
  if (sw.coming) return { kind: 'warning', from: sw.warnAt, to: sw.at };
  return null;
}

/** The recon sweep as the table shows it, at a fractional minute `now`. */
export interface SweepPlan {
  /** `sweep`: the sweep's curtain is crossing the table; `warning`: the recon craft is closing in. */
  kind: 'sweep' | 'warning';
  /** 0 to 1: how far the sweep has crossed (during the warning, how far the craft has come). */
  progress: number;
}

export function sweepPlan(window: SweepWindow | null, now: number): SweepPlan | null {
  if (!window || now < window.from || now >= window.to) return null;
  return {
    kind: window.kind,
    progress: Math.max(0, Math.min(1, (now - window.from) / Math.max(1, window.to - window.from))),
  };
}
