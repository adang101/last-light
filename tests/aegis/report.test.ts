import { describe, expect, it } from 'vitest';
import { entryText, lookupFrom } from '../../src/game/colony/reportText';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { markSeen } from '../../src/shared/aegis';
import { founded, settle } from '../eden/helpers';

describe('the report tells of the Aegis', () => {
  it('lists attacks, alert changes and interceptions, each with text', () => {
    const { s, id } = founded(7);
    s.aegis.act = 5;
    s.aegis.foundriesDestroyed = 20;
    settle(s, id, 6);
    s.resources.alloys = 4000;
    s.resources.rations = 50000;
    s.eden.shuttle.up = s.colonists
      .filter((c) => c.settlementId === id)
      .slice(0, 2)
      .map((c) => c.id);
    markSeen(s, 0);
    const after = simulate(s, 60 * 24 * 3);
    const report = buildColonyReport(s, after.state, after.events);
    const kinds = new Set(report.entries.map((e) => e.kind));
    expect(kinds.has('alert')).toBe(true);
    expect(kinds.has('counterattack') || kinds.has('intercepted')).toBe(true);
    const lookup = lookupFrom(s);
    for (const e of report.entries) {
      const text = entryText(e, lookup).text;
      expect(text, e.kind).not.toMatch(/^colony\.|^aegis\.|undefined/);
      expect(text.length).toBeGreaterThan(0);
    }
  });
});
