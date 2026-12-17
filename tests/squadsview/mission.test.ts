import { describe, expect, it } from 'vitest';
import { BATTLE_MAX_MINUTES } from '../../src/data/missions/balance';
import { afterAction } from '../../src/game/squads/afterAction';
import type { ResolvedEvent } from '../../src/game/squads/afterAction';
import {
  autoResolveAt,
  missionSheetModel,
  missionStripLine,
  nextChangeAt,
  secondsUntil,
} from '../../src/game/squads/missionSheet';
import { spanText } from '../../src/game/squads/squadText';
import { t } from '../../src/i18n';
import { baseWithSquad, launch, mission, must, stepTo, target } from '../missions/helpers';

const ctx = (nowMs: number, resultPending = false) => ({ nowMs, resultPending });

function manualAtContact() {
  const { s, ids } = baseWithSquad(1, 0);
  const hex = target(s, 2, 0, 'flats');
  const out = must(s, launch('gather', hex, ids.slice(0, 4), 'manual'));
  const m = mission(out);
  return { ...stepTo(out, m.arriveAt), ids, hex };
}

describe('mission sheet', () => {
  it('counts down to the squad arriving on the server clock', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m = mission(out);
    const sheet = missionSheetModel(out, m.id, ctx(0), 0)!;
    expect(sheet.rows[0]!.text).toContain(t('mission.kind.gather'));
    expect(sheet.rows.some((r) => r.text === t('ui.squads.mission.arrives'))).toBe(true);
    expect(nextChangeAt(m)).toBe(m.arriveAt);
    expect(secondsUntil(m.arriveAt, 0)).toBe(m.arriveAt * 60);
    expect(secondsUntil(m.arriveAt, (m.arriveAt + 5) * 60_000)).toBe(0);
    expect(sheet.actions.some((a) => a.id === 'fight')).toBe(false); // auto: nothing to fight
  });

  it('offers Fight at contact and Continue battle once it is open, never for an auto mission', () => {
    const { state } = manualAtContact();
    const m = mission(state);
    expect(m.status).toBe('awaiting_battle');
    const fight = missionSheetModel(state, m.id, ctx(state.minute * 60_000), state.minute)!
      .actions[0]!;
    expect(fight).toMatchObject({
      id: 'fight',
      labelKey: 'ui.squads.action.fight',
      enabled: true,
      primary: true,
    });
    expect(fight.command).toEqual({ kind: 'fight', missionId: m.id });
    const opened = must(state, { type: 'openBattle', missionId: m.id });
    const cont = missionSheetModel(opened, m.id, ctx(0), opened.minute)!.actions[0]!;
    expect(cont.labelKey).toBe('ui.squads.action.continue_battle');
  });

  it('refuses Fight while a finished result waits to be filed, with the reason', () => {
    const { state } = manualAtContact();
    const m = mission(state);
    const fight = missionSheetModel(state, m.id, ctx(0, true), state.minute)!.actions[0]!;
    expect(fight.enabled).toBe(false);
    expect(fight.reasonKey).toBe('ui.squads.reason.result_pending');
  });

  it('shows the result when the squad is heading home', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m0 = mission(out);
    const done = stepTo(out, m0.completeAt! + 1).state;
    const m = mission(done);
    expect(m.status).toBe('returning');
    const rows = missionSheetModel(done, m.id, ctx(0), done.minute)!.rows;
    expect(rows.some((r) => r.text === t('ui.squads.result.head'))).toBe(true);
    expect(rows.some((r) => r.text === t('ui.squads.mission.home_in'))).toBe(true);
    expect(
      rows.some(
        (r) =>
          r.text === t('ui.squads.result.roll', { roll: m.result!.roll, chance: m.result!.chance }),
      ),
    ).toBe(true);
  });

  it('is null once the squad is home', () => {
    const { s } = baseWithSquad(1, 0);
    expect(missionSheetModel(s, 'm99', ctx(0), 0)).toBeNull();
  });
});

describe('mission strip', () => {
  it('stays quiet for auto missions and speaks when a battle waits', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    expect(missionStripLine(out, 0)).toBeNull();
    const { state } = manualAtContact();
    const m = mission(state);
    const line = missionStripLine(state, state.minute * 60_000)!;
    expect(line.missionId).toBe(m.id);
    expect(line.text).toContain('Squad in contact at');
    expect(line.text).toContain('Fight now');
    expect(line.text).not.toContain('(Gather)');
    expect(line.text).toContain(spanText(autoResolveAt(m)! - state.minute)); // the minute the sheet counts to
    expect(line.fight).toBe(true);
    expect(missionStripLine(state, state.minute * 60_000, true)!.fight).toBe(false);
  });

  it('counts down an open battle to its 24-hour limit', () => {
    const { state } = manualAtContact();
    const m = mission(state);
    const opened = must(state, { type: 'openBattle', missionId: m.id });
    const o = mission(opened);
    const line = missionStripLine(opened, opened.minute * 60_000)!;
    expect(line.text).toContain('Battle open');
    expect(nextChangeAt(o)).toBe(o.openedAt! + BATTLE_MAX_MINUTES);
  });
});

describe('after-action', () => {
  it('builds a toast and a sheet for an auto-resolved mission, with outcome, loot and XP', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m0 = mission(out);
    const before = stepTo(out, m0.completeAt! - 1).state;
    const { state, events } = stepTo(before, m0.completeAt!);
    const e = events.find((x) => x.type === 'mission_resolved') as ResolvedEvent;
    const a = afterAction(state, before, e)!;
    expect(a.toast).toContain(t('mission.kind.gather'));
    expect(a.rows[0]!.kind).toBe('title');
    expect(a.rows.some((r) => r.text === t('ui.squads.result.loot'))).toBe(true);
    expect(a.rows.some((r) => r.text === t('ui.squads.result.xp'))).toBe(true);
  });

  it('names a soldier who fell from the colony before the resolution', () => {
    const { s, ids } = baseWithSquad(1, 0);
    const hex = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', hex, ids.slice(0, 4)));
    const m = mission(out);
    const before = stepTo(out, m.completeAt! - 1).state;
    const state = JSON.parse(JSON.stringify(before)) as typeof before;
    const sm = mission(state);
    sm.result = {
      outcome: 'failure',
      roll: 99,
      chance: 40,
      auto: true,
      loot: {},
      held: false,
      xp: {},
      kills: {},
      injured: [],
      dead: [ids[0]!],
    };
    state.colonists = state.colonists.filter((c) => c.id !== ids[0]);
    const e = {
      type: 'mission_resolved',
      minute: 1,
      missionId: sm.id,
      kind: 'gather',
      hex,
      outcome: 'failure',
      auto: true,
      injured: [],
      dead: [ids[0]!],
    } as ResolvedEvent;
    const a = afterAction(state, before, e)!;
    expect(a.tone).toBe('bad');
    const lost = a.rows.find((r) => r.kind === 'warn' && r.text.startsWith('Lost'))!;
    expect(lost.text).not.toContain('?');
  });
});
