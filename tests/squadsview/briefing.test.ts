import { describe, expect, it } from 'vitest';
import { INTEL_BONUS, MAX_SQUAD } from '../../src/data/missions/balance';
import {
  briefingModel,
  defaultDraft,
  launchAction,
  launchAvailability,
  nextDoctrine,
  nextMode,
  squadCandidates,
  toggleSoldier,
} from '../../src/game/squads/briefingModel';
import type { Draft } from '../../src/game/squads/briefingModel';
import { chanceText } from '../../src/game/squads/squadText';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { t } from '../../src/i18n';
import { applyAction, briefingOdds } from '../../src/shared/colony';
import { baseWithSquad, launch, must, soldier, target } from '../missions/helpers';

const kv = (rows: { kind: string; text: string; value?: string }[], text: string) =>
  rows.find((r) => r.kind === 'kv' && r.text === text)?.value;

describe('the default squad', () => {
  it('takes the five strongest ready soldiers', () => {
    const { s, ids } = baseWithSquad(1, 0, [
      'rifleman',
      'marksman',
      'heavy',
      'engineer',
      'medic',
      'scout',
    ]);
    soldier(s, ids[5]!).xp = 0;
    soldier(s, ids[5]!).rank = 'captain';
    const d = defaultDraft(s, 'scout', 0);
    expect(d.soldierIds).toHaveLength(MAX_SQUAD);
    expect(d.soldierIds).toContain(ids[5]); // the captain is strongest
    expect(d.doctrine).toBe('standard');
    expect(d.mode).toBe('auto');
  });

  it('puts an Engineer in a Capture squad even when they are not among the strongest', () => {
    const { s, ids } = baseWithSquad(1, 0, [
      'heavy',
      'heavy',
      'heavy',
      'heavy',
      'heavy',
      'engineer',
    ]);
    const d = defaultDraft(s, 'capture', 0);
    expect(d.soldierIds).toContain(ids[5]);
    expect(d.soldierIds).toHaveLength(5);
    expect(defaultDraft(s, 'assault', 0).soldierIds).not.toContain(ids[5]);
  });

  it('never picks a wounded soldier by default, and lists them last', () => {
    const { s, ids } = baseWithSquad(1, 0, [
      'rifleman',
      'marksman',
      'heavy',
      'engineer',
      'medic',
      'scout',
    ]);
    soldier(s, ids[0]!).woundedUntil = 500;
    expect(defaultDraft(s, 'scout', 0).soldierIds).not.toContain(ids[0]);
    const list = squadCandidates(s, 0);
    expect(list[list.length - 1]!.id).toBe(ids[0]);
    expect(list[list.length - 1]!.wounded).toBe(true);
  });
});

describe('the briefing', () => {
  it('lists the odds from the rules, every modifier, and the nudge to scout first', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const d: Draft = { ...defaultDraft(s, 'gather', 0), doctrine: 'cautious' };
    const b = briefingModel(s, 'gather', hex, d, 0)!;
    const odds = briefingOdds(
      s,
      { kind: 'gather', hex, soldierIds: ids, supportId: null, doctrine: 'cautious' },
      0,
    );
    expect(b.odds).toEqual(odds);
    expect(kv(b.sheet.rows, `${odds.chance}%`)).toBeUndefined();
    expect(kv(b.sheet.rows, t('ui.squads.brief.chance'))).toBe(chanceText(odds.chance));
    expect(b.sheet.rows.filter((r) => r.kind === 'bar')).toHaveLength(1);
    expect(b.sheet.rows.find((r) => r.kind === 'bar')!.frac).toBeCloseTo(odds.chance / 100);
    // intel none: the nudge names both bonuses
    expect(b.intel).toBe('none');
    // the nudge sits in the sub line, above the buttons, where a phone shows it
    const sub = b.sheet.rows.filter((r) => r.kind === 'sub').map((r) => r.text);
    expect(sub.some((x) => x.includes(`Odds ${odds.chance}%`) && x.includes('blind'))).toBe(true);
    expect(sub.some((x) => x.includes(`+${INTEL_BONUS.full}%`))).toBe(true);
    // the doctrine and intel parts are printed, signed
    expect(
      kv(
        b.sheet.rows,
        t('ui.squads.brief.part_doctrine', { doctrine: t('ui.squads.doctrine.cautious') }),
      ),
    ).toBe('+10%');
    expect(
      kv(b.sheet.rows, t('ui.squads.brief.part_intel', { level: t('ui.squads.intel.none') })),
    ).toBe('0%');
  });

  it('shows a smaller nudge with partial intel and the freshness of full intel', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    s.intel[hex] = 0;
    const full = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 10), 10)!;
    expect(full.intel).toBe('full');
    expect(
      full.sheet.rows.some((r) =>
        r.text.startsWith(t('ui.squads.brief.intel_fresh', { time: '' }).slice(0, 10)),
      ),
    ).toBe(true);
    expect(full.odds!.parts.intel).toBe(INTEL_BONUS.full);
    const later = 24 * 60 + 5;
    const partial = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', later), later)!;
    expect(partial.intel).toBe('partial');
    expect(
      partial.sheet.rows.some(
        (r) => r.kind === 'sub' && r.text.includes(`+${INTEL_BONUS.full - INTEL_BONUS.partial}%`),
      ),
    ).toBe(true);
  });

  it('shows the garrison only as far as the intel goes', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon', 'relay');
    const rowsAt = (minute: number) => {
      const b = briefingModel(s, 'assault', hex, defaultDraft(s, 'assault', minute), minute)!;
      const at = b.sheet.rows.findIndex((r) => r.text === t('ui.squads.brief.garrison'));
      return b.sheet.rows.slice(at + 1);
    };
    expect(rowsAt(0).map((r) => r.text)).toEqual([t('ui.squads.brief.garrison_unknown')]);
    s.intel[hex] = -2000; // scouted long ago: partial
    expect(rowsAt(0)).toHaveLength(1);
    expect(rowsAt(0)[0]!.text).toMatch(/pod/);
    s.intel[hex] = 0; // fresh: every pod's make-up
    const full = rowsAt(10);
    expect(full.length).toBeGreaterThanOrEqual(2);
    expect(full[0]!.text).toMatch(/^Pod 1: /);
  });

  it('gives travel out and back, the time on target and the loot to expect', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const auto = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0)!;
    expect(auto.outMinutes).toBeGreaterThan(auto.backMinutes - 1);
    expect(auto.backMinutes).toBeGreaterThan(0);
    expect(auto.workMinutes).toBeGreaterThan(0);
    expect(Object.keys(auto.loot).length).toBeGreaterThan(0);
    const manual = briefingModel(
      s,
      'gather',
      hex,
      { ...defaultDraft(s, 'gather', 0), mode: 'manual' },
      0,
    )!;
    expect(manual.workMinutes).toBeNull();
    // a hand-played battle pays in full: more than the auto-resolve haircut
    expect(manual.loot.alloys!).toBeGreaterThan(auto.loot.alloys!);
  });

  it('launches through the rules with what was chosen, and the action is what dispatch takes', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const d: Draft = { ...defaultDraft(s, 'gather', 0), doctrine: 'aggressive', mode: 'manual' };
    const b = briefingModel(s, 'gather', hex, d, 0)!;
    const act = b.sheet.actions.find((a) => a.id === 'launch')!;
    expect(act.primary).toBe(true);
    expect(act.enabled).toBe(true);
    expect(act.command).toEqual({ kind: 'dispatch', action: launchAction('gather', hex, d) });
    const out = applyAction(s, launchAction('gather', hex, d), 0);
    expect(out.ok).toBe(true);
    expect(out.state.missions[0]).toMatchObject({
      kind: 'gather',
      mode: 'manual',
      doctrine: 'aggressive',
      hex,
    });
  });

  it('lists its actions in a fixed order: launch first, back last', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const b = briefingModel(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0)!;
    expect(b.sheet.actions.map((a) => a.id)).toEqual([
      'launch',
      'squad',
      'doctrine',
      'mode',
      'back',
    ]);
  });
});

describe('Launch refusals say why', () => {
  it('says a Capture needs an Engineer', () => {
    const { s } = baseWithSquad(1, 0, ['rifleman', 'marksman', 'heavy', 'medic', 'scout']);
    const hex = target(s, 3, 0, 'canyon', 'relay');
    const b = briefingModel(s, 'capture', hex, defaultDraft(s, 'capture', 0), 0)!;
    const launchAct = b.sheet.actions[0]!;
    expect(launchAct.enabled).toBe(false);
    expect(launchAct.reasonKey).toBe('colony.error.mission_no_engineer');
    expect(
      b.sheet.rows.some(
        (r) => r.kind === 'warn' && r.text === t('ui.squads.brief.engineer_needed'),
      ),
    ).toBe(true);
  });

  it('shows an Engineer as aboard when the squad has one', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon', 'relay');
    const b = briefingModel(s, 'capture', hex, defaultDraft(s, 'capture', 0), 0)!;
    expect(b.launch.enabled).toBe(true);
    expect(b.sheet.rows.some((r) => r.text === t('ui.squads.brief.engineer_ok'))).toBe(true);
  });

  it('says there are too few ready soldiers, in plain words', () => {
    const { s } = baseWithSquad(1, 0, ['rifleman', 'marksman', 'heavy']);
    const hex = target(s, 2, 0, 'flats');
    const check = launchAvailability(s, 'gather', hex, defaultDraft(s, 'gather', 0), 0);
    expect(check).toEqual({ enabled: false, reasonKey: 'ui.squads.reason.too_few' });
  });

  it('says no squad is free while one is in the field', () => {
    const { s, ids } = baseWithSquad(1, 0, [
      'rifleman',
      'marksman',
      'heavy',
      'engineer',
      'medic',
      'scout',
      'rifleman',
      'heavy',
    ]);
    const a = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', a, ids.slice(0, 4)));
    const b = target(out, 0, 2, 'flats');
    expect(launchAvailability(out, 'gather', b, defaultDraft(out, 'gather', 0), 0).reasonKey).toBe(
      'colony.error.mission_squad_limit',
    );
  });
});

describe('the hex sheet offers missions', () => {
  it('gives every kind the hex can take, each judged by the rules', () => {
    const { s } = baseWithSquad(1, 0);
    const relay = target(s, 3, 0, 'canyon', 'relay');
    const ids = hexSheetModel(s, relay, 0)!.actions.map((a) => a.id);
    expect(ids).toContain('mission_scout');
    expect(ids).toContain('mission_capture');
    expect(ids).not.toContain('mission_gather'); // a node is no gathering ground
    expect(ids).not.toContain('mission_assault'); // only strongholds are assaulted
    const stronghold = target(s, 0, 3, 'canyon', 'stronghold');
    expect(hexSheetModel(s, stronghold, 0)!.actions.map((a) => a.id)).toContain('mission_assault');
    const flats = target(s, -3, 0, 'flats');
    expect(hexSheetModel(s, flats, 0)!.actions.map((a) => a.id)).toEqual(
      expect.arrayContaining(['mission_scout', 'mission_gather']),
    );
  });

  it('disables them with the rule reason, and opens the squad on a hex that has one', () => {
    const { s, ids } = baseWithSquad(1, 0, ['rifleman', 'marksman', 'heavy']);
    const hex = target(s, 2, 0, 'flats');
    const scout = hexSheetModel(s, hex, 0)!.actions.find((a) => a.id === 'mission_scout')!;
    expect(scout.enabled).toBe(false);
    expect(scout.reasonKey).toBe('ui.squads.reason.too_few');
    const ready = baseWithSquad(1, 0);
    const h2 = target(ready.s, 2, 0, 'flats');
    const out = must(ready.s, launch('scout', h2, ready.ids.slice(0, 4)));
    const sheet = hexSheetModel(out, h2, 0)!;
    expect(sheet.actions[0]!.id).toBe('open_mission');
    expect(sheet.actions.some((a) => a.id.startsWith('mission_'))).toBe(false);
    void ids;
  });

  it('offers Scout on fogged hexes too (that is how fog clears) but not Gather', () => {
    const { s } = baseWithSquad(1, 0);
    const fog = s.eden.hexes.find((h) => !h.revealed)!;
    const ids = hexSheetModel(s, `${fog.q},${fog.r}`, 0)!.actions.map((a) => a.id);
    expect(ids).toEqual(['mission_scout']);
  });

  it('offers a Scout before the first base stands: the shuttle drops the squad', () => {
    const { s } = baseWithSquad(1, 0);
    s.eden.settlements = [];
    const fog = s.eden.hexes.find((h) => !h.revealed)!;
    const scout = hexSheetModel(s, `${fog.q},${fog.r}`, 0)!.actions.find(
      (a) => a.id === 'mission_scout',
    )!;
    expect(scout.enabled).toBe(true);
  });
});

describe('briefing choices', () => {
  it('cycles doctrine and mode', () => {
    expect(nextDoctrine('cautious')).toBe('standard');
    expect(nextDoctrine('standard')).toBe('aggressive');
    expect(nextDoctrine('aggressive')).toBe('cautious');
    expect(nextMode('auto')).toBe('manual');
    expect(nextMode('manual')).toBe('auto');
  });

  it('adds and drops soldiers and refuses a sixth', () => {
    const base: Draft = {
      soldierIds: ['a', 'b', 'c', 'd', 'e'],
      doctrine: 'standard',
      mode: 'auto',
    };
    expect(toggleSoldier(base, 'f')).toEqual({ draft: base, changed: false });
    const dropped = toggleSoldier(base, 'c');
    expect(dropped.changed).toBe(true);
    expect(dropped.draft.soldierIds).toEqual(['a', 'b', 'd', 'e']);
    expect(toggleSoldier(dropped.draft, 'f').draft.soldierIds).toHaveLength(5);
  });
});
