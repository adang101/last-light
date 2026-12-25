import { describe, expect, it } from 'vitest';
import { REPORT_LIST_MIN, reportWindow, timeColumnWidth } from '../../src/game/colony/reportLayout';
import { BAR_MAX, BAR_SLOT, barFit } from '../../src/game/battle/abilityBar';
import { t } from '../../src/i18n';
import { sendWarning } from '../../src/game/eden/settlementPanel';
import { hexKey } from '../../src/shared/eden/hex';
import { edenIndex } from '../../src/shared/eden/rules';
import { colony } from '../calls/helpers';
import { rosterWindow, rowIndexAt } from '../../src/game/squads/rosterModel';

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
    expect(reportWindow({ ...phone, rowsH: 46, maxH: 460 }).compact).toBe(false);
  });

  it('gives a long clock time its room before the text', () => {
    expect(timeColumnWidth(60)).toBe(96);
    // The text starts TIME_COL + 4 from the row and the time 10 in: it must end before the text starts.
    for (const widest of [90, 104, 130])
      expect(10 + widest).toBeLessThan(timeColumnWidth(widest) + 4);
  });
});

describe('the squads roster on a 360x640 phone', () => {
  // Measured in the app, under a four-row top bar: the title block ends at 264, the event line starts at 544.
  const phone = { fixedBottom: 264, bottom: 544, headerH: 125, rowH: 92, gap: 6 };

  it('always has room for two soldiers: the header scrolls with them', () => {
    const win = rosterWindow(phone);
    expect(win.lead).toBe(phone.headerH);
    expect(win.h).toBeGreaterThanOrEqual(2 * 92 + 6);
    // A page never passes a row by, since only whole rows are drawn.
    expect(win.page + 92 + 6).toBeLessThanOrEqual(win.h);
  });

  it('keeps the header put on a tall screen', () => {
    const win = rosterWindow({ ...phone, bottom: phone.bottom + 200 });
    expect([win.lead, win.y]).toEqual([0, phone.fixedBottom + phone.headerH]);
  });

  it('finds the row under a tap behind the scrolled header', () => {
    const list = { x: 0, y: 100, w: 300, h: 300 };
    const lead = 120;
    expect(rowIndexAt(list, 0 - lead, 5, 92, 6, 50, 150)).toBe(-1); // on the header
    expect(rowIndexAt(list, 0 - lead, 5, 92, 6, 50, 230)).toBe(0);
    expect(rowIndexAt(list, lead - lead, 5, 92, 6, 50, 150)).toBe(0); // the header scrolled away
  });
});

describe('the ability bar on a 360 px phone', () => {
  it('has all its slots on screen, and keeps its spacing where there is room', () => {
    const { x, gap } = barFit(360);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + BAR_MAX * BAR_SLOT + (BAR_MAX - 1) * gap).toBeLessThanOrEqual(360);
    expect(barFit(390).gap).toBe(6);
  });
});

describe('the send-down sheet’s warning', () => {
  it('speaks of a Contested centre, and of a settlement with no Rations that makes none', () => {
    const s = colony('act2');
    const at = s.eden.settlements[0]!;
    const centre = edenIndex(s.eden).get(hexKey(at.q, at.r))!;
    at.stockpile.rations = 50;
    expect(sendWarning(s, at.id)).toBeNull();

    centre.contested = { left: 100, force: 10 };
    expect(sendWarning(s, at.id)).toBe(t('ui.eden.send.contested'));
    delete centre.contested;

    at.stockpile.rations = 0;
    centre.terrain = 'ash';
    centre.river = false;
    for (const h of s.eden.hexes) if (h.improvement === 'farm') delete h.improvement;
    expect(sendWarning(s, at.id)).toBe(t('ui.eden.send.no_rations'));
    centre.terrain = 'flats';
    expect(sendWarning(s, at.id)).toBeNull();
  }, 60_000);
});
