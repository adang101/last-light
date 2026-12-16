import { describe, expect, it } from 'vitest';
import { rosterRows } from '../../src/game/colony/assignPlan';
import { colonistRows, injuredLeft } from '../../src/game/colony/colonyText';
import { rosterModel } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import { soldierSheetModel } from '../../src/game/squads/soldierSheet';
import { t } from '../../src/i18n';
import { garrisoned, must } from './helpers';

describe('injured colonists and stationed soldiers', () => {
  it('shows the time left on the colonist sheet, the job and the roster', () => {
    const { s } = garrisoned();
    const c = s.colonists.find((x) => x.settlementId === null && !x.soldier)!;
    c.injuredUntil = s.minute + 75;
    expect(injuredLeft(c, s.minute)).toBe(75);
    expect(injuredLeft(c, s.minute + 80)).toBe(0);
    const rows = colonistRows(s, c.id)!;
    expect(rows.some((r) => r.kind === 'warn' && r.text.includes('1 h 15 min'))).toBe(true);
    expect(rows.find((r) => r.text === t('ui.colony.job'))!.value).toContain('1 h 15 min');
    const row = rosterRows(s, 'name' as never).find((r) => r.colonistId === c.id)!;
    expect(row.injuredMinutes).toBe(75);
    const healed = { ...s, minute: s.minute + 80 };
    expect(colonistRows(healed, c.id)!.some((r) => r.kind === 'warn')).toBe(false);
  });

  it('shows where a soldier is stationed on the roster and the soldier sheet', () => {
    const { s, ids, base } = garrisoned();
    const posted = must(s, { type: 'station', settlementId: base, soldierIds: [ids[0]!] });
    const entry = rosterModel(posted, posted.minute).entries.find(
      (e) => e.kind === 'soldier' && e.id === ids[0],
    )!;
    if (entry.kind !== 'soldier') throw new Error('not a soldier');
    expect(entry.station).toBe(t('eden.settlement.landfall'));
    expect(rowText(entry).status).toContain(t('eden.settlement.landfall'));
    const sheet = soldierSheetModel(posted, ids[0]!, posted.minute)!;
    expect(sheet.rows.some((r) => r.text === t('ui.squads.sheet.station'))).toBe(true);
    const other = rosterModel(posted, posted.minute).entries.find(
      (e) => e.kind === 'soldier' && e.id === ids[1],
    )!;
    if (other.kind !== 'soldier') throw new Error('not a soldier');
    expect(other.station).toBeNull();
  });
});
