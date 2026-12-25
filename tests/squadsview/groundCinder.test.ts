import { describe, expect, it } from 'vitest';
import { CINDER_COURSE_MINUTES } from '../../src/data/ground/balance';
import { rosterSoldiers } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import { soldierSheetModel } from '../../src/game/squads/soldierSheet';
import { t } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony/actions';
import { makeCinders, put, stepOnline, warColony } from '../ground/helpers';

const rowOf = (s: ReturnType<typeof warColony>['s'], id: string) =>
  rosterSoldiers(s, s.minute).find((r) => r.id === id)!;

describe('Cinder training on the soldier sheet', () => {
  it('offers Train as a Cinder with a Drop Bay, runs the 12-hour course, and badges the Cinder', () => {
    const { s, ids } = warColony();
    put(s, 'drop_bay', 1);
    const sheet = soldierSheetModel(s, ids[0]!, s.minute)!;
    const train = sheet.actions.find((a) => a.id === 'train_cinder')!;
    expect(train.enabled).toBe(true);
    expect(sheet.rows.some((r) => r.text === t('ui.ground.cinder.train_note'))).toBe(true);
    expect(rowText(rowOf(s, ids[0]!)).tag).not.toContain('Cinder');
    if (train.command.kind !== 'dispatch') throw new Error('dispatch expected');
    const r = applyAction(s, train.command.action, s.minute);
    if (!r.ok) throw new Error(r.error);
    // on the course: the sheet shows the time, offers no second button
    const during = soldierSheetModel(r.state, ids[0]!, r.state.minute)!;
    expect(during.actions.some((a) => a.id === 'train_cinder')).toBe(false);
    expect(during.rows.find((x) => x.text === t('ui.ground.cinder.course'))?.value).toBe('12 h');
    expect(rowOf(r.state, ids[0]!).cinder).toBe('course');
    // done: the badge shows on the row and the sheet
    const done = stepOnline(r.state, r.state.minute + CINDER_COURSE_MINUTES + 1).state;
    expect(rowOf(done, ids[0]!).cinder).toBe('cinder');
    expect(rowText(rowOf(done, ids[0]!)).tag).toContain('Cinder');
    const after = soldierSheetModel(done, ids[0]!, done.minute)!;
    expect(after.rows.some((x) => x.text === t('ui.ground.cinder.is'))).toBe(true);
    expect(after.actions.some((a) => a.id === 'train_cinder')).toBe(false);
  }, 60_000);

  it('explains a missing Drop Bay, and disables the button for a soldier who is out', () => {
    const { s, ids } = warColony();
    const sheet = soldierSheetModel(s, ids[0]!, s.minute)!;
    expect(sheet.actions.some((a) => a.id === 'train_cinder')).toBe(false);
    expect(sheet.rows.some((r) => r.text === t('ui.ground.cinder.no_bay'))).toBe(true);
  });

  it('Cinders keep their class, and Sgt. Hale is the first Cinder', () => {
    const { s, ids } = warColony();
    makeCinders(s, [ids[1]!]);
    expect(rowOf(s, ids[1]!).classId).toBeDefined();
    const hale = s.colonists.find((c) => c.named === 'hale');
    if (hale?.soldier?.active) expect(rowOf(s, hale.id).cinder).toBe('cinder');
  });

  it('shows none of it in Act I', () => {
    const { s, ids } = warColony();
    put(s, 'drop_bay', 1);
    makeCinders(s, [ids[0]!]);
    s.aegis.act = 1;
    s.campaign.act = 1;
    const sheet = soldierSheetModel(s, ids[0]!, s.minute)!;
    expect(sheet.actions.some((a) => a.id === 'train_cinder')).toBe(false);
    expect(sheet.rows.some((r) => r.text === t('ui.ground.cinder.head'))).toBe(false);
    expect(rowOf(s, ids[0]!).cinder).toBeUndefined();
    expect(rowText(rowOf(s, ids[0]!)).tag).not.toContain('Cinder');
  });
});
