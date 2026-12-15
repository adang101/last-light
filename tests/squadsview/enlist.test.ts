import { describe, expect, it } from 'vitest';
import { ROSTER_MAX } from '../../src/data/missions/balance';
import {
  CLASS_ORDER,
  CLASS_SKILLS,
  classFit,
  enlistCandidates,
} from '../../src/game/squads/enlistPlan';
import { enlistConfirmModel } from '../../src/game/squads/soldierSheet';
import { t } from '../../src/i18n';
import { isCrew } from '../../src/shared/colony';
import { uniformColony } from '../colony/helpers';
import { must } from '../missions/helpers';

describe('enlist picker', () => {
  it('lists the crew sorted by fit for the class, best first', () => {
    const s = uniformColony(3, 0);
    const [a, b, c] = s.colonists;
    a!.skills = { ...a!.skills, combat: 3, command: 3 };
    b!.skills = { ...b!.skills, combat: 9, command: 4 };
    c!.skills = { ...c!.skills, combat: 6, command: 9 };
    const list = enlistCandidates(s, 'rifleman', 0);
    const fits = list.map((x) => x.fit);
    expect(fits).toEqual([...fits].sort((x, y) => y - x));
    expect(list[0]!.id).toBe(b!.id); // (9*2+4)/3 beats c (6*2+9)/3 = 7
    expect(list.every((x) => x.enabled)).toBe(true);
  });

  it('weighs a different skill for each class', () => {
    const s = uniformColony(3, 0);
    const c = s.colonists[0]!;
    c.skills = { engineering: 9, combat: 2, medicine: 9, agriculture: 5, command: 5 };
    expect(classFit(c, 'engineer')).toBeGreaterThan(classFit(c, 'rifleman'));
    expect(classFit(c, 'medic')).toBeGreaterThan(classFit(c, 'marksman'));
    for (const id of CLASS_ORDER) expect(CLASS_SKILLS[id].length).toBeGreaterThan(0);
  });

  it('names the skills that matter and the ship job the colonist would leave', () => {
    const s = uniformColony(3, 0);
    const first = enlistCandidates(s, 'medic', 0)[0]!;
    expect(first.skills).toContain(t('skill.medicine.name'));
    expect(first.job).toBe(t('ui.colony.job_idle'));
  });

  it('offers only crew: not soldiers, not those on Eden or queued for the shuttle', () => {
    let s = uniformColony(3, 0);
    const one = s.colonists[0]!;
    s = must(s, { type: 'enlist', colonistId: one.id, classId: 'heavy' });
    const ids = enlistCandidates(s, 'rifleman', 0).map((c) => c.id);
    expect(ids).not.toContain(one.id);
    expect(ids.length).toBe(s.colonists.filter((c) => isCrew(s, c)).length);
  });

  it('puts a returning veteran first, in their own class and rank', () => {
    let s = uniformColony(3, 0);
    const vet = s.colonists[4]!;
    s = must(s, { type: 'enlist', colonistId: vet.id, classId: 'heavy' });
    s.colonists.find((c) => c.id === vet.id)!.soldier!.rank = 'sergeant';
    s = must(s, { type: 'standDown', colonistId: vet.id });
    const list = enlistCandidates(s, 'medic', 0);
    expect(list[0]!.id).toBe(vet.id);
    expect(list[0]!.veteran).toEqual({ classId: 'heavy', rank: 'sergeant' });
    expect(list[0]!.classId).toBe('heavy');
  });

  it('lists a colonist the rules refuse last, with the reason', () => {
    const s = uniformColony(3, 0);
    s.colonists[0]!.building = true;
    const list = enlistCandidates(s, 'rifleman', 0);
    const last = list[list.length - 1]!;
    expect(last.id).toBe(s.colonists[0]!.id);
    expect(last.enabled).toBe(false);
    expect(last.reasonKey).toBe('colony.error.builder_busy');
  });

  it('refuses everyone with the roster-full reason once the roster is full', () => {
    let s = uniformColony(3, 0);
    for (let i = 0; i < ROSTER_MAX; i++) {
      s = must(s, { type: 'enlist', colonistId: s.colonists[i]!.id, classId: 'rifleman' });
    }
    const list = enlistCandidates(s, 'rifleman', 0);
    expect(list.length).toBeGreaterThan(0);
    expect(
      list.every((c) => !c.enabled && c.reasonKey === 'colony.error.soldier_roster_full'),
    ).toBe(true);
  });
});

describe('enlist confirm sheet', () => {
  it('names the ship job the colonist leaves and enlists through the rules', () => {
    const s = uniformColony(3, 0);
    const c = s.colonists[0]!;
    const sheet = enlistConfirmModel(s, c.id, 'engineer', 0)!;
    expect(
      sheet.rows.some((r) => r.kind === 'warn' && r.text.includes(t('ui.colony.job_idle'))),
    ).toBe(true);
    const enlist = sheet.actions.find((a) => a.id === 'enlist')!;
    expect(enlist.enabled).toBe(true);
    expect(enlist.primary).toBe(true);
    expect(enlist.command).toEqual({
      kind: 'dispatch',
      action: { type: 'enlist', colonistId: c.id, classId: 'engineer' },
    });
    expect(sheet.actions.map((a) => a.id)).toEqual(['enlist', 'enlist_back']);
  });

  it('shows a refused enlist with its reason', () => {
    const s = uniformColony(3, 0);
    s.colonists[0]!.building = true;
    const enlist = enlistConfirmModel(s, s.colonists[0]!.id, 'rifleman', 0)!.actions[0]!;
    expect(enlist.enabled).toBe(false);
    expect(enlist.reasonKey).toBe('colony.error.builder_busy');
  });
});
