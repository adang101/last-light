import { describe, expect, it } from 'vitest';
import { alertChipModel, alertSheetRows } from '../../src/game/aegis/alertText';
import { topBarModel } from '../../src/game/colony/colonyText';
import { t } from '../../src/i18n';
import { alertSummary } from '../../src/shared/aegis';
import { garrisoned, strike } from './helpers';

describe('the Alert chip', () => {
  it('shows the tier name and the Footprint against the next threshold', () => {
    const { s } = garrisoned();
    const a = alertSummary(s);
    const chip = alertChipModel(s);
    expect(chip.tier).toBe(a.tier);
    expect(chip.name).toBe(t(`aegis.tier.${a.tier}`));
    expect(chip.value).toBe(
      a.nextTierAt === null ? `${a.footprint.total}` : `${a.footprint.total}/${a.nextTierAt}`,
    );
    expect(chip.hot).toBe(false);
    expect(topBarModel(s).alert).toEqual(chip);
  });

  it('turns hot while a strike is inbound, landed or fought, not while one only waits', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { status: 'waiting', hex: null });
    expect(alertChipModel(s).hot).toBe(false);
    strike(s, hex, { status: 'warning' });
    expect(alertChipModel(s).hot).toBe(true);
  });
});

describe('the Alert sheet', () => {
  it('lists the Footprint parts, the total, the cadence and the next strike', () => {
    const { s } = garrisoned();
    const rows = alertSheetRows(s);
    const text = rows.map((r) => `${r.text} ${r.value ?? ''}`).join('\n');
    expect(rows[0]!.kind).toBe('title');
    expect(text).toContain(t('ui.aegis.sheet.total'));
    expect(text).toContain(t('ui.aegis.sheet.cadence'));
    const total = rows.find((r) => r.text === t('ui.aegis.sheet.total'))!;
    expect(total.value).toBe(String(alertSummary(s).footprint.total));
  });

  it('gives only a coarse cadence, never a countdown to the next strike (L1)', () => {
    const { s } = garrisoned();
    s.aegis.nextAt = s.minute + 90;
    const rows = alertSheetRows(s);
    expect(rows.find((r) => r.text === t('ui.aegis.sheet.next_strike'))).toBeUndefined();
    const cadence = rows.find((r) => r.text === t('ui.aegis.sheet.cadence'))!;
    expect(cadence.value).toMatch(/^about every \d+ h$/);
  });

  it('shows no strike rows when the player holds nothing (L1)', () => {
    const { s } = garrisoned();
    s.eden.settlements = [];
    const rows = alertSheetRows(s);
    expect(rows.some((r) => r.text === t('ui.aegis.sheet.cadence'))).toBe(false);
  });

  it('says so when the player is away', () => {
    const { s } = garrisoned();
    s.aegis.lastSeen = s.minute - 500;
    const rows = alertSheetRows(s);
    expect(rows.some((r) => r.text === t('ui.aegis.sheet.offline'))).toBe(true);
  });
});
