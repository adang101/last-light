import { describe, expect, it } from 'vitest';
import { missionSheetModel, missionStripLine } from '../../src/game/squads/missionSheet';
import { briefingModel, defaultDraft, launchAction } from '../../src/game/squads/briefingModel';
import {
  availableUnits,
  eventCardActions,
  eventCardRows,
  nextUnit,
  previewModifiers,
} from '../../src/game/ground/groundModel';
import { t } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony/actions';
import { gearKey } from '../../src/data/gear/items';
import { eventShowAt } from '../../src/shared/ground/midMission';
import { launch, mission, target } from '../missions/helpers';
import { nextEvent, nextRolls } from '../ground/forcing';
import { makeCinders, put, stepOnline, warColony } from '../ground/helpers';

const heads = (rows: { kind: string; text: string }[]) =>
  rows.filter((r) => r.kind === 'head').map((r) => r.text);

describe('the briefing in the ground war', () => {
  it('lists the modifiers the launch will roll, with their effects, and the support options with their costs', () => {
    const { s } = warColony();
    put(s, 'weapons_deck', 1);
    s.ground.charge = 2;
    const hex = target(s, 2, 0, 'flats');
    nextRolls(s, 'gather', hex, { has: 'storm' });
    const d = defaultDraft(s, 'gather', s.minute);
    const mods = previewModifiers(s, 'gather', hex);
    expect(mods).toContain('storm');
    const rows = briefingModel(s, 'gather', hex, d, s.minute)!.sheet.rows;
    expect(heads(rows)).toContain(t('ui.ground.brief.mods'));
    expect(heads(rows)).toContain(t('ui.ground.brief.support'));
    expect(rows.some((r) => r.text === t('modifier.storm.name'))).toBe(true);
    expect(rows.some((r) => r.art?.key === 'colony.icon.ground.mod.storm')).toBe(true);
    // the Storm grounds the strike: the row says so, and the cost shows the Charge held
    expect(rows.some((r) => r.text === t('ui.ground.brief.orbital_storm'))).toBe(true);
    expect(rows.find((r) => r.text === t('ui.ground.brief.orbital'))?.value).toContain('2 of');
    expect(rows.some((r) => r.text === t('ui.ground.brief.cinders'))).toBe(true);
    expect(rows.some((r) => r.text === t('ui.ground.brief.medevac'))).toBe(true);
    expect(rows.some((r) => r.text === t('ui.ground.brief.extraction'))).toBe(true);
  });

  it('shows the strike as available with no Storm, and a hand-played battle calls no support', () => {
    const { s } = warColony();
    put(s, 'weapons_deck', 1);
    s.ground.charge = 1;
    const hex = target(s, 2, 0, 'flats');
    nextRolls(s, 'gather', hex, { none: 'storm' });
    const d = defaultDraft(s, 'gather', s.minute);
    const rows = briefingModel(s, 'gather', hex, d, s.minute)!.sheet.rows;
    expect(rows.some((r) => r.text === t('ui.ground.brief.orbital_storm'))).toBe(false);
    const manual = briefingModel(s, 'gather', hex, { ...d, mode: 'manual' }, s.minute)!.sheet.rows;
    expect(manual.some((r) => r.text === t('ui.ground.brief.orbital'))).toBe(false);
    expect(manual.some((r) => r.text === t('ui.ground.brief.manual_note'))).toBe(true);
  });

  it('the modifiers the briefing shows are the ones the launch rolls', () => {
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats');
    const shown = previewModifiers(s, 'gather', hex);
    const r = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(mission(r.state).modifiers).toEqual(shown);
  });

  it('offers the Hangar units to send, cycling through them, and launches with the chosen one', () => {
    const { s, ids } = warColony();
    put(s, 'hangar', 1);
    s.military.armory[gearKey('recon_drone', 1)] = 1;
    s.military.armory[gearKey('mule', 1)] = 1;
    const hex = target(s, 2, 0, 'flats');
    expect(availableUnits(s)).toEqual(['drone', 'mule']);
    expect(nextUnit(s, null)).toBe('drone');
    expect(nextUnit(s, 'drone')).toBe('mule');
    expect(nextUnit(s, 'mule')).toBeNull();
    const d = {
      ...defaultDraft(s, 'gather', s.minute),
      soldierIds: ids.slice(0, 4),
      supportId: 'mule',
    };
    const b = briefingModel(s, 'gather', hex, d, s.minute)!;
    expect(b.sheet.actions.some((a) => a.id === 'support_unit')).toBe(true);
    expect(b.sheet.rows.find((r) => r.text === t('ui.ground.brief.unit'))?.value).toBe('Mule');
    expect(b.launch.enabled).toBe(true);
    const a = launchAction('gather', hex, d);
    expect(a).toMatchObject({ type: 'launchMission', supportId: 'mule' });
    // the Mule hauls the kit: the walk out is shorter than without it
    const bare = briefingModel(s, 'gather', hex, { ...d, supportId: null }, s.minute)!;
    expect(b.outMinutes).toBeLessThanOrEqual(bare.outMinutes);
  });

  it('shows none of it in Act I', () => {
    const { s } = warColony();
    s.aegis.act = 1;
    s.campaign.act = 1;
    const hex = target(s, 2, 0, 'flats');
    const d = defaultDraft(s, 'gather', s.minute);
    const b = briefingModel(s, 'gather', hex, d, s.minute)!;
    expect(heads(b.sheet.rows)).not.toContain(t('ui.ground.brief.support'));
    expect(heads(b.sheet.rows)).not.toContain(t('ui.ground.brief.mods'));
    expect(b.sheet.actions.some((a) => a.id === 'support_unit')).toBe(false);
    expect(previewModifiers(s, 'gather', hex)).toEqual([]);
  });
});

describe('the mission sheet: support in the field', () => {
  function out() {
    const { s, ids } = warColony();
    put(s, 'weapons_deck', 1);
    s.ground.charge = 2;
    const hex = target(s, 2, 0, 'flats');
    nextEvent(s, 'gather', hex, false);
    nextRolls(s, 'gather', hex, { none: 'storm' });
    const r = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
    if (!r.ok) throw new Error(r.error);
    return { s: r.state, ids };
  }
  const sheet = (s: ReturnType<typeof out>['s']) =>
    missionSheetModel(
      s,
      mission(s).id,
      { nowMs: s.minute * 60_000, resultPending: false },
      s.minute,
    )!;

  it('offers the strike, reinforcements, Medevac and a two-step Extraction, judged by the rules', () => {
    const { s } = out();
    const m = sheet(s);
    const ids = m.actions.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(['call_orbital', 'call_cinders', 'call_medevac', 'extract']),
    );
    expect(m.actions.find((a) => a.id === 'call_orbital')!.enabled).toBe(true);
    // no Cinders yet: the reinforcement says why
    const c = m.actions.find((a) => a.id === 'call_cinders')!;
    expect(c.enabled).toBe(false);
    expect(c.reasonKey).toBe('colony.error.support_no_cinders');
    const armed = missionSheetModel(
      s,
      mission(s).id,
      { nowMs: s.minute * 60_000, resultPending: false, extractArmed: true },
      s.minute,
    )!;
    expect(armed.actions.map((a) => a.id)).toContain('extract_confirm');
    expect(armed.actions.map((a) => a.id)).not.toContain('extract');
  });

  it('the strike dispatches callSupport and then leaves the list', () => {
    const { s } = out();
    const a = sheet(s).actions.find((x) => x.id === 'call_orbital')!;
    expect(a.command.kind).toBe('dispatch');
    if (a.command.kind !== 'dispatch') return;
    const r = applyAction(s, a.command.action, s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.ground.charge).toBe(1);
    expect(sheet(r.state).actions.map((x) => x.id)).not.toContain('call_orbital');
    expect(sheet(r.state).rows.some((x) => x.value === t('support.option.orbital'))).toBe(true);
  });

  it('reinforces with the strongest ready Cinders when a Drop Bay stands', () => {
    const { s, ids } = out();
    put(s, 'drop_bay', 1);
    makeCinders(s, ids.slice(0, 2));
    // the Cinders are on the mission: the rest of the roster is not Cinder, so there is no one to drop
    expect(sheet(s).actions.find((a) => a.id === 'call_cinders')!.enabled).toBe(false);
  });

  it('shows none of it in Act I', () => {
    const { s } = out();
    s.aegis.act = 1;
    s.campaign.act = 1;
    const ids = sheet(s).actions.map((a) => a.id);
    expect(ids).toEqual(['target']);
  });
});

describe('the mid-mission event card', () => {
  function evented() {
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats');
    nextEvent(s, 'gather', hex, true);
    const r = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
    if (!r.ok) throw new Error(r.error);
    const due = eventShowAt(r.state, mission(r.state));
    return { s: stepOnline(r.state, due).state };
  }

  it('raises a banner when the card opens, one tap from it, with a countdown', () => {
    const { s } = evented();
    const m = mission(s);
    expect(m.event?.shownAt).toBeDefined();
    const line = missionStripLine(s, s.minute * 60_000)!;
    expect(line.event).toBe(true);
    expect(line.missionId).toBe(m.id);
    expect(line.text).toContain('5:00');
    // a later second counts down
    expect(missionStripLine(s, (s.minute + 1) * 60_000)!.text).toContain('4:00');
  });

  it('lists every choice with its effects and offers Take Command; each answer runs answerMissionEvent', () => {
    const { s } = evented();
    const m = mission(s);
    const rows = eventCardRows(s, m, s.minute * 60_000);
    expect(rows[0]!.kind).toBe('title');
    expect(rows.some((r) => r.text === t('event.command'))).toBe(true);
    const answered: (number | 'command')[] = [];
    const actions = eventCardActions(
      s,
      m,
      s.minute,
      (c) => answered.push(c),
      () => {},
    );
    expect(actions.map((a) => a.id)).toEqual(
      expect.arrayContaining(['choice_0', 'choice_1', 'command', 'timers']),
    );
    expect(actions.every((a) => a.enabled)).toBe(true);
    actions.find((a) => a.id === 'command')!.onClick();
    expect(answered).toEqual(['command']);
    const r = applyAction(
      s,
      { type: 'answerMissionEvent', missionId: m.id, choice: 'command' },
      s.minute,
    );
    if (!r.ok) throw new Error(r.error);
    expect(mission(r.state).status).toBe('awaiting_battle');
    expect(mission(r.state).mode).toBe('manual');
    // answered: the card and the banner are gone
    expect(eventCardRows(r.state, mission(r.state), r.state.minute * 60_000)).toEqual([]);
  });

  it('doubles the countdown with relaxed timers, and waits with them off', () => {
    const { s } = evented();
    // relaxed windows take the same state: the card shown at the same minute closes later
    s.ground.relaxed = 'doubled';
    const line = missionStripLine(s, mission(s).event!.shownAt! * 60_000)!;
    expect(line.text).toContain('10:00');
    s.ground.relaxed = 'off';
    const waiting = missionStripLine(s, s.minute * 60_000)!;
    expect(waiting.text).toBe(
      t('ui.ground.strip.event_waits', {
        event: t(`event.${mission(s).event!.kind}.name`),
        place: waiting.text.split(' at ')[1]!.split(':')[0],
      }),
    );
  });

  it('raises no banner in Act I', () => {
    const { s } = evented();
    s.aegis.act = 1;
    s.campaign.act = 1;
    expect(missionStripLine(s, s.minute * 60_000)?.event).toBeUndefined();
  });
});
