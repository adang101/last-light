import { describe, expect, it } from 'vitest';
import {
  contestedRows,
  garrisonRows,
  stationCandidates,
  stationedRows,
  strikeRows,
} from '../../src/game/aegis/garrisonText';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { settlementPanelModel } from '../../src/game/eden/settlementPanel';
import { applyAction } from '../../src/shared/colony';
import { t } from '../../src/i18n';
import { hexGarrison } from '../../src/shared/aegis';
import { hexOf } from '../eden/helpers';
import { garrisoned, must, post, strike } from './helpers';

const MS = 60_000;

describe('the garrison breakdown', () => {
  it('shows the total with its parts: militia, stationed soldiers, and the Wall', () => {
    const { s, ids, base, hex } = garrisoned();
    const bare = garrisonRows(s, hex, s.minute);
    expect(bare[0]!.kind).toBe('head');
    const total = (rows: ReturnType<typeof garrisonRows>) =>
      Number(rows.find((r) => r.text === t('ui.aegis.garrison.total'))!.value);
    expect(total(bare)).toBe(hexGarrison(s, hex, s.minute).total);
    const posted = post(s, base, ids.slice(0, 3));
    const rows = garrisonRows(posted, hex, posted.minute);
    expect(total(rows)).toBeGreaterThan(total(bare));
    expect(total(rows)).toBe(hexGarrison(posted, hex, posted.minute).total);
  });

  it('is empty for land nobody holds', () => {
    const { s } = garrisoned();
    const far =
      s.eden.hexes.find((h) => h.q === 3 && h.r === 0) ?? s.eden.hexes[s.eden.hexes.length - 1]!;
    expect(garrisonRows(s, `${far.q},${far.r}`, s.minute)).toEqual([]);
  });
});

describe('Contested hexes and strikes on the hex sheet', () => {
  it('shows the Contested countdown in online minutes and the garrison against the force', () => {
    const { s, hex } = garrisoned();
    hexOf(s, hex).contested = { left: 95, force: 40 };
    const rows = contestedRows(s, hex, s.minute);
    expect(rows.find((r) => r.text === t('ui.aegis.contested.left'))!.value).toBe('1 h 35 min');
    expect(rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(rows.some((r) => r.text === t('ui.aegis.contested.online'))).toBe(true);
    expect(hexSheetModel(s, hex, s.minute, s.minute * MS)!.rows).toEqual(
      expect.arrayContaining([expect.objectContaining({ text: t('ui.aegis.contested.left') })]),
    );
    expect(contestedRows(s, '0,0', s.minute)).toEqual([]);
  });

  it('shows an inbound strike with its countdown, and a landed one', () => {
    const { s, hex } = garrisoned();
    const a = strike(s, hex, { landAt: s.minute + 30 });
    const rows = strikeRows(s, hex, s.minute * MS);
    expect(rows.map((r) => r.text).join(' ')).toContain('30 min');
    a.status = 'awaiting_battle';
    expect(
      strikeRows(s, hex, s.minute * MS).some((r) => r.text === t('ui.aegis.strike.landed')),
    ).toBe(true);
    expect(strikeRows(s, '0,0', 0)).toEqual([]);
  });
});

describe('stationing soldiers', () => {
  it('offers every enlisted soldier in roster order, with who is where', () => {
    const { s, ids, base } = garrisoned();
    const posted = must(s, { type: 'station', settlementId: base, soldierIds: [ids[2]!] });
    const list = stationCandidates(posted, { id: base }, posted.minute);
    expect(list).toHaveLength(5);
    expect(list.map((c) => c.id)).toEqual(ids);
    expect(list.filter((c) => c.here).map((c) => c.id)).toEqual([ids[2]]);
    expect(list.every((c) => c.here || c.elsewhere === null)).toBe(true);
    expect(stationedRows(posted, { id: base }, posted.minute)).toHaveLength(1);
    expect(stationedRows(s, { id: base }, s.minute)[0]!.text).toBe(t('ui.aegis.garrison.nobody'));
  });

  it('offers Garrison on the settlement and on a held hex, disabled without soldiers', () => {
    const { s, ids, base, hex } = garrisoned();
    const panel = settlementPanelModel(s, base, s.minute)!;
    const g = panel.actions.find((a) => a.id === 'garrison')!;
    expect(g.command).toEqual({ kind: 'garrison', settlementId: base });
    expect(g.enabled).toBe(true);
    expect(hexSheetModel(s, hex, s.minute)!.actions.some((a) => a.id === 'garrison')).toBe(true);
    const none = settlementPanelModel(
      { ...s, colonists: s.colonists.map((c) => ({ ...c, soldier: undefined })) },
      base,
      s.minute,
    )!;
    const off = none.actions.find((a) => a.id === 'garrison')!;
    expect(off.enabled).toBe(false);
    expect(off.reasonKey).toBe('ui.aegis.reason.no_soldiers');
    void ids;
  });

  it('neither offers nor takes a Cinder who is still riding home from a drop', () => {
    const { s, ids, base } = garrisoned();
    s.colonists.find((c) => c.id === ids[0])!.soldier!.homeAt = s.minute + 100;
    const list = stationCandidates(s, { id: base }, s.minute);
    expect(list.filter((c) => c.busy).map((c) => c.id)).toEqual([ids[0]]);
    const res = applyAction(
      s,
      { type: 'station', settlementId: base, soldierIds: [ids[0]!] },
      s.minute,
    );
    expect(res).toMatchObject({ ok: false, error: 'colony.error.mission_busy' });
  });

  it('shows a wounded soldier with the time left', () => {
    const { s, ids, base } = garrisoned();
    let p = must(s, { type: 'station', settlementId: base, soldierIds: [ids[0]!] });
    p = {
      ...p,
      colonists: p.colonists.map((c) =>
        c.id === ids[0] && c.soldier
          ? { ...c, soldier: { ...c.soldier, woundedUntil: p.minute + 90 } }
          : c,
      ),
    };
    expect(
      stationCandidates(p, { id: base }, p.minute).find((c) => c.id === ids[0])!.woundMinutes,
    ).toBe(90);
    expect(stationedRows(p, { id: base }, p.minute)[0]!.value).toContain('1 h 30 min');
  });
});
