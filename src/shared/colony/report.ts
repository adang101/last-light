/**
 * The colony report (M2e): what happened while the player was away, built from the state they last saw,
 * the state now and the events `simulate` returned in between. Pure and deterministic, like the rest of the
 * rules; every number in it can be checked against the two states to the unit.
 */
import type { ColonyEvent, ColonyState, ResourceId, RoomTypeId } from './types';

/** The report is shown only after at least this long away (bible: M2e). */
export const REPORT_MIN_MINUTES = 10;

/** One line of the report's timeline, at the server minute it happened. */
export type ReportEntry =
  | { kind: 'tray_full'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'build_done'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'upgrade_done'; minute: number; roomId: string; roomType: RoomTypeId }
  | { kind: 'dig_done'; minute: number; layer: number }
  /** A power shortage, with the minute it ended (null: still short at the end of the report). */
  | { kind: 'power_shortage'; minute: number; until: number | null; roomIds: string[] }
  /** Out of rations, with the minute the colony was fed again (null: still hungry). */
  | { kind: 'hungry'; minute: number; until: number | null }
  /** Colonists who went on strike at the same minute, grouped, with when the last of them returned. */
  | {
      kind: 'strike';
      minute: number;
      until: number | null;
      colonistIds: string[];
    }
  | { kind: 'cryo_gift'; minute: number; amount: number };

export interface ColonyReport {
  fromMinute: number;
  toMinute: number;
  /** toMinute - fromMinute. */
  awayMinutes: number;
  /** True when the time away passed MAX_OFFLINE_MINUTES (the colony waited after that). */
  capped: boolean;
  /** Made into trays while away, per resource (whole units, rounded down; resources with 0 left out). */
  produced: Partial<Record<ResourceId, number>>;
  /** Rations eaten from stores while away (exact: the stores' drop). */
  eaten: number;
  /** Average colonist morale before and after (0..100, rounded to whole numbers). */
  moraleBefore: number;
  moraleAfter: number;
  /** Timeline, sorted by minute (ties keep the simulation's order). */
  entries: ReportEntry[];
}

/**
 * Build the report for the time between `before` (the colony as the player last saw it) and `after`
 * (`simulate(before, now).state`), from that simulation's `events`.
 */
export function buildColonyReport(
  before: ColonyState,
  after: ColonyState,
  events: readonly ColonyEvent[],
): ColonyReport {
  // Contract stub: implemented in the M2e report slice.
  void events;
  return {
    fromMinute: before.minute,
    toMinute: after.minute,
    awayMinutes: after.minute - before.minute,
    capped: false,
    produced: {},
    eaten: 0,
    moraleBefore: 0,
    moraleAfter: 0,
    entries: [],
  };
}

/** True when a report should be shown for this much time away. */
export function shouldReport(report: ColonyReport): boolean {
  return report.awayMinutes >= REPORT_MIN_MINUTES;
}
