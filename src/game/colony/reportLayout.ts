/**
 * The away report's two measures that a short screen or a long clock time can break: the timeline's window and the width of
 * the time column. Pure, so tests can pin them.
 */

/** The least the scrolled area may be, in px: below it the whole summary scrolls with the timeline. */
export const REPORT_LIST_MIN = 120;

export interface ReportWindow {
  cardH: number;
  /** Height of the scrolled area: never below REPORT_LIST_MIN when there is more to read than fits. */
  listH: number;
  /** The summary scrolls with the timeline, under the title; else it stays put above it. */
  compact: boolean;
  /** Everything the scrolled area holds. */
  contentH: number;
}

export function reportWindow(a: {
  /** The most the card may be. */
  maxH: number;
  /** The title block, which always stays put. */
  fixedH: number;
  /** The summary under it (made, eaten, morale, shuttle and the timeline's heading). */
  summaryH: number;
  rowsH: number;
  footerH: number;
}): ReportWindow {
  const whole = a.fixedH + a.summaryH + a.footerH;
  const compact = a.maxH - whole < Math.min(REPORT_LIST_MIN, a.rowsH);
  const headerH = compact ? a.fixedH : a.fixedH + a.summaryH;
  const contentH = compact ? a.summaryH + a.rowsH : a.rowsH;
  const cardH = Math.min(a.maxH, headerH + contentH + a.footerH);
  return { cardH, listH: Math.max(0, cardH - headerH - a.footerH), compact, contentH };
}

/** The time column: wide enough for the widest time shown (a 12-hour clock with a weekday is long). */
export const timeColumnWidth = (widest: number): number => Math.max(96, Math.ceil(widest) + 16);
