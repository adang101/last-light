import { describe, expect, it } from 'vitest';
import { FOUND_COST_ALLOYS } from '../../src/data/eden/balance';
import { buildBlockedReason, buildOptions, hexSheetModel } from '../../src/game/eden/hexSheet';
import { availability } from '../../src/game/eden/sheetModel';
import { t } from '../../src/i18n';
import { cloneState } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { RING1, founded, hexOf, must, reveal, setTerrain, settle } from '../eden/helpers';
import { uniformColony } from '../colony/helpers';

const FLATS = RING1[0] as string;
const CANYON = RING1[1] as string;

function colony(pop = 4): { s: ColonyState; id: string } {
  const f = founded(1);
  setTerrain(f.s, FLATS, 'flats');
  setTerrain(f.s, CANYON, 'canyon');
  f.s.resources.alloys = 1000;
  settle(f.s, f.id, pop);
  return f;
}

const ids = (m: { actions: { id: string }[] } | null) => (m?.actions ?? []).map((a) => a.id);
const action = (m: ReturnType<typeof hexSheetModel>, id: string) =>
  m!.actions.find((a) => a.id === id)!;

describe('hex sheet before any settlement', () => {
  it('makes Found Landfall Base the obvious, free first action on the landing hex', () => {
    const s = uniformColony(1, 0);
    const m = hexSheetModel(s, '0,0', 0)!;
    expect(ids(m)).toEqual(['found']);
    const found = action(m, 'found');
    expect(found.labelKey).toBe('ui.eden.action.found_first');
    expect(found.primary).toBe(true);
    expect(found.enabled).toBe(true);
    expect(found.command).toEqual({ kind: 'dispatch', action: { type: 'found', q: 0, r: 0 } });
    expect(m.rows.some((r) => r.text === t('ui.eden.action.found_first_free'))).toBe(true);
  });

  it("takes the first base's state straight from the rules (a refusal would carry its reason)", () => {
    const s = uniformColony(1, 0);
    const found = action(hexSheetModel(s, '0,0', 0), 'found');
    expect(found.enabled).toBe(true);
    expect(found.reasonKey).toBeUndefined();
    // the same availability the other found button uses, so a refusal could never be mute
    expect(found).toMatchObject(availability(s, { type: 'found', q: 0, r: 0 }, 0));
  });

  it("refuses a flag anywhere else, with the rule's reason", () => {
    const s = uniformColony(1, 0);
    const m = hexSheetModel(s, FLATS, 0)!;
    const found = action(m, 'found');
    expect(found.enabled).toBe(false);
    expect(found.reasonKey).toBe('colony.error.eden_first_landing');
    expect(found.primary).toBeUndefined();
  });

  it('offers nothing on a fogged hex and says so', () => {
    const s = uniformColony(1, 0);
    const fog = s.eden.hexes.find((h) => !h.revealed)!;
    const m = hexSheetModel(s, `${fog.q},${fog.r}`, 0)!;
    expect(m.actions).toEqual([]);
    expect(m.rows[0]!.text).toBe(t('ui.eden.hex.fog_title'));
  });

  it('returns null for a hex that is not on the map', () => {
    expect(hexSheetModel(uniformColony(1, 0), '99,99', 0)).toBeNull();
  });
});

describe('hex sheet rows', () => {
  it('shows terrain, river, yield per hour, improvement and owner', () => {
    const { s } = colony();
    const h = hexOf(s, FLATS);
    h.river = true;
    const m = hexSheetModel(s, FLATS, s.minute)!;
    const text = m.rows.map((r) => `${r.text}|${r.value ?? ''}`).join('\n');
    expect(m.rows[0]).toEqual({ kind: 'title', text: t('eden.terrain.flats') });
    expect(text).toContain(`${t('ui.eden.hex.river')}|${t('ui.eden.hex.river_yes')}`);
    expect(text).toContain(
      `${t('resource.rations.name')}|${t('ui.eden.hex.rate', { amount: 40 })}`,
    );
    expect(text).toContain(`${t('ui.eden.hex.owner')}|${t('eden.settlement.landfall')}`);
    expect(text).toContain(`${t('ui.eden.hex.improvement')}|${t('ui.eden.hex.improvement_none')}`);
  });

  it('shows the job progress on a hex being built', () => {
    const { s, id } = colony();
    const built = must(s, { type: 'improve', settlementId: id, hex: FLATS, improvement: 'farm' });
    const m = hexSheetModel(built, FLATS, built.minute)!;
    expect(m.rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(m.rows.some((r) => r.text.includes(t('eden.improvement.farm')))).toBe(true);
    expect(ids(m)).not.toContain('build'); // already under way
  });

  it('shows a finished improvement and its yield', () => {
    const { s } = colony();
    hexOf(s, FLATS).improvement = 'farm';
    const m = hexSheetModel(s, FLATS, s.minute)!;
    expect(m.rows.find((r) => r.text === t('ui.eden.hex.improvement'))!.value).toBe(
      t('eden.improvement.farm'),
    );
    expect(ids(m)).not.toContain('build');
  });

  it('flags an Aegis zone around a revealed Foundry', () => {
    const { s } = colony();
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry')!;
    foundry.revealed = true;
    const m = hexSheetModel(s, `${foundry.q},${foundry.r}`, s.minute)!;
    expect(m.rows.some((r) => r.kind === 'warn' && r.text === t('ui.eden.hex.aegis'))).toBe(true);
  });
});

describe('work action', () => {
  it('shows worked count and limit, and flips to Stop working', () => {
    const { s, id } = colony(4);
    const a = action(hexSheetModel(s, FLATS, s.minute), 'work');
    expect(a.enabled).toBe(true);
    expect(a.vars).toEqual({ worked: 0, limit: 2 });
    expect(a.command).toEqual({
      kind: 'dispatch',
      action: { type: 'work', settlementId: id, hex: FLATS, on: true },
    });
    const on = must(s, { type: 'work', settlementId: id, hex: FLATS, on: true });
    const stop = action(hexSheetModel(on, FLATS, on.minute), 'unwork');
    expect(stop.vars).toEqual({ worked: 1, limit: 2 });
    expect(stop.enabled).toBe(true);
    expect(stop.command).toEqual({
      kind: 'dispatch',
      action: { type: 'work', settlementId: id, hex: FLATS, on: false },
    });
  });

  it("is disabled with the rule's reason when nobody is down or the limit is reached", () => {
    const empty = colony(0).s;
    const none = action(hexSheetModel(empty, FLATS, empty.minute), 'work');
    expect(none.enabled).toBe(false);
    expect(none.primary).toBe(false); // a disabled button is drawn plain, never in the call-to-action amber
    expect(action(hexSheetModel(colony(2).s, FLATS, 0), 'work').primary).toBe(true);
    expect(none.reasonKey).toBe('colony.error.eden_work_limit');
    const { s, id } = colony(2);
    const full = must(s, { type: 'work', settlementId: id, hex: FLATS, on: true });
    const other = action(hexSheetModel(full, CANYON, full.minute), 'work');
    expect(other.enabled).toBe(false);
    expect(other.reasonKey).toBe('colony.error.eden_work_limit');
  });

  it('is not offered outside every border', () => {
    const { s } = colony();
    const far = s.eden.hexes.find((h) => h.revealed === false)!;
    reveal(s, `${far.q},${far.r}`);
    const m = hexSheetModel(s, `${far.q},${far.r}`, s.minute)!;
    expect(ids(m)).not.toContain('work');
    expect(ids(m)).not.toContain('build');
  });
});

describe('build options', () => {
  it("lists every improvement, valid ones first, invalid ones with the rule's reason", () => {
    const { s } = colony();
    const opts = buildOptions(s, FLATS, s.minute);
    expect(opts).toHaveLength(7);
    const firstInvalid = opts.findIndex((o) => !o.enabled);
    expect(opts.slice(0, firstInvalid).every((o) => o.enabled)).toBe(true);
    expect(opts.slice(firstInvalid).every((o) => !o.enabled)).toBe(true);
    const farm = opts.find((o) => o.id === 'farm')!;
    expect(farm.enabled).toBe(true);
    expect(farm.cost).toBe(80);
    expect(farm.minutes).toBe(60);
    const mine = opts.find((o) => o.id === 'mine')!;
    expect(mine.enabled).toBe(false);
    expect(mine.reasonKey).toBe('colony.error.eden_terrain');
    expect(buildOptions(s, CANYON, s.minute).find((o) => o.id === 'mine')!.enabled).toBe(true);
  });

  it('disables everything while the crew is busy, and says so', () => {
    const { s, id } = colony();
    const busy = must(s, { type: 'improve', settlementId: id, hex: FLATS, improvement: 'farm' });
    const opts = buildOptions(busy, CANYON, busy.minute);
    expect(opts.every((o) => !o.enabled)).toBe(true);
    expect(buildBlockedReason(opts)).toBe('colony.error.eden_job_busy');
    const sheet = hexSheetModel(busy, CANYON, busy.minute);
    expect(action(sheet, 'build').enabled).toBe(false);
    expect(action(sheet, 'build').reasonKey).toBe('colony.error.eden_job_busy');
  });

  it('disables what Alloys cannot pay for', () => {
    const { s } = colony();
    s.resources.alloys = 100;
    const opts = buildOptions(s, CANYON, s.minute);
    expect(opts.find((o) => o.id === 'mine')!.reasonKey).toBe('colony.error.cannot_afford');
    expect(opts.find((o) => o.id === 'road')!.enabled).toBe(true);
  });

  it('needs somebody down there to build', () => {
    const { s } = colony(0);
    expect(buildBlockedReason(buildOptions(s, FLATS, s.minute))).toBe('colony.error.eden_no_pop');
  });

  it('has none outside a border', () => {
    const { s } = colony();
    expect(buildOptions(s, '3,0', s.minute)).toEqual([]);
  });
});

describe('found settlement and the settlement panel', () => {
  it('offers a second settlement with its cost, disabled while too close', () => {
    const { s } = colony();
    const f = action(hexSheetModel(s, FLATS, s.minute), 'found');
    expect(f.vars).toEqual({ cost: FOUND_COST_ALLOYS });
    expect(f.enabled).toBe(false);
    expect(f.reasonKey).toBe('colony.error.eden_too_close');
  });

  it('offers a link to the owning settlement, and shows the panel on a settlement hex', () => {
    const { s } = colony();
    const open = action(hexSheetModel(s, FLATS, s.minute), 'open_settlement');
    expect(open.command).toEqual({ kind: 'select', hex: '0,0' });
    const panel = hexSheetModel(s, '0,0', s.minute)!;
    expect(panel.rows[0]!.text).toBe(t('eden.settlement.landfall'));
    expect(ids(panel)).toContain('send');
  });

  it('never mutates the colony it reads', () => {
    const { s } = colony();
    const before = JSON.stringify(s);
    hexSheetModel(s, FLATS, s.minute + 500);
    buildOptions(cloneState(s), CANYON, s.minute + 500);
    expect(JSON.stringify(s)).toBe(before);
  });
});
