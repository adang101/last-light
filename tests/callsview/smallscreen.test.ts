import { describe, expect, it } from 'vitest';
import { REPORT_LIST_MIN, reportWindow, timeColumnWidth } from '../../src/game/colony/reportLayout';

describe('the away report on a 360x640 phone', () => {
  // Measured in the app: a four-row top bar leaves 397 px above the tabs, and Made and Shuttle make a 250 px summary.
  const phone = { maxH: 397, fixedH: 72, summaryH: 250, rowsH: 852, footerH: 80 };

  it('always has a timeline window: the summary scrolls with it when there is no room for both', () => {
    const win = reportWindow(phone);
    expect(win.compact).toBe(true);
    expect(win.listH).toBeGreaterThanOrEqual(REPORT_LIST_MIN);
    expect(win.contentH).toBe(phone.summaryH + phone.rowsH);
    expect(win.cardH).toBeLessThanOrEqual(phone.maxH);
  });

  it('keeps the summary put where both fit', () => {
    const win = reportWindow({ ...phone, maxH: 700 });
    expect(win.compact).toBe(false);
    expect(win.listH).toBe(700 - 72 - 250 - 80);
    expect(reportWindow({ ...phone, rowsH: 46, maxH: 440 }).compact).toBe(false);
  });

  it('gives a long clock time its room before the text', () => {
    expect(timeColumnWidth(60)).toBe(96);
    // The text starts TIME_COL + 4 from the row and the time 10 in: it must end before the text starts.
    for (const widest of [90, 104, 130])
      expect(10 + widest).toBeLessThan(timeColumnWidth(widest) + 4);
  });
});
