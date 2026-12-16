import { describe, expect, it } from 'vitest';
import { createColony } from '../../src/shared/colony';
import type { ColonyReport } from '../../src/shared/colony/report';
import { demoReport } from '../../src/game/colony/demoReport';
import {
  entryText,
  formatAfter,
  formatClock,
  formatDuration,
  lookupFrom,
  reportModel,
  shuttleLines,
  spansDays,
  strikeNames,
} from '../../src/game/colony/reportText';

describe('colony report text', () => {
  it('formats durations with the two largest units', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(8 * 60 + 12)).toBe('8h 12m');
    expect(formatDuration(24 * 60)).toBe('1d');
    expect(formatDuration(2 * 1440 + 3 * 60 + 30)).toBe('2d 3h');
    expect(formatAfter(80)).toBe('+1h 20m');
  });

  it('formats a clock time in a given zone, with the weekday when asked', () => {
    // 2026-01-05 (a Monday) 14:32 UTC
    const minute = Date.UTC(2026, 0, 5, 14, 32) / 60_000;
    expect(formatClock(minute, false, 'en-GB', 'UTC')).toBe('14:32');
    expect(formatClock(minute, true, 'en-GB', 'UTC')).toContain('Mon');
  });

  it('knows when a report spans midnight', () => {
    const base = Date.UTC(2026, 0, 5, 22, 0) / 60_000;
    const r = { fromMinute: base, toMinute: base + 180 } as ColonyReport;
    expect(spansDays(r, 'UTC')).toBe(true);
    expect(spansDays({ ...r, toMinute: base + 30 }, 'UTC')).toBe(false);
  });

  it('names one or two strikers and counts beyond that', () => {
    expect(strikeNames([])).toBeNull();
    expect(strikeNames(['Ana'])).toBe('Ana');
    expect(strikeNames(['Ana', 'Bo'])).toBe('Ana and Bo');
    expect(strikeNames(['Ana', 'Bo', 'Cy'])).toBeNull();
  });

  it('builds a line for every entry kind from the demo report', () => {
    const state = createColony(7, 100_000);
    const report = demoReport(state);
    const model = reportModel(report, lookupFrom(state));
    expect(model.away).toBe('8h 12m');
    expect(model.capped).toBeNull();
    expect(model.produced.map((p) => p.id)).toEqual(['rations', 'alloys', 'data', 'cryo']);
    expect(model.lines).toHaveLength(report.entries.length);
    for (const line of model.lines) {
      expect(line.text).not.toMatch(/\{|undefined|\?/);
      expect(line.after).toMatch(/^\+/);
    }
    const strikes = report.entries.filter((e) => e.kind === 'strike');
    const texts = strikes.map((e) => entryText(e, lookupFrom(state)).text);
    expect(texts[0]).toMatch(/on strike until/);
    expect(texts[2]).toMatch(/^3 colonists on strike\. Still striking/);
  });

  it('says the colony waited when the time away was capped', () => {
    const state = createColony(7, 100_000);
    const model = reportModel({ ...demoReport(state), capped: true }, lookupFrom(state));
    expect(model.capped).toContain('7 days');
  });

  it('has no shuttle block when the shuttle did not fly', () => {
    const state = createColony(7, 100_000);
    const quiet = { ...demoReport(state), shuttle: { runs: 0, delivered: {}, down: 0, up: 0 } };
    expect(reportModel(quiet, lookupFrom(state)).shuttle).toBeNull();
  });

  it('writes the shuttle block: runs, what was shipped up, who travelled', () => {
    const state = createColony(7, 100_000);
    const model = reportModel(demoReport(state), lookupFrom(state));
    expect(model.shuttle).not.toBeNull();
    expect(shuttleLines(model.shuttle!)).toEqual([
      '2 shuttle runs',
      'Shipped up: +96 Rations, +140 Alloys, +18 Data',
      '4 colonists down, 1 colonist up',
    ]);
  });

  it('says nothing shipped, and leaves out the people line when nobody travelled', () => {
    const lines = shuttleLines({ runs: '1 shuttle run', delivered: [], people: null });
    expect(lines).toEqual(['1 shuttle run', 'Nothing shipped up.']);
  });
});
